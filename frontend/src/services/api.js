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

export const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
});

// Always tag requests with the active portal so the backend reads the right portal cookies.
api.interceptors.request.use((config) => {
  config.headers = config.headers || {};
  if (!config.headers['X-HireFlow-Portal'] && !config.headers['x-hireflow-portal']) {
    const portal = config._portal || getActivePortal();
    config.headers['X-HireFlow-Portal'] = portal;
    config._portal = portal;
  } else {
    config._portal = config.headers['X-HireFlow-Portal'] || config.headers['x-hireflow-portal'];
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
        await api.post(
          '/auth/refresh',
          { portal },
          {
            _portal: portal,
            headers: { 'X-HireFlow-Portal': portal },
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
