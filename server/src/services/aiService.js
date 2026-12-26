import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';

let aiClient = null;
let aiInitialized = false;
let initializedKey = '';

const DEFAULT_COOLDOWN_MS = 60 * 1000;
const INVALID_KEY_COOLDOWN_MS = 5 * 60 * 1000;

const aiState = {
  cooldownUntil: 0,
  successCount: 0,
  failureCount: 0,
  quotaHits: 0,
  lastSuccessAt: null,
  lastErrorType: null,
  lastError: null,
  lastErrorAt: null,
};

function sanitizeErrorMessage(msg) {
  return String(msg || 'Unknown AI error')
    .replace(/AQ\.[A-Za-z0-9._-]+/g, '[REDACTED]')
    .replace(/AIza[A-Za-z0-9_-]+/g, '[REDACTED]')
    .slice(0, 220);
}

function classifyGeminiError(err) {
  const status = err?.status || err?.code || null;
  const rawMsg = String(err?.message || '');
  const lower = rawMsg.toLowerCase();

  if (
    status === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit')
  ) {
    // Parse retryDelay if Google returns e.g. "retry in 42s" or `"retryDelay":"45s"`
    let retryMs = DEFAULT_COOLDOWN_MS;
    const retryMatch = rawMsg.match(/retry(?:delay)?["'\s:in]+(\d+(?:\.\d+)?)s/i);
    if (retryMatch) {
      const secs = Math.min(300, Math.max(15, Math.ceil(Number(retryMatch[1]))));
      retryMs = secs * 1000;
    }
    return {
      type: 'quota_exceeded',
      cooldownMs: retryMs,
      message: 'Gemini free-tier quota or rate limit reached. Temporarily using fallback mode.',
    };
  }

  if (status === 401 || status === 403 || lower.includes('api key not valid') || lower.includes('permission_denied')) {
    return {
      type: 'auth_error',
      cooldownMs: INVALID_KEY_COOLDOWN_MS,
      message: 'Gemini API key was rejected or lacks permission. Check GEMINI_API_KEY in server/.env.',
    };
  }

  if (status === 404 || lower.includes('no longer available') || lower.includes('not_found')) {
    return {
      type: 'model_not_found',
      cooldownMs: INVALID_KEY_COOLDOWN_MS,
      message: `Configured Gemini model "${env.GEMINI_MODEL}" was not found. Update GEMINI_MODEL in server/.env.`,
    };
  }

  if (lower.includes('timed out')) {
    return {
      type: 'timeout',
      cooldownMs: 0,
      message: 'Gemini request timed out. Using fallback response.',
    };
  }

  return {
    type: 'request_failed',
    cooldownMs: 0,
    message: sanitizeErrorMessage(rawMsg),
  };
}

function recordSuccess() {
  aiState.successCount += 1;
  aiState.lastSuccessAt = new Date().toISOString();
  aiState.cooldownUntil = 0;
  aiState.lastErrorType = null;
  aiState.lastError = null;
  aiState.lastErrorAt = null;
}

function recordFailure(contextLabel, err) {
  const info = classifyGeminiError(err);
  aiState.failureCount += 1;
  if (info.type === 'quota_exceeded') aiState.quotaHits += 1;
  aiState.lastErrorType = info.type;
  aiState.lastError = info.message;
  aiState.lastErrorAt = new Date().toISOString();
  if (info.cooldownMs > 0) {
    aiState.cooldownUntil = Math.max(aiState.cooldownUntil, Date.now() + info.cooldownMs);
  }
  console.warn(`[AIService] ${contextLabel} fallback (${info.type}): ${info.message}`);
  return info;
}

function isInCooldown() {
  return aiState.cooldownUntil > Date.now();
}

function getClient() {
  const currentKey = (env.GEMINI_API_KEY || '').trim();
  if (aiInitialized && initializedKey === currentKey) return aiClient;
  aiInitialized = true;
  initializedKey = currentKey;
  aiClient = null;
  if (currentKey.length > 0) {
    try {
      aiClient = new GoogleGenAI({ apiKey: currentKey });
    } catch (err) {
      console.warn('[AIService] Failed to initialize Gemini client:', sanitizeErrorMessage(err.message));
      aiClient = null;
    }
  }
  return aiClient;
}

export function getAIStatus() {
  const configured = Boolean(env.GEMINI_API_KEY && env.GEMINI_API_KEY.trim().length > 0);
  const cooldownSecondsRemaining = Math.max(0, Math.ceil((aiState.cooldownUntil - Date.now()) / 1000));
  const mode = !configured
    ? 'fallback'
    : cooldownSecondsRemaining > 0
    ? 'cooldown'
    : 'live';

  return {
    configured,
    provider: 'Google Gemini (@google/genai)',
    model: env.GEMINI_MODEL,
    mode,
    cooldownSecondsRemaining,
    stats: {
      successCount: aiState.successCount,
      failureCount: aiState.failureCount,
      quotaHits: aiState.quotaHits,
      lastSuccessAt: aiState.lastSuccessAt,
      lastErrorType: aiState.lastErrorType,
      lastError: aiState.lastError,
      lastErrorAt: aiState.lastErrorAt,
    },
  };
}

/**
 * Active connectivity probe for admins (bypasses cooldown).
 * Never leaks GEMINI_API_KEY.
 */
export async function testGeminiConnection() {
  const client = getClient();
  if (!client) {
    return {
      ok: false,
      mode: 'fallback',
      model: env.GEMINI_MODEL,
      error: 'GEMINI_API_KEY is not configured in server environment variables.',
      status: getAIStatus(),
    };
  }

  try {
    const response = await withTimeout(
      client.models.generateContent({
        model: env.GEMINI_MODEL,
        contents: 'Reply with ONLY the word OK.',
      }),
      8000
    );
    const reply = (response?.text || '').trim();
    recordSuccess();
    return {
      ok: true,
      mode: 'live',
      model: env.GEMINI_MODEL,
      reply,
      status: getAIStatus(),
    };
  } catch (err) {
    const info = recordFailure('Connectivity test', err);
    return {
      ok: false,
      mode: isInCooldown() ? 'cooldown' : 'fallback',
      model: env.GEMINI_MODEL,
      errorType: info.type,
      error: info.message,
      status: getAIStatus(),
    };
  }
}

// ---------- Fallback Commentary ----------
const COMMENTARY_TEMPLATES = {
  wicket: [
    (b) => `OUT! ${b.bowler} strikes! ${b.dismissedPlayer || b.batter} is dismissed (${b.wicketType || 'caught'}). Big breakthrough!`,
    (b) => `WICKET! ${b.dismissedPlayer || b.batter} departs (${b.wicketType || 'bowled'}) off ${b.bowler}. The crowd erupts!`,
  ],
  six: [
    (b) => `SIX! Magnificent strike from ${b.batter} off ${b.bowler} — launched cleanly over the rope!`,
    (b) => `BOOM! ${b.batter} sends ${b.bowler} into the stands for a towering maximum!`,
  ],
  four: [
    (b) => `FOUR! Crisp timing from ${b.batter} against ${b.bowler}, racing away to the boundary.`,
    (b) => `BOUNDARY! ${b.batter} finds the gap off ${b.bowler} for four effortless runs.`,
  ],
  wide: [
    (b) => `Wide ball from ${b.bowler}. Strays outside the tramline, ${b.extras} extra run added.`,
  ],
  'no-ball': [
    (b) => `No-ball called against ${b.bowler}! ${b.extras} extra run${b.runs > 0 ? ` plus ${b.runs} off the bat` : ''}.`,
  ],
  bye: [
    (b) => `Byes taken! ${b.extras} extra run${b.extras > 1 ? 's' : ''} sneaked past the keeper off ${b.bowler}.`,
  ],
  'leg-bye': [
    (b) => `Leg-bye signaled. ${b.extras} extra run${b.extras > 1 ? 's' : ''} off the pads against ${b.bowler}.`,
  ],
  three: [
    (b) => `Great running! ${b.batter} works ${b.bowler} into the deep and comes back for three.`,
  ],
  two: [
    (b) => `Solid placement by ${b.batter} off ${b.bowler} for a comfortable couple of runs.`,
  ],
  one: [
    (b) => `Smart rotation. ${b.batter} tucks ${b.bowler} into the gap for a quick single.`,
  ],
  dot: [
    (b) => `Dot ball. Tight line and length from ${b.bowler}, defended solidly by ${b.batter}.`,
    (b) => `No run. ${b.bowler} keeps the pressure on ${b.batter} with a disciplined delivery.`,
  ],
};

export function generateFallbackCommentary(ball) {
  let pool;
  if (ball.isWicket) pool = COMMENTARY_TEMPLATES.wicket;
  else if (ball.extraType === 'wide') pool = COMMENTARY_TEMPLATES.wide;
  else if (ball.extraType === 'no-ball') pool = COMMENTARY_TEMPLATES['no-ball'];
  else if (ball.extraType === 'bye') pool = COMMENTARY_TEMPLATES.bye;
  else if (ball.extraType === 'leg-bye') pool = COMMENTARY_TEMPLATES['leg-bye'];
  else if (ball.runs === 6) pool = COMMENTARY_TEMPLATES.six;
  else if (ball.runs === 4) pool = COMMENTARY_TEMPLATES.four;
  else if (ball.runs === 3) pool = COMMENTARY_TEMPLATES.three;
  else if (ball.runs === 2) pool = COMMENTARY_TEMPLATES.two;
  else if (ball.runs === 1) pool = COMMENTARY_TEMPLATES.one;
  else pool = COMMENTARY_TEMPLATES.dot;

  const index = Math.abs(Number(ball.seq) || 0) % pool.length;
  return pool[index](ball);
}

/**
 * Generate one concise commentary line for a single delivery using Gemini.
 * Never throws; falls back cleanly to deterministic cricket commentary.
 */
export async function generateBallCommentary(ball) {
  const client = getClient();
  if (!client || isInCooldown()) {
    return { text: generateFallbackCommentary(ball), source: 'fallback' };
  }

  try {
    const ballSummary = {
      over: ball.over,
      ball: ball.ball,
      displayOver: ball.displayOver,
      batter: ball.batter,
      bowler: ball.bowler,
      runs: ball.runs,
      extras: ball.extras,
      extraType: ball.extraType || null,
      isWicket: ball.isWicket,
      wicketType: ball.wicketType || null,
      dismissedPlayer: ball.dismissedPlayer || null,
      isLegal: ball.isLegal,
    };

    const response = await withTimeout(
      client.models.generateContent({
        model: env.GEMINI_MODEL,
        contents: `Write ONE punchy, realistic cricket TV commentary sentence (max 22 words) for ONLY this delivery. Do not invent any career stats, totals, or events not in the JSON.\nDelivery JSON: ${JSON.stringify(ballSummary)}`,
      }),
      6000
    );

    const text = (response?.text || '').replace(/^["']|["']$/g, '').replace(/\s+/g, ' ').trim();
    if (!text) {
      return { text: generateFallbackCommentary(ball), source: 'fallback' };
    }
    recordSuccess();
    return { text: text.slice(0, 260), source: 'ai' };
  } catch (err) {
    recordFailure('Commentary', err);
    return { text: generateFallbackCommentary(ball), source: 'fallback' };
  }
}

// ---------- Moderation ----------
const ABUSIVE_PATTERNS = [
  /\bf+u+c+k+\w*/i,
  /\bs+h+i+t+\w*/i,
  /\bb+i+t+c+h+\w*/i,
  /\ba+s+s+h+o+l+e+\w*/i,
  /\bb+a+s+t+a+r+d+\w*/i,
  /\bd+i+c+k+\w*/i,
  /\bc+u+n+t+\w*/i,
  /\bm+o+t+h+e+r+f+u+c+k\w*/i,
  /\bkill\s+yourself\b/i,
  /\bi[' ]?ll\s+kill\s+you\b/i,
  /\bgo\s+die\b/i,
  /\bretard(ed)?\b/i,
  /\bslut\b/i,
  /\bwhore\b/i,
  /\bn+i+g+g+\w*/i,
  /\bf+a+g+g?o+t+\w*/i,
  /\byou\s+are\s+(trash|garbage|scum|idiots?|morons?)\b/i,
];

export function fallbackModerationCheck(text) {
  const normalized = String(text || '');
  for (const pattern of ABUSIVE_PATTERNS) {
    if (pattern.test(normalized)) {
      return {
        allowed: false,
        reason: 'Message rejected by moderation filter for abusive or offensive language.',
        source: 'fallback',
      };
    }
  }
  return { allowed: true, reason: null, source: 'fallback' };
}

/**
 * Moderate fan chat text using Gemini + deterministic safety filter.
 * Always checks fast deterministic blocklist first, then Gemini when configured.
 */
export async function moderateChatMessage(text) {
  const localCheck = fallbackModerationCheck(text);
  if (!localCheck.allowed) {
    return localCheck;
  }

  const client = getClient();
  if (!client || isInCooldown()) {
    return localCheck;
  }

  try {
    const response = await withTimeout(
      client.models.generateContent({
        model: env.GEMINI_MODEL,
        contents: `You are a content moderation classifier for a live sports fan chat. Friendly cricket banter like "What a six!", "Come on India!", "Great bowling!" is ALLOWED. Profanity, slurs, harassment, hate speech, threats, or personal abuse are BLOCKED.
Respond ONLY with valid JSON: {"allowed": true} or {"allowed": false, "reason": "short reason"}.
Message to check: ${JSON.stringify(String(text))}`,
      }),
      5000
    );

    const raw = (response?.text || '').trim();
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      recordSuccess();
      if (parsed.allowed === false) {
        return {
          allowed: false,
          reason: parsed.reason || 'Message violates community guidelines.',
          source: 'ai',
        };
      }
      if (parsed.allowed === true) {
        return { allowed: true, reason: null, source: 'ai' };
      }
    }
    return localCheck;
  } catch (err) {
    recordFailure('Moderation', err);
    return localCheck;
  }
}

// ---------- Grounded Ask the Match ----------
const ASK_SYSTEM_INSTRUCTION =
  "You are Krikbuzz Live's cricket match assistant. Answer only using the verified match data provided. Never invent scores, wickets, overs, player statistics or match events. If the provided information does not answer the question, clearly state that the data is unavailable.";

/**
 * Build deterministic, verified answers for common factual questions.
 * Used both directly when Gemini is unavailable and as verified facts inside Gemini prompt.
 */
export function buildVerifiedFacts(scoreboard, recentBalls = []) {
  const activeInnings =
    scoreboard.innings.find((i) => i.inningsNumber === scoreboard.currentInnings) ||
    scoreboard.innings[0];

  const completedOvers = activeInnings.oversSummary.filter((o) => o.isComplete);
  const previousOver =
    completedOvers.length > 0
      ? completedOvers[completedOvers.length - 1]
      : activeInnings.oversSummary.length > 0
        ? activeInnings.oversSummary[activeInnings.oversSummary.length - 1]
        : null;

  const teamTotals = scoreboard.innings
    .filter((i) => i.totalDeliveries > 0 || i.inningsNumber === scoreboard.currentInnings)
    .map((i) => ({
      innings: i.inningsNumber,
      team: i.battingTeam,
      runs: i.totalRuns,
      wickets: i.wickets,
      overs: i.overs,
      legalBalls: i.legalBalls,
      runRate: i.runRate,
      fours: i.fours,
      sixes: i.sixes,
      extras: i.extras,
    }));

  return {
    matchTitle: scoreboard.title,
    venue: scoreboard.venue,
    status: scoreboard.status,
    resultText: scoreboard.resultText,
    teams: { teamA: scoreboard.teamA, teamB: scoreboard.teamB },
    currentInnings: scoreboard.currentInnings,
    battingTeam: scoreboard.battingTeam,
    bowlingTeam: scoreboard.bowlingTeam,
    currentScore: `${scoreboard.totalRuns}/${scoreboard.wickets}`,
    runs: scoreboard.totalRuns,
    wickets: scoreboard.wickets,
    overs: scoreboard.overs,
    legalBalls: scoreboard.legalBalls,
    runRate: scoreboard.runRate,
    target: scoreboard.target,
    runsNeeded: scoreboard.runsNeeded,
    ballsRemaining: scoreboard.ballsRemaining,
    requiredRunRate: scoreboard.requiredRunRate,
    topScorer: scoreboard.topScorer
      ? {
        name: scoreboard.topScorer.name,
        team: scoreboard.topScorer.team,
        runs: scoreboard.topScorer.runs,
        balls: scoreboard.topScorer.balls,
        fours: scoreboard.topScorer.fours,
        sixes: scoreboard.topScorer.sixes,
        strikeRate: scoreboard.topScorer.strikeRate,
      }
      : null,
    mostSixes: scoreboard.mostSixes
      ? {
        name: scoreboard.mostSixes.name,
        team: scoreboard.mostSixes.team,
        sixes: scoreboard.mostSixes.sixes,
        runs: scoreboard.mostSixes.runs,
      }
      : null,
    bestBowler: scoreboard.bestBowler
      ? {
        name: scoreboard.bestBowler.name,
        team: scoreboard.bestBowler.team,
        wickets: scoreboard.bestBowler.wickets,
        runsConceded: scoreboard.bestBowler.runsConceded,
        overs: scoreboard.bestBowler.overs,
        economy: scoreboard.bestBowler.economy,
      }
      : null,
    currentBatters: scoreboard.currentBatters.map((b) => ({
      name: b.name,
      runs: b.runs,
      balls: b.balls,
      onStrike: b.onStrike,
    })),
    currentBowler: scoreboard.currentBowler
      ? {
        name: scoreboard.currentBowler.name,
        overs: scoreboard.currentBowler.overs,
        runsConceded: scoreboard.currentBowler.runsConceded,
        wickets: scoreboard.currentBowler.wickets,
        economy: scoreboard.currentBowler.economy,
      }
      : null,
    previousOver: previousOver
      ? {
        over: previousOver.over,
        bowler: previousOver.bowler,
        runs: previousOver.runs,
        wickets: previousOver.wickets,
        deliveries: previousOver.deliveries.map((d) => d.label),
        isComplete: previousOver.isComplete,
      }
      : null,
    teamTotals,
    totalBallsRecorded: scoreboard.totalDeliveries,
    recentDeliveries: recentBalls.slice(-6).map((b) => ({
      displayOver: b.displayOver,
      batter: b.batter,
      bowler: b.bowler,
      runs: b.runs,
      extras: b.extras,
      extraType: b.extraType,
      isWicket: b.isWicket,
    })),
  };
}

export function deterministicAnswer(question, facts) {
  const q = String(question || '').toLowerCase().trim();

  if (facts.totalBallsRecorded === 0) {
    return `No deliveries have been bowled yet in ${facts.matchTitle} (${facts.teams.teamA} vs ${facts.teams.teamB}). Match statistics cannot be determined until play begins.`;
  }

  // Team-specific score lookup (e.g., "how many runs has India scored?")
  const teamA = facts.teams.teamA.toLowerCase();
  const teamB = facts.teams.teamB.toLowerCase();
  if ((q.includes('score') || q.includes('run')) && q.includes(teamA)) {
    const t = facts.teamTotals.find((i) => i.team.toLowerCase() === teamA);
    if (!t) return `${facts.teams.teamA} has not batted yet, so their score is unavailable.`;
    return `${t.team} have scored ${t.runs}/${t.wickets} in ${t.overs} overs (run rate: ${t.runRate}).`;
  }
  if ((q.includes('score') || q.includes('run')) && q.includes(teamB)) {
    const t = facts.teamTotals.find((i) => i.team.toLowerCase() === teamB);
    if (!t) return `${facts.teams.teamB} has not batted yet, so their score is unavailable.`;
    return `${t.team} have scored ${t.runs}/${t.wickets} in ${t.overs} overs (run rate: ${t.runRate}).`;
  }

  if (q.includes('top scorer') || q.includes('highest scorer') || q.includes('most runs') || q.includes('leading run')) {
    if (!facts.topScorer) return 'Top scorer data is unavailable from the current match records.';
    const s = facts.topScorer;
    return `The top scorer is ${s.name} (${s.team}) with ${s.runs} runs off ${s.balls} balls (${s.fours} fours, ${s.sixes} sixes, SR ${s.strikeRate}).`;
  }

  if (q.includes('most six') || q.includes('sixes')) {
    if (!facts.mostSixes) return 'No sixes have been recorded yet in this match.';
    return `${facts.mostSixes.name} (${facts.mostSixes.team}) has hit the most sixes with ${facts.mostSixes.sixes} six${facts.mostSixes.sixes === 1 ? '' : 'es'} (${facts.mostSixes.runs} runs).`;
  }

  if (q.includes('best bowler') || q.includes('most wicket') || q.includes('top bowler') || q.includes('leading wicket')) {
    if (!facts.bestBowler) return 'No wickets have been taken yet, so the best bowler cannot be determined.';
    const bw = facts.bestBowler;
    return `The leading bowler is ${bw.name} (${bw.team}) with ${bw.wickets} wicket${bw.wickets === 1 ? '' : 's'} for ${bw.runsConceded} runs in ${bw.overs} overs (economy ${bw.economy}).`;
  }

  if (q.includes('wicket')) {
    return `${facts.wickets} wicket${facts.wickets === 1 ? '' : 's'} ${facts.wickets === 1 ? 'has' : 'have'} fallen in the current innings (${facts.battingTeam} ${facts.currentScore} in ${facts.overs} overs).`;
  }

  if (q.includes('required run rate') || q.includes('rrr') || q.includes('target') || q.includes('need')) {
    if (facts.target === null) {
      return `No target has been set yet because this is the first innings (${facts.battingTeam} ${facts.currentScore} in ${facts.overs} overs).`;
    }
    return `The target is ${facts.target}. ${facts.battingTeam} need ${facts.runsNeeded} more runs from ${facts.ballsRemaining} balls (required run rate: ${facts.requiredRunRate}).`;
  }

  if (q.includes('run rate') || q.includes('crr')) {
    return `The current run rate is ${facts.runRate} (${facts.battingTeam} ${facts.currentScore} in ${facts.overs} overs).`;
  }

  if (q.includes('previous over') || q.includes('last over')) {
    if (!facts.previousOver) return 'Previous over data is not yet available.';
    const ov = facts.previousOver;
    return `In Over ${ov.over} (bowled by ${ov.bowler}), ${ov.runs} runs were scored and ${ov.wickets} wicket${ov.wickets === 1 ? '' : 's'} fell. Deliveries: ${ov.deliveries.join(', ')}.`;
  }

  if (q.includes('over')) {
    return `${facts.overs} overs have been bowled in the current innings (${facts.legalBalls} legal balls).`;
  }

  if (q.includes('score') || q.includes('total')) {
    return `${facts.battingTeam} are currently ${facts.currentScore} after ${facts.overs} overs (run rate: ${facts.runRate}).`;
  }

  if (q.includes('batting') || q.includes('crease') || q.includes('striker')) {
    if (facts.currentBatters.length === 0) return 'Current batter data is unavailable.';
    const text = facts.currentBatters
      .map((b) => `${b.name}${b.onStrike ? '*' : ''} (${b.runs} off ${b.balls})`)
      .join(' and ');
    return `Currently at the crease: ${text}.`;
  }

  if (q.includes('bowling') || q.includes('bowler')) {
    if (!facts.currentBowler) return 'Current bowler data is unavailable.';
    const bw = facts.currentBowler;
    return `Currently bowling: ${bw.name} (${bw.wickets}/${bw.runsConceded} in ${bw.overs} overs, econ ${bw.economy}).`;
  }

  // Unrecognized or out-of-scope question: be honest!
  if (
    q.includes('weather') ||
    q.includes('pitch') ||
    q.includes('umpire') ||
    q.includes('toss') ||
    q.includes('injury') ||
    q.includes('audience') ||
    q.includes('stadium capacity') ||
    q.includes('career') ||
    q.includes('next match')
  ) {
    return 'That information cannot be determined from the available match data.';
  }

  return `Based on the current verified match data: ${facts.battingTeam} are ${facts.currentScore} in ${facts.overs} overs (RR: ${facts.runRate})${facts.topScorer ? `. Top scorer: ${facts.topScorer.name} (${facts.topScorer.runs} off ${facts.topScorer.balls})` : ''}. If you asked for a specific detail not shown here, it cannot be determined from the available match data.`;
}

export async function answerMatchQuestion(question, scoreboard, recentBalls = []) {
  const facts = buildVerifiedFacts(scoreboard, recentBalls);
  const client = getClient();

  if (!client || isInCooldown()) {
    return {
      answer: deterministicAnswer(question, facts),
      source: 'deterministic',
      factsUsed: {
        currentScore: facts.currentScore,
        overs: facts.overs,
        runRate: facts.runRate,
        battingTeam: facts.battingTeam,
      },
    };
  }

  try {
    const response = await withTimeout(
      client.models.generateContent({
        model: env.GEMINI_MODEL,
        config: {
          systemInstruction: ASK_SYSTEM_INSTRUCTION,
          temperature: 0.1,
        },
        contents: `Verified match data (JSON):
${JSON.stringify(facts, null, 2)}

User question: ${question}

Answer concisely in 1-3 sentences using strictly the verified numbers above. If the data does not answer the question, explicitly state that it cannot be determined from the available match data.`,
      }),
      8000
    );

    const text = (response?.text || '').trim();
    if (!text) {
      return {
        answer: deterministicAnswer(question, facts),
        source: 'deterministic',
      };
    }

    recordSuccess();
    return {
      answer: text,
      source: 'ai',
      factsUsed: {
        currentScore: facts.currentScore,
        overs: facts.overs,
        runRate: facts.runRate,
        battingTeam: facts.battingTeam,
      },
    };
  } catch (err) {
    recordFailure('Ask Match', err);
    return {
      answer: deterministicAnswer(question, facts),
      source: 'deterministic',
    };
  }
}

// ---------- Bonus: AI Innings Summary ----------
export async function generateInningsSummary(scoreboard, inningsNum = 1) {
  const inn = scoreboard.innings.find((i) => i.inningsNumber === inningsNum);
  if (!inn || inn.totalDeliveries === 0) {
    return {
      summary: `Innings ${inningsNum} has not started yet, so no highlights are available.`,
      highlights: [],
      source: 'deterministic',
    };
  }

  const topBat = [...inn.batters].sort((a, b) => b.runs - a.runs)[0];
  const topBowl = [...inn.bowlers].sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded)[0];
  const biggestOver = [...inn.oversSummary].sort((a, b) => b.runs - a.runs)[0];

  const fallbackHighlights = [
    topBat
      ? `${topBat.name} led the batting with ${topBat.runs} run${topBat.runs === 1 ? '' : 's'} off ${topBat.balls} ball${topBat.balls === 1 ? '' : 's'} (${topBat.fours} four${topBat.fours === 1 ? '' : 's'}, ${topBat.sixes} six${topBat.sixes === 1 ? '' : 'es'}).`
      : null,
    topBowl && topBowl.wickets > 0
      ? `${topBowl.name} starred with the ball taking ${topBowl.wickets}/${topBowl.runsConceded} in ${topBowl.overs} overs.`
      : `${inn.battingTeam} kept wickets intact with ${inn.wickets} lost in ${inn.overs} overs.`,
    biggestOver
      ? `Over ${biggestOver.over} was the most productive over, yielding ${biggestOver.runs} run${biggestOver.runs === 1 ? '' : 's'}.`
      : `${inn.fours} four${inn.fours === 1 ? '' : 's'} and ${inn.sixes} six${inn.sixes === 1 ? '' : 'es'} struck in the innings.`,
  ].filter(Boolean);

  const fallbackSummary = `${inn.battingTeam} posted ${inn.totalRuns}/${inn.wickets} in ${inn.overs} overs at a run rate of ${inn.runRate}, including ${inn.extras.total} extras.`;

  const client = getClient();
  if (!client || isInCooldown()) {
    return {
      summary: fallbackSummary,
      highlights: fallbackHighlights.slice(0, 3),
      source: 'deterministic',
    };
  }

  try {
    const context = {
      team: inn.battingTeam,
      score: `${inn.totalRuns}/${inn.wickets}`,
      overs: inn.overs,
      runRate: inn.runRate,
      fours: inn.fours,
      sixes: inn.sixes,
      extras: inn.extras.total,
      topBatter: topBat || null,
      topBowler: topBowl || null,
      biggestOver: biggestOver ? { over: biggestOver.over, runs: biggestOver.runs, wickets: biggestOver.wickets } : null,
      fallOfWickets: inn.fallOfWickets.slice(0, 10),
    };

    const response = await withTimeout(
      client.models.generateContent({
        model: env.GEMINI_MODEL,
        config: {
          systemInstruction: ASK_SYSTEM_INSTRUCTION,
          temperature: 0.2,
        },
        contents: `Create a brief innings summary and exactly 3 major highlights strictly from this JSON. Respond ONLY with valid JSON: {"summary": "...", "highlights": ["...", "...", "..."]}.
Data: ${JSON.stringify(context)}`,
      }),
      8000
    );

    const raw = (response?.text || '').trim();
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      if (parsed.summary && Array.isArray(parsed.highlights) && parsed.highlights.length > 0) {
        recordSuccess();
        return {
          summary: String(parsed.summary),
          highlights: parsed.highlights.slice(0, 3).map(String),
          source: 'ai',
        };
      }
    }
    return { summary: fallbackSummary, highlights: fallbackHighlights.slice(0, 3), source: 'deterministic' };
  } catch (err) {
    recordFailure('Innings summary', err);
    return { summary: fallbackSummary, highlights: fallbackHighlights.slice(0, 3), source: 'deterministic' };
  }
}

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`AI request timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
