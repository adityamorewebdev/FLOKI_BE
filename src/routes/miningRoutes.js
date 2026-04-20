const express = require('express');
const router = express.Router();

const {
  verifyFirebaseToken,
  loadMongoUser,
} = require('../middleware/authMiddleware');
const {
  startMining,
  getMiningStatus,
  claimMining,
  withdrawMining,
  getPendingWithdrawals,
  getWalletBalance,
  getAccountStats,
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

// POST /api/mining/claim               — claim reward after timer completes
router.post('/claim', auth, claimMining);

// POST /api/mining/withdraw            — initiate withdrawal of claimed reward
router.post('/withdraw', auth, withdrawMining);

// GET  /api/mining/withdrawals/pending — list pending withdrawals for wallet tab
router.get('/withdrawals/pending', auth, getPendingWithdrawals);

// GET  /api/mining/wallet              — aggregated wallet balance (claimed only)
router.get('/wallet', auth, getWalletBalance);

// GET  /api/mining/account-stats       — total withdrawal, speed, and recent transactions
router.get('/account-stats', auth, getAccountStats);

module.exports = router;
