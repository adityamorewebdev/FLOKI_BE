/**
 * Loads runtime mining configuration from the GlobalSetting collection.
 * Falls back to baked-in defaults so a freshly-installed DB still works.
 */

const GlobalSetting = require('../models/GlobalSetting');
const { DEFAULT_SETTINGS } = require('../constants/miningConfig');

const projectSettings = (doc) => ({
  baseDollarValue: doc.baseDollarValue,
  coinPrice: doc.coinPrice,
  dailyRewards: doc.dailyRewards,
  faqItems: doc.faqItems || [],
  termsTitle: doc.termsTitle || DEFAULT_SETTINGS.termsTitle,
  termsSubtitle: doc.termsSubtitle || DEFAULT_SETTINGS.termsSubtitle,
  termsItems: doc.termsItems || [],
  aboutTitle: doc.aboutTitle || DEFAULT_SETTINGS.aboutTitle,
  aboutSubtitle: doc.aboutSubtitle || DEFAULT_SETTINGS.aboutSubtitle,
  aboutItems: doc.aboutItems || [],
  referralRewardPercent: doc.referralRewardPercent ?? DEFAULT_SETTINGS.referralRewardPercent,
  admobSettings: doc.admobSettings || DEFAULT_SETTINGS.admobSettings,
});

const ensureSettingsDocument = async () => {
  const doc = await GlobalSetting.findOne({ type: { $ne: 'otherapps' } }).lean();

  if (!doc) {
    console.warn('⚠️ GlobalSetting not found in database. Using hardcoded defaults.');
    return projectSettings(DEFAULT_SETTINGS);
  }

  return projectSettings(doc);
};

const getSettings = async () => {
  return ensureSettingsDocument();
};

const getMiningSettings = async () => {
  const { baseDollarValue, coinPrice } = await getSettings();
  return { baseDollarValue, coinPrice };
};

const getPublicAppSettings = async () => {
  const [settings, otherAppsDoc] = await Promise.all([
    getSettings(),
    GlobalSetting.collection.findOne({ type: 'otherapps' }),
  ]);

  return {
    faqItems: settings.faqItems,
    terms: {
      title: settings.termsTitle,
      subtitle: settings.termsSubtitle,
      items: settings.termsItems,
    },
    about: {
      title: settings.aboutTitle,
      subtitle: settings.aboutSubtitle,
      items: settings.aboutItems,
    },
    dailyRewards: settings.dailyRewards,
    coinPrice: settings.coinPrice,
    referralRewardPercent: settings.referralRewardPercent,
    admobSettings: settings.admobSettings,
    otherApps: Array.isArray(otherAppsDoc?.apps) ? otherAppsDoc.apps : [],
  };
};

module.exports = {
  getSettings,
  getMiningSettings,
  getPublicAppSettings,
};
