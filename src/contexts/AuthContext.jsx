import { createContext, useContext, useState, useEffect } from 'react';
import { apiFetch } from '../lib/api';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Load user on mount
  useEffect(() => {
    const fetchUser = async () => {
      const token = localStorage.getItem('sne_token');
      if (token) {
        try {
          const userData = await apiFetch('/auth/me');
          setUser(userData);
        } catch (error) {
          console.error('Failed to authenticate:', error);
          localStorage.removeItem('sne_token');
        }
      }
      setLoading(false);
    };
    fetchUser();

    // Listen for global 401 Unauthorized errors (e.g. token expired)
    const handleSessionExpiry = () => {
      localStorage.removeItem('sne_token');
      setUser(null);
    };
    window.addEventListener('session_expired', handleSessionExpiry);
    return () => window.removeEventListener('session_expired', handleSessionExpiry);
  }, []);

  // Login/register responses carry only the account basics. /auth/me adds the
  // workspace, the workspace list and the platform-admin flag, so every sign-in
  // path ends by loading it.
  const loadMe = async () => {
    const me = await apiFetch('/auth/me');
    setUser(me);
    return me;
  };

  // Used after creating or switching a workspace: the server hands back a token
  // scoped to that workspace.
  const adoptToken = async (token) => {
    localStorage.setItem('sne_token', token);
    return loadMe();
  };

  const login = async (email, password) => {
    try {
      const data = await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });
      // Admin accounts stop here: password alone isn't enough, a second
      // factor (emailed OTP) is required before a token is issued.
      if (data.requiresTwoFactor) {
        return { success: true, requiresTwoFactor: true, email: data.email };
      }
      localStorage.setItem('sne_token', data.token);
      await loadMe();
      return { success: true };
    } catch (error) {
      return { success: false, message: error.message };
    }
  };

  const verifyLoginOtp = async (email, otp) => {
    try {
      const data = await apiFetch('/auth/login/verify-2fa', {
        method: 'POST',
        body: JSON.stringify({ email, otp })
      });
      localStorage.setItem('sne_token', data.token);
      await loadMe();
      return { success: true };
    } catch (error) {
      return { success: false, message: error.message };
    }
  };

  const register = async (userData) => {
    try {
      const data = await apiFetch('/auth/register', {
        method: 'POST',
        body: JSON.stringify(userData)
      });
      localStorage.setItem('sne_token', data.token);
      await loadMe();
      return { success: true };
    } catch (error) {
      return { success: false, message: error.message };
    }
  };

  const verifyEmail = async (otp) => {
    try {
      const data = await apiFetch('/auth/verify', {
        method: 'POST',
        body: JSON.stringify({ otp })
      });
      if (user) {
        setUser({ ...user, isVerified: true });
      }
      return { success: true, message: data.message };
    } catch (error) {
      return { success: false, message: error.message };
    }
  };

  // Sends the code again. The server answers the same way whether or not it sent
  // one, so a success here only means "asked", not "mail left".
  const resendCode = async (email, purpose) => {
    try {
      const data = purpose === 'verify'
        ? await apiFetch('/auth/resend-verification', { method: 'POST' })
        : await apiFetch('/auth/resend-code', { method: 'POST', body: JSON.stringify({ email, purpose }) });
      return { success: true, cooldownSeconds: data.cooldownSeconds || 30 };
    } catch (error) {
      return { success: false, message: error.message };
    }
  };

  const forgotPassword = async (email) => {
    try {
      const data = await apiFetch('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email })
      });
      return { success: true, message: data.message };
    } catch (error) {
      return { success: false, message: error.message };
    }
  };

  const resetPassword = async (email, otp, newPassword) => {
    try {
      const data = await apiFetch('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email, otp, newPassword })
      });
      return { success: true, message: data.message };
    } catch (error) {
      return { success: false, message: error.message };
    }
  };

  const logout = () => {
    // Best-effort server-side revoke of just this device's session — fired
    // before clearing the token (apiFetch reads it synchronously) but not
    // awaited, so the client-side cleanup below never waits on the network.
    apiFetch('/auth/logout', { method: 'POST' }).catch(() => {});
    localStorage.removeItem('sne_token');
    setUser(null);
  };

  // Merges rather than replaces: PUT /auth/profile (and similar) return only
  // the fields that endpoint actually updates, not the full /auth/me shape
  // (e.g. no `workspace`) — replacing wholesale wiped `user.workspace`,
  // which made ProtectedRoute treat every already-onboarded account as
  // needing /workspace/new right after they saved their profile.
  const updateUser = (userData) => {
    setUser((prev) => ({ ...prev, ...userData }));
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, verifyLoginOtp, register, verifyEmail, resendCode, forgotPassword, resetPassword, logout, updateUser, adoptToken, refreshUser: loadMe }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
