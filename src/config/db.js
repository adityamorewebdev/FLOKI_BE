const mongoose = require('mongoose');
const models = require('../models');
const { DEFAULT_SETTINGS } = require('../constants/miningConfig');

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI, {
      // Mongoose 7+ no longer needs useNewUrlParser, useUnifiedTopology
    });

    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);

    // Materialize every registered collection so all of them are visible
    // in MongoDB even when no documents have been inserted yet.
    await Promise.all(
      Object.entries(models).map(async ([name, Model]) => {
        try {
          await Model.createCollection();
        } catch (err) {
          // NamespaceExists (code 48) means the collection already exists — safe to ignore.
          if (err.code !== 48) {
            console.warn(`⚠️  Could not create collection for ${name}: ${err.message}`);
          }
        }
      })
    );

    // Ensure a GlobalSetting document always exists with default values.
    const existing = await models.GlobalSetting.findOne().lean();
    if (!existing) {
      await models.GlobalSetting.create(DEFAULT_SETTINGS);
      console.log('🌱 GlobalSetting seeded with defaults.');
    }

    const collections = await mongoose.connection.db.listCollections().toArray();
    console.log(
      `📚 Collections ready (${collections.length}): ${collections.map((c) => c.name).join(', ')}`
    );
  } catch (error) {
    console.error(`❌ MongoDB Connection Error: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;
