import mongoose from 'mongoose';

export const PREDICTION_BUCKETS = ['0-5', '6-10', '11+'];

const predictionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    matchId: {
      type: String,
      required: true,
      index: true,
    },
    edition: {
      type: Number,
      default: 1,
    },
    innings: {
      type: Number,
      required: true,
      min: 1,
      max: 2,
    },
    over: {
      type: Number,
      required: true,
      min: 1,
    },
    bucket: {
      type: String,
      enum: PREDICTION_BUCKETS,
      required: true,
    },
    points: {
      type: Number,
      default: 0,
      min: 0,
    },
    actualRuns: {
      type: Number,
      default: null,
    },
    actualBucket: {
      type: String,
      enum: [...PREDICTION_BUCKETS, null],
      default: null,
    },
    status: {
      type: String,
      enum: ['pending', 'scored'],
      default: 'pending',
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: true },
  }
);

predictionSchema.index(
  { userId: 1, matchId: 1, edition: 1, innings: 1, over: 1 },
  { unique: true }
);
predictionSchema.index({ matchId: 1, edition: 1, innings: 1, over: 1, status: 1 });
predictionSchema.index({ matchId: 1, status: 1, points: -1 });

export const Prediction = mongoose.model('Prediction', predictionSchema);
