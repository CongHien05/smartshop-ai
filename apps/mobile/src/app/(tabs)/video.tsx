import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  FlatList,
  AppState,
  StyleSheet,
  type LayoutChangeEvent,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { VideoCard } from '@/lib/types';
import { useAppStore } from '@/features/store/app-store';
import { EmptyStateView } from '@/components/ui/MobileUI';
import NativeVideoItem from '@/components/video/NativeVideoItem';
import { Palette } from '@/theme/tokens';

const VIEWABILITY_CONFIG = {
  itemVisiblePercentThreshold: 65,
};

export default function VideoFeedScreen() {
  const { v, t } = useLocalSearchParams<{ v?: string; t?: string }>();
  const { catalogVideos } = useAppStore();
  const [isScreenFocused, setIsScreenFocused] = useState(true);
  const [containerHeight, setContainerHeight] = useState<number>(0);
  const [appStateActive, setAppStateActive] = useState(AppState.currentState === 'active');

  const initialIdx = v ? Math.max(0, catalogVideos.findIndex((item) => item.id === v)) : 0;
  const [swipedState, setSwipedState] = useState<{ vParam: string | undefined; idx: number }>({
    vParam: v,
    idx: initialIdx,
  });
  const rawActiveIndex = swipedState.vParam === v ? swipedState.idx : initialIdx;
  const activeIndex =
    catalogVideos.length > 0 ? Math.min(Math.max(0, rawActiveIndex), catalogVideos.length - 1) : 0;
  const listRef = useRef<FlatList<VideoCard>>(null);

  useFocusEffect(
    useCallback(() => {
      setIsScreenFocused(true);
      return () => setIsScreenFocused(false);
    }, [])
  );

  // If route params ?v=... change while tab stays mounted, scroll cleanly to that video
  useEffect(() => {
    if (!v || containerHeight <= 0) return;
    const targetIdx = catalogVideos.findIndex((item) => item.id === v);
    if (targetIdx >= 0) {
      listRef.current?.scrollToIndex({ index: targetIdx, animated: false });
    }
  }, [v, containerHeight, catalogVideos]);

  // AppState listener — pause video immediately when backgrounded
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      setAppStateActive(nextState === 'active');
    });
    return () => sub.remove();
  }, []);

  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: { index?: number | null; isViewable?: boolean }[] }) => {
      const idx = viewableItems[0]?.index;
      if (typeof idx === 'number') {
        setSwipedState({ vParam: v, idx });
      }
    },
    [v]
  );

  const handleLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    if (h > 0 && Math.abs(h - containerHeight) > 1) {
      setContainerHeight(h);
    }
  };

  const initialSeekSec = t ? Math.max(0, Number(t) || 0) : 0;
  const seekRequestKey = `${v ?? 'feed'}:${initialSeekSec}`;

  return (
    <View style={styles.container} onLayout={handleLayout}>
      {isScreenFocused && <StatusBar style="light" />}
      {containerHeight > 0 && catalogVideos.length === 0 ? (
        <View style={{ flex: 1, justifyContent: 'center', padding: 20 }}>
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
          windowSize={3}
          maxToRenderPerBatch={2}
          initialNumToRender={1}
          removeClippedSubviews={false}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={VIEWABILITY_CONFIG}
          renderItem={({ item, index }) => {
            const isActive = index === activeIndex && isScreenFocused && appStateActive;
            const seekSec = item.id === v ? initialSeekSec : 0;
            return (
              <NativeVideoItem
                video={item}
                height={containerHeight}
                isActive={isActive}
                initialSeekSec={seekSec}
                seekRequestKey={seekRequestKey}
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
  container: {
    flex: 1,
    backgroundColor: Palette.videoBg,
  },
});
