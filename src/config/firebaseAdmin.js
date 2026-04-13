const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');

// To operate purely without storing the raw JSON, we check if credentials are provided in env, 
// otherwise we look for a service account file manually.
let serviceAccount;

try {
  // If provided directly as an env variable (base64 or stringified JSON):
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
  } else {
    // Look for the JSON file securely placed inside config directory
    const serviceAccountPath = path.resolve(__dirname, 'serviceAccountKey.json');
    if (fs.existsSync(serviceAccountPath)) {
      serviceAccount = require(serviceAccountPath);
    } else {
      console.warn('⚠️ Firebase serviceAccountKey.json is missing or FIREBASE_SERVICE_ACCOUNT env var not set.');
      console.warn('⚠️ Firebase token verification will fail until configured.');
    }
  }

  if (serviceAccount && !admin.apps.length) {
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount)
    });
    console.log(`✅ Firebase Admin SDK Initialized for project: ${serviceAccount.project_id}`);
  }
} catch (error) {
  console.error('❌ Failed to initialize Firebase Admin SDK:', error.message);
}

module.exports = admin;
