# Real-Time Chat Application (MERN + Socket.io)

A complete Messenger-style real-time chat application built with MongoDB, Express.js, React (Vite), Node.js, Redux Toolkit, and Socket.io.

## Features

- **Authentication**: Register (with avatar upload & live preview), Login (bcrypt + JWT in `httpOnly` cookie), session persistence across refreshes, protected routes, and Logout (clears cookie, emits Socket.io `logout`, resets Redux state).
- **3-Column Messenger UI**: Responsive layout with Left sidebar (profile, theme/logout controls, real-time friend search, Active Now row, friends list), Middle chat panel (header, scrollable messages, composer with emoji picker & image upload), and Right friend info panel (status pill, shared media gallery).
- **Messaging**: Text, emoji (`emoji-picker-react`), and image messages (uploaded via Multer) persisted in MongoDB with automatic scrolling.
- **Real-Time (Socket.io)**:
  - Active users list & green online indicators (`addUser`, `getUser`, `disconnect`, `logout`)
  - Instant message delivery (`sendMessage`, `getMessage`)
  - Last-message preview update & conversation reordering to the top
  - Notification chime (Web Audio API) & toast for messages from non-open chats
  - `Delivered` and `Seen` status synced with MongoDB and UI
  - Typing indicator (`typing`, `stopTyping`)
- **Dark / Light Theme**: Toggle persisted in `localStorage` via CSS variables and `body.dark-theme` (including Emoji Picker theme sync).

## Project Structure

```text
Chat Application/
├── backend/
│   ├── config/db.js                  # MongoDB connection (Mongoose)
│   ├── models/
│   │   ├── User.js                   # User schema
│   │   └── Message.js                # Message schema
│   ├── controllers/
│   │   ├── authController.js         # Register, login, me, logout
│   │   └── messengerController.js    # Friends, send/get messages, delivered/seen
│   ├── routes/
│   │   ├── authRoute.js
│   │   └── messengerRoute.js
│   ├── middleware/
│   │   ├── authMiddleware.js         # JWT cookie verification
│   │   └── uploadMiddleware.js       # Multer image upload helpers
│   ├── socket/socket.js              # Socket.io presence, chat, receipts, typing
│   ├── uploads/                      # Uploaded avatars & message images (gitignored)
│   ├── server.js                     # Express + HTTP + Socket.io entry point
│   ├── .env.example
│   └── package.json
└── frontend/
    ├── src/
    │   ├── api/axios.js              # Axios instance (withCredentials: true)
    │   ├── socket/socket.js          # Socket.io client instance
    │   ├── components/
    │   │   ├── Login.jsx
    │   │   ├── Register.jsx
    │   │   ├── ProtectedRoute.jsx
    │   │   ├── Messenger.jsx
    │   │   ├── ActiveFriend.jsx
    │   │   ├── Friends.jsx
    │   │   ├── RightSide.jsx
    │   │   ├── Message.jsx
    │   │   ├── MessageSend.jsx
    │   │   └── FriendInfo.jsx
    │   ├── store/
    │   │   ├── store.js
    │   │   ├── reducers/ (authReducer.js, messengerReducer.js)
    │   │   └── actions/  (authAction.js, messengerAction.js)
    │   ├── utils/ (auth.js, notificationSound.js)
    │   ├── styles/ (main.css, auth.css, messenger.css)
    │   ├── App.jsx
    │   └── main.jsx
    ├── .env.example
    ├── index.html
    ├── vite.config.js
    └── package.json
```

## Prerequisites

- **Node.js** v18+
- **MongoDB** running locally (`mongodb://127.0.0.1:27017`) or a **MongoDB Atlas** connection URI

## Environment Variables

### Backend (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` and set your values:

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/chat-app
JWT_SECRET=replace_with_a_long_random_secret_key
CLIENT_URL=http://localhost:5173
```

### Frontend (`frontend/.env`)

Copy `frontend/.env.example` to `frontend/.env`:

```env
VITE_API_URL=http://localhost:5000
```

## Installation & Run Commands

### 1. Start the Backend

```bash
cd backend
npm install
npm run dev
```

The backend runs on `http://localhost:5000` (health check: `GET /api/health`).

### 2. Start the Frontend

In a separate terminal:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

For a production build of the frontend:

```bash
cd frontend
npm run build
```

## API Endpoints

| Method | Endpoint | Auth | Description |
| ------ | -------- | ---- | ----------- |
| `GET` | `/api/health` | Public | Server & MongoDB status check |
| `POST` | `/api/messenger/user-register` | Public | Register user (`multipart/form-data` with `image`) |
| `POST` | `/api/messenger/user-login` | Public | Login & set `httpOnly` JWT cookie |
| `POST` | `/api/messenger/user-logout` | Public | Clear `httpOnly` JWT cookie |
| `GET` | `/api/messenger/me` | Protected | Restore authenticated session on refresh |
| `GET` | `/api/messenger/get-friends` | Protected | Get all users except me with last message |
| `POST` | `/api/messenger/send-message` | Protected | Save text, emoji, or image message |
| `GET` | `/api/messenger/get-message/:friendId` | Protected | Fetch conversation with a friend |
| `POST` | `/api/messenger/delivered-message` | Protected | Mark received message as `delivered` |
| `POST` | `/api/messenger/seen-message` | Protected | Mark message or conversation as `seen` |

## Socket.io Events

| Client → Server | Server → Client | Purpose |
| --------------- | --------------- | ------- |
| `addUser` | `getUser` | Register online user & broadcast active list |
| `sendMessage` | `getMessage` | Forward saved message to receiver |
| `messageDelivered` | `messageDeliveredResponse` | Notify sender that message was delivered |
| `seen` | `seenSuccess` | Notify sender that message(s) were seen |
| `typing` / `stopTyping` | `typingGet` / `stopTypingGet` | Real-time typing indicator |
| `logout` | `getUser` | Remove logged-out user from active list |
| `disconnect` | `getUser` | Remove disconnected user from active list |
