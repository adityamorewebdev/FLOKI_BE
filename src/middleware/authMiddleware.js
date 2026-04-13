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
      console.warn('⚠️ Rejected malformed Firebase token:', {
        length: idToken.length,
        preview: idToken.substring(0, 20),
      });
      return res.status(401).json({
        success: false,
        message: 'Malformed Firebase ID token. Expected a full JWT from Firebase Auth.',
      });
    }

    console.log('🔍 Verifying ID Token:', idToken.substring(0, 20) + '...');

    // DEBUG: Try to decode without verification to see what's inside
    try {
      const parts = idToken.split('.');
      if (parts.length === 3) {
        const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString());
        console.log('📦 Token Payload (unverified):', {
          iss: payload.iss,
          aud: payload.aud,
          auth_time: payload.auth_time,
          iat: payload.iat,
          exp: payload.exp,
          sub: payload.sub,
          project_id: payload.aud
        });
        console.log('⏰ System Time:', Math.floor(Date.now() / 1000));
      }
    } catch (e) {
      console.warn('⚠️ Failed to pre-decode token:', e.message);
    }

    // Verify token cryptographically via Firebase SDK
    const decodedToken = await admin.auth().verifyIdToken(idToken);
    
    // Attach cryptographically guaranteed details explicitly into the request.
    // This allows the controller to ignore the untrusted typical req.body email/uid.
    req.firebaseUser = {
      uid: decodedToken.uid,
      email: decodedToken.email || null,      // Google accounts provide this directly 
      name: decodedToken.name || null,        // Provided via Google sign-in payload usually
      provider_id: decodedToken.firebase.sign_in_provider
    };

    next();
  } catch (error) {
    console.error('❌ Firebase Verification Error Details:', error);
    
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

    // Verify raw JWT token structure and age
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Fetch matching user (excluding sensitive metadata if we add more later)
    const user = await User.findById(decoded.id);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized, user no longer exists',
      });
    }

    req.user = user;
    next();
  } catch (error) {
    console.error('❌ JWT Verification Error:', error.message);
    return res.status(401).json({
      success: false,
      message: 'Not authorized, token failed',
    });
  }
};

module.exports = { verifyFirebaseToken, protect };
