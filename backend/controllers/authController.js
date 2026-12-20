const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { removeUploadedFile } = require('../middleware/uploadMiddleware');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOKEN_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

/**
 * Sign a JWT token carrying safe public user information.
 */
const createAuthToken = (user) => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not configured in environment variables.');
  }

  return jwt.sign(
    {
      id: user._id.toString(),
      userName: user.userName,
      email: user.email,
      image: user.image,
      registerTime: user.createdAt,
    },
    secret,
    { expiresIn: '7d' }
  );
};

/**
 * Set the httpOnly JWT cookie on the HTTP response.
 */
const setAuthCookie = (res, token) => {
  res.cookie('authToken', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: TOKEN_MAX_AGE_MS,
  });
};

/**
 * POST /api/messenger/user-register
 * Validates input, checks duplicate email, hashes password, saves user,
 * sets an httpOnly JWT cookie, and returns the token + user summary.
 */
const userRegister = async (req, res) => {
  const uploadedFilePath = req.file?.path;

  try {
    const userName = typeof req.body.userName === 'string' ? req.body.userName.trim() : '';
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const confirmPassword =
      typeof req.body.confirmPassword === 'string' ? req.body.confirmPassword : '';

    // Validate required fields
    if (!userName || !email || !password || !confirmPassword) {
      removeUploadedFile(uploadedFilePath);
      return res.status(400).json({
        success: false,
        message: 'All fields (username, email, password, confirm password) are required.',
      });
    }

    if (userName.length < 2) {
      removeUploadedFile(uploadedFilePath);
      return res.status(400).json({
        success: false,
        message: 'Username must be at least 2 characters.',
      });
    }

    if (!EMAIL_REGEX.test(email)) {
      removeUploadedFile(uploadedFilePath);
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid email address.',
      });
    }

    if (password.length < 6) {
      removeUploadedFile(uploadedFilePath);
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long.',
      });
    }

    if (password !== confirmPassword) {
      removeUploadedFile(uploadedFilePath);
      return res.status(400).json({
        success: false,
        message: 'Password and confirm password do not match.',
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Please upload a profile image.',
      });
    }

    // Check for duplicate email
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      removeUploadedFile(uploadedFilePath);
      return res.status(409).json({
        success: false,
        message: 'An account with this email already exists.',
      });
    }

    // Hash password with bcrypt
    const hashedPassword = await bcrypt.hash(password, 10);
    const imagePath = `/uploads/avatars/${req.file.filename}`;

    // Save user to MongoDB
    const newUser = await User.create({
      userName,
      email,
      password: hashedPassword,
      image: imagePath,
    });

    // Generate JWT and store it in an httpOnly cookie
    const token = createAuthToken(newUser);
    setAuthCookie(res, token);

    // Notify all other connected clients so the new user appears live in their friends list
    const io = req.app?.get?.('io');
    if (io) {
      const newUserId = newUser._id.toString();
      const newUserPayload = {
        _id: newUserId,
        userName: newUser.userName,
        email: newUser.email,
        image: newUser.image,
        createdAt: newUser.createdAt,
        lastMessage: null,
      };
      for (const clientSocket of io.sockets.sockets.values()) {
        if (clientSocket.userId !== newUserId) {
          clientSocket.emit('newUser', newUserPayload);
        }
      }
    }

    return res.status(201).json({
      success: true,
      message: 'Registration successful!',
      token,
      user: {
        id: newUser._id.toString(),
        userName: newUser.userName,
        email: newUser.email,
        image: newUser.image,
      },
    });
  } catch (error) {
    removeUploadedFile(uploadedFilePath);
    console.error('userRegister error:', error.message);

    // Handle race-condition duplicate key error from MongoDB unique index
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email already exists.',
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Internal server error during registration.',
    });
  }
};

/**
 * POST /api/messenger/user-login
 * Validates credentials, verifies bcrypt password, sets httpOnly JWT cookie,
 * and returns the token + user summary.
 */
const userLogin = async (req, res) => {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required.',
      });
    }

    if (!EMAIL_REGEX.test(email)) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid email address.',
      });
    }

    // Explicitly include password because it is excluded by default in the User schema
    // Return identical 401 message for unknown email and wrong password to prevent account enumeration
    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    const isPasswordMatch = await bcrypt.compare(password, user.password);
    if (!isPasswordMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    const token = createAuthToken(user);
    setAuthCookie(res, token);

    return res.status(200).json({
      success: true,
      message: 'Login successful!',
      token,
      user: {
        id: user._id.toString(),
        userName: user.userName,
        email: user.email,
        image: user.image,
      },
    });
  } catch (error) {
    console.error('userLogin error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Internal server error during login.',
    });
  }
};

/**
 * GET /api/messenger/me (protected)
 * Verifies the active session via authMiddleware and returns the current user.
 * Keeps the user logged in after a browser refresh.
 */
const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.myId);
    if (!user) {
      res.clearCookie('authToken', {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
      });
      return res.status(401).json({
        success: false,
        message: 'User account no longer exists.',
      });
    }

    return res.status(200).json({
      success: true,
      user: {
        id: user._id.toString(),
        userName: user.userName,
        email: user.email,
        image: user.image,
        registerTime: user.createdAt,
      },
    });
  } catch (error) {
    console.error('getMe error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Failed to load authenticated user.',
    });
  }
};

/**
 * POST /api/messenger/user-logout
 * Clears the httpOnly JWT cookie so the user's session ends cleanly.
 */
const userLogout = async (req, res) => {
  try {
    res.clearCookie('authToken', {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    });

    return res.status(200).json({
      success: true,
      message: 'Logged out successfully.',
    });
  } catch (error) {
    console.error('userLogout error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Internal server error during logout.',
    });
  }
};

module.exports = {
  userRegister,
  userLogin,
  getMe,
  userLogout,
  createAuthToken,
  setAuthCookie,
};
