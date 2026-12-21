'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useWebCommerce } from './WebCommerceProvider';
import { useToast } from '@/components/ui/Toast';
import {
  addWebPinnedMoment,
  buildWebPulseLikesKey,
  buildWebPulsePinsKey,
  filterWebPinsForSource,
  formatPulseClock,
  parseStoredWebLikes,
  parseStoredWebPins,
  toggleWebVideoLike,
  type WebPinnedMoment,
} from '@/lib/pulse/pulse-media';
import { recordVideoSignal } from '@/lib/recommendation-demo-engine';

interface WebPulseContextValue {
  pulseHydrated: boolean;
  likedVideoIds: string[];
  isVideoLiked: (videoId: string) => boolean;
  toggleLikeVideo: (videoId: string) => boolean;
  likeVideoForce: (videoId: string) => boolean;
  pinnedMoments: WebPinnedMoment[];
  getPinsForVideo: (videoId: string, sourceId: string, mediaVersion: string) => WebPinnedMoment[];
  pinVideoMoment: (input: {
    videoId: string;
    sourceId: string;
    mediaVersion: string;
    productId: string | null;
    hook: string;
    timestampSec: number;
    durationSec: number;
  }) => WebPinnedMoment;
  removePinnedMoment: (pinId: string) => void;
  undoRemovePinnedMoment: () => void;
  lastRemovedPin: WebPinnedMoment | null;
}

const WebPulseContext = createContext<WebPulseContextValue | null>(null);

function readLS(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLS(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // ignore quota/private mode error
  }
}

export function WebPulseProvider({ children }: { children: React.ReactNode }) {
  const { mode, accountId } = useWebCommerce();
  const { success, info } = useToast();
  const scopeKey = `${mode}:${accountId}`;

  const [pulseHydrated, setPulseHydrated] = useState(false);
  const [likedVideoIds, setLikedVideoIds] = useState<string[]>([]);
  const [pinnedMoments, setPinnedMoments] = useState<WebPinnedMoment[]>([]);
  const [lastRemovedPin, setLastRemovedPin] = useState<WebPinnedMoment | null>(null);

  const prevScopeRef = useRef(scopeKey);
  const hydratedScopeRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    const scopeChanged = prevScopeRef.current !== scopeKey;
    if (scopeChanged) {
      prevScopeRef.current = scopeKey;
      hydratedScopeRef.current = null;
    }

    const likeKey = buildWebPulseLikesKey(mode, accountId);
    const pinKey = buildWebPulsePinsKey(mode, accountId);
    const loadedLikes = parseStoredWebLikes(readLS(likeKey));
    const loadedPins = parseStoredWebPins(readLS(pinKey));

    queueMicrotask(() => {
      if (!active) return;
      if (scopeChanged) setLastRemovedPin(null);
      setLikedVideoIds((prev) => {
        const merged = scopeChanged
          ? loadedLikes
          : Array.from(new Set([...prev, ...loadedLikes]));
        if (!scopeChanged && prev.length > 0) writeLS(likeKey, JSON.stringify(merged));
        return merged;
      });
      setPinnedMoments((prev) => {
        if (scopeChanged) return loadedPins;
        if (prev.length === 0) return loadedPins;
        const existing = new Set(prev.map((p) => p.id));
        const merged = [...prev, ...loadedPins.filter((p) => !existing.has(p.id))];
        writeLS(pinKey, JSON.stringify(merged));
        return merged;
      });
      hydratedScopeRef.current = scopeKey;
      setPulseHydrated(true);
    });

    return () => {
      active = false;
    };
  }, [accountId, mode, scopeKey]);

  const persistLikes = useCallback(
    (ids: string[]) => {
      if (hydratedScopeRef.current !== scopeKey) return;
      writeLS(buildWebPulseLikesKey(mode, accountId), JSON.stringify(ids));
    },
    [accountId, mode, scopeKey]
  );

  const persistPins = useCallback(
    (pins: WebPinnedMoment[]) => {
      if (hydratedScopeRef.current !== scopeKey) return;
      writeLS(buildWebPulsePinsKey(mode, accountId), JSON.stringify(pins));
    },
    [accountId, mode, scopeKey]
  );

  const isVideoLiked = useCallback(
    (videoId: string) => likedVideoIds.includes(videoId),
    [likedVideoIds]
  );

  const toggleLikeVideo = useCallback(
    (videoId: string): boolean => {
      let nextLiked = false;
      setLikedVideoIds((prev) => {
        const res = toggleWebVideoLike(prev, videoId, false);
        nextLiked = res.liked;
        persistLikes(res.likedIds);
        return res.likedIds;
      });
      if (nextLiked) recordVideoSignal({ videoId, type: 'like' });
      return nextLiked;
    },
    [persistLikes]
  );

  const likeVideoForce = useCallback(
    (videoId: string): boolean => {
      let newlyLiked = false;
      setLikedVideoIds((prev) => {
        const already = prev.includes(videoId);
        const res = toggleWebVideoLike(prev, videoId, true);
        newlyLiked = !already && res.liked;
        if (newlyLiked) persistLikes(res.likedIds);
        return res.likedIds;
      });
      if (newlyLiked) recordVideoSignal({ videoId, type: 'like' });
      return true;
    },
    [persistLikes]
  );

  const getPinsForVideo = useCallback(
    (videoId: string, sourceId: string, mediaVersion: string) =>
      filterWebPinsForSource(pinnedMoments, videoId, sourceId, mediaVersion),
    [pinnedMoments]
  );

  const pinVideoMoment = useCallback(
    (input: {
      videoId: string;
      sourceId: string;
      mediaVersion: string;
      productId: string | null;
      hook: string;
      timestampSec: number;
      durationSec: number;
    }): WebPinnedMoment => {
      let created: WebPinnedMoment | null = null;
      setPinnedMoments((prev) => {
        const res = addWebPinnedMoment(prev, input);
        created = res.created;
        persistPins(res.pins);
        return res.pins;
      });
      success(`Đã ghim mốc ${formatPulseClock(input.timestampSec)}`);
      return (
        created ?? {
          id: `wpin-${input.videoId}-${Math.round(input.timestampSec * 10)}`,
          videoId: input.videoId,
          sourceId: input.sourceId,
          mediaVersion: input.mediaVersion,
          productId: input.productId,
          hook: input.hook,
          timestampSec: input.timestampSec,
          durationSec: input.durationSec,
          createdAt: new Date().toISOString(),
        }
      );
    },
    [persistPins, success]
  );

  const removePinnedMoment = useCallback(
    (pinId: string) => {
      setPinnedMoments((prev) => {
        const target = prev.find((p) => p.id === pinId) ?? null;
        if (!target) return prev;
        const next = prev.filter((p) => p.id !== pinId);
        setLastRemovedPin(target);
        persistPins(next);
        return next;
      });
      info('Đã bỏ ghim khoảnh khắc (có thể hoàn tác).');
    },
    [info, persistPins]
  );

  const undoRemovePinnedMoment = useCallback(() => {
    if (!lastRemovedPin) return;
    const item = lastRemovedPin;
    setPinnedMoments((prev) => {
      if (prev.some((p) => p.id === item.id)) return prev;
      const next = [item, ...prev].slice(0, 30);
      persistPins(next);
      return next;
    });
    setLastRemovedPin(null);
    success(`Đã khôi phục mốc ${formatPulseClock(item.timestampSec)}`);
  }, [lastRemovedPin, persistPins, success]);

  const value = useMemo<WebPulseContextValue>(
    () => ({
      pulseHydrated,
      likedVideoIds,
      isVideoLiked,
      toggleLikeVideo,
      likeVideoForce,
      pinnedMoments,
      getPinsForVideo,
      pinVideoMoment,
      removePinnedMoment,
      undoRemovePinnedMoment,
      lastRemovedPin,
    }),
    [
      pulseHydrated,
      likedVideoIds,
      isVideoLiked,
      toggleLikeVideo,
      likeVideoForce,
      pinnedMoments,
      getPinsForVideo,
      pinVideoMoment,
      removePinnedMoment,
      undoRemovePinnedMoment,
      lastRemovedPin,
    ]
  );

  return <WebPulseContext.Provider value={value}>{children}</WebPulseContext.Provider>;
}

export function useWebPulse(): WebPulseContextValue {
  const ctx = useContext(WebPulseContext);
  if (!ctx) throw new Error('useWebPulse must be used within WebPulseProvider');
  return ctx;
}
