const mongoose = require('mongoose');

const referralEarningSchema = new mongoose.Schema(
  {
    referrerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    referredUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    amountEarned: {
      type: Number,
      min: 0,
      required: true,
      default: 0,
    },
    source: {
      type: String,
      enum: ['mining', 'earning'],
      default: 'mining',
    },
    status: {
      type: String,
      enum: ['claimed', 'withdrawal'],
      default: 'claimed',
      index: true,
    },
    withdrawnAt: {
      type: Date,
      default: null,
    },
    withdrawId: {
      type: String,
      trim: true,
      default: '',
    },
    createdAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    collection: 'referralearnings',
  }
);

referralEarningSchema.index({ referrerId: 1, createdAt: -1 });
referralEarningSchema.index({ referredUserId: 1, createdAt: -1 });

module.exports = mongoose.models.ReferralEarning || mongoose.model('ReferralEarning', referralEarningSchema);
