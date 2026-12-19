import api from '../../api/axios';
import {
  friendsRequest,
  friendsSuccess,
  friendsFail,
  messagesRequest,
  messagesSuccess,
  messagesFail,
  sendMessageRequest,
  sendMessageSuccess,
  sendMessageFail,
} from '../reducers/messengerReducer';

/**
 * Fetch all registered users (except the logged-in user) along with each last message.
 */
export const getFriends = () => async (dispatch) => {
  dispatch(friendsRequest());
  try {
    const { data } = await api.get('/api/messenger/get-friends');
    dispatch(friendsSuccess(data.friends || []));
  } catch (error) {
    const message =
      error.response?.data?.message || error.message || 'Failed to load friends.';
    dispatch(friendsFail(message));
  }
};

/**
 * Fetch the full conversation history with a specific friend.
 */
export const getMessages = (friendId) => async (dispatch) => {
  dispatch(messagesRequest());
  try {
    const { data } = await api.get(`/api/messenger/get-message/${friendId}`);
    dispatch(messagesSuccess(data.messages || []));
  } catch (error) {
    const message =
      error.response?.data?.message || error.message || 'Failed to load messages.';
    dispatch(messagesFail(message));
  }
};

/**
 * Send a text, emoji, or image message.
 * Uses multipart/form-data when an image file is attached, otherwise sends JSON.
 */
export const sendMessage = ({ receiverId, text, imageFile }) => async (dispatch) => {
  dispatch(sendMessageRequest());
  try {
    let response;
    if (imageFile) {
      const formData = new FormData();
      formData.append('receiverId', receiverId);
      if (text) formData.append('text', text);
      formData.append('image', imageFile);
      response = await api.post('/api/messenger/send-message', formData);
    } else {
      response = await api.post('/api/messenger/send-message', {
        receiverId,
        text,
      });
    }

    dispatch(sendMessageSuccess(response.data.message));
    return response.data.message;
  } catch (error) {
    const message =
      error.response?.data?.message || error.message || 'Failed to send message.';
    dispatch(sendMessageFail(message));
    return null;
  }
};

/**
 * Persist "delivered" status for a newly received message.
 */
export const markMessageDelivered = async (messageId) => {
  try {
    const { data } = await api.post('/api/messenger/delivered-message', {
      messageId,
    });
    return data.message;
  } catch (error) {
    console.error('markMessageDelivered error:', error.message);
    return null;
  }
};

/**
 * Persist "seen" status for either a single message or an entire conversation.
 */
export const markMessagesSeen = async ({ messageId, friendId }) => {
  try {
    const { data } = await api.post('/api/messenger/seen-message', {
      messageId,
      friendId,
    });
    return data;
  } catch (error) {
    console.error('markMessagesSeen error:', error.message);
    return null;
  }
};
