// ============================================================
// HYDRATION-SAFE RESPONSIVE LAYOUT HOOKS (Mobile + Expo Web)
// ============================================================

import { useSyncExternalStore } from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import {
  SSR_BASELINE_FONT_SCALE,
  SSR_BASELINE_HEIGHT,
  SSR_BASELINE_WIDTH,
} from './responsive-math';

export {
  LAYOUT_MAX_WIDTH,
  SSR_BASELINE_FONT_SCALE,
  SSR_BASELINE_HEIGHT,
  SSR_BASELINE_WIDTH,
  computeProductGridMetrics,
  computeVideoStageMetrics,
  type LayoutContainerKind,
  type ProductGridMetrics,
  type VideoStageMetrics,
} from './responsive-math';

const subscribeNoop = () => () => {};

/**
 * Returns `false` on SSR and during initial client hydration pass, then `true`
 * immediately after hydration without triggering hydration attribute diffs.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );
}

/**
 * Hydration-safe window dimensions:
 * - On Native (iOS/Android): always returns live window dimensions immediately.
 * - On Web (SSR + initial client hydration): returns deterministic 390x844 baseline,
 *   then seamlessly updates to real viewport dimensions once hydrated.
 */
export function useHydratedDimensions() {
  const dims = useWindowDimensions();
  const hydrated = useHydrated();
  const useBaseline = Platform.OS === 'web' && !hydrated;

  return {
    hydrated: Platform.OS !== 'web' || hydrated,
    width: useBaseline ? SSR_BASELINE_WIDTH : dims.width > 0 ? dims.width : SSR_BASELINE_WIDTH,
    height: useBaseline ? SSR_BASELINE_HEIGHT : dims.height > 0 ? dims.height : SSR_BASELINE_HEIGHT,
    fontScale: useBaseline ? SSR_BASELINE_FONT_SCALE : dims.fontScale > 0 ? dims.fontScale : 1,
  };
}
