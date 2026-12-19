const jwt = require('jsonwebtoken');

/**
 * Protect Express routes by verifying the JWT stored in the httpOnly cookie.
 * Attaches `req.myId` and `req.user` on success, or returns 401 Unauthorized.
 */
const authMiddleware = async (req, res, next) => {
  try {
    const token = req.cookies?.authToken;

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Please log in.',
      });
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error('JWT_SECRET is not configured in environment variables.');
    }

    const decoded = jwt.verify(token, secret);
    req.myId = decoded.id;
    req.user = decoded;

    return next();
  } catch (error) {
    if (error.name === 'TokenExpiredError' || error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'Session expired or invalid token. Please log in again.',
      });
    }

    console.error('authMiddleware error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Internal authentication error.',
    });
  }
};

module.exports = {
  authMiddleware,
};
