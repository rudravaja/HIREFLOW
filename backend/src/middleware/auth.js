import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const PORTAL_COOKIES = {
  main: {
    access: 'mainAccessToken',
    refresh: 'mainRefreshToken',
  },
  intern_portal: {
    access: 'internAccessToken',
    refresh: 'internRefreshToken',
  },
};

export const ROLE_COOKIES = {
  admin: {
    access: 'adminAccessToken',
    refresh: 'adminRefreshToken',
  },
  recruiter: {
    access: 'recruiterAccessToken',
    refresh: 'recruiterRefreshToken',
  },
  interviewer: {
    access: 'interviewerAccessToken',
    refresh: 'interviewerRefreshToken',
  },
  guide: {
    access: 'guideAccessToken',
    refresh: 'guideRefreshToken',
  },
  mentor: {
    access: 'mentorAccessToken',
    refresh: 'mentorRefreshToken',
  },
  intern: {
    access: 'internAccessToken',
    refresh: 'internRefreshToken',
  },
};

const MAIN_ROLE_SET = new Set(['admin', 'recruiter', 'interviewer']);
const INTERN_ROLE_SET = new Set(['guide', 'mentor', 'intern']);

export const getCookieNames = (portal = 'main', portalRole = null) => {
  const normalized = normalizePortal(portal);
  if (normalized === 'intern_portal' && portalRole && INTERN_ROLE_SET.has(portalRole)) {
    return ROLE_COOKIES[portalRole];
  }
  if (normalized === 'main' && portalRole && MAIN_ROLE_SET.has(portalRole)) {
    return ROLE_COOKIES[portalRole];
  }
  return PORTAL_COOKIES[normalized];
};

export const resolveRequestPortalRole = (req) => {
  const raw =
    req.headers?.['x-hireflow-role'] ||
    req.body?.portalRole ||
    req.body?.mainRole ||
    req.query?.portalRole ||
    '';
  const role = String(raw).trim().toLowerCase();
  if (ROLE_COOKIES[role]) {
    return role;
  }
  return null;
};

export const getUserRoles = (user) => {
  if (!user) return [];
  const list = Array.isArray(user.roles) && user.roles.length > 0 ? user.roles : [];
  const merged = user.role ? [user.role, ...list] : [...list];
  return Array.from(new Set(merged.filter(Boolean)));
};

export const normalizePortal = (portal) =>
  portal === 'intern_portal' ? 'intern_portal' : 'main';

export const parseDurationToMs = (value, fallbackMs) => {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return value * 1000;
  }
  const str = String(value || '').trim();
  const match = str.match(/^(\d+(?:\.\d+)?)\s*(ms|s|m|h|d|w)?$/i);
  if (!match) return fallbackMs;
  const amount = Number(match[1]);
  const unit = (match[2] || 's').toLowerCase();
  const multipliers = {
    ms: 1,
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
    w: 7 * 24 * 60 * 60 * 1000,
  };
  const ms = Math.round(amount * (multipliers[unit] || 1000));
  return Number.isFinite(ms) && ms > 0 ? ms : fallbackMs;
};

export const getBaseCookieOptions = () => ({
  httpOnly: true,
  secure: env.isProd,
  sameSite: env.isProd ? 'none' : 'lax',
  path: '/',
});

export const resolveRequestPortal = (req) => {
  const headerPortal = req.headers?.['x-hireflow-portal'];
  if (headerPortal === 'intern_portal' || headerPortal === 'main') {
    return headerPortal;
  }
  const bodyPortal = req.body?.portal;
  if (bodyPortal === 'intern_portal' || bodyPortal === 'main') {
    return bodyPortal;
  }
  const queryPortal = req.query?.portal;
  if (queryPortal === 'intern_portal' || queryPortal === 'main') {
    return queryPortal;
  }
  const url = req.originalUrl || req.baseUrl || req.path || '';
  if (url.startsWith('/api/intern-portal')) {
    return 'intern_portal';
  }
  return null;
};

export const generateTokens = (user, portal = 'main') => {
  const normalized = normalizePortal(portal);
  const payload = {
    sub: user._id.toString(),
    role: user.role,
    portal: normalized,
  };

  const accessToken = jwt.sign(payload, env.jwtAccessSecret, {
    expiresIn: env.jwtAccessExpiresIn,
  });

  const refreshToken = jwt.sign(payload, env.jwtRefreshSecret, {
    expiresIn: env.jwtRefreshExpiresIn,
  });

  return { accessToken, refreshToken };
};

export const clearLegacyAuthCookies = (res) => {
  const baseCookieOptions = getBaseCookieOptions();
  res.clearCookie('accessToken', baseCookieOptions);
  res.clearCookie('refreshToken', baseCookieOptions);
};

export const setAuthCookies = (res, { accessToken, refreshToken }, portal = 'main', portalRole = null) => {
  const normalized = normalizePortal(portal);
  const names = getCookieNames(normalized, portalRole);
  const baseCookieOptions = getBaseCookieOptions();
  const accessMaxAge = parseDurationToMs(env.jwtAccessExpiresIn, 15 * 60 * 1000);
  const refreshMaxAge = parseDurationToMs(env.jwtRefreshExpiresIn, 7 * 24 * 60 * 60 * 1000);

  res.cookie(names.access, accessToken, {
    ...baseCookieOptions,
    maxAge: accessMaxAge,
  });

  res.cookie(names.refresh, refreshToken, {
    ...baseCookieOptions,
    maxAge: refreshMaxAge,
  });

  // Safe one-time cleanup of legacy shared cookies so they cannot shadow portal-specific cookies
  clearLegacyAuthCookies(res);
};

export const clearAuthCookies = (res, portal = 'main', portalRole = null) => {
  const normalized = normalizePortal(portal);
  const names = getCookieNames(normalized, portalRole);
  const baseCookieOptions = getBaseCookieOptions();
  res.clearCookie(names.access, baseCookieOptions);
  res.clearCookie(names.refresh, baseCookieOptions);
};

export const authenticate = asyncHandler(async (req, res, next) => {
  const explicitPortal = resolveRequestPortal(req);
  const explicitRole = resolveRequestPortalRole(req);
  let token = null;
  let tokenSourcePortal = null;

  if (explicitPortal) {
    const names = getCookieNames(explicitPortal, explicitRole);
    token = req.cookies?.[names.access] || null;
    if (!token && explicitPortal === 'intern_portal' && !explicitRole) {
      // Browser-navigated GET requests (e.g. attachment preview links opened in a new tab)
      // do not send X-HireFlow-Role headers, so check role-isolated cookies as fallback.
      const url = req.originalUrl || req.baseUrl || req.path || '';
      if (url.startsWith('/api/intern-portal/attachments/')) {
        token =
          req.cookies?.[ROLE_COOKIES.mentor.access] ||
          req.cookies?.[ROLE_COOKIES.guide.access] ||
          req.cookies?.[ROLE_COOKIES.intern.access] ||
          null;
      }
    }
    if (token) tokenSourcePortal = explicitPortal;
  } else {
    // Shared routes called without an explicit portal header check main first, then intern_portal
    if (req.cookies?.[PORTAL_COOKIES.main.access]) {
      token = req.cookies[PORTAL_COOKIES.main.access];
      tokenSourcePortal = 'main';
    } else if (req.cookies?.[PORTAL_COOKIES.intern_portal.access]) {
      token = req.cookies[PORTAL_COOKIES.intern_portal.access];
      tokenSourcePortal = 'intern_portal';
    }
  }

  if (!token && req.headers.authorization?.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    throw new AppError('Authentication required. Please log in.', 401);
  }

  let decoded;
  try {
    decoded = jwt.verify(token, env.jwtAccessSecret);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new AppError('Access token expired', 401);
    }
    throw new AppError('Invalid authentication token', 401);
  }

  const tokenPortal = normalizePortal(decoded.portal);
  if (tokenSourcePortal && tokenPortal !== tokenSourcePortal) {
    throw new AppError('Token does not match the requested portal session', 401);
  }

  const user = await User.findById(decoded.sub).select('-passwordHash').lean();
  if (!user) {
    throw new AppError('User account no longer exists', 401);
  }

  if (!user.isActive) {
    throw new AppError('Your account has been deactivated. Contact Admin.', 403);
  }

  req.user = { ...user, roles: getUserRoles(user), portal: tokenPortal };
  next();
});

export const requirePortal = (expectedPortal) => (req, res, next) => {
  if (!req.user) {
    return next(new AppError('Authentication required', 401));
  }
  const tokenPortal = normalizePortal(req.user.portal);
  if (tokenPortal !== expectedPortal) {
    return next(
      new AppError(
        'This session is not authorized for this portal. Please sign in through the correct portal.',
        403
      )
    );
  }
  return next();
};

export const authorize = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    return next(new AppError('Authentication required', 401));
  }
  const userRoles = getUserRoles(req.user);
  if (!userRoles.some((r) => allowedRoles.includes(r))) {
    return next(new AppError('You do not have permission to perform this action', 403));
  }
  return next();
};
