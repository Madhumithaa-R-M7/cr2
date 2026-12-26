import { z } from 'zod';
import { Match } from '../models/Match.js';
import { Prediction, PREDICTION_BUCKETS } from '../models/Prediction.js';
import { isOverLocked, getLeaderboard } from '../services/predictionService.js';

const predictionSchema = z.object({
  innings: z.coerce.number().int().min(1).max(2),
  over: z.coerce.number().int().min(1).max(50),
  bucket: z.enum(PREDICTION_BUCKETS, {
    errorMap: () => ({ message: 'Bucket must be one of: "0-5", "6-10", "11+".' }),
  }),
});

export async function createPrediction(req, res, next) {
  try {
    const matchId = req.params.id;
    const parsed = predictionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid prediction payload.',
      });
    }

    const { innings, over, bucket } = parsed.data;
    const match = await Match.findOne({ matchId }).lean();
    if (!match) {
      return res.status(404).json({ error: `Match "${matchId}" not found.` });
    }

    if (over > (match.oversLimit || 20)) {
      return res.status(400).json({
        error: `Over must be between 1 and ${match.oversLimit || 20}.`,
      });
    }

    const edition = match.edition || 1;
    const lockCheck = await isOverLocked(matchId, edition, innings, over);
    if (lockCheck.locked) {
      return res.status(409).json({
        error: lockCheck.reason,
      });
    }

    const existing = await Prediction.findOne({
      userId: req.user._id,
      matchId,
      edition,
      innings,
      over,
    }).lean();

    if (existing) {
      return res.status(409).json({
        error: `You have already submitted a prediction for Innings ${innings}, Over ${over}.`,
      });
    }

    const prediction = await Prediction.create({
      userId: req.user._id,
      matchId,
      edition,
      innings,
      over,
      bucket,
      points: 0,
      status: 'pending',
    });

    return res.status(201).json({
      prediction: {
        id: prediction._id.toString(),
        matchId: prediction.matchId,
        edition: prediction.edition,
        innings: prediction.innings,
        over: prediction.over,
        bucket: prediction.bucket,
        points: prediction.points,
        status: prediction.status,
        actualRuns: prediction.actualRuns,
        actualBucket: prediction.actualBucket,
        createdAt: prediction.createdAt,
      },
    });
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(409).json({
        error: 'Duplicate prediction. Only one prediction per over is allowed.',
      });
    }
    next(err);
  }
}

export async function getMyPredictions(req, res, next) {
  try {
    const matchId = req.params.id;
    const match = await Match.findOne({ matchId }).lean();
    if (!match) {
      return res.status(404).json({ error: `Match "${matchId}" not found.` });
    }

    const predictions = await Prediction.find({
      userId: req.user._id,
      matchId,
      edition: match.edition || 1,
    })
      .sort({ innings: -1, over: -1 })
      .lean();

    return res.status(200).json({
      predictions: predictions.map((p) => ({
        id: p._id.toString(),
        matchId: p.matchId,
        edition: p.edition,
        innings: p.innings,
        over: p.over,
        bucket: p.bucket,
        points: p.points,
        actualRuns: p.actualRuns,
        actualBucket: p.actualBucket,
        status: p.status,
        createdAt: p.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
}

export async function getMatchLeaderboard(req, res, next) {
  try {
    const matchId = req.params.id;
    const match = await Match.findOne({ matchId }).lean();
    if (!match) {
      return res.status(404).json({ error: `Match "${matchId}" not found.` });
    }

    const result = await getLeaderboard(matchId, req.user?._id || null);
    return res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}
