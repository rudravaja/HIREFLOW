import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { cloudinary, isCloudinaryConfigured } from '../config/cloudinary.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const LOCAL_RESUMES_DIR = path.resolve(__dirname, '../../uploads/resumes');
const LOCAL_AVATARS_DIR = path.resolve(__dirname, '../../uploads/avatars');
const LOCAL_ATTACHMENTS_DIR = path.resolve(__dirname, '../../uploads/attachments');

export const saveLocalResumeFile = async (file) => {
  if (!file) return null;
  await fs.mkdir(LOCAL_RESUMES_DIR, { recursive: true });
  const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.pdf`;
  const filePath = path.join(LOCAL_RESUMES_DIR, uniqueName);
  await fs.writeFile(filePath, file.buffer);

  return {
    url: `/api/candidates/resume-file/${uniqueName}`,
    publicId: uniqueName,
    originalName: file.originalname,
    storageType: 'local',
    filePath,
  };
};

export const removeLocalResumeFile = async (filePath) => {
  if (!filePath) return;
  try {
    await fs.unlink(filePath);
  } catch {
    // Ignore missing/already-removed temp files
  }
};

export const uploadResumeFile = async (file) => {
  if (!file) return null;

  if (isCloudinaryConfigured) {
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: 'hireflow/resumes',
          resource_type: 'raw',
          format: 'pdf',
        },
        (error, res) => {
          if (error) reject(error);
          else resolve(res);
        }
      );
      stream.end(file.buffer);
    });

    return {
      url: result.secure_url,
      publicId: result.public_id,
      originalName: file.originalname,
      storageType: 'cloudinary',
    };
  }

  await fs.mkdir(LOCAL_RESUMES_DIR, { recursive: true });
  const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.pdf`;
  const filePath = path.join(LOCAL_RESUMES_DIR, uniqueName);
  await fs.writeFile(filePath, file.buffer);

  return {
    url: `/api/candidates/resume-file/${uniqueName}`,
    publicId: uniqueName,
    originalName: file.originalname,
    storageType: 'local',
  };
};

export const getLocalResumePath = (fileName) => {
  const safeName = path.basename(fileName);
  return path.join(LOCAL_RESUMES_DIR, safeName);
};

export const getSignedResumeUrl = (publicId, fallbackUrl, expiresInSeconds = 7 * 24 * 60 * 60) => {
  if (isCloudinaryConfigured && publicId) {
    return cloudinary.utils.private_download_url(publicId, '', {
      resource_type: 'raw',
      type: 'upload',
      expires_at: Math.floor(Date.now() / 1000) + expiresInSeconds,
    });
  }
  return fallbackUrl || '';
};

export const fetchCloudinaryResumeBuffer = async (publicId, fallbackUrl) => {
  const candidates = [];
  if (isCloudinaryConfigured && publicId) {
    candidates.push(
      cloudinary.utils.private_download_url(publicId, '', {
        resource_type: 'raw',
        type: 'upload',
      })
    );
    if (publicId.toLowerCase().endsWith('.pdf')) {
      candidates.push(
        cloudinary.utils.private_download_url(publicId.replace(/\.pdf$/i, ''), 'pdf', {
          resource_type: 'raw',
          type: 'upload',
        })
      );
    }
  }
  if (fallbackUrl) {
    candidates.push(fallbackUrl);
  }

  for (const url of candidates) {
    try {
      const response = await fetch(url);
      if (response.ok) {
        const arrayBuf = await response.arrayBuffer();
        return Buffer.from(arrayBuf);
      }
    } catch {
      // Try next candidate URL
    }
  }
  return null;
};

export const deleteResumeFile = async (publicId) => {
  if (!publicId) return;
  if (isCloudinaryConfigured && publicId.includes('/')) {
    await cloudinary.uploader.destroy(publicId, { resource_type: 'raw' }).catch(() => { });
  } else {
    const localPath = getLocalResumePath(publicId);
    await fs.unlink(localPath).catch(() => { });
  }
};

export const saveLocalAvatarFile = async (file) => {
  if (!file) return null;
  await fs.mkdir(LOCAL_AVATARS_DIR, { recursive: true });
  const ext = file.mimetype === 'image/png' ? 'png' : file.mimetype === 'image/webp' ? 'webp' : 'jpg';
  const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
  const filePath = path.join(LOCAL_AVATARS_DIR, uniqueName);
  await fs.writeFile(filePath, file.buffer);

  return {
    url: `/api/auth/avatar-file/${uniqueName}`,
    publicId: uniqueName,
    filePath,
  };
};

export const removeLocalFile = async (filePath) => {
  if (!filePath) return;
  try {
    await fs.unlink(filePath);
  } catch {
    // Ignore missing/already-removed temp files
  }
};

export const uploadAvatarFile = async (file) => {
  if (!file) return null;

  if (isCloudinaryConfigured) {
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: 'hireflow/avatars',
          resource_type: 'image',
        },
        (error, res) => {
          if (error) reject(error);
          else resolve(res);
        }
      );
      stream.end(file.buffer);
    });

    return {
      url: result.secure_url,
      publicId: result.public_id,
    };
  }

  await fs.mkdir(LOCAL_AVATARS_DIR, { recursive: true });
  const ext = file.mimetype === 'image/png' ? 'png' : file.mimetype === 'image/webp' ? 'webp' : 'jpg';
  const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
  const filePath = path.join(LOCAL_AVATARS_DIR, uniqueName);
  await fs.writeFile(filePath, file.buffer);

  return {
    url: `/api/auth/avatar-file/${uniqueName}`,
    publicId: uniqueName,
  };
};

export const getLocalAvatarPath = (fileName) => {
  const safeName = path.basename(fileName);
  return path.join(LOCAL_AVATARS_DIR, safeName);
};

export const deleteAvatarFile = async (publicId) => {
  if (!publicId) return;
  if (isCloudinaryConfigured && publicId.includes('/')) {
    await cloudinary.uploader.destroy(publicId, { resource_type: 'image' }).catch(() => { });
  } else {
    const localPath = getLocalAvatarPath(publicId);
    await fs.unlink(localPath).catch(() => { });
  }
};

export const uploadAttachmentFile = async (file) => {
  if (!file) return null;

  if (isCloudinaryConfigured) {
    const isImg = file.mimetype.startsWith('image/');
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: 'hireflow/attachments',
          resource_type: isImg ? 'image' : 'raw',
        },
        (error, res) => {
          if (error) reject(error);
          else resolve(res);
        }
      );
      stream.end(file.buffer);
    });

    return {
      name: file.originalname,
      url: result.secure_url,
      publicId: result.public_id,
      mimeType: file.mimetype,
      size: file.size || 0,
    };
  }

  await fs.mkdir(LOCAL_ATTACHMENTS_DIR, { recursive: true });
  const ext = path.extname(file.originalname || '').slice(0, 10) || '.bin';
  const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  const filePath = path.join(LOCAL_ATTACHMENTS_DIR, uniqueName);
  await fs.writeFile(filePath, file.buffer);

  return {
    name: file.originalname,
    url: `/api/intern-portal/attachments/${uniqueName}`,
    publicId: uniqueName,
    mimeType: file.mimetype,
    size: file.size || 0,
  };
};

export const getLocalAttachmentPath = (fileName) => {
  const safeName = path.basename(fileName);
  return path.join(LOCAL_ATTACHMENTS_DIR, safeName);
};
