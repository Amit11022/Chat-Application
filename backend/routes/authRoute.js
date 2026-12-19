const express = require('express');
const {
  userRegister,
  userLogin,
  getMe,
  userLogout,
} = require('../controllers/authController');
const { handleSingleImageUpload } = require('../middleware/uploadMiddleware');
const { authMiddleware } = require('../middleware/authMiddleware');

const router = express.Router();

// Public auth routes
router.post('/user-register', handleSingleImageUpload('avatars', 'image'), userRegister);
router.post('/user-login', userLogin);
router.post('/user-logout', userLogout);

// Protected session verification route (restores auth state on page refresh)
router.get('/me', authMiddleware, getMe);

module.exports = router;
