const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

/**
 * Create a multer uploader storing images inside `backend/uploads/<subfolder>`.
 */
const createImageUpload = (subfolder) => {
  const uploadDir = path.join(__dirname, '..', 'uploads', subfolder);
  fs.mkdirSync(uploadDir, { recursive: true });

  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.png';
      const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
      cb(null, uniqueName);
    },
  });

  const fileFilter = (req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      const error = new Error('Only JPG, PNG, WEBP, or GIF images are allowed.');
      error.status = 400;
      return cb(error, false);
    }
    return cb(null, true);
  };

  return multer({
    storage,
    fileFilter,
    limits: { fileSize: MAX_FILE_SIZE },
  });
};

/**
 * Wrap single-file multer middleware so upload errors return clean JSON 400 responses.
 */
const handleSingleImageUpload = (subfolder, fieldName = 'image') => {
  const upload = createImageUpload(subfolder).single(fieldName);

  return (req, res, next) => {
    upload(req, res, (err) => {
      if (!err) return next();

      if (err instanceof multer.MulterError) {
        const message =
          err.code === 'LIMIT_FILE_SIZE'
            ? 'Image file must be smaller than 5 MB.'
            : err.message;
        return res.status(400).json({ success: false, message });
      }

      return res.status(err.status || 400).json({
        success: false,
        message: err.message || 'Image upload failed.',
      });
    });
  };
};

/**
 * Safely remove an uploaded file if validation or database save fails afterward.
 */
const removeUploadedFile = (filePath) => {
  if (!filePath) return;
  fs.promises.unlink(filePath).catch(() => {});
};

module.exports = {
  handleSingleImageUpload,
  removeUploadedFile,
};
