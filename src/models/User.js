const mongoose = require('mongoose');

const deviceSchema = new mongoose.Schema(
  {
    deviceId: {
      type: String,
      trim: true,
      default: '',
    },
    deviceName: {
      type: String,
      trim: true,
      default: '',
    },
    model: {
      type: String,
      trim: true,
      default: '',
    },
    brand: {
      type: String,
      trim: true,
      default: '',
    },
    systemVersion: {
      type: String,
      trim: true,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastSeen: {
      type: Date,
      default: null,
    },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    uid: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    firebaseUID: {
      type: String,
      trim: true,
      default: undefined,
    },
    email: {
      type: String,
      required: [true, 'Email is required.'],
      unique: true,
      index: true,
      trim: true,
      lowercase: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address.'],
    },
    name: {
      type: String,
      trim: true,
      default: '',
    },
    accountType: {
      type: String,
      required: [true, 'Account type is required.'],
      enum: ['google', 'email'],
    },
    imageUrl: {
      type: String,
      trim: true,
      default: '',
    },
    wallet: {
      type: String,
      trim: true,
      default: '',
    },
    referralCode: {
      type: String,
      uppercase: true,
      trim: true,
      default: '',
    },
    fcmToken: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      trim: true,
      enum: ['active', 'deactivated', 'banned'],
      default: 'active',
      index: true,
    },
    isBanned: {
      type: Boolean,
      default: false,
      index: true,
    },
    bannedDate: {
      type: Date,
      default: null,
    },
    bannedReason: {
      type: String,
      trim: true,
      default: '',
    },
    deletedDate: {
      type: Date,
      default: null,
    },
    devices: {
      type: [deviceSchema],
      default: [],
    },
    referredBy: {
      type: String,
      trim: true,
      default: null,
    },
    walletId: {
      type: String,
      trim: true,
      default: '',
    },
    termsConfirmationRequired: {
      type: Boolean,
      default: true,
    },
    acceptedTermsVersion: {
      type: String,
      trim: true,
      default: '',
    },
    termsAcceptedAt: {
      type: Date,
      default: null,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
    lastLogoutAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'users',
    timestamps: {
      createdAt: 'createdDate',
      updatedAt: 'lastUpdated',
    },
  }
);

userSchema.index({ 'devices.deviceId': 1 });
userSchema.index({ referralCode: 1 }, { unique: true, sparse: true });
userSchema.index(
  { firebaseUID: 1 },
  {
    unique: true,
    sparse: true,
  }
);

userSchema.pre('validate', function syncBanState() {
  if (this.isBanned) {
    this.status = 'banned';
    if (!this.bannedDate) {
      this.bannedDate = new Date();
    }
  } else if (this.status === 'banned') {
    this.status = 'active';
    this.bannedDate = null;
  }
});

module.exports = mongoose.models.User || mongoose.model('User', userSchema);
