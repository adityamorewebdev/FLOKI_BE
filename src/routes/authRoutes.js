const express = require('express');
const router = express.Router();

const { verifyFirebaseToken, loadMongoUser } = require('../middleware/authMiddleware');
const { validateRegister, validateLogin, validateGoogleAuth } = require('../middleware/validate');

const {
  registerUser,
  loginUser,
  googleAuth,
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

// DELETE /api/auth/ - Deactivate account
router.delete('/', verifyFirebaseToken, loadMongoUser, deactivateAccount);

module.exports = router;
