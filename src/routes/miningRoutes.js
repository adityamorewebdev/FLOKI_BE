const express = require('express');
const router = express.Router();

const {
  verifyFirebaseToken,
  loadMongoUser,
} = require('../middleware/authMiddleware');
const {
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
} = require('../controllers/miningController');

/**
 * Mining Routes
 * Base path: /api/mining
 * All endpoints require a valid Firebase ID token; the resolved Mongo user
 * is attached to req.user by loadMongoUser.
 */

const auth = [verifyFirebaseToken, loadMongoUser];

// GET  /api/mining/status              — get current active session (or null)
router.get('/status', auth, getMiningStatus);

// POST /api/mining/start               — begin a 1-minute mining session
router.post('/start', auth, startMining);

// POST /api/mining/multiplier          — change multiplier during active mining
router.post('/multiplier', auth, changeMultiplier);

// POST /api/mining/claim               — claim reward after timer completes
router.post('/claim', auth, claimMining);

// POST /api/mining/withdraw            — initiate withdrawal of claimed reward
router.post('/withdraw', auth, withdrawMining);

// GET  /api/mining/withdrawals/pending — list pending withdrawals for wallet tab
router.get('/withdrawals/pending', auth, getPendingWithdrawals);

// GET  /api/mining/withdrawals/paid    — list completed withdrawals for wallet tab
router.get('/withdrawals/paid', auth, getPaidWithdrawals);

// GET  /api/mining/wallet              — aggregated wallet balance (claimed only)
router.get('/wallet', auth, getWalletBalance);

// GET  /api/mining/account-stats       — total withdrawal, speed, and recent transactions
router.get('/account-stats', auth, getAccountStats);

// GET  /api/mining/history             — paginated lifetime transaction history (?page=1&limit=10)
router.get('/history', auth, getTransactionHistory);

// GET  /api/mining/leaderboard         — top lifetime earners (?limit=10)
router.get('/leaderboard', auth, getLeaderboard);

module.exports = router;
