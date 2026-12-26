import mongoose from 'mongoose';

const matchSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 64,
    },
    title: {
      type: String,
      default: '',
      trim: true,
    },
    venue: {
      type: String,
      default: 'Melbourne Cricket Ground',
      trim: true,
    },
    format: {
      type: String,
      default: 'T20',
      trim: true,
    },
    oversLimit: {
      type: Number,
      default: 20,
      min: 1,
      max: 50,
    },
    teamA: {
      type: String,
      required: true,
      trim: true,
    },
    teamACode: {
      type: String,
      default: 'IND',
      trim: true,
    },
    teamAFlag: {
      type: String,
      default: '🇮🇳',
    },
    teamB: {
      type: String,
      required: true,
      trim: true,
    },
    teamBCode: {
      type: String,
      default: 'AUS',
      trim: true,
    },
    teamBFlag: {
      type: String,
      default: '🇦🇺',
    },
    status: {
      type: String,
      enum: ['live', 'innings_break', 'completed', 'scheduled'],
      default: 'live',
      required: true,
    },
    currentInnings: {
      type: Number,
      default: 1,
      min: 1,
      max: 2,
    },
    totalRuns: {
      type: Number,
      default: 0,
      min: 0,
    },
    wickets: {
      type: Number,
      default: 0,
      min: 0,
      max: 10,
    },
    legalBalls: {
      type: Number,
      default: 0,
      min: 0,
    },
    target: {
      type: Number,
      default: null,
    },
    currentOver: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastSeq: {
      type: Number,
      default: 0,
      min: 0,
    },
    inningsResetSeq: {
      type: Number,
      default: 0,
      min: 0,
    },
    edition: {
      type: Number,
      default: 1,
      min: 1,
    },
    resultText: {
      type: String,
      default: null,
    },
    battingOrderA: {
      type: [String],
      default: [],
    },
    battingOrderB: {
      type: [String],
      default: [],
    },
    bowlersA: {
      type: [String],
      default: [],
    },
    bowlersB: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: true },
  }
);

export const Match = mongoose.model('Match', matchSchema);
