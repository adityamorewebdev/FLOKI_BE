const referralService = require('../services/referralService');

const getReferralSummary = async (req, res, next) => {
  try {
    const summary = await referralService.getReferralSummary({
      userId: req.user._id,
    });

    return res.status(200).json({
      success: true,
      summary,
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getReferralSummary,
};
