const express = require('express');
const {
  getFriends,
  sendMessage,
  getMessages,
  deliveredMessage,
  seenMessage,
} = require('../controllers/messengerController');
const { authMiddleware } = require('../middleware/authMiddleware');
const { handleSingleImageUpload } = require('../middleware/uploadMiddleware');

const router = express.Router();

// All messenger routes require a valid JWT cookie
router.get('/get-friends', authMiddleware, getFriends);
router.post(
  '/send-message',
  authMiddleware,
  handleSingleImageUpload('messages', 'image'),
  sendMessage
);
router.get('/get-message/:friendId', authMiddleware, getMessages);
router.post('/delivered-message', authMiddleware, deliveredMessage);
router.post('/seen-message', authMiddleware, seenMessage);

module.exports = router;
