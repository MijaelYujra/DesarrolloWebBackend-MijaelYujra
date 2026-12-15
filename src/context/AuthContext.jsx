import { useEffect, useState } from 'react';
import { apiRequest, getStoredToken, setStoredToken } from '../services/api';
import { AuthContext } from './useAuth';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(getStoredToken()));

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      return undefined;
    }

    let active = true;
    apiRequest('/auth/me')
      .then((profile) => {
        if (active) setUser(profile);
      })
      .catch(() => {
        setStoredToken(null);
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const login = async (email, password, captchaId, captchaAnswer) => {
    const res = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, captchaId, captchaAnswer }),
    });
    setStoredToken(res.accessToken);
    setUser(res.user);
    return res.user;
  };

  const register = async (payload) => {
    const res = await apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setStoredToken(res.accessToken);
    setUser(res.user);
    return res.user;
  };

  const updateProfile = async (payload) => {
    const updated = await apiRequest('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    setUser(updated);
    return updated;
  };

  const logout = async () => {
    if (getStoredToken()) {
      try {
        await apiRequest('/auth/logout', { method: 'POST' });
      } catch {
        // ignore network error on logout
      }
    }
    setStoredToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        isAdmin: user?.role === 'ADMIN',
        login,
        register,
        updateProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
