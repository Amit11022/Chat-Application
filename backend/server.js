const http = require('http');
const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const mongoose = require('mongoose');
const dotenv = require('dotenv');

const connectDB = require('./config/db');
const initSocket = require('./socket/socket');
const authRoute = require('./routes/authRoute');
const messengerRoute = require('./routes/messengerRoute');
const { authMiddleware } = require('./middleware/authMiddleware');
const Message = require('./models/Message');

// Load environment variables from backend/.env
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';

// Security headers (cross-origin resource policy allows avatar/message images on the frontend origin)
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// Middleware
app.use(
  cors({
    origin: CLIENT_URL,
    credentials: true, // Allow cookies / credentials from the React frontend
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Keep profile avatars public
app.use('/uploads/avatars', express.static(path.join(__dirname, 'uploads', 'avatars')));

// Protect message images: only the sender or receiver of a message using this image may access it.
// Note: in production, frontend and backend should share the same site (domain) so the browser
// sends the httpOnly authToken cookie with crossOrigin="use-credentials" <img> requests.
const messagesUploadDir = path.resolve(__dirname, 'uploads', 'messages');
app.get('/uploads/messages/:filename', authMiddleware, async (req, res) => {
  try {
    const rawName = req.params.filename || '';
    const safeName = path.basename(rawName);
    if (!safeName || safeName !== rawName) {
      return res.status(400).json({ success: false, message: 'Invalid image filename.' });
    }

    const imagePath = `/uploads/messages/${safeName}`;
    const authorizedMessage = await Message.findOne({
      'message.image': imagePath,
      $or: [{ senderId: req.myId }, { receiverId: req.myId }],
    })
      .select('_id')
      .lean();

    if (!authorizedMessage) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: you do not have access to this image.',
      });
    }

    const resolvedPath = path.resolve(messagesUploadDir, safeName);
    if (!resolvedPath.startsWith(messagesUploadDir + path.sep)) {
      return res.status(400).json({ success: false, message: 'Invalid image path.' });
    }

    if (!fs.existsSync(resolvedPath)) {
      return res.status(404).json({ success: false, message: 'Image file not found.' });
    }

    return res.sendFile(resolvedPath);
  } catch (error) {
    console.error('Protected message image error:', error.message);
    return res.status(500).json({ success: false, message: 'Failed to load image.' });
  }
});

// Health check route so Phase 1 can verify Express + MongoDB connectivity
app.get('/api/health', async (req, res) => {
  try {
    const dbStateMap = {
      0: 'disconnected',
      1: 'connected',
      2: 'connecting',
      3: 'disconnecting',
    };
    const dbStatus = dbStateMap[mongoose.connection.readyState] || 'unknown';

    return res.status(200).json({
      success: true,
      message: 'Backend server is running',
      database: dbStatus,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Health check error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

// API routes
app.use('/api/messenger', authRoute);
app.use('/api/messenger', messengerRoute);

// 404 handler for unknown routes
app.use((req, res) => {
  return res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled server error:', err.message);
  return res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal server error',
  });
});

// Wrap Express in a raw HTTP server so Socket.io can share the same port
const httpServer = http.createServer(app);
const io = initSocket(httpServer);
app.set('io', io);

// Connect to MongoDB, then start listening
const startServer = async () => {
  try {
    await connectDB();
    httpServer.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
      console.log(`Accepting CORS requests from: ${CLIENT_URL}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
};

startServer();
