import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { io } from 'socket.io-client';
import '../styles/phase1.css';

const SOCKET_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

/**
 * Public Socket.io fundamentals demo page (/socket-demo).
 * Connects to the isolated "/demo" namespace (no auth, no DB) and demonstrates:
 *  1. connection  — unique socket ID & online status
 *  2. emit / on   — send a message and receive an echoed timestamp ack
 *  3. broadcast   — open two tabs to see socket.broadcast.emit messages
 *  4. rooms       — join/leave a named room and message only that room
 *  5. disconnect  — server logs disconnect and notifies remaining clients
 */
const SocketDemo = () => {
  const demoSocketRef = useRef(null);

  const [connected, setConnected] = useState(false);
  const [socketId, setSocketId] = useState('');
  const [onlineCount, setOnlineCount] = useState(0);
  const [messageInput, setMessageInput] = useState('');
  const [roomInput, setRoomInput] = useState('general');
  const [joinedRoom, setJoinedRoom] = useState('');
  const [roomMessageInput, setRoomMessageInput] = useState('');
  const [logs, setLogs] = useState([]);

  const addLog = (type, label, text) => {
    setLogs((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        type,
        label,
        text,
        time: new Date().toLocaleTimeString(),
      },
      ...prev,
    ]);
  };

  useEffect(() => {
    // Connect to the separate unauthenticated "/demo" namespace
    const demoSocket = io(`${SOCKET_URL}/demo`, {
      autoConnect: true,
    });
    demoSocketRef.current = demoSocket;

    // 1. CONNECTION
    demoSocket.on('connect', () => {
      setConnected(true);
      setSocketId(demoSocket.id);
      addLog('system', 'connect', `Connected to /demo with ID: ${demoSocket.id}`);
    });

    demoSocket.on('welcome', (data) => {
      addLog('emit', 'on: welcome', data.message);
    });

    demoSocket.on('onlineCount', (count) => {
      setOnlineCount(count);
    });

    // 3. BROADCAST notifications (join / leave)
    demoSocket.on('userNotification', (data) => {
      addLog('broadcast', 'on: userNotification', data.message);
    });

    // 2. EMIT / ON echo back to sender with timestamp
    demoSocket.on('demoMessageAck', (data) => {
      addLog(
        'emit',
        'on: demoMessageAck',
        `Echo: "${data.text}" (${new Date(data.timestamp).toLocaleTimeString()})`
      );
    });

    // 3. BROADCAST message from another tab
    demoSocket.on('receiveDemoMessage', (data) => {
      addLog(
        'broadcast',
        'on: receiveDemoMessage',
        `From ${data.senderId.slice(0, 6)}...: "${data.text}"`
      );
    });

    // 4. ROOMS events
    demoSocket.on('roomStatus', (data) => {
      setJoinedRoom(data.joined ? data.room : '');
      addLog('room', 'on: roomStatus', data.message);
    });

    demoSocket.on('roomMessage', (data) => {
      const senderLabel =
        data.senderId === 'system'
          ? 'System'
          : data.senderId === demoSocket.id
          ? 'You'
          : data.senderId.slice(0, 6) + '...';
      addLog('room', `room: ${data.room}`, `${senderLabel}: ${data.text}`);
    });

    // 5. DISCONNECT
    demoSocket.on('disconnect', (reason) => {
      setConnected(false);
      setSocketId('');
      setJoinedRoom('');
      addLog('system', 'disconnect', `Disconnected (${reason})`);
    });

    return () => {
      demoSocket.disconnect();
      demoSocketRef.current = null;
    };
  }, []);

  const handleToggleConnection = () => {
    const s = demoSocketRef.current;
    if (!s) return;
    if (connected) {
      s.disconnect();
    } else {
      s.connect();
    }
  };

  // Emit a message (echoed to sender & broadcast to other tabs)
  const handleSendBroadcast = (e) => {
    e.preventDefault();
    const text = messageInput.trim();
    if (!text || !connected) return;
    demoSocketRef.current?.emit('sendDemoMessage', { text });
    setMessageInput('');
  };

  const handleJoinRoom = () => {
    const room = roomInput.trim();
    if (!room || !connected) return;
    demoSocketRef.current?.emit('joinRoom', room);
  };

  const handleLeaveRoom = () => {
    if (!joinedRoom || !connected) return;
    demoSocketRef.current?.emit('leaveRoom', joinedRoom);
  };

  const handleSendRoomMessage = (e) => {
    e.preventDefault();
    const text = roomMessageInput.trim();
    if (!text || !joinedRoom || !connected) return;
    demoSocketRef.current?.emit('sendRoomMessage', { room: joinedRoom, text });
    setRoomMessageInput('');
  };

  return (
    <main className="phase1-page">
      <section className="phase1-card">
        <header className="phase1-header">
          <div>
            <span className="phase1-badge">Namespace: /demo</span>
            <h1>Socket.io Fundamentals Demo</h1>
            <p className="phase1-subtitle">
              Open this page in two tabs to test emit/on, broadcast, rooms, and disconnect.
            </p>
          </div>
          <div className="demo-nav-row">
            <Link to="/login" className="btn btn-secondary">
              Back to Login
            </Link>
            <button
              type="button"
              className={`btn ${connected ? 'btn-danger' : 'btn-primary'}`}
              onClick={handleToggleConnection}
            >
              {connected ? 'Disconnect' : 'Connect'}
            </button>
          </div>
        </header>

        <div className="status-grid">
          <div className="status-box">
            <span className="status-label">Connection Status</span>
            <strong className={connected ? 'text-green' : 'text-red'}>
              <span className={`dot ${connected ? 'dot-green' : 'dot-red'}`} />
              {connected ? 'Connected' : 'Disconnected'}
            </strong>
          </div>
          <div className="status-box">
            <span className="status-label">Socket ID</span>
            <strong className="mono">{socketId || '—'}</strong>
          </div>
          <div className="status-box">
            <span className="status-label">Connected Clients</span>
            <strong>{connected ? onlineCount : 0}</strong>
          </div>
          <div className="status-box">
            <span className="status-label">Active Room</span>
            <strong>{joinedRoom || 'None'}</strong>
          </div>
        </div>

        {/* Emit & Broadcast */}
        <form className="emit-form" onSubmit={handleSendBroadcast}>
          <input
            type="text"
            value={messageInput}
            onChange={(e) => setMessageInput(e.target.value)}
            placeholder="Message to echo & broadcast to other tabs..."
            disabled={!connected}
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={!connected || !messageInput.trim()}
          >
            Emit / Broadcast
          </button>
        </form>

        {/* Rooms */}
        <div className="room-section">
          <div className="room-section-title">
            <span>Rooms Demo</span>
            <span className="status-label">
              {joinedRoom ? `Joined: #${joinedRoom}` : 'Not in a room'}
            </span>
          </div>
          <div className="room-controls">
            <input
              type="text"
              value={roomInput}
              onChange={(e) => setRoomInput(e.target.value)}
              placeholder="Room name (e.g. general)"
              disabled={!connected}
            />
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleJoinRoom}
              disabled={!connected || !roomInput.trim()}
            >
              Join Room
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleLeaveRoom}
              disabled={!connected || !joinedRoom}
            >
              Leave Room
            </button>
          </div>
          <form className="emit-form" style={{ marginBottom: 0 }} onSubmit={handleSendRoomMessage}>
            <input
              type="text"
              value={roomMessageInput}
              onChange={(e) => setRoomMessageInput(e.target.value)}
              placeholder={
                joinedRoom
                  ? `Message room "#${joinedRoom}" only...`
                  : 'Join a room first to send room messages'
              }
              disabled={!connected || !joinedRoom}
            />
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!connected || !joinedRoom || !roomMessageInput.trim()}
            >
              Send to Room
            </button>
          </form>
        </div>

        {/* Live Event Log */}
        <div className="log-panel">
          <div className="log-header">
            <h2>Live Event Log</h2>
            <button type="button" className="btn-link" onClick={() => setLogs([])}>
              Clear
            </button>
          </div>
          {logs.length === 0 ? (
            <p className="log-empty">Waiting for Socket.io events...</p>
          ) : (
            <ul className="log-list">
              {logs.map((entry) => (
                <li key={entry.id} className={`log-item log-${entry.type}`}>
                  <span className="log-tag">{entry.label}</span>
                  <span className="log-text">{entry.text}</span>
                  <span className="log-time">{entry.time}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </main>
  );
};

export default SocketDemo;
