import api from '../../api/axios';
import socket from '../../socket/socket';
import { decodeToken } from '../../utils/auth';
import {
  registerRequest,
  registerSuccess,
  registerFail,
  loginRequest,
  loginSuccess,
  loginFail,
  checkAuthSuccess,
  checkAuthFail,
  logoutSuccess,
} from '../reducers/authReducer';
import { resetMessengerState } from '../reducers/messengerReducer';

/**
 * Register a new user via multipart/form-data.
 * Stores decoded JWT payload in Redux state `myInfo`.
 */
export const userRegister = (formData) => async (dispatch) => {
  dispatch(registerRequest());

  try {
    const { data } = await api.post('/api/messenger/user-register', formData);
    const decodedUser = decodeToken(data.token) || data.user;

    dispatch(
      registerSuccess({
        message: data.message,
        myInfo: decodedUser,
      })
    );
  } catch (error) {
    const message =
      error.response?.data?.message || error.message || 'Registration failed.';
    dispatch(registerFail(message));
  }
};

/**
 * Log in an existing user with email and password.
 * Stores decoded JWT payload in Redux state `myInfo`.
 */
export const userLogin = (credentials) => async (dispatch) => {
  dispatch(loginRequest());

  try {
    const { data } = await api.post('/api/messenger/user-login', credentials);
    const decodedUser = decodeToken(data.token) || data.user;

    dispatch(
      loginSuccess({
        message: data.message,
        myInfo: decodedUser,
      })
    );
  } catch (error) {
    const message =
      error.response?.data?.message || error.message || 'Login failed.';
    dispatch(loginFail(message));
  }
};

/**
 * Verify the httpOnly JWT cookie on app load so refreshes keep the user signed in.
 */
export const checkAuthStatus = () => async (dispatch) => {
  try {
    const { data } = await api.get('/api/messenger/me');
    dispatch(checkAuthSuccess(data.user));
  } catch {
    dispatch(checkAuthFail());
  }
};

/**
 * Log out the current user:
 * 1. Clears the httpOnly cookie on the backend
 * 2. Emits Socket.io "logout" so the user disappears from active lists
 * 3. Clears auth + messenger Redux state
 */
export const userLogout = (userId) => async (dispatch) => {
  try {
    await api.post('/api/messenger/user-logout');
  } catch (error) {
    console.error('userLogout error:', error.message);
  } finally {
    if (socket.connected) {
      socket.emit('logout', userId);
      socket.disconnect();
    }
    dispatch(logoutSuccess());
    dispatch(resetMessengerState());
  }
};
