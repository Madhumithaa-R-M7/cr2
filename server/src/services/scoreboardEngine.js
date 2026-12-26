/**
 * Pure, deterministic scoreboard calculation engine.
 * Overs and run rates are derived strictly from legal deliveries.
 * Entire match state is recoverable solely from stored Ball documents.
 */

export function formatOvers(legalBalls) {
  const safeBalls = Math.max(0, Math.floor(Number(legalBalls) || 0));
  const completed = Math.floor(safeBalls / 6);
  const remainder = safeBalls % 6;
  return `${completed}.${remainder}`;
}

export function calculateRunRate(runs, legalBalls) {
  if (!legalBalls || legalBalls <= 0) return 0;
  const decimalOvers = legalBalls / 6;
  return Number((runs / decimalOvers).toFixed(2));
}

export function getBucketForRuns(runs) {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

function emptyExtras() {
  return {
    total: 0,
    wides: 0,
    noBalls: 0,
    byes: 0,
    legByes: 0,
  };
}

function ensureBatter(map, order, name) {
  if (!name) return null;
  if (!map.has(name)) {
    order.push(name);
    map.set(name, {
      name,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      strikeRate: 0,
      isOut: false,
      dismissal: 'not out',
      wicketType: null,
      bowler: null,
    });
  }
  return map.get(name);
}

function ensureBowler(map, order, name) {
  if (!name) return null;
  if (!map.has(name)) {
    order.push(name);
    map.set(name, {
      name,
      legalBalls: 0,
      overs: '0.0',
      maidens: 0,
      runsConceded: 0,
      wickets: 0,
      wides: 0,
      noBalls: 0,
      economy: 0,
    });
  }
  return map.get(name);
}

function computeInnings(match, inningsNum, inningsBalls) {
  const battingTeam = inningsNum === 1 ? match.teamA : match.teamB;
  const battingCode = inningsNum === 1 ? match.teamACode : match.teamBCode;
  const battingFlag = inningsNum === 1 ? match.teamAFlag : match.teamBFlag;
  const bowlingTeam = inningsNum === 1 ? match.teamB : match.teamA;
  const bowlingCode = inningsNum === 1 ? match.teamBCode : match.teamACode;
  const bowlingFlag = inningsNum === 1 ? match.teamBFlag : match.teamAFlag;

  let totalRuns = 0;
  let wickets = 0;
  let legalBalls = 0;
  let fours = 0;
  let sixes = 0;
  const extras = emptyExtras();
  const batterMap = new Map();
  const batterOrder = [];
  const bowlerMap = new Map();
  const bowlerOrder = [];
  const fallOfWickets = [];
  const overSummaries = new Map();
  const bowlerOverRuns = new Map(); // `${bowler}:${over}` -> { runs, legalBalls }

  const sortedBalls = [...inningsBalls].sort((a, b) => a.seq - b.seq);
  let lastStriker = null;
  let lastNonStriker = null;
  let lastBowler = null;

  for (const ball of sortedBalls) {
    const batRuns = Number(ball.runs) || 0;
    const extRuns = Number(ball.extras) || 0;
    const deliveryTotal = batRuns + extRuns;

    totalRuns += deliveryTotal;
    if (ball.isLegal) {
      legalBalls += 1;
    }

    if (batRuns === 4) fours += 1;
    if (batRuns === 6) sixes += 1;

    if (extRuns > 0) {
      extras.total += extRuns;
      if (ball.extraType === 'wide') extras.wides += extRuns;
      else if (ball.extraType === 'no-ball') extras.noBalls += extRuns;
      else if (ball.extraType === 'bye') extras.byes += extRuns;
      else if (ball.extraType === 'leg-bye') extras.legByes += extRuns;
    }

    const batter = ensureBatter(batterMap, batterOrder, ball.batter);
    if (ball.nonStriker) {
      ensureBatter(batterMap, batterOrder, ball.nonStriker);
    }
    const bowler = ensureBowler(bowlerMap, bowlerOrder, ball.bowler);

    if (batter) {
      // Wides do not count as balls faced by the batter
      if (ball.extraType !== 'wide') {
        batter.balls += 1;
      }
      batter.runs += batRuns;
      if (batRuns === 4) batter.fours += 1;
      if (batRuns === 6) batter.sixes += 1;
    }

    if (bowler) {
      if (ball.isLegal) bowler.legalBalls += 1;
      // Byes and leg-byes are not charged against the bowler
      const bowlerRuns =
        ball.extraType === 'bye' || ball.extraType === 'leg-bye' ? 0 : deliveryTotal;
      bowler.runsConceded += bowlerRuns;
      if (ball.extraType === 'wide') bowler.wides += extRuns;
      if (ball.extraType === 'no-ball') bowler.noBalls += extRuns;

      const overKey = `${ball.bowler}:${ball.over}`;
      const bo = bowlerOverRuns.get(overKey) || { runs: 0, legalBalls: 0 };
      bo.runs += bowlerRuns;
      if (ball.isLegal) bo.legalBalls += 1;
      bowlerOverRuns.set(overKey, bo);
    }

    if (ball.isWicket) {
      wickets += 1;
      const dismissedName = ball.dismissedPlayer || ball.batter;
      const dismissed = ensureBatter(batterMap, batterOrder, dismissedName);
      if (dismissed) {
        dismissed.isOut = true;
        dismissed.wicketType = ball.wicketType || 'caught';
        dismissed.bowler = ball.bowler;
        dismissed.dismissal =
          ball.wicketType === 'run out'
            ? 'run out'
            : ball.wicketType === 'bowled'
            ? `b ${ball.bowler}`
            : ball.wicketType === 'lbw'
            ? `lbw b ${ball.bowler}`
            : ball.wicketType === 'stumped'
            ? `st b ${ball.bowler}`
            : `c & b ${ball.bowler}`;
      }
      if (bowler && ball.wicketType !== 'run out') {
        bowler.wickets += 1;
      }
      fallOfWickets.push({
        wicketNumber: wickets,
        score: totalRuns,
        over: ball.displayOver || formatOvers(legalBalls),
        player: dismissedName,
        wicketType: ball.wicketType || 'caught',
      });
    }

    // Track per-over summaries
    const ov = overSummaries.get(ball.over) || {
      over: ball.over,
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      bowler: ball.bowler,
      deliveries: [],
    };
    ov.runs += deliveryTotal;
    if (ball.isWicket) ov.wickets += 1;
    if (ball.isLegal) ov.legalBalls += 1;
    ov.deliveries.push({
      seq: ball.seq,
      runs: batRuns,
      extras: extRuns,
      extraType: ball.extraType || null,
      isWicket: ball.isWicket,
      isLegal: ball.isLegal,
      label: formatBallLabel(ball),
    });
    overSummaries.set(ball.over, ov);

    lastStriker = ball.batter;
    lastNonStriker = ball.nonStriker || null;
    lastBowler = ball.bowler;
  }

  // Finalize maidens
  for (const [key, bo] of bowlerOverRuns.entries()) {
    if (bo.legalBalls === 6 && bo.runs === 0) {
      const [bowlerName] = key.split(':');
      const bowler = bowlerMap.get(bowlerName);
      if (bowler) bowler.maidens += 1;
    }
  }

  const batters = batterOrder.map((name) => {
    const b = batterMap.get(name);
    return {
      ...b,
      strikeRate: b.balls > 0 ? Number(((b.runs / b.balls) * 100).toFixed(2)) : 0,
    };
  });

  const bowlers = bowlerOrder.map((name) => {
    const bw = bowlerMap.get(name);
    return {
      ...bw,
      overs: formatOvers(bw.legalBalls),
      economy: bw.legalBalls > 0 ? Number((bw.runsConceded / (bw.legalBalls / 6)).toFixed(2)) : 0,
    };
  });

  const notOutBatters = batters.filter((b) => !b.isOut);
  const currentBatters = [];
  if (lastStriker && batterMap.has(lastStriker) && !batterMap.get(lastStriker).isOut) {
    currentBatters.push({
      ...batters.find((b) => b.name === lastStriker),
      onStrike: true,
    });
  }
  if (
    lastNonStriker &&
    lastNonStriker !== lastStriker &&
    batterMap.has(lastNonStriker) &&
    !batterMap.get(lastNonStriker).isOut
  ) {
    currentBatters.push({
      ...batters.find((b) => b.name === lastNonStriker),
      onStrike: false,
    });
  }
  for (const b of notOutBatters) {
    if (currentBatters.length >= 2) break;
    if (!currentBatters.some((cb) => cb.name === b.name)) {
      currentBatters.push({ ...b, onStrike: currentBatters.length === 0 });
    }
  }

  const currentBowler = lastBowler
    ? bowlers.find((bw) => bw.name === lastBowler) || null
    : null;

  const overList = [...overSummaries.values()]
    .sort((a, b) => a.over - b.over)
    .map((ov) => ({
      ...ov,
      bucket: getBucketForRuns(ov.runs),
      isComplete: ov.legalBalls >= 6,
    }));

  const maxStartedOver = overList.length > 0 ? overList[overList.length - 1].over : 0;

  return {
    inningsNumber: inningsNum,
    battingTeam,
    battingCode,
    battingFlag,
    bowlingTeam,
    bowlingCode,
    bowlingFlag,
    totalRuns,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: calculateRunRate(totalRuns, legalBalls),
    extras,
    fours,
    sixes,
    totalDeliveries: sortedBalls.length,
    batters,
    bowlers,
    currentBatters,
    currentBowler,
    fallOfWickets,
    oversSummary: overList,
    maxStartedOver,
    lastSixBalls: sortedBalls.slice(-6).map((b) => ({
      seq: b.seq,
      displayOver: b.displayOver,
      runs: b.runs,
      extras: b.extras,
      extraType: b.extraType || null,
      isWicket: b.isWicket,
      isLegal: b.isLegal,
      label: formatBallLabel(b),
    })),
  };
}

export function formatBallLabel(ball) {
  if (ball.isWicket) return 'W';
  if (ball.extraType === 'wide') return ball.extras > 1 ? `${ball.extras}Wd` : 'Wd';
  if (ball.extraType === 'no-ball') return ball.runs > 0 ? `${ball.runs}+Nb` : 'Nb';
  if (ball.extraType === 'bye') return `${ball.extras}B`;
  if (ball.extraType === 'leg-bye') return `${ball.extras}Lb`;
  return String(ball.runs ?? 0);
}

export function calculateScoreboard(match, balls = []) {
  const innings1Balls = balls.filter((b) => b.innings === 1);
  const innings2Balls = balls.filter((b) => b.innings === 2);

  const innings1 = computeInnings(match, 1, innings1Balls);
  const innings2 = computeInnings(match, 2, innings2Balls);

  const currentInningsNum = match.currentInnings || (innings2Balls.length > 0 ? 2 : 1);
  const active = currentInningsNum === 2 ? innings2 : innings1;
  const oversLimit = match.oversLimit || 20;
  const maxLegalBalls = oversLimit * 6;

  const target = currentInningsNum === 2 ? innings1.totalRuns + 1 : match.target || null;
  const runsNeeded = target !== null ? Math.max(0, target - active.totalRuns) : null;
  const ballsRemaining =
    currentInningsNum === 2 ? Math.max(0, maxLegalBalls - active.legalBalls) : null;
  const requiredRunRate =
    target !== null && ballsRemaining > 0 && runsNeeded > 0
      ? Number((runsNeeded / (ballsRemaining / 6)).toFixed(2))
      : target !== null && runsNeeded === 0
      ? 0
      : null;

  // Next over open for predictions (strictly not started yet)
  let nextPredictableOver = null;
  if (match.status !== 'completed') {
    const activeOverSummary = active.oversSummary.find((o) => o.over === active.maxStartedOver);
    if (active.maxStartedOver === 0) {
      nextPredictableOver = 1;
    } else if (active.maxStartedOver < oversLimit) {
      nextPredictableOver = active.maxStartedOver + 1;
    } else if (activeOverSummary && activeOverSummary.isComplete) {
      nextPredictableOver = null;
    }
  }

  // Aggregate across both innings for top leaders
  const allBatters = [
    ...innings1.batters.map((b) => ({ ...b, team: innings1.battingTeam, innings: 1 })),
    ...innings2.batters.map((b) => ({ ...b, team: innings2.battingTeam, innings: 2 })),
  ];
  const allBowlers = [
    ...innings1.bowlers.map((b) => ({ ...b, team: innings1.bowlingTeam, innings: 1 })),
    ...innings2.bowlers.map((b) => ({ ...b, team: innings2.bowlingTeam, innings: 2 })),
  ];

  const topScorer =
    allBatters.length > 0
      ? [...allBatters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0]
      : null;

  const mostSixes =
    allBatters.length > 0
      ? [...allBatters].sort((a, b) => b.sixes - a.sixes || b.runs - a.runs)[0]
      : null;

  const bestBowler =
    allBowlers.length > 0
      ? [...allBowlers].sort(
          (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded
        )[0]
      : null;

  return {
    matchId: match.matchId,
    title: match.title || `${match.teamA} vs ${match.teamB}`,
    venue: match.venue,
    format: match.format,
    oversLimit,
    edition: match.edition || 1,
    status: match.status,
    resultText: match.resultText || null,
    teamA: match.teamA,
    teamACode: match.teamACode,
    teamAFlag: match.teamAFlag,
    teamB: match.teamB,
    teamBCode: match.teamBCode,
    teamBFlag: match.teamBFlag,
    currentInnings: currentInningsNum,
    battingTeam: active.battingTeam,
    battingCode: active.battingCode,
    battingFlag: active.battingFlag,
    bowlingTeam: active.bowlingTeam,
    bowlingCode: active.bowlingCode,
    bowlingFlag: active.bowlingFlag,
    totalRuns: active.totalRuns,
    wickets: active.wickets,
    legalBalls: active.legalBalls,
    overs: active.overs,
    runRate: active.runRate,
    extras: active.extras,
    fours: active.fours,
    sixes: active.sixes,
    target,
    runsNeeded,
    ballsRemaining,
    requiredRunRate,
    currentOver: active.maxStartedOver,
    nextPredictableOver,
    lastSeq: match.lastSeq || (balls.length > 0 ? Math.max(...balls.map((b) => b.seq)) : 0),
    totalDeliveries: balls.length,
    currentBatters: active.currentBatters,
    currentBowler: active.currentBowler,
    lastSixBalls: active.lastSixBalls,
    topScorer,
    mostSixes: mostSixes && mostSixes.sixes > 0 ? mostSixes : null,
    bestBowler: bestBowler && bestBowler.wickets > 0 ? bestBowler : null,
    innings: [innings1, innings2],
  };
}
