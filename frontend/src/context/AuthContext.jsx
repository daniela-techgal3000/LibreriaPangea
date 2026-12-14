
import { createContext, useContext, useEffect, useState } from 'react';
import * as authService from '../services/authService';

const AuthContext = createContext(null);

function normalizeUser(user) {
  return {
    ...user,
    role: typeof user.role === 'string'
      ? user.role
      : user.role?.name,
  };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function restoreSession() {
      const token = sessionStorage.getItem('token');

      try {
        if (token) {
          const currentUser = await authService.getCurrentUser();
          setUser(normalizeUser(currentUser));
        }
      } catch {
        sessionStorage.removeItem('token');
        setUser(null);
      } finally {
        setLoading(false);
      }
    }

    restoreSession();
  }, []);

  async function login(email, password, captchaId, captchaAnswer) {
    const data = await authService.login(
      email,
      password,
      captchaId,
      captchaAnswer
    );

    sessionStorage.setItem('token', data.token);

    const authenticatedUser = normalizeUser(data.user);
    setUser(authenticatedUser);

    return authenticatedUser;
  }

  async function logout() {
    try {
      await authService.logout();
    } finally {
      sessionStorage.removeItem('token');
      setUser(null);
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        logout,
        isAuthenticated: Boolean(user),
        isAdmin: user?.role === 'ADMIN',
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
