const admin = require('../config/firebaseAdmin');
const Notification = require('../models/Notification');
const User = require('../models/User');

const stringifyData = (value) => {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
};

const sanitizeData = (data = {}) =>
  Object.entries(data).reduce((acc, [key, value]) => {
    acc[key] = stringifyData(value);
    return acc;
  }, {});

const sendPush = async ({ token, title, body, data }) => {
  if (!token || !admin.apps.length) {
    return false;
  }

  try {
    await admin.messaging().send({
      token,
      notification: {
        title,
        body,
      },
      data: sanitizeData(data),
      android: {
        priority: 'high',
        notification: {
          sound: 'default',
        },
      },
      apns: {
        payload: {
          aps: {
            sound: 'default',
          },
        },
      },
    });
    return true;
  } catch (error) {
    const code = error?.code || '';
    if (
      code === 'messaging/registration-token-not-registered' ||
      code === 'messaging/invalid-registration-token'
    ) {
      await User.updateOne({ fcmToken: token }, { $set: { fcmToken: '' } });
    }
    return false;
  }
};

const createUserNotification = async ({
  user,
  type,
  title,
  body,
  meta = {},
}) => {
  if (!user?._id || !user?.email) {
    return null;
  }

  const notification = await Notification.create({
    userId: user._id,
    email: user.email,
    type,
    title,
    body,
    meta,
  });

  const pushed = await sendPush({
    token: user.fcmToken || '',
    title,
    body,
    data: {
      type,
      notificationId: String(notification._id),
      ...meta,
    },
  });

  if (pushed) {
    await Notification.updateOne(
      { _id: notification._id },
      { $set: { sentAt: new Date() } },
    );
  }

  return notification;
};

const listNotifications = async ({ userId, limit = 30 }) => {
  const normalizedLimit = Math.max(1, Math.min(100, parseInt(limit, 10) || 30));
  const notifications = await Notification.find({ userId })
    .sort({ createdDate: -1 })
    .limit(normalizedLimit)
    .lean();

  return notifications.map((item) => ({
    notificationId: String(item._id),
    type: item.type,
    title: item.title,
    body: item.body,
    isRead: Boolean(item.isRead),
    sentAt: item.sentAt ? new Date(item.sentAt).toISOString() : null,
    createdAt: item.createdDate ? new Date(item.createdDate).toISOString() : null,
    meta: sanitizeData(item.meta || {}),
  }));
};

const markAllNotificationsRead = async ({ userId }) => {
  await Notification.updateMany(
    { userId, isRead: false },
    { $set: { isRead: true } },
  );
};

module.exports = {
  createUserNotification,
  listNotifications,
  markAllNotificationsRead,
};
