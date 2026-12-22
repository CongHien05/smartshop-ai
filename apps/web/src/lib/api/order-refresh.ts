import { useAuth } from '@/components/auth/AuthProvider';
import { useBusinessQuery } from './use-business-query';
import type { OrderSummary, Page } from '../types';

export function hasActiveStatus(order: Pick<OrderSummary, 'status'>) {
  return order.status === 'pending' || order.status === 'confirmed' || order.status === 'shipping';
}

export function hasActiveOrders(page: Page<OrderSummary>) {
  return page.items.some(hasActiveStatus);
}

export function useOrderQuery<T>(path: string | null, pollWhile?: (data: T) => boolean) {
  const { profile, status } = useAuth();
  return useBusinessQuery<T>(status === 'loading' ? null : path, pollWhile, profile?.id ?? status);
}
