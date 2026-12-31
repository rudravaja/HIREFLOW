import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, getActivePortal, getActivePortalRole, getActiveMainRole } from '../services/api';

const AuthContext = createContext(null);

const isPrivateQuery = (query) => {
  const key = query?.queryKey?.[0];
  return !(typeof key === 'string' && key.startsWith('public-'));
};

export const AuthProvider = ({ children }) => {
  const queryClient = useQueryClient();
  // Independent auth state per portal so Main Admin & Intern Management never overwrite each other.
  const [sessions, setSessions] = useState({
    main: null,
    intern_portal: null,
  });
  const sessionsRef = useRef(sessions);
  useEffect(() => {
    sessionsRef.current = sessions;
  }, [sessions]);

  const clearPrivateQueries = useCallback(() => {
    queryClient.removeQueries({ predicate: isPrivateQuery });
  }, [queryClient]);
  const [loadingByPortal, setLoadingByPortal] = useState({
    main: true,
    intern_portal: true,
  });
  const [authErrors, setAuthErrors] = useState({
    main: null,
    intern_portal: null,
  });

  const activePortal = getActivePortal();

  const fetchMe = useCallback(async (portalArg, roleArg) => {
    const targetPortal =
      portalArg === 'intern_portal' ? 'intern_portal' : portalArg === 'main' ? 'main' : getActivePortal();
    const targetRole =
      targetPortal === 'intern_portal'
        ? roleArg || getActivePortalRole()
        : roleArg || getActiveMainRole();
    try {
      const headers = { 'X-HireFlow-Portal': targetPortal };
      if (targetRole) headers['X-HireFlow-Role'] = targetRole;
      const { data } = await api.get('/auth/me', {
        _portal: targetPortal,
        _portalRole: targetRole || undefined,
        headers,
      });
      const fetchedUser = data?.data?.user || null;
      setSessions((prev) => ({ ...prev, [targetPortal]: fetchedUser }));
      setAuthErrors((prev) => ({ ...prev, [targetPortal]: null }));
      return fetchedUser;
    } catch (err) {
      const status = err?.response?.status;
      if (status === 401) {
        // Session is genuinely missing/expired after the refresh interceptor already ran.
        setSessions((prev) => ({ ...prev, [targetPortal]: null }));
        setAuthErrors((prev) => ({ ...prev, [targetPortal]: null }));
      } else if (status === 403) {
        // Keep session state intact on permission errors rather than logging the user out.
        setAuthErrors((prev) => ({
          ...prev,
          [targetPortal]: err?.response?.data?.message || 'Access denied.',
        }));
      } else if (status === 429) {
        setAuthErrors((prev) => ({
          ...prev,
          [targetPortal]: 'Too many requests. Please wait a moment and try again.',
        }));
      } else {
        // Preserve existing user state on 5xx, timeout, or network disconnection.
        setAuthErrors((prev) => ({
          ...prev,
          [targetPortal]: 'Temporary connection or server error. Your session has been preserved.',
        }));
      }
      return null;
    } finally {
      setLoadingByPortal((prev) => ({ ...prev, [targetPortal]: false }));
    }
  }, []);

  useEffect(() => {
    // Initialize both portals independently on mount so navigating between them is instant.
    fetchMe('main');
    fetchMe('intern_portal');
  }, [fetchMe]);

  useEffect(() => {
    const onAuthExpired = (event) => {
      const expiredPortal = event?.detail?.portal === 'intern_portal' ? 'intern_portal' : 'main';
      if (expiredPortal === 'main') {
        sessionStorage.removeItem('hf_main_selected_role');
      }
      const hadSession = Boolean(sessionsRef.current?.[expiredPortal]);
      setSessions((prev) => ({ ...prev, [expiredPortal]: null }));
      setAuthErrors((prev) => ({ ...prev, [expiredPortal]: null }));
      if (hadSession) {
        clearPrivateQueries();
      }
    };
    window.addEventListener('hf:auth-expired', onAuthExpired);
    return () => window.removeEventListener('hf:auth-expired', onAuthExpired);
  }, [clearPrivateQueries]);

  const login = async (credentials) => {
    const portal = credentials?.portalRole || credentials?.portal === 'intern_portal' ? 'intern_portal' : 'main';
    const portalRole = credentials?.portalRole || (portal === 'intern_portal' ? getActivePortalRole() : null);
    const headers = { 'X-HireFlow-Portal': portal };
    if (portalRole) headers['X-HireFlow-Role'] = portalRole;
    const { data } = await api.post('/auth/login', credentials, {
      _portal: portal,
      _portalRole: portalRole || undefined,
      headers,
    });
    // Never authenticate from password step when OTP verification is required
    if (data?.data?.requiresOtp) {
      setSessions((prev) => ({ ...prev, [portal]: null }));
      setAuthErrors((prev) => ({ ...prev, [portal]: null }));
      return data.data;
    }
    if (data?.data?.user) {
      const sessionPortal = data.data.user.portal === 'intern_portal' ? 'intern_portal' : 'main';
      clearPrivateQueries();
      setSessions((prev) => ({ ...prev, [sessionPortal]: data.data.user }));
      setAuthErrors((prev) => ({ ...prev, [sessionPortal]: null }));
    }
    return data.data;
  };

  const verifyLoginOtp = async ({ challengeToken, otp, portal: portalArg, portalRole: roleArg }) => {
    const targetPortal =
      portalArg === 'intern_portal' ? 'intern_portal' : portalArg === 'main' ? 'main' : getActivePortal();
    const targetRole =
      targetPortal === 'intern_portal'
        ? roleArg || getActivePortalRole()
        : roleArg || getActiveMainRole();
    const headers = { 'X-HireFlow-Portal': targetPortal };
    if (targetRole) headers['X-HireFlow-Role'] = targetRole;
    const { data } = await api.post(
      '/auth/verify-login-otp',
      { challengeToken, otp, ...(targetRole ? { portalRole: targetRole } : {}) },
      {
        _portal: targetPortal,
        _portalRole: targetRole || undefined,
        headers,
      }
    );
    const verifiedUser = data.data.user;
    const sessionPortal = verifiedUser?.portal === 'intern_portal' ? 'intern_portal' : 'main';
    clearPrivateQueries();
    setSessions((prev) => ({ ...prev, [sessionPortal]: verifiedUser }));
    setAuthErrors((prev) => ({ ...prev, [sessionPortal]: null }));
    setLoadingByPortal((prev) => ({ ...prev, [sessionPortal]: false }));
    return verifiedUser;
  };

  const resendLoginOtp = async ({ challengeToken, portal: portalArg, portalRole: roleArg }) => {
    const targetPortal =
      portalArg === 'intern_portal' ? 'intern_portal' : portalArg === 'main' ? 'main' : getActivePortal();
    const targetRole = targetPortal === 'intern_portal' ? roleArg || getActivePortalRole() : null;
    const headers = { 'X-HireFlow-Portal': targetPortal };
    if (targetRole) headers['X-HireFlow-Role'] = targetRole;
    const { data } = await api.post(
      '/auth/resend-login-otp',
      { challengeToken },
      {
        _portal: targetPortal,
        _portalRole: targetRole || undefined,
        headers,
      }
    );
    return data.data;
  };

  const logout = async (portalArg, roleArg) => {
    const targetPortal =
      portalArg === 'intern_portal' ? 'intern_portal' : portalArg === 'main' ? 'main' : getActivePortal();
    const targetRole =
      targetPortal === 'intern_portal'
        ? roleArg || sessions.intern_portal?.role || getActivePortalRole()
        : roleArg || getActiveMainRole();
    const headers = { 'X-HireFlow-Portal': targetPortal };
    if (targetRole) headers['X-HireFlow-Role'] = targetRole;
    try {
      await api.post(
        '/auth/logout',
        { portal: targetPortal, ...(targetRole ? { portalRole: targetRole } : {}) },
        {
          _portal: targetPortal,
          _portalRole: targetRole || undefined,
          headers,
        }
      );
    } finally {
      // Clear only the portal that logged out and wipe cached API data so no previous role's data leaks.
      if (targetPortal === 'main') {
        sessionStorage.removeItem('hf_main_selected_role');
      }
      clearPrivateQueries();
      setSessions((prev) => ({ ...prev, [targetPortal]: null }));
      setAuthErrors((prev) => ({ ...prev, [targetPortal]: null }));
    }
  };

  const refreshUser = async (portalArg, roleArg) => {
    await fetchMe(portalArg || getActivePortal(), roleArg);
  };

  const getPortalUser = useCallback(
    (portal) => sessions[portal === 'intern_portal' ? 'intern_portal' : 'main'],
    [sessions]
  );

  const isPortalLoading = useCallback(
    (portal) => loadingByPortal[portal === 'intern_portal' ? 'intern_portal' : 'main'],
    [loadingByPortal]
  );

  const user = sessions[activePortal];
  const loading = loadingByPortal[activePortal];
  const authError = authErrors[activePortal];

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authError,
        sessions,
        getPortalUser,
        isPortalLoading,
        login,
        verifyLoginOtp,
        resendLoginOtp,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
