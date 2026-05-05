/**
 * Mining business logic.
 * Controllers stay thin — all DB writes, validations, and reward math live here.
 *
 * STATUS LIFECYCLE (Reward doc):
 *   null  →  mining  →  claimed  →  withdrawal
 *
 * WALLET BALANCE RULE:
 *   Total earnings = SUM of totalEarned from rewards WHERE status = 'claimed'
 *   (Withdrawn rewards are excluded — they live in WithdrawHistory)
 *
 * CLAIM RULE:
 *   Claiming a reward updates the Reward doc status to 'claimed' and sets
 *   totalEarned. No WithdrawHistory record is written on claim.
 *
 * WITHDRAW RULE:
 *   Withdrawing creates a WithdrawHistory record (status=pending) and moves
 *   the Reward status to 'withdrawal'.
 */

const mongoose = require('mongoose');
const User = require('../models/User');
const Reward = require('../models/Reward');
const WithdrawHistory = require('../models/WithdrawHistory');
const DailyReward = require('../models/DailyReward');
const ReferralEarning = require('../models/ReferralEarning');
const Bonus = require('../models/Bonus');
const {
  MINING_DURATION_SECONDS,
  ALLOWED_MINING_DURATIONS_SECONDS,
  SESSION_STATUS,
  DEFAULT_MULTIPLIER,
} = require('../constants/miningConfig');
const {
  buildRateBundle,
  computeReward,
  computeElapsedSeconds,
  computeTotalRewardFromHistory,
} = require('../utils/miningCalculator');
const { getMiningSettings, getSettings } = require('./globalSettingsService');
const { awardMiningReferralBonus } = require('./referralService');
const { getDailyRewardStatus } = require('./dailyRewardService');
const { createUserNotification } = require('./notificationService');

class MiningError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = 'MiningError';
    this.statusCode = statusCode;
  }
}

const MULTIPLIER_SEQUENCE = [1, 2, 4, 8, 10, 15, 20, 25];

const formatDurationLabel = (durationSeconds) => {
  const hours = durationSeconds / 3600;
  if (hours >= 1) {
    return `${hours} hour${hours === 1 ? '' : 's'}`;
  }

  const minutes = Math.round(durationSeconds / 60);
  return `${minutes} minute${minutes === 1 ? '' : 's'}`;
};

const resolveDailyRewardAmount = (claim, multipliers = [], coinPrice = 0) => {
  const storedAmount = Number(claim?.totalEarned);
  if (Number.isFinite(storedAmount) && storedAmount > 0) {
    return storedAmount;
  }

  const multiplier = Number(multipliers[(claim?.dayNumber || 1) - 1]) || 0;
  return coinPrice > 0 ? multiplier / coinPrice : 0;
};

/* ------------------------------------------------------------------ */
/*  Wallet balance — aggregate from rewards collection (claimed only)  */
/* ------------------------------------------------------------------ */

/**
 * Total earnings = SUM of Reward.totalEarned where status = 'claimed'.
 * Withdrawn rewards (status='withdrawal') are NOT included.
 */
const aggregateWalletBalance = async (email) => {
  const user = await User.findOne({ email }).lean();
  if (!user) return 0;

  // 1. SUM mining rewards where status='claimed' and type='mining'
  const miningPipeline = [
    { $match: { email, status: 'claimed', type: 'mining', isActive: true } },
    { $group: { _id: null, total: { $sum: '$totalEarned' } } },
  ];
  const [miningResult] = await Reward.aggregate(miningPipeline);
  const miningSum = miningResult ? miningResult.total : 0;

  // 2. SUM daily rewards (calculated dynamically)
  const dailyClaims = await DailyReward.find({ email, status: 'claimed' }).lean();
  let dailySum = 0;

  if (dailyClaims.length > 0) {
    const settings = await getSettings();
    const coinPrice = settings.coinPrice;
    const multipliers = settings.dailyRewards;

    dailySum = dailyClaims.reduce(
      (acc, claim) => acc + resolveDailyRewardAmount(claim, multipliers, coinPrice),
      0,
    );
  }

  // 3. SUM other rewards (referral stored as Reward docs) — only claimed, not withdrawn
  const otherPipeline = [
    { $match: { email, type: 'referral', status: 'claimed', isActive: true } },
    { $group: { _id: null, total: { $sum: '$totalEarned' } } },
  ];
  const [otherResult] = await Reward.aggregate(otherPipeline);
  const otherSum = otherResult ? otherResult.total : 0;

  // 4. SUM Bonus rewards
  const bonusPipeline = [
    { $match: { email, status: 'claimed', isActive: true } },
    { $group: { _id: null, total: { $sum: '$totalEarned' } } },
  ];
  const [bonusResult] = await Bonus.aggregate(bonusPipeline);
  const bonusSum = bonusResult ? bonusResult.total : 0;

  // 5. SUM referral earnings (ReferralEarning collection) where not withdrawn
  const referralPipeline = [
    { $match: { referrerId: user._id, status: 'claimed' } },
    { $group: { _id: null, total: { $sum: '$amountEarned' } } },
  ];
  const [referralResult] = await ReferralEarning.aggregate(referralPipeline);
  const referralSum = referralResult ? referralResult.total : 0;

  return miningSum + dailySum + otherSum + bonusSum + referralSum;
};

/* ------------------------------------------------------------------ */
/*  Reward doc helpers                                                 */
/* ------------------------------------------------------------------ */

const getDurationSecondsFromReward = (reward) => {
  const selectedHour = Number(reward?.selectedHour);
  const seconds = Math.round(selectedHour * 3600);
  return ALLOWED_MINING_DURATIONS_SECONDS.includes(seconds)
    ? seconds
    : MINING_DURATION_SECONDS;
};

const getSessionEndTime = (startTime, durationSeconds) => {
  const start = new Date(startTime).getTime();
  return new Date(start + durationSeconds * 1000);
};

const normalizeDurationSeconds = (durationSeconds) => {
  const parsed = Number(durationSeconds);
  if (!ALLOWED_MINING_DURATIONS_SECONDS.includes(parsed)) {
    throw new MiningError('Please select a valid mining timer.', 400);
  }
  return parsed;
};

const normalizeMultiplier = (multiplier) => {
  const parsed = Number(multiplier);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new MiningError('Please select a valid multiplier.', 400);
  }
  return parsed;
};

const getCurrentMultiplierValue = (reward) => {
  const parsed = Number(reward?.currentMultiplier ?? reward?.multiplier);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MULTIPLIER;
};

const getNextMultiplier = (currentMultiplier) => {
  const currentIndex = MULTIPLIER_SEQUENCE.indexOf(normalizeMultiplier(currentMultiplier));
  if (currentIndex === -1) {
    throw new MiningError('Current multiplier is invalid.', 400);
  }
  return MULTIPLIER_SEQUENCE[currentIndex + 1] || null;
};

const normalizeUnlockHistory = (unlockHistory = []) => {
  if (!Array.isArray(unlockHistory) || unlockHistory.length === 0) {
    throw new MiningError('Please unlock at least x1 before mining.', 400);
  }

  return unlockHistory.map((entry, index) => {
    const unlockedMultiplier = normalizeMultiplier(entry?.multiplier);
    const expectedMultiplier = MULTIPLIER_SEQUENCE[index];

    if (unlockedMultiplier !== expectedMultiplier) {
      throw new MiningError(`Unlock order must follow x${expectedMultiplier}.`, 400);
    }
    if (!entry?.adId || typeof entry.adId !== 'string') {
      throw new MiningError(`Missing ad reference for x${unlockedMultiplier}.`, 400);
    }

    return {
      multiplier: unlockedMultiplier,
      adId: entry.adId,
    };
  });
};

const toFiniteTime = (value) => {
  const timestamp = new Date(value).getTime();
  return Number.isFinite(timestamp) ? timestamp : null;
};

const normalizeRewardHistory = (
  reward,
  effectiveEndTime = null,
  { keepLastEntryOpen = false } = {},
) => {
  const history = (reward.multiplierHistory || []).map((entry) => (
    typeof entry.toObject === 'function' ? entry.toObject() : { ...entry }
  ));

  if (history.length === 0) {
    return [];
  }

  const durationSeconds = getDurationSecondsFromReward(reward);
  const sessionStartMs = toFiniteTime(reward.miningStartTime);
  const effectiveEndMs = toFiniteTime(effectiveEndTime);
  const anchorStartMs = toFiniteTime(history[0]?.startTime) ?? sessionStartMs;
  const totalElapsedSeconds = sessionStartMs !== null
    ? computeElapsedSeconds(
      reward.miningStartTime,
      effectiveEndMs !== null ? new Date(effectiveEndMs) : new Date(),
      durationSeconds,
    )
    : 0;

  return history.map((entry, index) => {
    const nextEntry = history[index + 1];
    const entryStartMs = toFiniteTime(entry.startTime) ?? anchorStartMs ?? sessionStartMs;
    const nextStartMs = toFiniteTime(nextEntry?.startTime);
    const rawStartOffset = entryStartMs !== null && anchorStartMs !== null
      ? Math.max(0, Math.floor((entryStartMs - anchorStartMs) / 1000))
      : 0;
    const rawNextOffset = nextStartMs !== null && anchorStartMs !== null
      ? Math.max(rawStartOffset, Math.floor((nextStartMs - anchorStartMs) / 1000))
      : totalElapsedSeconds;
    const startOffset = Math.min(rawStartOffset, totalElapsedSeconds);
    const endOffset = Math.min(rawNextOffset, totalElapsedSeconds);
    const isLastEntry = index === history.length - 1;
    const shouldLeaveOpen = keepLastEntryOpen && isLastEntry && totalElapsedSeconds < durationSeconds;
    const duration = shouldLeaveOpen
      ? 0
      : Math.max(0, endOffset - startOffset);

    const earnedPoints = computeReward({
      baseDollarValue: reward.baseDollarValue,
      coinPrice: reward.dollarToFlokiRate,
      multiplier: entry.multiplier,
      elapsedSeconds: duration,
      durationSeconds,
    });

    const syntheticStartMs = sessionStartMs !== null
      ? sessionStartMs + startOffset * 1000
      : entryStartMs;
    const syntheticEndMs = sessionStartMs !== null
      ? sessionStartMs + endOffset * 1000
      : null;

    return {
      ...entry,
      startTime: syntheticStartMs !== null
        ? new Date(syntheticStartMs)
        : entry.startTime || reward.miningStartTime,
      endTime: shouldLeaveOpen || syntheticEndMs === null
        ? null
        : new Date(syntheticEndMs),
      duration,
      earnedPoints,
      expectedPoints: earnedPoints,
      adWatched: Boolean(entry.adWatched),
      adId: entry.adId || '',
    };
  });
};

const upsertRewardOnStart = async (
  email,
  settings,
  startTime,
  durationSeconds,
  multiplier = DEFAULT_MULTIPLIER,
  adId = '',
  unlockHistory = [{ multiplier, adId }],
) => {
  const baseRate = computeReward({
    baseDollarValue: settings.baseDollarValue,
    coinPrice: settings.coinPrice,
    multiplier,
    elapsedSeconds: 1,
    durationSeconds,
  });

  const update = {
    $set: {
      status: 'mining',
      type: 'mining',
      isActive: true,
      currentMultiplier: multiplier,
      miningStartTime: startTime,
      selectedHour: durationSeconds / 3600,
      baseDollarValue: settings.baseDollarValue,
      dollarToFlokiRate: settings.coinPrice,
      baseRate,
      isPaidPlan: false,
      totalEarned: 0,
      adsWatchedCount: unlockHistory.length,
      notificationSent: false,
      multiplierHistory: unlockHistory.map((entry, index) => ({
        multiplier: entry.multiplier,
        startTime,
        earnedPoints: 0,
        expectedPoints: entry.multiplier === multiplier ? baseRate * durationSeconds : 0,
        duration: 0,
        adWatched: true,
        adId: entry.adId,
        endTime: index === unlockHistory.length - 1 ? null : startTime,
      })),
    },
  };

  return Reward.findOneAndUpdate(
    { email, status: 'mining' },
    update,
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  );
};

/**
 * Mark reward as claimed — sets status to 'claimed' and records totalEarned.
 * Called only when the user explicitly hits the Claim button.
 */
/* ------------------------------------------------------------------ */
/*  Session payload builder                                           */
/* ------------------------------------------------------------------ */

const buildSessionPayload = (reward, settings, rewardStatus) => {
  const rateBundle = buildRateBundle({
    baseDollarValue: settings.baseDollarValue,
    coinPrice: settings.coinPrice,
    multiplier: getCurrentMultiplierValue(reward),
  });

  const startTime = new Date(reward.miningStartTime);
  const durationSeconds = getDurationSecondsFromReward(reward);
  const endTime = getSessionEndTime(startTime, durationSeconds);
  const now = new Date();
  const elapsedSeconds = computeElapsedSeconds(startTime, now, durationSeconds);
  const isComplete = now >= endTime;

  return {
    sessionId: reward._id, // Keep key name for FE compatibility
    status: reward.status === 'mining' ? 'active' : reward.status,
    rewardStatus: rewardStatus || (isComplete ? 'claim' : 'mining'),
    startTime: startTime.toISOString(),
    endTime: endTime.toISOString(),
    serverTime: now.toISOString(),
    durationSeconds,
    elapsedSeconds,
    remainingSeconds: Math.max(0, durationSeconds - elapsedSeconds),
    isComplete,
    isClaimable: isComplete && reward.status === 'mining',
    currentMultiplier: getCurrentMultiplierValue(reward),
    baseDollarValue: settings.baseDollarValue,
    coinPrice: settings.coinPrice,
    multiplierHistory: normalizeRewardHistory(
      reward,
      isComplete ? endTime : now,
      { keepLastEntryOpen: !isComplete },
    ),
    ...rateBundle,
  };
};

const findActiveRewardForUser = (email) =>
  Reward.findOne({
    email,
    status: 'mining',
    type: 'mining'
  });

/* ------------------------------------------------------------------ */
/*  Start mining                                                      */
/* ------------------------------------------------------------------ */

const startMining = async ({
  userId,
  durationSeconds,
  multiplier,
  adWatched,
  adId,
  unlockHistory,
}) => {
  const user = await User.findById(userId);
  if (!user) throw new MiningError('User not found.', 404);

  const existing = await findActiveRewardForUser(user.email);
  if (existing) {
    throw new MiningError('A mining session is already active.', 409);
  }

  if (adWatched !== true) {
    throw new MiningError('Please complete the mining ad before starting.', 400);
  }
  const selectedDurationSeconds = normalizeDurationSeconds(durationSeconds || MINING_DURATION_SECONDS);
  const selectedMultiplier = normalizeMultiplier(multiplier || DEFAULT_MULTIPLIER);
  const normalizedUnlockHistory = normalizeUnlockHistory(
    unlockHistory || [{ multiplier: selectedMultiplier, adId }],
  );
  const selectedHistory = normalizedUnlockHistory.filter(
    (entry) => entry.multiplier <= selectedMultiplier,
  );
  const selectedEntry = selectedHistory.find(
    (entry) => entry.multiplier === selectedMultiplier,
  );
  if (!selectedEntry) {
    throw new MiningError(`Please unlock x${selectedMultiplier} before mining.`, 400);
  }
  const settings = await getMiningSettings();
  const startTime = new Date();

  // Sync rewards collection → status 'mining'
  const reward = await upsertRewardOnStart(
    user.email,
    settings,
    startTime,
    selectedDurationSeconds,
    selectedMultiplier,
    selectedEntry.adId,
    selectedHistory,
  );

  await createUserNotification({
    user,
    type: 'mining_started',
    title: 'Mining Started',
    body: `Your mining session is live. Collect your rewards after ${formatDurationLabel(selectedDurationSeconds)}.`,
    meta: {
      durationSeconds: selectedDurationSeconds,
      multiplier: selectedMultiplier,
    },
  });

  const dailyRewardStatus = await getDailyRewardStatus(user.email);
  const unlockedDailyReward = dailyRewardStatus.status.find((item) => item.status === 'unlocked');

  if (dailyRewardStatus.miningStartedToday && unlockedDailyReward) {
    await createUserNotification({
      user,
      type: 'daily_reward',
      title: 'Collect Your Daily Reward',
      body: `Your Day ${unlockedDailyReward.day} daily reward is now ready to claim.`,
      meta: {
        day: unlockedDailyReward.day,
      },
    });
  }

  return buildSessionPayload(reward, settings, 'mining');
};

/* ------------------------------------------------------------------ */
/*  Get active session                                                */
/* ------------------------------------------------------------------ */

const getActiveSession = async ({ userId }) => {
  const user = await User.findById(userId);
  if (!user) return null;

  const reward = await findActiveRewardForUser(user.email);
  if (!reward) return null;

  const settings = {
    baseDollarValue: reward.baseDollarValue,
    coinPrice: reward.dollarToFlokiRate,
  };

  const now = new Date();
  const durationSeconds = getDurationSecondsFromReward(reward);
  const isComplete = now >= getSessionEndTime(reward.miningStartTime, durationSeconds);

  // Timer has ended — remain 'mining' status in DB until user hits Claim.
  // The FE derives claimable state from isComplete, not from reward status.
  const rewardStatus = isComplete ? 'claim' : 'mining';
  return buildSessionPayload(reward, settings, rewardStatus);
};

/* ------------------------------------------------------------------ */
/*  Change multiplier during active mining                            */
/* ------------------------------------------------------------------ */

const changeMultiplier = async ({ userId, multiplier, adWatched, adId }) => {
  const user = await User.findById(userId);
  if (!user) throw new MiningError('User not found.', 404);

  const rewardDoc = await findActiveRewardForUser(user.email);
  if (!rewardDoc) {
    throw new MiningError('No active mining session to update.', 404);
  }

  const nextMultiplier = normalizeMultiplier(multiplier);
  const now = new Date();
  const durationSeconds = getDurationSecondsFromReward(rewardDoc);
  const sessionEnd = getSessionEndTime(rewardDoc.miningStartTime, durationSeconds);

  if (now >= sessionEnd) {
    throw new MiningError('Mining session has already finished.', 400);
  }
  if (adWatched !== true) {
    throw new MiningError('Please watch the multiplier unlock ad first.', 400);
  }
  if (!adId || typeof adId !== 'string') {
    throw new MiningError('Missing multiplier ad reference.', 400);
  }

  const currentMultiplier = getCurrentMultiplierValue(rewardDoc);
  const expectedNextMultiplier = getNextMultiplier(currentMultiplier);
  if (expectedNextMultiplier === null) {
    throw new MiningError('Multiplier is already at the maximum level.', 400);
  }
  if (nextMultiplier !== expectedNextMultiplier) {
    throw new MiningError(`Please unlock the next multiplier x${expectedNextMultiplier} first.`, 400);
  }

  const history = normalizeRewardHistory(rewardDoc, now);

  const remainingSeconds = computeElapsedSeconds(now, sessionEnd, durationSeconds);
  const baseRate = computeReward({
    baseDollarValue: rewardDoc.baseDollarValue,
    coinPrice: rewardDoc.dollarToFlokiRate,
    multiplier: nextMultiplier,
    elapsedSeconds: 1,
    durationSeconds,
  });

  history.push({
    multiplier: nextMultiplier,
    startTime: now,
    earnedPoints: 0,
    expectedPoints: baseRate * remainingSeconds,
    duration: 0,
    endTime: null,
    adWatched: true,
    adId,
  });

  const updatedReward = await Reward.findOneAndUpdate(
    { _id: rewardDoc._id },
    {
      $set: {
        currentMultiplier: nextMultiplier,
        adsWatchedCount: Math.max(0, Number(rewardDoc.adsWatchedCount) || 0) + 1,
        multiplierHistory: history,
      },
    },
    { returnDocument: 'after' },
  );

  return buildSessionPayload(updatedReward, {
    baseDollarValue: updatedReward.baseDollarValue,
    coinPrice: updatedReward.dollarToFlokiRate,
  }, 'mining');
};

/* ------------------------------------------------------------------ */
/*  Claim reward                                                      */
/* ------------------------------------------------------------------ */

const claimReward = async ({ userId }) => {
  const user = await User.findById(userId);
  if (!user) throw new MiningError('User not found.', 404);

  const rewardDoc = await findActiveRewardForUser(user.email);
  if (!rewardDoc) {
    throw new MiningError('No active mining session to claim.', 404);
  }

  const now = new Date();
  const durationSeconds = getDurationSecondsFromReward(rewardDoc);
  const sessionEndTime = getSessionEndTime(rewardDoc.miningStartTime, durationSeconds);
  if (now < sessionEndTime) {
    throw new MiningError('Mining session has not finished yet.', 400);
  }

  // Cap the effective mining duration so a late claim never
  // pays more than the session actually ran for.
  const sessionEnd = sessionEndTime;
  const elapsedSeconds = computeElapsedSeconds(rewardDoc.miningStartTime, sessionEnd, durationSeconds);

  // ---- Server-side reward computation (Summing points from history) ----
  const history = normalizeRewardHistory(rewardDoc, sessionEnd);

  const rewardAmount = computeTotalRewardFromHistory(
    history,
    rewardDoc.baseDollarValue,
    rewardDoc.dollarToFlokiRate
  );

  // ---- Mark reward status → 'claimed', store totalEarned ----
  const updatedReward = await Reward.findOneAndUpdate(
    { _id: rewardDoc._id },
    {
      $set: {
        status: 'claimed',
        totalEarned: rewardAmount,
        isActive: true,
        multiplierHistory: history,
      },
      $unset: {
        baseDollarValue: '',
        dollarToFlokiRate: '',
      },
    },
    { returnDocument: 'after' },
  );

  await awardMiningReferralBonus({
    referredUser: user,
    miningReward: rewardAmount,
  });

  await createUserNotification({
    user,
    type: 'mining_claimed',
    title: 'Congratulations!',
    body: `Your mining reward of ${rewardAmount.toFixed(10)} FLOKI has been claimed successfully.`,
    meta: {
      rewardAmount: rewardAmount.toFixed(10),
    },
  });

  // ---- Aggregate wallet balance (claimed rewards only) ----
  const walletBalance = await aggregateWalletBalance(user.email);

  return {
    sessionId: updatedReward._id,
    reward: rewardAmount,
    elapsedSeconds,
    walletBalance,
    rewardStatus: 'claimed',
    claimedAt: now.toISOString(),
  };
};

/* ------------------------------------------------------------------ */
/*  Withdraw                                                          */
/* ------------------------------------------------------------------ */

/**
 * Withdraw the most-recently claimed reward.
 * - Sets Reward status → 'withdrawal'
 * - Creates a WithdrawHistory record (status=pending)
 * - Returns the withdrawal record details
 */
const withdrawMining = async ({ userId }) => {
  const user = await User.findById(userId);
  if (!user) throw new MiningError('User not found.', 404);

  // 1. Find ALL claimed (not yet withdrawn) rewards across all sources
  const rewards = await Reward.find({ email: user.email, status: 'claimed', isActive: true });
  const dailyClaims = await DailyReward.find({ email: user.email, status: 'claimed' });
  const referralEarnings = await ReferralEarning.find({ referrerId: user._id, status: 'claimed' });
  const bonusEarnings = await Bonus.find({ email: user.email, status: 'claimed', isActive: true });

  if (
    (!rewards || rewards.length === 0) &&
    (!dailyClaims || dailyClaims.length === 0) &&
    (!referralEarnings || referralEarnings.length === 0) &&
    (!bonusEarnings || bonusEarnings.length === 0)
  ) {
    throw new MiningError('No claimed rewards available for withdrawal.', 404);
  }

  const now = new Date();
  const settings = await getSettings();
  const coinPrice = settings.coinPrice;
  const multipliers = settings.dailyRewards;

  // 2. Sum mining / referral-typed reward amounts
  const miningAmount = rewards.reduce((sum, r) => sum + (r.totalEarned || 0), 0);
  const bonusAmount = bonusEarnings.reduce((sum, r) => sum + (r.totalEarned || 0), 0);

  // 3. Sum daily amounts (re-calculate for precision)
  const dailyAmount = dailyClaims.reduce(
    (acc, claim) => acc + resolveDailyRewardAmount(claim, multipliers, coinPrice),
    0,
  );

  // 4. Sum referral earnings
  const referralAmount = referralEarnings.reduce(
    (sum, r) => sum + (r.amountEarned || 0),
    0,
  );

  const totalAmount = miningAmount + dailyAmount + referralAmount + bonusAmount;

  if (totalAmount <= 0) {
    throw new MiningError('Reward amount is zero — nothing to withdraw.', 400);
  }

  // 5. Create ONE pending withdrawal history record
  const withdrawal = await WithdrawHistory.create({
    email: user.email,
    amount: totalAmount,
    wallet: user.wallet || '',
    status: 'pending',
    isActive: true,
    withdrawalDate: now,
  });

  const withdrawalId = String(withdrawal._id);

  // 6. Move ALL claimed Reward docs (mining/bonus/referral-typed) to 'withdrawal'
  if (rewards.length > 0) {
    await Reward.updateMany(
      { email: user.email, status: 'claimed', isActive: true },
      { 
        $set: { 
          status: 'withdrawal',
          withdrawId: withdrawalId
        } 
      }
    );
  }

  // 7. Move ALL daily rewards to 'withdrawal' state
  if (dailyClaims.length > 0) {
    await DailyReward.updateMany(
      { email: user.email, status: 'claimed' },
      {
        $set: {
          status: 'withdrawal',
          withdrawalDate: now,
          withdrawId: withdrawalId
        },
      }
    );
  }

  // 8. Move ALL referral earnings to 'withdrawal' state
  if (referralEarnings.length > 0) {
    await ReferralEarning.updateMany(
      { referrerId: user._id, status: 'claimed' },
      {
        $set: {
          status: 'withdrawal',
          withdrawnAt: now,
          withdrawId: withdrawalId
        },
      }
    );
  }

  // 9. Move ALL bonus earnings to 'withdrawal' state
  if (bonusEarnings.length > 0) {
    await Bonus.updateMany(
      { email: user.email, status: 'claimed', isActive: true },
      {
        $set: {
          status: 'withdrawal',
          withdrawId: withdrawalId
        },
      }
    );
  }

  await createUserNotification({
    user,
    type: 'withdrawal_pending',
    title: 'Withdrawal Submitted',
    body: `Your withdrawal request for ${totalAmount.toFixed(10)} FLOKI is now pending review.`,
    meta: {
      amount: totalAmount.toFixed(10),
      status: 'pending',
    },
  });

  return {
    withdrawalId: withdrawal._id,
    amount: totalAmount,
    status: 'pending',
    wallet: user.wallet || '',
    withdrawalDate: now.toISOString(),
    createdAt: withdrawal.createdAt?.toISOString() || now.toISOString(),
  };
};

/* ------------------------------------------------------------------ */
/*  Pending withdrawals                                               */
/* ------------------------------------------------------------------ */

const getPendingWithdrawals = async ({ userId }) => {
  const user = await User.findById(userId);
  if (!user) return [];

  const withdrawals = await WithdrawHistory.find({
    email: user.email,
    status: 'pending',
  }).sort({ withdrawalDate: -1 });

  return withdrawals.map((w) => ({
    withdrawalId: w._id,
    amount: w.amount,
    status: w.status,
    wallet: w.wallet,
    withdrawalDate: w.withdrawalDate?.toISOString() || null,
    createdAt: w.createdAt?.toISOString() || null,
  }));
};

const getPaidWithdrawals = async ({ userId }) => {
  const user = await User.findById(userId);
  if (!user) return [];

  const withdrawals = await WithdrawHistory.find({
    email: user.email,
    status: 'completed',
  }).sort({ withdrawalDate: -1 });

  return withdrawals.map((w) => ({
    withdrawalId: w._id,
    amount: w.amount,
    status: w.status,
    wallet: w.wallet,
    withdrawalDate: w.withdrawalDate?.toISOString() || null,
    createdAt: w.createdAt?.toISOString() || null,
  }));
};

/* ------------------------------------------------------------------ */
/*  Wallet balance (public)                                           */
/* ------------------------------------------------------------------ */

const getWalletBalance = async ({ userId }) => {
  const user = await User.findById(userId);
  if (!user) return 0;
  return aggregateWalletBalance(user.email);
};

const getLifetimeEarningsBreakdown = async (user) => {
  const email = user.email;
  const settings = await getSettings();
  const dailyMultipliers = settings.dailyRewards || [];
  const coinPrice = settings.coinPrice;

  const rewards = await Reward.find({
    email,
    status: { $in: ['claimed', 'withdrawal'] },
    isActive: true,
  })
    .select('type totalEarned')
    .lean();

  const dailyRewards = await DailyReward.find({
    email,
    status: { $in: ['claimed', 'withdrawal'] },
  })
    .select('dayNumber totalEarned')
    .lean();

  const referralEarnings = await ReferralEarning.find({
    referrerId: user._id,
    status: { $in: ['claimed', 'withdrawal'] },
  })
    .select('amountEarned')
    .lean();

  const breakdown = {
    mining: 0,
    dailyReward: 0,
    giftReward: 0,
    referralReward: 0,
    lifetimeEarnings: 0,
  };

  rewards.forEach((reward) => {
    const amount = Number(reward.totalEarned) || 0;
    if (amount <= 0) return;

    if (reward.type === 'bonus') {
      breakdown.giftReward += amount;
    } else if (reward.type === 'referral') {
      breakdown.referralReward += amount;
    } else {
      breakdown.mining += amount;
    }
  });

  dailyRewards.forEach((claim) => {
    breakdown.dailyReward += resolveDailyRewardAmount(claim, dailyMultipliers, coinPrice);
  });

  referralEarnings.forEach((earning) => {
    breakdown.referralReward += Number(earning.amountEarned) || 0;
  });

  breakdown.lifetimeEarnings =
    breakdown.mining +
    breakdown.dailyReward +
    breakdown.giftReward +
    breakdown.referralReward;

  return breakdown;
};

const getAccountStats = async ({ userId }) => {
  const user = await User.findById(userId).lean();
  if (!user) {
    throw new MiningError('User not found.', 404);
  }

  const withdrawalPipeline = [
    { $match: { email: user.email } },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ];
  const [withdrawalResult] = await WithdrawHistory.aggregate(withdrawalPipeline);
  const totalWithdrawal = withdrawalResult ? withdrawalResult.total : 0;

  const miningSpeed = '1 KH/s';
  const earnings = await getLifetimeEarningsBreakdown(user);

  return {
    totalWithdrawal,
    miningSpeed,
    earnings,
  };
};

/* ------------------------------------------------------------------ */
/*  Transaction history — paginated lifetime ledger                   */
/* ------------------------------------------------------------------ */

/**
 * Build a unified transaction list from Rewards (mining/bonus/referral),
 * DailyReward claims, and WithdrawHistory records — newest first.
 * Pagination is applied AFTER the full list is built in-memory because
 * the documents live in different collections with different schemas.
 */
const getTransactionHistory = async ({ userId, page = 1, limit = 10 }) => {
  const user = await User.findById(userId).lean();
  if (!user) {
    throw new MiningError('User not found.', 404);
  }

  const normalizedPage = Math.max(1, parseInt(page, 10) || 1);
  const normalizedLimit = Math.max(1, Math.min(100, parseInt(limit, 10) || 10));

  const settings = await getSettings();
  const dailyMultipliers = settings.dailyRewards || [];
  const coinPrice = settings.coinPrice;

  // 1. Mining / bonus / referral rewards — only already-realized ones
  const rewards = await Reward.find({
    email: user.email,
    status: { $in: ['claimed', 'withdrawal'] },
    isActive: true,
  }).lean();

  // 2. Daily rewards — amount is multiplier * coinPrice
  const dailyRewards = await DailyReward.find({
    email: user.email,
  }).lean();

  // 3. Withdrawals
  const withdrawals = await WithdrawHistory.find({
    email: user.email,
  }).lean();

  // 4. Referral earnings — credited from another user's mining
  const referralEarnings = await ReferralEarning.find({
    referrerId: user._id,
  }).lean();

  const rewardItems = rewards.map((r) => ({
    _id: String(r._id),
    type: r.type === 'bonus' || r.type === 'referral' ? r.type : 'mining',
    reward: Number(r.totalEarned) || 0,
    createdDate:
      r.miningStartTime || r.createdAt || r.updatedAt || new Date(0),
    meta: { status: r.status },
  }));

  const referralItems = referralEarnings.map((r) => ({
    _id: String(r._id),
    type: 'referral',
    reward: Number(r.amountEarned) || 0,
    createdDate: r.createdAt || new Date(0),
    meta: { status: r.status, source: r.source },
  }));

  const dailyItems = dailyRewards.map((d) => {
    return {
      _id: String(d._id),
      type: 'daily_reward',
      reward: resolveDailyRewardAmount(d, dailyMultipliers, coinPrice),
      createdDate: d.claimedAt || d.createdDate || new Date(0),
      meta: { dayNumber: d.dayNumber, status: d.status },
    };
  });

  const withdrawalItems = withdrawals.map((w) => ({
    _id: String(w._id),
    type: 'withdrawal',
    reward: -(Number(w.amount) || 0),
    createdDate: w.withdrawalDate || w.createdAt || new Date(0),
    meta: { status: w.status, wallet: w.wallet },
  }));

  const all = [
    ...rewardItems,
    ...dailyItems,
    ...withdrawalItems,
    ...referralItems,
  ].sort((a, b) => new Date(b.createdDate) - new Date(a.createdDate));

  const total = all.length;
  const totalPages = Math.max(1, Math.ceil(total / normalizedLimit));
  const start = (normalizedPage - 1) * normalizedLimit;
  const paged = all.slice(start, start + normalizedLimit);

  return {
    transactions: paged.map((item) => ({
      ...item,
      createdDate: new Date(item.createdDate).toISOString(),
    })),
    page: normalizedPage,
    limit: normalizedLimit,
    total,
    totalPages,
  };
};

/* ------------------------------------------------------------------ */
/*  Leaderboard — top lifetime earners                                */
/* ------------------------------------------------------------------ */

/**
 * Compute lifetime earnings per user by summing mining/bonus/referral
 * rewards (claimed + withdrawal), daily rewards, and referral earnings
 * from the ReferralEarning collection. Returns the top N.
 */
const getLeaderboard = async ({ limit = 10 } = {}) => {
  const capped = Math.max(1, Math.min(100, parseInt(limit, 10) || 10));

  const settings = await getSettings();
  const dailyMultipliers = settings.dailyRewards || [];
  const coinPrice = settings.coinPrice;

  // Reward aggregation (mining claimed/withdrawal + bonus + referral)
  const rewardAgg = await Reward.aggregate([
    { $match: { status: { $in: ['claimed', 'withdrawal'] } } },
    { $group: { _id: '$email', total: { $sum: '$totalEarned' } } },
  ]);

  // Daily reward aggregation (count per day per user)
  const dailyAgg = await DailyReward.aggregate([
    { $group: { _id: { email: '$email', dayNumber: '$dayNumber' }, count: { $sum: 1 } } },
  ]);

  const totalsByEmail = new Map();

  const addToTotal = (email, amount) => {
    if (!email) return;
    const key = email.toLowerCase();
    totalsByEmail.set(key, (totalsByEmail.get(key) || 0) + amount);
  };

  rewardAgg.forEach((row) => addToTotal(row._id, Number(row.total) || 0));

  dailyAgg.forEach((row) => {
    const multiplier = dailyMultipliers[(row._id.dayNumber || 1) - 1] || 0;
    addToTotal(row._id.email, multiplier * coinPrice * row.count);
  });

  const ranked = Array.from(totalsByEmail.entries())
    .map(([email, totalEarned]) => ({ email, totalEarned }))
    .filter((row) => row.totalEarned > 0)
    .sort((a, b) => b.totalEarned - a.totalEarned)
    .slice(0, capped);

  if (ranked.length === 0) return [];

  const users = await User.find({
    email: { $in: ranked.map((r) => r.email) },
  })
    .select('_id name email imageUrl')
    .lean();

  const userByEmail = new Map(
    users.map((u) => [u.email.toLowerCase(), u]),
  );

  return ranked.map((row, index) => {
    const user = userByEmail.get(row.email) || {};
    return {
      rank: index + 1,
      userId: user._id ? String(user._id) : null,
      name: user.name || 'Floki Miner',
      email: row.email,
      imageUrl: user.imageUrl || '',
      totalEarned: row.totalEarned,
    };
  });
};

module.exports = {
  MiningError,
  startMining,
  getActiveSession,
  changeMultiplier,
  claimReward,
  withdrawMining,
  getPendingWithdrawals,
  getPaidWithdrawals,
  getWalletBalance,
  getAccountStats,
  getTransactionHistory,
  getLeaderboard,
};
