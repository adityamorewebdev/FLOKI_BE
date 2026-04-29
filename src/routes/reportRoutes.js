const express = require('express');

const router = express.Router();

const {
  verifyFirebaseToken,
  loadMongoUserAllowInactive,
} = require('../middleware/authMiddleware');
const {
  submitReport,
  fetchMyReports,
  fetchReportDetails,
} = require('../controllers/reportController');

router.use(verifyFirebaseToken, loadMongoUserAllowInactive);

router.route('/')
  .post(submitReport)
  .get(fetchMyReports);

router.get('/:reportId', fetchReportDetails);

module.exports = router;
