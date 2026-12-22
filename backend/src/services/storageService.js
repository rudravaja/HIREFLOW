import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { cloudinary, isCloudinaryConfigured } from '../config/cloudinary.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const LOCAL_RESUMES_DIR = path.resolve(__dirname, '../../uploads/resumes');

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

export const deleteResumeFile = async (publicId) => {
  if (!publicId) return;
  if (isCloudinaryConfigured && publicId.includes('/')) {
    await cloudinary.uploader.destroy(publicId, { resource_type: 'raw' }).catch(() => {});
  } else {
    const localPath = getLocalResumePath(publicId);
    await fs.unlink(localPath).catch(() => {});
  }
};
