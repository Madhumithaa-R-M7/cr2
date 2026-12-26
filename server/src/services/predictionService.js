import mongoose from 'mongoose';
import { Ball } from '../models/Ball.js';
import { Match } from '../models/Match.js';
import { Prediction, PREDICTION_BUCKETS } from '../models/Prediction.js';
import { PointsLog } from '../models/PointsLog.js';
import { getBucketForRuns } from './scoreboardEngine.js';

export function computePredictionPoints(predictedBucket, actualBucket) {
  const predictedIdx = PREDICTION_BUCKETS.indexOf(predictedBucket);
  const actualIdx = PREDICTION_BUCKETS.indexOf(actualBucket);
  if (predictedIdx === -1 || actualIdx === -1) return 0;

  const distance = Math.abs(predictedIdx - actualIdx);
  if (distance === 0) return 10;
  if (distance === 1) return 3;
  return 0;
}

/**
 * Score all pending predictions for a completed over.
 * Idempotent: transitions prediction status atomically from 'pending' -> 'scored'.
 */
export async function scoreOverPredictions(matchId, edition, innings, over) {
  const pending = await Prediction.find({
    matchId,
    edition,
    innings,
    over,
    status: 'pending',
  });

  if (pending.length === 0) return { scoredCount: 0, actualRuns: null, actualBucket: null };

  const overBalls = await Ball.find({ matchId, edition, innings, over }).lean();
  const actualRuns = overBalls.reduce(
    (sum, b) => sum + (Number(b.runs) || 0) + (Number(b.extras) || 0),
    0
  );
  const actualBucket = getBucketForRuns(actualRuns);

  let scoredCount = 0;
  for (const pred of pending) {
    const points = computePredictionPoints(pred.bucket, actualBucket);
    const updated = await Prediction.findOneAndUpdate(
      { _id: pred._id, status: 'pending' },
      {
        $set: {
          points,
          actualRuns,
          actualBucket,
          status: 'scored',
        },
      },
      { new: true }
    );

    if (updated) {
      scoredCount += 1;
      try {
        await PointsLog.create({
          userId: updated.userId,
          matchId,
          predictionId: updated._id,
          points,
          reason:
            points === 10
              ? `Exact prediction for Innings ${innings}, Over ${over} (${actualRuns} runs -> ${actualBucket})`
              : points === 3
              ? `Close prediction for Innings ${innings}, Over ${over} (picked ${updated.bucket}, actual ${actualBucket} / ${actualRuns} runs)`
              : `Missed prediction for Innings ${innings}, Over ${over} (picked ${updated.bucket}, actual ${actualBucket} / ${actualRuns} runs)`,
        });
      } catch (err) {
        // Ignore duplicate key error for idempotency
        if (err.code !== 11000) throw err;
      }
    }
  }

  return { scoredCount, actualRuns, actualBucket };
}

/**
 * Check if a given over in a match innings has already started (locked for predictions).
 */
export async function isOverLocked(matchId, edition, innings, over) {
  const match = await Match.findOne({ matchId }).lean();
  if (!match) return { locked: true, reason: 'Match not found.' };
  if (match.status === 'completed') {
    return { locked: true, reason: 'Match is already completed.' };
  }
  if (innings < match.currentInnings) {
    return { locked: true, reason: `Innings ${innings} has already concluded.` };
  }

  const startedBall = await Ball.exists({
    matchId,
    edition,
    innings,
    over,
  });

  if (startedBall) {
    return {
      locked: true,
      reason: `Predictions are locked for Over ${over} because it has already started.`,
    };
  }

  // Also lock if a later over in the same innings already has balls
  const laterBall = await Ball.exists({
    matchId,
    edition,
    innings,
    over: { $gt: over },
  });
  if (laterBall) {
    return {
      locked: true,
      reason: `Predictions are locked for Over ${over} because play has moved past it.`,
    };
  }

  return { locked: false, reason: null };
}

/**
 * Compute live leaderboard from stored Prediction documents.
 */
export async function getLeaderboard(matchId, currentUserId = null) {
  const rows = await Prediction.aggregate([
    { $match: { matchId } },
    {
      $group: {
        _id: '$userId',
        totalPoints: { $sum: '$points' },
        totalPredictions: { $sum: 1 },
        scoredPredictions: {
          $sum: { $cond: [{ $eq: ['$status', 'scored'] }, 1, 0] },
        },
        correctPredictions: {
          $sum: { $cond: [{ $eq: ['$points', 10] }, 1, 0] },
        },
        adjacentPredictions: {
          $sum: { $cond: [{ $eq: ['$points', 3] }, 1, 0] },
        },
      },
    },
    {
      $lookup: {
        from: 'users',
        localField: '_id',
        foreignField: '_id',
        as: 'user',
      },
    },
    { $unwind: '$user' },
    {
      $project: {
        _id: 0,
        userId: { $toString: '$_id' },
        name: '$user.name',
        totalPoints: 1,
        correctPredictions: 1,
        adjacentPredictions: 1,
        scoredPredictions: 1,
        totalPredictions: 1,
      },
    },
    {
      $sort: {
        totalPoints: -1,
        correctPredictions: -1,
        totalPredictions: 1,
        name: 1,
      },
    },
  ]);

  const ranked = rows.map((entry, idx) => ({
    rank: idx + 1,
    ...entry,
    accuracy:
      entry.scoredPredictions > 0
        ? Math.round((entry.correctPredictions / entry.scoredPredictions) * 100)
        : 0,
  }));

  let currentUserRank = null;
  if (currentUserId) {
    const uid =
      currentUserId instanceof mongoose.Types.ObjectId
        ? currentUserId.toString()
        : String(currentUserId);
    currentUserRank = ranked.find((r) => r.userId === uid) || null;
  }

  return {
    leaderboard: ranked,
    currentUserRank,
  };
}
