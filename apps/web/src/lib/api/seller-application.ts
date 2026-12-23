'use client';

import { useEffect } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { useBusinessQuery } from './use-business-query';
import type { SellerApplication } from '../types';

const onFocusOnly = () => false;

export function useSellerApplication() {
  const { profile, status, reloadSession } = useAuth();
  const eligible = status === 'authenticated' && profile?.roles.some(role => role === 'customer' || role === 'seller');
  const result = useBusinessQuery<{ application: SellerApplication | null }>(
    eligible ? '/seller-applications' : null, onFocusOnly, profile?.id ?? status,
  );
  const application = result.data?.application;
  const shouldRefreshRoles = application?.status === 'approved' && !profile?.roles.includes('seller');
  useEffect(() => {
    if (shouldRefreshRoles) void reloadSession();
  }, [application, shouldRefreshRoles, reloadSession]);
  return result;
}
