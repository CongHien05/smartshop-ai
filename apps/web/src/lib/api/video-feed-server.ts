import { readPublicResource } from './public-server';
import type { Page, VideoCard } from '../types';

export async function readPublishedVideos(untilId?: string): Promise<VideoCard[]> {
  const videos = new Map<string, VideoCard>();
  const query = new URLSearchParams({ limit: '50' });
  const cursors = new Set<string>();
  for (;;) {
    const page = await readPublicResource<Page<VideoCard>>('/videos/feed', query);
    for (const video of page?.items ?? []) {
      if (!videos.has(video.id)) videos.set(video.id, video);
    }
    const cursor = page?.next_cursor;
    if (!cursor || (untilId && videos.has(untilId))) return [...videos.values()];
    if (cursors.has(cursor)) throw new Error('Không thể tiếp tục tải danh sách video.');
    cursors.add(cursor);
    query.set('cursor', cursor);
  }
}
