const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    type: {
      type: String,
      trim: true,
      enum: ['mining_started', 'mining_claimed', 'withdrawal_pending', 'daily_reward', 'mining_completed'],
      required: true,
    },
    title: {
      type: String,
      trim: true,
      required: true,
    },
    body: {
      type: String,
      trim: true,
      required: true,
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    sentAt: {
      type: Date,
      default: null,
    },
    meta: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    collection: 'notifications',
    timestamps: {
      createdAt: 'createdDate',
      updatedAt: 'lastUpdated',
    },
  },
);

notificationSchema.index({ userId: 1, createdDate: -1 });

module.exports =
  mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
