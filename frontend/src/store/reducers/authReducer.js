import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  loading: false,
  checkingAuth: true, // Prevents flashing /login while verifying cookie on app load
  authenticate: false,
  error: '',
  successMessage: '',
  myInfo: null,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    registerRequest: (state) => {
      state.loading = true;
      state.error = '';
      state.successMessage = '';
    },
    registerSuccess: (state, action) => {
      state.loading = false;
      state.checkingAuth = false;
      state.authenticate = true;
      state.error = '';
      state.successMessage = action.payload.message || 'Registration successful!';
      state.myInfo = action.payload.myInfo;
    },
    registerFail: (state, action) => {
      state.loading = false;
      state.authenticate = false;
      state.error = action.payload || 'Registration failed.';
      state.successMessage = '';
      state.myInfo = null;
    },
    loginRequest: (state) => {
      state.loading = true;
      state.error = '';
      state.successMessage = '';
    },
    loginSuccess: (state, action) => {
      state.loading = false;
      state.checkingAuth = false;
      state.authenticate = true;
      state.error = '';
      state.successMessage = action.payload.message || 'Login successful!';
      state.myInfo = action.payload.myInfo;
    },
    loginFail: (state, action) => {
      state.loading = false;
      state.authenticate = false;
      state.error = action.payload || 'Login failed.';
      state.successMessage = '';
      state.myInfo = null;
    },
    checkAuthSuccess: (state, action) => {
      state.checkingAuth = false;
      state.authenticate = true;
      state.myInfo = action.payload;
    },
    checkAuthFail: (state) => {
      state.checkingAuth = false;
      state.authenticate = false;
      state.myInfo = null;
    },
    clearAuthMessages: (state) => {
      state.error = '';
      state.successMessage = '';
    },
    logoutSuccess: (state) => {
      state.loading = false;
      state.checkingAuth = false;
      state.authenticate = false;
      state.error = '';
      state.successMessage = '';
      state.myInfo = null;
    },
  },
});

export const {
  registerRequest,
  registerSuccess,
  registerFail,
  loginRequest,
  loginSuccess,
  loginFail,
  checkAuthSuccess,
  checkAuthFail,
  clearAuthMessages,
  logoutSuccess,
} = authSlice.actions;

export default authSlice.reducer;
