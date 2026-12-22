'use client';

import { useCallback, useEffect, useState } from 'react';
import { webApi } from './client';

export function useBusinessQuery<T>(path: string | null, pollWhile?: (data: T) => boolean, owner = '') {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ path: string; owner: string; revision: number; data?: T; error?: string }>();
  const refresh = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    if (!path) return;
    let retryActiveOrder = false;
    let timer: number | undefined;
    let active = !document.hidden && document.hasFocus();
    let pending: AbortController | undefined;
    const load = () => {
      if (pending || (pollWhile && !active)) return;
      window.clearTimeout(timer);
      const controller = new AbortController();
      pending = controller;
      void webApi.request<T>(path, { signal: controller.signal }).then(response => {
        if (controller.signal.aborted) return;
        if (response.ok) {
          setResult({ path, owner, revision, data: response.data });
          retryActiveOrder = pollWhile?.(response.data) ?? false;
          if (retryActiveOrder) timer = window.setTimeout(load, 8_000);
        } else {
          const inaccessible = [401, 403, 404].includes(response.status);
          setResult(previous => ({
            path, owner, revision, error: response.error.message,
            data: pollWhile && !inaccessible && previous?.path === path && previous.owner === owner ? previous.data : undefined,
          }));
          if (retryActiveOrder && !inaccessible) timer = window.setTimeout(load, 10_000);
        }
      }).finally(() => {
        if (pending === controller) pending = undefined;
      });
    };
    load();
    if (!pollWhile) return () => pending?.abort();
    const pause = () => {
      active = false;
      window.clearTimeout(timer);
      pending?.abort();
      pending = undefined;
    };
    const resume = () => {
      if (!document.hidden && document.hasFocus() && !active) { active = true; load(); }
    };
    const visibility = () => { if (document.hidden) pause(); else resume(); };
    window.addEventListener('blur', pause);
    window.addEventListener('focus', resume);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      pause();
      window.removeEventListener('blur', pause);
      window.removeEventListener('focus', resume);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [path, pollWhile, revision, owner]);
  const current = result?.path === path && result.owner === owner && (Boolean(pollWhile) || result.revision === revision);
  return {
    data: current ? result.data : undefined,
    error: current ? result.error : undefined,
    loading: Boolean(path && !current),
    refresh,
  };
}
