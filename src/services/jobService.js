const cron = require('node-cron');
const Reward = require('../models/Reward');
const User = require('../models/User');
const { createUserNotification } = require('./notificationService');

/**
 * Periodically checks for completed mining sessions and sends notifications.
 */
const startJobs = () => {
  // Run every minute
  cron.schedule('* * * * *', async () => {
    try {
      const now = new Date();
      
      // Find rewards that are still in 'mining' status but have passed their end time
      // and haven't had a completion notification sent yet.
      const completedRewards = await Reward.find({
        status: 'mining',
        notificationSent: { $ne: true },
        miningStartTime: { $ne: null }
      });

      for (const reward of completedRewards) {
        const durationSeconds = (reward.selectedHour || 0) * 3600;
        const endTime = new Date(new Date(reward.miningStartTime).getTime() + durationSeconds * 1000);

        if (now >= endTime) {
          const user = await User.findOne({ email: reward.email });
          if (user) {
            await createUserNotification({
              user,
              type: 'mining_completed',
              title: 'Mining Complete!',
              body: 'Your mining session has finished. Tap here to claim your rewards!',
              meta: {
                sessionId: String(reward._id),
                rewardAmount: reward.totalEarned || 0
              },
            });

            // Mark as notified
            reward.notificationSent = true;
            await reward.save();
          }
        }
      }
    } catch (err) {
      console.error('[JOBS] Error in mining completion check:', err);
    }
  });

  // console.log('✅ Background jobs initialized.');
};

module.exports = {
  startJobs,
};
