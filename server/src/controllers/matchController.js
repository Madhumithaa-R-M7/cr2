import { Ball } from '../models/Ball.js';
import { Match } from '../models/Match.js';
import { getMatchWithScoreboard, listMatchesWithSummary } from '../services/matchDataService.js';

const BATCH_SIZE = 1000;

export async function listMatches(_req, res, next) {
  try {
    const matches = await listMatchesWithSummary();
    return res.status(200).json({ matches });
  } catch (err) {
    next(err);
  }
}

export async function getMatch(req, res, next) {
  try {
    const matchId = req.params.id;
    const data = await getMatchWithScoreboard(matchId);
    if (!data) {
      return res.status(404).json({ error: `Match "${matchId}" not found.` });
    }

    const simulator = req.app.locals.simulator;
    const wsServer = req.app.locals.wsServer;

    return res.status(200).json({
      match: data.scoreboard,
      ...data.scoreboard,
      simulatorRunning: simulator ? simulator.isRunning(matchId) : false,
      connectedFans: wsServer ? wsServer.getConnectedCount(matchId) : 0,
    });
  } catch (err) {
    next(err);
  }
}

export async function getMatchBalls(req, res, next) {
  try {
    const matchId = req.params.id;
    const match = await Match.findOne({ matchId }).lean();
    if (!match) {
      return res.status(404).json({ error: `Match "${matchId}" not found.` });
    }

    const sinceRaw = req.query.since ?? '0';
    const since = Number(sinceRaw);
    if (!Number.isInteger(since) || since < 0) {
      return res.status(400).json({ error: 'Query parameter "since" must be a non-negative integer.' });
    }

    const optionalLimit = req.query.limit !== undefined ? Number(req.query.limit) : null;
    if (optionalLimit !== null && (!Number.isInteger(optionalLimit) || optionalLimit < 1)) {
      return res.status(400).json({ error: 'Query parameter "limit" must be a positive integer.' });
    }

    // Retrieve balls strictly with seq > since, internally paginated so clients never miss a ball
    const balls = [];
    let cursor = since;
    const hardCap = optionalLimit ? Math.min(optionalLimit, 10000) : 10000;

    while (balls.length < hardCap) {
      const fetchSize = Math.min(BATCH_SIZE, hardCap - balls.length);
      const batch = await Ball.find({
        matchId,
        seq: { $gt: cursor },
      })
        .sort({ seq: 1 })
        .limit(fetchSize)
        .lean();

      if (batch.length === 0) break;

      for (const b of batch) {
        balls.push({
          seq: b.seq,
          matchId: b.matchId,
          edition: b.edition,
          innings: b.innings,
          over: b.over,
          ball: b.ball,
          displayOver: b.displayOver,
          batter: b.batter,
          nonStriker: b.nonStriker,
          bowler: b.bowler,
          runs: b.runs,
          extras: b.extras,
          extraType: b.extraType,
          isWicket: b.isWicket,
          wicketType: b.wicketType,
          dismissedPlayer: b.dismissedPlayer,
          isLegal: b.isLegal,
          commentary: b.commentary,
          commentarySource: b.commentarySource,
          timestamp: b.timestamp instanceof Date ? b.timestamp.toISOString() : new Date(b.timestamp).toISOString(),
        });
      }

      cursor = batch[batch.length - 1].seq;
      if (batch.length < fetchSize) break;
    }

    return res.status(200).json({
      matchId,
      since,
      lastSeq: balls.length > 0 ? balls[balls.length - 1].seq : since,
      balls,
    });
  } catch (err) {
    next(err);
  }
}
