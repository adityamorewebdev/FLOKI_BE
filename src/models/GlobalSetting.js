const mongoose = require('mongoose');

const faqItemSchema = new mongoose.Schema(
  {
    icon: {
      type: String,
      trim: true,
      default: 'help-circle-outline',
    },
    question: {
      type: String,
      trim: true,
      required: [true, 'FAQ question is required.'],
    },
    answer: {
      type: String,
      trim: true,
      required: [true, 'FAQ answer is required.'],
    },
  },
  { _id: false }
);

const termsItemSchema = new mongoose.Schema(
  {
    icon: {
      type: String,
      trim: true,
      default: 'file-document-outline',
    },
    title: {
      type: String,
      trim: true,
      required: [true, 'Terms item title is required.'],
    },
    body: {
      type: String,
      trim: true,
      required: [true, 'Terms item body is required.'],
    },
  },
  { _id: false }
);

const aboutItemSchema = new mongoose.Schema(
  {
    icon: {
      type: String,
      trim: true,
      default: 'information-outline',
    },
    title: {
      type: String,
      trim: true,
      required: [true, 'About item title is required.'],
    },
    body: {
      type: String,
      trim: true,
      required: [true, 'About item body is required.'],
    },
  },
  { _id: false }
);

const globalSettingSchema = new mongoose.Schema(
  {
    baseDollarValue: {
      type: Number,
      required: [true, 'baseDollarValue is required.'],
      min: 0,
    },
    coinPrice: {
      type: Number,
      required: [true, 'coinPrice is required.'],
      min: 0,
    },
    dailyRewards: {
      type: [Number],
      validate: {
        validator: (v) => v.length === 7 && v.every((n) => typeof n === 'number' && n >= 0),
        message: 'dailyRewards must be an array of exactly 7 non-negative numbers.',
      },
      required: [true, 'dailyRewards is required.'],
    },
    faqItems: {
      type: [faqItemSchema],
      default: [],
    },
    termsTitle: {
      type: String,
      trim: true,
      default: 'Terms & Conditions',
    },
    termsSubtitle: {
      type: String,
      trim: true,
      default: '',
    },
    termsItems: {
      type: [termsItemSchema],
      default: [],
    },
    aboutTitle: {
      type: String,
      trim: true,
      default: 'About FLOKI',
    },
    aboutSubtitle: {
      type: String,
      trim: true,
      default: '',
    },
    aboutItems: {
      type: [aboutItemSchema],
      default: [],
    },
    referralRewardPercent: {
      type: Number,
      default: 5,
      min: 0,
      max: 100,
    },
    admobSettings: {
      bannerId: {
        type: String,
        trim: true,
        default: '',
      },
      interstitialId: {
        type: String,
        trim: true,
        default: '',
      },
      rewardedId: {
        type: String,
        trim: true,
        default: '',
      },
    },
  },
  {
    collection: 'globalsettings',
    timestamps: true,
  }
);

module.exports =
  mongoose.models.GlobalSetting ||
  mongoose.model('GlobalSetting', globalSettingSchema);
