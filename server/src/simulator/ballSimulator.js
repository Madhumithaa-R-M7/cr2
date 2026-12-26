import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { calculateScoreboard, formatOvers } from '../services/scoreboardEngine.js';
import { generateBallCommentary, generateFallbackCommentary } from '../services/aiService.js';
import { scoreOverPredictions, getLeaderboard } from '../services/predictionService.js';
import { DEMO_MATCH_CONFIG, WICKET_TYPES } from './teamsData.js';
import { env } from '../config/env.js';

/**
 * Weighted realistic T20 ball outcome generator.
 * Total probability weights sum to 100.
 */
function pickDeliveryOutcome() {
  const roll = Math.random() * 100;
  if (roll < 26) return { runs: 0, extras: 0, extraType: null, isWicket: false, isLegal: true }; // Dot
  if (roll < 56) return { runs: 1, extras: 0, extraType: null, isWicket: false, isLegal: true }; // Single
  if (roll < 68) return { runs: 2, extras: 0, extraType: null, isWicket: false, isLegal: true }; // Double
  if (roll < 71) return { runs: 3, extras: 0, extraType: null, isWicket: false, isLegal: true }; // Triple
  if (roll < 82) return { runs: 4, extras: 0, extraType: null, isWicket: false, isLegal: true }; // Four
  if (roll < 89) return { runs: 6, extras: 0, extraType: null, isWicket: false, isLegal: true }; // Six
  if (roll < 92.5) return { runs: 0, extras: 1, extraType: 'wide', isWicket: false, isLegal: false }; // Wide
  if (roll < 94.5) {
    // No-ball (occasionally hit for boundary)
    const batHit = Math.random() < 0.35 ? 4 : Math.random() < 0.5 ? 1 : 0;
    return { runs: batHit, extras: 1, extraType: 'no-ball', isWicket: false, isLegal: false };
  }
  if (roll < 95.5) return { runs: 0, extras: 1, extraType: 'leg-bye', isWicket: false, isLegal: true }; // Leg-bye
  if (roll < 96) return { runs: 0, extras: 1, extraType: 'bye', isWicket: false, isLegal: true }; // Bye
  const wicketType = WICKET_TYPES[Math.floor(Math.random() * WICKET_TYPES.length)];
  return { runs: 0, extras: 0, extraType: null, isWicket: true, wicketType, isLegal: true }; // Wicket
}

function deriveBattingCrease(battingOrder, inningsBalls) {
  const outSet = new Set();
  let nextIdx = 2;
  let striker = battingOrder[0] || 'Batter 1';
  let nonStriker = battingOrder[1] || 'Batter 2';

  const getNextBatter = () => {
    while (nextIdx < battingOrder.length && outSet.has(battingOrder[nextIdx])) {
      nextIdx += 1;
    }
    const candidate = battingOrder[nextIdx] || `Batter ${nextIdx + 1}`;
    nextIdx += 1;
    return candidate;
  };

  for (const ball of inningsBalls) {
    striker = ball.batter;
    nonStriker = ball.nonStriker || nonStriker;

    if (ball.isWicket) {
      const outPlayer = ball.dismissedPlayer || ball.batter;
      outSet.add(outPlayer);
      if (outPlayer === striker) {
        striker = getNextBatter();
      } else {
        nonStriker = getNextBatter();
      }
    } else if (ball.extraType !== 'wide' && ball.runs % 2 === 1) {
      // Rotate strike on odd runs off bat
      [striker, nonStriker] = [nonStriker, striker];
    } else if ((ball.extraType === 'bye' || ball.extraType === 'leg-bye') && ball.extras % 2 === 1) {
      [striker, nonStriker] = [nonStriker, striker];
    }

    // End of over strike swap
    if (ball.isLegal && ball.ball === 6) {
      [striker, nonStriker] = [nonStriker, striker];
    }
  }

  return { striker, nonStriker };
}

/**
 * Singleton simulator manager guaranteeing at most ONE loop per matchId.
 */
export function createBallSimulator(wsServer) {
  const timers = new Map(); // matchId -> { timer, intervalMs, running, inFlight }
  let resetDelayTimers = new Map();

  const isRunning = (matchId) => Boolean(timers.get(matchId)?.running);

  const getStatus = (matchId) => {
    const entry = timers.get(matchId);
    return {
      running: Boolean(entry?.running),
      intervalMs: entry?.intervalMs || env.SIMULATOR_INTERVAL_MS,
      activeMatches: [...timers.keys()].filter((id) => timers.get(id)?.running),
    };
  };

  /**
   * Generate, persist, broadcast, and post-process exactly ONE delivery.
   * Serialized per match to guarantee monotonic ordering and zero race conditions.
   */
  const generateNextBall = async (matchId, forcedOutcome = null) => {
    let match = await Match.findOne({ matchId });
    if (!match) {
      throw new Error(`Match "${matchId}" not found.`);
    }

    // If match was completed and we're auto-looping, roll to a new edition without deleting old balls
    if (match.status === 'completed') {
      match = await resetMatchForNewEdition(matchId);
    }

    const edition = match.edition || 1;
    const innings = match.currentInnings || 1;
    const oversLimit = match.oversLimit || 20;
    const maxLegalBalls = oversLimit * 6;

    const existingEditionBalls = await Ball.find({ matchId, edition })
      .sort({ seq: 1 })
      .lean();
    const inningsBalls = existingEditionBalls.filter((b) => b.innings === innings);

    const legalBallsBefore = inningsBalls.reduce((sum, b) => sum + (b.isLegal ? 1 : 0), 0);
    const totalRunsBefore = inningsBalls.reduce(
      (sum, b) => sum + (Number(b.runs) || 0) + (Number(b.extras) || 0),
      0
    );
    const wicketsBefore = inningsBalls.reduce((sum, b) => sum + (b.isWicket ? 1 : 0), 0);

    // Guard against calling past innings end
    if (legalBallsBefore >= maxLegalBalls || wicketsBefore >= 10) {
      await handleInningsTransition(match, totalRunsBefore, existingEditionBalls);
      return null;
    }

    const battingOrder =
      innings === 1
        ? match.battingOrderA?.length
          ? match.battingOrderA
          : DEMO_MATCH_CONFIG.battingOrderA
        : match.battingOrderB?.length
        ? match.battingOrderB
        : DEMO_MATCH_CONFIG.battingOrderB;

    const bowlers =
      innings === 1
        ? match.bowlersB?.length
          ? match.bowlersB
          : DEMO_MATCH_CONFIG.bowlersB
        : match.bowlersA?.length
        ? match.bowlersA
        : DEMO_MATCH_CONFIG.bowlersA;

    const { striker, nonStriker } = deriveBattingCrease(battingOrder, inningsBalls);
    const overNumber = Math.floor(legalBallsBefore / 6) + 1;
    const bowler = bowlers[(overNumber - 1) % bowlers.length] || 'Bowler 1';

    const outcome = forcedOutcome || pickDeliveryOutcome();
    const legalBallsAfter = legalBallsBefore + (outcome.isLegal ? 1 : 0);
    const ballInOver = outcome.isLegal
      ? ((legalBallsAfter - 1) % 6) + 1
      : legalBallsBefore % 6;
    const displayOver = formatOvers(legalBallsAfter);

    const deliveryTotal = (Number(outcome.runs) || 0) + (Number(outcome.extras) || 0);
    const totalRunsAfter = totalRunsBefore + deliveryTotal;
    const wicketsAfter = wicketsBefore + (outcome.isWicket ? 1 : 0);

    // Atomically increment sequence number so sequences are never duplicated or reused
    const updatedMatch = await Match.findOneAndUpdate(
      { matchId },
      {
        $inc: { lastSeq: 1 },
        $set: {
          status: 'live',
          totalRuns: totalRunsAfter,
          wickets: wicketsAfter,
          legalBalls: legalBallsAfter,
          currentOver: overNumber,
        },
      },
      { new: true }
    );

    const seq = updatedMatch.lastSeq;
    const draftBall = {
      matchId,
      edition,
      innings,
      seq,
      over: overNumber,
      ball: ballInOver,
      displayOver,
      batter: striker,
      nonStriker,
      bowler,
      runs: outcome.runs,
      extras: outcome.extras || 0,
      extraType: outcome.extraType || null,
      isWicket: Boolean(outcome.isWicket),
      wicketType: outcome.isWicket ? outcome.wicketType || 'caught' : null,
      dismissedPlayer: outcome.isWicket ? striker : null,
      isLegal: Boolean(outcome.isLegal),
      timestamp: new Date(),
    };

    // Fast fallback commentary saved synchronously so ball broadcast is NEVER blocked by AI
    draftBall.commentary = generateFallbackCommentary(draftBall);
    draftBall.commentarySource = 'fallback';

    const savedBall = await Ball.create(draftBall);
    const eventPayload = savedBall.toEventJSON();

    // Broadcast ball immediately to all connected WebSocket clients
    if (wsServer) {
      wsServer.broadcast(matchId, eventPayload);
    }

    // Trigger asynchronous AI commentary upgrade (non-blocking)
    void generateBallCommentary(savedBall)
      .then(async ({ text, source }) => {
        if (source === 'ai' && text) {
          await Ball.updateOne(
            { _id: savedBall._id },
            { $set: { commentary: text, commentarySource: 'ai' } }
          );
          if (wsServer) {
            wsServer.broadcast(matchId, {
              type: 'commentary',
              matchId,
              seq: savedBall.seq,
              commentary: text,
              commentarySource: 'ai',
            });
          }
        }
      })
      .catch((err) => {
        console.warn('[Simulator] Async commentary error:', err.message);
      });

    // Score predictions when an over completes
    const overCompleted = outcome.isLegal && legalBallsAfter % 6 === 0;
    const inningsEndedByWickets = wicketsAfter >= 10;
    const inningsEndedByChase =
      innings === 2 && updatedMatch.target !== null && totalRunsAfter >= updatedMatch.target;
    const inningsEndedByOvers = legalBallsAfter >= maxLegalBalls;

    if (overCompleted || inningsEndedByWickets || inningsEndedByChase || inningsEndedByOvers) {
      const scoreResult = await scoreOverPredictions(matchId, edition, innings, overNumber);
      if (scoreResult.scoredCount > 0 && wsServer) {
        const board = await getLeaderboard(matchId);
        wsServer.broadcast(matchId, {
          type: 'leaderboard',
          matchId,
          innings,
          over: overNumber,
          actualRuns: scoreResult.actualRuns,
          actualBucket: scoreResult.actualBucket,
          leaderboard: board.leaderboard,
        });
      }
    }

    // Handle innings transition or match completion
    if (inningsEndedByWickets || inningsEndedByChase || inningsEndedByOvers) {
      const freshBalls = [...existingEditionBalls, savedBall.toObject()];
      await handleInningsTransition(updatedMatch, totalRunsAfter, freshBalls);
    }

    return eventPayload;
  };

  const handleInningsTransition = async (match, currentInningsRuns, allEditionBalls) => {
    if (match.currentInnings === 1) {
      const target = currentInningsRuns + 1;
      await Match.updateOne(
        { matchId: match.matchId },
        {
          $set: {
            currentInnings: 2,
            target,
            totalRuns: 0,
            wickets: 0,
            legalBalls: 0,
            currentOver: 0,
            status: 'live',
            resultText: null,
          },
        }
      );

      if (wsServer) {
        wsServer.broadcast(match.matchId, {
          type: 'innings_change',
          matchId: match.matchId,
          innings: 2,
          target,
          message: `Innings break complete! ${match.teamB} need ${target} runs to win.`,
        });
      }
    } else {
      // Match completed — determine winner from stored balls
      const updatedScoreboard = calculateScoreboard(match, allEditionBalls);
      const inn1Runs = updatedScoreboard.innings[0].totalRuns;
      const inn2Runs = updatedScoreboard.innings[1].totalRuns;
      const inn2Wickets = updatedScoreboard.innings[1].wickets;

      let resultText;
      if (inn2Runs > inn1Runs) {
        resultText = `${match.teamB} won by ${10 - inn2Wickets} wicket${10 - inn2Wickets === 1 ? '' : 's'}`;
      } else if (inn1Runs > inn2Runs) {
        resultText = `${match.teamA} won by ${inn1Runs - inn2Runs} run${inn1Runs - inn2Runs === 1 ? '' : 's'}`;
      } else {
        resultText = 'Match Tied!';
      }

      await Match.updateOne(
        { matchId: match.matchId },
        {
          $set: {
            status: 'completed',
            resultText,
          },
        }
      );

      if (wsServer) {
        wsServer.broadcast(match.matchId, {
          type: 'match_completed',
          matchId: match.matchId,
          resultText,
          message: `${resultText}. Next match edition starts shortly.`,
        });
      }

      // If simulator loop is running, pause briefly (1 tick extra) then start a new edition automatically
      if (isRunning(match.matchId) && !resetDelayTimers.has(match.matchId)) {
        const dt = setTimeout(() => {
          resetDelayTimers.delete(match.matchId);
          if (isRunning(match.matchId)) {
            void resetMatchForNewEdition(match.matchId).catch((err) =>
              console.error('[Simulator] Auto-reset failed:', err.message)
            );
          }
        }, 6000);
        if (typeof dt.unref === 'function') dt.unref();
        resetDelayTimers.set(match.matchId, dt);
      }
    }
  };

  /**
   * Starts a fresh match edition while preserving EVERY previous ball and strictly
   * keeping lastSeq monotonically increasing (never reusing sequence numbers).
   */
  const resetMatchForNewEdition = async (matchId) => {
    const dt = resetDelayTimers.get(matchId);
    if (dt) {
      clearTimeout(dt);
      resetDelayTimers.delete(matchId);
    }

    const updated = await Match.findOneAndUpdate(
      { matchId },
      {
        $inc: { edition: 1 },
        $set: {
          status: 'live',
          currentInnings: 1,
          totalRuns: 0,
          wickets: 0,
          legalBalls: 0,
          target: null,
          currentOver: 0,
          resultText: null,
        },
      },
      { new: true }
    );

    if (wsServer && updated) {
      wsServer.broadcast(matchId, {
        type: 'match_reset',
        matchId,
        edition: updated.edition,
        lastSeq: updated.lastSeq,
        message: `New match edition #${updated.edition} is LIVE!`,
      });
    }

    return updated;
  };

  const start = (matchId, intervalMs = env.SIMULATOR_INTERVAL_MS) => {
    const existing = timers.get(matchId);
    if (existing && existing.running) {
      // Never spawn duplicate simulator loops
      return getStatus(matchId);
    }

    const safeInterval = Math.max(500, Number(intervalMs) || env.SIMULATOR_INTERVAL_MS);
    const state = {
      running: true,
      intervalMs: safeInterval,
      inFlight: false,
      timer: null,
    };

    const tick = async () => {
      if (!state.running || state.inFlight) return;
      state.inFlight = true;
      try {
        await generateNextBall(matchId);
      } catch (err) {
        console.error(`[Simulator:${matchId}] Tick error:`, err.message);
      } finally {
        state.inFlight = false;
      }
    };

    state.timer = setInterval(tick, safeInterval);
    if (typeof state.timer.unref === 'function') state.timer.unref();
    timers.set(matchId, state);

    // Kick off first ball shortly after start without waiting a full interval if match has 0 balls
    void Match.findOne({ matchId })
      .lean()
      .then((m) => {
        if (m && m.lastSeq === 0 && state.running) {
          return tick();
        }
      })
      .catch(() => {});

    return getStatus(matchId);
  };

  const stop = (matchId) => {
    const existing = timers.get(matchId);
    if (existing) {
      existing.running = false;
      clearInterval(existing.timer);
      timers.delete(matchId);
    }
    const dt = resetDelayTimers.get(matchId);
    if (dt) {
      clearTimeout(dt);
      resetDelayTimers.delete(matchId);
    }
    return getStatus(matchId);
  };

  const stopAll = () => {
    for (const matchId of [...timers.keys()]) {
      stop(matchId);
    }
  };

  return {
    start,
    stop,
    stopAll,
    resetMatchForNewEdition,
    generateNextBall,
    isRunning,
    getStatus,
  };
}
