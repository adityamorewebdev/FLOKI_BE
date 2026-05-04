require('dotenv').config();

const express = require('express');
const cors = require('cors');
const connectDB = require('./src/config/db');
const authRoutes = require('./src/routes/authRoutes');
const miningRoutes = require('./src/routes/miningRoutes');
const dailyRewardRoutes = require('./src/routes/dailyRewardRoutes');
const giftRoutes = require('./src/routes/giftRoutes');
const referralRoutes = require('./src/routes/referralRoutes');
const reportRoutes = require('./src/routes/reportRoutes');
const notificationRoutes = require('./src/routes/notificationRoutes');
const helmet = require('helmet');
const errorHandler = require('./src/middleware/errorHandler');
const { startJobs } = require('./src/services/jobService');

const app = express();
const PORT = process.env.PORT || 3000;

const startServer = async () => {
  await connectDB();

  // Basic Security
  app.use(helmet());

  app.use(cors({ origin: process.env.CLIENT_URL || '*' }));
  app.use(express.json());
  
  // Start background jobs
  startJobs();

  app.get('/', (req, res) => {
    res.json({ message: 'Floki Backend API is running.' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/mining', miningRoutes);
  app.use('/api/daily-rewards', dailyRewardRoutes);
  app.use('/api/gift', giftRoutes);
  app.use('/api/referrals', referralRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use(errorHandler);

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server is running on port ${PORT} (all interfaces)`);
  });
};

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
