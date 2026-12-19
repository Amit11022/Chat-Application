import { Navigate } from 'react-router-dom';

/**
 * Route guard for protected pages (e.g., Messenger at "/").
 * In Phase 2, authentication defaults to false until Redux auth state is connected in Phase 3/4.
 */
const ProtectedRoute = ({ isAuthenticated = false, children }) => {
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return children;
};

export default ProtectedRoute;
