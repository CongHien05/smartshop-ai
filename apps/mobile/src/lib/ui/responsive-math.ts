// ============================================================
// PURE DETERMINISTIC RESPONSIVE MATH (zero React Native runtime imports)
// Safe to import in Expo Web SSR, Native runtime & Node unit tests.
// ============================================================

export const SSR_BASELINE_WIDTH = 390;
export const SSR_BASELINE_HEIGHT = 844;
export const SSR_BASELINE_FONT_SCALE = 1;

export const LAYOUT_MAX_WIDTH = {
  home: 1240,
  browse: 1040,
  detail: 1040,
  form: 860,
} as const;

export type LayoutContainerKind = keyof typeof LAYOUT_MAX_WIDTH;

export interface ProductGridMetrics {
  containerWidth: number;
  columns: number;
  cardWidth: number;
  thumbHeight: number;
  gap: number;
}

/**
 * Pure deterministic grid sizing from actual container width (never raw 1920px window / 2).
 * - Clamps effective container to <= 1240px on desktop
 * - Mobile very narrow / large font: 1 col
 * - Mobile standard (320-619px): 2 cols
 * - Tablet (620-899px): 3 cols
 * - Desktop (900-1139px): 4 cols
 * - Wide desktop (>= 1140px): 5 cols
 * - Bounds thumbnail height strictly (124px..184px) so product title, price & CTA stay visible.
 */
export function computeProductGridMetrics(params: {
  containerWidth: number;
  fontScale?: number;
  horizontalPadding?: number;
  gap?: number;
  maxContainerWidth?: number;
}): ProductGridMetrics {
  const maxW = params.maxContainerWidth ?? LAYOUT_MAX_WIDTH.home;
  const pad = params.horizontalPadding ?? 16;
  const gap = params.gap ?? 12;
  const fontScale = params.fontScale && params.fontScale > 0 ? params.fontScale : 1;

  const safeRawWidth =
    Number.isFinite(params.containerWidth) && params.containerWidth > 0
      ? params.containerWidth
      : SSR_BASELINE_WIDTH;
  const boundedContainer = Math.min(safeRawWidth, maxW);
  const innerWidth = Math.max(240, boundedContainer - pad * 2);

  let columns = 2;
  if ((innerWidth < 308 && fontScale >= 1.25) || fontScale >= 1.45) {
    columns = 1;
  } else if (innerWidth >= 1120) {
    columns = 5;
  } else if (innerWidth >= 880) {
    columns = 4;
  } else if (innerWidth >= 600) {
    columns = 3;
  } else {
    columns = 2;
  }

  const cardWidth = Math.max(
    132,
    Math.floor((innerWidth - gap * (columns - 1)) / columns)
  );

  // Cap thumbnail height strictly so desktop/tablet cards show title, price & CTA above the fold
  const maxThumb = columns >= 4 ? 144 : 168;
  const thumbHeight = Math.min(maxThumb, Math.max(118, Math.round(cardWidth * 0.78)));

  return {
    containerWidth: boundedContainer,
    columns,
    cardWidth,
    thumbHeight,
    gap,
  };
}

export interface VideoStageMetrics {
  stageWidth: number;
  stageHeight: number;
  isDesktopFramed: boolean;
}

/**
 * Keeps 9:16 portrait video framed cleanly on tablet/desktop viewports instead of stretching
 * edge-to-edge across 1440px-1920px screens, while staying full-bleed on phones (<= 540px).
 */
export function computeVideoStageMetrics(
  viewportWidth: number,
  viewportHeight: number
): VideoStageMetrics {
  const safeW = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : SSR_BASELINE_WIDTH;
  const safeH = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : SSR_BASELINE_HEIGHT;

  if (safeW <= 540) {
    return {
      stageWidth: safeW,
      stageHeight: safeH,
      isDesktopFramed: false,
    };
  }

  const verticalPad = 24;
  const stageHeight = Math.max(480, safeH - verticalPad);
  const idealWidth = Math.round(stageHeight * (9 / 16));
  const stageWidth = Math.min(440, Math.max(320, Math.min(idealWidth, safeW - 32)));

  return {
    stageWidth,
    stageHeight,
    isDesktopFramed: true,
  };
}
