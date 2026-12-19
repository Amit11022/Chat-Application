import { configureStore } from '@reduxjs/toolkit';
import authReducer from './reducers/authReducer';
import messengerReducer from './reducers/messengerReducer';

const store = configureStore({
  reducer: {
    auth: authReducer,
    messenger: messengerReducer,
  },
});

export default store;
