// ============================================================
// SMARTSHOP AI MOBILE — API CONTRACT & RESEARCH TYPES
// Derived from docs/api/API-DESIGN-v1.0.md + V4 TrustLens
// ============================================================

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

export interface Shop {
  id: string;
  name: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
}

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

export interface SellerProduct extends ProductDetail {
  stock_quantity: number;
  status: 'draft' | 'active' | 'hidden';
  moderation_hidden: boolean;
}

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

export interface Address {
  id: string;
  recipient_name: string;
  recipient_phone: string;
  address_text: string;
}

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
  shipping: Omit<Address, 'id'>;
}

export type SellerOrderDetail = Omit<OrderDetail, 'shipping'> & {
  shipping: OrderDetail['shipping'] | null;
};

export interface UploadGrant {
  transport: 'signed_upload' | 'tus';
  upload_url: string;
  upload_token: string;
  expires_at: string;
}

export interface ProductImageUploadGrant extends UploadGrant {
  image_token: string;
}

export interface VideoUploadSession {
  video_id: string;
  upload: UploadGrant;
}

export interface RecommendationResult {
  items: ProductCard[];
  strategy: 'content' | 'popularity' | 'recent';
  model_version: string | null;
  catalog_version: string;
  personalized: boolean;
  fallback_reason: string | null;
  request_id: string;
}

export type MediaKind =
  | 'product_demo'
  | 'technical_fixture'
  | 'bundled_technical_fallback'
  | 'backend_signed';

export type MediaAspectRatio = '9:16' | '16:9';

export interface VideoCard {
  id: string;
  caption: string | null;
  duration_ms: number | null;
  published_at: string;
  shop_id: string;
  playback_url: string; // Demo MP4 or signed URL in Real Mode
  product_ids: string[];
  is_demo_placeholder?: boolean;
  source_id?: string;
  media_version?: string;
  media_kind?: MediaKind;
  aspect_ratio?: MediaAspectRatio;
  has_audio_track?: boolean;
  license?: string;
  attribution?: string;
  capture_source?: string;
  annotation_source?: string;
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

export interface AiAnswer {
  status: 'answered' | 'no_match';
  message: string;
  products: {
    id: string;
    name: string;
    price_amount: string;
    currency: string;
    in_stock: boolean;
    thumbnail_url?: string | null;
  }[];
}

// ---- V4 / V6.1 Research Types (TrustLens, FairFeed, IntentPilot) ----

export type ClaimSourceType =
  | 'seller_claim'
  | 'visual_demo'
  | 'catalog_spec'
  | 'ai_interpretation';

export type ClaimVerificationStatus =
  | 'supported'
  | 'contradicted'
  | 'insufficient'
  | 'not_evaluated';

export interface TrustLensClaim {
  id: string;
  videoId: string;
  productId: string;
  timestampSeconds: number;
  claimText: string;
  sourceType: ClaimSourceType;
  verificationStatus: ClaimVerificationStatus;
  evidenceSummary: string;
  evidenceId?: string;
  mediaVersion?: string;
  startMs?: number;
  endMs?: number;
  sourceReference?: string;
  annotationProvenance?: string;
  rationale?: string;
}

export interface FairFeedControls {
  personalRelevance: number;
  priceSuitability: number;
  discoveryDiversity: number;
  evidenceQuality: number;
  repetitionAvoidance: number;
}
