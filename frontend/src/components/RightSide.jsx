import { useState } from 'react';
import { FaArrowLeft, FaComments, FaInfoCircle } from 'react-icons/fa';
import Message from './Message';
import MessageSend from './MessageSend';
import FriendInfo from './FriendInfo';
import { getImageUrl } from '../utils/auth';

const getInitials = (name = '') =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || '?';

/**
 * Right side of the Messenger layout: middle chat panel + toggleable FriendInfo drawer.
 */
const RightSide = ({
  currentFriend,
  isOnline,
  isTyping,
  messages,
  myInfo,
  scrollRef,
  loadingMessages,
  loadingOlder,
  hasMore,
  onLoadOlder,
  sendingMessage,
  theme,
  onSendMessage,
  onTyping,
  onStopTyping,
  onMobileBack,
}) => {
  const [showInfo, setShowInfo] = useState(true);

  if (!currentFriend) {
    return (
      <section className="no-chat-selected">
        <div className="no-chat-icon" aria-hidden="true">
          <FaComments />
        </div>
        <h2>Select a conversation</h2>
        <p>Choose a friend from the left sidebar to view messages and start chatting.</p>
      </section>
    );
  }

  const avatarUrl = getImageUrl(currentFriend.image);

  return (
    <div className={`right-side-wrapper ${showInfo ? '' : 'info-closed'}`}>
      <section className="chat-panel">
        <header className="chat-header">
          <div className="chat-header-left">
            <button
              type="button"
              className="icon-circle-btn mobile-back-btn"
              onClick={onMobileBack}
              aria-label="Back to friends"
            >
              <FaArrowLeft />
            </button>

            <div className="avatar-status-wrap sm">
              <div className="avatar-circle">
                {avatarUrl ? (
                  <img src={avatarUrl} alt={currentFriend.userName} />
                ) : (
                  getInitials(currentFriend.userName)
                )}
              </div>
              {isOnline && <span className="online-dot" aria-label="Online" />}
            </div>

            <div className="chat-header-meta">
              <h3>{currentFriend.userName}</h3>
              <span className={`chat-status-text ${isOnline || isTyping ? 'online' : ''}`}>
                {isTyping ? 'Typing...' : isOnline ? 'Active now' : 'Offline'}
              </span>
            </div>
          </div>

          <button
            type="button"
            className={`icon-circle-btn ${showInfo ? 'active' : ''}`}
            onClick={() => setShowInfo((prev) => !prev)}
            aria-label="Toggle friend info"
            title="Conversation info"
          >
            <FaInfoCircle />
          </button>
        </header>

        <Message
          messages={messages}
          currentFriend={currentFriend}
          myInfo={myInfo}
          scrollRef={scrollRef}
          loadingMessages={loadingMessages}
          loadingOlder={loadingOlder}
          hasMore={hasMore}
          onLoadOlder={onLoadOlder}
          isTyping={isTyping}
        />

        <MessageSend
          onSendMessage={onSendMessage}
          onTyping={onTyping}
          onStopTyping={onStopTyping}
          disabled={sendingMessage}
          theme={theme}
        />
      </section>

      {showInfo && (
        <FriendInfo
          currentFriend={currentFriend}
          isOnline={isOnline}
          messages={messages}
        />
      )}
    </div>
  );
};

export default RightSide;
