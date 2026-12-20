import { useState } from 'react';
import { FaChevronDown, FaChevronUp } from 'react-icons/fa';
import { getImageUrl } from '../utils/auth';

const getInitials = (name = '') =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || '?';

/**
 * Right sidebar displaying selected friend's avatar, name, active status, and shared media.
 */
const FriendInfo = ({ currentFriend, isOnline, messages = [] }) => {
  const [showMedia, setShowMedia] = useState(true);
  const avatarUrl = getImageUrl(currentFriend?.image);

  const sharedImages = messages
    .filter((msg) => Boolean(msg.message?.image))
    .map((msg) => ({
      id: msg._id || msg.createdAt,
      url: getImageUrl(msg.message.image),
    }));

  return (
    <aside className="friend-info-panel" aria-label="Friend info">
      <div className="friend-info-header">
        <div className="avatar-status-wrap lg">
          <div className="avatar-circle">
            {avatarUrl ? (
              <img src={avatarUrl} alt={currentFriend?.userName} />
            ) : (
              getInitials(currentFriend?.userName)
            )}
          </div>
          {isOnline && <span className="online-dot" aria-label="Online" />}
        </div>

        <h3>{currentFriend?.userName}</h3>
        <span className={`status-pill ${isOnline ? 'online' : ''}`}>
          {isOnline ? 'Active now' : 'Offline'}
        </span>
      </div>

      <div className="info-accordion">
        <button
          type="button"
          className="info-accordion-btn"
          onClick={() => setShowMedia((prev) => !prev)}
        >
          <span>Shared Media ({sharedImages.length})</span>
          {showMedia ? <FaChevronUp /> : <FaChevronDown />}
        </button>

        {showMedia && (
          <>
            {sharedImages.length === 0 ? (
              <p className="shared-media-empty">No shared images yet.</p>
            ) : (
              <div className="shared-media-grid">
                {sharedImages.map((img) => (
                  <a
                    key={img.id}
                    href={img.url}
                    target="_blank"
                    rel="noreferrer"
                    className="shared-media-item"
                  >
                    {/* In production, frontend & backend should share a site (same domain) so the httpOnly cookie is sent on <img> requests */}
                    <img
                      src={img.url}
                      alt="Shared media"
                      crossOrigin="use-credentials"
                    />
                  </a>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
};

export default FriendInfo;
