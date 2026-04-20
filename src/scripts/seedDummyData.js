/**
 * Idempotent seeder that inserts one fully-populated dummy document into
 * every collection so that all schema attributes become visible in MongoDB.
 *
 * Run with: node src/scripts/seedDummyData.js
 */

require('dotenv').config();

const mongoose = require('mongoose');
const connectDB = require('../config/db');
const {
  User,
  Reward,
  DailyReward,
  GlobalSetting,
  WithdrawHistory,
} = require('../models');
const {
  DEFAULT_SETTINGS,
} = require('../constants/miningConfig');

const DUMMY_EMAIL = 'dummy-seed@example.com';
const DUMMY_WALLET = '0xDUMMY0000000000000000000000000000000DEAD';
const SEED_SESSION_START = new Date('2026-01-01T00:00:00.000Z');
const SEED_SESSION_END = new Date('2026-01-01T01:00:00.000Z');
const SEED_WITHDRAWAL_DATE = new Date('2026-01-02T12:00:00.000Z');

const upsertUser = async () => {
  const doc = {
    uid: 'dummySeedUid000000000000000',
    email: DUMMY_EMAIL,
    name: 'Dummy Seed User',
    accountType: 'google',
    referredBy: null,
    walletId: 'dummy-wallet-id-0001',
    imageUrl: 'https://example.com/avatars/dummy.png',
    wallet: DUMMY_WALLET,
    fcmToken: 'dummy-fcm-token-xyz',
    status: 'active',
    bannedDate: new Date('2025-12-31T00:00:00.000Z'),
    bannedReason: 'N/A - seed illustration',
    deletedDate: new Date('2025-12-31T00:00:00.000Z'),
    devices: [
      {
        deviceId: 'dummy-device-001',
        deviceName: 'Pixel 8 Pro',
        model: 'Pixel 8 Pro',
        brand: 'Google',
        systemVersion: '14',
        isActive: true,
        lastSeen: new Date(),
      },
    ],
    walletBalance: 123.45,
  };
  return User.findOneAndUpdate(
    { email: DUMMY_EMAIL },
    { $set: doc },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
};

const upsertReward = async () => {
  const doc = {
    email: DUMMY_EMAIL,
    multiplier: 2,
    multiplierHistory: [
      {
        multiplier: 2,
        startTime: SEED_SESSION_START,
        endTime: SEED_SESSION_END,
        earnedPoints: 100,
        expectedPoints: 120,
        duration: 3600,
        adWatched: true,
      },
    ],
    status: 'mining',
    isActive: true,
    miningStartTime: SEED_SESSION_START,
    miningEndTime: SEED_SESSION_END,
    currentMultiplierStartTime: SEED_SESSION_START,
    selectedHour: 1,
    selectedMiningPower: 'standard',
    speed: '1x',
    totalEarned: 500,
    currentMiningPoints: 120,
    baseDollarValue: 0.01,
    dollarToFlokiRate: 100000,
    isPaidPlan: false,
    dollarPlanPerSec: 0.00001,
    baseRate: 0.0014705882,
    adsWatchedCount: 3,
    withdrawalDate: SEED_WITHDRAWAL_DATE,
    wallet: DUMMY_WALLET,
    withdrawId: 'WDR-DUMMY-0001',
    claimDate: SEED_SESSION_END,
    type: 'mining'
  };
  return Reward.findOneAndUpdate(
    { email: DUMMY_EMAIL, type: 'mining' },
    { $set: doc },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
};

const upsertDailyRewards = async () => {
  const results = [];
  for (let day = 1; day <= 3; day += 1) {
    const doc = {
      email: DUMMY_EMAIL,
      day,
      amount: day * 10,
      status: day === 1 ? 'claimed' : 'pending',
      isActive: true,
      claimedAt: day === 1 ? new Date() : null,
      withdrawalDate: day === 1 ? SEED_WITHDRAWAL_DATE : null,
    };
    const result = await DailyReward.findOneAndUpdate(
      { email: DUMMY_EMAIL, day },
      { $set: doc },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    results.push(result);
  }
  return results;
};

const upsertGlobalSettings = async () => {
  return GlobalSetting.findOneAndUpdate(
    {},
    { $set: DEFAULT_SETTINGS },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
};

const upsertWithdrawHistory = async () => {
  const doc = {
    email: DUMMY_EMAIL,
    amount: 250,
    wallet: DUMMY_WALLET,
    status: 'completed',
    isActive: true,
    withdrawalDate: SEED_WITHDRAWAL_DATE,
  };
  return WithdrawHistory.findOneAndUpdate(
    { email: DUMMY_EMAIL, withdrawalDate: SEED_WITHDRAWAL_DATE },
    { $set: doc },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
};

const run = async () => {
  await connectDB();
  try {
    const user = await upsertUser();
    console.log(`[SEED] users: ${user.email} (${user._id})`);

    const reward = await upsertReward();
    console.log(`[SEED] rewards: ${reward._id}`);

    const dailyRewards = await upsertDailyRewards();
    console.log(`[SEED] dailyrewards: ${dailyRewards.length} entries`);

    const settings = await upsertGlobalSettings();
    console.log(
      `[SEED] globalsettings: baseDollarValue=${settings.baseDollarValue}, coinPrice=${settings.coinPrice}, dailyRewards=[${settings.dailyRewards.join(', ')}]`
    );

    const withdraw = await upsertWithdrawHistory();
    console.log(`[SEED] withdrawhistory: ${withdraw._id}`);

    console.log('[SEED] Dummy data seeded successfully.');
  } catch (err) {
    console.error('[SEED] Failed:', err);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
  }
};

run();
