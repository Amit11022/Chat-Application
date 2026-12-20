import { getImageUrl } from '../utils/auth';

const getInitials = (name = '') =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || '?';

const formatShortTime = (isoDate) => {
  if (!isoDate) return '';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

/**
 * Single friend row inside the left sidebar conversation list.
 */
const Friends = ({
  friend,
  isSelected,
  isOnline,
  isTyping = false,
  myId,
  onSelect,
}) => {
  const avatarUrl = getImageUrl(friend.image);
  const lastMsg = friend.lastMessage;

  const unreadCount = Number(friend.unreadCount) || 0;
  let previewText = 'Say hello!';
  let isUnseen = unreadCount > 0;

  if (lastMsg) {
    const isMine = lastMsg.senderId === myId;
    const content = lastMsg.message?.text
      ? lastMsg.message.text
      : lastMsg.message?.image
      ? 'Sent an image'
      : 'Say hello!';
    previewText = isMine ? `You: ${content}` : content;
    if (!isUnseen) {
      isUnseen = !isMine && lastMsg.status !== 'seen';
    }
  }

  return (
    <button
      type="button"
      className={`friend-item ${isSelected ? 'active' : ''}`}
      onClick={() => onSelect(friend)}
    >
      <div className="avatar-status-wrap">
        <div className="avatar-circle">
          {avatarUrl ? (
            <img src={avatarUrl} alt={friend.userName} />
          ) : (
            getInitials(friend.userName)
          )}
        </div>
        {isOnline && <span className="online-dot" aria-label="Online" />}
      </div>

      <div className="friend-info-col">
        <div className="friend-top-row">
          <span className="friend-name">{friend.userName}</span>
          <span className="friend-time">
            {formatShortTime(lastMsg?.createdAt)}
          </span>
        </div>
        <div className="friend-bottom-row">
          <span
            className={`friend-last-msg ${isUnseen ? 'unseen' : ''}`}
            style={isTyping ? { color: 'var(--m-online)', fontWeight: 600 } : undefined}
          >
            {isTyping ? 'Typing...' : previewText}
          </span>
          {!isTyping && unreadCount > 0 && (
            <span
              className="unread-badge"
              aria-label={`${unreadCount} unread messages`}
            >
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
          {!isTyping && unreadCount === 0 && isUnseen && (
            <span className="unseen-dot" aria-label="Unseen message" />
          )}
        </div>
      </div>
    </button>
  );
};

export default Friends;
