'use client';

import { useEffect, useState } from 'react';
import { webApi } from './client';

export function useBusinessQuery<T>(path: string | null) {
  const [result, setResult] = useState<{ path: string; data?: T; error?: string }>();
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    void webApi.request<T>(path, { signal: controller.signal }).then((response) => {
      if (controller.signal.aborted) return;
      setResult(response.ok ? { path, data: response.data } : { path, error: response.error.message });
    });
    return () => controller.abort();
  }, [path]);
  return {
    data: result?.path === path ? result?.data : undefined,
    error: result?.path === path ? result?.error : undefined,
    loading: Boolean(path && result?.path !== path),
  };
}
