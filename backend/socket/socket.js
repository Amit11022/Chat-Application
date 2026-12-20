const { Server } = require('socket.io');
const cookie = require('cookie');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const Message = require('../models/Message');

/**
 * In-memory presence store supporting multiple tabs / devices per user.
 * Structure: Map<userId, { userInfo, socketIds: Set<socketId> }>
 */
const onlineUsers = new Map();

const addUser = (userId, socketId, userInfo) => {
  if (!userId || !socketId) return;
  const normalizedId = userId.toString();
  const existing = onlineUsers.get(normalizedId);

  if (existing) {
    existing.socketIds.add(socketId);
    if (userInfo) existing.userInfo = userInfo;
  } else {
    onlineUsers.set(normalizedId, {
      userInfo,
      socketIds: new Set([socketId]),
    });
  }
};

const removeUserBySocketId = (userId, socketId) => {
  if (userId) {
    const normalizedId = userId.toString();
    const existing = onlineUsers.get(normalizedId);
    if (!existing) return;
    existing.socketIds.delete(socketId);
    if (existing.socketIds.size === 0) {
      onlineUsers.delete(normalizedId);
    }
    return;
  }

  for (const [id, entry] of onlineUsers.entries()) {
    if (entry.socketIds.delete(socketId) && entry.socketIds.size === 0) {
      onlineUsers.delete(id);
    }
  }
};

const removeUserByUserId = (userId) => {
  if (!userId) return;
  onlineUsers.delete(userId.toString());
};

/**
 * Return the `getUser` payload shape expected by the frontend:
 * one entry per online user with { userId, socketId, userInfo }.
 */
const getOnlineUsers = () => {
  const result = [];
  for (const [userId, entry] of onlineUsers.entries()) {
    const firstSocketId = entry.socketIds.values().next().value;
    if (firstSocketId) {
      result.push({
        userId,
        socketId: firstSocketId,
        userInfo: entry.userInfo,
      });
    }
  }
  return result;
};

/**
 * Emit an event to ALL connected sockets (tabs/devices) belonging to a user.
 */
const emitToUser = (io, userId, event, payload) => {
  if (!userId) return false;
  const entry = onlineUsers.get(userId.toString());
  if (!entry || entry.socketIds.size === 0) return false;

  for (const socketId of entry.socketIds) {
    io.to(socketId).emit(event, payload);
  }
  return true;
};

/**
 * Initialize Socket.io on top of the Node.js HTTP server.
 *
 * Handles:
 *  - Active users presence (`addUser`, `getUser`, `disconnect`, `logout`)
 *  - Instant messaging (`sendMessage` -> `getMessage`)
 *  - Delivery & seen receipts (`messageDelivered` -> `messageDeliveredResponse`, `seen` -> `seenSuccess`)
 *  - Typing indicators (`typing` -> `typingGet`, `stopTyping` -> `stopTypingGet`)
 */
const initSocket = (httpServer) => {
  const allowedOrigin = process.env.CLIENT_URL || 'http://localhost:5173';

  const io = new Server(httpServer, {
    cors: {
      origin: allowedOrigin,
      methods: ['GET', 'POST', 'PUT', 'DELETE'],
      credentials: true,
    },
  });

  // Authenticate every Socket.io connection using the httpOnly "authToken" cookie
  io.use((socket, next) => {
    try {
      const rawCookie = socket.handshake.headers?.cookie;
      if (!rawCookie) {
        const err = new Error('Authentication error: missing auth cookie');
        err.data = { code: 'AUTH_ERROR' };
        return next(err);
      }

      const parsedCookies = cookie.parse(rawCookie);
      const token = parsedCookies.authToken;
      if (!token) {
        const err = new Error('Authentication error: missing authToken');
        err.data = { code: 'AUTH_ERROR' };
        return next(err);
      }

      const secret = process.env.JWT_SECRET;
      if (!secret) {
        return next(new Error('Server configuration error: JWT_SECRET missing'));
      }

      const decoded = jwt.verify(token, secret);
      socket.userId = decoded.id.toString();
      socket.userInfo = {
        userName: decoded.userName,
        email: decoded.email,
        image: decoded.image,
      };

      return next();
    } catch (error) {
      const err = new Error('Authentication error: invalid or expired token');
      err.data = { code: 'AUTH_ERROR' };
      return next(err);
    }
  });

  io.on('connection', (socket) => {
    console.log(`[Socket.io] Connected: ${socket.id} (user: ${socket.userId})`);

    // 1. Real-time active users: ignore client-supplied identity; trust socket.userId / socket.userInfo
    socket.on('addUser', async () => {
      try {
        addUser(socket.userId, socket.id, socket.userInfo);
        io.emit('getUser', getOnlineUsers());

        // Find senders of any queued "unseen" messages BEFORE flipping status to "delivered"
        const senderIds = await Message.distinct('senderId', {
          receiverId: socket.userId,
          status: 'unseen',
        });

        if (senderIds.length > 0) {
          await Message.updateMany(
            { receiverId: socket.userId, status: 'unseen' },
            { status: 'delivered' }
          );

          for (const senderId of senderIds) {
            emitToUser(io, senderId.toString(), 'messagesDelivered', {
              receiverId: socket.userId,
            });
          }
        }
      } catch (error) {
        console.error('[Socket.io] addUser error:', error.message);
      }
    });

    // 2. Real-time messaging: verify sender and confirm message exists in MongoDB before relaying
    socket.on('sendMessage', async (message) => {
      try {
        if (!message || !message._id || !message.receiverId) return;
        if (message.senderId?.toString() !== socket.userId) return;
        if (
          !mongoose.Types.ObjectId.isValid(message._id) ||
          !mongoose.Types.ObjectId.isValid(message.receiverId)
        ) {
          return;
        }

        const savedMessage = await Message.findById(message._id).lean();
        if (!savedMessage) return;

        // Ensure the stored DB record matches the authenticated sender and target receiver
        if (
          savedMessage.senderId.toString() !== socket.userId ||
          savedMessage.receiverId.toString() !== message.receiverId.toString()
        ) {
          return;
        }

        const serializedMessage = {
          ...savedMessage,
          _id: savedMessage._id.toString(),
          senderId: savedMessage.senderId.toString(),
          receiverId: savedMessage.receiverId.toString(),
        };

        emitToUser(io, serializedMessage.receiverId, 'getMessage', serializedMessage);
      } catch (error) {
        console.error('[Socket.io] sendMessage error:', error.message);
      }
    });

    // 3. Delivery receipt: receiver confirms arrival -> always use socket.userId as receiverId
    socket.on('messageDelivered', (message) => {
      try {
        if (!message?.senderId) return;
        emitToUser(io, message.senderId, 'messageDeliveredResponse', {
          ...message,
          messageId: message.messageId || message._id,
          receiverId: socket.userId,
        });
      } catch (error) {
        console.error('[Socket.io] messageDelivered error:', error.message);
      }
    });

    // 4. Seen receipt: receiver opened chat -> always use socket.userId as receiverId
    socket.on('seen', (payload) => {
      try {
        if (!payload?.senderId) return;
        emitToUser(io, payload.senderId, 'seenSuccess', {
          ...payload,
          receiverId: socket.userId,
        });
      } catch (error) {
        console.error('[Socket.io] seen error:', error.message);
      }
    });

    // 5. Typing indicator (bonus): always use socket.userId as senderId
    socket.on('typing', ({ receiverId } = {}) => {
      try {
        emitToUser(io, receiverId, 'typingGet', { senderId: socket.userId });
      } catch (error) {
        console.error('[Socket.io] typing error:', error.message);
      }
    });

    socket.on('stopTyping', ({ receiverId } = {}) => {
      try {
        emitToUser(io, receiverId, 'stopTypingGet', { senderId: socket.userId });
      } catch (error) {
        console.error('[Socket.io] stopTyping error:', error.message);
      }
    });

    // 6. Explicit logout: remove ALL sockets of the authenticated user
    socket.on('logout', () => {
      try {
        removeUserByUserId(socket.userId);
        io.emit('getUser', getOnlineUsers());
      } catch (error) {
        console.error('[Socket.io] logout error:', error.message);
      }
    });

    // 7. Disconnect: remove only this socket; mark offline only when last tab closes
    socket.on('disconnect', (reason) => {
      console.log(`[Socket.io] Disconnected: ${socket.id} (${reason})`);
      removeUserBySocketId(socket.userId, socket.id);
      io.emit('getUser', getOnlineUsers());
    });
  });

  // =========================================================================
  // Separate unauthenticated "/demo" namespace (no auth, no DB)
  // Demonstrates Socket.io basics without affecting the real chat app.
  // =========================================================================
  const demoNamespace = io.of('/demo');

  demoNamespace.on('connection', (socket) => {
    console.log(`[Socket.io /demo] Connected: ${socket.id}`);

    // 1. CONNECTION — send a welcome event directly to this newly connected client
    socket.emit('welcome', {
      message: 'Connected to /demo namespace!',
      socketId: socket.id,
      timestamp: new Date().toISOString(),
    });

    // Update connected count for everyone in /demo
    demoNamespace.emit('onlineCount', demoNamespace.sockets.size);

    // Notify all OTHER clients in /demo using broadcast
    socket.broadcast.emit('userNotification', {
      type: 'join',
      message: `Client joined (${socket.id}). ${demoNamespace.sockets.size} connected.`,
      timestamp: new Date().toISOString(),
    });

    // 2. EMIT / ON — echo back to sender with a timestamp
    // 3. BROADCAST — forward to all other clients via socket.broadcast.emit
    socket.on('sendDemoMessage', (payload) => {
      try {
        const text = typeof payload?.text === 'string' ? payload.text.trim() : '';
        if (!text) return;

        const eventData = {
          senderId: socket.id,
          text,
          timestamp: new Date().toISOString(),
        };

        // Direct echo back to sender
        socket.emit('demoMessageAck', eventData);
        // Broadcast to all OTHER connected clients in /demo
        socket.broadcast.emit('receiveDemoMessage', eventData);
      } catch (error) {
        console.error('[Socket.io /demo] sendDemoMessage error:', error.message);
      }
    });

    // 4. ROOMS — join/leave a named room and message only sockets inside it
    socket.on('joinRoom', (roomName) => {
      try {
        const room = typeof roomName === 'string' ? roomName.trim() : '';
        if (!room) return;
        socket.join(room);
        socket.emit('roomStatus', {
          room,
          joined: true,
          message: `Joined room "${room}"`,
          timestamp: new Date().toISOString(),
        });
        socket.to(room).emit('roomMessage', {
          room,
          senderId: 'system',
          text: `${socket.id.slice(0, 6)}... joined "${room}"`,
          timestamp: new Date().toISOString(),
        });
      } catch (error) {
        console.error('[Socket.io /demo] joinRoom error:', error.message);
      }
    });

    socket.on('leaveRoom', (roomName) => {
      try {
        const room = typeof roomName === 'string' ? roomName.trim() : '';
        if (!room) return;
        socket.leave(room);
        socket.emit('roomStatus', {
          room,
          joined: false,
          message: `Left room "${room}"`,
          timestamp: new Date().toISOString(),
        });
        socket.to(room).emit('roomMessage', {
          room,
          senderId: 'system',
          text: `${socket.id.slice(0, 6)}... left "${room}"`,
          timestamp: new Date().toISOString(),
        });
      } catch (error) {
        console.error('[Socket.io /demo] leaveRoom error:', error.message);
      }
    });

    socket.on('sendRoomMessage', ({ room, text } = {}) => {
      try {
        const cleanRoom = typeof room === 'string' ? room.trim() : '';
        const cleanText = typeof text === 'string' ? text.trim() : '';
        if (!cleanRoom || !cleanText) return;

        // Emit ONLY to clients inside `cleanRoom`
        demoNamespace.to(cleanRoom).emit('roomMessage', {
          room: cleanRoom,
          senderId: socket.id,
          text: cleanText,
          timestamp: new Date().toISOString(),
        });
      } catch (error) {
        console.error('[Socket.io /demo] sendRoomMessage error:', error.message);
      }
    });

    // 5. DISCONNECT — log it and tell other clients how many are connected
    socket.on('disconnect', (reason) => {
      console.log(`[Socket.io /demo] Disconnected: ${socket.id} (${reason})`);
      const remaining = demoNamespace.sockets.size;
      socket.broadcast.emit('userNotification', {
        type: 'leave',
        message: `Client left (${socket.id}). ${remaining} connected.`,
        timestamp: new Date().toISOString(),
      });
      demoNamespace.emit('onlineCount', remaining);
    });
  });

  return io;
};

module.exports = initSocket;
