import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Toaster } from 'react-hot-toast';
import Login from './components/Login';
import Register from './components/Register';
import Messenger from './components/Messenger';
import ProtectedRoute from './components/ProtectedRoute';
import SocketDemo from './components/SocketDemo';
import { checkAuthStatus } from './store/actions/authAction';

const THEME_STORAGE_KEY = 'chat-app-theme';

function App() {
  const dispatch = useDispatch();
  const { authenticate, checkingAuth } = useSelector((state) => state.auth);
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  // Apply persisted dark/light class to document.body and save changes to localStorage
  useEffect(() => {
    document.body.classList.toggle('dark-theme', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors (e.g., private browsing quota)
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Check if the browser already has a valid httpOnly auth cookie on app load
  useEffect(() => {
    dispatch(checkAuthStatus());
  }, [dispatch]);

  if (checkingAuth) {
    return (
      <main className="app-loader">
        <div className="spinner" aria-label="Loading" />
        <p>Checking session...</p>
      </main>
    );
  }

  return (
    <BrowserRouter>
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 3000,
        }}
      />
      <Routes>
        <Route
          path="/login"
          element={authenticate ? <Navigate to="/" replace /> : <Login />}
        />
        <Route
          path="/register"
          element={authenticate ? <Navigate to="/" replace /> : <Register />}
        />
        <Route path="/socket-demo" element={<SocketDemo />} />
        <Route
          path="/"
          element={
            <ProtectedRoute isAuthenticated={authenticate}>
              <Messenger theme={theme} onToggleTheme={toggleTheme} />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
