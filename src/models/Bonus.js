const mongoose = require('mongoose');

const bonusSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['claimed', 'withdrawal'],
      default: 'claimed',
      index: true,
    },
    totalEarned: {
      type: Number,
      required: true,
      min: 0,
    },
    withdrawId: {
      type: String,
      trim: true,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    collection: 'bonus_rewards',
    timestamps: true,
  }
);

module.exports = mongoose.models.Bonus || mongoose.model('Bonus', bonusSchema);
