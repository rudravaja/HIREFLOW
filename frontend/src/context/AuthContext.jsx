import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchMe = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.data.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMe();
  }, [fetchMe]);

  const login = async (credentials) => {
    const { data } = await api.post('/auth/login', credentials);
    if (data?.data?.user && !data?.data?.requiresOtp) {
      setUser(data.data.user);
    }
    return data.data;
  };

  const verifyLoginOtp = async ({ challengeToken, otp }) => {
    const { data } = await api.post('/auth/verify-login-otp', { challengeToken, otp });
    setUser(data.data.user);
    return data.data.user;
  };

  const resendLoginOtp = async ({ challengeToken }) => {
    const { data } = await api.post('/auth/resend-login-otp', { challengeToken });
    return data.data;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setUser(null);
    }
  };

  const refreshUser = async () => {
    await fetchMe();
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, login, verifyLoginOtp, resendLoginOtp, logout, refreshUser }}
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
