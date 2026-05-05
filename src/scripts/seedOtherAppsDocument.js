/**
 * Replaces the standalone "otherapps" document in globalsettings
 * with the exact required shape and no extra fields.
 *
 * Run with: node src/scripts/seedOtherAppsDocument.js
 */

require('dotenv').config();

const mongoose = require('mongoose');
const connectDB = require('../config/db');

const OTHER_APPS_DOCUMENT = {
  _id: new mongoose.Types.ObjectId('69a13bb07723d439930b2de7'),
  type: 'otherapps',
  apps: [
    {
      id: '1',
      name: 'ApeCoin Mining',
      tagline: 'Mine & Earn',
      description:
        'Mine ApeCoin rewards directly from your phone with a smooth passive earning experience.',
      link: 'https://www.apecoin.com/',
      icon: 'https://res.cloudinary.com/dwem47djx/image/upload/v1777893149/apecoin_xaf2nm.webp',
      gradient: ['#020617', '#071226'],
      accentColor: '#2A5298',
      badge: 'Trending',
      comingSoon: false,
      isActive: true,
    },
    {
      id: '2',
      name: 'BabyDoge Mining',
      tagline: 'Mine & Earn',
      description:
        'Earn BabyDoge rewards with lightweight mining and fun passive income features.',
      link: 'https://babydoge.com/',
      icon: 'https://res.cloudinary.com/dwem47djx/image/upload/v1777893149/babydoge_bg87si.webp',
      gradient: ['#020617', '#071226'],
      accentColor: '#FFD166',
      badge: 'Popular',
      comingSoon: false,
      isActive: true,
    },
    {
      id: '3',
      name: 'PenguCoin Mining',
      tagline: 'Mine & Earn',
      description: 'Simple and engaging mining experience to earn PenguCoin rewards daily.',
      link: 'https://pengucoin.io/',
      icon: 'https://res.cloudinary.com/dwem47djx/image/upload/v1777893149/pengu_f6k1ah.webp',
      gradient: ['#020617', '#071226'],
      accentColor: '#36D1DC',
      badge: 'New',
      comingSoon: false,
      isActive: false,
    },
    {
      id: '4',
      name: 'XRP Mining',
      tagline: 'Mine & Earn',
      description: 'Experience fast and efficient reward mining inspired by XRP technology.',
      link: 'https://xrpl.org/',
      icon: 'https://res.cloudinary.com/dwem47djx/image/upload/v1777893149/image_njfx5q.jpg',
      gradient: ['#020617', '#071226'],
      accentColor: '#00C2FF',
      badge: 'Stable',
      comingSoon: false,
      isActive: true,
    },
  ],
};

const run = async () => {
  await connectDB();

  try {
    const collection = mongoose.connection.db.collection('globalsettings');

    const existing = await collection.findOne({ type: 'otherapps' }, { projection: { _id: 1 } });
    const filter = existing?._id ? { _id: existing._id } : { _id: OTHER_APPS_DOCUMENT._id };

    const result = await collection.replaceOne(filter, OTHER_APPS_DOCUMENT, { upsert: true });

    console.log(
      `[SEED] otherapps matched=${result.matchedCount} modified=${result.modifiedCount} upserted=${result.upsertedCount}`
    );
    console.log('[SEED] otherapps document now contains only _id, type, and apps.');
  } catch (err) {
    console.error('[SEED] Failed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
  }
};

run();
