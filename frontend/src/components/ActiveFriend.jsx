import { getImageUrl } from '../utils/auth';

const getInitials = (name = '') =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || '?';

/**
 * Horizontal row of currently active friends shown above the friends list.
 */
const ActiveFriend = ({ activeFriends = [], onSelectFriend }) => {
  if (activeFriends.length === 0) return null;

  return (
    <section className="active-friends-section" aria-label="Active friends">
      <div className="section-micro-label">Active Now</div>
      <div className="active-friends-row">
        {activeFriends.map((friend) => {
          const avatarUrl = getImageUrl(friend.image);
          return (
            <button
              key={friend._id}
              type="button"
              className="active-friend-item"
              onClick={() => onSelectFriend(friend)}
              title={friend.userName}
            >
              <div className="avatar-status-wrap">
                <div className="avatar-circle">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt={friend.userName} />
                  ) : (
                    getInitials(friend.userName)
                  )}
                </div>
                <span className="online-dot" aria-label="Online" />
              </div>
              <span className="active-friend-name">{friend.userName}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
};

export default ActiveFriend;
