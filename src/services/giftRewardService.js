/**
 * Gift Reward Service
 * Credits the user 25% of the current coinPrice whenever they tap the
 * home-screen gift button. Persisted as a Reward doc with type='bonus'
 * and status='claimed' so it flows into wallet balance + transaction
 * history via the existing mining aggregates.
 */

const crypto = require('crypto');
const Reward = require('../models/Reward');
const { getSettings } = require('./globalSettingsService');

const GIFT_PERCENT = 0.25;

const claimGiftReward = async (userEmail) => {
  const settings = await getSettings();
  const coinPrice = Number(settings.coinPrice) || 0;
  const amount = coinPrice * GIFT_PERCENT;

  const now = new Date();

  const reward = await Reward.create({
    email: userEmail,
    type: 'bonus',
    status: 'claimed',
    isActive: false,
    multiplier: 0,
    selectedHour: 0,
    totalEarned: amount,
    baseDollarValue: settings.baseDollarValue,
    dollarToFlokiRate: coinPrice,
    baseRate: 0,
    isPaidPlan: false,
    miningStartTime: now,
    withdrawId: `GIFT-${crypto.randomUUID()}`,
  });

  return {
    amount,
    coinPrice,
    percent: GIFT_PERCENT,
    rewardId: String(reward._id),
    claimedAt: now.toISOString(),
  };
};

module.exports = {
  claimGiftReward,
  GIFT_PERCENT,
};
