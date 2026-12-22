'use client';

import { useCallback, useEffect, useState } from 'react';
import { webApi } from './client';

export function useBusinessQuery<T>(path: string | null) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ path: string; revision: number; data?: T; error?: string }>();
  const refresh = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    void webApi.request<T>(path, { signal: controller.signal }).then((response) => {
      if (controller.signal.aborted) return;
      setResult(response.ok ? { path, revision, data: response.data } : { path, revision, error: response.error.message });
    });
    return () => controller.abort();
  }, [path, revision]);
  const current = result?.path === path && result.revision === revision;
  return {
    data: current ? result.data : undefined,
    error: current ? result.error : undefined,
    loading: Boolean(path && !current),
    refresh,
  };
}
