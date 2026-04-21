require('dotenv').config();

const express = require('express');
const cors = require('cors');
const connectDB = require('./src/config/db');
const authRoutes = require('./src/routes/authRoutes');
const miningRoutes = require('./src/routes/miningRoutes');
const dailyRewardRoutes = require('./src/routes/dailyRewardRoutes');
const giftRoutes = require('./src/routes/giftRoutes');
const referralRoutes = require('./src/routes/referralRoutes');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const errorHandler = require('./src/middleware/errorHandler');

const app = express();
const PORT = process.env.PORT || 3000;

// Rate limiting: 100 requests per 15 minutes per IP
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests from this IP, please try again after 15 minutes.'
  }
});

const startServer = async () => {
  await connectDB();

  // Basic Security & Logging
  app.use(limiter);
  app.use(helmet());

  app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

  app.use(cors({ origin: process.env.CLIENT_URL || '*' }));
  app.use(express.json());

  app.use((req, res, next) => {
    if (req.path.startsWith('/api/auth')) {
      console.log(`[AUTH HIT] ${req.method} ${req.path}`);
    }
    next();
  });

  app.get('/', (req, res) => {
    res.json({ message: 'Floki Backend API is running.' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/mining', miningRoutes);
  app.use('/api/daily-rewards', dailyRewardRoutes);
  app.use('/api/gift', giftRoutes);
  app.use('/api/referrals', referralRoutes);
  app.use(errorHandler);

  app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
  });
};

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
