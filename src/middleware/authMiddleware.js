const admin = require('../config/firebaseAdmin');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const extractFirebaseToken = (req) => {
  const bodyToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
  const authHeader = typeof req.headers.authorization === 'string'
    ? req.headers.authorization.trim()
    : '';

  if (bodyToken) {
    return bodyToken.startsWith('Bearer ') ? bodyToken.slice(7).trim() : bodyToken;
  }

  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }

  return '';
};

const isJwtLike = (token) => {
  const parts = token.split('.');
  return parts.length === 3 && parts.every(Boolean);
};

const isUserBanned = (user) => Boolean(user?.isBanned || user?.status === 'banned');
const isUserInactive = (user) =>
  user?.status === 'deactivated' || isUserBanned(user);

/**
 * Middleware: Verify Firebase ID Token
 * Extracts the user credentials cryptographically validated by Google servers.
 * Prevents clients from spoofing fake IDs or emails.
 */
const verifyFirebaseToken = async (req, res, next) => {
  try {
    const idToken = extractFirebaseToken(req);

    if (!idToken) {
      return res.status(401).json({
        success: false,
        message: 'No Firebase idToken provided. Unauthorized.',
      });
    }

    if (!isJwtLike(idToken)) {
      return res.status(401).json({
        success: false,
        message: 'Malformed Firebase ID token. Expected a full JWT from Firebase Auth.',
      });
    }

    const decodedToken = await admin.auth().verifyIdToken(idToken);


    req.firebaseUser = {
      uid: decodedToken.uid,
      email: decodedToken.email || null,
      name: decodedToken.name || null,
      picture: decodedToken.picture || null,
      provider_id: decodedToken.firebase?.sign_in_provider || null,
    };

    next();
  } catch (error) {
    console.error('Firebase Verification Error Details:', error);

    let message = 'Invalid or expired Firebase token. Please re-authenticate.';
    if (error.code === 'auth/id-token-expired') {
      message = 'Firebase token expired. Please re-authenticate.';
    } else if (error.code === 'auth/argument-error') {
      message = 'Malformed Firebase ID token received by backend. Please sign in again.';
    }

    return res.status(401).json({
      success: false,
      message,
    });
  }
};

/**
 * Middleware: Verify internal JWT token to protect future backend routes
 */
const protect = async (req, res, next) => {
  try {
    let token;

    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized, no token',
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized, user no longer exists',
      });
    }

    if (isUserInactive(user)) {
      return res.status(403).json({
        success: false,
        message: 'Account is deactivated or banned.',
      });
    }

    req.user = user;
    next();
  } catch (error) {
    console.error('JWT Verification Error:', error.message);
    return res.status(401).json({
      success: false,
      message: 'Not authorized, token failed',
    });
  }
};

/**
 * Middleware: Load the Mongo user record using the email from the verified
 * Firebase token. Runs after verifyFirebaseToken. Populates req.user.
 */
const createLoadMongoUser = ({ allowInactive = false } = {}) => async (req, res, next) => {
  try {
    const email = req.firebaseUser?.email;
    if (!email) {
      return res.status(401).json({
        success: false,
        message: 'Authenticated token has no email claim.',
      });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User account not found. Please register first.',
      });
    }

    if (!allowInactive && isUserInactive(user)) {
      return res.status(403).json({
        success: false,
        message: 'This account has been deactivated or banned. Please contact support.',
      });
    }

    req.user = user;
    next();
  } catch (error) {
    console.error('loadMongoUser error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Failed to load user record.',
    });
  }
};

const loadMongoUser = createLoadMongoUser();
const loadMongoUserAllowInactive = createLoadMongoUser({ allowInactive: true });

module.exports = {
  verifyFirebaseToken,
  protect,
  loadMongoUser,
  loadMongoUserAllowInactive,
};
