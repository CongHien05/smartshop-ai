import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isPublicRoute,
  buildEdgeUrl,
  getEdgeFunctionName,
  isPlaybackUrlExpired,
  describeApiError,
} from '../lib/api/routing';
import { answerThisMoment } from '../lib/ask-this-moment';

test('Route công khai/bảo vệ ánh xạ đúng Edge Function theo API Design v1.0', () => {
  assert.equal(isPublicRoute('GET', '/products'), true);
  assert.equal(isPublicRoute('GET', '/products/abc?x=1'), true);
  assert.equal(isPublicRoute('GET', '/videos/feed'), true);
  assert.equal(isPublicRoute('GET', '/videos/v1/playback'), true);
  assert.equal(isPublicRoute('POST', '/products'), false);
  assert.equal(isPublicRoute('GET', '/cart'), false);
  assert.equal(isPublicRoute('GET', '/seller/products'), false);
  assert.equal(getEdgeFunctionName('POST', '/checkout'), 'api-v1-private');
  assert.equal(getEdgeFunctionName('GET', '/shops/s1'), 'api-v1-public');
});

test('buildEdgeUrl thay tiền tố đúng một lần và không dùng localhost proxy', () => {
  assert.equal(
    buildEdgeUrl('https://abc.supabase.co/', 'GET', '/products'),
    'https://abc.supabase.co/functions/v1/api-v1-public/products'
  );
  assert.equal(
    buildEdgeUrl('https://abc.supabase.co', 'POST', '/checkout'),
    'https://abc.supabase.co/functions/v1/api-v1-private/checkout'
  );
});

test('Signed URL hết hạn được nhận diện và có thông báo lỗi tiếng Việt', () => {
  const now = Date.parse('2026-12-01T10:00:00Z');
  assert.equal(isPlaybackUrlExpired('2026-12-01T10:00:10Z', 15000, now), true);
  assert.equal(isPlaybackUrlExpired('2026-12-01T10:05:00Z', 15000, now), false);
  assert.equal(isPlaybackUrlExpired('khong-hop-le', 15000, now), true);
  assert.ok(describeApiError({ code: 'MULTIPLE_SELLERS', message: 'x' }).includes('một cửa hàng'));
});

test('Ask This Moment chỉ trả lời từ bằng chứng có sẵn và không bịa khi thiếu', () => {
  const ok = answerThisMoment({ videoId: 'vid-03', currentTimeSec: 12, question: 'Đồng hồ chống nước thế nào?' });
  assert.equal(ok.status, 'grounded');
  assert.ok(ok.citations.length > 0);
  assert.ok(ok.citations.every((c) => c.claim.videoId === 'vid-03'));

  const none = answerThisMoment({ videoId: 'vid-03', currentTimeSec: 1, question: 'xyzkhongtontai' });
  assert.equal(none.status, 'insufficient');
  assert.equal(none.citations.length, 0);

  const missingVideo = answerThisMoment({ videoId: 'khong-co', currentTimeSec: 0, question: 'pin' });
  assert.equal(missingVideo.status, 'insufficient');
});
