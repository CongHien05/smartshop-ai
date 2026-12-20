// ============================================================
// TYPED P0 & P1 API ENDPOINTS (theo API-DESIGN-v1.0.md + T016)
// ============================================================

import type {
  Profile,
  Shop,
  Category,
  ProductCard,
  ProductDetail,
  SellerProduct,
  Address,
  OrderSummary,
  OrderDetail,
  VideoFeedDto,
  SellerVideo,
  AiAnswer,
  PaymentMethod,
  RealRecommendationResponse,
} from '../types';
import type { ApiRequestOptions, ApiResult } from './http-core';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuidString(value: string | null | undefined): boolean {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export interface PageData<T> {
  items: T[];
  next_cursor: string | null;
}

export interface CheckoutQuoteResponse {
  shop_id: string;
  items: {
    cart_item_id: string;
    product_name: string;
    quantity: number;
    unit_price: string;
  }[];
  total_amount: string;
  currency: string;
  quote_token: string;
  expires_at: string;
}

export interface CheckoutConfirmResponse {
  state: 'succeeded' | 'processing';
  order_id?: string;
}

export type RequestFn = <T>(path: string, options?: ApiRequestOptions) => Promise<ApiResult<T>>;

export function createApiEndpoints(request: RequestFn) {
  return {
    // 4.1 Hồ sơ, Seller Application & Cửa hàng
    getMe: () => request<Profile>('/me'),
    patchMe: (displayName: string) =>
      request<Profile>('/me', { method: 'PATCH', body: { display_name: displayName } }),
    applySeller: () =>
      request<{ id: string; status: 'pending' | 'approved' | 'rejected' }>(
        '/seller-applications',
        { method: 'POST' }
      ),
    getShop: (shopId: string, cursor?: string) =>
      request<{ shop: Shop; products: PageData<ProductCard> }>(
        `/shops/${encodeURIComponent(shopId)}${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`
      ),

    // 4.2 Danh mục & Sản phẩm (strictly approved query params only)
    getCategories: () => request<PageData<Category>>('/categories'),
    getProducts: (
      params?: {
        q?: string;
        category_id?: string;
        min_price?: string;
        max_price?: string;
        cursor?: string;
        limit?: number;
      },
      options?: { signal?: AbortSignal }
    ) => {
      const qs = new URLSearchParams();
      if (params?.q) qs.set('q', params.q);
      if (params?.category_id) qs.set('category_id', params.category_id);
      if (params?.min_price) qs.set('min_price', params.min_price);
      if (params?.max_price) qs.set('max_price', params.max_price);
      if (params?.cursor) qs.set('cursor', params.cursor);
      if (typeof params?.limit === 'number' && Number.isFinite(params.limit)) {
        qs.set('limit', String(Math.max(1, Math.min(50, Math.floor(params.limit)))));
      }
      const q = qs.toString();
      return request<PageData<ProductCard>>(`/products${q ? `?${q}` : ''}`, {
        signal: options?.signal,
      });
    },
    getProductDetail: (id: string) => request<ProductDetail>(`/products/${encodeURIComponent(id)}`),
    getSellerProducts: () => request<PageData<SellerProduct>>('/seller/products'),
    patchSellerProduct: (id: string, patch: Record<string, unknown>) =>
      request<SellerProduct>(`/seller/products/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: patch,
      }),

    // 4.3 Giỏ hàng & Địa chỉ
    getCart: () => request<{ items: unknown[] }>('/cart'),
    putCart: (productId: string, quantity: number) =>
      request<{ items: unknown[] }>('/cart', {
        method: 'PUT',
        body: { product_id: productId, quantity },
      }),
    getAddresses: () => request<PageData<Address>>('/addresses'),
    postAddress: (input: Omit<Address, 'id'>) =>
      request<Address>('/addresses', { method: 'POST', body: input }),

    // 4.4 Checkout & Đơn hàng (OrderSummary separated from OrderDetail)
    quoteCheckout: (payload: {
      cart_item_ids: string[];
      address_id: string;
      payment_method: PaymentMethod;
    }) => request<CheckoutQuoteResponse>('/checkout/quote', { method: 'POST', body: payload }),
    confirmCheckout: (
      idempotencyKey: string,
      payload: {
        cart_item_ids: string[];
        address_id: string;
        payment_method: PaymentMethod;
        quote_token: string;
      },
      options?: { signal?: AbortSignal }
    ) =>
      request<CheckoutConfirmResponse>('/checkout', {
        method: 'POST',
        idempotencyKey,
        body: payload,
        signal: options?.signal,
      }),
    getOrders: () => request<PageData<OrderSummary>>('/orders'),
    getOrderDetail: (id: string) => request<OrderDetail>(`/orders/${encodeURIComponent(id)}`),
    cancelOrder: (id: string) =>
      request<{ order_id: string; status: string }>(`/orders/${encodeURIComponent(id)}/cancel`, {
        method: 'PATCH',
      }),
    getSellerOrders: () => request<PageData<OrderSummary>>('/seller/orders'),
    patchSellerOrderStatus: (id: string, status: 'confirmed' | 'shipping' | 'delivered') =>
      request<{ order_id: string; status: string }>(`/seller/orders/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: { status },
      }),

    // 4.5 Video & AI
    getVideoFeed: (cursor?: string) =>
      request<PageData<VideoFeedDto>>(
        `/videos/feed${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`
      ),
    getVideoPlayback: (videoId: string) =>
      request<{ url: string; expires_at: string }>(
        `/videos/${encodeURIComponent(videoId)}/playback`
      ),
    getVideoProducts: (videoId: string) =>
      request<PageData<ProductCard>>(`/videos/${encodeURIComponent(videoId)}/products`),
    getSellerVideos: () => request<PageData<SellerVideo>>('/seller/videos'),
    postAiChat: (question: string, options?: { signal?: AbortSignal }) =>
      request<AiAnswer>('/ai/chat', {
        method: 'POST',
        body: { question },
        signal: options?.signal,
      }),
    /**
     * Private T016 recommendations adapter: strictly forwards ONLY integer limit (1..10)
     * and optional UUID context_product_id (never Demo prod-* IDs, user_id, video_id, budget, or FairFeed weights).
     */
    getRecommendations: (
      params?: { limit?: number; contextProductId?: string | null },
      options?: { signal?: AbortSignal }
    ) => {
      const qs = new URLSearchParams();
      if (typeof params?.limit === 'number' && Number.isFinite(params.limit)) {
        const clamped = Math.max(1, Math.min(10, Math.floor(params.limit)));
        qs.set('limit', String(clamped));
      }
      if (params?.contextProductId && isUuidString(params.contextProductId)) {
        qs.set('context_product_id', params.contextProductId.trim());
      }
      const q = qs.toString();
      return request<RealRecommendationResponse>(`/recommendations${q ? `?${q}` : ''}`, {
        signal: options?.signal,
      });
    },
  };
}
