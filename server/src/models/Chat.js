import mongoose from 'mongoose';

const chatSchema = new mongoose.Schema(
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
    userName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    userRole: {
      type: String,
      enum: ['fan', 'admin'],
      default: 'fan',
    },
    text: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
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

chatSchema.index({ matchId: 1, timestamp: -1 });

chatSchema.methods.toEventJSON = function () {
  return {
    id: this._id.toString(),
    userId: this.userId.toString(),
    matchId: this.matchId,
    userName: this.userName,
    userRole: this.userRole,
    text: this.text,
    timestamp: this.timestamp instanceof Date ? this.timestamp.toISOString() : new Date(this.timestamp).toISOString(),
  };
};

export const Chat = mongoose.model('Chat', chatSchema);
