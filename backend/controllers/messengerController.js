const mongoose = require('mongoose');
const User = require('../models/User');
const Message = require('../models/Message');
const { removeUploadedFile } = require('../middleware/uploadMiddleware');

/**
 * GET /api/messenger/get-friends (protected)
 * Returns all users except the currently logged-in user, along with the latest
 * message exchanged with each friend, sorted by most recent conversation first.
 */
const getFriends = async (req, res) => {
  try {
    const myId = req.myId;

    const users = await User.find({ _id: { $ne: myId } })
      .select('userName email image createdAt')
      .lean();

    const friendsWithLastMessage = await Promise.all(
      users.map(async (friend) => {
        const lastMessage = await Message.findOne({
          $or: [
            { senderId: myId, receiverId: friend._id },
            { senderId: friend._id, receiverId: myId },
          ],
        })
          .sort({ createdAt: -1 })
          .lean();

        return {
          ...friend,
          lastMessage: lastMessage || null,
        };
      })
    );

    // Most recently active conversations first; friends with no messages sorted alphabetically
    friendsWithLastMessage.sort((a, b) => {
      const timeA = a.lastMessage?.createdAt ? new Date(a.lastMessage.createdAt).getTime() : 0;
      const timeB = b.lastMessage?.createdAt ? new Date(b.lastMessage.createdAt).getTime() : 0;
      if (timeA !== timeB) return timeB - timeA;
      return a.userName.localeCompare(b.userName);
    });

    return res.status(200).json({
      success: true,
      friends: friendsWithLastMessage,
    });
  } catch (error) {
    console.error('getFriends error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Failed to load friends list.',
    });
  }
};

/**
 * POST /api/messenger/send-message (protected)
 * Saves a text, emoji, or image message (uploaded via Multer) to MongoDB.
 */
const sendMessage = async (req, res) => {
  const uploadedFilePath = req.file?.path;

  try {
    const senderId = req.myId;
    const receiverId =
      typeof req.body.receiverId === 'string' ? req.body.receiverId.trim() : '';
    const text = typeof req.body.text === 'string' ? req.body.text.trim() : '';
    const imagePath = req.file ? `/uploads/messages/${req.file.filename}` : '';

    if (!receiverId || !mongoose.Types.ObjectId.isValid(receiverId)) {
      removeUploadedFile(uploadedFilePath);
      return res.status(400).json({
        success: false,
        message: 'A valid receiverId is required.',
      });
    }

    if (receiverId === senderId.toString()) {
      removeUploadedFile(uploadedFilePath);
      return res.status(400).json({
        success: false,
        message: 'You cannot send a message to yourself.',
      });
    }

    if (!text && !imagePath) {
      removeUploadedFile(uploadedFilePath);
      return res.status(400).json({
        success: false,
        message: 'Message text or an image is required.',
      });
    }

    const receiver = await User.findById(receiverId).select('_id').lean();
    if (!receiver) {
      removeUploadedFile(uploadedFilePath);
      return res.status(404).json({
        success: false,
        message: 'Recipient user not found.',
      });
    }

    let senderName = req.user?.userName;
    if (!senderName) {
      const sender = await User.findById(senderId).select('userName').lean();
      senderName = sender?.userName || 'Unknown';
    }

    const savedMessage = await Message.create({
      senderId,
      senderName,
      receiverId,
      message: {
        text,
        image: imagePath,
      },
      status: 'unseen',
    });

    return res.status(201).json({
      success: true,
      message: savedMessage,
    });
  } catch (error) {
    removeUploadedFile(uploadedFilePath);
    console.error('sendMessage error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Failed to send message.',
    });
  }
};

/**
 * GET /api/messenger/get-message/:friendId (protected)
 * Fetches all messages exchanged between the logged-in user and friendId.
 */
const getMessages = async (req, res) => {
  try {
    const myId = req.myId;
    const { friendId } = req.params;

    if (!friendId || !mongoose.Types.ObjectId.isValid(friendId)) {
      return res.status(400).json({
        success: false,
        message: 'A valid friendId is required.',
      });
    }

    const messages = await Message.find({
      $or: [
        { senderId: myId, receiverId: friendId },
        { senderId: friendId, receiverId: myId },
      ],
    })
      .sort({ createdAt: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      messages,
    });
  } catch (error) {
    console.error('getMessages error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Failed to load conversation messages.',
    });
  }
};

/**
 * POST /api/messenger/delivered-message (protected)
 * Marks a single received message as "delivered" (never downgrades "seen").
 */
const deliveredMessage = async (req, res) => {
  try {
    const { messageId } = req.body;

    if (!messageId || !mongoose.Types.ObjectId.isValid(messageId)) {
      return res.status(400).json({
        success: false,
        message: 'A valid messageId is required.',
      });
    }

    const updated = await Message.findOneAndUpdate(
      { _id: messageId, receiverId: req.myId, status: 'unseen' },
      { status: 'delivered' },
      { new: true }
    ).lean();

    return res.status(200).json({
      success: true,
      message: updated,
    });
  } catch (error) {
    console.error('deliveredMessage error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Failed to update message delivery status.',
    });
  }
};

/**
 * POST /api/messenger/seen-message (protected)
 * Marks either a single message (`messageId`) or all messages from a friend
 * (`friendId`) addressed to the current user as "seen".
 */
const seenMessage = async (req, res) => {
  try {
    const { messageId, friendId } = req.body;

    if (friendId) {
      if (!mongoose.Types.ObjectId.isValid(friendId)) {
        return res.status(400).json({
          success: false,
          message: 'A valid friendId is required.',
        });
      }

      await Message.updateMany(
        {
          senderId: friendId,
          receiverId: req.myId,
          status: { $ne: 'seen' },
        },
        { status: 'seen' }
      );

      return res.status(200).json({
        success: true,
        friendId,
        status: 'seen',
      });
    }

    if (!messageId || !mongoose.Types.ObjectId.isValid(messageId)) {
      return res.status(400).json({
        success: false,
        message: 'A valid messageId or friendId is required.',
      });
    }

    const updated = await Message.findOneAndUpdate(
      { _id: messageId, receiverId: req.myId },
      { status: 'seen' },
      { new: true }
    ).lean();

    return res.status(200).json({
      success: true,
      message: updated,
    });
  } catch (error) {
    console.error('seenMessage error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Failed to mark messages as seen.',
    });
  }
};

module.exports = {
  getFriends,
  sendMessage,
  getMessages,
  deliveredMessage,
  seenMessage,
};
