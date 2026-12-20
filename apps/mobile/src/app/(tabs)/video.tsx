import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  AppState,
  Platform,
  TouchableOpacity,
  StyleSheet,
  type LayoutChangeEvent,
  type ListRenderItem,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { VideoCard } from '@/lib/types';
import { useAppStore } from '@/features/store/app-store';
import { EmptyStateView } from '@/components/ui/MobileUI';
import NativeVideoItem from '@/components/video/NativeVideoItem';
import {
  allocatePlayerSlots,
  validateSeekTarget,
  type SeekRequest,
} from '@/lib/video/playback-coordinator';
import { resolveVideoResumeState } from '@/lib/video/video-session-store';
import { computeVideoStageMetrics } from '@/lib/ui/responsive';
import { Palette, Radius } from '@/theme/tokens';

const VIEWABILITY_CONFIG = {
  itemVisiblePercentThreshold: 65,
};

export default function VideoFeedScreen() {
  const insets = useSafeAreaInsets();
  const { v, t, req } = useLocalSearchParams<{ v?: string; t?: string; req?: string }>();
  const {
    catalogVideos,
    getLastActiveVideoId,
    setLastActiveVideoId,
    getVideoResume,
    getVideoResumeMap,
  } = useAppStore();

  const routeRequestSignature = v ? `${v}|${t ?? ''}|${req ?? '0'}` : null;

  const [isScreenFocused, setIsScreenFocused] = useState(true);
  const [containerSize, setContainerSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  // Deterministic initial `true` avoids SSR vs Client AppState.currentState mismatch
  const [appStateActive, setAppStateActive] = useState(true);
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(() =>
    getLastActiveVideoId()
  );
  const [readyVideoId, setReadyVideoId] = useState<string | null>(null);
  const [consumedRouteSignatures, setConsumedRouteSignatures] = useState<string[]>([]);
  const [dismissedNotice, setDismissedNotice] = useState<string | null>(null);

  const listRef = useRef<FlatList<VideoCard>>(null);
  const positionsRef = useRef<Map<string, number>>(new Map());
  const routeSigRef = useRef<string | null>(routeRequestSignature);
  const programmaticScrollUntilRef = useRef<number>(0);
  const lastWheelNavAtRef = useRef<number>(0);

  useEffect(() => {
    routeSigRef.current = routeRequestSignature;
  }, [routeRequestSignature]);

  const videoIds = useMemo(() => catalogVideos.map((item) => item.id), [catalogVideos]);

  const isRouteRequestActive = Boolean(
    routeRequestSignature && !consumedRouteSignatures.includes(routeRequestSignature)
  );

  const resumeResolution = useMemo(
    () =>
      resolveVideoResumeState({
        validVideoIds: videoIds,
        routeVideoId: isRouteRequestActive ? v : undefined,
        lastActiveVideoId: selectedVideoId,
        resumeMap: getVideoResumeMap(),
      }),
    [videoIds, isRouteRequestActive, v, selectedVideoId, getVideoResumeMap]
  );

  const activeVideoId = resumeResolution.targetVideoId;

  const slots = useMemo(
    () =>
      allocatePlayerSlots({
        videoIds,
        activeVideoId,
        activeReadyForPreload: activeVideoId !== null && readyVideoId === activeVideoId,
        isScreenFocused,
        appStateActive,
      }),
    [videoIds, activeVideoId, readyVideoId, isScreenFocused, appStateActive]
  );

  // Purely derived opaque route seek request (never overwrites resume once consumed)
  const deepLinkSeek = useMemo<{ videoId: string; request: SeekRequest } | null>(() => {
    if (!isRouteRequestActive || !v || t === undefined) return null;
    const vid = catalogVideos.find((item) => item.id === v);
    if (!vid) return null;
    const parsed = Number(t);
    const check = validateSeekTarget({
      seconds: parsed,
      durationSec: vid.duration_ms ? vid.duration_ms / 1000 : null,
      kind: 'evidence_deep_link',
    });
    if (!check.ok) return null;
    return {
      videoId: v,
      request: {
        requestId: `route-${v}-${t}-${req ?? '0'}`,
        targetSec: check.clampedSec,
        kind: parsed === 0 ? 'restart_zero' : 'evidence_deep_link',
      },
    };
  }, [isRouteRequestActive, v, t, req, catalogVideos]);

  useFocusEffect(
    useCallback(() => {
      setIsScreenFocused(true);
      const storedLast = getLastActiveVideoId();
      if (storedLast) {
        setSelectedVideoId((prev) => prev ?? storedLast);
      }
      return () => {
        setIsScreenFocused(false);
        const sig = routeSigRef.current;
        if (sig) {
          setConsumedRouteSignatures((prev) => (prev.includes(sig) ? prev : [...prev, sig]));
        }
      };
    }, [getLastActiveVideoId])
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      setAppStateActive(nextState === 'active');
    });
    return () => sub.remove();
  }, []);

  // Scroll smoothly when an unconsumed deep link ?v=... arrives while mounted
  useEffect(() => {
    if (!isRouteRequestActive || !v || containerSize.height <= 0) return;
    const targetIdx = catalogVideos.findIndex((item) => item.id === v);
    if (targetIdx >= 0) {
      listRef.current?.scrollToIndex({ index: targetIdx, animated: false });
    }
  }, [isRouteRequestActive, v, req, containerSize.height, catalogVideos]);

  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: { item?: VideoCard; isViewable?: boolean }[] }) => {
      const primary = viewableItems.find((entry) => entry.isViewable && entry.item);
      if (primary?.item) {
        const nextId = primary.item.id;
        setSelectedVideoId((prev) => (prev === nextId ? prev : nextId));
        setLastActiveVideoId(nextId);
        const sig = routeSigRef.current;
        if (sig && !sig.startsWith(`${nextId}|`)) {
          setConsumedRouteSignatures((prev) => (prev.includes(sig) ? prev : [...prev, sig]));
        }
      }
    },
    [setLastActiveVideoId]
  );

  const handleLayout = useCallback((e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    const h = Math.round(e.nativeEvent.layout.height);
    if (w > 0 && h > 0) {
      setContainerSize((prev) =>
        Math.abs(prev.width - w) > 1 || Math.abs(prev.height - h) > 1
          ? { width: w, height: h }
          : prev
      );
    }
  }, []);

  const handleFirstFrameReady = useCallback((videoId: string) => {
    setReadyVideoId((prev) => (prev === videoId ? prev : videoId));
  }, []);

  const handlePositionUpdate = useCallback((videoId: string, sec: number) => {
    positionsRef.current.set(videoId, sec);
  }, []);

  const getSavedPosition = useCallback(
    (videoId: string) => {
      const livePos = positionsRef.current.get(videoId);
      if (typeof livePos === 'number') return livePos;
      return getVideoResume(videoId)?.positionSec ?? 0;
    },
    [getVideoResume]
  );

  const stageMetrics = useMemo(
    () => computeVideoStageMetrics(containerSize.width, containerSize.height),
    [containerSize.width, containerSize.height]
  );

  const keyExtractor = useCallback((item: VideoCard) => item.id, []);

  const getItemLayout = useCallback(
    (_: ArrayLike<VideoCard> | null | undefined, index: number) => ({
      length: containerSize.height,
      offset: containerSize.height * index,
      index,
    }),
    [containerSize.height]
  );

  const renderItem = useCallback<ListRenderItem<VideoCard>>(
    ({ item }) => {
      const isActive = item.id === slots.activeVideoId && isScreenFocused && appStateActive;
      const allocated = slots.allocatedVideoIds.includes(item.id);
      const extSeek =
        deepLinkSeek && deepLinkSeek.videoId === item.id ? deepLinkSeek.request : null;
      return (
        <NativeVideoItem
          video={item}
          height={containerSize.height}
          stageWidth={stageMetrics.stageWidth}
          stageHeight={stageMetrics.stageHeight}
          isDesktopFramed={stageMetrics.isDesktopFramed}
          isActive={isActive}
          allocated={allocated}
          isScreenFocused={isScreenFocused}
          appStateActive={appStateActive}
          getResumeContext={getVideoResume}
          getSavedPosition={getSavedPosition}
          externalSeekRequest={extSeek}
          onFirstFrameReady={handleFirstFrameReady}
          onPositionUpdate={handlePositionUpdate}
        />
      );
    },
    [
      slots.activeVideoId,
      slots.allocatedVideoIds,
      isScreenFocused,
      appStateActive,
      deepLinkSeek,
      containerSize.height,
      stageMetrics.stageWidth,
      stageMetrics.stageHeight,
      stageMetrics.isDesktopFramed,
      getVideoResume,
      getSavedPosition,
      handleFirstFrameReady,
      handlePositionUpdate,
    ]
  );

  const listExtraData = useMemo(
    () =>
      `${slots.activeVideoId ?? ''}|${slots.allocatedVideoIds.join(',')}|${isScreenFocused ? 1 : 0}|${appStateActive ? 1 : 0}|${deepLinkSeek?.request.requestId ?? ''}|${stageMetrics.stageWidth}x${stageMetrics.stageHeight}`,
    [
      slots.activeVideoId,
      slots.allocatedVideoIds,
      isScreenFocused,
      appStateActive,
      deepLinkSeek?.request.requestId,
      stageMetrics.stageWidth,
      stageMetrics.stageHeight,
    ]
  );

  const activeIndex = useMemo(() => {
    if (!activeVideoId) return 0;
    const idx = catalogVideos.findIndex((item) => item.id === activeVideoId);
    return idx >= 0 ? idx : 0;
  }, [activeVideoId, catalogVideos]);

  const [initialScrollIdx] = useState<number>(() => {
    const startId = v ?? getLastActiveVideoId();
    if (!startId) return 0;
    const idx = catalogVideos.findIndex((item) => item.id === startId);
    return idx >= 0 ? idx : 0;
  });

  const navigateToIndex = useCallback(
    (nextIdx: number) => {
      if (catalogVideos.length === 0 || containerSize.height <= 0) return;
      const clamped = Math.max(0, Math.min(catalogVideos.length - 1, nextIdx));
      const target = catalogVideos[clamped];
      if (!target) return;
      setSelectedVideoId(target.id);
      setLastActiveVideoId(target.id);
      const sig = routeSigRef.current;
      if (sig && !sig.startsWith(`${target.id}|`)) {
        setConsumedRouteSignatures((prev) => (prev.includes(sig) ? prev : [...prev, sig]));
      }
      programmaticScrollUntilRef.current = Date.now() + 550;
      listRef.current?.scrollToOffset({
        offset: clamped * containerSize.height,
        animated: true,
      });
    },
    [catalogVideos, containerSize.height, setLastActiveVideoId]
  );

  // Restore exact Web scroll offset when returning focus to video #2/#3 without fighting handleWebScroll
  useEffect(() => {
    if (Platform.OS !== 'web' || !isScreenFocused || containerSize.height <= 0) return;
    if (activeIndex > 0) {
      programmaticScrollUntilRef.current = Date.now() + 450;
      listRef.current?.scrollToOffset({
        offset: activeIndex * containerSize.height,
        animated: false,
      });
    }
  }, [isScreenFocused, containerSize.height, activeIndex]);

  // Web keyboard (ArrowDown/Up) & debounced mouse-wheel navigation when no input/modal is open
  useEffect(() => {
    if (Platform.OS !== 'web' || !isScreenFocused || typeof window === 'undefined') return undefined;
    const isBlockedByOverlayOrInput = () => {
      const el = document.activeElement as HTMLElement | null;
      const tag = el?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || el?.isContentEditable) return true;
      return Boolean(document.querySelector('[role="dialog"]'));
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (isBlockedByOverlayOrInput()) return;
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        navigateToIndex(activeIndex + 1);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        navigateToIndex(activeIndex - 1);
      }
    };
    const onWheel = (event: WheelEvent) => {
      if (isBlockedByOverlayOrInput()) return;
      if (Math.abs(event.deltaY) < 28) return;
      const now = Date.now();
      if (now - lastWheelNavAtRef.current < 420) return;
      lastWheelNavAtRef.current = now;
      event.preventDefault();
      navigateToIndex(activeIndex + (event.deltaY > 0 ? 1 : -1));
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('wheel', onWheel);
    };
  }, [isScreenFocused, activeIndex, navigateToIndex]);

  const handleWebScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (Platform.OS !== 'web' || containerSize.height <= 0) return;
      if (Date.now() < programmaticScrollUntilRef.current) return;
      const y = e.nativeEvent.contentOffset.y;
      const idx = Math.round(y / containerSize.height);
      const target = catalogVideos[idx];
      if (target && target.id !== activeVideoId) {
        setSelectedVideoId(target.id);
        setLastActiveVideoId(target.id);
      }
    },
    [containerSize.height, catalogVideos, activeVideoId, setLastActiveVideoId]
  );

  const activeNotice =
    resumeResolution.hiddenVideoNotice && resumeResolution.hiddenVideoNotice !== dismissedNotice
      ? resumeResolution.hiddenVideoNotice
      : null;

  return (
    <View style={styles.container} onLayout={handleLayout}>
      {isScreenFocused && <StatusBar style="light" />}
      {activeNotice ? (
        <View style={[styles.noticeBanner, { top: Math.max(insets.top, 10) + 58 }]}>
          <Ionicons name="information-circle-outline" size={16} color="#FDE68A" />
          <Text style={styles.noticeText}>{activeNotice}</Text>
          <TouchableOpacity
            onPress={() => setDismissedNotice(activeNotice)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Đóng thông báo video"
          >
            <Ionicons name="close" size={16} color="#E2E8F0" />
          </TouchableOpacity>
        </View>
      ) : null}
      {containerSize.height > 0 && catalogVideos.length === 0 ? (
        <View style={styles.emptyWrap}>
          <EmptyStateView
            icon="videocam-off-outline"
            title="Hiện chưa có video công khai"
            description="Seller đang ẩn hoặc chưa phát hành video trong phiên này."
            actionLabel="Về Trang chủ"
            onAction={() => router.push('/(tabs)')}
          />
        </View>
      ) : (
        containerSize.height > 0 && (
          <FlatList
            ref={listRef}
            data={catalogVideos}
            keyExtractor={keyExtractor}
            extraData={listExtraData}
            pagingEnabled={Platform.OS !== 'web'}
            snapToInterval={Platform.OS !== 'web' ? containerSize.height : undefined}
            snapToAlignment="start"
            decelerationRate="fast"
            showsVerticalScrollIndicator={false}
            initialScrollIndex={Platform.OS !== 'web' ? initialScrollIdx : undefined}
            getItemLayout={getItemLayout}
            onScroll={Platform.OS === 'web' ? handleWebScroll : undefined}
            scrollEventThrottle={120}
            onScrollToIndexFailed={(info) => {
              setTimeout(() => {
                listRef.current?.scrollToIndex({ index: info.index, animated: false });
              }, 80);
            }}
            windowSize={3}
            maxToRenderPerBatch={1}
            updateCellsBatchingPeriod={60}
            initialNumToRender={1}
            removeClippedSubviews={false}
            onViewableItemsChanged={onViewableItemsChanged}
            viewabilityConfig={VIEWABILITY_CONFIG}
            renderItem={renderItem}
          />
        )
      )}

      {/* Desktop / Tablet side video switcher beside centered 9:16 portrait stage */}
      {stageMetrics.isDesktopFramed && catalogVideos.length > 1 ? (
        <View style={styles.desktopNavDock} pointerEvents="box-none">
          <TouchableOpacity
            onPress={() => navigateToIndex(activeIndex - 1)}
            disabled={activeIndex <= 0}
            accessibilityRole="button"
            accessibilityLabel="Video trước"
            style={[styles.desktopNavBtn, activeIndex <= 0 && styles.desktopNavBtnDisabled]}
          >
            <Ionicons name="chevron-up" size={20} color={Palette.white} />
          </TouchableOpacity>
          <View style={styles.desktopNavCounter}>
            <Text style={styles.desktopNavCounterText}>
              {activeIndex + 1}/{catalogVideos.length}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => navigateToIndex(activeIndex + 1)}
            disabled={activeIndex >= catalogVideos.length - 1}
            accessibilityRole="button"
            accessibilityLabel="Video tiếp theo"
            style={[
              styles.desktopNavBtn,
              activeIndex >= catalogVideos.length - 1 && styles.desktopNavBtnDisabled,
            ]}
          >
            <Ionicons name="chevron-down" size={20} color={Palette.white} />
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Palette.videoBg },
  emptyWrap: { flex: 1, justifyContent: 'center', padding: 20, maxWidth: 560, width: '100%', alignSelf: 'center' },
  noticeBanner: {
    position: 'absolute',
    left: 16,
    right: 16,
    maxWidth: 440,
    alignSelf: 'center',
    zIndex: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(15,23,42,0.9)',
    borderWidth: 1,
    borderColor: 'rgba(251,191,36,0.45)',
    borderRadius: Radius.lg,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  noticeText: {
    flex: 1,
    color: '#F8FAFC',
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
  },
  desktopNavDock: {
    position: 'absolute',
    right: 24,
    top: '50%',
    transform: [{ translateY: -66 }],
    alignItems: 'center',
    gap: 8,
    zIndex: 25,
  },
  desktopNavBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(15,23,42,0.82)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  desktopNavBtnDisabled: {
    opacity: 0.35,
  },
  desktopNavCounter: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(15,23,42,0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  desktopNavCounterText: {
    color: '#E2E8F0',
    fontSize: 11,
    fontWeight: '800',
  },
});
