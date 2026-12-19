import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  friends: [],
  messages: [],
  loadingFriends: false,
  loadingMessages: false,
  sendingMessage: false,
  error: '',
};

/**
 * Helper to update a friend's lastMessage and move them to the top of the list.
 */
const upsertLastMessageAndReorder = (friends, friendId, lastMessage) => {
  const index = friends.findIndex((f) => f._id === friendId);
  if (index === -1) return friends;

  const updatedFriend = {
    ...friends[index],
    lastMessage,
  };

  return [
    updatedFriend,
    ...friends.slice(0, index),
    ...friends.slice(index + 1),
  ];
};

const STATUS_RANK = {
  unseen: 0,
  delivered: 1,
  seen: 2,
};

const shouldUpgradeStatus = (currentStatus, nextStatus) => {
  const cur = STATUS_RANK[currentStatus] ?? 0;
  const nxt = STATUS_RANK[nextStatus] ?? 0;
  return nxt > cur;
};

const messengerSlice = createSlice({
  name: 'messenger',
  initialState,
  reducers: {
    friendsRequest: (state) => {
      state.loadingFriends = true;
      state.error = '';
    },
    friendsSuccess: (state, action) => {
      state.loadingFriends = false;
      state.friends = action.payload;
    },
    friendsFail: (state, action) => {
      state.loadingFriends = false;
      state.error = action.payload || 'Failed to load friends.';
    },
    messagesRequest: (state) => {
      state.loadingMessages = true;
      state.error = '';
    },
    messagesSuccess: (state, action) => {
      state.loadingMessages = false;
      state.messages = action.payload;
    },
    messagesFail: (state, action) => {
      state.loadingMessages = false;
      state.error = action.payload || 'Failed to load messages.';
    },
    sendMessageRequest: (state) => {
      state.sendingMessage = true;
      state.error = '';
    },
    sendMessageSuccess: (state, action) => {
      const savedMessage = action.payload;
      state.sendingMessage = false;
      if (!state.messages.some((m) => m._id === savedMessage._id)) {
        state.messages.push(savedMessage);
      }
      state.friends = upsertLastMessageAndReorder(
        state.friends,
        savedMessage.receiverId,
        savedMessage
      );
    },
    sendMessageFail: (state, action) => {
      state.sendingMessage = false;
      state.error = action.payload || 'Failed to send message.';
    },
    /**
     * Handle an incoming Socket.io message.
     * Appends to open conversation if matching `activeFriendId`, and ALWAYS
     * updates the sender's lastMessage + moves them to the top of the list.
     */
    receiveSocketMessage: (state, action) => {
      const { message, activeFriendId } = action.payload;
      if (!message) return;

      if (activeFriendId && activeFriendId === message.senderId) {
        if (!state.messages.some((m) => m._id === message._id)) {
          state.messages.push(message);
        }
      }

      state.friends = upsertLastMessageAndReorder(
        state.friends,
        message.senderId,
        message
      );
    },
    /**
     * Upgrade a single message's status (unseen -> delivered -> seen) in both
     * the open conversation and the friend list's lastMessage.
     */
    updateMessageStatus: (state, action) => {
      const { messageId, friendId, status } = action.payload;
      if (!status) return;

      if (messageId) {
        const msg = state.messages.find((m) => m._id === messageId);
        if (msg && shouldUpgradeStatus(msg.status, status)) {
          msg.status = status;
        }
      }

      if (friendId) {
        const friend = state.friends.find((f) => f._id === friendId);
        if (
          friend?.lastMessage &&
          (!messageId || friend.lastMessage._id === messageId) &&
          shouldUpgradeStatus(friend.lastMessage.status, status)
        ) {
          friend.lastMessage.status = status;
        }
      }
    },
    /**
     * Mark all messages in a conversation with `friendId` as "seen".
     * Only mutates `state.messages` when that friend's chat is currently open,
     * preventing a "seen" receipt from another friend from affecting the open chat.
     */
    markConversationSeen: (state, action) => {
      const { friendId, senderId, activeFriendId } = action.payload;

      if (senderId && (!activeFriendId || activeFriendId === friendId)) {
        state.messages.forEach((m) => {
          if (m.senderId === senderId && m.status !== 'seen') {
            m.status = 'seen';
          }
        });
      }

      if (friendId) {
        const friend = state.friends.find((f) => f._id === friendId);
        if (friend?.lastMessage && friend.lastMessage.status !== 'seen') {
          friend.lastMessage.status = 'seen';
        }
      }
    },
    clearMessengerError: (state) => {
      state.error = '';
    },
    resetMessengerState: () => initialState,
  },
});

export const {
  friendsRequest,
  friendsSuccess,
  friendsFail,
  messagesRequest,
  messagesSuccess,
  messagesFail,
  sendMessageRequest,
  sendMessageSuccess,
  sendMessageFail,
  receiveSocketMessage,
  updateMessageStatus,
  markConversationSeen,
  clearMessengerError,
  resetMessengerState,
} = messengerSlice.actions;

export default messengerSlice.reducer;
