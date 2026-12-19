import axios from 'axios';

// Shared Axios instance configured with credentials for httpOnly JWT cookies
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000',
  withCredentials: true,
});

export default api;
