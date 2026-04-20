require('dotenv').config();

const express = require('express');
const cors = require('cors');
const connectDB = require('./src/config/db');
const authRoutes = require('./src/routes/authRoutes');
const miningRoutes = require('./src/routes/miningRoutes');
const dailyRewardRoutes = require('./src/routes/dailyRewardRoutes');
const errorHandler = require('./src/middleware/errorHandler');

const app = express();
const PORT = process.env.PORT || 3000;

const startServer = async () => {
  await connectDB();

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
  app.use(errorHandler);

  app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
  });
};

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
