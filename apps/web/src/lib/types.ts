// ============================================================
// SMARTSHOP AI — API CONTRACT TYPES v1.0
// All types derived from API-DESIGN-v1.0.md (approved)
// ============================================================

// ---- Auth & Profile ----

export type UserRole = 'customer' | 'seller' | 'admin';

export interface Profile {
  id: string;
  display_name: string | null;
  roles: UserRole[];
}

export interface SellerApplication {
  id: string;
  customer_id: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  reviewed_at: string | null;
}

// ---- Shop & Category ----

export interface Shop {
  id: string;
  name: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
}

// ---- Products ----

export interface ProductImage {
  id: string;
  url: string;
  position: number;
}

export interface ProductCard {
  id: string;
  shop_id: string;
  category_id: string;
  name: string;
  price_amount: string;
  thumbnail_url: string | null;
  in_stock: boolean;
}

export interface ProductDetail extends ProductCard {
  description: string | null;
  attributes: Record<string, unknown>;
  images: ProductImage[];
}

export interface SellerProduct {
  id: string;
  shop_id: string;
  category_id: string;
  name: string;
  price_amount: string;
  thumbnail_url: string | null;
  in_stock: boolean;
  stock_quantity: number;
  status: 'draft' | 'active' | 'hidden';
  moderation_hidden: boolean;
  description: string | null;
  attributes: Record<string, unknown>;
  images: ProductImage[];
}

export interface ProductPatch {
  name?: string;
  category_id?: string;
  price_amount?: string;
  description?: string;
  attributes?: Record<string, unknown>;
  status?: 'draft' | 'active' | 'hidden';
  stock_quantity?: number;
  expected_stock_quantity?: number;
  images?: Array<{ position: number; image_id?: string; image_token?: string }>;
}

// ---- Cart ----

export type CartItemAvailability = 'available' | 'out_of_stock' | 'unavailable';

export interface CartItem {
  id: string;
  product_id: string;
  shop_id: string;
  quantity: number;
  availability: CartItemAvailability;
  product: ProductCard | null;
}

export interface Cart {
  items: CartItem[];
}

// ---- Address ----

export interface AddressInput {
  recipient_name: string;
  recipient_phone: string;
  address_text: string;
}

export interface Address extends AddressInput {
  id: string;
}

// ---- Orders ----

export type OrderStatus = 'pending' | 'confirmed' | 'shipping' | 'delivered' | 'cancelled';
export type PaymentMethod = 'demo_cod' | 'demo_paid';

export interface OrderItem {
  product_id: string;
  product_name: string;
  unit_price: string;
  quantity: number;
}

export interface OrderSummary {
  id: string;
  shop_id: string;
  status: OrderStatus;
  payment_method: PaymentMethod;
  total_amount: string;
  currency: string;
  created_at: string;
}

export interface OrderDetail extends OrderSummary {
  items: OrderItem[];
  shipping: AddressInput;
}

export type SellerOrderDetail = Omit<OrderDetail, 'shipping'> & {
  shipping: OrderDetail['shipping'] | null;
};

// ---- Checkout ----

export interface CheckoutQuoteItem {
  cart_item_id: string;
  product_name: string;
  quantity: number;
  unit_price: string;
}

export interface CheckoutQuote {
  shop_id: string;
  items: CheckoutQuoteItem[];
  total_amount: string;
  currency: string;
  quote_token: string;
  expires_at: string;
}

export interface CheckoutRequest {
  cart_item_ids: string[];
  address_id: string;
  payment_method: PaymentMethod;
  quote_token: string;
}

export interface CheckoutResult {
  state: 'succeeded' | 'processing';
  order_id?: string;
}

// ---- Video ----

export interface VideoCard {
  id: string;
  caption: string | null;
  duration_ms: number | null;
  published_at: string;
  shop_id: string;
}

export interface SellerVideo {
  id: string;
  caption: string | null;
  upload_status: 'pending' | 'ready' | 'rejected';
  is_public: boolean;
  moderation_hidden: boolean;
  product_ids: string[];
  duration_ms: number | null;
}

export interface PlaybackUrl {
  url: string;
  expires_at: string;
}

export interface UploadGrant {
  transport: 'signed_upload' | 'tus';
  upload_url: string;
  upload_token: string;
  expires_at: string;
}

export interface VideoUploadSession {
  video_id: string;
  upload: UploadGrant;
}

// ---- AI ----

export interface AiProduct {
  id: string;
  name: string;
  price_amount: string;
  currency: string;
  in_stock: boolean;
  product_path: string;
  thumbnail_url?: string | null;
}

export interface AiAnswer {
  status: 'answered' | 'no_match';
  message: string;
  products: AiProduct[];
}

// ---- Admin ----

export interface AdminUserSummary {
  id: string;
  display_name: string | null;
  roles: UserRole[];
  created_at: string;
}

export interface ContentVisibility {
  id: string;
  resource_type: 'product' | 'video';
  visible: boolean;
}

// ---- Pagination ----

export interface Page<T> {
  items: T[];
  next_cursor: string | null;
}

// ---- API Response Envelope ----

export interface ApiSuccessResponse<T> {
  data: T;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  request_id: string;
}

export interface ApiErrorResponse {
  error: ApiErrorBody;
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

export function isApiError(res: ApiResponse<unknown>): res is ApiErrorResponse {
  return 'error' in res;
}

// ---- Error Codes ----

export const ERROR_CODES = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  IDEMPOTENCY_KEY_INVALID: 'IDEMPOTENCY_KEY_INVALID',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  APPLICATION_PENDING: 'APPLICATION_PENDING',
  ALREADY_SELLER: 'ALREADY_SELLER',
  APPLICATION_STATE_CONFLICT: 'APPLICATION_STATE_CONFLICT',
  ORDER_STATE_CONFLICT: 'ORDER_STATE_CONFLICT',
  STOCK_CHANGED: 'STOCK_CHANGED',
  STOCK_LIMIT_EXCEEDED: 'STOCK_LIMIT_EXCEEDED',
  PRODUCT_NOT_READY: 'PRODUCT_NOT_READY',
  PRODUCT_UNAVAILABLE: 'PRODUCT_UNAVAILABLE',
  INSUFFICIENT_STOCK: 'INSUFFICIENT_STOCK',
  PRICE_CHANGED: 'PRICE_CHANGED',
  CART_CHANGED: 'CART_CHANGED',
  QUOTE_EXPIRED: 'QUOTE_EXPIRED',
  IDEMPOTENCY_CONFLICT: 'IDEMPOTENCY_CONFLICT',
  UPLOAD_INCOMPLETE: 'UPLOAD_INCOMPLETE',
  VIDEO_NOT_READY: 'VIDEO_NOT_READY',
  IDEMPOTENCY_KEY_EXPIRED: 'IDEMPOTENCY_KEY_EXPIRED',
  UPLOAD_EXPIRED: 'UPLOAD_EXPIRED',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  CART_SELECTION_INVALID: 'CART_SELECTION_INVALID',
  MULTIPLE_SELLERS: 'MULTIPLE_SELLERS',
  QUOTE_INVALID: 'QUOTE_INVALID',
  ORDER_TOTAL_OUT_OF_RANGE: 'ORDER_TOTAL_OUT_OF_RANGE',
  MEDIA_INVALID: 'MEDIA_INVALID',
  PRODUCT_LINK_INVALID: 'PRODUCT_LINK_INVALID',
  RATE_LIMITED: 'RATE_LIMITED',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
  MEDIA_UNAVAILABLE: 'MEDIA_UNAVAILABLE',
  AI_UNAVAILABLE: 'AI_UNAVAILABLE',
  CHECKOUT_OUTCOME_UNKNOWN: 'CHECKOUT_OUTCOME_UNKNOWN',
  AI_TIMEOUT: 'AI_TIMEOUT',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = typeof ERROR_CODES[keyof typeof ERROR_CODES];

// ---- Shop Detail Response ----

export interface ShopDetail {
  shop: Shop;
  products: Page<ProductCard>;
}
