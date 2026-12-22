import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  ActivityIndicator,
  View,
  FlatList,
  AppState,
  Pressable,
  StyleSheet,
  Text,
  type LayoutChangeEvent,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { VideoCard } from '@/lib/types';
import { useAppStore } from '@/features/store/app-store';
import { EmptyStateView } from '@/components/ui/MobileUI';
import NativeVideoItem from '@/components/video/NativeVideoItem';
import {
  allocatePlayerSlots,
  resolveActiveVideoId,
  validateSeekTarget,
  type SeekRequest,
} from '@/lib/video/playback-coordinator';
import { Palette } from '@/theme/tokens';

const VIEWABILITY_CONFIG = {
  itemVisiblePercentThreshold: 65,
};

export default function VideoFeedScreen() {
  const { v, t, req } = useLocalSearchParams<{ v?: string; t?: string; req?: string }>();
  const { catalogVideos, videoFeedLoading, videoFeedError, videoFeedHasMore, loadMoreVideos, retryVideoFeed } = useAppStore();

  const [isScreenFocused, setIsScreenFocused] = useState(true);
  const [containerHeight, setContainerHeight] = useState<number>(0);
  const [appStateActive, setAppStateActive] = useState(AppState.currentState === 'active');
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(v ?? null);
  const [readyVideoId, setReadyVideoId] = useState<string | null>(null);

  const listRef = useRef<FlatList<VideoCard>>(null);
  const positionsRef = useRef<Map<string, number>>(new Map());

  const videoIds = useMemo(() => catalogVideos.map((item) => item.id), [catalogVideos]);
  const targetIndex = v ? videoIds.indexOf(v) : -1;

  const activeVideoId = resolveActiveVideoId({
    videoIds,
    currentActiveVideoId: selectedVideoId,
  });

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

  // Purely derived opaque route seek request (works cleanly on repeated identical t and t=0 without setState-in-effect)
  const deepLinkSeek = useMemo<{ videoId: string; request: SeekRequest } | null>(() => {
    if (!v || t === undefined) return null;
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
  }, [v, t, req, catalogVideos]);

  useFocusEffect(
    useCallback(() => {
      setIsScreenFocused(true);
      return () => setIsScreenFocused(false);
    }, [])
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      setAppStateActive(nextState === 'active');
    });
    return () => sub.remove();
  }, []);

  // Follow cursors until a deep-linked video is in the list.
  useEffect(() => {
    if (v && targetIndex < 0 && isScreenFocused && appStateActive &&
        videoFeedHasMore && !videoFeedLoading && !videoFeedError) {
      void loadMoreVideos();
    }
  }, [v, targetIndex, isScreenFocused, appStateActive, videoFeedHasMore, videoFeedLoading, videoFeedError, loadMoreVideos]);

  useEffect(() => {
    if (targetIndex >= 0 && containerHeight > 0) {
      listRef.current?.scrollToIndex({ index: targetIndex, animated: false });
    }
  }, [targetIndex, v, req, containerHeight]);

  const handleEndReached = useCallback(() => {
    if (isScreenFocused && appStateActive) void loadMoreVideos();
  }, [isScreenFocused, appStateActive, loadMoreVideos]);

  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: { item?: VideoCard; isViewable?: boolean }[] }) => {
      const primary = viewableItems.find((entry) => entry.isViewable && entry.item);
      if (primary?.item) {
        setSelectedVideoId(primary.item.id);
      }
    },
    []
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

  const getSavedPosition = useCallback((videoId: string) => {
    return positionsRef.current.get(videoId) ?? 0;
  }, []);

  const initialIdx = activeVideoId
    ? Math.max(0, catalogVideos.findIndex((item) => item.id === activeVideoId))
    : 0;

  return (
    <View style={styles.container} onLayout={handleLayout}>
      {isScreenFocused && <StatusBar style="light" />}
      {containerHeight > 0 && catalogVideos.length === 0 && !videoFeedLoading && !videoFeedError ? (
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
        containerHeight > 0 && catalogVideos.length > 0 && (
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
            onEndReached={handleEndReached}
            onEndReachedThreshold={0.5}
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
      {videoFeedLoading && (
        <View style={styles.feedStatus} pointerEvents="none">
          <ActivityIndicator color="#fff" accessibilityLabel="Đang tải video" />
        </View>
      )}
      {videoFeedError && (
        <View style={styles.feedStatus} pointerEvents="box-none">
          <Pressable accessibilityRole="button" onPress={() => { void retryVideoFeed(); }} style={styles.retry}>
            <Text style={styles.retryLabel}>Không thể tải video. Thử lại</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Palette.videoBg },
  emptyWrap: { flex: 1, justifyContent: 'center', padding: 20 },
  feedStatus: { position: 'absolute', bottom: 20, left: 0, right: 0, alignItems: 'center' },
  retry: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, backgroundColor: Palette.videoBg, borderRadius: 16 },
  retryLabel: { color: '#fff' },
});
