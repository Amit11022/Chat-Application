import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  friends: [],
  messages: [],
  hasMore: false,
  loadingFriends: false,
  loadingMessages: false,
  loadingOlder: false,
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
      state.hasMore = false;
      state.error = '';
    },
    messagesSuccess: (state, action) => {
      state.loadingMessages = false;
      if (Array.isArray(action.payload)) {
        state.messages = action.payload;
        state.hasMore = false;
      } else {
        state.messages = action.payload?.messages || [];
        state.hasMore = Boolean(action.payload?.hasMore);
      }
    },
    messagesFail: (state, action) => {
      state.loadingMessages = false;
      state.error = action.payload || 'Failed to load messages.';
    },
    olderMessagesRequest: (state) => {
      state.loadingOlder = true;
      state.error = '';
    },
    olderMessagesSuccess: (state, action) => {
      state.loadingOlder = false;
      const older = action.payload?.messages || [];
      const existingIds = new Set(state.messages.map((m) => m._id));
      const uniqueOlder = older.filter((m) => !existingIds.has(m._id));
      state.messages = [...uniqueOlder, ...state.messages];
      state.hasMore = Boolean(action.payload?.hasMore);
    },
    olderMessagesFail: (state, action) => {
      state.loadingOlder = false;
      state.error = action.payload || 'Failed to load older messages.';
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

      const isChatOpen = Boolean(activeFriendId && activeFriendId === message.senderId);
      if (isChatOpen) {
        if (!state.messages.some((m) => m._id === message._id)) {
          state.messages.push(message);
        }
      }

      state.friends = upsertLastMessageAndReorder(
        state.friends,
        message.senderId,
        message
      );

      // Increment unreadCount when the message arrives for a closed chat
      if (!isChatOpen) {
        const senderFriend = state.friends.find((f) => f._id === message.senderId);
        if (senderFriend) {
          senderFriend.unreadCount = (senderFriend.unreadCount || 0) + 1;
        }
      }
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
     * Upgrade all of my messages sent to `receiverId` from "unseen" to "delivered"
     * (never downgrades "seen"), in both state.messages (if open) and friend.lastMessage.
     */
    markConversationDelivered: (state, action) => {
      const { receiverId, myId, activeFriendId } = action.payload;
      if (!receiverId) return;

      if (!activeFriendId || activeFriendId === receiverId) {
        state.messages.forEach((m) => {
          if (
            (!myId || m.senderId === myId) &&
            m.receiverId === receiverId &&
            shouldUpgradeStatus(m.status, 'delivered')
          ) {
            m.status = 'delivered';
          }
        });
      }

      const friend = state.friends.find((f) => f._id === receiverId);
      if (
        friend?.lastMessage &&
        (!myId || friend.lastMessage.senderId === myId) &&
        shouldUpgradeStatus(friend.lastMessage.status, 'delivered')
      ) {
        friend.lastMessage.status = 'delivered';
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
        if (friend) {
          if (friend.lastMessage && friend.lastMessage.status !== 'seen') {
            friend.lastMessage.status = 'seen';
          }
          if (activeFriendId && activeFriendId === friendId) {
            friend.unreadCount = 0;
          }
        }
      }
    },
    /**
     * Add a newly registered user to the friends list only if not me and not already present.
     */
    addFriend: (state, action) => {
      const { user, myId } = action.payload || {};
      if (!user?._id) return;
      if (myId && user._id === myId) return;
      if (state.friends.some((f) => f._id === user._id)) return;
      state.friends.push({
        ...user,
        lastMessage: user.lastMessage ?? null,
        unreadCount: user.unreadCount ?? 0,
      });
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
  olderMessagesRequest,
  olderMessagesSuccess,
  olderMessagesFail,
  sendMessageRequest,
  sendMessageSuccess,
  sendMessageFail,
  receiveSocketMessage,
  updateMessageStatus,
  markConversationDelivered,
  markConversationSeen,
  addFriend,
  clearMessengerError,
  resetMessengerState,
} = messengerSlice.actions;

export default messengerSlice.reducer;
