const express = require('express');
const { rateLimit } = require('express-rate-limit');
const {
  userRegister,
  userLogin,
  getMe,
  userLogout,
} = require('../controllers/authController');
const { handleSingleImageUpload } = require('../middleware/uploadMiddleware');
const { authMiddleware } = require('../middleware/authMiddleware');

const router = express.Router();

// Rate limiter for auth endpoints to slow brute-force and signup abuse
const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // 10 requests per IP per window
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests. Please try again in 15 minutes.',
  },
});

// Public auth routes
router.post(
  '/user-register',
  authRateLimiter,
  handleSingleImageUpload('avatars', 'image'),
  userRegister
);
router.post('/user-login', authRateLimiter, userLogin);
router.post('/user-logout', userLogout);

// Protected session verification route (restores auth state on page refresh)
router.get('/me', authMiddleware, getMe);

module.exports = router;
