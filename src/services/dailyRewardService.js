/**
 * Daily Reward Service
 * Handles the 7-day reward cycle logic.
 */

const DailyReward = require('../models/DailyReward');
const { getSettings } = require('./globalSettingsService');
const crypto = require('crypto');
const Reward = require('../models/Reward');

const getUtcDayBounds = (date = new Date()) => {
  const start = new Date(Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
  ));
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { start, end };
};

const hasMiningActivityForDay = async (userEmail, day = new Date()) => {
  const { start, end } = getUtcDayBounds(day);
  return Reward.exists({
    email: userEmail,
    type: 'mining',
    miningStartTime: {
      $gte: start,
      $lt: end,
    },
  });
};

/**
 * Returns the status of all 7 days for a user.
 * Status can be: 'locked', 'unlocked', 'claimed'
 */
const getDailyRewardStatus = async (userEmail) => {
  // 1. Fetch all claims for this user, sorted by day
  const claims = await DailyReward.find({ email: userEmail })
    .sort({ dayNumber: 1, claimedAt: 1 })
    .lean();
  const claimedDays = claims.map(c => c.dayNumber);
  const lastClaim = claims.length > 0 ? claims[claims.length - 1] : null;

  const now = new Date();
  const { start: todayStart } = getUtcDayBounds(now);
  const minedToday = Boolean(await hasMiningActivityForDay(userEmail, now));

  const hasClaimedToday = lastClaim && new Date(lastClaim.claimedAt) >= todayStart;

  const status = [];
  for (let d = 1; d <= 7; d++) {
    if (claimedDays.includes(d)) {
      status.push({ day: d, status: 'claimed' });
    } else {
      // Logic for unlocking:
      // Day 1 is unlocked if not claimed and nothing else claimed today.
      // Day N is unlocked if Day N-1 is claimed AND nothing else claimed today.
      const isNextInSequence = d === 1 || claimedDays.includes(d - 1);

      if (isNextInSequence && !hasClaimedToday && minedToday) {
        status.push({ day: d, status: 'unlocked' });
      } else {
        status.push({ day: d, status: 'locked' });
      }
    }
  }

  const settings = await getSettings();

  return {
    status,
    coinPrice: settings.coinPrice,
    multipliers: settings.dailyRewards,
    miningStartedToday: minedToday,
    availabilityMessage: minedToday
      ? ''
      : 'Daily reward becomes available only after you start mining today.',
  };
};

/**
 * Validates and records a daily reward claim.
 */
const claimDailyReward = async (userEmail, dayNumber, { adWatched, adId } = {}) => {
  // 1. Basic validation
  if (dayNumber < 1 || dayNumber > 7) {
    throw new Error('Invalid day number.');
  }
  if (adWatched !== true) {
    throw new Error('Please watch the reward ad before claiming the daily reward.');
  }
  if (!adId || typeof adId !== 'string') {
    throw new Error('Missing reward ad reference.');
  }

  // 2. Fetch status to verify if this day is actually unlocked
  const allStatus = await getDailyRewardStatus(userEmail);
  const dayStatus = allStatus.status.find(s => s.day === dayNumber);

  if (!dayStatus) {
    throw new Error('Day status not found.');
  }

  if (dayStatus.status === 'claimed') {
    throw new Error('You have already claimed this day.');
  }

  if (dayStatus.status === 'locked') {
    if (!allStatus.miningStartedToday) {
      throw new Error('Start mining today before claiming the daily reward.');
    }
    throw new Error('This day is currently locked. Complete previous days and wait for the reset.');
  }

  const now = new Date();
  const rewardMultiplier = Number(allStatus.multipliers?.[dayNumber - 1]) || 0;
  const coinPrice = Number(allStatus.coinPrice) || 0;
  const totalEarned = coinPrice > 0 ? rewardMultiplier / coinPrice : 0;

  // 3. Create the DailyReward record
  const newClaim = await DailyReward.create({
    email: userEmail,
    dayNumber: dayNumber,
    claimedAt: now,
    totalEarned,
    transactionId: `DR-${crypto.randomUUID()}`,
    adWatched: true,
    adId,
  });

  return newClaim;
};

module.exports = {
  getDailyRewardStatus,
  claimDailyReward,
};
