const mongoose = require('mongoose');

const dailyRewardSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, 'Email is required.'],
      trim: true,
      lowercase: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address.'],
    },
    dayNumber: {
      type: Number,
      required: [true, 'Day number is required.'],
      min: 1,
      max: 7,
    },
    status: {
      type: String,
      enum: ['claimed', 'withdrawal'],
      default: 'claimed',
    },
    claimedAt: {
      type: Date,
      default: Date.now,
    },
    totalEarned: {
      type: Number,
      default: 0,
      min: 0,
    },
    withdrawalDate: {
      type: Date,
      default: null,
    },
    transactionId: {
      type: String,
      unique: true,
      required: false,
    },
    adWatched: {
      type: Boolean,
      default: false,
    },
    adId: {
      type: String,
      trim: true,
      default: '',
    },
    withdrawId: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    collection: 'dailyrewards',
    timestamps: {
      createdAt: 'createdDate',
      updatedAt: 'lastUpdated',
    },
  }
);

dailyRewardSchema.index({ email: 1 });
dailyRewardSchema.index({ email: 1, dayNumber: 1 });
dailyRewardSchema.index({ email: 1, status: 1 });

module.exports =
  mongoose.models.DailyReward || mongoose.model('DailyReward', dailyRewardSchema);
