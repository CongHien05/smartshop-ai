// ============================================================
// SMARTSHOP AI — COMPREHENSIVE MOCK DATA
// DEMO MODE: All data is simulated for frontend preview.
// No real backend connection is established in demo mode.
// ============================================================

import type {
  Profile,
  Category,
  Shop,
  ProductCard,
  ProductDetail,
  SellerProduct,
  Cart,
  Address,
  OrderSummary,
  OrderDetail,
  VideoCard,
  SellerVideo,
  AiAnswer,
  SellerApplication,
  AdminUserSummary,
  Page,
  ApiResponse,
} from '../types';

// ============================================================
// DEMO MODE FLAG
// ============================================================

// Authorized local CC0 fastStart H.264/AAC sample MP4 for Demo Mode only.
// In Real Mode, playback URLs come strictly from GET /api/v1/videos/{id}/playback.
const DEMO_LOCAL_VIDEO_URL = '/videos/demo-cc0-fallback.mp4';
const DEMO_VIDEO_URLS: Record<string, string> = {
  'pulse-anc-night-v1': '/demo-pulse/anc-night.mp4',
  'pulse-gt5-sunrise-v1': '/demo-pulse/gt5-sunrise.mp4',
  'pulse-mini-creek-v1': '/demo-pulse/mini-creek.mp4',
  'vid-01': DEMO_LOCAL_VIDEO_URL,
  'vid-02': DEMO_LOCAL_VIDEO_URL,
  'vid-03': DEMO_LOCAL_VIDEO_URL,
  'vid-04': DEMO_LOCAL_VIDEO_URL,
  'vid-05': DEMO_LOCAL_VIDEO_URL,
  'vid-06': DEMO_LOCAL_VIDEO_URL,
};

const DEMO_PULSE_PRODUCT_MAP: Record<string, string[]> = {
  'pulse-anc-night-v1': ['prod-01'],
  'pulse-gt5-sunrise-v1': ['prod-03'],
  'pulse-mini-creek-v1': ['prod-09'],
};

export const DEMO_MODE = !process.env.NEXT_PUBLIC_SUPABASE_URL;

// ============================================================
// CATEGORIES
// ============================================================

export const MOCK_CATEGORIES: Category[] = [
  { id: 'cat-01', name: 'Công nghệ', slug: 'cong-nghe' },
  { id: 'cat-02', name: 'Thời trang', slug: 'thoi-trang' },
  { id: 'cat-03', name: 'Phụ kiện', slug: 'phu-kien' },
  { id: 'cat-04', name: 'Gia dụng', slug: 'gia-dung' },
  { id: 'cat-05', name: 'Sách', slug: 'sach' },
  { id: 'cat-06', name: 'Thể thao', slug: 'the-thao' },
];

export const CATEGORY_ICONS: Record<string, string> = {
  'cong-nghe': '💻',
  'thoi-trang': '👗',
  'phu-kien': '👜',
  'gia-dung': '🏠',
  'sach': '📚',
  'the-thao': '⚽',
};

// ============================================================
// SHOPS
// ============================================================

export const MOCK_SHOPS: Shop[] = [
  { id: 'shop-01', name: 'TechViet Store' },
  { id: 'shop-02', name: 'Fashion House VN' },
  { id: 'shop-03', name: 'HomeDecor Pro' },
];

// ============================================================
// PRODUCTS
// ============================================================

export const MOCK_PRODUCTS: ProductDetail[] = [
  {
    id: 'prod-01',
    shop_id: 'shop-01',
    category_id: 'cat-01',
    name: 'Tai nghe Bluetooth ANC Pro X1',
    price_amount: '449000',
    thumbnail_url: null,
    in_stock: true,
    description: 'Tai nghe không dây chống ồn chủ động, thời lượng pin 30 giờ, kết nối Bluetooth 5.3. Âm thanh Hi-Fi với driver 40mm. Phù hợp cho làm việc, học tập và giải trí.',
    attributes: { brand: 'TechPro', color: 'Đen', connectivity: 'Bluetooth 5.3', battery: '30 giờ' },
    images: [{ id: 'img-01-1', url: '', position: 0 }],
  },
  {
    id: 'prod-02',
    shop_id: 'shop-02',
    category_id: 'cat-02',
    name: 'Áo Thun Cotton Organic Premium',
    price_amount: '159000',
    thumbnail_url: null,
    in_stock: true,
    description: 'Áo thun 100% cotton hữu cơ, mềm mại và thoáng khí. Thiết kế tối giản, phù hợp mọi phong cách. Wash được bền màu đến 50 lần giặt.',
    attributes: { material: 'Cotton 100%', sizes: ['S', 'M', 'L', 'XL'], colors: ['Trắng', 'Đen', 'Xanh navy'] },
    images: [{ id: 'img-02-1', url: '', position: 0 }],
  },
  {
    id: 'prod-03',
    shop_id: 'shop-01',
    category_id: 'cat-01',
    name: 'Đồng Hồ Thông Minh SmartBand GT5',
    price_amount: '1290000',
    thumbnail_url: null,
    in_stock: true,
    description: 'Đồng hồ thông minh theo dõi sức khỏe toàn diện: nhịp tim, SpO2, giấc ngủ. Màn hình AMOLED 1.4", chống nước 5ATM.',
    attributes: { brand: 'SmartBand', display: 'AMOLED 1.4"', waterproof: '5ATM', battery: '7 ngày' },
    images: [{ id: 'img-03-1', url: '', position: 0 }],
  },
  {
    id: 'prod-04',
    shop_id: 'shop-02',
    category_id: 'cat-02',
    name: 'Giày Thể Thao Urban Runner V2',
    price_amount: '599000',
    thumbnail_url: null,
    in_stock: true,
    description: 'Giày chạy bộ đô thị với đệm khí EVA, đế ngoài chống trượt. Thiết kế thoáng khí, trọng lượng nhẹ chỉ 280g.',
    attributes: { material: 'Mesh thoáng khí', sole: 'EVA + Rubber', weight: '280g', sizes: ['38', '39', '40', '41', '42', '43'] },
    images: [{ id: 'img-04-1', url: '', position: 0 }],
  },
  {
    id: 'prod-05',
    shop_id: 'shop-03',
    category_id: 'cat-03',
    name: 'Balo Du Lịch Chống Thấm 35L',
    price_amount: '329000',
    thumbnail_url: null,
    in_stock: true,
    description: 'Balo 35L vải Oxford 600D chống thấm nước. Ngăn laptop 15.6", nhiều ngăn tiện dụng. Dây đeo ergonomic giảm mỏi vai.',
    attributes: { capacity: '35L', material: 'Oxford 600D', laptop: '15.6"', weight: '800g' },
    images: [{ id: 'img-05-1', url: '', position: 0 }],
  },
  {
    id: 'prod-06',
    shop_id: 'shop-03',
    category_id: 'cat-04',
    name: 'Đèn Bàn LED Cảm Ứng 3 Chế Độ',
    price_amount: '219000',
    thumbnail_url: null,
    in_stock: true,
    description: 'Đèn bàn LED cảm ứng điều chỉnh 3 mức độ sáng. Ánh sáng tự nhiên bảo vệ mắt. Cổng sạc USB tích hợp. Góc xoay 180 độ linh hoạt.',
    attributes: { power: '10W', modes: '3 chế độ', usb: 'Có', rotation: '180 độ' },
    images: [{ id: 'img-06-1', url: '', position: 0 }],
  },
  {
    id: 'prod-07',
    shop_id: 'shop-01',
    category_id: 'cat-01',
    name: 'Máy Ảnh Kỹ Thuật Số 24MP ClearShot',
    price_amount: '2490000',
    thumbnail_url: null,
    in_stock: false,
    description: 'Máy ảnh compact 24MP, zoom quang học 10x. Quay video 4K 30fps. Pin 400 ảnh/lần sạc. Chống rung quang học OIS.',
    attributes: { megapixels: '24MP', zoom: '10x optical', video: '4K 30fps', ois: 'Có' },
    images: [{ id: 'img-07-1', url: '', position: 0 }],
  },
  {
    id: 'prod-08',
    shop_id: 'shop-02',
    category_id: 'cat-03',
    name: 'Túi Xách Tay Da PU Thời Trang',
    price_amount: '389000',
    thumbnail_url: null,
    in_stock: true,
    description: 'Túi xách tay nữ da PU cao cấp. Nhiều ngăn tiện dụng, khóa kéo chắc chắn. Kích thước 30x12x25cm, phù hợp đi làm và mua sắm.',
    attributes: { material: 'Da PU', dimensions: '30x12x25cm', closure: 'Khóa kéo', colors: ['Đen', 'Nâu', 'Be'] },
    images: [{ id: 'img-08-1', url: '', position: 0 }],
  },
  {
    id: 'prod-09',
    shop_id: 'shop-01',
    category_id: 'cat-01',
    name: 'Loa Bluetooth Mini Waterproof',
    price_amount: '299000',
    thumbnail_url: null,
    in_stock: true,
    description: 'Loa không dây nhỏ gọn chống nước IPX7. Âm thanh 360° mạnh mẽ. Pin 12 giờ, sạc nhanh 1.5 giờ. Có thể ghép đôi 2 loa.',
    attributes: { waterproof: 'IPX7', battery: '12 giờ', power: '10W', bluetooth: '5.0' },
    images: [{ id: 'img-09-1', url: '', position: 0 }],
  },
  {
    id: 'prod-10',
    shop_id: 'shop-03',
    category_id: 'cat-06',
    name: 'Dây Nhảy Thể Dục Tốc Độ Cao',
    price_amount: '89000',
    thumbnail_url: null,
    in_stock: true,
    description: 'Dây nhảy thép có vỏ bọc PVC, tay cầm chống trượt. Điều chỉnh độ dài phù hợp mọi chiều cao. Dành cho HIIT và cardio.',
    attributes: { material: 'Thép + PVC', adjustable: 'Có', weight: '150g', suitable: 'Mọi lứa tuổi' },
    images: [{ id: 'img-10-1', url: '', position: 0 }],
  },
  {
    id: 'prod-11',
    shop_id: 'shop-02',
    category_id: 'cat-02',
    name: 'Quần Jogger Thể Thao Co Giãn 4D',
    price_amount: '245000',
    thumbnail_url: null,
    in_stock: true,
    description: 'Quần jogger vải thun co giãn 4 chiều thoải mái. Túi khóa kéo hai bên. Phù hợp tập gym, chạy bộ và mặc hàng ngày.',
    attributes: { material: 'Polyester + Spandex', stretch: '4 chiều', pockets: '2 túi khóa kéo', sizes: ['S', 'M', 'L', 'XL', 'XXL'] },
    images: [{ id: 'img-11-1', url: '', position: 0 }],
  },
  {
    id: 'prod-12',
    shop_id: 'shop-03',
    category_id: 'cat-04',
    name: 'Nồi Chiên Không Dầu 5L Digital',
    price_amount: '1850000',
    thumbnail_url: null,
    in_stock: true,
    description: 'Nồi chiên không dầu dung tích 5L, màn hình digital dễ sử dụng. 8 chương trình nấu cài sẵn. Tiết kiệm 80% dầu ăn.',
    attributes: { capacity: '5L', programs: '8 chương trình', power: '1500W', display: 'Digital LCD' },
    images: [{ id: 'img-12-1', url: '', position: 0 }],
  },
];

// ============================================================
// PRODUCT CARD VIEW (derived from full products)
// ============================================================

export const MOCK_PRODUCT_CARDS: ProductCard[] = MOCK_PRODUCTS.map(p => ({
  id: p.id,
  shop_id: p.shop_id,
  category_id: p.category_id,
  name: p.name,
  price_amount: p.price_amount,
  thumbnail_url: p.thumbnail_url,
  in_stock: p.in_stock,
}));

// ============================================================
// SELLER PRODUCTS
// ============================================================

export const MOCK_SELLER_PRODUCTS: SellerProduct[] = [
  {
    id: 'prod-01',
    shop_id: 'shop-01',
    category_id: 'cat-01',
    name: 'Tai nghe Bluetooth ANC Pro X1',
    price_amount: '449000',
    thumbnail_url: null,
    in_stock: true,
    stock_quantity: 45,
    status: 'active',
    moderation_hidden: false,
    description: 'Tai nghe không dây chống ồn chủ động.',
    attributes: { brand: 'TechPro' },
    images: [],
  },
  {
    id: 'prod-03',
    shop_id: 'shop-01',
    category_id: 'cat-01',
    name: 'Đồng Hồ Thông Minh SmartBand GT5',
    price_amount: '1290000',
    thumbnail_url: null,
    in_stock: true,
    stock_quantity: 12,
    status: 'active',
    moderation_hidden: false,
    description: 'Đồng hồ thông minh theo dõi sức khỏe.',
    attributes: { brand: 'SmartBand' },
    images: [],
  },
  {
    id: 'prod-07',
    shop_id: 'shop-01',
    category_id: 'cat-01',
    name: 'Máy Ảnh Kỹ Thuật Số 24MP ClearShot',
    price_amount: '2490000',
    thumbnail_url: null,
    in_stock: false,
    stock_quantity: 0,
    status: 'active',
    moderation_hidden: false,
    description: 'Máy ảnh compact 24MP.',
    attributes: {},
    images: [],
  },
  {
    id: 'prod-draft-01',
    shop_id: 'shop-01',
    category_id: 'cat-01',
    name: 'Bàn Phím Cơ RGB Pro (Nháp)',
    price_amount: '750000',
    thumbnail_url: null,
    in_stock: false,
    stock_quantity: 0,
    status: 'draft',
    moderation_hidden: false,
    description: 'Bàn phím cơ RGB với switch Cherry MX Red.',
    attributes: {},
    images: [],
  },
];

// ============================================================
// PROFILES
// ============================================================

export const MOCK_CUSTOMER_PROFILE: Profile = {
  id: 'user-01',
  display_name: 'Nguyễn Minh Anh',
  roles: ['customer'],
};

export const MOCK_SELLER_PROFILE: Profile = {
  id: 'user-02',
  display_name: 'Trần Văn Bình',
  roles: ['customer', 'seller'],
};

export const MOCK_ADMIN_PROFILE: Profile = {
  id: 'user-admin',
  display_name: 'Admin SmartShop',
  roles: ['admin'],
};

// ============================================================
// CART
// ============================================================

export const MOCK_CART: Cart = {
  items: [
    {
      id: 'cart-item-01',
      product_id: 'prod-01',
      shop_id: 'shop-01',
      quantity: 1,
      availability: 'available',
      product: MOCK_PRODUCT_CARDS[0],
    },
    {
      id: 'cart-item-02',
      product_id: 'prod-03',
      shop_id: 'shop-01',
      quantity: 2,
      availability: 'available',
      product: MOCK_PRODUCT_CARDS[2],
    },
    {
      id: 'cart-item-03',
      product_id: 'prod-02',
      shop_id: 'shop-02',
      quantity: 1,
      availability: 'available',
      product: MOCK_PRODUCT_CARDS[1],
    },
  ],
};

// ============================================================
// ADDRESSES
// ============================================================

export const MOCK_ADDRESSES: Address[] = [
  {
    id: 'addr-01',
    recipient_name: 'Nguyễn Minh Anh',
    recipient_phone: '0901234567',
    address_text: '123 Đường Lê Lợi, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh',
  },
  {
    id: 'addr-02',
    recipient_name: 'Nguyễn Minh Anh',
    recipient_phone: '0901234567',
    address_text: '456 Nguyễn Trãi, Phường 7, Quận 5, TP. Hồ Chí Minh',
  },
];

// ============================================================
// ORDERS
// ============================================================

export const MOCK_ORDERS: OrderSummary[] = [
  {
    id: 'order-01',
    shop_id: 'shop-01',
    status: 'delivered',
    payment_method: 'demo_cod',
    total_amount: '449000',
    currency: 'VND',
    created_at: '2026-11-20T10:00:00Z',
  },
  {
    id: 'order-02',
    shop_id: 'shop-02',
    status: 'shipping',
    payment_method: 'demo_paid',
    total_amount: '758000',
    currency: 'VND',
    created_at: '2026-11-25T14:30:00Z',
  },
  {
    id: 'order-03',
    shop_id: 'shop-01',
    status: 'pending',
    payment_method: 'demo_cod',
    total_amount: '2580000',
    currency: 'VND',
    created_at: '2026-11-28T09:15:00Z',
  },
  {
    id: 'order-04',
    shop_id: 'shop-03',
    status: 'cancelled',
    payment_method: 'demo_cod',
    total_amount: '329000',
    currency: 'VND',
    created_at: '2026-11-15T16:00:00Z',
  },
  {
    id: 'order-05',
    shop_id: 'shop-01',
    status: 'confirmed',
    payment_method: 'demo_paid',
    total_amount: '1290000',
    currency: 'VND',
    created_at: '2026-11-27T11:00:00Z',
  },
];

export const MOCK_ORDER_DETAILS: Record<string, OrderDetail> = {
  'order-01': {
    ...MOCK_ORDERS[0],
    items: [{ product_id: 'prod-01', product_name: 'Tai nghe Bluetooth ANC Pro X1', unit_price: '449000', quantity: 1 }],
    shipping: MOCK_ADDRESSES[0],
  },
  'order-02': {
    ...MOCK_ORDERS[1],
    items: [
      { product_id: 'prod-02', product_name: 'Áo Thun Cotton Organic Premium', unit_price: '159000', quantity: 1 },
      { product_id: 'prod-04', product_name: 'Giày Thể Thao Urban Runner V2', unit_price: '599000', quantity: 1 },
    ],
    shipping: MOCK_ADDRESSES[0],
  },
  'order-03': {
    ...MOCK_ORDERS[2],
    items: [
      { product_id: 'prod-03', product_name: 'Đồng Hồ Thông Minh SmartBand GT5', unit_price: '1290000', quantity: 1 },
      { product_id: 'prod-09', product_name: 'Loa Bluetooth Mini Waterproof', unit_price: '299000', quantity: 1 },
      { product_id: 'prod-01', product_name: 'Tai nghe Bluetooth ANC Pro X1', unit_price: '449000', quantity: 1 },
      { product_id: 'prod-10', product_name: 'Dây Nhảy Thể Dục Tốc Độ Cao', unit_price: '89000', quantity: 6 },
    ],
    shipping: MOCK_ADDRESSES[1],
  },
  'order-04': {
    ...MOCK_ORDERS[3],
    items: [{ product_id: 'prod-05', product_name: 'Balo Du Lịch Chống Thấm 35L', unit_price: '329000', quantity: 1 }],
    shipping: MOCK_ADDRESSES[0],
  },
  'order-05': {
    ...MOCK_ORDERS[4],
    items: [{ product_id: 'prod-03', product_name: 'Đồng Hồ Thông Minh SmartBand GT5', unit_price: '1290000', quantity: 1 }],
    shipping: MOCK_ADDRESSES[1],
  },
};

// ============================================================
// VIDEOS
// ============================================================

export const MOCK_VIDEO_CARDS: VideoCard[] = [
  { id: 'vid-01', caption: 'Review tai nghe ANC tốt nhất tầm giá dưới 500k 🎧', duration_ms: 45000, published_at: '2026-11-25T08:00:00Z', shop_id: 'shop-01' },
  { id: 'vid-02', caption: 'Outfit của tuần: Áo thun + Jogger thoải mái cả ngày 👕', duration_ms: 32000, published_at: '2026-11-24T10:00:00Z', shop_id: 'shop-02' },
  { id: 'vid-03', caption: 'Unbox đồng hồ thông minh GT5 — xứng đáng từng đồng?', duration_ms: 60000, published_at: '2026-11-23T14:00:00Z', shop_id: 'shop-01' },
  { id: 'vid-04', caption: 'Mẹo chọn giày chạy bộ đúng chuẩn cho người mới bắt đầu 👟', duration_ms: 55000, published_at: '2026-11-22T09:30:00Z', shop_id: 'shop-02' },
  { id: 'vid-05', caption: 'Setup góc làm việc tại nhà dưới 1 triệu — đẹp bất ngờ! 🏠', duration_ms: 48000, published_at: '2026-11-21T16:00:00Z', shop_id: 'shop-03' },
  { id: 'vid-06', caption: 'Loa bluetooth mini — nghe nhạc cả ngày không lo hết pin', duration_ms: 28000, published_at: '2026-11-20T11:00:00Z', shop_id: 'shop-01' },
];

export const MOCK_SELLER_VIDEOS: SellerVideo[] = [
  { id: 'vid-01', caption: 'Review tai nghe ANC tốt nhất tầm giá dưới 500k', upload_status: 'ready', is_public: true, moderation_hidden: false, product_ids: ['prod-01'], duration_ms: 45000 },
  { id: 'vid-03', caption: 'Unbox đồng hồ thông minh GT5', upload_status: 'ready', is_public: true, moderation_hidden: false, product_ids: ['prod-03'], duration_ms: 60000 },
  { id: 'vid-06', caption: 'Loa bluetooth mini', upload_status: 'ready', is_public: false, moderation_hidden: false, product_ids: ['prod-09'], duration_ms: 28000 },
  { id: 'vid-draft', caption: null, upload_status: 'pending', is_public: false, moderation_hidden: false, product_ids: [], duration_ms: null },
];

// ============================================================
// AI RESPONSES
// ============================================================

export const MOCK_AI_ANSWER: AiAnswer = {
  status: 'answered',
  message: 'Dựa trên yêu cầu của bạn, tôi tìm thấy một số sản phẩm phù hợp đang có hàng và đang được bán trên SmartShop AI.',
  products: [
    { id: 'prod-01', name: 'Tai nghe Bluetooth ANC Pro X1', price_amount: '449000', currency: 'VND', in_stock: true, product_path: '/san-pham/prod-01' },
    { id: 'prod-09', name: 'Loa Bluetooth Mini Waterproof', price_amount: '299000', currency: 'VND', in_stock: true, product_path: '/san-pham/prod-09' },
  ],
};

// ============================================================
// ADMIN DATA
// ============================================================

export const MOCK_SELLER_APPLICATIONS: SellerApplication[] = [
  { id: 'app-01', customer_id: 'user-03', status: 'pending', created_at: '2026-11-28T10:00:00Z', reviewed_at: null },
  { id: 'app-02', customer_id: 'user-04', status: 'approved', created_at: '2026-11-25T09:00:00Z', reviewed_at: '2026-11-26T14:00:00Z' },
  { id: 'app-03', customer_id: 'user-05', status: 'rejected', created_at: '2026-11-20T08:00:00Z', reviewed_at: '2026-11-21T10:00:00Z' },
];

export const MOCK_ADMIN_USERS: AdminUserSummary[] = [
  { id: 'user-01', display_name: 'Nguyễn Minh Anh', roles: ['customer'], created_at: '2026-11-01T00:00:00Z' },
  { id: 'user-02', display_name: 'Trần Văn Bình', roles: ['customer', 'seller'], created_at: '2026-11-02T00:00:00Z' },
  { id: 'user-03', display_name: 'Lê Thị Cúc', roles: ['customer'], created_at: '2026-11-10T00:00:00Z' },
  { id: 'user-04', display_name: 'Phạm Đức Dũng', roles: ['customer', 'seller'], created_at: '2026-11-05T00:00:00Z' },
  { id: 'user-05', display_name: 'Hoàng Thị Linh', roles: ['customer'], created_at: '2026-11-08T00:00:00Z' },
  { id: 'user-admin', display_name: 'Admin SmartShop', roles: ['admin'], created_at: '2026-10-01T00:00:00Z' },
];

// ============================================================
// HELPER: Simulate async delay
// ============================================================

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function randomDelay(): Promise<void> {
  return delay(200 + Math.random() * 200);
}

function ok<T>(data: T): ApiResponse<T> {
  return { data };
}

function page<T>(items: T[], cursor: string | null = null): ApiResponse<{ items: T[]; next_cursor: string | null }> {
  return { data: { items, next_cursor: cursor } };
}

// ============================================================
// MOCK API FUNCTIONS
// ============================================================

export const mockApi = {
  // Profile
  async getMe(): Promise<ApiResponse<typeof MOCK_CUSTOMER_PROFILE>> {
    await randomDelay();
    return ok(MOCK_CUSTOMER_PROFILE);
  },

  async patchMe(payload: { display_name: string }): Promise<ApiResponse<typeof MOCK_CUSTOMER_PROFILE>> {
    await randomDelay();
    return ok({ ...MOCK_CUSTOMER_PROFILE, display_name: payload.display_name });
  },

  async postSellerApplication(): Promise<ApiResponse<SellerApplication>> {
    await randomDelay();
    return ok({ id: 'app-new', customer_id: 'user-01', status: 'pending', created_at: new Date().toISOString(), reviewed_at: null });
  },

  // Categories
  async getCategories(): Promise<ApiResponse<Page<Category>>> {
    await randomDelay();
    return page(MOCK_CATEGORIES);
  },

  // Products
  async getProducts(params?: { q?: string; category_id?: string; min_price?: string; max_price?: string; cursor?: string; limit?: number }): Promise<ApiResponse<Page<ProductCard>>> {
    await randomDelay();
    let items = MOCK_PRODUCT_CARDS;
    if (params?.q) {
      const q = params.q.toLowerCase();
      items = items.filter(p => p.name.toLowerCase().includes(q));
    }
    if (params?.category_id) {
      items = items.filter(p => p.category_id === params.category_id);
    }
    if (params?.min_price) {
      items = items.filter(p => Number(p.price_amount) >= Number(params.min_price!));
    }
    if (params?.max_price) {
      items = items.filter(p => Number(p.price_amount) <= Number(params.max_price!));
    }
    return page(items);
  },

  async getProduct(id: string): Promise<ApiResponse<ProductDetail>> {
    await randomDelay();
    const product = MOCK_PRODUCTS.find(p => p.id === id);
    if (!product) return { error: { code: 'NOT_FOUND', message: 'Sản phẩm không tồn tại.', request_id: 'mock' } };
    return ok(product);
  },

  async getShop(id: string): Promise<ApiResponse<{ shop: Shop; products: Page<ProductCard> }>> {
    await randomDelay();
    const shop = MOCK_SHOPS.find(s => s.id === id);
    if (!shop) return { error: { code: 'NOT_FOUND', message: 'Cửa hàng không tồn tại.', request_id: 'mock' } };
    const products = MOCK_PRODUCT_CARDS.filter(p => p.shop_id === id);
    return ok({ shop, products: { items: products, next_cursor: null } });
  },

  // Cart
  async getCart(): Promise<ApiResponse<Cart>> {
    await randomDelay();
    return ok(MOCK_CART);
  },

  async putCart(_payload: { product_id: string; quantity: number }): Promise<ApiResponse<Cart>> {
    await randomDelay();
    return ok(MOCK_CART);
  },

  // Addresses
  async getAddresses(): Promise<ApiResponse<Page<Address>>> {
    await randomDelay();
    return page(MOCK_ADDRESSES);
  },

  async postAddress(payload: Address): Promise<ApiResponse<Address>> {
    await randomDelay();
    return ok({ ...payload, id: 'addr-new' });
  },

  async patchAddress(id: string, payload: Partial<Address>): Promise<ApiResponse<Address>> {
    await randomDelay();
    const addr = MOCK_ADDRESSES.find(a => a.id === id);
    if (!addr) return { error: { code: 'NOT_FOUND', message: 'Địa chỉ không tìm thấy.', request_id: 'mock' } };
    return ok({ ...addr, ...payload });
  },

  // Checkout
  async postCheckoutQuote(payload: { cart_item_ids: string[]; address_id: string; payment_method: string }): Promise<ApiResponse<import('../types').CheckoutQuote>> {
    await randomDelay();
    const items = MOCK_CART.items.filter(i => payload.cart_item_ids.includes(i.id) && i.product);
    const total = items.reduce((sum, i) => sum + Number(i.product!.price_amount) * i.quantity, 0);
    return ok({
      shop_id: items[0]?.shop_id ?? 'shop-01',
      items: items.map(i => ({ cart_item_id: i.id, product_name: i.product!.name, quantity: i.quantity, unit_price: i.product!.price_amount })),
      total_amount: total.toString(),
      currency: 'VND',
      quote_token: 'mock-quote-token-' + Date.now(),
      expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    });
  },

  async postCheckout(_payload: import('../types').CheckoutRequest): Promise<ApiResponse<import('../types').CheckoutResult>> {
    await delay(800);
    return ok({ state: 'succeeded', order_id: 'order-new' });
  },

  // Orders
  async getOrders(): Promise<ApiResponse<Page<import('../types').OrderSummary>>> {
    await randomDelay();
    return page(MOCK_ORDERS);
  },

  async getOrder(id: string): Promise<ApiResponse<OrderDetail>> {
    await randomDelay();
    const order = MOCK_ORDER_DETAILS[id];
    if (!order) return { error: { code: 'NOT_FOUND', message: 'Đơn hàng không tìm thấy.', request_id: 'mock' } };
    return ok(order);
  },

  async cancelOrder(id: string): Promise<ApiResponse<{ order_id: string; status: string }>> {
    await randomDelay();
    return ok({ order_id: id, status: 'cancelled' });
  },

  // Seller products
  async getSellerProducts(): Promise<ApiResponse<Page<SellerProduct>>> {
    await randomDelay();
    return page(MOCK_SELLER_PRODUCTS);
  },

  async postSellerProduct(payload: Partial<SellerProduct>): Promise<ApiResponse<SellerProduct>> {
    await randomDelay();
    return ok({ ...MOCK_SELLER_PRODUCTS[0], ...payload, id: 'prod-new' } as SellerProduct);
  },

  async patchSellerProduct(id: string, payload: Partial<SellerProduct>): Promise<ApiResponse<SellerProduct>> {
    await randomDelay();
    const product = MOCK_SELLER_PRODUCTS.find(p => p.id === id);
    if (!product) return { error: { code: 'NOT_FOUND', message: 'Sản phẩm không tìm thấy.', request_id: 'mock' } };
    return ok({ ...product, ...payload });
  },

  // Seller orders
  async getSellerOrders(): Promise<ApiResponse<Page<import('../types').OrderSummary>>> {
    await randomDelay();
    return page(MOCK_ORDERS.slice(0, 3));
  },

  async getSellerOrder(id: string): Promise<ApiResponse<OrderDetail>> {
    return this.getOrder(id);
  },

  async patchSellerOrder(id: string, status: string): Promise<ApiResponse<{ order_id: string; status: string }>> {
    await randomDelay();
    return ok({ order_id: id, status });
  },

  // Videos
  async getVideoFeed(): Promise<ApiResponse<Page<VideoCard>>> {
    await randomDelay();
    return page(MOCK_VIDEO_CARDS);
  },

  async getVideoPlayback(id: string): Promise<ApiResponse<{ url: string; expires_at: string }>> {
    await randomDelay();
    const url = DEMO_VIDEO_URLS[id] ?? DEMO_VIDEO_URLS['vid-01'];
    return ok({ url, expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString() });
  },

  async getVideoProducts(id: string): Promise<ApiResponse<Page<ProductCard>>> {
    await randomDelay();
    const pulseProductIds = DEMO_PULSE_PRODUCT_MAP[id];
    if (pulseProductIds) {
      const products = MOCK_PRODUCT_CARDS.filter((p) => pulseProductIds.includes(p.id));
      return page(products);
    }
    const video = MOCK_SELLER_VIDEOS.find(v => v.id === id);
    if (!video) return page([]);
    const products = MOCK_PRODUCT_CARDS.filter(p => video.product_ids.includes(p.id));
    return page(products);
  },

  async getSellerVideos(): Promise<ApiResponse<Page<SellerVideo>>> {
    await randomDelay();
    return page(MOCK_SELLER_VIDEOS);
  },

  async patchSellerVideo(id: string, payload: { caption?: string; product_ids?: string[]; is_public?: boolean }): Promise<ApiResponse<SellerVideo>> {
    await randomDelay();
    const video = MOCK_SELLER_VIDEOS.find(v => v.id === id);
    if (!video) return { error: { code: 'NOT_FOUND', message: 'Video không tìm thấy.', request_id: 'mock' } };
    return ok({ ...video, ...payload });
  },

  async deleteSellerVideo(_id: string): Promise<ApiResponse<null>> {
    await randomDelay();
    return ok(null);
  },

  // AI
  async postAiChat(question: string): Promise<ApiResponse<import('../types').AiAnswer>> {
    await delay(800);
    const { buildSmartDemoAiAnswer } = await import('../recommendation-demo-engine');
    return ok(buildSmartDemoAiAnswer(question));
  },

  // Admin
  async getAdminSellerApplications(): Promise<ApiResponse<Page<SellerApplication>>> {
    await randomDelay();
    return page(MOCK_SELLER_APPLICATIONS);
  },

  async patchAdminSellerApplication(id: string, decision: 'approved' | 'rejected'): Promise<ApiResponse<SellerApplication>> {
    await randomDelay();
    const app = MOCK_SELLER_APPLICATIONS.find(a => a.id === id);
    if (!app) return { error: { code: 'NOT_FOUND', message: 'Đơn đăng ký không tìm thấy.', request_id: 'mock' } };
    return ok({ ...app, status: decision, reviewed_at: new Date().toISOString() });
  },

  async getAdminUsers(): Promise<ApiResponse<Page<AdminUserSummary>>> {
    await randomDelay();
    return page(MOCK_ADMIN_USERS);
  },

  async getAdminOrders(): Promise<ApiResponse<Page<import('../types').OrderSummary>>> {
    await randomDelay();
    return page(MOCK_ORDERS);
  },

  async patchAdminContentVisibility(id: string, resource_type: 'product' | 'video', visible: boolean): Promise<ApiResponse<{ id: string; resource_type: string; visible: boolean }>> {
    await randomDelay();
    return ok({ id, resource_type, visible });
  },
};
