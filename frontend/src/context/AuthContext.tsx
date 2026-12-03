import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { authApi, registerUnauthorizedHandler } from '../api/client';
import type { LoginPayload, RegisterPayload, Role, User } from '../types/api';
import { useToast } from './ToastContext';

export const ROLE_LABELS: Record<Role, string> = {
  CUSTOMER: 'Customer',
  ANALYST: 'Credit Analyst',
  MANAGER: 'Bank Manager',
  ADMIN: 'System Admin',
};

export function getRoleHomePath(role: Role): string {
  switch (role) {
    case 'CUSTOMER':
      return '/customer';
    case 'ANALYST':
      return '/analyst';
    case 'MANAGER':
      return '/manager';
    case 'ADMIN':
      return '/admin';
  }
}

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  login: (payload: LoginPayload) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<User | null>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const navigate = useNavigate();
  const { showToast } = useToast();
  const handlingExpiredRef = useRef(false);

  const refreshUser = useCallback(async (): Promise<User | null> => {
    try {
      const me = await authApi.me();
      setUser(me);
      return me;
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const me = await authApi.me();
        if (active) {
          setUser(me);
        }
      } catch {
        if (active) {
          setUser(null);
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      if (handlingExpiredRef.current) return;
      handlingExpiredRef.current = true;
      setUser(null);
      showToast({
        type: 'warning',
        title: 'Session expired',
        message: 'Your session has expired. Please sign in again.',
      });
      navigate('/login?expired=1', { replace: true });
      window.setTimeout(() => {
        handlingExpiredRef.current = false;
      }, 1000);
    });
    return () => registerUnauthorizedHandler(null);
  }, [navigate, showToast]);

  const login = useCallback(async (payload: LoginPayload): Promise<User> => {
    const res = await authApi.login(payload);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(async (payload: RegisterPayload): Promise<User> => {
    const res = await authApi.register(payload);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    try {
      await authApi.logout();
    } finally {
      setUser(null);
      showToast({
        type: 'info',
        message: 'You have been signed out.',
      });
      navigate('/login', { replace: true });
    }
  }, [navigate, showToast]);

  return (
    <AuthContext.Provider
      value={{ user, isLoading, login, register, logout, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
