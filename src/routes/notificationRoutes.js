const express = require('express');

const router = express.Router();
const {
  verifyFirebaseToken,
  loadMongoUser,
} = require('../middleware/authMiddleware');
const {
  getNotifications,
  markAllRead,
} = require('../controllers/notificationController');

const auth = [verifyFirebaseToken, loadMongoUser];

router.get('/', auth, getNotifications);
router.post('/read-all', auth, markAllRead);

module.exports = router;
