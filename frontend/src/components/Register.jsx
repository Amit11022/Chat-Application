import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import {
  FaComments,
  FaUser,
  FaEnvelope,
  FaLock,
  FaEye,
  FaEyeSlash,
  FaCamera,
  FaUserCircle,
} from 'react-icons/fa';
import { userRegister } from '../store/actions/authAction';
import { clearAuthMessages } from '../store/reducers/authReducer';
import '../styles/auth.css';

const Register = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { loading, authenticate, error, successMessage } = useSelector(
    (state) => state.auth
  );

  const [formData, setFormData] = useState({
    userName: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errors, setErrors] = useState({});

  // Revoke object URL when preview changes or component unmounts to prevent memory leaks
  useEffect(() => {
    return () => {
      if (imagePreview) {
        URL.revokeObjectURL(imagePreview);
      }
    };
  }, [imagePreview]);

  // Show toast feedback for register success/error and redirect home on success
  useEffect(() => {
    if (successMessage) {
      toast.success(successMessage);
      dispatch(clearAuthMessages());
    }
    if (error) {
      toast.error(error);
      dispatch(clearAuthMessages());
    }
    if (authenticate) {
      navigate('/', { replace: true });
    }
  }, [successMessage, error, authenticate, dispatch, navigate]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      toast.error('Please select a JPG, PNG, WEBP, or GIF image.');
      e.target.value = '';
      return;
    }

    const maxSizeBytes = 5 * 1024 * 1024; // 5 MB
    if (file.size > maxSizeBytes) {
      toast.error('Profile image must be smaller than 5 MB.');
      e.target.value = '';
      return;
    }

    if (imagePreview) {
      URL.revokeObjectURL(imagePreview);
    }

    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    if (errors.image) {
      setErrors((prev) => ({ ...prev, image: '' }));
    }
  };

  const handleRemoveImage = () => {
    if (imagePreview) {
      URL.revokeObjectURL(imagePreview);
    }
    setImageFile(null);
    setImagePreview('');
  };

  const validate = () => {
    const nextErrors = {};
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!formData.userName.trim()) {
      nextErrors.userName = 'Username is required.';
    } else if (formData.userName.trim().length < 2) {
      nextErrors.userName = 'Username must be at least 2 characters.';
    }

    if (!formData.email.trim()) {
      nextErrors.email = 'Email is required.';
    } else if (!emailRegex.test(formData.email.trim())) {
      nextErrors.email = 'Enter a valid email address.';
    }

    if (!formData.password) {
      nextErrors.password = 'Password is required.';
    } else if (formData.password.length < 6) {
      nextErrors.password = 'Password must be at least 6 characters.';
    }

    if (!formData.confirmPassword) {
      nextErrors.confirmPassword = 'Please confirm your password.';
    } else if (formData.password !== formData.confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }

    if (!imageFile) {
      nextErrors.image = 'Please upload a profile image.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validate()) return;

    const payload = new FormData();
    payload.append('userName', formData.userName.trim());
    payload.append('email', formData.email.trim().toLowerCase());
    payload.append('password', formData.password);
    payload.append('confirmPassword', formData.confirmPassword);
    payload.append('image', imageFile);

    dispatch(userRegister(payload));
  };

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="register-heading">
        <header className="auth-header">
          <div className="auth-logo" aria-hidden="true">
            <FaComments />
          </div>
          <h1 id="register-heading">Create your account</h1>
          <p>Join and start messaging your friends instantly</p>
        </header>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label htmlFor="register-username">Username</label>
            <div className="input-wrapper">
              <span className="input-icon" aria-hidden="true">
                <FaUser />
              </span>
              <input
                id="register-username"
                name="userName"
                type="text"
                className="form-control"
                placeholder="Choose a username"
                autoComplete="username"
                value={formData.userName}
                onChange={handleChange}
              />
            </div>
            {errors.userName && (
              <span className="form-error-text">{errors.userName}</span>
            )}
          </div>

          <div className="form-group">
            <label htmlFor="register-email">Email</label>
            <div className="input-wrapper">
              <span className="input-icon" aria-hidden="true">
                <FaEnvelope />
              </span>
              <input
                id="register-email"
                name="email"
                type="email"
                className="form-control"
                placeholder="you@example.com"
                autoComplete="email"
                value={formData.email}
                onChange={handleChange}
              />
            </div>
            {errors.email && <span className="form-error-text">{errors.email}</span>}
          </div>

          <div className="form-group">
            <label htmlFor="register-password">Password</label>
            <div className="input-wrapper">
              <span className="input-icon" aria-hidden="true">
                <FaLock />
              </span>
              <input
                id="register-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                className="form-control has-toggle"
                placeholder="At least 6 characters"
                autoComplete="new-password"
                value={formData.password}
                onChange={handleChange}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <FaEyeSlash /> : <FaEye />}
              </button>
            </div>
            {errors.password && (
              <span className="form-error-text">{errors.password}</span>
            )}
          </div>

          <div className="form-group">
            <label htmlFor="register-confirm-password">Confirm Password</label>
            <div className="input-wrapper">
              <span className="input-icon" aria-hidden="true">
                <FaLock />
              </span>
              <input
                id="register-confirm-password"
                name="confirmPassword"
                type={showConfirmPassword ? 'text' : 'password'}
                className="form-control has-toggle"
                placeholder="Re-enter your password"
                autoComplete="new-password"
                value={formData.confirmPassword}
                onChange={handleChange}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={
                  showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                }
              >
                {showConfirmPassword ? <FaEyeSlash /> : <FaEye />}
              </button>
            </div>
            {errors.confirmPassword && (
              <span className="form-error-text">{errors.confirmPassword}</span>
            )}
          </div>

          <div className="form-group">
            <label htmlFor="register-image">Profile Image</label>
            <div className="avatar-upload-section">
              <div className="avatar-preview">
                {imagePreview ? (
                  <img src={imagePreview} alt="Profile preview" />
                ) : (
                  <FaUserCircle aria-hidden="true" />
                )}
              </div>
              <div className="avatar-upload-controls">
                <div className="avatar-upload-actions">
                  <label htmlFor="register-image" className="btn-upload">
                    <FaCamera aria-hidden="true" />
                    {imageFile ? 'Change Image' : 'Select Image'}
                  </label>
                  {imageFile && (
                    <button
                      type="button"
                      className="btn-remove-image"
                      onClick={handleRemoveImage}
                    >
                      Remove
                    </button>
                  )}
                </div>
                <input
                  id="register-image"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="file-input-hidden"
                  onChange={handleImageChange}
                />
                <span className="upload-hint">
                  {imageFile ? imageFile.name : 'JPG, PNG, WEBP, or GIF (max 5 MB)'}
                </span>
              </div>
            </div>
            {errors.image && <span className="form-error-text">{errors.image}</span>}
          </div>

          <button type="submit" className="btn-submit" disabled={loading}>
            {loading ? 'Creating account...' : 'Register'}
          </button>
        </form>

        <p className="auth-footer">
          Already have an account? <Link to="/login">Login</Link>
        </p>
      </section>
    </main>
  );
};

export default Register;
