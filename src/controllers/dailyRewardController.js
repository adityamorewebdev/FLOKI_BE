const dailyRewardService = require('../services/dailyRewardService');

const getStatus = async (req, res, next) => {
  try {
    const status = await dailyRewardService.getDailyRewardStatus(req.user.email);
    return res.status(200).json({
      success: true,
      status,
    });
  } catch (error) {
    return next(error);
  }
};

const claimReward = async (req, res, next) => {
  try {
    const { dayNumber, adWatched, adId } = req.body;
    if (!dayNumber) {
      return res.status(400).json({ success: false, message: 'dayNumber is required.' });
    }

    const claim = await dailyRewardService.claimDailyReward(req.user.email, dayNumber, {
      adWatched,
      adId,
    });
    return res.status(201).json({
      success: true,
      message: 'Daily reward claimed successfully.',
      claim,
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

module.exports = {
  getStatus,
  claimReward,
};
