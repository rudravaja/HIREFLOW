import multer from 'multer';
import { env } from '../config/env.js';
import { sendError } from '../utils/apiResponse.js';

export const notFoundHandler = (req, res) => {
  return sendError(res, {
    statusCode: 404,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
};

export const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let errors = err.errors;

  if (err instanceof multer.MulterError) {
    statusCode = 400;
    if (err.code === 'LIMIT_FILE_SIZE') {
      const limitLabel = req.originalUrl?.startsWith('/api/intern-portal') ? '10 MB' : '5 MB';
      message = `File size exceeds the ${limitLabel} limit`;
    } else {
      message = err.message;
    }
  } else if (err.name === 'ValidationError') {
    statusCode = 400;
    message = 'Database validation failed';
    errors = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
  } else if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid ${err.path}: ${err.value}`;
  } else if (err.code === 11000) {
    statusCode = 409;
    const keys = Object.keys(err.keyPattern || {});
    if (keys.includes('email') && keys.includes('jobId')) {
      message = 'A candidate with this email has already applied for this job position';
    } else if (keys.length > 0) {
      message = `Duplicate value for ${keys.join(', ')}`;
    } else {
      message = 'Duplicate record already exists';
    }
  } else if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid token';
  } else if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Token expired';
  }

  if (!env.isProd && statusCode >= 500) {
    console.error('Server Error:', err);
  }

  return sendError(res, {
    statusCode,
    message: env.isProd && statusCode === 500 ? 'Internal server error' : message,
    errors: env.isProd && statusCode === 500 ? undefined : errors,
  });
};
