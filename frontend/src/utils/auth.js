const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

/**
 * Decode the JSON payload from a JWT token string without verifying its signature.
 * Signature verification is always performed on the backend.
 */
export const decodeToken = (token) => {
  try {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;

    // Convert base64url to standard base64 with proper padding
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const decoded = atob(padded);

    return JSON.parse(decoded);
  } catch {
    return null;
  }
};

/**
 * Resolve a stored relative image path (e.g. "/uploads/avatars/...") to a full URL.
 */
export const getImageUrl = (imagePath) => {
  if (!imagePath) return '';
  if (
    imagePath.startsWith('http://') ||
    imagePath.startsWith('https://') ||
    imagePath.startsWith('blob:') ||
    imagePath.startsWith('data:')
  ) {
    return imagePath;
  }
  return `${API_URL}${imagePath}`;
};
