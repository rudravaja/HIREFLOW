import dotenv from 'dotenv';

dotenv.config();

const isProd = process.env.NODE_ENV === 'production';
const DEV_ACCESS_FALLBACK = 'hireflow_dev_access_secret_change_in_prod_32chars';
const DEV_REFRESH_FALLBACK = 'hireflow_dev_refresh_secret_change_in_prod_32chars';

const jwtAccessSecret = process.env.JWT_ACCESS_SECRET || (isProd ? '' : DEV_ACCESS_FALLBACK);
const jwtRefreshSecret = process.env.JWT_REFRESH_SECRET || (isProd ? '' : DEV_REFRESH_FALLBACK);

if (isProd) {
  if (!jwtAccessSecret || jwtAccessSecret === DEV_ACCESS_FALLBACK || jwtAccessSecret.length < 32) {
    throw new Error('FATAL: JWT_ACCESS_SECRET must be set to a strong secret (min 32 chars) in production.');
  }
  if (!jwtRefreshSecret || jwtRefreshSecret === DEV_REFRESH_FALLBACK || jwtRefreshSecret.length < 32) {
    throw new Error('FATAL: JWT_REFRESH_SECRET must be set to a strong secret (min 32 chars) in production.');
  }
}

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/hireflow',
  jwtAccessSecret,
  jwtRefreshSecret,
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || 'HireFlow <noreply@hireflow.local>',
  },
  emailVerification: {
    provider: (process.env.EMAIL_VERIFY_PROVIDER || '').toLowerCase(), // 'zerobounce' | 'abstract' | ''
    apiKey: process.env.EMAIL_VERIFY_API_KEY || '',
  },
  notificationCleanup: {
    enabled: process.env.NOTIFICATION_CLEANUP_ENABLED !== 'false',
    cron: process.env.NOTIFICATION_CLEANUP_CRON || '0 2 * * *',
    timezone: process.env.NOTIFICATION_CLEANUP_TIMEZONE || 'Asia/Kolkata',
    retentionDays: Math.max(1, Number(process.env.NOTIFICATION_RETENTION_DAYS) || 90),
    batchSize: Math.min(5000, Math.max(1, Number(process.env.NOTIFICATION_CLEANUP_BATCH_SIZE) || 500)),
  },
};
