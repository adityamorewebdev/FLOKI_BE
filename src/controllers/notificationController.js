const {
  listNotifications,
  markAllNotificationsRead,
} = require('../services/notificationService');

const getNotifications = async (req, res, next) => {
  try {
    const notifications = await listNotifications({
      userId: req.user._id,
      limit: req.query?.limit,
    });

    return res.status(200).json({
      success: true,
      notifications,
    });
  } catch (error) {
    return next(error);
  }
};

const markAllRead = async (req, res, next) => {
  try {
    await markAllNotificationsRead({ userId: req.user._id });
    return res.status(200).json({
      success: true,
      message: 'Notifications marked as read.',
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getNotifications,
  markAllRead,
};
