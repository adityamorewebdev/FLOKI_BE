/**
 * Pure formula utilities for mining math.
 * No DB calls, no side effects — easy to unit-test and reuse on the frontend.
 */

const { MINING_DURATION_SECONDS } = require('../constants/miningConfig');

const SECONDS_IN_HOUR = 3600;

const toPositiveNumber = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

/**
 * RATE_VALUE = BASE_DOLLAR_VALUE / (usd amount of your coin)
 */
const computeRateValue = (baseDollarValue, coinPrice) => {
  const base = toPositiveNumber(baseDollarValue);
  const price = toPositiveNumber(coinPrice);
  if (!base || !price) return 0;
  return base / price;
};

/**
 * flokiPerHour = RATE_VALUE * multiplier
 */
const computeFlokiPerHour = (rateValue, multiplier) => {
  return toPositiveNumber(rateValue) * toPositiveNumber(multiplier, 1);
};

/**
 * baseRatePerSecond = flokiPerHour / 3600
 */
const computeBaseRatePerSecond = (flokiPerHour) => {
  return toPositiveNumber(flokiPerHour) / SECONDS_IN_HOUR;
};

/**
 * totalRatePerSecond = baseRatePerSecond + 0 // Plan bonus is always 0
 */
const computeTotalRatePerSecond = (baseRatePerSecond) => {
  return toPositiveNumber(baseRatePerSecond);
};

/**
 * Convenience: produce all per-tick figures for the frontend in one shot.
 */
const buildRateBundle = ({ baseDollarValue, coinPrice, multiplier }) => {
  const rateValue = computeRateValue(baseDollarValue, coinPrice);
  const flokiPerHour = computeFlokiPerHour(rateValue, multiplier);
  const baseRatePerSecond = computeBaseRatePerSecond(flokiPerHour);
  const ratePerSecond = computeTotalRatePerSecond(baseRatePerSecond);
  return { rateValue, flokiPerHour, ratePerSecond };
};

/**
 * points = durationInSeconds * totalRatePerSecond
 */
const computePoints = (durationInSeconds, totalRatePerSecond) => {
  return toPositiveNumber(durationInSeconds) * toPositiveNumber(totalRatePerSecond);
};

/**
 * Total Reward: Sum the points from all entries in multiplierHistory.
 */
const computeTotalRewardFromHistory = (history, baseDollarValue, coinPrice) => {
  if (!Array.isArray(history) || history.length === 0) return 0;

  return history.reduce((total, entry) => {
    const { ratePerSecond } = buildRateBundle({
      baseDollarValue,
      coinPrice,
      multiplier: entry.multiplier,
    });
    
    let duration = entry.duration || 0;
    if (entry.startTime && entry.endTime) {
      duration = Math.floor((new Date(entry.endTime) - new Date(entry.startTime)) / 1000);
    }
    
    return total + computePoints(duration, ratePerSecond);
  }, 0);
};

/**
 * Reward for `elapsedSeconds`, capped at the full mining duration.
 * coins = elapsedTime * ratePerSecond
 */
const computeReward = ({
  baseDollarValue,
  coinPrice,
  multiplier,
  elapsedSeconds,
  durationSeconds = MINING_DURATION_SECONDS,
}) => {
  const cappedElapsed = Math.max(
    0,
    Math.min(toPositiveNumber(elapsedSeconds), toPositiveNumber(durationSeconds, MINING_DURATION_SECONDS)),
  );
  const { ratePerSecond } = buildRateBundle({
    baseDollarValue,
    coinPrice,
    multiplier,
  });
  return computePoints(cappedElapsed, ratePerSecond);
};

/**
 * Elapsed seconds between two Date-like values, never negative, never > 1h.
 */
const computeElapsedSeconds = (startTime, endTime, durationSeconds = MINING_DURATION_SECONDS) => {
  const start = new Date(startTime).getTime();
  const end = new Date(endTime).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  const diffSec = Math.floor((end - start) / 1000);
  return Math.max(0, Math.min(diffSec, toPositiveNumber(durationSeconds, MINING_DURATION_SECONDS)));
};

module.exports = {
  computeRateValue,
  computeFlokiPerHour,
  computeBaseRatePerSecond,
  computeTotalRatePerSecond,
  computePoints,
  computeTotalRewardFromHistory,
  buildRateBundle,
  computeReward,
  computeElapsedSeconds,
};
