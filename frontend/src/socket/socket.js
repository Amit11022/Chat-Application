import { io } from 'socket.io-client';

const SOCKET_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

/**
 * Shared Socket.io client instance.
 * `autoConnect: false` lets us connect explicitly (e.g., on demo start or after login)
 * and disconnect cleanly when needed.
 */
const socket = io(SOCKET_URL, {
  withCredentials: true,
  autoConnect: false,
});

export default socket;
