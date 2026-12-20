import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  PrismPalette,
  TOUCH_TARGET_CONSTANTS,
  contrastRatio,
} from '../theme/prism-palette';
import {
  getNormalizedTrustLensClaims,
  getProductEvidenceBreakdown,
} from '../lib/evidence/evidence-repository';

const MOBILE_ROOT = fs.existsSync(path.resolve('package.json'))
  ? path.resolve('.')
  : path.resolve('apps', 'mobile');
const SRC_ROOT = path.join(MOBILE_ROOT, 'src');

test('Prism palette meets WCAG AA >= 4.5:1 contrast on primary, semantic, and evidence pairs', () => {
  const pairs: [string, string, string][] = [
    ['text/surface', PrismPalette.text, PrismPalette.surface],
    ['text/background', PrismPalette.text, PrismPalette.background],
    ['textSecondary/surface', PrismPalette.textSecondary, PrismPalette.surface],
    ['muted/surface', PrismPalette.muted, PrismPalette.surface],
    ['white/primary', PrismPalette.white, PrismPalette.primary],
    ['white/obsidian', PrismPalette.white, PrismPalette.obsidian],
    ['white/error', PrismPalette.white, PrismPalette.error],
    ['primaryDark/primaryLight', PrismPalette.primaryDark, PrismPalette.primaryLight],
    ['evidenceText/evidenceBg', PrismPalette.evidenceText, PrismPalette.evidenceBg],
    ['evidenceText/white', PrismPalette.evidenceText, PrismPalette.white],
    ['warning/warningBg', PrismPalette.warning, PrismPalette.warningBg],
    ['error/errorBg', PrismPalette.error, PrismPalette.errorBg],
    ['success/successBg', PrismPalette.success, PrismPalette.successBg],
  ];

  for (const [label, fg, bg] of pairs) {
    const ratio = contrastRatio(fg, bg);
    assert.ok(
      ratio >= 4.5,
      `Expected contrast ratio >= 4.5:1 for ${label} (${fg} on ${bg}), got ${ratio}:1`
    );
  }

  assert.equal(TOUCH_TARGET_CONSTANTS.minApplePt, 44);
  assert.equal(TOUCH_TARGET_CONSTANTS.minAndroidDp, 48);
});

test('Core UI primitives export ScreenHeader, FilterChip, ErrorStateView and eliminate nested buttons', () => {
  const mobileUiSrc = fs.readFileSync(path.join(SRC_ROOT, 'components', 'ui', 'MobileUI.tsx'), 'utf8');
  for (const sym of [
    'export function ScreenHeader',
    'export function FilterChip',
    'export function PriceText',
    'export function ErrorStateView',
    'export function SkeletonBlock',
  ]) {
    assert.ok(mobileUiSrc.includes(sym), `MobileUI must export ${sym}`);
  }

  // Ensure previously nested stopPropagation patterns in card touch targets are eliminated
  const noNestedFiles = [
    path.join(SRC_ROOT, 'components', 'ui', 'MobileUI.tsx'),
    path.join(SRC_ROOT, 'components', 'video', 'NativeVideoItem.tsx'),
    path.join(SRC_ROOT, 'app', '(tabs)', 'ai.tsx'),
    path.join(SRC_ROOT, 'app', 'research', 'budget.tsx'),
  ];
  for (const file of noNestedFiles) {
    const src = fs.readFileSync(file, 'utf8');
    assert.ok(
      !src.includes('stopPropagation()'),
      `${file} should not rely on e.stopPropagation() inside nested TouchableOpacity buttons`
    );
  }
});

test('TrustLens claims displayed in UI consistently normalize technical fixtures and separate visual vs catalog claims', () => {
  const normalized = getNormalizedTrustLensClaims();
  assert.ok(normalized.length >= 6);

  // Every visual_demo claim tied to current CC0/CC-BY technical fixtures must NOT claim visual support
  const visualSupported = normalized.filter(
    (c) => c.sourceType === 'visual_demo' && c.verificationStatus === 'supported'
  );
  assert.equal(visualSupported.length, 0);

  // Contradiction on prod-03 smartwatch diving claim must remain intact
  const contradicted = normalized.find((c) => c.id === 'tl-03-2');
  assert.equal(contradicted?.verificationStatus, 'contradicted');

  // Product breakdown cleanly separates visualSupportedCount from catalogSupportedCount
  const prod01 = getProductEvidenceBreakdown('prod-01');
  assert.equal(prod01.visualSupportedCount, 0);
  assert.ok(prod01.catalogSupportedCount >= 1);

  // Verify trustlens hub screen uses the normalized evidence repository helper
  const trustlensSrc = fs.readFileSync(
    path.join(SRC_ROOT, 'app', 'research', 'trustlens.tsx'),
    'utf8'
  );
  assert.ok(trustlensSrc.includes('getNormalizedTrustLensClaims'));
});
