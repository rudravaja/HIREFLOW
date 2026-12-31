import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || '/api';

export const getActivePortal = (pathname) => {
  const path =
    typeof pathname === 'string'
      ? pathname
      : typeof window !== 'undefined'
      ? window.location.pathname
      : '/';
  return path.startsWith('/intern-management') ? 'intern_portal' : 'main';
};

export const getActivePortalRole = (pathname) => {
  const path =
    typeof pathname === 'string'
      ? pathname
      : typeof window !== 'undefined'
      ? window.location.pathname
      : '/';
  if (path.startsWith('/intern-management/guide') || path.startsWith('/intern-management/login/guide')) {
    return 'guide';
  }
  if (path.startsWith('/intern-management/mentor') || path.startsWith('/intern-management/login/mentor')) {
    return 'mentor';
  }
  if (path.startsWith('/intern-management/intern') || path.startsWith('/intern-management/login/intern')) {
    return 'intern';
  }
  return null;
};

export const getActiveMainRole = () => {
  if (typeof window === 'undefined') return null;
  const raw = String(sessionStorage.getItem('hf_main_selected_role') || '').trim().toLowerCase();
  return raw === 'admin' || raw === 'recruiter' || raw === 'interviewer' ? raw : null;
};

export const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
});

// Always tag requests with the active portal (and intern-management role) so the backend reads the right cookies.
api.interceptors.request.use((config) => {
  config.headers = config.headers || {};
  if (!config.headers['X-HireFlow-Portal'] && !config.headers['x-hireflow-portal']) {
    const portal = config._portal || getActivePortal();
    config.headers['X-HireFlow-Portal'] = portal;
    config._portal = portal;
  } else {
    config._portal = config.headers['X-HireFlow-Portal'] || config.headers['x-hireflow-portal'];
  }

  if (!config.headers['X-HireFlow-Role'] && !config.headers['x-hireflow-role']) {
    const role =
      config._portalRole ||
      (config._portal === 'intern_portal' ? getActivePortalRole() : getActiveMainRole());
    if (role) {
      config.headers['X-HireFlow-Role'] = role;
      config._portalRole = role;
    }
  }
  return config;
});

// Per-portal refresh queues prevent simultaneous 401s or cross-portal requests from colliding.
const refreshState = {
  main: { isRefreshing: false, failedQueue: [] },
  intern_portal: { isRefreshing: false, failedQueue: [] },
};

const processQueue = (portal, error) => {
  const state = refreshState[portal];
  if (!state) return;
  state.failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve();
    }
  });
  state.failedQueue = [];
};

const notifyAuthExpired = (portal) => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('hf:auth-expired', { detail: { portal } }));
  }
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (!originalRequest) {
      return Promise.reject(error);
    }

    const portal = originalRequest._portal === 'intern_portal' ? 'intern_portal' : 'main';
    const url = originalRequest.url || '';

    const isAuthEndpoint =
      url.includes('/auth/login') ||
      url.includes('/auth/verify-login-otp') ||
      url.includes('/auth/resend-login-otp') ||
      url.includes('/auth/forgot-password') ||
      url.includes('/auth/refresh') ||
      url.includes('/auth/logout');

    if (error.response?.status === 401 && !originalRequest._retry && !isAuthEndpoint) {
      const state = refreshState[portal];
      if (state.isRefreshing) {
        return new Promise((resolve, reject) => {
          state.failedQueue.push({ resolve, reject });
        }).then(() => api(originalRequest));
      }

      originalRequest._retry = true;
      state.isRefreshing = true;

      try {
        const portalRole =
          originalRequest._portalRole ||
          (portal === 'intern_portal' ? getActivePortalRole() : getActiveMainRole());
        await api.post(
          '/auth/refresh',
          portalRole ? { portal, portalRole } : { portal },
          {
            _portal: portal,
            _portalRole: portalRole || undefined,
            headers: {
              'X-HireFlow-Portal': portal,
              ...(portalRole ? { 'X-HireFlow-Role': portalRole } : {}),
            },
          }
        );
        processQueue(portal, null);
        return api(originalRequest);
      } catch (refreshError) {
        processQueue(portal, refreshError);
        const refreshStatus = refreshError?.response?.status;
        // Only treat 401/403 from refresh as a genuinely expired/invalid session.
        // Preserve the user state on 5xx, 429, or network errors.
        if (refreshStatus === 401 || refreshStatus === 403) {
          notifyAuthExpired(portal);
        }
        return Promise.reject(refreshError);
      } finally {
        state.isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export const getErrorMessage = (err, fallback = 'Something went wrong') => {
  return err?.response?.data?.message || err?.message || fallback;
};
