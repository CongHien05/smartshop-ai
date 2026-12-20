import assert from 'node:assert/strict';
import test from 'node:test';
import { uploadSignedVideo } from '../../../../shared/signed-tus';

const origin = 'https://fflaqgakytndxbmrhlkt.supabase.co';
const video = '91ed4e22-5dfe-4f51-88bc-1de40426f069';
const shop = '2d18a3a2-48a3-466b-aa95-ac2700cd1ffa';
const data = new Blob([new Uint8Array(6 * 1024 * 1024 + 3)], { type: 'video/mp4' });
const path = 'videos/' + shop + '/' + video + '/' + data.size + '.mp4';
const grant = {
  transport: 'tus', upload_url: origin + '/storage/v1/upload/resumable?' + new URLSearchParams({ bucketName: 'smartshop-media', objectName: path }),
  upload_token: 'test-signature', expires_at: new Date(Date.now() + 60_000).toISOString(),
};
const config = { origin, publishableKey: 'sb_publishable_local_fixture' };
const endpoint = origin + '/storage/v1/upload/resumable/sign';

test('signed TUS maps the grant to /sign, binds metadata and advances the server offset', async () => {
  let step = 0;
  const location = endpoint + '/unit-fixture';
  const send: typeof fetch = async (input, init) => {
    const headers = new Headers(init?.headers);
    assert.equal(headers.get('x-signature'), grant.upload_token);
    assert.equal(headers.get('apikey'), config.publishableKey);
    assert.equal(headers.get('x-upsert'), 'false');
    assert.equal(headers.get('authorization'), null);
    assert.equal(init?.redirect, 'error');
    assert.equal(init?.credentials, 'omit');
    if (step++ === 0) {
      assert.equal(String(input), endpoint);
      assert.equal(init?.method, 'POST');
      assert.equal(headers.get('Upload-Length'), String(data.size));
      assert.equal(headers.get('Upload-Metadata'), 'bucketName ' + btoa('smartshop-media') + ',objectName ' + btoa(path) + ',contentType ' + btoa('video/mp4'));
      return new Response(null, { status: 201, headers: { Location: location } });
    }
    assert.equal(String(input), location);
    if (step === 2) {
      assert.equal(init?.method, 'HEAD');
      return new Response(null, { status: 200, headers: { 'Upload-Offset': '0' } });
    }
    assert.equal(init?.method, 'PATCH');
    const first = step === 3;
    assert.equal(headers.get('Upload-Offset'), first ? '0' : String(6 * 1024 * 1024));
    assert.equal((init?.body as Blob).size, first ? 6 * 1024 * 1024 : 3);
    return new Response(null, { status: 204, headers: { 'Upload-Offset': String(first ? 6 * 1024 * 1024 : data.size) } });
  };
  await uploadSignedVideo(video, data, grant, config, send);
  assert.equal(step, 4);
});

test('signed TUS refuses to forward an upload token to a foreign Location', async () => {
  let calls = 0;
  const send: typeof fetch = async () => {
    calls++;
    return new Response(null, { status: 201, headers: { Location: 'https://example.test/storage/v1/upload/resumable/sign/foreign' } });
  };
  await assert.rejects(uploadSignedVideo(video, data, grant, config, send));
  assert.equal(calls, 1);
});

test('signed TUS rejects a grant for another object before issuing a request', async () => {
  let calls = 0;
  const send: typeof fetch = async () => { calls++; return new Response(); };
  await assert.rejects(uploadSignedVideo(video, data, { ...grant, upload_url: grant.upload_url.replace(video, shop) }, config, send));
  assert.equal(calls, 0);
});
