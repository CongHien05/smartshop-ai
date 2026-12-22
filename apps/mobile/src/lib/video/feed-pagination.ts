import type { PageData } from '../api/endpoints';
import type { ApiResult } from '../api/http-core';
import type { VideoCard } from '../types';

type ReadPage = (cursor?: string) => Promise<ApiResult<PageData<VideoCard>>>;

type FeedSnapshot = {
  items: VideoCard[];
  nextCursor: string | null;
  loading: boolean;
  error: string | null;
};

export function createVideoFeedPager(readPage: ReadPage, initialItems: VideoCard[] = []) {
  let snapshot: FeedSnapshot = { items: initialItems, nextCursor: null, loading: false, error: null };
  let consumed = new Set<string>();
  let failedRefresh = false;
  let pending: { refresh: boolean; promise: Promise<void> } | null = null;
  const listeners = new Set<() => void>();

  function update(changes: Partial<FeedSnapshot>) {
    snapshot = { ...snapshot, ...changes };
    for (const listener of listeners) listener();
  }

  function request(refresh: boolean) {
    const items = refresh ? [] : snapshot.items.slice();
    const ids = new Set(items.map(video => video.id));
    const visited = refresh ? new Set<string>() : new Set(consumed);
    let cursor = refresh ? null : snapshot.nextCursor;

    function finish(changes: Partial<FeedSnapshot>) {
      if (pending?.promise !== promise) return;
      pending = null;
      // Keep the prior traversal when a refresh fails and the old list remains visible.
      if (!refresh || !changes.error) consumed = visited;
      failedRefresh = refresh && Boolean(changes.error);
      update({ ...changes, loading: false });
    }

    const promise = Promise.resolve().then(async () => {
      try {
        do {
          if (pending?.promise !== promise) return;
          const page = await readPage(cursor ?? undefined);
          if (pending?.promise !== promise) return;
          if (!page.ok) throw new Error(page.error.message);
          if (cursor) visited.add(cursor);

          const previousCount = items.length;
          for (const video of page.data.items) {
            if (ids.has(video.id)) continue;
            ids.add(video.id);
            items.push({
              ...video, media_kind: 'backend_signed', is_demo_placeholder: false, playback_url: '', product_ids: [],
            });
          }

          const next = page.data.next_cursor;
          cursor = next && !visited.has(next) ? next : null;
          if (items.length > previousCount) break;
          // An overlapping page may contribute zero rows. Advance to the next
          // cursor so the viewer does not get stuck at the same scroll boundary.
        } while (cursor);
        finish({ items, nextCursor: cursor, error: null });
      } catch (error) {
        finish({
          error: error instanceof Error ? error.message : 'Không thể tải video.',
          nextCursor: refresh ? snapshot.nextCursor : cursor,
        });
      }
    });

    pending = { refresh, promise };
    update({ loading: true, error: null });
    return promise;
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    refresh: () => pending?.refresh ? pending.promise : request(true),
    async loadMore() {
      if (pending) return pending.promise;
      if (snapshot.nextCursor && !snapshot.error) await request(false);
    },
    async retry() {
      if (pending) return pending.promise;
      if (snapshot.error) await request(failedRefresh);
    },
  };
}
