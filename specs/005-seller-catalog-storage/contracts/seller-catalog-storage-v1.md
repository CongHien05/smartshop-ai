# Hợp đồng giao diện — `005-seller-catalog-storage` (API v1.0 Approved)

**Căn cứ**: [API Design v1.0](../../docs/api/API-DESIGN-v1.0.md) (§4.2, §5–6, §10.2, §12.1) · [router.ts](../../supabase/functions/_shared/router.ts). Không thay đổi hợp đồng API v1.0 đã duyệt.

## 1. Bốn tuyến Seller Products P0 trên bề mặt `api-v1-private` (`access: "S"`)

| Method & Path | Query / Body | Response thành công | Mã lỗi đặc thù |
|---|---|---|---|
| `GET /seller/products` | `status? (draft\|active\|hidden)`, `limit? (1..50)`, `cursor?` | `200 { data: { items: SellerProduct[], next_cursor } }` | `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `503 SERVICE_UNAVAILABLE` |
| `POST /seller/products` | `{ name, category_id, price_amount, description?, attributes? }` | `201 { data: SellerProduct }` (`status: "draft"`, `stock_quantity: 0`, `moderation_hidden: false`, `images: []`) | `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `503 SERVICE_UNAVAILABLE` |
| `POST /seller/products/{id}/image-upload-session` | `{ content_type, size_bytes }` | `201 { data: { transport: "signed_upload", upload_url, upload_token, expires_at, image_token } }` | `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `422 MEDIA_INVALID`, `503 MEDIA_UNAVAILABLE`, `503 SERVICE_UNAVAILABLE` |
| `PATCH /seller/products/{id}` | `{ name?, category_id?, price_amount?, description?, attributes?, status?, stock_quantity?, expected_stock_quantity?, images? }` | `200 { data: SellerProduct }` | `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `409 STOCK_CHANGED`, `409 STOCK_LIMIT_EXCEEDED`, `409 PRODUCT_NOT_READY`, `409 UPLOAD_INCOMPLETE`, `410 UPLOAD_EXPIRED`, `422 MEDIA_INVALID`, `503 MEDIA_UNAVAILABLE`, `503 SERVICE_UNAVAILABLE` |

## 2. Cấu trúc `SellerProduct` (API §5)

```json
{
  "id": "uuid",
  "shop_id": "uuid",
  "category_id": "uuid",
  "name": "Áo thun",
  "description": "Cotton 100%",
  "attributes": { "size": "M" },
  "price_amount": "125000",
  "stock_quantity": 10,
  "status": "active",
  "moderation_hidden": false,
  "images": [
    { "id": "uuid", "url": "https://...", "position": 0 }
  ]
}
```

## 3. Cập nhật `createPrivateGateway` & `createPublicGateway` (`_shared/gateway.ts`)

- Ghép `...createSellerProductHandlers({ pool, cursor, storage, imageTokenSigner })` vào `createPrivateGateway` → nâng tổng tuyến hoạt động trên 2 điểm vào Edge từ **25 → 29 / 38 tuyến P0** (4 PUB + 25 Private).
- Hỗ trợ gắn tùy chọn `storage` vào `createPublicGateway` để ký URL ảnh công khai qua `app.resolve_public_product_image_path(productId, imageId)` (kiểm lại trạng thái công khai ngay lúc ký, TTL 5 phút).
