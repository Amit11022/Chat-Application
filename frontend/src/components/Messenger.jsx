import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  FaMoon,
  FaSun,
  FaSearch,
  FaSignOutAlt,
  FaTimes,
  FaUserCircle,
} from 'react-icons/fa';
import ActiveFriend from './ActiveFriend';
import Friends from './Friends';
import RightSide from './RightSide';
import { userLogout } from '../store/actions/authAction';
import {
  getFriends,
  getMessages,
  getOlderMessages,
  sendMessage,
  markMessageDelivered,
  markMessagesSeen,
} from '../store/actions/messengerAction';
import {
  clearMessengerError,
  receiveSocketMessage,
  updateMessageStatus,
  markConversationDelivered,
  markConversationSeen,
  addFriend,
} from '../store/reducers/messengerReducer';
import socket from '../socket/socket';
import { getImageUrl } from '../utils/auth';
import { playNotificationSound } from '../utils/notificationSound';
import '../styles/messenger.css';

/**
 * Main 3-column Messenger layout with real-time Socket.io features:
 * - Active online users & green status dots (`addUser` / `getUser`)
 * - Instant messaging & last-message reordering (`sendMessage` / `getMessage`)
 * - Notification chime + toast for messages from non-open chats
 * - Delivered & Seen status synced with MongoDB and UI
 * - Typing indicators (`typing` / `stopTyping`)
 */
const Messenger = ({ theme = 'light', onToggleTheme }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { myInfo } = useSelector((state) => state.auth);
  const {
    friends,
    messages,
    hasMore,
    loadingFriends,
    loadingMessages,
    loadingOlder,
    sendingMessage,
    error,
  } = useSelector((state) => state.messenger);

  const myAvatarUrl = getImageUrl(myInfo?.image);

  const [currentFriend, setCurrentFriend] = useState(null);
  const [activeUsers, setActiveUsers] = useState([]);
  const [typingUsers, setTypingUsers] = useState({});
  const [searchTerm, setSearchTerm] = useState('');
  const [mobileChatOpen, setMobileChatOpen] = useState(false);

  const scrollRef = useRef(null);
  // Keep latest selected friend inside a ref so socket listeners never go stale
  const currentFriendRef = useRef(null);
  currentFriendRef.current = currentFriend;

  // Load all friends (except me) with each conversation's last message
  useEffect(() => {
    dispatch(getFriends());
  }, [dispatch]);

  // Connect Socket.io and subscribe to real-time events once user info is available
  useEffect(() => {
    if (!myInfo?.id) return undefined;

    const handleConnect = () => {
      socket.emit('addUser', myInfo.id, {
        userName: myInfo.userName,
        email: myInfo.email,
        image: myInfo.image,
      });
    };

    const handleGetUser = (usersList) => {
      setActiveUsers(Array.isArray(usersList) ? usersList : []);
    };

    const handleGetMessage = async (incomingMsg) => {
      if (!incomingMsg) return;
      const openFriendId = currentFriendRef.current?._id;
      const isOpenChat = openFriendId === incomingMsg.senderId;

      // Update messages (if chat is open) and always bump sender to top of friends list
      dispatch(
        receiveSocketMessage({
          message: incomingMsg,
          activeFriendId: openFriendId,
        })
      );

      // Clear typing indicator for this sender once their message arrives
      setTypingUsers((prev) => {
        if (!prev[incomingMsg.senderId]) return prev;
        const next = { ...prev };
        delete next[incomingMsg.senderId];
        return next;
      });

      if (isOpenChat) {
        // Persist and emit "seen" immediately when the chat is already open
        dispatch(
          updateMessageStatus({
            messageId: incomingMsg._id,
            friendId: incomingMsg.senderId,
            status: 'seen',
          })
        );
        await markMessagesSeen({ messageId: incomingMsg._id });
        socket.emit('seen', {
          messageId: incomingMsg._id,
          senderId: incomingMsg.senderId,
          receiverId: myInfo.id,
        });
      } else {
        // Play notification chime + toast when message is from a non-open chat
        playNotificationSound();
        const preview = incomingMsg.message?.text
          ? incomingMsg.message.text
          : 'Sent an image';
        toast(`${incomingMsg.senderName}: ${preview}`, { icon: '💬' });

        // Persist and emit "delivered" back to the sender
        dispatch(
          updateMessageStatus({
            messageId: incomingMsg._id,
            friendId: incomingMsg.senderId,
            status: 'delivered',
          })
        );
        await markMessageDelivered(incomingMsg._id);
        socket.emit('messageDelivered', {
          messageId: incomingMsg._id,
          senderId: incomingMsg.senderId,
          receiverId: myInfo.id,
        });
      }
    };

    const handleDeliveredResponse = (payload) => {
      if (!payload) return;
      dispatch(
        updateMessageStatus({
          messageId: payload.messageId || payload._id,
          friendId: payload.receiverId,
          status: 'delivered',
        })
      );
    };

    const handleMessagesDelivered = ({ receiverId } = {}) => {
      if (!receiverId) return;
      dispatch(
        markConversationDelivered({
          receiverId,
          myId: myInfo.id,
          activeFriendId: currentFriendRef.current?._id,
        })
      );
    };

    const handleSeenSuccess = (payload) => {
      if (!payload) return;
      if (payload.messageId) {
        dispatch(
          updateMessageStatus({
            messageId: payload.messageId,
            friendId: payload.receiverId,
            status: 'seen',
          })
        );
      } else if (payload.receiverId) {
        // Receiver opened the whole conversation -> mark all my messages to them as seen
        dispatch(
          markConversationSeen({
            friendId: payload.receiverId,
            senderId: myInfo.id,
            activeFriendId: currentFriendRef.current?._id,
          })
        );
      }
    };

    const handleNewUser = (user) => {
      if (!user?._id) return;
      dispatch(addFriend({ user, myId: myInfo.id }));
    };

    const handleTypingGet = ({ senderId } = {}) => {
      if (!senderId) return;
      setTypingUsers((prev) => ({ ...prev, [senderId]: true }));
    };

    const handleStopTypingGet = ({ senderId } = {}) => {
      if (!senderId) return;
      setTypingUsers((prev) => {
        if (!prev[senderId]) return prev;
        const next = { ...prev };
        delete next[senderId];
        return next;
      });
    };

    const handleConnectError = async (err) => {
      const message = err?.message || '';
      const isAuthError =
        err?.data?.code === 'AUTH_ERROR' ||
        /auth|token|cookie|session/i.test(message);

      if (isAuthError) {
        socket.disconnect();
        toast.error('Session expired. Please log in again.');
        await dispatch(userLogout(myInfo?.id));
        navigate('/login', { replace: true });
      }
    };

    socket.on('connect', handleConnect);
    socket.on('connect_error', handleConnectError);
    socket.on('getUser', handleGetUser);
    socket.on('getMessage', handleGetMessage);
    socket.on('messageDeliveredResponse', handleDeliveredResponse);
    socket.on('messagesDelivered', handleMessagesDelivered);
    socket.on('seenSuccess', handleSeenSuccess);
    socket.on('newUser', handleNewUser);
    socket.on('typingGet', handleTypingGet);
    socket.on('stopTypingGet', handleStopTypingGet);

    if (socket.connected) {
      handleConnect();
    } else {
      socket.connect();
    }

    return () => {
      socket.off('connect', handleConnect);
      socket.off('connect_error', handleConnectError);
      socket.off('getUser', handleGetUser);
      socket.off('getMessage', handleGetMessage);
      socket.off('messageDeliveredResponse', handleDeliveredResponse);
      socket.off('messagesDelivered', handleMessagesDelivered);
      socket.off('seenSuccess', handleSeenSuccess);
      socket.off('newUser', handleNewUser);
      socket.off('typingGet', handleTypingGet);
      socket.off('stopTypingGet', handleStopTypingGet);
      socket.disconnect();
    };
  }, [myInfo?.id, myInfo?.userName, myInfo?.email, myInfo?.image, dispatch, navigate]);

  // Surface API errors via toast
  useEffect(() => {
    if (error) {
      toast.error(error);
      dispatch(clearMessengerError());
    }
  }, [error, dispatch]);

  // Fetch conversation history whenever a friend is selected
  useEffect(() => {
    if (currentFriend?._id) {
      dispatch(getMessages(currentFriend._id));
    }
  }, [currentFriend?._id, dispatch]);

  // Mark unseen/delivered messages from the open friend as "seen" in DB + notify sender
  useEffect(() => {
    const friendId = currentFriend?._id;
    if (!friendId || !myInfo?.id || loadingMessages) return;

    const hasUnseenFromFriend = messages.some(
      (m) => m.senderId === friendId && m.status !== 'seen'
    );

    if (hasUnseenFromFriend) {
      dispatch(
        markConversationSeen({
          friendId,
          senderId: friendId,
          activeFriendId: friendId,
        })
      );
      markMessagesSeen({ friendId });
      socket.emit('seen', { senderId: friendId, receiverId: myInfo.id });
    }
  }, [messages, currentFriend?._id, myInfo?.id, loadingMessages, dispatch]);

  // Auto-scroll ONLY when switching chats, a new message arrives at the bottom, or typing starts.
  // Prepending older messages on scroll-up does not change lastMessageId.
  const isCurrentFriendTyping = Boolean(
    currentFriend?._id && typingUsers[currentFriend._id]
  );
  const lastMessageId = messages.length > 0 ? messages[messages.length - 1]._id : null;

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [lastMessageId, currentFriend?._id, isCurrentFriendTyping]);

  // Map online user IDs for fast green-dot checks
  const onlineIds = useMemo(() => {
    const set = new Set();
    activeUsers.forEach((u) => {
      if (u.userId && u.userId !== myInfo?.id) {
        set.add(u.userId);
      }
    });
    return set;
  }, [activeUsers, myInfo?.id]);

  const activeFriends = useMemo(
    () => friends.filter((f) => onlineIds.has(f._id)),
    [friends, onlineIds]
  );

  const filteredFriends = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return friends;
    return friends.filter((f) => f.userName.toLowerCase().includes(query));
  }, [friends, searchTerm]);

  const handleSelectFriend = (friend) => {
    const prevFriendId = currentFriendRef.current?._id;
    if (prevFriendId && prevFriendId !== friend._id && myInfo?.id) {
      socket.emit('stopTyping', { senderId: myInfo.id, receiverId: prevFriendId });
    }
    setCurrentFriend(friend);
    setMobileChatOpen(true);

    // Immediately reset unread badge and notify sender if this chat had unread messages
    if ((friend.unreadCount || 0) > 0 && myInfo?.id) {
      dispatch(
        markConversationSeen({
          friendId: friend._id,
          senderId: friend._id,
          activeFriendId: friend._id,
        })
      );
      markMessagesSeen({ friendId: friend._id });
      socket.emit('seen', { senderId: friend._id, receiverId: myInfo.id });
    }
  };

  const handleLoadOlder = useCallback(() => {
    const friendId = currentFriendRef.current?._id;
    const oldestId = messages[0]?._id;
    if (!friendId || !oldestId || loadingOlder || !hasMore) return;
    dispatch(getOlderMessages(friendId, oldestId));
  }, [messages, loadingOlder, hasMore, dispatch]);

  const handleSendMessage = async ({ text, imageFile }) => {
    if (!currentFriend) return;

    const savedMessage = await dispatch(
      sendMessage({
        receiverId: currentFriend._id,
        text,
        imageFile,
      })
    );

    if (savedMessage) {
      socket.emit('sendMessage', savedMessage);
    }
  };

  const handleTyping = useCallback(() => {
    const receiverId = currentFriendRef.current?._id;
    if (!myInfo?.id || !receiverId) return;
    socket.emit('typing', { senderId: myInfo.id, receiverId });
  }, [myInfo?.id]);

  const handleStopTyping = useCallback(() => {
    const receiverId = currentFriendRef.current?._id;
    if (!myInfo?.id || !receiverId) return;
    socket.emit('stopTyping', { senderId: myInfo.id, receiverId });
  }, [myInfo?.id]);

  const handleLogout = async () => {
    await dispatch(userLogout(myInfo?.id));
    toast.success('Logged out successfully.');
    navigate('/login', { replace: true });
  };

  return (
    <main className={`messenger-app ${mobileChatOpen ? 'chat-open' : ''}`}>
      {/* LEFT COLUMN */}
      <aside className="messenger-left">
        <header className="left-top-bar">
          <div className="my-profile">
            <div className="my-avatar">
              {myAvatarUrl ? (
                <img src={myAvatarUrl} alt={myInfo?.userName || 'My profile'} />
              ) : (
                <FaUserCircle aria-hidden="true" />
              )}
            </div>
            <div className="my-profile-text">
              <h2>{myInfo?.userName || 'Me'}</h2>
              <span>Chats</span>
            </div>
          </div>

          <div className="top-bar-actions">
            <button
              type="button"
              className="icon-circle-btn"
              onClick={onToggleTheme}
              title={
                theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
              }
              aria-label={
                theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
              }
            >
              {theme === 'dark' ? <FaSun /> : <FaMoon />}
            </button>
            <button
              type="button"
              className="icon-circle-btn"
              onClick={handleLogout}
              title="Log out"
              aria-label="Log out"
            >
              <FaSignOutAlt />
            </button>
          </div>
        </header>

        <div className="search-section">
          <div className="search-box">
            <span className="search-icon" aria-hidden="true">
              <FaSearch />
            </span>
            <input
              type="text"
              placeholder="Search friends..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            {searchTerm && (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => setSearchTerm('')}
                aria-label="Clear search"
              >
                <FaTimes />
              </button>
            )}
          </div>
        </div>

        <ActiveFriend
          activeFriends={activeFriends}
          onSelectFriend={handleSelectFriend}
        />

        <div className="friends-list" aria-label="Friends list">
          {loadingFriends ? (
            <p className="empty-list-text">Loading friends...</p>
          ) : filteredFriends.length === 0 ? (
            <p className="empty-list-text">
              {searchTerm.trim()
                ? 'No friends match your search.'
                : 'No other users registered yet.'}
            </p>
          ) : (
            filteredFriends.map((friend) => (
              <Friends
                key={friend._id}
                friend={friend}
                isSelected={currentFriend?._id === friend._id}
                isOnline={onlineIds.has(friend._id)}
                isTyping={Boolean(typingUsers[friend._id])}
                myId={myInfo?.id}
                onSelect={handleSelectFriend}
              />
            ))
          )}
        </div>
      </aside>

      {/* MIDDLE CHAT + RIGHT INFO */}
      <RightSide
        currentFriend={currentFriend}
        isOnline={Boolean(currentFriend?._id && onlineIds.has(currentFriend._id))}
        isTyping={isCurrentFriendTyping}
        messages={messages}
        myInfo={myInfo}
        scrollRef={scrollRef}
        loadingMessages={loadingMessages}
        loadingOlder={loadingOlder}
        hasMore={hasMore}
        onLoadOlder={handleLoadOlder}
        sendingMessage={sendingMessage}
        theme={theme}
        onSendMessage={handleSendMessage}
        onTyping={handleTyping}
        onStopTyping={handleStopTyping}
        onMobileBack={() => setMobileChatOpen(false)}
      />
    </main>
  );
};

export default Messenger;
