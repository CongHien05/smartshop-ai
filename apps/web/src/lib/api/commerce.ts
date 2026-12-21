import { webApi, type WebRequestOptions } from './client';
import type { AiAnswer, Cart, ContentVisibility, Page, PlaybackUrl, ProductCard, SellerApplication } from '../types';

export async function requestBusiness<T>(path: string, options?: WebRequestOptions) {
  const result = await webApi.request<T>(path, options);
  if (!result.ok) throw new Error(result.error.message);
  return result.data;
}

export type ProductReview = { id: string; stars: number; body: string; created_at: string };
export type AdminReview = ProductReview & { product_id: string; hidden_at: string | null };
export type ReviewPage = Page<ProductReview> & { summary: { count: number; average_rating: number | null } };

export const reviewPagePath = (id: string) => '/products/' + encodeURIComponent(id) + '/reviews';

export const commerceApi = {
  getMoreReviews: <T extends ProductReview>(path: string, cursor: string) =>
    requestBusiness<Page<T>>(path + (path.includes('?') ? '&' : '?') + 'cursor=' + encodeURIComponent(cursor)),
  createReview: (id: string, body: { order_id: string; stars: number; body: string }) =>
    requestBusiness<ProductReview>(reviewPagePath(id), { method: 'POST', body }),
  hideReview: (id: string) =>
    requestBusiness<{ id: string; hidden_at: string }>('/admin/reviews/' + encodeURIComponent(id) + '/visibility',
      { method: 'PATCH', body: { visible: false } }),
  getVideoPlayback: async (id: string) => ({ data: await requestBusiness<PlaybackUrl>(`/videos/${encodeURIComponent(id)}/playback`) }),
  getVideoProducts: async (id: string) => ({ data: await requestBusiness<Page<ProductCard>>(`/videos/${encodeURIComponent(id)}/products`) }),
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
