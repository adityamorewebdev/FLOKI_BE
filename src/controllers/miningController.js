/**
 * Mining controller — thin HTTP layer.
 * Delegates all logic to services/miningService.
 */

const miningService = require('../services/miningService');

const handleServiceError = (error, res, next) => {
  if (error?.name === 'MiningError') {
    return res.status(error.statusCode || 400).json({
      success: false,
      message: error.message,
    });
  }
  return next(error);
};

const startMining = async (req, res, next) => {
  try {
    const session = await miningService.startMining({
      userId: req.user._id,
      durationSeconds: req.body?.durationSeconds,
      multiplier: req.body?.multiplier,
      adWatched: req.body?.adWatched,
      adId: req.body?.adId,
      unlockHistory: req.body?.unlockHistory,
    });
    return res.status(201).json({
      success: true,
      message: 'Mining session started.',
      session,
    });
  } catch (error) {
    return handleServiceError(error, res, next);
  }
};

const changeMultiplier = async (req, res, next) => {
  try {
    const session = await miningService.changeMultiplier({
      userId: req.user._id,
      multiplier: req.body?.multiplier,
      adWatched: req.body?.adWatched,
      adId: req.body?.adId,
    });
    return res.status(200).json({
      success: true,
      message: 'Mining multiplier updated.',
      session,
    });
  } catch (error) {
    return handleServiceError(error, res, next);
  }
};

const getMiningStatus = async (req, res, next) => {
  try {
    const session = await miningService.getActiveSession({
      userId: req.user._id,
    });
    return res.status(200).json({
      success: true,
      session,
    });
  } catch (error) {
    return handleServiceError(error, res, next);
  }
};

const claimMining = async (req, res, next) => {
  try {
    const result = await miningService.claimReward({
      userId: req.user._id,
    });
    return res.status(200).json({
      success: true,
      message: 'Mining reward claimed.',
      ...result,
    });
  } catch (error) {
    return handleServiceError(error, res, next);
  }
};

const withdrawMining = async (req, res, next) => {
  try {
    const result = await miningService.withdrawMining({
      userId: req.user._id,
    });
    return res.status(201).json({
      success: true,
      message: 'Withdrawal request submitted.',
      ...result,
    });
  } catch (error) {
    return handleServiceError(error, res, next);
  }
};

const getPendingWithdrawals = async (req, res, next) => {
  try {
    const withdrawals = await miningService.getPendingWithdrawals({
      userId: req.user._id,
    });
    return res.status(200).json({
      success: true,
      withdrawals,
    });
  } catch (error) {
    return handleServiceError(error, res, next);
  }
};

const getPaidWithdrawals = async (req, res, next) => {
  try {
    const withdrawals = await miningService.getPaidWithdrawals({
      userId: req.user._id,
    });
    return res.status(200).json({
      success: true,
      withdrawals,
    });
  } catch (error) {
    return handleServiceError(error, res, next);
  }
};

const getWalletBalance = async (req, res, next) => {
  try {
    const balance = await miningService.getWalletBalance({
      userId: req.user._id,
    });
    return res.status(200).json({
      success: true,
      walletBalance: balance,
    });
  } catch (error) {
    return handleServiceError(error, res, next);
  }
};

const getAccountStats = async (req, res, next) => {
  try {
    const stats = await miningService.getAccountStats({
      userId: req.user._id,
    });
    return res.status(200).json({
      success: true,
      stats,
    });
  } catch (error) {
    return handleServiceError(error, res, next);
  }
};

const getTransactionHistory = async (req, res, next) => {
  try {
    const { page, limit } = req.query;
    const result = await miningService.getTransactionHistory({
      userId: req.user._id,
      page,
      limit,
    });
    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    return handleServiceError(error, res, next);
  }
};

const getLeaderboard = async (req, res, next) => {
  try {
    const { limit } = req.query;
    const leaderboard = await miningService.getLeaderboard({ limit });
    return res.status(200).json({
      success: true,
      leaderboard,
    });
  } catch (error) {
    return handleServiceError(error, res, next);
  }
};

module.exports = {
  startMining,
  changeMultiplier,
  getMiningStatus,
  claimMining,
  withdrawMining,
  getPendingWithdrawals,
  getPaidWithdrawals,
  getWalletBalance,
  getAccountStats,
  getTransactionHistory,
  getLeaderboard,
};
