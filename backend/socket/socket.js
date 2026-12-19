const { Server } = require('socket.io');

/**
 * In-memory list of currently connected users.
 * Each entry: { userId, socketId, userInfo }
 */
let users = [];

const addUser = (userId, socketId, userInfo) => {
  if (!userId) return;
  const normalizedId = userId.toString();
  const existingIndex = users.findIndex((u) => u.userId === normalizedId);

  if (existingIndex !== -1) {
    // Update socketId on reconnect / tab refresh without duplicating the user
    users[existingIndex] = { userId: normalizedId, socketId, userInfo };
  } else {
    users.push({ userId: normalizedId, socketId, userInfo });
  }
};

const removeUserBySocketId = (socketId) => {
  users = users.filter((u) => u.socketId !== socketId);
};

const removeUserByUserId = (userId) => {
  if (!userId) return;
  const normalizedId = userId.toString();
  users = users.filter((u) => u.userId !== normalizedId);
};

const findUser = (userId) => {
  if (!userId) return undefined;
  const normalizedId = userId.toString();
  return users.find((u) => u.userId === normalizedId);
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

  io.on('connection', (socket) => {
    console.log(`[Socket.io] Connected: ${socket.id}`);

    // 1. Real-time active users: register user and broadcast updated online list
    socket.on('addUser', (userId, userInfo) => {
      try {
        addUser(userId, socket.id, userInfo);
        io.emit('getUser', users);
      } catch (error) {
        console.error('[Socket.io] addUser error:', error.message);
      }
    });

    // 2. Real-time messaging: forward newly saved message directly to the receiver
    socket.on('sendMessage', (message) => {
      try {
        const receiver = findUser(message?.receiverId);
        if (receiver) {
          io.to(receiver.socketId).emit('getMessage', message);
        }
      } catch (error) {
        console.error('[Socket.io] sendMessage error:', error.message);
      }
    });

    // 3. Delivery receipt: receiver confirms arrival -> notify sender
    socket.on('messageDelivered', (message) => {
      try {
        const sender = findUser(message?.senderId);
        if (sender) {
          io.to(sender.socketId).emit('messageDeliveredResponse', message);
        }
      } catch (error) {
        console.error('[Socket.io] messageDelivered error:', error.message);
      }
    });

    // 4. Seen receipt: receiver opened chat -> notify sender
    socket.on('seen', (payload) => {
      try {
        const sender = findUser(payload?.senderId);
        if (sender) {
          io.to(sender.socketId).emit('seenSuccess', payload);
        }
      } catch (error) {
        console.error('[Socket.io] seen error:', error.message);
      }
    });

    // 5. Typing indicator (bonus)
    socket.on('typing', ({ senderId, receiverId } = {}) => {
      try {
        const receiver = findUser(receiverId);
        if (receiver && senderId) {
          io.to(receiver.socketId).emit('typingGet', { senderId });
        }
      } catch (error) {
        console.error('[Socket.io] typing error:', error.message);
      }
    });

    socket.on('stopTyping', ({ senderId, receiverId } = {}) => {
      try {
        const receiver = findUser(receiverId);
        if (receiver && senderId) {
          io.to(receiver.socketId).emit('stopTypingGet', { senderId });
        }
      } catch (error) {
        console.error('[Socket.io] stopTyping error:', error.message);
      }
    });

    // 6. Explicit logout (used by Phase 8)
    socket.on('logout', (userId) => {
      try {
        if (userId) {
          removeUserByUserId(userId);
        } else {
          removeUserBySocketId(socket.id);
        }
        io.emit('getUser', users);
      } catch (error) {
        console.error('[Socket.io] logout error:', error.message);
      }
    });

    // 7. Disconnect: remove from active list and broadcast updated list
    socket.on('disconnect', (reason) => {
      console.log(`[Socket.io] Disconnected: ${socket.id} (${reason})`);
      removeUserBySocketId(socket.id);
      io.emit('getUser', users);
    });
  });

  return io;
};

module.exports = initSocket;
