const admin = require('../config/firebaseAdmin');
const User = require('../models/User');
const crypto = require('crypto');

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

  const notificationId = crypto.randomUUID();

  const pushed = await sendPush({
    token: user.fcmToken || '',
    title,
    body,
    data: {
      type,
      notificationId,
      ...meta,
    },
  });

  return { notificationId, type, title, body, pushed };
};

const listNotifications = async () => {
  return [];
};

const markAllNotificationsRead = async () => {
  return;
};

module.exports = {
  createUserNotification,
  listNotifications,
  markAllNotificationsRead,
};
