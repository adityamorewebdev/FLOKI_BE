const express = require('express');
const router = express.Router();
const {
  verifyFirebaseToken,
  loadMongoUser,
} = require('../middleware/authMiddleware');
const {
  getStatus,
  claimReward,
} = require('../controllers/dailyRewardController');

const auth = [verifyFirebaseToken, loadMongoUser];

// GET  /api/daily-rewards/status
router.get('/status', auth, getStatus);

// POST /api/daily-rewards/claim
router.post('/claim', auth, claimReward);

module.exports = router;
