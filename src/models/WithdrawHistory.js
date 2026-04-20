const mongoose = require('mongoose');

const withdrawHistorySchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, 'Email is required.'],
      trim: true,
      lowercase: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address.'],
    },
    rewardId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Reward',
      default: null,
      index: true,
    },
    amount: {
      type: Number,
      min: 0,
      default: 0,
    },
    wallet: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      enum: ['pending', 'completed', 'rejected'],
      default: 'pending',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    withdrawalDate: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'withdrawhistory',
    timestamps: true,
  }
);

withdrawHistorySchema.index({ email: 1 });
withdrawHistorySchema.index({ email: 1, status: 1 });

module.exports =
  mongoose.models.WithdrawHistory ||
  mongoose.model('WithdrawHistory', withdrawHistorySchema);
