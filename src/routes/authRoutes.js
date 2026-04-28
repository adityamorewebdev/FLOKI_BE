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

// DELETE /api/auth/ - Deactivate account
router.delete('/', verifyFirebaseToken, loadMongoUser, deactivateAccount);

module.exports = router;
