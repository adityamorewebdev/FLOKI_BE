const jwt = require('jsonwebtoken');

/**
 * Generate a JWT for authenticated system routes
 * @param {string} userId - MongoDB internal User Object ID
 * @returns {string} Signed JWT Token
 */
const generateToken = (userId) => {
  const secret = process.env.JWT_SECRET;
  
  if (!secret) {
    throw new Error('JWT_SECRET must be defined in the .env file');
  }

  return jwt.sign({ id: userId }, secret, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
};

module.exports = generateToken;
