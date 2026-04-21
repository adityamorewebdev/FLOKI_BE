const express = require('express');
const router = express.Router();
const {
  verifyFirebaseToken,
  loadMongoUser,
} = require('../middleware/authMiddleware');
const { claimGift } = require('../controllers/giftController');

const auth = [verifyFirebaseToken, loadMongoUser];

// POST /api/gift/claim
router.post('/claim', auth, claimGift);

module.exports = router;
