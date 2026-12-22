import { readWebSupabaseConfig } from '../auth/supabase-server';
import { buildUpstreamEdgeUrl, matchApiV1Route } from './routing';

export async function readPublicResource<T>(path: string, query?: URLSearchParams): Promise<T | null> {
  const config = readWebSupabaseConfig();
  if (!config || matchApiV1Route('GET', path)?.surface !== 'public') {
    throw new Error('Kết nối danh mục chưa được cấu hình.');
  }
  const response = await fetch(buildUpstreamEdgeUrl(config.supabaseOrigin, 'public', path, query?.toString() ?? ''), {
    headers: { apikey: config.publishableKey },
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(12_000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Không thể tải dữ liệu cửa hàng.');
  const payload = await response.json() as { data?: T };
  if (payload.data === undefined) throw new Error('Dữ liệu cửa hàng không hợp lệ.');
  return payload.data;
}
