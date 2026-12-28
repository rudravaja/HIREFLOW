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

const MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024; // 10 MB
const ALLOWED_ATTACHMENT_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'text/plain',
  'text/csv',
  'application/zip',
  'application/x-zip-compressed',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

const ALLOWED_ATTACHMENT_EXTS = new Set([
  '.pdf',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.txt',
  '.csv',
  '.zip',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  '.xls',
  '.xlsx',
]);

const attachmentFilter = (req, file, cb) => {
  const lowerName = String(file.originalname || '').toLowerCase();
  const ext = lowerName.includes('.') ? lowerName.slice(lowerName.lastIndexOf('.')) : '';
  const mimeOk = ALLOWED_ATTACHMENT_MIMES.has(file.mimetype);
  const extOk = ALLOWED_ATTACHMENT_EXTS.has(ext);
  if (!mimeOk && !(file.mimetype === 'application/octet-stream' && extOk)) {
    return cb(
      new AppError(
        'Allowed file types: PDF, PNG, JPG, WEBP, GIF, DOC/DOCX, PPT/PPTX, XLS/XLSX, CSV, TXT, or ZIP',
        400
      ),
      false
    );
  }
  return cb(null, true);
};

export const uploadAttachments = multer({
  storage,
  limits: {
    fileSize: MAX_ATTACHMENT_SIZE,
    files: 5,
  },
  fileFilter: attachmentFilter,
});
