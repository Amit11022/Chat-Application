import { useLayoutEffect, useRef } from 'react';
import { getImageUrl } from '../utils/auth';

const getInitials = (name = '') =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || '?';

const formatTime = (isoDate) => {
  if (!isoDate) return '';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

/**
 * Scrollable conversation message area.
 * Renders incoming/outgoing text and image messages with status under the latest outgoing message.
 */
const Message = ({
  messages = [],
  currentFriend,
  myInfo,
  scrollRef,
  loadingMessages = false,
  loadingOlder = false,
  hasMore = false,
  onLoadOlder,
  isTyping = false,
}) => {
  const friendAvatar = getImageUrl(currentFriend?.image);
  const containerRef = useRef(null);
  const prevScrollHeightRef = useRef(0);
  const prevScrollTopRef = useRef(0);
  const pendingRestoreRef = useRef(false);

  const handleScroll = () => {
    const el = containerRef.current;
    if (!el || !hasMore || loadingOlder || loadingMessages || messages.length === 0) {
      return;
    }

    if (el.scrollTop <= 20) {
      prevScrollHeightRef.current = el.scrollHeight;
      prevScrollTopRef.current = el.scrollTop;
      pendingRestoreRef.current = true;
      onLoadOlder?.();
    }
  };

  // Preserve viewport scroll position when older messages are prepended above
  useLayoutEffect(() => {
    if (pendingRestoreRef.current && !loadingOlder && containerRef.current) {
      const el = containerRef.current;
      const heightDiff = el.scrollHeight - prevScrollHeightRef.current;
      if (heightDiff > 0) {
        el.scrollTop = heightDiff + prevScrollTopRef.current;
      }
      pendingRestoreRef.current = false;
    }
  }, [messages, loadingOlder]);

  return (
    <div
      className="messages-container"
      ref={containerRef}
      onScroll={handleScroll}
    >
      {loadingOlder && (
        <div className="older-messages-indicator">Loading older messages...</div>
      )}
      {loadingMessages ? (
        <div className="message-empty">
          <span>Loading messages...</span>
        </div>
      ) : messages.length === 0 ? (
        <div className="message-empty">
          <strong>No messages yet</strong>
          <span>Send a message to start chatting with {currentFriend?.userName}.</span>
        </div>
      ) : (
        messages.map((msg, idx) => {
          const isMine = msg.senderId === myInfo?.id;
          const isLastMessage = idx === messages.length - 1;
          const imageUrl = getImageUrl(msg.message?.image);

          return (
            <div
              key={msg._id || `${idx}-${msg.createdAt}`}
              className={`message-row ${isMine ? 'outgoing' : 'incoming'}`}
              ref={isLastMessage ? scrollRef : null}
            >
              {!isMine && (
                <div className="msg-avatar">
                  {friendAvatar ? (
                    <img src={friendAvatar} alt={currentFriend?.userName || 'Friend'} />
                  ) : (
                    getInitials(currentFriend?.userName)
                  )}
                </div>
              )}

              <div className="message-content">
                {msg.message?.text && (
                  <div className="message-bubble">{msg.message.text}</div>
                )}
                {imageUrl && (
                  <div className="message-bubble image-bubble">
                    {/* In production, frontend & backend should share a site (same domain) so the httpOnly cookie is sent on <img> requests */}
                    <img
                      src={imageUrl}
                      alt="Shared attachment"
                      className="message-image"
                      crossOrigin="use-credentials"
                    />
                  </div>
                )}
                <div className="message-meta">
                  <span>{formatTime(msg.createdAt)}</span>
                  {isMine && isLastMessage && msg.status && (
                    <span className="message-status">
                      {msg.status === 'seen'
                        ? 'Seen'
                        : msg.status === 'delivered'
                        ? 'Delivered'
                        : 'Sent'}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })
      )}

      {isTyping && (
        <div
          className="message-row incoming"
          aria-label={`${currentFriend?.userName || 'Friend'} is typing`}
          ref={scrollRef}
        >
          <div className="msg-avatar">
            {friendAvatar ? (
              <img src={friendAvatar} alt={currentFriend?.userName || 'Friend'} />
            ) : (
              getInitials(currentFriend?.userName)
            )}
          </div>
          <div className="message-bubble typing-bubble">
            <span className="typing-dot" />
            <span className="typing-dot" />
            <span className="typing-dot" />
          </div>
        </div>
      )}
    </div>
  );
};

export default Message;
