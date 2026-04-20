const User = require('../models/User');
const generateToken = require('../utils/generateToken');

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

const upsertMongoUser = async ({
  email,
  name,
  accountType,
  imageUrl = '',
  fcmToken = '',
}) => {
  const normalizedEmail = normalizeEmail(email);

  if (!normalizedEmail) {
    throw new Error('Email claim missing from Firebase token.');
  }

  console.log(`[AUTH] Sync requested for ${normalizedEmail} (${accountType})`);

  let user = await User.findOne({ email: normalizedEmail });

  if (!user) {
    user = await User.create({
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
    await user.save();
    console.log(`[AUTH] Updated Mongo user ${normalizedEmail} (${user._id})`);
  } else {
    console.log(`[AUTH] Mongo user already present ${normalizedEmail} (${user._id})`);
  }

  return { user, created: false };
};

const registerUser = async (req, res, next) => {
  try {
    const { name, fcmToken } = req.body;
    const { email: firebaseEmail, name: tokenName, picture } = req.firebaseUser;

    const { user, created } = await upsertMongoUser({
      email: firebaseEmail,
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
    console.error('[AUTH] Register failed:', error.message);
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'A user with this email already exists.',
      });
    }
    next(error);
  }
};

const loginUser = async (req, res, next) => {
  try {
    const { email: firebaseEmail, name: tokenName, picture } = req.firebaseUser;
    const { fcmToken } = req.body;

    const { user } = await upsertMongoUser({
      email: firebaseEmail,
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
    console.error('[AUTH] Login failed:', error.message);
    if (error.message === 'Email claim missing from Firebase token.') {
      return res.status(400).json({
        success: false,
        message: 'Email claim missing from Firebase token. Cannot create account.',
      });
    }
    next(error);
  }
};

const googleAuth = async (req, res, next) => {
  try {
    const { name: fallbackName, fcmToken } = req.body;
    const { email: firebaseEmail, name: tokenName, picture } = req.firebaseUser;

    const { user, created } = await upsertMongoUser({
      email: firebaseEmail,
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
    console.error('[AUTH] Google auth failed:', error.message);
    if (error.message === 'Email claim missing from Firebase token.') {
      return res.status(400).json({
        success: false,
        message: 'Email claim missing from Google Firebase token.',
      });
    }
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'A Google account with this email already exists.',
      });
    }
    next(error);
  }
};

module.exports = {
  registerUser,
  loginUser,
  googleAuth,
};
