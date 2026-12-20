'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ApiErrorBody, Profile } from '@/lib/types';
import { describeApiError, webApi, webAuthApi } from '@/lib/api/client';

export type AuthStatus = 'loading' | 'authenticated' | 'guest' | 'error';

export interface AuthContextValue {
  status: AuthStatus;
  profile: Profile | null;
  error: string | null;
  sessionExpired: boolean;
  reloadSession: () => Promise<void>;
  refreshSession: () => Promise<boolean>;
  signIn: (
    email: string,
    password: string
  ) => Promise<{ ok: true; profile: Profile } | { ok: false; error: ApiErrorBody; message: string }>;
  signUp: (payload: {
    displayName: string;
    email: string;
    password: string;
  }) => Promise<
    | { ok: true; requiresEmailConfirmation: boolean; profile: Profile | null }
    | { ok: false; error: ApiErrorBody; message: string }
  >;
  signOut: () => Promise<{ revocationConfirmed: boolean }>;
  updateDisplayName: (
    displayName: string
  ) => Promise<{ ok: true; profile: Profile } | { ok: false; message: string }>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);

  const reloadSession = useCallback(async () => {
    setStatus((prev) => (prev === 'authenticated' ? prev : 'loading'));
    setError(null);

    const res = await webAuthApi.getSession();
    if (!res.ok) {
      if (res.status === 401) {
        setProfile(null);
        setSessionExpired(true);
        setStatus('guest');
        return;
      }
      setProfile(null);
      setError(describeApiError(res.error));
      setStatus('error');
      return;
    }

    if (res.data.authenticated && res.data.profile) {
      setProfile(res.data.profile);
      setSessionExpired(false);
      setError(null);
      setStatus('authenticated');
      return;
    }

    setProfile(null);
    setSessionExpired(Boolean(res.data.session_expired));
    setError(null);
    setStatus('guest');
  }, []);

  useEffect(() => {
    let active = true;
    webAuthApi.getSession().then((res) => {
      if (!active) return;
      if (!res.ok) {
        if (res.status === 401) {
          setProfile(null);
          setSessionExpired(true);
          setStatus('guest');
          return;
        }
        setProfile(null);
        setError(describeApiError(res.error));
        setStatus('error');
        return;
      }
      if (res.data.authenticated && res.data.profile) {
        setProfile(res.data.profile);
        setSessionExpired(false);
        setStatus('authenticated');
      } else {
        setProfile(null);
        setSessionExpired(Boolean(res.data.session_expired));
        setStatus('guest');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const refreshSession = useCallback(async (): Promise<boolean> => {
    const res = await webAuthApi.refresh();
    if (res.ok && res.data.profile) {
      setProfile(res.data.profile);
      setSessionExpired(false);
      setError(null);
      setStatus('authenticated');
      return true;
    }
    if (!res.ok && res.status === 401) {
      setProfile(null);
      setSessionExpired(true);
      setStatus('guest');
    }
    return false;
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const res = await webAuthApi.login(email, password);
    if (!res.ok) {
      return {
        ok: false as const,
        error: res.error,
        message: describeApiError(res.error),
      };
    }
    setProfile(res.data.profile);
    setSessionExpired(false);
    setError(null);
    setStatus('authenticated');
    return { ok: true as const, profile: res.data.profile };
  }, []);

  const signUp = useCallback(
    async (payload: { displayName: string; email: string; password: string }) => {
      const res = await webAuthApi.register({
        display_name: payload.displayName.trim(),
        email: payload.email.trim(),
        password: payload.password,
      });
      if (!res.ok) {
        return {
          ok: false as const,
          error: res.error,
          message: describeApiError(res.error),
        };
      }
      if (!res.data.requires_email_confirmation && res.data.profile) {
        setProfile(res.data.profile);
        setSessionExpired(false);
        setError(null);
        setStatus('authenticated');
      }
      return {
        ok: true as const,
        requiresEmailConfirmation: res.data.requires_email_confirmation,
        profile: res.data.profile,
      };
    },
    []
  );

  const signOut = useCallback(async () => {
    // Kết thúc phiên client ngay lập tức theo AC-UC01-01
    setProfile(null);
    setSessionExpired(false);
    setError(null);
    setStatus('guest');

    const res = await webAuthApi.logout();
    if (!res.ok) {
      return { revocationConfirmed: false };
    }
    return { revocationConfirmed: res.data.revocation_confirmed };
  }, []);

  const updateDisplayName = useCallback(async (displayName: string) => {
    const res = await webApi.patchMe(displayName.trim());
    if (!res.ok) {
      if (res.status === 401) {
        setProfile(null);
        setSessionExpired(true);
        setStatus('guest');
      }
      return { ok: false as const, message: describeApiError(res.error) };
    }
    setProfile(res.data);
    setStatus('authenticated');
    return { ok: true as const, profile: res.data };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      profile,
      error,
      sessionExpired,
      reloadSession,
      refreshSession,
      signIn,
      signUp,
      signOut,
      updateDisplayName,
    }),
    [
      status,
      profile,
      error,
      sessionExpired,
      reloadSession,
      refreshSession,
      signIn,
      signUp,
      signOut,
      updateDisplayName,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth phải được sử dụng bên trong AuthProvider.');
  }
  return ctx;
}
