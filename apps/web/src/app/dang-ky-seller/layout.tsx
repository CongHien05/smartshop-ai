import React from 'react';
import RequireRole from '@/components/auth/RequireRole';

export default function SellerApplicationLayout({ children }: { children: React.ReactNode }) {
  return <RequireRole access="C">{children}</RequireRole>;
}
