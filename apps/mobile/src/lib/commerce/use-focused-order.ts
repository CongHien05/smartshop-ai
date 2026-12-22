import { useCallback, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import type { ApiResult } from '@/lib/api/client';
import type { OrderSummary } from '@/lib/types';

export function hasActiveStatus(order: Pick<OrderSummary, 'status'>) {
  return order.status === 'pending' || order.status === 'confirmed' || order.status === 'shipping';
}
export function hasActiveOrders(page: { items: OrderSummary[] }) {
  return page.items.some(hasActiveStatus);
}

export function useFocusedOrder<T>(
  scope: string,
  read: (signal: AbortSignal) => Promise<ApiResult<T>>,
  pollWhile: (data: T) => boolean,
  onData?: (data: T) => void,
) {
  const [result, setResult] = useState<{ scope: string; data?: T; error?: string }>();
  const loadRef = useRef<((replace?: boolean) => void) | null>(null);
  const refresh = useCallback(() => loadRef.current?.(true), []);

  useFocusEffect(useCallback(() => {
    let retryActiveOrder = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let request: AbortController | undefined;
    const load = (replace = false) => {
      if (AppState.currentState && AppState.currentState !== 'active') return;
      if (request && !replace) return;

      clearTimeout(timer);
      request?.abort();
      const controller = new AbortController();
      request = controller;
      void read(controller.signal).then(response => {
        if (controller.signal.aborted) return;
        if (response.ok) {
          onData?.(response.data);
          setResult({ scope, data: response.data });
          retryActiveOrder = pollWhile(response.data);
          if (retryActiveOrder) timer = setTimeout(load, 8_000);
        } else {
          const inaccessible = [401, 403, 404].includes(response.status);
          setResult(previous => ({
            scope, data: !inaccessible && previous?.scope === scope ? previous.data : undefined,
            error: response.error.message,
          }));
          if (retryActiveOrder && !inaccessible) timer = setTimeout(load, 10_000);
        }
      }).finally(() => {
        if (request === controller) request = undefined;
      });
    };

    loadRef.current = load;
    load();

    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') load();
      else {
        clearTimeout(timer);
        request?.abort();
        request = undefined;
      }
    });
    return () => {
      loadRef.current = null;
      request?.abort();
      clearTimeout(timer);
      subscription.remove();
    };
  }, [scope, read, pollWhile, onData]));

  const current = result?.scope === scope ? result : undefined;
  return { data: current?.data, error: current?.error, loading: !current, refresh };
}
