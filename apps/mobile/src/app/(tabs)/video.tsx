import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  FlatList,
  AppState,
  Platform,
  StyleSheet,
  type LayoutChangeEvent,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { VideoCard } from '@/lib/types';
import { useAppStore } from '@/features/store/app-store';
import { isLikelyExpoWebCorsError } from '@/lib/commerce/v8-helpers';
import { EmptyStateView, ErrorStateView } from '@/components/ui/MobileUI';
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
  const { catalogVideos, catalogError, reloadCatalog } = useAppStore();
  const webCorsBlocked = isLikelyExpoWebCorsError(catalogError, Platform.OS);

  const [isScreenFocused, setIsScreenFocused] = useState(true);
  const [containerHeight, setContainerHeight] = useState<number>(0);
  const [appStateActive, setAppStateActive] = useState(AppState.currentState === 'active');
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(v ?? null);
  const [readyVideoId, setReadyVideoId] = useState<string | null>(null);

  const listRef = useRef<FlatList<VideoCard>>(null);
  const positionsRef = useRef<Map<string, number>>(new Map());

  const videoIds = useMemo(() => catalogVideos.map((item) => item.id), [catalogVideos]);

  const activeVideoId = resolveActiveVideoId({
    videoIds,
    routeVideoId: v,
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

  // Scroll smoothly when deep link ?v=... changes while mounted
  useEffect(() => {
    if (!v || containerHeight <= 0) return;
    const targetIdx = catalogVideos.findIndex((item) => item.id === v);
    if (targetIdx >= 0) {
      listRef.current?.scrollToIndex({ index: targetIdx, animated: false });
    }
  }, [v, req, containerHeight, catalogVideos]);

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
      {containerHeight > 0 && catalogVideos.length === 0 ? (
        <View style={styles.emptyWrap}>
          {catalogError ? (
            <ErrorStateView
              title={webCorsBlocked ? 'Video Mobile cần chạy trên Expo Go' : 'Không tải được danh sách video'}
              description={
                webCorsBlocked
                  ? 'Trình duyệt Expo Web bị chính sách CORS chặn khi gọi trực tiếp máy chủ thử nghiệm. Hãy mở Web Next.js (localhost:3000/video) hoặc quét QR Expo Go trên điện thoại.'
                  : catalogError
              }
              onRetry={() => void reloadCatalog()}
              retryLabel="Thử tải lại"
            />
          ) : (
            <EmptyStateView
              icon="videocam-off-outline"
              title="Hiện chưa có video công khai"
              description="Seller đang ẩn hoặc chưa phát hành video trong phiên này."
              actionLabel="Về Trang chủ"
              onAction={() => router.push('/(tabs)')}
            />
          )}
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
});
