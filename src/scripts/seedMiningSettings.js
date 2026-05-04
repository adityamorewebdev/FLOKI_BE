/**
 * Idempotent seeder for mining global settings.
 * Run with: node src/scripts/seedMiningSettings.js
 */

require('dotenv').config();

const mongoose = require('mongoose');
const connectDB = require('../config/db');
const GlobalSetting = require('../models/GlobalSetting');
const { DEFAULT_SETTINGS } = require('../constants/miningConfig');

const run = async () => {
  await connectDB();
  try {
    const result = await GlobalSetting.findOneAndUpdate(
      {},
      {
        $set: Object.fromEntries(
          Object.entries(DEFAULT_SETTINGS).filter(([key]) => key !== 'admobSettings')
        ),
        $setOnInsert: {
          admobSettings: DEFAULT_SETTINGS.admobSettings,
        },
        $unset: {
          termsVersion: '',
        },
      },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );
    console.log(`[SEED] baseDollarValue = ${result.baseDollarValue}`);
    console.log(`[SEED] coinPrice = ${result.coinPrice}`);
    console.log(`[SEED] dailyRewards = [${result.dailyRewards.join(', ')}]`);
    console.log(`[SEED] faqItems = ${result.faqItems?.length || 0}`);
    console.log(`[SEED] termsItems = ${result.termsItems?.length || 0}`);
    console.log(`[SEED] aboutItems = ${result.aboutItems?.length || 0}`);
    console.log('[SEED] Mining settings updated.');
  } catch (err) {
    console.error('[SEED] Failed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
  }
};

run();
