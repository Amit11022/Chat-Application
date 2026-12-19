const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema(
  {
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Sender ID is required'],
    },
    senderName: {
      type: String,
      required: [true, 'Sender name is required'],
      trim: true,
    },
    receiverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Receiver ID is required'],
    },
    message: {
      text: {
        type: String,
        default: '',
        trim: true,
      },
      image: {
        type: String,
        default: '',
      },
    },
    status: {
      type: String,
      enum: ['unseen', 'delivered', 'seen'],
      default: 'unseen',
    },
  },
  {
    timestamps: true,
  }
);

// Speed up conversation history and last-message queries
messageSchema.index({ senderId: 1, receiverId: 1, createdAt: 1 });
messageSchema.index({ receiverId: 1, senderId: 1, createdAt: 1 });

module.exports = mongoose.model('Message', messageSchema);
