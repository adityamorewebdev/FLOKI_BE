const User = require('../models/User');
const generateToken = require('../utils/generateToken');

/**
 * @desc    Register a new user (Email/Password verified via Firebase idToken)
 * @route   POST /api/auth/register
 * @access  Public
 */
const registerUser = async (req, res, next) => {
  try {
    // Guaranteed by `verifyFirebaseToken` and `validate` middlewares.
    const { name } = req.body; 
    
    // Safely extraced by our backend verifying the idToken with Google directly:
    const { uid: firebaseUID, email: firebaseEmail } = req.firebaseUser;

    if (!firebaseEmail) {
      return res.status(400).json({
        success: false,
        message: 'Email claim missing from Firebase token. Registration aborted.'
      });
    }

    const normalizedEmail = firebaseEmail.toLowerCase().trim();

    // Prevent duplicate records natively 
    const existingUser = await User.findOne({
      $or: [{ email: normalizedEmail }, { firebaseUID }],
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'User with this email or Firebase account already exists.',
      });
    }

    // Create the DB record
    const newUser = await User.create({
      name,
      email: normalizedEmail,
      firebaseUID,
      provider: 'email',
    });

    // Provide back an internal tracking JWT
    const token = generateToken(newUser._id);

    return res.status(201).json({
      success: true,
      message: 'User registered successfully',
      user: newUser,
      token
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'A system data conflict occurred indicating this user already exists.',
      });
    }
    next(error);
  }
};

/**
 * @desc    Login user (Email/Password verified via Firebase idToken)
 * @route   POST /api/auth/login
 * @access  Public
 */
const loginUser = async (req, res, next) => {
  try {
    const { uid: firebaseUID, email: firebaseEmail } = req.firebaseUser;

    const normalizedEmail = (firebaseEmail || '').toLowerCase().trim();

    // For login, we verify existence fundamentally on FirebaseUID
    const user = await User.findOne({ firebaseUID });

    if (!user) {
      // Very weird edge case: Their account linked on Google and the UID maps, 
      // but if the user document is totally missing, reject.
      return res.status(404).json({
        success: false,
        message: 'User not found or mapping error. Please register first.',
      });
    }

    // Secondary safety validation that we aren't crossing wires
    if (normalizedEmail && user.email !== normalizedEmail) {
       console.warn(`Email mismatch on Login: DB[${user.email}] vs Firebase[${normalizedEmail}]`);
       // We log this but trust Google's UID validation primarily as users can theoretically alter emails
       // handled by firebase inside user management platforms securely.
    }

    const token = generateToken(user._id);

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      user,
      token
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Google Sign-In — securely find, link, or create DB user from token
 * @route   POST /api/auth/google
 * @access  Public
 */
const googleAuth = async (req, res, next) => {
  try {
    // Optional parameter from app payload if google doesn't emit one cleanly in all contexts
    const { name: fallbackName } = req.body; 

    // Directly verified fields via Google Admin Verification:
    const { uid: firebaseUID, email: firebaseEmail, name: tokenName } = req.firebaseUser;

    if (!firebaseEmail) {
      return res.status(400).json({
        success: false,
        message: 'Email claim missing from Google Firebase token.'
      });
    }

    const normalizedEmail = firebaseEmail.toLowerCase().trim();
    const finalName = (tokenName || fallbackName || normalizedEmail.split('@')[0]).trim();

    // Attempt to locate a user mapping either this google UID OR this same Email
    let user = await User.findOne({ 
       $or: [{ email: normalizedEmail }, { firebaseUID }] 
    });

    if (user) {
      // 🧠 ACCOUNT LINKING SCENARIO:
      // If the user registered initially with EMAIL/PASSWORD using test@example.com
      // Then logs in later using GOOGLE and test@example.com (and google verifies they own it),
      // we must NOT crash with duplicate emails, nor ignore the collision.
      // Instead we link the account or permit login if they technically own both correctly.

      let requiresSave = false;

      // In case they have an old FirebaseUID under email mapping that Google implicitly links for us 
      // via 'Link accounts with the same email' settings in Firebase Console. Update DB.
      if (user.firebaseUID !== firebaseUID) {
        user.firebaseUID = firebaseUID; 
        requiresSave = true;
      }
      
      // Update provider to show they most recently used Google to access
      if (user.provider !== 'google') {
          user.provider = 'google';
          requiresSave = true;
      }

      if (requiresSave) {
          await user.save();
      }

      const token = generateToken(user._id);

      return res.status(200).json({
        success: true,
        message: 'Google login successful',
        user,
        token
      });
    }

    // No user found, inherently safe to CREATE a new one.
    user = await User.create({
      name: finalName,
      email: normalizedEmail,
      firebaseUID,
      provider: 'google',
    });

    const token = generateToken(user._id);

    return res.status(201).json({
      success: true,
      message: 'User registered via Google successfully',
      user,
      token
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'A Google account user mapping conflict occurred.',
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
