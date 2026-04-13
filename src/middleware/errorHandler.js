/**
 * Global Error Handler Middleware
 * Catches all unhandled errors and returns consistent, safe error responses.
 * Hides stack traces and sensitive payload data in production.
 */
const errorHandler = (err, req, res, _next) => {
  // Only log detailed stack traces in non-production environments to avoid polluting secure logs blindly
  // but ensure we still capture errors locally indicating dev issues
  if (process.env.NODE_ENV !== 'production') {
    console.error('❌ Error Name:', err.name);
    console.error('❌ Error Msg:', err.message);
    if (!err.statusCode) console.error(err.stack);
  }

  const responseTemplate = {
    success: false,
    message: 'Internal Server Error'
  };

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({
      success: false,
      message: 'Validation Error',
      errors: messages,
    });
  }

  // Mongoose duplicate key error (if slipped past controller logic)
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    return res.status(409).json({
      success: false,
      message: `System conflict: Duplicate value provided for field: ${field}. Account might already exist.`,
    });
  }

  // Mongoose cast error (invalid ObjectId, etc.)
  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: 'Invalid data format provided to database query.',
    });
  }

  // JWT Specific Errors
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({
      ...responseTemplate,
      message: 'Invalid session token. Please login again.',
    });
  }

  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({
      ...responseTemplate,
      message: 'Session token has expired. Please login again.',
    });
  }

  // Specific safe messages explicitly populated via our apps throw clauses
  if (err.statusCode && err.statusCode < 500) {
    responseTemplate.message = err.message;
  }

  // Safe fallback
  return res.status(err.statusCode || 500).json(responseTemplate);
};

module.exports = errorHandler;
