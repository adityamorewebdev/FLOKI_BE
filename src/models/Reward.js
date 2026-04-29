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
    adId: {
      type: String,
      trim: true,
      default: '',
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
    currentMultiplier: {
      type: Number,
      min: 0,
      default: 1,
    },
    // Deprecated legacy field kept temporarily for compatibility with older docs.
    multiplier: {
      type: Number,
      min: 0,
      default: undefined,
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
    type: {
      type: String,
      enum: ['mining', 'bonus', 'referral'],
      default: 'mining',
    },
    selectedHour: {
      type: Number,
      min: 0,
      default: 0,
    },
    totalEarned: {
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
    adsWatchedCount: {
      type: Number,
      min: 0,
      default: 0,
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
  },
  {
    collection: 'rewards',
    timestamps: false,
  }
);

rewardSchema.index({ email: 1 });
rewardSchema.index({ email: 1, status: 1 });
rewardSchema.index({ email: 1, isActive: 1 });

module.exports = mongoose.models.Reward || mongoose.model('Reward', rewardSchema);
