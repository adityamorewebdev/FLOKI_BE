const express = require('express');

const router = express.Router();

const { verifyFirebaseToken, loadMongoUser } = require('../middleware/authMiddleware');
const {
  submitReport,
  fetchMyReports,
  fetchReportDetails,
} = require('../controllers/reportController');

router.use(verifyFirebaseToken, loadMongoUser);

router.route('/')
  .post(submitReport)
  .get(fetchMyReports);

router.get('/:reportId', fetchReportDetails);

module.exports = router;
