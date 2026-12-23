// ============================================================
// TYPED P0 API ENDPOINTS (theo API-DESIGN-v1.0.md & T003)
// ============================================================

import type {
  Profile,
  SellerApplication,
  Shop,
  Category,
  ProductCard,
  ProductDetail,
  SellerProduct,
  ProductImageUploadGrant,
  Cart,
  Address,
  OrderStatus,
  OrderSummary,
  OrderDetail,
  SellerOrderDetail,
  VideoCard,
  SellerVideo,
  VideoUploadSession,
  AiAnswer,
  PaymentMethod,
  RecommendationResult,
} from '../types';
import type { ApiRequestOptions, ApiResult } from './http-core';

export interface PageData<T> {
  items: T[];
  next_cursor: string | null;
}

export type ProductReview = { id: string; stars: number; body: string; created_at: string };
export type ProductReviewPage = PageData<ProductReview> & {
  summary: { count: number; average_rating: number | null };
};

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

export interface CheckoutConfirmRequest {
  cart_item_ids: string[];
  address_id: string;
  payment_method: PaymentMethod;
  quote_token: string;
}

export type RequestFn = <T>(path: string, options?: ApiRequestOptions) => Promise<ApiResult<T>>;

function buildPageQuery(params?: Record<string, string | number | undefined>): string {
  if (!params) return '';
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') {
      qs.set(k, String(v));
    }
  }
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export function createApiEndpoints(request: RequestFn) {
  return {
    // 4.1 Hồ sơ, Gợi ý cá nhân hóa, Seller Application & Cửa hàng
    getRecommendations: (params?: { limit?: number; context_product_id?: string }) =>
      request<RecommendationResult>(
        `/recommendations${buildPageQuery({
          limit: params?.limit,
          context_product_id: params?.context_product_id,
        })}`
      ),
    getMe: () => request<Profile>('/me'),
    patchMe: (displayName: string) =>
      request<Profile>('/me', { method: 'PATCH', body: { display_name: displayName } }),
    getSellerApplication: (signal?: AbortSignal) =>
      request<{ application: SellerApplication | null }>('/seller-applications', { signal }),
    applySeller: () =>
      request<SellerApplication>('/seller-applications', { method: 'POST' }),
    getShop: (shopId: string, cursor?: string, limit?: number) =>
      request<{ shop: Shop; products: PageData<ProductCard> }>(
        `/shops/${encodeURIComponent(shopId)}${buildPageQuery({ cursor, limit })}`
      ),

    getProductReviews: (id: string, cursor?: string) =>
      request<ProductReviewPage>('/products/' + encodeURIComponent(id) + '/reviews' + buildPageQuery({ cursor })),
    createProductReview: (id: string, body: { order_id: string; stars: number; body: string }) =>
      request<ProductReview>('/products/' + encodeURIComponent(id) + '/reviews', { method: 'POST', body }),

    // 4.2 Danh mục & Sản phẩm
    getCategories: (params?: { cursor?: string; limit?: number }) =>
      request<PageData<Category>>(`/categories${buildPageQuery(params)}`),
    getProducts: (params?: {
      q?: string;
      category_id?: string;
      min_price?: string;
      max_price?: string;
      cursor?: string;
      limit?: number;
    }) => request<PageData<ProductCard>>(`/products${buildPageQuery(params)}`),
    getProductDetail: (id: string) => request<ProductDetail>(`/products/${encodeURIComponent(id)}`),
    getSellerProducts: (params?: {
      status?: 'draft' | 'active' | 'hidden';
      cursor?: string;
      limit?: number;
    }) => request<PageData<SellerProduct>>(`/seller/products${buildPageQuery(params)}`),
    postSellerProduct: (input: {
      name: string;
      category_id: string;
      price_amount: string;
      description?: string | null;
      attributes?: Record<string, unknown>;
    }) => request<SellerProduct>('/seller/products', { method: 'POST', body: input }),
    createProductImageUploadSession: (
      productId: string,
      payload: { content_type: string; size_bytes: number }
    ) =>
      request<ProductImageUploadGrant>(
        `/seller/products/${encodeURIComponent(productId)}/image-upload-session`,
        { method: 'POST', body: payload }
      ),
    patchSellerProduct: (id: string, patch: Record<string, unknown>) =>
      request<SellerProduct>(`/seller/products/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: patch,
      }),

    // 4.3 Giỏ hàng & Địa chỉ
    getCart: () => request<Cart>('/cart'),
    putCart: (productId: string, quantity: number) =>
      request<Cart>('/cart', {
        method: 'PUT',
        body: { product_id: productId, quantity },
      }),
    getAddresses: (params?: { cursor?: string; limit?: number }) =>
      request<PageData<Address>>(`/addresses${buildPageQuery(params)}`),
    postAddress: (input: Omit<Address, 'id'>) =>
      request<Address>('/addresses', { method: 'POST', body: input }),
    patchAddress: (id: string, patch: Partial<Omit<Address, 'id'>>) =>
      request<Address>(`/addresses/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: patch,
      }),

    // 4.4 Checkout & Đơn hàng
    quoteCheckout: (payload: {
      cart_item_ids: string[];
      address_id: string;
      payment_method: PaymentMethod;
    }) => request<CheckoutQuoteResponse>('/checkout/quote', { method: 'POST', body: payload }),
    confirmCheckout: (
      idempotencyKey: string,
      payload: CheckoutConfirmRequest
    ) =>
      request<CheckoutConfirmResponse>('/checkout', {
        method: 'POST',
        idempotencyKey,
        body: payload,
      }),
    getOrders: (params?: { status?: OrderStatus; cursor?: string; limit?: number }, signal?: AbortSignal) =>
      request<PageData<OrderSummary>>(`/orders${buildPageQuery(params)}`, { signal }),
    getOrderDetail: (id: string, signal?: AbortSignal) =>
      request<OrderDetail>(`/orders/${encodeURIComponent(id)}`, { signal }),
    cancelOrder: (id: string) =>
      request<{ order_id: string; status: string }>(`/orders/${encodeURIComponent(id)}/cancel`, {
        method: 'PATCH',
      }),
    getSellerOrders: (params?: { status?: OrderStatus; cursor?: string; limit?: number }) =>
      request<PageData<OrderSummary>>(`/seller/orders${buildPageQuery(params)}`),
    getSellerOrderDetail: (id: string, signal?: AbortSignal) =>
      request<SellerOrderDetail>(`/seller/orders/${encodeURIComponent(id)}`, { signal }),
    patchSellerOrderStatus: (id: string, status: 'confirmed' | 'shipping' | 'delivered') =>
      request<{ order_id: string; status: 'confirmed' | 'shipping' | 'delivered' }>(`/seller/orders/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: { status },
      }),

    // 4.5 Video & AI
    getVideoFeed: (cursor?: string, limit?: number) =>
      request<PageData<VideoCard>>(`/videos/feed${buildPageQuery({ cursor, limit })}`),
    getVideoPlayback: (videoId: string) =>
      request<{ url: string; expires_at: string }>(
        `/videos/${encodeURIComponent(videoId)}/playback`
      ),
    getVideoProducts: (videoId: string, cursor?: string, limit?: number) =>
      request<PageData<ProductCard>>(
        `/videos/${encodeURIComponent(videoId)}/products${buildPageQuery({ cursor, limit })}`
      ),
    createSellerVideoUploadSession: (payload: { content_type: string; size_bytes: number }) =>
      request<VideoUploadSession>('/seller/videos/upload-session', {
        method: 'POST',
        body: payload,
      }),
    completeSellerVideo: (videoId: string) =>
      request<SellerVideo>('/seller/videos', {
        method: 'POST',
        body: { video_id: videoId },
      }),
    getSellerVideos: (params?: { cursor?: string; limit?: number }) =>
      request<PageData<SellerVideo>>(`/seller/videos${buildPageQuery(params)}`),
    patchSellerVideo: (
      id: string,
      patch: { caption?: string | null; product_ids?: string[]; is_public?: boolean }
    ) =>
      request<SellerVideo>(`/seller/videos/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: patch,
      }),
    deleteSellerVideo: (id: string) =>
      request<null>(`/seller/videos/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    postAiChat: (question: string) =>
      request<AiAnswer>('/ai/chat', { method: 'POST', body: { question } }),
  };
}
