import { useSyncExternalStore } from 'react';
import { Platform, useWindowDimensions, type ViewStyle } from 'react-native';
import { Spacing } from '@/theme/tokens';

const noopSubscribe = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

export const MAX_CONTENT_WIDTH = 1120;

export function useResponsiveGrid() {
  const { width: rawWidth, fontScale } = useWindowDimensions();
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    getClientHydrated,
    getServerHydrated
  );

  // Giữ kích thước nhất quán trong SSR lần đầu của Expo Web rồi cập nhật khi hydrate
  const effectiveWidth = Platform.OS === 'web' && !hydrated ? 390 : Math.max(320, rawWidth);
  const containerWidth = Math.min(effectiveWidth, MAX_CONTENT_WIDTH);
  const isNarrow = containerWidth < 360;
  const isTablet = containerWidth >= 720;
  const isDesktop = containerWidth >= 1040;

  let columns = 2;
  if ((containerWidth < 340 && fontScale >= 1.25) || fontScale >= 1.45) {
    columns = 1;
  } else if (containerWidth >= 1040) {
    columns = 4;
  } else if (containerWidth >= 720) {
    columns = 3;
  }

  const horizontalPadding = Spacing.lg * 2;
  const gapTotal = Spacing.md * (columns - 1);
  const cardWidth = Math.max(
    140,
    Math.floor((containerWidth - horizontalPadding - gapTotal) / columns)
  );

  const maxContainerStyle: ViewStyle = {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    alignSelf: 'center',
  };

  return {
    hydrated,
    width: effectiveWidth,
    containerWidth,
    columns,
    cardWidth,
    isNarrow,
    isTablet,
    isDesktop,
    maxContainerStyle,
  };
}
