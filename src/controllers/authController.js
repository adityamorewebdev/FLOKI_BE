const User = require('../models/User');
const generateToken = require('../utils/generateToken');
const { getPublicAppSettings } = require('../services/globalSettingsService');

class UserPersistenceError extends Error {
  constructor(message, originalError) {
    super(message);
    this.name = 'UserPersistenceError';
    this.originalError = originalError;
  }
}

const normalizeEmail = (email) => (typeof email === 'string' ? email.toLowerCase().trim() : '');
const normalizeReferralCode = (code) => (
  typeof code === 'string' ? code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') : ''
);

const buildReferralCodeCandidate = (name, email) => {
  const source = `${name || ''}${email || ''}`.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const prefix = (source || 'FLOKI').slice(0, 4).padEnd(4, 'X');
  return `${prefix}${Math.random().toString(36).slice(2, 8).toUpperCase()}`.slice(0, 10);
};

const generateUniqueReferralCode = async (name, email) => {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = buildReferralCodeCandidate(name, email);
    const existing = await User.exists({ referralCode: code });
    if (!existing) return code;
  }
  throw new Error('Could not generate a referral code. Please try again.');
};

const resolveReferredBy = async (inputCode, ownEmail) => {
  const code = normalizeReferralCode(inputCode);
  if (!code) return null;

  const inviter = await User.findOne({ referralCode: code }).lean();
  if (!inviter) throw new Error('Invalid referral code.');
  if (normalizeEmail(inviter.email) === normalizeEmail(ownEmail)) {
    throw new Error('You cannot use your own referral code.');
  }

  return code;
};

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

const isUserBanned = (user) => Boolean(user?.isBanned || user?.status === 'banned');

const serializeUser = (userDoc) => {
  if (!userDoc) return null;

  const user =
    typeof userDoc.toObject === 'function' ? userDoc.toObject() : { ...userDoc };

  return {
    ...user,
    accountType: user.accountType,
    provider: user.accountType,
    status: isUserBanned(user) ? 'banned' : user.status,
    isBanned: isUserBanned(user),
    bannedReason: user.bannedReason || '',
    termsConfirmationRequired: Boolean(user.termsConfirmationRequired),
    acceptedTermsVersion: user.acceptedTermsVersion || '',
    termsAcceptedAt: user.termsAcceptedAt || null,
  };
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
  referralCode = '',
}) => {
  const normalizedEmail = normalizeEmail(email);
  const loginTimestamp = new Date();

  if (!normalizedEmail) {
    throw new Error('Email claim missing from Firebase token.');
  }

  if (!firebaseUID) {
    throw new Error('Firebase UID missing from verified token.');
  }


  let user = await safeFindUser(normalizedEmail, firebaseUID);

  if (user) {
    if (user.status === 'deactivated') {
      throw new Error('ACCOUNT_INACTIVE');
    }
  }

  if (!user) {
    const safeName = sanitizeName(name, normalizedEmail);
    const ownReferralCode = await generateUniqueReferralCode(safeName, normalizedEmail);
    const referredBy = await resolveReferredBy(referralCode, normalizedEmail);

    user = await safeCreateUser({
      uid: firebaseUID,
      firebaseUID,
      email: normalizedEmail,
      name: safeName,
      accountType,
      imageUrl: imageUrl || '',
      fcmToken: fcmToken || '',
      referralCode: ownReferralCode,
      referredBy,
      termsConfirmationRequired: true,
      lastLoginAt: loginTimestamp,
    });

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

  if (!user.referralCode) {
    user.referralCode = await generateUniqueReferralCode(user.name || name, normalizedEmail);
    shouldSave = true;
  }

  user.termsConfirmationRequired = true;
  user.lastLoginAt = loginTimestamp;
  shouldSave = true;

  if (shouldSave) {
    await safeSaveUser(user);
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

  if (error.message === 'ACCOUNT_INACTIVE') {
    return res.status(403).json({
      success: false,
      errorCode: 'ACCOUNT_INACTIVE',
      message: 'This account has been deactivated or banned. Please contact support.',
    });
  }

  if (
    error.message === 'Invalid referral code.' ||
    error.message === 'You cannot use your own referral code.'
  ) {
    return res.status(400).json({
      success: false,
      errorCode: 'INVALID_REFERRAL_CODE',
      message: error.message,
    });
  }

  if (error.code === 11000) {
    const duplicateField = Object.keys(error.keyValue || {})[0] || 'unknown';
    return res.status(409).json({
      success: false,
      errorCode:
        duplicateField === 'email'
          ? 'DUPLICATE_EMAIL'
          : duplicateField === 'referralCode'
            ? 'DUPLICATE_REFERRAL_CODE'
            : 'DUPLICATE_FIREBASE_UID',
      message:
        duplicateField === 'email'
          ? 'A user with this email already exists.'
          : duplicateField === 'referralCode'
            ? 'Could not generate a referral code. Please try again.'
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
    const { name, fcmToken, referralCode } = req.body;
    const { email: firebaseEmail, name: tokenName, picture } = req.firebaseUser;

    const { user, created } = await upsertMongoUser({
      email: firebaseEmail,
      firebaseUID: req.firebaseUser.uid,
      name: name || tokenName,
      accountType: determineAccountType(req.firebaseUser, 'email'),
      imageUrl: picture || '',
      fcmToken,
      referralCode,
    });

    const token = generateToken(user._id);
    const appSettings = await getPublicAppSettings();

    return res.status(created ? 201 : 200).json({
      success: true,
      message: created ? 'User registered successfully' : 'User already registered',
      user: serializeUser(user),
      token,
      appSettings,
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
    const appSettings = await getPublicAppSettings();

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      user: serializeUser(user),
      token,
      appSettings,
    });
  } catch (error) {
    return handleAuthError(error, res, next, 'Login');
  }
};

const googleAuth = async (req, res, next) => {
  try {
    const { name: fallbackName, fcmToken, referralCode } = req.body;
    const { email: firebaseEmail, name: tokenName, picture } = req.firebaseUser;

    const { user, created } = await upsertMongoUser({
      email: firebaseEmail,
      firebaseUID: req.firebaseUser.uid,
      name: tokenName || fallbackName,
      accountType: 'google',
      imageUrl: picture || '',
      fcmToken,
      referralCode,
    });

    const token = generateToken(user._id);
    const appSettings = await getPublicAppSettings();

    return res.status(created ? 201 : 200).json({
      success: true,
      message: created ? 'User registered via Google successfully' : 'Google login successful',
      user: serializeUser(user),
      token,
      appSettings,
    });
  } catch (error) {
    return handleAuthError(error, res, next, 'Google auth');
  }
};

const getCurrentUser = async (req, res, next) => {
  try {
    const appSettings = await getPublicAppSettings();
    return res.status(200).json({
      success: true,
      message: 'Current user fetched successfully',
      user: serializeUser(req.user),
      appSettings,
    });
  } catch (error) {
    return next(error);
  }
};

const getAppSettings = async (req, res, next) => {
  try {
    const appSettings = await getPublicAppSettings();
    return res.status(200).json({
      success: true,
      message: 'App settings fetched successfully.',
      appSettings,
    });
  } catch (error) {
    return next(error);
  }
};

const acceptTerms = async (req, res, next) => {
  try {
    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      {
        $set: {
          termsConfirmationRequired: false,
          acceptedTermsVersion: 'active',
          termsAcceptedAt: new Date(),
        },
      },
      { returnDocument: 'after', runValidators: true },
    );

    return res.status(200).json({
      success: true,
      message: 'Terms accepted successfully.',
      user: serializeUser(updatedUser),
    });
  } catch (error) {
    return next(error);
  }
};

const logoutUser = async (req, res, next) => {
  try {
    await User.findByIdAndUpdate(
      req.user._id,
      {
        $set: {
          lastLogoutAt: new Date(),
        },
      },
      { runValidators: true },
    );

    return res.status(200).json({
      success: true,
      message: 'Logout recorded successfully.',
    });
  } catch (error) {
    return next(error);
  }
};

const updatePushToken = async (req, res, next) => {
  try {
    const fcmToken = typeof req.body?.fcmToken === 'string' ? req.body.fcmToken.trim() : '';

    if (!fcmToken) {
      return res.status(400).json({
        success: false,
        message: 'fcmToken is required.',
      });
    }

    await User.findByIdAndUpdate(
      req.user._id,
      {
        $set: {
          fcmToken,
        },
      },
      { runValidators: true },
    );

    return res.status(200).json({
      success: true,
      message: 'Push token updated successfully.',
    });
  } catch (error) {
    return next(error);
  }
};

const deactivateAccount = async (req, res, next) => {
  try {
    const userId = req.user?._id;
    const userEmail = req.user?.email;

    if (!userId) {
      return res.status(404).json({
        success: false,
        message: 'User not found in request context.',
      });
    }

    const updatedUser = await User.findOneAndUpdate(
      { email: userEmail.toLowerCase().trim() },
      {
        $set: {
          status: 'deactivated',
          deletedDate: new Date(),
        },
      },
      { returnDocument: 'after', runValidators: true }
    );

    if (!updatedUser) {
      return res.status(404).json({
        success: false,
        message: 'User not found during deactivation.',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Account deactivated successfully.',
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  registerUser,
  loginUser,
  googleAuth,
  getCurrentUser,
  getAppSettings,
  acceptTerms,
  logoutUser,
  updatePushToken,
  deactivateAccount,
};
