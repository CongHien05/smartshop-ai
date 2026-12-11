# Hợp đồng giao diện — `004-admin-governance` (API v1.0 Approved)

**Căn cứ**: [API Design v1.0](../../docs/api/API-DESIGN-v1.0.md) (§4.5, §5–6) · [router.ts](../../supabase/functions/_shared/router.ts) · **Quyết định `R08` đã chốt**. Không thay đổi hợp đồng API v1.0 đã duyệt.

## 1. Năm tuyến Admin P0 trên bề mặt `api-v1-private` (`access: "A"`)

| Method & Path | Query / Body | Response thành công | Mã lỗi đặc thù |
|---|---|---|---|
| `GET /admin/seller-applications` | `status? (pending\|approved\|rejected)`, `limit? (1..50)`, `cursor?` | `200 { data: { items: SellerApplication[], next_cursor } }` (`id, customer_id, status, created_at, reviewed_at`; không có `reviewed_by`) | `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `503 SERVICE_UNAVAILABLE` |
| `PATCH /admin/seller-applications/{id}` | `{ decision: "approved" \| "rejected" }` | `200 { data: SellerApplication }` (idempotent khi trùng quyết định) | `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `409 APPLICATION_STATE_CONFLICT`, `503 SERVICE_UNAVAILABLE` |
| `GET /admin/users` | `limit? (1..50)`, `cursor?` | `200 { data: { items: AdminUserSummary[], next_cursor } }` (`id, display_name, roles, created_at` theo `R08`; không có `email`) | `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `503 SERVICE_UNAVAILABLE` |
| `PATCH /admin/content/{id}/visibility` | `{ resource_type: "product" \| "video", visible: false }` | `200 { data: { id, resource_type, visible: false } }` (lần đầu ghi 1 dòng `audit_logs`, lặp lại không ghi thêm) | `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `503 SERVICE_UNAVAILABLE` |
| `GET /admin/orders` | `status?`, `shop_id?`, `limit? (1..50)`, `cursor?` | `200 { data: { items: OrderSummary[], next_cursor } }` (`id, shop_id, status, payment_method, total_amount, currency, created_at`; không có `shipping` hay `buyer_id`) | `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `503 SERVICE_UNAVAILABLE` |

## 2. Cập nhật `createPrivateGateway` (`_shared/gateway.ts`)

- `authorize(actor, "A")` gọi `app.admin_has_access()` (trước đó trả `false`).
- Ghép `...createAdminHandlers({ pool, cursor })` vào `handlers` của `createPrivateGateway`, nâng tổng số tuyến hoạt động trên 2 điểm vào Edge từ **20 → 25 / 38 tuyến P0** (4 PUB + 21 Private). 13 tuyến còn lại (Seller Products 4, Seller Videos 5, Public Videos 3, AI Chat 1) giữ fail-closed `503 SERVICE_UNAVAILABLE`.
