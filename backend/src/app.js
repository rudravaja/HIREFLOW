import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { authenticate, authorize, requirePortal } from './middleware/auth.js';

import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import departmentRoutes from './routes/departmentRoutes.js';
import jobRoutes from './routes/jobRoutes.js';
import candidateRoutes from './routes/candidateRoutes.js';
import interviewRoutes from './routes/interviewRoutes.js';
import feedbackRoutes from './routes/feedbackRoutes.js';
import internshipRoutes from './routes/internshipRoutes.js';
import internshipPositionRoutes from './routes/internshipPositionRoutes.js';
import employeeRoutes from './routes/employeeRoutes.js';
import onboardingRoutes from './routes/onboardingRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import activityLogRoutes from './routes/activityLogRoutes.js';
import settingRoutes from './routes/settingRoutes.js';
import publicRoutes from './routes/publicRoutes.js';
import emailVerificationRoutes from './routes/emailVerificationRoutes.js';
import internPortalRoutes from './routes/internPortalRoutes.js';

const app = express();

app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

app.use(
  cors({
    origin: env.clientUrl.split(',').map((o) => o.trim()),
    credentials: true,
  })
);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());
app.use(morgan(env.isProd ? 'combined' : 'dev'));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many login attempts. Please try again later.' },
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
});

const publicApplyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many applications submitted from this IP. Please try again later.',
  },
});

app.use('/api/auth/login', authLimiter);
app.use('/api/public/apply', publicApplyLimiter);
app.use('/api', apiLimiter);

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'HireFlow API is healthy',
    timestamp: new Date().toISOString(),
  });
});

const mainPortalOnly = [authenticate, requirePortal('main'), authorize('admin', 'recruiter', 'interviewer')];

app.use('/api/auth', authRoutes);
app.use('/api/users', ...mainPortalOnly, userRoutes);
app.use('/api/departments', ...mainPortalOnly, departmentRoutes);
app.use('/api/jobs', ...mainPortalOnly, jobRoutes);
app.use('/api/candidates', ...mainPortalOnly, candidateRoutes);
app.use('/api/interviews', ...mainPortalOnly, interviewRoutes);
app.use('/api/feedback', ...mainPortalOnly, feedbackRoutes);
app.use('/api/internships', ...mainPortalOnly, internshipRoutes);
app.use('/api/internship-positions', ...mainPortalOnly, internshipPositionRoutes);
app.use('/api/employees', ...mainPortalOnly, employeeRoutes);
app.use('/api/onboardings', ...mainPortalOnly, onboardingRoutes);
app.use('/api/dashboard', ...mainPortalOnly, dashboardRoutes);
app.use('/api/reports', ...mainPortalOnly, reportRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/activity-logs', ...mainPortalOnly, activityLogRoutes);
app.use('/api/settings', ...mainPortalOnly, settingRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/email-verification', emailVerificationRoutes);
app.use('/api/intern-portal', internPortalRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
