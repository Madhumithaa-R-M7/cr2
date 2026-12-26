import { z } from 'zod';
import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { User } from '../models/User.js';
import { getMatchWithScoreboard } from '../services/matchDataService.js';
import { getAIStatus, testGeminiConnection } from '../services/aiService.js';

const simulateSchema = z.object({
  action: z.enum(['start', 'stop', 'reset', 'ball']).default('start'),
  intervalMs: z.coerce.number().int().min(500).max(60000).optional(),
});

export async function controlSimulator(req, res, next) {
  try {
    const matchId = req.params.id;
    const match = await Match.findOne({ matchId }).lean();
    if (!match) {
      return res.status(404).json({ error: `Match "${matchId}" not found.` });
    }

    const parsed = simulateSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Invalid simulator action. Allowed actions: start, stop, reset, ball.',
      });
    }

    const { action, intervalMs } = parsed.data;
    const simulator = req.app.locals.simulator;

    if (!simulator) {
      return res.status(503).json({ error: 'Simulator service is not initialized.' });
    }

    if (action === 'start') {
      const status = simulator.start(matchId, intervalMs);
      return res.status(200).json({
        message: `Simulator started for match "${matchId}".`,
        action,
        simulator: status,
      });
    }

    if (action === 'stop') {
      const status = simulator.stop(matchId);
      return res.status(200).json({
        message: `Simulator stopped for match "${matchId}".`,
        action,
        simulator: status,
      });
    }

    if (action === 'reset') {
      const updatedMatch = await simulator.resetMatchForNewEdition(matchId);
      return res.status(200).json({
        message: `Match "${matchId}" reset to new edition #${updatedMatch.edition}. Sequence numbers preserved.`,
        action,
        edition: updatedMatch.edition,
        lastSeq: updatedMatch.lastSeq,
        simulator: simulator.getStatus(matchId),
      });
    }

    if (action === 'ball') {
      const ball = await simulator.generateNextBall(matchId);
      return res.status(200).json({
        message: ball ? `Generated ball seq #${ball.seq}.` : 'Innings transitioned.',
        action,
        ball,
        simulator: simulator.getStatus(matchId),
      });
    }
  } catch (err) {
    next(err);
  }
}

export async function getAdminOverview(req, res, next) {
  try {
    const matchId = req.query.matchId || 'demo';
    const [totalUsers, totalBallsAllTime, matchData, recentBalls] = await Promise.all([
      User.countDocuments(),
      Ball.countDocuments({ matchId }),
      getMatchWithScoreboard(matchId),
      Ball.find({ matchId }).sort({ seq: -1 }).limit(15).lean(),
    ]);

    const wsServer = req.app.locals.wsServer;
    const simulator = req.app.locals.simulator;

    return res.status(200).json({
      totalUsers,
      connectedFans: wsServer ? wsServer.getConnectedCount(matchId) : 0,
      totalConnectedAll: wsServer ? wsServer.getConnectedCount() : 0,
      totalBallsGenerated: totalBallsAllTime,
      matchStatus: matchData?.scoreboard?.status || 'unknown',
      match: matchData?.scoreboard || null,
      simulator: simulator ? simulator.getStatus(matchId) : { running: false },
      aiService: getAIStatus(),
      recentBalls: recentBalls.map((b) => ({
        seq: b.seq,
        edition: b.edition,
        innings: b.innings,
        displayOver: b.displayOver,
        batter: b.batter,
        bowler: b.bowler,
        runs: b.runs,
        extras: b.extras,
        extraType: b.extraType,
        isWicket: b.isWicket,
        isLegal: b.isLegal,
        commentarySource: b.commentarySource,
        timestamp: b.timestamp,
      })),
    });
  } catch (err) {
    next(err);
  }
}

export async function testAdminAI(_req, res, next) {
  try {
    const result = await testGeminiConnection();
    return res.status(result.ok ? 200 : 503).json(result);
  } catch (err) {
    next(err);
  }
}
