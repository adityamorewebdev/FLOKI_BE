/**
 * Loads runtime mining configuration from the GlobalSetting collection.
 * Falls back to baked-in defaults so a freshly-installed DB still works.
 */

const GlobalSetting = require('../models/GlobalSetting');
const { DEFAULT_SETTINGS } = require('../constants/miningConfig');

const getSettings = async () => {
  const doc = await GlobalSetting.findOne().lean();
  if (doc) {
    return {
      baseDollarValue: doc.baseDollarValue,
      coinPrice: doc.coinPrice,
      dailyRewards: doc.dailyRewards,
    };
  }
  return DEFAULT_SETTINGS;
};

const getMiningSettings = async () => {
  const { baseDollarValue, coinPrice } = await getSettings();
  return { baseDollarValue, coinPrice };
};

module.exports = {
  getSettings,
  getMiningSettings,
};
