/**
 * Mining configuration
 * Single source of truth for mining-related constants.
 * Fallback values are used if the GlobalSetting collection has not been seeded.
 */

const MINING_DURATION_SECONDS = 60; // Default/fallback: 1 minute
const MINING_DURATION_MS = MINING_DURATION_SECONDS * 1000;
const ALLOWED_MINING_DURATIONS_SECONDS = Object.freeze([60, 3600, 7200, 18000]);

const DEFAULT_SETTINGS = Object.freeze({
  baseDollarValue: 0.0002,
  coinPrice: 0.0003,
  dailyRewards: [0.0012, 0.001533, 0.0018667, 0.0020, 0.0025333, 0.0030667, 0.0032],
});

const DEFAULT_MULTIPLIER = 1;

const SESSION_STATUS = Object.freeze({
  ACTIVE: 'active',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
});

const TRANSACTION_TYPES = Object.freeze({
  MINING: 'mining',
});

module.exports = {
  MINING_DURATION_SECONDS,
  MINING_DURATION_MS,
  ALLOWED_MINING_DURATIONS_SECONDS,
  DEFAULT_SETTINGS,
  DEFAULT_MULTIPLIER,
  SESSION_STATUS,
  TRANSACTION_TYPES,
};
