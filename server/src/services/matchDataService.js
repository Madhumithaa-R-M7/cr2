import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { calculateScoreboard } from './scoreboardEngine.js';

export async function getMatchWithScoreboard(matchId) {
  const match = await Match.findOne({ matchId }).lean();
  if (!match) return null;

  const balls = await Ball.find({
    matchId: match.matchId,
    edition: match.edition || 1,
  })
    .sort({ seq: 1 })
    .lean();

  const scoreboard = calculateScoreboard(match, balls);
  return { match, scoreboard, balls };
}

export async function listMatchesWithSummary() {
  const matches = await Match.find().sort({ createdAt: 1 }).lean();
  const summaries = await Promise.all(
    matches.map(async (match) => {
      const balls = await Ball.find({
        matchId: match.matchId,
        edition: match.edition || 1,
      })
        .sort({ seq: 1 })
        .lean();
      return calculateScoreboard(match, balls);
    })
  );
  return summaries;
}
