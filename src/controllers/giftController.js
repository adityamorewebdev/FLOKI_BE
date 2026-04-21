const giftRewardService = require('../services/giftRewardService');

const claimGift = async (req, res) => {
  try {
    const result = await giftRewardService.claimGiftReward(req.user.email);
    return res.status(201).json({
      success: true,
      message: 'Gift reward claimed successfully.',
      ...result,
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message || 'Could not claim gift reward.',
    });
  }
};

module.exports = {
  claimGift,
};
