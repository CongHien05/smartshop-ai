import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  FlatList,
  AppState,
  StyleSheet,
  type LayoutChangeEvent,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { MOCK_VIDEOS } from '@/lib/mocks/catalog';
import type { VideoCard } from '@/lib/types';
import NativeVideoItem from '@/components/video/NativeVideoItem';
import { Palette } from '@/theme/tokens';

const VIEWABILITY_CONFIG = {
  itemVisiblePercentThreshold: 65,
};

export default function VideoFeedScreen() {
  const { v, t } = useLocalSearchParams<{ v?: string; t?: string }>();
  const [isScreenFocused, setIsScreenFocused] = useState(true);
  const [containerHeight, setContainerHeight] = useState<number>(0);
  const [appStateActive, setAppStateActive] = useState(AppState.currentState === 'active');

  const initialIdx = v ? Math.max(0, MOCK_VIDEOS.findIndex((item) => item.id === v)) : 0;
  const [activeIndex, setActiveIndex] = useState(initialIdx);
  const listRef = useRef<FlatList<VideoCard>>(null);

  useFocusEffect(
    useCallback(() => {
      setIsScreenFocused(true);
      return () => setIsScreenFocused(false);
    }, [])
  );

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
        setActiveIndex(idx);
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

  const initialSeekSec = t ? Math.max(0, Number(t) || 0) : 0;

  return (
    <View style={styles.container} onLayout={handleLayout}>
      {containerHeight > 0 && (
        <FlatList
          key={v ?? 'feed'}
          ref={listRef}
          data={MOCK_VIDEOS}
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
          removeClippedSubviews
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
              />
            );
          }}
        />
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
