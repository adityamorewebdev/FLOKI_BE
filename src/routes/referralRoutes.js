const express = require('express');
const router = express.Router();

const {
  verifyFirebaseToken,
  loadMongoUser,
} = require('../middleware/authMiddleware');
const { getReferralSummary } = require('../controllers/referralController');

const auth = [verifyFirebaseToken, loadMongoUser];

router.get('/summary', auth, getReferralSummary);

module.exports = router;
