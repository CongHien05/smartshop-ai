import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  AppState,
  TouchableOpacity,
  StyleSheet,
  type LayoutChangeEvent,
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
import { Palette, Radius } from '@/theme/tokens';

const VIEWABILITY_CONFIG = {
  itemVisiblePercentThreshold: 65,
};

export default function VideoFeedScreen() {
  const insets = useSafeAreaInsets();
  const { v, t, req } = useLocalSearchParams<{ v?: string; t?: string; req?: string }>();
  const { catalogVideos, lastActiveVideoId, setLastActiveVideoId, videoResumeMap } = useAppStore();

  const routeRequestSignature = v ? `${v}|${t ?? ''}|${req ?? '0'}` : null;

  const [isScreenFocused, setIsScreenFocused] = useState(true);
  const [containerHeight, setContainerHeight] = useState<number>(0);
  const [appStateActive, setAppStateActive] = useState(AppState.currentState === 'active');
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [readyVideoId, setReadyVideoId] = useState<string | null>(null);
  const [consumedRouteSignatures, setConsumedRouteSignatures] = useState<string[]>([]);
  const [dismissedNotice, setDismissedNotice] = useState<string | null>(null);

  const listRef = useRef<FlatList<VideoCard>>(null);
  const positionsRef = useRef<Map<string, number>>(new Map());
  const routeSigRef = useRef<string | null>(routeRequestSignature);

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
        lastActiveVideoId: selectedVideoId ?? lastActiveVideoId,
        resumeMap: videoResumeMap,
      }),
    [videoIds, isRouteRequestActive, v, selectedVideoId, lastActiveVideoId, videoResumeMap]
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
      return () => {
        setIsScreenFocused(false);
        const sig = routeSigRef.current;
        if (sig) {
          setConsumedRouteSignatures((prev) => (prev.includes(sig) ? prev : [...prev, sig]));
        }
      };
    }, [])
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      setAppStateActive(nextState === 'active');
    });
    return () => sub.remove();
  }, []);

  // Scroll smoothly when an unconsumed deep link ?v=... arrives while mounted
  useEffect(() => {
    if (!isRouteRequestActive || !v || containerHeight <= 0) return;
    const targetIdx = catalogVideos.findIndex((item) => item.id === v);
    if (targetIdx >= 0) {
      listRef.current?.scrollToIndex({ index: targetIdx, animated: false });
    }
  }, [isRouteRequestActive, v, req, containerHeight, catalogVideos]);

  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: { item?: VideoCard; isViewable?: boolean }[] }) => {
      const primary = viewableItems.find((entry) => entry.isViewable && entry.item);
      if (primary?.item) {
        const nextId = primary.item.id;
        setSelectedVideoId(nextId);
        setLastActiveVideoId(nextId);
        const sig = routeSigRef.current;
        if (sig && !sig.startsWith(`${nextId}|`)) {
          setConsumedRouteSignatures((prev) => (prev.includes(sig) ? prev : [...prev, sig]));
        }
      }
    },
    [setLastActiveVideoId]
  );

  const handleLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    if (h > 0 && Math.abs(h - containerHeight) > 1) {
      setContainerHeight(h);
    }
  };

  const handleFirstFrameReady = useCallback((videoId: string) => {
    setReadyVideoId(videoId);
  }, []);

  const handlePositionUpdate = useCallback((videoId: string, sec: number) => {
    positionsRef.current.set(videoId, sec);
  }, []);

  const getSavedPosition = useCallback(
    (videoId: string) => {
      const livePos = positionsRef.current.get(videoId);
      if (typeof livePos === 'number') return livePos;
      return videoResumeMap[videoId]?.positionSec ?? 0;
    },
    [videoResumeMap]
  );

  const initialIdx = activeVideoId
    ? Math.max(0, catalogVideos.findIndex((item) => item.id === activeVideoId))
    : 0;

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
      {containerHeight > 0 && catalogVideos.length === 0 ? (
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
        containerHeight > 0 && (
          <FlatList
            ref={listRef}
            data={catalogVideos}
            keyExtractor={(item) => item.id}
            pagingEnabled
            snapToInterval={containerHeight}
            snapToAlignment="start"
            decelerationRate="fast"
            showsVerticalScrollIndicator={false}
            initialScrollIndex={initialIdx}
            getItemLayout={(_, index) => ({
              length: containerHeight,
              offset: containerHeight * index,
              index,
            })}
            onScrollToIndexFailed={(info) => {
              setTimeout(() => {
                listRef.current?.scrollToIndex({ index: info.index, animated: false });
              }, 80);
            }}
            windowSize={3}
            maxToRenderPerBatch={2}
            initialNumToRender={1}
            removeClippedSubviews={false}
            onViewableItemsChanged={onViewableItemsChanged}
            viewabilityConfig={VIEWABILITY_CONFIG}
            renderItem={({ item }) => {
              const isActive = item.id === slots.activeVideoId && isScreenFocused && appStateActive;
              const allocated = slots.allocatedVideoIds.includes(item.id);
              const extSeek =
                deepLinkSeek && deepLinkSeek.videoId === item.id ? deepLinkSeek.request : null;
              return (
                <NativeVideoItem
                  video={item}
                  height={containerHeight}
                  isActive={isActive}
                  allocated={allocated}
                  isScreenFocused={isScreenFocused}
                  appStateActive={appStateActive}
                  resumeContext={videoResumeMap[item.id] ?? null}
                  getSavedPosition={getSavedPosition}
                  externalSeekRequest={extSeek}
                  onFirstFrameReady={handleFirstFrameReady}
                  onPositionUpdate={handlePositionUpdate}
                />
              );
            }}
          />
        )
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Palette.videoBg },
  emptyWrap: { flex: 1, justifyContent: 'center', padding: 20 },
  noticeBanner: {
    position: 'absolute',
    left: 16,
    right: 16,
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
});
