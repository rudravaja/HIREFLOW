import multer from 'multer';
import { AppError } from '../utils/AppError.js';

const MAX_RESUME_SIZE = 5 * 1024 * 1024; // 5 MB

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const isPdfMime = file.mimetype === 'application/pdf';
  const isPdfExt = file.originalname.toLowerCase().endsWith('.pdf');
  if (!isPdfMime || !isPdfExt) {
    return cb(new AppError('Only PDF files are allowed for resumes', 400), false);
  }
  return cb(null, true);
};

export const uploadResume = multer({
  storage,
  limits: {
    fileSize: MAX_RESUME_SIZE,
    files: 1,
  },
  fileFilter,
});

const MAX_AVATAR_SIZE = 2 * 1024 * 1024; // 2 MB
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const avatarFilter = (req, file, cb) => {
  if (!ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
    return cb(new AppError('Only PNG, JPG, or WEBP images are allowed for profile pictures', 400), false);
  }
  return cb(null, true);
};

export const uploadAvatar = multer({
  storage,
  limits: {
    fileSize: MAX_AVATAR_SIZE,
    files: 1,
  },
  fileFilter: avatarFilter,
});
