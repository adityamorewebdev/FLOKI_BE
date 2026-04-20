const mongoose = require('mongoose');

const multiplierHistorySchema = new mongoose.Schema(
  {
    multiplier: {
      type: Number,
      min: 0,
      default: 1,
    },
    startTime: {
      type: Date,
      default: null,
    },
    endTime: {
      type: Date,
      default: null,
    },
    earnedPoints: {
      type: Number,
      min: 0,
      default: 0,
    },
    expectedPoints: {
      type: Number,
      min: 0,
      default: 0,
    },
    duration: {
      type: Number,
      min: 0,
      default: 0,
    },
    adWatched: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false }
);

const rewardSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, 'Email is required.'],
      trim: true,
      lowercase: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address.'],
    },
    multiplier: {
      type: Number,
      min: 0,
      default: 1,
    },
    multiplierHistory: {
      type: [multiplierHistorySchema],
      default: [],
    },
    status: {
      type: String,
      enum: ['mining', 'claimed', 'withdrawal'],
      default: null,
    },
    isActive: {
      type: Boolean,
      default: false,
    },
    miningStartTime: {
      type: Date,
      default: null,
    },
    miningEndTime: {
      type: Date,
      default: null,
    },
    type: {
      type: String,
      enum: ['mining', 'bonus', 'referral'],
      default: 'mining',
    },
    currentMultiplierStartTime: {
      type: Date,
      default: null,
    },
    selectedHour: {
      type: Number,
      min: 0,
      default: 0,
    },
    selectedMiningPower: {
      type: String,
      trim: true,
      default: '',
    },
    speed: {
      type: String,
      trim: true,
      default: '',
    },
    totalEarned: {
      type: Number,
      min: 0,
      default: 0,
    },
    currentMiningPoints: {
      type: Number,
      min: 0,
      default: 0,
    },
    baseDollarValue: {
      type: Number,
      min: 0,
      default: 0,
    },
    dollarToFlokiRate: {
      type: Number,
      min: 0,
      default: 0,
    },
    isPaidPlan: {
      type: Boolean,
      default: false,
    },
    dollarPlanPerSec: {
      type: Number,
      min: 0,
      default: 0,
    },
    adsWatchedCount: {
      type: Number,
      min: 0,
      default: 0,
    },
    withdrawalDate: {
      type: Date,
      default: null,
    },
    wallet: {
      type: String,
      trim: true,
      default: '',
    },
    withdrawId: {
      type: String,
      trim: true,
      default: '',
    },
    baseRate: {
      type: Number,
      min: 0,
      default: 0,
    },
    claimDate: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'rewards',
    timestamps: {
      createdAt: 'createdDate',
      updatedAt: 'lastUpdated',
    },
  }
);

rewardSchema.index({ email: 1 });
rewardSchema.index({ email: 1, status: 1 });
rewardSchema.index({ email: 1, isActive: 1 });

module.exports = mongoose.models.Reward || mongoose.model('Reward', rewardSchema);
