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
const {
  MINING_DURATION_MS,
  MINING_DURATION_SECONDS,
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

class MiningError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = 'MiningError';
    this.statusCode = statusCode;
  }
}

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
    { $match: { email, status: 'claimed', type: 'mining' } },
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

    dailySum = dailyClaims.reduce((acc, claim) => {
      const multiplier = multipliers[claim.dayNumber - 1] || 0;
      return acc + (multiplier * coinPrice);
    }, 0);
  }

  // 3. SUM other rewards (bonus, referral) from Reward collection
  const otherPipeline = [
    { $match: { email, type: { $in: ['bonus', 'referral'] } } },
    { $group: { _id: null, total: { $sum: '$totalEarned' } } },
  ];
  const [otherResult] = await Reward.aggregate(otherPipeline);
  const otherSum = otherResult ? otherResult.total : 0;

  return miningSum + dailySum + otherSum;
};

/* ------------------------------------------------------------------ */
/*  Reward doc helpers                                                 */
/* ------------------------------------------------------------------ */

const upsertRewardOnStart = async (email, settings, startTime, endTime) => {
  const baseRate = computeReward({
    baseDollarValue: settings.baseDollarValue,
    coinPrice: settings.coinPrice,
    multiplier: DEFAULT_MULTIPLIER,
    elapsedSeconds: 1,
  });

  const update = {
    $set: {
      status: 'mining',
      type: 'mining',
      isActive: true,
      multiplier: DEFAULT_MULTIPLIER,
      miningStartTime: startTime,
      miningEndTime: endTime,
      currentMultiplierStartTime: startTime,
      selectedHour: 0,
      selectedMiningPower: '1 KH/s - Free',
      speed: '1 KH/s',
      baseDollarValue: settings.baseDollarValue,
      dollarToFlokiRate: settings.coinPrice,
      baseRate,
      isPaidPlan: false,
      dollarPlanPerSec: 0,
      totalEarned: 0,
      claimDate: null,
      withdrawalDate: null,
    },
    $push: {
      multiplierHistory: {
        multiplier: DEFAULT_MULTIPLIER,
        startTime,
        endTime: null,
        earnedPoints: 0,
        expectedPoints: baseRate * MINING_DURATION_SECONDS,
        duration: 0,
        adWatched: false,
      },
    },
  };

  return Reward.findOneAndUpdate(
    { email, status: 'mining' },
    update,
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
};

/**
 * Mark reward as claimed — sets status to 'claimed' and records totalEarned.
 * Called only when the user explicitly hits the Claim button.
 */
const markRewardClaimed = async (email, earnedPoints) => {
  return Reward.findOneAndUpdate(
    { email, status: 'mining' },
    {
      $set: {
        status: 'claimed',
        totalEarned: earnedPoints,
        claimDate: new Date(),
      },
    },
    { new: true },
  );
};

/* ------------------------------------------------------------------ */
/*  Session payload builder                                           */
/* ------------------------------------------------------------------ */

const buildSessionPayload = (reward, settings, rewardStatus) => {
  const rateBundle = buildRateBundle({
    baseDollarValue: settings.baseDollarValue,
    coinPrice: settings.coinPrice,
    multiplier: reward.multiplier,
  });

  const startTime = new Date(reward.miningStartTime);
  const endTime = new Date(reward.miningEndTime);
  const now = new Date();
  const elapsedSeconds = computeElapsedSeconds(startTime, now);
  const isComplete = now >= endTime;

  return {
    sessionId: reward._id, // Keep key name for FE compatibility
    status: reward.status === 'mining' ? 'active' : reward.status,
    rewardStatus: rewardStatus || (isComplete ? 'claim' : 'mining'),
    startTime: startTime.toISOString(),
    endTime: endTime.toISOString(),
    serverTime: now.toISOString(),
    durationSeconds: MINING_DURATION_SECONDS,
    elapsedSeconds,
    remainingSeconds: Math.max(0, MINING_DURATION_SECONDS - elapsedSeconds),
    isComplete,
    isClaimable: isComplete && reward.status === 'mining',
    multiplier: reward.multiplier,
    baseDollarValue: settings.baseDollarValue,
    coinPrice: settings.coinPrice,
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

const startMining = async ({ userId }) => {
  const user = await User.findById(userId);
  if (!user) throw new MiningError('User not found.', 404);

  const existing = await findActiveRewardForUser(user.email);
  if (existing) {
    throw new MiningError('A mining session is already active.', 409);
  }

  const settings = await getMiningSettings();
  const startTime = new Date();
  const endTime = new Date(startTime.getTime() + MINING_DURATION_MS);

  // Sync rewards collection → status 'mining'
  const reward = await upsertRewardOnStart(user.email, settings, startTime, endTime);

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
  const isComplete = now >= new Date(reward.miningEndTime);

  // Timer has ended — remain 'mining' status in DB until user hits Claim.
  // The FE derives claimable state from isComplete, not from reward status.
  const rewardStatus = isComplete ? 'claim' : 'mining';
  return buildSessionPayload(reward, settings, rewardStatus);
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
  const miningEndTime = new Date(rewardDoc.miningEndTime);
  if (now < miningEndTime) {
    throw new MiningError('Mining session has not finished yet.', 400);
  }

  // Cap the effective end-of-mining at miningEndTime so a late claim never
  // pays more than the session actually ran for.
  const sessionEnd = miningEndTime;
  const elapsedSeconds = computeElapsedSeconds(rewardDoc.miningStartTime, sessionEnd);

  // ---- Server-side reward computation (Summing points from history) ----
  const history = rewardDoc.multiplierHistory || [];
  if (history.length > 0) {
    const lastEntry = history[history.length - 1];
    if (!lastEntry.endTime) {
      lastEntry.endTime = sessionEnd;
      const start = new Date(lastEntry.startTime).getTime();
      const end = sessionEnd.getTime();
      lastEntry.duration = Math.max(0, Math.floor((end - start) / 1000));
    }
  }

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
        claimDate: now,
        isActive: false,
        multiplierHistory: history,
      },
    },
    { new: true },
  );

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

  // 1. Find ALL claimed (not yet withdrawn) rewards
  const rewards = await Reward.find({ email: user.email, status: 'claimed' });
  const dailyClaims = await DailyReward.find({ email: user.email, status: 'claimed' });

  if ((!rewards || rewards.length === 0) && (!dailyClaims || dailyClaims.length === 0)) {
    throw new MiningError('No claimed rewards available for withdrawal.', 404);
  }

  const now = new Date();
  const settings = await getSettings();
  const coinPrice = settings.coinPrice;
  const multipliers = settings.dailyRewards;

  // 2. Sum mining amounts
  const miningAmount = rewards.reduce((sum, r) => sum + (r.totalEarned || 0), 0);

  // 3. Sum daily amounts (re-calculate for precision)
  const dailyAmount = dailyClaims.reduce((acc, claim) => {
    const multiplier = multipliers[claim.dayNumber - 1] || 0;
    return acc + (multiplier * coinPrice);
  }, 0);

  const totalAmount = miningAmount + dailyAmount;

  if (totalAmount <= 0) {
    throw new MiningError('Reward amount is zero — nothing to withdraw.', 400);
  }

  // 4. Move ALL mining rewards to 'withdrawal' state
  if (rewards.length > 0) {
    await Reward.updateMany(
      { email: user.email, status: 'claimed' },
      {
        $set: {
          status: 'withdrawal',
          withdrawalDate: now,
        },
      }
    );
  }

  // 5. Move ALL daily rewards to 'withdrawal' state
  if (dailyClaims.length > 0) {
    await DailyReward.updateMany(
      { email: user.email, status: 'claimed' },
      {
        $set: {
          status: 'withdrawal',
          withdrawalDate: now,
        },
      }
    );
  }

  // 6. Create ONE pending withdrawal history record
  const withdrawal = await WithdrawHistory.create({
    email: user.email,
    rewardId: rewards.length > 0 ? rewards[0]._id : null,
    amount: totalAmount,
    wallet: user.wallet || '',
    status: 'pending',
    isActive: true,
    withdrawalDate: now,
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

/* ------------------------------------------------------------------ */
/*  Wallet balance (public)                                           */
/* ------------------------------------------------------------------ */

const getWalletBalance = async ({ userId }) => {
  const user = await User.findById(userId);
  if (!user) return 0;
  return aggregateWalletBalance(user.email);
};

const getAccountStats = async ({ userId }) => {
  const user = await User.findById(userId).lean();
  if (!user) {
    throw new MiningError('User not found.', 404);
  }

  // 1. Total Withdrawal
  const withdrawalPipeline = [
    { $match: { email: user.email } },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ];
  const [withdrawalResult] = await WithdrawHistory.aggregate(withdrawalPipeline);
  const totalWithdrawal = withdrawalResult ? withdrawalResult.total : 0;

  // 2. Mining Speed
  // We look for the most recent reward doc to see its speed
  const lastReward = await Reward.findOne({ email: user.email }).sort({ lastUpdated: -1 }).lean();
  const miningSpeed = lastReward?.speed || '1 KH/s'; // Default speed

  // 3. Recent Exploits (5 most recent)
  // We merge Rewards (claims) and WithdrawHistory
  const recentRewards = await Reward.find({ 
    email: user.email, 
    status: { $in: ['claimed', 'withdrawal'] } 
  })
    .sort({ claimDate: -1 })
    .limit(5)
    .lean();

  const recentWithdrawals = await WithdrawHistory.find({ 
    email: user.email 
  })
    .sort({ withdrawalDate: -1 })
    .limit(5)
    .lean();

  // Combine and sort
  const exploits = [
    ...recentRewards.map(r => ({
      id: r._id,
      type: 'mining',
      heading: 'Mining Reward',
      time: r.claimDate || r.lastUpdated,
      value: r.totalEarned,
      positive: true
    })),
    ...recentWithdrawals.map(w => ({
      id: w._id,
      type: 'withdrawal',
      heading: 'Withdrawal Req',
      time: w.withdrawalDate || w.createdAt,
      value: w.amount,
      positive: false
    }))
  ]
    .sort((a, b) => new Date(b.time) - new Date(a.time))
    .slice(0, 5);

  return {
    totalWithdrawal,
    miningSpeed,
    recentExploits: exploits
  };
};

module.exports = {
  MiningError,
  startMining,
  getActiveSession,
  claimReward,
  withdrawMining,
  getPendingWithdrawals,
  getWalletBalance,
  getAccountStats,
};
