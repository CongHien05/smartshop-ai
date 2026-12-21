'use client';

import { useCallback, useEffect, useState } from 'react';
import { webApi } from './client';

export function useBusinessQuery<T>(path: string | null) {
  const [nonce, setNonce] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: T; error?: string }>();
  const requestKey = path ? `${path}#${nonce}` : null;

  useEffect(() => {
    if (!path || !requestKey) return;
    const controller = new AbortController();
    void webApi.request<T>(path, { signal: controller.signal }).then((response) => {
      if (controller.signal.aborted) return;
      setResult(
        response.ok
          ? { key: requestKey, data: response.data }
          : { key: requestKey, error: response.error.message }
      );
    });
    return () => controller.abort();
  }, [path, requestKey]);

  const retry = useCallback(() => {
    setNonce((n) => n + 1);
  }, []);

  return {
    data: requestKey && result?.key === requestKey ? result?.data : undefined,
    error: requestKey && result?.key === requestKey ? result?.error : undefined,
    loading: Boolean(requestKey && result?.key !== requestKey),
    retry,
  };
}
