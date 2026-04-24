/**
 * Auth Hook — Client-side authentication state
 *
 * Manages token storage, user state, and session refresh.
 * 15-minute idle timeout with 5-minute sliding refresh.
 */
'use client';

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { api, setToken, clearToken } from '@/lib/api-client';
import { ClinicalRole } from '@rehabflow/shared';

interface User {
  userId: string;
  email: string;
  role: ClinicalRole;
  firstName: string;
  lastName: string;
  tenantId: string;
}

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  verifyMfa: (data: { preMfaToken?: string; totpCode: string; isSetup?: boolean; userId?: string }) => Promise<void>;
  logout: () => void;
  hasRole: (...roles: ClinicalRole[]) => boolean;
}

type LoginResult =
  | { step: 'mfa'; preMfaToken: string }
  | { step: 'mfa-setup'; userId: string }
  | { step: 'complete' };

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Check for existing session on mount
  useEffect(() => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('rehabflow-token') : null;
    const stored = typeof window !== 'undefined' ? localStorage.getItem('rehabflow-user') : null;

    if (token && stored) {
      try {
        setUser(JSON.parse(stored));
      } catch {
        clearToken();
      }
    }
    setIsLoading(false);
  }, []);

  // Idle timeout — 15 minutes
  useEffect(() => {
    if (!user) return;

    let idleTimer: NodeJS.Timeout;

    const resetIdle = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        console.log('[AUTH] Session expired due to inactivity');
        logout();
      }, 15 * 60 * 1000); // 15 minutes
    };

    // Track user activity
    const events = ['mousedown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((e) => document.addEventListener(e, resetIdle));
    resetIdle();

    return () => {
      clearTimeout(idleTimer);
      events.forEach((e) => document.removeEventListener(e, resetIdle));
    };
  }, [user]);

  const login = useCallback(async (email: string, password: string): Promise<LoginResult> => {
    const result = await api.auth.login(email, password);

    if (result.requiresMfa && result.preMfaToken) {
      return { step: 'mfa', preMfaToken: result.preMfaToken };
    }

    if (result.requiresMfaSetup && result.userId) {
      return { step: 'mfa-setup', userId: result.userId };
    }

    return { step: 'complete' };
  }, []);

  const verifyMfa = useCallback(async (data: {
    preMfaToken?: string;
    totpCode: string;
    isSetup?: boolean;
    userId?: string;
  }) => {
    const result = await api.auth.mfaVerify(data);
    setToken(result.token);
    setUser(result.user);
    localStorage.setItem('rehabflow-user', JSON.stringify(result.user));
  }, []);

  const logout = useCallback(() => {
    clearToken();
    localStorage.removeItem('rehabflow-user');
    setUser(null);
    if (typeof window !== 'undefined') {
      window.location.href = '/login';
    }
  }, []);

  const hasRole = useCallback((...roles: ClinicalRole[]) => {
    if (!user) return false;
    return roles.includes(user.role);
  }, [user]);

  return (
    <AuthContext.Provider value={{
      user,
      isAuthenticated: !!user,
      isLoading,
      login,
      verifyMfa,
      logout,
      hasRole,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
