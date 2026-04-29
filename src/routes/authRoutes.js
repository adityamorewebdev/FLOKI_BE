const express = require('express');
const router = express.Router();

const {
  verifyFirebaseToken,
  loadMongoUser,
  loadMongoUserAllowInactive,
} = require('../middleware/authMiddleware');
const { validateRegister, validateLogin, validateGoogleAuth } = require('../middleware/validate');

const {
  registerUser,
  loginUser,
  googleAuth,
  getCurrentUser,
  getAppSettings,
  acceptTerms,
  logoutUser,
  updatePushToken,
  deactivateAccount,
} = require('../controllers/authController');

/**
 * Auth Routes
 * Base path: /api/auth
 */

// POST /api/auth/register - Email/Password registration
router.post('/register', validateRegister, verifyFirebaseToken, registerUser);

// POST /api/auth/login - Email/Password login
router.post('/login', validateLogin, verifyFirebaseToken, loginUser);

// POST /api/auth/google - Google Sign-In
router.post('/google', validateGoogleAuth, verifyFirebaseToken, googleAuth);

// GET /api/auth/me - Current session user, including banned accounts
router.get('/me', verifyFirebaseToken, loadMongoUserAllowInactive, getCurrentUser);

// GET /api/auth/settings - Public app settings managed in GlobalSetting
router.get('/settings', getAppSettings);

// POST /api/auth/terms/accept - Accept current terms version for this login session
router.post('/terms/accept', verifyFirebaseToken, loadMongoUserAllowInactive, acceptTerms);

// POST /api/auth/logout - Record logout metadata
router.post('/logout', verifyFirebaseToken, loadMongoUserAllowInactive, logoutUser);

// POST /api/auth/push-token - Update the active device push token
router.post('/push-token', verifyFirebaseToken, loadMongoUserAllowInactive, updatePushToken);

// DELETE /api/auth/ - Deactivate account
router.delete('/', verifyFirebaseToken, loadMongoUser, deactivateAccount);

module.exports = router;
