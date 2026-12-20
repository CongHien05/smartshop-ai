import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  LAYOUT_MAX_WIDTH,
  SSR_BASELINE_WIDTH,
  computeProductGridMetrics,
  computeVideoStageMetrics,
} from '../lib/ui/responsive-math';

const MOBILE_ROOT = fs.existsSync(path.resolve('package.json'))
  ? path.resolve('.')
  : path.resolve('apps', 'mobile');
const SRC_ROOT = path.join(MOBILE_ROOT, 'src');

test('V6.2.1-R01: computeProductGridMetrics prevents negative SSR width and oversized desktop cards across 7 viewports', () => {
  // SSR width=0 or NaN must fall back to deterministic positive baseline (never -22px!)
  const ssrZero = computeProductGridMetrics({ containerWidth: 0 });
  assert.equal(ssrZero.containerWidth, SSR_BASELINE_WIDTH);
  assert.ok(ssrZero.cardWidth > 0 && ssrZero.cardWidth <= 200);
  assert.ok(ssrZero.thumbHeight >= 118 && ssrZero.thumbHeight <= 184);

  const expectations: { width: number; expectedCols: number; maxContainer: number }[] = [
    { width: 320, expectedCols: 2, maxContainer: 320 },
    { width: 375, expectedCols: 2, maxContainer: 375 },
    { width: 390, expectedCols: 2, maxContainer: 390 },
    { width: 768, expectedCols: 3, maxContainer: 768 },
    { width: 1024, expectedCols: 4, maxContainer: 1024 },
    { width: 1440, expectedCols: 5, maxContainer: LAYOUT_MAX_WIDTH.home },
    { width: 1920, expectedCols: 5, maxContainer: LAYOUT_MAX_WIDTH.home },
  ];

  for (const vp of expectations) {
    const m = computeProductGridMetrics({ containerWidth: vp.width });
    assert.equal(m.columns, vp.expectedCols, `Expected ${vp.expectedCols} cols at ${vp.width}px`);
    assert.ok(m.containerWidth <= vp.maxContainer, `Container exceeded max at ${vp.width}px`);
    assert.ok(
      m.cardWidth >= 132 && m.cardWidth <= 260,
      `Card width ${m.cardWidth}px out of comfortable range at ${vp.width}px`
    );
    assert.ok(
      m.thumbHeight >= 118 && m.thumbHeight <= 184,
      `Thumb height ${m.thumbHeight}px out of bounded range at ${vp.width}px`
    );
    // Total row width must fit cleanly inside container padding without horizontal overflow
    const rowWidth = m.columns * m.cardWidth + (m.columns - 1) * m.gap;
    assert.ok(
      rowWidth <= m.containerWidth - 32 + 2,
      `Row width ${rowWidth}px overflows container ${m.containerWidth}px at ${vp.width}px`
    );
  }

  // Narrow viewport + accessibility large font drops gracefully to 1 column
  const narrowLargeFont = computeProductGridMetrics({ containerWidth: 320, fontScale: 1.3 });
  assert.equal(narrowLargeFont.columns, 1);
  assert.ok(narrowLargeFont.thumbHeight <= 184);
});

test('V6.2.1-R02: computeVideoStageMetrics stays full-bleed on phones and preserves 9:16 portrait frame on tablet/desktop', () => {
  for (const [w, h] of [
    [320, 640],
    [375, 812],
    [390, 844],
  ]) {
    const stage = computeVideoStageMetrics(w, h);
    assert.equal(stage.isDesktopFramed, false);
    assert.equal(stage.stageWidth, w);
    assert.equal(stage.stageHeight, h);
  }

  for (const [w, h] of [
    [768, 1024],
    [1024, 768],
    [1440, 900],
    [1920, 1080],
  ]) {
    const stage = computeVideoStageMetrics(w, h);
    assert.equal(stage.isDesktopFramed, true);
    assert.ok(
      stage.stageWidth >= 320 && stage.stageWidth <= 440,
      `Desktop video stage width ${stage.stageWidth}px must stay portrait-framed at ${w}x${h}`
    );
    assert.ok(stage.stageHeight >= 480 && stage.stageHeight < h);
    const ratio = stage.stageWidth / stage.stageHeight;
    assert.ok(
      ratio >= 0.4 && ratio <= 0.62,
      `Aspect ratio ${ratio.toFixed(2)} drifted away from 9:16 portrait at ${w}x${h}`
    );
  }
});

test('V6.2.1-H01: SSR hydration & VirtualizedList performance guardrails stay intact', () => {
  const rootLayoutSrc = fs.readFileSync(path.join(SRC_ROOT, 'app', '_layout.tsx'), 'utf8');
  assert.ok(
    rootLayoutSrc.includes("if (Platform.OS === 'web')") && rootLayoutSrc.includes('initialWindowMetrics'),
    'RootLayout must delegate Web safe-area context to ExpoRoot WebSafeAreaProvider and keep initialWindowMetrics on Native'
  );
  assert.ok(
    rootLayoutSrc.includes("Platform.OS !== 'web' && !fontsReady"),
    'RootLayout must not return null during Web hydration when SSR rendered full tree'
  );
  assert.ok(
    !rootLayoutSrc.includes('suppressHydrationWarning'),
    'Must not hide hydration bugs via global suppressHydrationWarning'
  );

  const shopSrc = fs.readFileSync(path.join(SRC_ROOT, 'app', 'shop', '[id].tsx'), 'utf8');
  assert.ok(shopSrc.includes('useHydratedDimensions'), 'ShopDetailScreen must use hydration-safe dimensions');
  assert.ok(shopSrc.includes('computeProductGridMetrics'), 'ShopDetailScreen must compute bounded grid metrics');
  assert.ok(!shopSrc.includes('useWindowDimensions'), 'ShopDetailScreen must not use raw useWindowDimensions');

  const tabsLayoutSrc = fs.readFileSync(path.join(SRC_ROOT, 'app', '(tabs)', '_layout.tsx'), 'utf8');
  assert.ok(tabsLayoutSrc.includes('useHydratedDimensions'), 'Tabs layout must use hydration-safe dimensions');

  const homeSrc = fs.readFileSync(path.join(SRC_ROOT, 'app', '(tabs)', 'index.tsx'), 'utf8');
  assert.ok(homeSrc.includes('useHydratedDimensions'), 'HomeScreen must use hydration-safe dimensions');
  assert.ok(homeSrc.includes('computeProductGridMetrics'), 'HomeScreen must size cards via responsive grid math');
  assert.ok(homeSrc.includes('desktopShell'), 'HomeScreen must constrain max width on desktop');

  const mobileUiSrc = fs.readFileSync(path.join(SRC_ROOT, 'components', 'ui', 'MobileUI.tsx'), 'utf8');
  assert.ok(mobileUiSrc.includes('maxHeight: 196'), 'ProductCardView thumbnail must enforce maxHeight cap');
  assert.ok(!mobileUiSrc.includes('aspectRatio: 1.04'), 'Must remove unbounded 1.04 aspectRatio from productThumb');

  const videoScreenSrc = fs.readFileSync(path.join(SRC_ROOT, 'app', '(tabs)', 'video.tsx'), 'utf8');
  assert.ok(
    videoScreenSrc.includes('useState(true)') && !videoScreenSrc.includes("useState(AppState.currentState === 'active')"),
    'VideoFeedScreen must use deterministic initial appStateActive for SSR consistency'
  );
  assert.ok(videoScreenSrc.includes('maxToRenderPerBatch={1}'), 'Video FlatList must batch 1 item per frame');
  assert.ok(videoScreenSrc.includes('updateCellsBatchingPeriod={60}'), 'Video FlatList must tune cell batching');

  const videoItemSrc = fs.readFileSync(path.join(SRC_ROOT, 'components', 'video', 'NativeVideoItem.tsx'), 'utf8');
  assert.ok(videoItemSrc.includes('React.memo'), 'NativeVideoItem must be memoized to stop list-wide re-renders');
  assert.ok(videoItemSrc.includes('stageFrameDesktop'), 'NativeVideoItem must render portrait desktop stage');

  const storeSrc = fs.readFileSync(path.join(SRC_ROOT, 'features', 'store', 'app-store.tsx'), 'utf8');
  assert.ok(storeSrc.includes('videoResumeMapRef'), 'Video resume tracking must use ref to prevent AppStore churn');
  assert.ok(storeSrc.includes('useMemo'), 'AppStore context value must be memoized');
});
