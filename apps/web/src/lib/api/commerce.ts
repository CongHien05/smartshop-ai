import { webApi, type WebRequestOptions } from './client';
import type { AiAnswer, Cart, ContentVisibility, Page, PlaybackUrl, ProductCard, SellerApplication } from '../types';

export async function requestBusiness<T>(path: string, options?: WebRequestOptions) {
  const result = await webApi.request<T>(path, options);
  if (!result.ok) {
    const suffix = [
      result.error.code ? `Mã lỗi: ${result.error.code}` : '',
      result.error.request_id ? `Request ID: ${result.error.request_id}` : '',
    ].filter(Boolean).join(' · ');
    throw new Error(suffix ? `${result.error.message} (${suffix})` : result.error.message);
  }
  return result.data;
}

export type ProductReview = { id: string; stars: number; body: string; created_at: string };
export type AdminReview = ProductReview & { product_id: string; hidden_at: string | null };
export type ReviewPage = Page<ProductReview> & { summary: { count: number; average_rating: number | null } };

export const reviewPagePath = (id: string) => '/products/' + encodeURIComponent(id) + '/reviews';

const playbackCache = new Map<string, { data: PlaybackUrl; expiresAtMs: number }>();
const inFlightPlayback = new Map<string, Promise<{ data: PlaybackUrl }>>();
const videoProductsCache = new Map<string, { data: Page<ProductCard>; cachedAtMs: number }>();
const inFlightVideoProducts = new Map<string, Promise<{ data: Page<ProductCard> }>>();
const PRODUCTS_CACHE_TTL_MS = 120_000;
const PLAYBACK_EXPIRY_BUFFER_MS = 15_000;

export const commerceApi = {
  getMoreReviews: <T extends ProductReview>(path: string, cursor: string) =>
    requestBusiness<Page<T>>(path + (path.includes('?') ? '&' : '?') + 'cursor=' + encodeURIComponent(cursor)),
  createReview: (id: string, body: { order_id: string; stars: number; body: string }) =>
    requestBusiness<ProductReview>(reviewPagePath(id), { method: 'POST', body }),
  hideReview: (id: string) =>
    requestBusiness<{ id: string; hidden_at: string }>('/admin/reviews/' + encodeURIComponent(id) + '/visibility',
      { method: 'PATCH', body: { visible: false } }),
  getVideoPlayback: async (id: string, options?: { forceRefresh?: boolean }) => {
    const force = Boolean(options?.forceRefresh);
    if (!force) {
      const cached = playbackCache.get(id);
      if (cached && cached.expiresAtMs > Date.now() + PLAYBACK_EXPIRY_BUFFER_MS) {
        return { data: cached.data };
      }
      const pending = inFlightPlayback.get(id);
      if (pending) return pending;
    } else {
      playbackCache.delete(id);
    }

    const req = requestBusiness<PlaybackUrl>(`/videos/${encodeURIComponent(id)}/playback`)
      .then((data) => {
        const parsedExp = Date.parse(data.expires_at);
        const expiresAtMs = Number.isFinite(parsedExp) ? parsedExp : Date.now() + 60_000;
        playbackCache.set(id, { data, expiresAtMs });
        return { data };
      })
      .finally(() => {
        inFlightPlayback.delete(id);
      });
    inFlightPlayback.set(id, req);
    return req;
  },
  getVideoProducts: async (id: string) => {
    const cached = videoProductsCache.get(id);
    if (cached && Date.now() - cached.cachedAtMs < PRODUCTS_CACHE_TTL_MS) {
      return { data: cached.data };
    }
    const pending = inFlightVideoProducts.get(id);
    if (pending) return pending;

    const req = requestBusiness<Page<ProductCard>>(`/videos/${encodeURIComponent(id)}/products`)
      .then((data) => {
        videoProductsCache.set(id, { data, cachedAtMs: Date.now() });
        return { data };
      })
      .finally(() => {
        inFlightVideoProducts.delete(id);
      });
    inFlightVideoProducts.set(id, req);
    return req;
  },
  postAiChat: async (question: string) => ({ data: await requestBusiness<AiAnswer>('/ai/chat', { method: 'POST', body: { question } }) }),
  patchAdminSellerApplication: (id: string, decision: 'approved' | 'rejected') =>
    requestBusiness<SellerApplication>(`/admin/seller-applications/${encodeURIComponent(id)}`, { method: 'PATCH', body: { decision } }),
  patchAdminContentVisibility: (id: string, resource_type: 'product' | 'video', visible: false) =>
    requestBusiness<ContentVisibility>(`/admin/content/${encodeURIComponent(id)}/visibility`, { method: 'PATCH', body: { resource_type, visible } }),
};

let cartQueue: Promise<unknown> = Promise.resolve();

export function addProductToCart(productId: string, amount: number) {
  const operation = cartQueue.then(async () => {
    const cart = await requestBusiness<Cart>('/cart');
    const current = cart.items.find((item) => item.product_id === productId)?.quantity ?? 0;
    return requestBusiness<Cart>('/cart', { method: 'PUT', body: { product_id: productId, quantity: current + amount } });
  });
  cartQueue = operation.catch(() => {});
  return operation;
}
