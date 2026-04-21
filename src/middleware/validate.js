const { body, validationResult } = require('express-validator');

// Regex patterns strictly matching the frontend expectations
const EMAIL_REGEX = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;
const NAME_REGEX = /^[a-zA-Z ]{3,}$/;
const REFERRAL_CODE_REGEX = /^[A-Z0-9]{4,16}$/i;

/**
 * Express-Validator middleware sets to guarantee inputs are clean and safe.
 */
const _handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    // Grab the first relevant error to keep response messages clean
    return res.status(400).json({
      success: false,
      message: errors.array()[0].msg,
      errors: errors.array().map(err => err.msg),
    });
  }
  next();
};

const validateRegister = [
  // idToken exists check (handled natively by verifyFirebaseToken, but for clarity)
  body('idToken').notEmpty().withMessage('Firebase idToken is required'),
  
  // Name validation
  body('name')
    .exists({ checkFalsy: true })
    .withMessage('Name is required')
    .trim()
    .matches(NAME_REGEX)
    .withMessage('Name can only contain alphabets and spaces (min 3 characters)'),

  body('referralCode')
    .optional({ checkFalsy: true })
    .trim()
    .matches(REFERRAL_CODE_REGEX)
    .withMessage('Referral code must be 4-16 letters or numbers'),

  _handleValidationErrors
];

const validateLogin = [
  body('idToken').notEmpty().withMessage('Firebase idToken is required'),
  _handleValidationErrors
];

const validateGoogleAuth = [
  body('idToken').notEmpty().withMessage('Firebase idToken is required'),
  // Optionals for Google (name provided via token, or fallback from app)
  body('name')
    .optional()
    .trim()
    .matches(NAME_REGEX)
    .withMessage('If name is provided, it must only contain alphabets and spaces'),

  body('referralCode')
    .optional({ checkFalsy: true })
    .trim()
    .matches(REFERRAL_CODE_REGEX)
    .withMessage('Referral code must be 4-16 letters or numbers'),

  _handleValidationErrors
];

module.exports = {
  validateRegister,
  validateLogin,
  validateGoogleAuth
};
