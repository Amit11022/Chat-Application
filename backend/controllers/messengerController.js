const mongoose = require('mongoose');
const User = require('../models/User');
const Message = require('../models/Message');
const { removeUploadedFile } = require('../middleware/uploadMiddleware');

/**
 * GET /api/messenger/get-friends (protected)
 * Returns all users except the currently logged-in user, along with the latest
 * message and unreadCount per friend, using aggregations (no N+1 queries).
 */
const getFriends = async (req, res) => {
  try {
    const myObjectId = new mongoose.Types.ObjectId(req.myId);

    const [users, lastMessageRows, unreadRows] = await Promise.all([
      User.find({ _id: { $ne: myObjectId } })
        .select('userName email image createdAt')
        .lean(),
      // Single aggregation replaces per-user Message.findOne (fixes N+1 query)
      Message.aggregate([
        {
          $match: {
            $or: [{ senderId: myObjectId }, { receiverId: myObjectId }],
          },
        },
        { $sort: { createdAt: -1, _id: -1 } },
        {
          $group: {
            _id: {
              $cond: [{ $eq: ['$senderId', myObjectId] }, '$receiverId', '$senderId'],
            },
            lastMessage: { $first: '$$ROOT' },
          },
        },
      ]),
      // Single aggregation counts unread messages sent from each friend to me
      Message.aggregate([
        {
          $match: {
            receiverId: myObjectId,
            status: { $ne: 'seen' },
          },
        },
        {
          $group: {
            _id: '$senderId',
            unreadCount: { $sum: 1 },
          },
        },
      ]),
    ]);

    const lastMessageMap = new Map(
      lastMessageRows.map((row) => [row._id.toString(), row.lastMessage])
    );
    const unreadMap = new Map(
      unreadRows.map((row) => [row._id.toString(), row.unreadCount])
    );

    const friendsWithMeta = users.map((friend) => {
      const friendId = friend._id.toString();
      return {
        ...friend,
        lastMessage: lastMessageMap.get(friendId) || null,
        unreadCount: unreadMap.get(friendId) || 0,
      };
    });

    // Most recently active conversations first; friends with no messages sorted alphabetically
    friendsWithMeta.sort((a, b) => {
      const timeA = a.lastMessage?.createdAt ? new Date(a.lastMessage.createdAt).getTime() : 0;
      const timeB = b.lastMessage?.createdAt ? new Date(b.lastMessage.createdAt).getTime() : 0;
      if (timeA !== timeB) return timeB - timeA;
      return a.userName.localeCompare(b.userName);
    });

    return res.status(200).json({
      success: true,
      friends: friendsWithMeta,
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
 * GET /api/messenger/get-message/:friendId?limit=30&before=<messageId or ISO date> (protected)
 * Fetches paginated conversation messages ordered oldest -> newest.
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

    const parsedLimit = Number.parseInt(req.query.limit, 10);
    const limit = Number.isFinite(parsedLimit)
      ? Math.min(Math.max(parsedLimit, 1), 100)
      : 30;

    const baseConversationFilter = {
      $or: [
        { senderId: myId, receiverId: friendId },
        { senderId: friendId, receiverId: myId },
      ],
    };

    const { before } = req.query;
    let query = baseConversationFilter;

    if (before && typeof before === 'string') {
      if (mongoose.Types.ObjectId.isValid(before)) {
        const cursorMsg = await Message.findById(before).select('createdAt _id').lean();
        if (cursorMsg) {
          query = {
            $and: [
              baseConversationFilter,
              {
                $or: [
                  { createdAt: { $lt: cursorMsg.createdAt } },
                  { createdAt: cursorMsg.createdAt, _id: { $lt: cursorMsg._id } },
                ],
              },
            ],
          };
        }
      } else {
        const beforeDate = new Date(before);
        if (Number.isNaN(beforeDate.getTime())) {
          return res.status(400).json({
            success: false,
            message: 'Invalid "before" cursor. Provide a message ID or ISO date.',
          });
        }
        query = {
          $and: [baseConversationFilter, { createdAt: { $lt: beforeDate } }],
        };
      }
    }

    // Fetch newest-first (limit + 1 to detect whether older pages exist), then reverse
    const docs = await Message.find(query)
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit + 1)
      .lean();

    const hasMore = docs.length > limit;
    const messages = (hasMore ? docs.slice(0, limit) : docs).reverse();

    return res.status(200).json({
      success: true,
      messages,
      hasMore,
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
