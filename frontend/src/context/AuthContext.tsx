import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, onUnauthorized } from '../api/client';
import type { User } from '../types';

const USER_KEY = 'user';

interface AuthContextValue {
  user: User | null;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function loadStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw && localStorage.getItem(api.tokenKey) ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

/** Holds the logged-in user; the JWT is kept in localStorage so a refresh keeps you signed in. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(loadStoredUser);

  const saveSession = (token: string, nextUser: User) => {
    localStorage.setItem(api.tokenKey, token);
    localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
    setUser(nextUser);
  };

  const logout = useCallback(() => {
    localStorage.removeItem(api.tokenKey);
    localStorage.removeItem(USER_KEY);
    setUser(null);
  }, []);

  // An expired or invalid token anywhere in the app signs the user out.
  useEffect(() => {
    onUnauthorized(logout);
    return () => onUnauthorized(null);
  }, [logout]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAdmin: user?.role === 'ADMIN',
      login: async (email, password) => {
        const res = await api.login({ email, password });
        saveSession(res.token, res.user);
      },
      register: async (name, email, password) => {
        const res = await api.register({ name, email, password });
        saveSession(res.token, res.user);
      },
      logout,
    }),
    [user, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
