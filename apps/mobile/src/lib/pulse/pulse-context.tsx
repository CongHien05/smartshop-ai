import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAppStore } from '@/features/store/app-store';
import { useNoel } from '@/lib/noel/noel-store';
import { crossPlatformPersistence, triggerLightHaptic } from '@/lib/noel/native-persistence';
import type { VideoCard } from '@/lib/types';
import {
  addPinnedMomentRecord,
  applyVideoLikeToggle,
  buildPulseLikedKey,
  buildPulsePinsKey,
  filterPinsForMediaSource,
  formatPulseClock,
  parseStoredLikedVideos,
  parseStoredPinnedMoments,
  removePinnedMomentById,
  restorePinnedMoment,
  type PinnedVideoMoment,
} from './pulse-store';
import { buildPulseAwareFeed } from './pulse-media';

interface PulseContextValue {
  hydrated: boolean;
  pulseFeedVideos: VideoCard[];
  likedVideoIds: string[];
  isVideoLiked: (videoId: string) => boolean;
  toggleLikeVideo: (videoId: string) => boolean;
  likeVideoForce: (videoId: string) => boolean;
  pinnedMoments: PinnedVideoMoment[];
  getPinsForVideo: (videoId: string, sourceId: string, mediaVersion: string) => PinnedVideoMoment[];
  pinVideoMoment: (input: {
    videoId: string;
    sourceId: string;
    mediaVersion: string;
    productId: string | null;
    hook: string;
    timestampSec: number;
    durationSec: number;
  }) => PinnedVideoMoment;
  removePinnedMoment: (pinId: string) => void;
  undoRemovePinnedMoment: () => void;
  lastRemovedPin: PinnedVideoMoment | null;
}

const PulseContext = createContext<PulseContextValue | null>(null);

export function PulseProvider({ children }: { children: React.ReactNode }) {
  const { profile, catalogVideos, showToast, recordSignal } = useAppStore();
  const { appMode, isDemoMode, effectiveReducedMotion } = useNoel();
  const userScope = profile?.id ?? 'guest';
  const scopeKey = `${appMode}:${userScope}`;

  const [hydrated, setHydrated] = useState(false);
  const [likedVideoIds, setLikedVideoIds] = useState<string[]>([]);
  const [pinnedMoments, setPinnedMoments] = useState<PinnedVideoMoment[]>([]);
  const [lastRemovedPin, setLastRemovedPin] = useState<PinnedVideoMoment | null>(null);

  const prevScopeRef = useRef(scopeKey);
  const hydratedScopeRef = useRef<string | null>(null);
  const loadSeqRef = useRef(0);

  useEffect(() => {
    let active = true;
    const reqSeq = ++loadSeqRef.current;
    const scopeChanged = prevScopeRef.current !== scopeKey;
    if (scopeChanged) {
      prevScopeRef.current = scopeKey;
      hydratedScopeRef.current = null;
    }

    const likeKey = buildPulseLikedKey(appMode, userScope);
    const pinKey = buildPulsePinsKey(appMode, userScope);

    void Promise.all([
      crossPlatformPersistence.getItem(likeKey),
      crossPlatformPersistence.getItem(pinKey),
    ]).then(([likeStored, pinStored]) => {
      if (!active || loadSeqRef.current !== reqSeq) return;
      const loadedLikes = parseStoredLikedVideos(likeStored.value);
      const loadedPins = parseStoredPinnedMoments(pinStored.value);

      if (scopeChanged) {
        setLastRemovedPin(null);
      }

      setLikedVideoIds((prev) => {
        const merged = scopeChanged
          ? loadedLikes
          : Array.from(new Set([...prev, ...loadedLikes]));
        if (!scopeChanged && prev.length > 0) {
          void crossPlatformPersistence.setItem(likeKey, JSON.stringify(merged));
        }
        return merged;
      });
      setPinnedMoments((prev) => {
        if (scopeChanged) return loadedPins;
        if (prev.length === 0) return loadedPins;
        const existingIds = new Set(prev.map((p) => p.id));
        const merged = [...prev, ...loadedPins.filter((p) => !existingIds.has(p.id))];
        void crossPlatformPersistence.setItem(pinKey, JSON.stringify(merged));
        return merged;
      });
      hydratedScopeRef.current = scopeKey;
      setHydrated(true);
    });

    return () => {
      active = false;
    };
  }, [appMode, scopeKey, userScope]);

  const persistLikes = useCallback(
    (ids: string[]) => {
      if (hydratedScopeRef.current !== scopeKey) return;
      void crossPlatformPersistence.setItem(
        buildPulseLikedKey(appMode, userScope),
        JSON.stringify(ids)
      );
    },
    [appMode, scopeKey, userScope]
  );

  const persistPins = useCallback(
    (pins: PinnedVideoMoment[]) => {
      if (hydratedScopeRef.current !== scopeKey) return;
      void crossPlatformPersistence.setItem(
        buildPulsePinsKey(appMode, userScope),
        JSON.stringify(pins)
      );
    },
    [appMode, scopeKey, userScope]
  );

  const pulseFeedVideos = useMemo(
    () => buildPulseAwareFeed(catalogVideos, isDemoMode),
    [catalogVideos, isDemoMode]
  );

  const isVideoLiked = useCallback(
    (videoId: string) => likedVideoIds.includes(videoId),
    [likedVideoIds]
  );

  const toggleLikeVideo = useCallback(
    (videoId: string): boolean => {
      let nextLiked = false;
      setLikedVideoIds((prev) => {
        const res = applyVideoLikeToggle(prev, videoId, false);
        nextLiked = res.liked;
        persistLikes(res.likedIds);
        return res.likedIds;
      });
      triggerLightHaptic(effectiveReducedMotion);
      if (nextLiked) {
        recordSignal({ videoId, type: 'like' });
      }
      return nextLiked;
    },
    [effectiveReducedMotion, persistLikes, recordSignal]
  );

  const likeVideoForce = useCallback(
    (videoId: string): boolean => {
      let newlyLiked = false;
      setLikedVideoIds((prev) => {
        const already = prev.includes(videoId);
        const res = applyVideoLikeToggle(prev, videoId, true);
        newlyLiked = !already && res.liked;
        if (newlyLiked) persistLikes(res.likedIds);
        return res.likedIds;
      });
      triggerLightHaptic(effectiveReducedMotion);
      if (newlyLiked) {
        recordSignal({ videoId, type: 'like' });
      }
      return true;
    },
    [effectiveReducedMotion, persistLikes, recordSignal]
  );

  const getPinsForVideo = useCallback(
    (videoId: string, sourceId: string, mediaVersion: string) =>
      filterPinsForMediaSource(pinnedMoments, videoId, sourceId, mediaVersion),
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
    }): PinnedVideoMoment => {
      let createdRecord: PinnedVideoMoment | null = null;
      setPinnedMoments((prev) => {
        const res = addPinnedMomentRecord(prev, input);
        createdRecord = res.created;
        persistPins(res.pins);
        return res.pins;
      });
      triggerLightHaptic(effectiveReducedMotion);
      const clock = formatPulseClock(input.timestampSec);
      showToast(`Đã ghim mốc ${clock}`, 'success');
      return (
        createdRecord ?? {
          id: `pin-${input.videoId}-${Math.round(input.timestampSec * 10)}`,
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
    [effectiveReducedMotion, persistPins, showToast]
  );

  const removePinnedMoment = useCallback(
    (pinId: string) => {
      setPinnedMoments((prev) => {
        const res = removePinnedMomentById(prev, pinId);
        if (res.removed) {
          setLastRemovedPin(res.removed);
          persistPins(res.pins);
        }
        return res.pins;
      });
      showToast('Đã bỏ ghim khoảnh khắc (có thể hoàn tác)', 'info');
    },
    [persistPins, showToast]
  );

  const undoRemovePinnedMoment = useCallback(() => {
    if (!lastRemovedPin) return;
    const toRestore = lastRemovedPin;
    setPinnedMoments((prev) => {
      const next = restorePinnedMoment(prev, toRestore);
      persistPins(next);
      return next;
    });
    setLastRemovedPin(null);
    triggerLightHaptic(effectiveReducedMotion);
    showToast(`Đã khôi phục mốc ${formatPulseClock(toRestore.timestampSec)}`, 'success');
  }, [effectiveReducedMotion, lastRemovedPin, persistPins, showToast]);

  const value = useMemo<PulseContextValue>(
    () => ({
      hydrated,
      pulseFeedVideos,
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
      hydrated,
      pulseFeedVideos,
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

  return <PulseContext.Provider value={value}>{children}</PulseContext.Provider>;
}

export function usePulse(): PulseContextValue {
  const ctx = useContext(PulseContext);
  if (!ctx) {
    throw new Error('usePulse must be used inside PulseProvider');
  }
  return ctx;
}
