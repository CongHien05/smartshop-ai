import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const MOBILE_ROOT = fs.existsSync(path.resolve('package.json'))
  ? path.resolve('.')
  : path.resolve('apps', 'mobile');
const APP_ROOT = path.join(MOBILE_ROOT, 'src', 'app');
const COMPONENTS_ROOT = path.join(MOBILE_ROOT, 'src', 'components');

test('All 5 primary tabs exist and TabLayout prevents icon clipping', () => {
  for (const tabFile of ['index.tsx', 'video.tsx', 'ai.tsx', 'cart.tsx', 'account.tsx']) {
    assert.ok(
      fs.existsSync(path.join(APP_ROOT, '(tabs)', tabFile)),
      `Missing tab screen: ${tabFile}`
    );
  }

  const layoutSrc = fs.readFileSync(path.join(APP_ROOT, '(tabs)', '_layout.tsx'), 'utf8');
  assert.ok(!layoutSrc.includes('TabIconPill'), 'Must not wrap tab icon inside oversized inner pill');
  assert.ok(!layoutSrc.includes('paddingHorizontal: 14'), 'Must not force 49px pill into 31px TabBarIcon box');
  assert.ok(layoutSrc.includes('tabBarIconStyle'), 'Must configure explicit tabBarIconStyle box');
  assert.ok(layoutSrc.includes('tabBarHideOnKeyboard: true'), 'Must hide tab bar on keyboard input');
  assert.ok(layoutSrc.includes("'Trợ lý AI'"), 'Concise Vietnamese AI tab label avoids 375px truncation');
  assert.ok(layoutSrc.includes('getAdaptiveTabLabel'), 'Must support adaptive tab labels on small/scaled screens');

  const rootLayoutSrc = fs.readFileSync(path.join(APP_ROOT, '_layout.tsx'), 'utf8');
  assert.ok(rootLayoutSrc.includes('useFonts'), 'RootLayout must await Ionicons font before hiding splash');
  assert.ok(rootLayoutSrc.includes('Ionicons.font'), 'RootLayout must preload Ionicons.font');
});

test('Video player modular architecture configures Android textureView, fallback asset, KeyboardAvoidingView and bounded FlatList', () => {
  const videoFeedSrc = fs.readFileSync(path.join(APP_ROOT, '(tabs)', 'video.tsx'), 'utf8');
  assert.ok(videoFeedSrc.includes('removeClippedSubviews={false}'));
  assert.ok(videoFeedSrc.includes('allocatePlayerSlots'));
  assert.ok(videoFeedSrc.includes('deepLinkSeek'));

  const surfaceSrc = fs.readFileSync(path.join(COMPONENTS_ROOT, 'video', 'VideoPlayerSurface.tsx'), 'utf8');
  assert.ok(surfaceSrc.includes("surfaceType={Platform.OS === 'android' ? 'textureView' : undefined}"));
  assert.ok(surfaceSrc.includes('replaceAsync'));
  assert.ok(surfaceSrc.includes('mountedRef'));
  assert.ok(surfaceSrc.includes('onFirstFrameRender'));
  assert.ok(surfaceSrc.includes('demo-cc0-fallback.mp4'));
  assert.ok(surfaceSrc.includes("width: '100%'") && surfaceSrc.includes("height: '100%'"));

  const sheetSrc = fs.readFileSync(path.join(COMPONENTS_ROOT, 'video', 'VideoEvidenceSheet.tsx'), 'utf8');
  assert.ok(sheetSrc.includes('KeyboardAvoidingView'));
});

test('AI Shopping defaults FairFeed controls inside collapsible modal for clean mobile hierarchy', () => {
  const aiSrc = fs.readFileSync(path.join(APP_ROOT, '(tabs)', 'ai.tsx'), 'utf8');
  assert.ok(aiSrc.includes('useState(false)'), 'FairFeed modal should default collapsed');
  assert.ok(aiSrc.includes('<Modal'), 'FairFeed controls should live in a dedicated modal sheet');
});

test('All form screens apply KeyboardAvoidingView and non-tab detail screens apply bottom safe-area edges', () => {
  const formRoutes = [
    ['auth', 'login.tsx'],
    ['auth', 'register.tsx'],
    ['auth', 'forgot-password.tsx'],
    ['auth', 'reset-password.tsx'],
    ['checkout', 'index.tsx'],
    ['account', 'addresses.tsx'],
    ['seller', 'index.tsx'],
    ['research', 'budget.tsx'],
    ['research', 'intent-pilot.tsx'],
  ];
  for (const segs of formRoutes) {
    const src = fs.readFileSync(path.join(APP_ROOT, ...segs), 'utf8');
    assert.ok(src.includes('KeyboardAvoidingView'), `${segs.join('/')} must include KeyboardAvoidingView`);
    assert.ok(src.includes("edges={['top', 'bottom']}"), `${segs.join('/')} must apply bottom safe-area edge`);
  }

  const cartButtonRoutes = [
    ['product', '[id].tsx'],
    ['shop', '[id].tsx'],
    ['orders', 'index.tsx'],
    ['orders', '[id].tsx'],
    ['research', 'compare.tsx'],
    ['research', 'budget.tsx'],
    ['research', 'intent-pilot.tsx'],
  ];
  for (const segs of cartButtonRoutes) {
    const src = fs.readFileSync(path.join(APP_ROOT, ...segs), 'utf8');
    assert.ok(src.includes('HeaderCartButton'), `${segs.join('/')} must render live HeaderCartButton badge`);
  }
});
