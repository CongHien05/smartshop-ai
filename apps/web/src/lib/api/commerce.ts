import { webApi, type WebRequestOptions } from './client';
import type { AiAnswer, Cart, ContentVisibility, Page, PlaybackUrl, ProductCard, SellerApplication } from '../types';

export async function requestBusiness<T>(path: string, options?: WebRequestOptions) {
  const result = await webApi.request<T>(path, options);
  if (!result.ok) throw new Error(result.error.message);
  return result.data;
}

export const commerceApi = {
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
