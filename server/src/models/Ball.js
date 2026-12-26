import mongoose from 'mongoose';

const ballSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      index: true,
    },
    edition: {
      type: Number,
      default: 1,
      index: true,
    },
    innings: {
      type: Number,
      required: true,
      min: 1,
      max: 2,
    },
    seq: {
      type: Number,
      required: true,
      min: 1,
    },
    over: {
      type: Number,
      required: true,
      min: 1,
    },
    ball: {
      type: Number,
      required: true,
      min: 0,
      max: 6,
    },
    displayOver: {
      type: String,
      required: true,
    },
    batter: {
      type: String,
      required: true,
      trim: true,
    },
    nonStriker: {
      type: String,
      default: '',
      trim: true,
    },
    bowler: {
      type: String,
      required: true,
      trim: true,
    },
    runs: {
      type: Number,
      required: true,
      min: 0,
      max: 6,
    },
    extras: {
      type: Number,
      default: 0,
      min: 0,
    },
    extraType: {
      type: String,
      enum: [null, 'wide', 'no-ball', 'bye', 'leg-bye'],
      default: null,
    },
    isWicket: {
      type: Boolean,
      default: false,
    },
    wicketType: {
      type: String,
      default: null,
    },
    dismissedPlayer: {
      type: String,
      default: null,
    },
    isLegal: {
      type: Boolean,
      default: true,
    },
    commentary: {
      type: String,
      default: '',
    },
    commentarySource: {
      type: String,
      enum: ['fallback', 'ai'],
      default: 'fallback',
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  {
    versionKey: false,
  }
);

ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
ballSchema.index({ matchId: 1, edition: 1, innings: 1, over: 1 });
ballSchema.index({ matchId: 1, edition: 1, seq: 1 });

ballSchema.methods.toEventJSON = function () {
  return {
    type: 'ball',
    seq: this.seq,
    matchId: this.matchId,
    edition: this.edition,
    innings: this.innings,
    over: this.over,
    ball: this.ball,
    displayOver: this.displayOver,
    batter: this.batter,
    nonStriker: this.nonStriker,
    bowler: this.bowler,
    runs: this.runs,
    extras: this.extras,
    extraType: this.extraType,
    isWicket: this.isWicket,
    wicketType: this.wicketType,
    dismissedPlayer: this.dismissedPlayer,
    isLegal: this.isLegal,
    commentary: this.commentary,
    commentarySource: this.commentarySource,
    timestamp: this.timestamp instanceof Date ? this.timestamp.toISOString() : new Date(this.timestamp).toISOString(),
  };
};

export const Ball = mongoose.model('Ball', ballSchema);
