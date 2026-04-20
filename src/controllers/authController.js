const User = require('../models/User');
const generateToken = require('../utils/generateToken');

class UserPersistenceError extends Error {
  constructor(message, originalError) {
    super(message);
    this.name = 'UserPersistenceError';
    this.originalError = originalError;
  }
}

const normalizeEmail = (email) => (typeof email === 'string' ? email.toLowerCase().trim() : '');

const sanitizeName = (name, email) => {
  const baseName = typeof name === 'string' && name.trim() ? name : email.split('@')[0] || 'Floki User';
  const cleaned = baseName.replace(/[^a-zA-Z ]/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned.length >= 3 ? cleaned : 'Floki User';
};

const determineAccountType = (firebaseUser, fallbackType = 'email') => {
  const providerId = firebaseUser?.provider_id;
  if (providerId === 'google.com') {
    return 'google';
  }
  return fallbackType;
};

const safeFindUser = async (normalizedEmail, firebaseUID = '') => {
  try {
    const identityClauses = [{ email: normalizedEmail }];

    if (firebaseUID) {
      identityClauses.push({ firebaseUID }, { uid: firebaseUID });
    }

    return await User.findOne({ $or: identityClauses });
  } catch (err) {
    console.error(`[AUTH] ❌ User.findOne FAILED for ${normalizedEmail}:`, {
      name: err.name,
      message: err.message,
      code: err.code,
    });
    throw new UserPersistenceError(
      `Failed to look up user in MongoDB: ${err.message}`,
      err,
    );
  }
};

const safeCreateUser = async (payload) => {
  try {
    return await User.create(payload);
  } catch (err) {
    if (err.code === 11000) {
      throw err;
    }
    console.error(`[AUTH] ❌ User.create FAILED for ${payload.email}:`, {
      name: err.name,
      message: err.message,
      code: err.code,
      validationErrors: err.errors ? Object.keys(err.errors) : undefined,
    });
    throw new UserPersistenceError(
      `Failed to persist user record in MongoDB: ${err.message}`,
      err,
    );
  }
};

const safeSaveUser = async (user) => {
  try {
    return await user.save();
  } catch (err) {
    console.error(`[AUTH] ❌ user.save FAILED for ${user.email}:`, {
      name: err.name,
      message: err.message,
      code: err.code,
    });
    throw new UserPersistenceError(
      `Failed to update user record in MongoDB: ${err.message}`,
      err,
    );
  }
};

const upsertMongoUser = async ({
  email,
  firebaseUID = '',
  name,
  accountType,
  imageUrl = '',
  fcmToken = '',
}) => {
  const normalizedEmail = normalizeEmail(email);

  if (!normalizedEmail) {
    throw new Error('Email claim missing from Firebase token.');
  }

  if (!firebaseUID) {
    throw new Error('Firebase UID missing from verified token.');
  }

  console.log(`[AUTH] Sync requested for ${normalizedEmail} (${accountType})`);

  let user = await safeFindUser(normalizedEmail, firebaseUID);

  if (!user) {
    user = await safeCreateUser({
      uid: firebaseUID,
      firebaseUID,
      email: normalizedEmail,
      name: sanitizeName(name, normalizedEmail),
      accountType,
      imageUrl: imageUrl || '',
      fcmToken: fcmToken || '',
    });

    console.log(`[AUTH] Created Mongo user ${normalizedEmail} (${user._id})`);
    return { user, created: true };
  }

  let shouldSave = false;

  if (user.uid !== firebaseUID) {
    user.uid = firebaseUID;
    shouldSave = true;
  }

  if (user.firebaseUID !== firebaseUID) {
    user.firebaseUID = firebaseUID;
    shouldSave = true;
  }

  if (user.email !== normalizedEmail) {
    user.email = normalizedEmail;
    shouldSave = true;
  }

  if (!user.name && name) {
    user.name = sanitizeName(name, normalizedEmail);
    shouldSave = true;
  }

  if (accountType === 'google' && user.accountType !== 'google') {
    user.accountType = 'google';
    shouldSave = true;
  }

  if (imageUrl && user.imageUrl !== imageUrl) {
    user.imageUrl = imageUrl;
    shouldSave = true;
  }

  if (fcmToken && user.fcmToken !== fcmToken) {
    user.fcmToken = fcmToken;
    shouldSave = true;
  }

  if (shouldSave) {
    await safeSaveUser(user);
    console.log(`[AUTH] Updated Mongo user ${normalizedEmail} (${user._id})`);
  } else {
    console.log(`[AUTH] Mongo user already present ${normalizedEmail} (${user._id})`);
  }

  return { user, created: false };
};

const handleAuthError = (error, res, next, context) => {
  console.error(`[AUTH] ${context} failed:`, {
    name: error.name,
    message: error.message,
    code: error.code,
  });

  if (error.message === 'Email claim missing from Firebase token.') {
    return res.status(400).json({
      success: false,
      errorCode: 'EMAIL_CLAIM_MISSING',
      message: 'Email claim missing from Firebase token. Cannot create account.',
    });
  }

  if (error.message === 'Firebase UID missing from verified token.') {
    return res.status(400).json({
      success: false,
      errorCode: 'FIREBASE_UID_MISSING',
      message: 'Firebase UID missing from verified token. Cannot create account.',
    });
  }

  if (error.code === 11000) {
    const duplicateField = Object.keys(error.keyValue || {})[0] || 'unknown';
    return res.status(409).json({
      success: false,
      errorCode: duplicateField === 'email' ? 'DUPLICATE_EMAIL' : 'DUPLICATE_FIREBASE_UID',
      message:
        duplicateField === 'email'
          ? 'A user with this email already exists.'
          : 'A user with this Firebase account already exists.',
    });
  }

  if (error.name === 'UserPersistenceError') {
    return res.status(503).json({
      success: false,
      errorCode: 'MONGO_PERSIST_FAILED',
      message:
        'Your account could not be saved to the database. Please check your connection and try again.',
    });
  }

  if (error.name === 'ValidationError') {
    return res.status(400).json({
      success: false,
      errorCode: 'VALIDATION_FAILED',
      message: 'User data failed validation.',
      errors: Object.values(error.errors).map((e) => e.message),
    });
  }

  if (
    error.name === 'MongoNetworkError' ||
    error.name === 'MongoServerSelectionError' ||
    error.name === 'MongoTimeoutError'
  ) {
    return res.status(503).json({
      success: false,
      errorCode: 'MONGO_UNREACHABLE',
      message: 'Database is currently unreachable. Please try again in a moment.',
    });
  }

  return next(error);
};

const registerUser = async (req, res, next) => {
  try {
    const { name, fcmToken } = req.body;
    const { email: firebaseEmail, name: tokenName, picture } = req.firebaseUser;

    const { user, created } = await upsertMongoUser({
      email: firebaseEmail,
      firebaseUID: req.firebaseUser.uid,
      name: name || tokenName,
      accountType: determineAccountType(req.firebaseUser, 'email'),
      imageUrl: picture || '',
      fcmToken,
    });

    const token = generateToken(user._id);

    return res.status(created ? 201 : 200).json({
      success: true,
      message: created ? 'User registered successfully' : 'User already registered',
      user,
      token,
    });
  } catch (error) {
    return handleAuthError(error, res, next, 'Register');
  }
};

const loginUser = async (req, res, next) => {
  try {
    const { email: firebaseEmail, name: tokenName, picture } = req.firebaseUser;
    const { fcmToken } = req.body;

    const { user } = await upsertMongoUser({
      email: firebaseEmail,
      firebaseUID: req.firebaseUser.uid,
      name: tokenName,
      accountType: determineAccountType(req.firebaseUser, 'email'),
      imageUrl: picture || '',
      fcmToken,
    });

    const token = generateToken(user._id);

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      user,
      token,
    });
  } catch (error) {
    return handleAuthError(error, res, next, 'Login');
  }
};

const googleAuth = async (req, res, next) => {
  try {
    const { name: fallbackName, fcmToken } = req.body;
    const { email: firebaseEmail, name: tokenName, picture } = req.firebaseUser;

    const { user, created } = await upsertMongoUser({
      email: firebaseEmail,
      firebaseUID: req.firebaseUser.uid,
      name: tokenName || fallbackName,
      accountType: 'google',
      imageUrl: picture || '',
      fcmToken,
    });

    const token = generateToken(user._id);

    return res.status(created ? 201 : 200).json({
      success: true,
      message: created ? 'User registered via Google successfully' : 'Google login successful',
      user,
      token,
    });
  } catch (error) {
    return handleAuthError(error, res, next, 'Google auth');
  }
};

module.exports = {
  registerUser,
  loginUser,
  googleAuth,
};
