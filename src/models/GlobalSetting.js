const mongoose = require('mongoose');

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
  },
  {
    collection: 'globalsettings',
    timestamps: true,
  }
);

module.exports =
  mongoose.models.GlobalSetting ||
  mongoose.model('GlobalSetting', globalSettingSchema);
