import { webApi, type WebRequestOptions } from './client';
import type { AiAnswer, Cart, ContentVisibility, Page, PlaybackUrl, ProductCard, SellerApplication } from '../types';

export const CART_UPDATED_EVENT = 'smartshop:cart-updated';

export function notifyCartChanged(cart?: Cart): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CART_UPDATED_EVENT, { detail: cart ?? null }));
  }
}

export async function requestBusiness<T>(path: string, options?: WebRequestOptions) {
  const result = await webApi.request<T>(path, options);
  if (!result.ok) throw new Error(result.error.message);
  return result.data;
}

export type ProductReview = { id: string; stars: number; body: string; created_at: string };
export type AdminReview = ProductReview & { product_id: string; hidden_at: string | null };
export type ReviewPage = Page<ProductReview> & { summary: { count: number; average_rating: number | null } };

export const reviewPagePath = (id: string) => '/products/' + encodeURIComponent(id) + '/reviews';

// In-flight deduplication & TTL cache for video playback & linked products (fixes BUG-22)
const playbackCache = new Map<string, { data: PlaybackUrl; expiresAtMs: number }>();
const playbackInflight = new Map<string, Promise<{ data: PlaybackUrl }>>();
const videoProductsCache = new Map<string, { data: Page<ProductCard>; cachedAtMs: number }>();
const videoProductsInflight = new Map<string, Promise<{ data: Page<ProductCard> }>>();
const VIDEO_PRODUCTS_TTL_MS = 60_000;
const PLAYBACK_SAFETY_BUFFER_MS = 15_000;

export function invalidateVideoPlaybackCache(videoId?: string): void {
  if (videoId) {
    playbackCache.delete(videoId);
  } else {
    playbackCache.clear();
  }
}

export const commerceApi = {
  getMoreReviews: <T extends ProductReview>(path: string, cursor: string) =>
    requestBusiness<Page<T>>(path + (path.includes('?') ? '&' : '?') + 'cursor=' + encodeURIComponent(cursor)),
  createReview: (id: string, body: { order_id: string; stars: number; body: string }) =>
    requestBusiness<ProductReview>(reviewPagePath(id), { method: 'POST', body }),
  hideReview: (id: string) =>
    requestBusiness<{ id: string; hidden_at: string }>('/admin/reviews/' + encodeURIComponent(id) + '/visibility',
      { method: 'PATCH', body: { visible: false } }),
  getVideoPlayback: async (id: string, opts?: { forceRefresh?: boolean }) => {
    const now = Date.now();
    if (!opts?.forceRefresh) {
      const hit = playbackCache.get(id);
      if (hit && hit.expiresAtMs > now + PLAYBACK_SAFETY_BUFFER_MS) {
        return { data: hit.data };
      }
      const pending = playbackInflight.get(id);
      if (pending) return pending;
    }
    const promise = requestBusiness<PlaybackUrl>(`/videos/${encodeURIComponent(id)}/playback`)
      .then((data) => {
        const exp = Date.parse(data.expires_at);
        playbackCache.set(id, {
          data,
          expiresAtMs: Number.isFinite(exp) ? exp : Date.now() + 60_000,
        });
        return { data };
      })
      .finally(() => {
        playbackInflight.delete(id);
      });
    playbackInflight.set(id, promise);
    return promise;
  },
  getVideoProducts: async (id: string) => {
    const now = Date.now();
    const hit = videoProductsCache.get(id);
    if (hit && now - hit.cachedAtMs < VIDEO_PRODUCTS_TTL_MS) {
      return { data: hit.data };
    }
    const pending = videoProductsInflight.get(id);
    if (pending) return pending;
    const promise = requestBusiness<Page<ProductCard>>(`/videos/${encodeURIComponent(id)}/products`)
      .then((data) => {
        videoProductsCache.set(id, { data, cachedAtMs: Date.now() });
        return { data };
      })
      .finally(() => {
        videoProductsInflight.delete(id);
      });
    videoProductsInflight.set(id, promise);
    return promise;
  },
  postAiChat: async (question: string) => ({ data: await requestBusiness<AiAnswer>('/ai/chat', { method: 'POST', body: { question } }) }),
  patchAdminSellerApplication: (id: string, decision: 'approved' | 'rejected') =>
    requestBusiness<SellerApplication>(`/admin/seller-applications/${encodeURIComponent(id)}`, { method: 'PATCH', body: { decision } }),
  patchAdminContentVisibility: (id: string, resource_type: 'product' | 'video', visible: false) =>
    requestBusiness<ContentVisibility>(`/admin/content/${encodeURIComponent(id)}/visibility`, { method: 'PATCH', body: { resource_type, visible } }),
};

let cartQueue: Promise<unknown> = Promise.resolve();

export function addProductToCart(productId: string, amount: number): Promise<Cart> {
  const safeAmount = Math.max(1, Math.min(10, Math.floor(amount)));
  const operation = cartQueue.then(async () => {
    const cart = await requestBusiness<Cart>('/cart');
    const current = cart.items.find((item) => item.product_id === productId)?.quantity ?? 0;
    const nextQty = Math.min(10, current + safeAmount);
    if (nextQty === current && current >= 10) {
      throw new Error('Sản phẩm đã đạt giới hạn tối đa 10 trong giỏ hàng.');
    }
    const updated = await requestBusiness<Cart>('/cart', {
      method: 'PUT',
      body: { product_id: productId, quantity: nextQty },
    });
    notifyCartChanged(updated);
    return updated;
  });
  cartQueue = operation.catch(() => {});
  return operation;
}

export async function setCartItemQuantity(productId: string, quantity: number): Promise<Cart> {
  const updated = await requestBusiness<Cart>('/cart', {
    method: 'PUT',
    body: { product_id: productId, quantity },
  });
  notifyCartChanged(updated);
  return updated;
}
