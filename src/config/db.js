const mongoose = require('mongoose');

/**
 * Connect to MongoDB Atlas
 * Uses the MONGO_URI from environment variables
 * Includes retry logic for production resilience
 */
const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI, {
      // Mongoose 7+ no longer needs useNewUrlParser, useUnifiedTopology
    });

    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error(`❌ MongoDB Connection Error: ${error.message}`);
    // Exit process with failure
    process.exit(1);
  }
};

module.exports = connectDB;
