interface SignedGrant {
  transport: string;
  upload_url: string;
  upload_token: string;
  expires_at: string;
}

export interface VideoBytes {
  size: number;
  type: string;
  slice(start: number, end: number): Blob | ArrayBuffer | Promise<Blob | ArrayBuffer>;
}

const MAX_CHUNK = 6 * 1024 * 1024;
const BASE_PATH = '/storage/v1/upload/resumable';
const SIGNED_PATH = BASE_PATH + '/sign';

export async function uploadSignedVideo(
  videoId: string,
  file: VideoBytes,
  grant: SignedGrant,
  config: { origin: string; publishableKey: string },
  fetchFn: typeof fetch = fetch,
) {
  const configured = new URL(config.origin);
  const url = new URL(grant.upload_url);
  if (configured.protocol !== 'https:' || !/^[a-z0-9]{20}\.supabase\.co$/.test(configured.hostname) ||
      configured.origin !== url.origin || url.username || url.password || url.hash ||
      ![BASE_PATH, SIGNED_PATH].includes(url.pathname) ||
      !/^sb_publishable_[\w-]+$/.test(config.publishableKey) ||
      grant.transport !== 'tus' || !grant.upload_token || !(Date.parse(grant.expires_at) > Date.now()) ||
      !/^[0-9a-f-]{36}$/i.test(videoId) || file.type !== 'video/mp4' || file.size < 1 || file.size > 50_000_000) {
    throw new Error('Phiên tải video không hợp lệ hoặc đã hết hạn.');
  }

  const bucket = url.searchParams.get('bucketName');
  const path = url.searchParams.get('objectName');
  const segments = path?.split('/') ?? [];
  if (bucket !== 'smartshop-media' || segments.length !== 4 || segments[0] !== 'videos' ||
      !/^[0-9a-f-]{36}$/i.test(segments[1]) || segments[2] !== videoId || segments[3] !== file.size + '.mp4') {
    throw new Error('Đường dẫn tải video không khớp phiên.');
  }

  const endpoint = new URL(SIGNED_PATH, configured.origin);
  const headers = { apikey: config.publishableKey, 'Tus-Resumable': '1.0.0', 'x-signature': grant.upload_token, 'x-upsert': 'false' };
  const metadata = Object.entries({ bucketName: bucket, objectName: path!, contentType: file.type })
    .map(([key, value]) => key + ' ' + btoa(value)).join(',');
  const created = await fetchFn(endpoint.href, {
    method: 'POST', redirect: 'error', credentials: 'omit',
    headers: { ...headers, 'Upload-Length': String(file.size), 'Upload-Metadata': metadata },
  });
  const location = created.headers.get('Location');
  if (created.status !== 201 || !location) throw new Error('Không thể khởi tạo tải video (' + created.status + ').');

  const resource = new URL(location, endpoint);
  const directHost = configured.hostname.replace('.supabase.co', '.storage.supabase.co');
  if (resource.protocol !== 'https:' || resource.port || resource.username || resource.password ||
      ![configured.hostname, directHost].includes(resource.hostname) ||
      !resource.pathname.startsWith(SIGNED_PATH + '/')) throw new Error('Địa chỉ tải video không hợp lệ.');

  const head = await fetchFn(resource.href, { method: 'HEAD', headers, redirect: 'error', credentials: 'omit' });
  if (!head.ok || head.headers.get('Upload-Offset') !== '0') throw new Error('Không xác minh được vị trí tải video.');

  for (let offset = 0; offset < file.size;) {
    const end = Math.min(file.size, offset + MAX_CHUNK);
    const result = await fetchFn(resource.href, {
      method: 'PATCH', redirect: 'error', credentials: 'omit',
      headers: { ...headers, 'Content-Type': 'application/offset+octet-stream', 'Upload-Offset': String(offset) },
      body: await file.slice(offset, end),
    });
    if (result.status !== 204 || result.headers.get('Upload-Offset') !== String(end)) {
      throw new Error('Tải video dừng tại byte ' + offset + ' (' + result.status + ').');
    }
    offset = end;
  }
}
