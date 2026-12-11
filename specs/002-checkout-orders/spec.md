# Đặc tả tính năng — Cart, Address, Checkout & Orders (`ORDER-003`)

**Feature** — `002-checkout-orders` · **Ngày tạo** — 11/12/2026 · **Phụ trách** — Backend Member B
**Căn cứ Approved** — [SRS v1.1](../../docs/SRS-SmartShop-AI-v1.1.md) (`FR-014..FR-021`, `UC-05..UC-08`, `BR-003..BR-009`, `NFR-004/006/014`) · [Database Design v1.0](../../docs/database/DATABASE-DESIGN-v1.0.md) (`§4.8–4.13`, `§8–10`) · [API Design v1.0](../../docs/api/API-DESIGN-v1.0.md) (`§4.3–4.4`, `§5–7`)

## 1. Phạm vi & Ranh giới

- **Trong phạm vi (13 route P0 thuộc `api-v1-private`):**
  1. **Sprint 6A (Đã hoàn tất local & merge `main`):** `GET /cart`, `PUT /cart` (`FR-014`, `FR-015`).
  2. **Sprint 6B (Phase C — Address API):** `GET /addresses`, `POST /addresses`, `PATCH /addresses/{id}` (`FR-016`). Không mở `DELETE /addresses/{id}` trong P0 (DB §8.2).
  3. **Sprint 6C (Phase D — Checkout):** `POST /checkout/quote`, `POST /checkout` (`FR-017`, `FR-021`). Thanh toán mô phỏng (`demo_cod` / `demo_paid`), giỏ đa Seller nhưng mỗi lần checkout xử lý các dòng đã chọn của **đúng một Seller**.
  4. **Sprint 6D (Phase E — Orders):** `GET /orders`, `GET /orders/{id}`, `PATCH /orders/{id}/cancel`, `GET /seller/orders`, `GET /seller/orders/{id}`, `PATCH /seller/orders/{id}` (`FR-018`, `FR-019`, `FR-020`).
- **Ngoài phạm vi:** Checkout nhiều Seller cùng lúc, thanh toán thật, giao diện Web/Expo (thuộc Frontend Member A), P1.

## 2. Yêu cầu chức năng & Bất biến nghiệp vụ

### 2.1. Sprint 6B — Address API (`FR-016`, `UC-06`, `NFR-004/014`)
- **CO-FR-01 (`GET /addresses`):** Chỉ Customer (và Seller dùng quyền mua theo `BR-011`) liệt kê sổ địa chỉ của chính mình. Phân trang keyset theo `(created_at DESC, id DESC)` với `limit` mặc định 20 (tối đa 50) và `cursor` đục ký HMAC gắn phạm vi route.
- **CO-FR-02 (`POST /addresses`):** Tạo địa chỉ mới cho chính `actor_id` đã xác minh; bắt buộc `recipient_name`, `recipient_phone`, `address_text` hợp lệ (khác rỗng sau trim, số điện thoại đúng chuẩn API). Trả `201 Address` gồm đúng `{ id, recipient_name, recipient_phone, address_text }` (không lộ `customer_id`).
- **CO-FR-03 (`PATCH /addresses/{id}`):** Chỉ chủ địa chỉ được sửa các trường gửi lên trong tập `{ recipient_name?, recipient_phone?, address_text? }`. Body rỗng `{}` hoặc khóa ngoài danh sách trả `400 VALIDATION_ERROR`. UUID không tồn tại hoặc thuộc Buyer khác trả `404 NOT_FOUND` (không lộ sự tồn tại). Thay đổi địa chỉ không làm đổi snapshot của đơn hàng cũ (`BR-008`).
- **CO-SR-01 (Phân quyền & RLS Address):** Guest trả `401 UNAUTHENTICATED`; Admin (không có vai trò mua) và tài khoản không có role trả `403 FORBIDDEN`; Buyer A không đọc/sửa được địa chỉ của Buyer B; Seller không truy cập bảng `app.addresses` của Buyer; `app_runtime` không có quyền trực tiếp trên `app.addresses` và chỉ gọi allowlist hàm `app_writer` (`SECURITY DEFINER`, `row_security = on`, `search_path = pg_catalog, pg_temp`).

### 2.2. Sprint 6C — Checkout Quote & Transaction (`FR-017`, `FR-021`, `UC-06`, `NFR-006`)
- **CO-FR-04 (`POST /checkout/quote`):** Xác minh địa chỉ thuộc Buyer, tập `cart_item_ids` không rỗng/không trùng/thuộc giỏ Buyer và cùng một shop, sản phẩm đang bán và đủ tồn hiện hành; tính tổng VND chính xác (`numeric` kiểm cận `bigint`) và cấp `quote_token` có chữ ký ngắn hạn. Không giữ chỗ tồn kho.
- **CO-FR-05 (`POST /checkout`):** Điều phối idempotency 2 bước theo `(customer_id, Idempotency-Key)` + SHA-256 `request_hash` (`hash_version = 1`), khóa `FOR UPDATE NOWAIT` trên `checkout_requests`, thứ tự khóa cố định `checkout_requests → carts → cart_items → addresses → products (FOR NO KEY UPDATE theo ID tăng dần)`, ghi đơn + snapshot + trừ tồn có điều kiện + xóa đúng dòng đã mua + ghi kết quả + `replay_until >= finished_at + 24h` trong cùng giao dịch.
- **CO-FR-06 (Replay & Timeout):** Khác payload -> `409 IDEMPOTENCY_CONFLICT`; đang giữ khóa -> `202 processing` + `Retry-After`; đã kết thúc trong cửa sổ 24h -> trả kết quả gốc; hết cửa sổ -> `410 IDEMPOTENCY_KEY_EXPIRED`.

### 2.3. Sprint 6D — Order Management (`FR-018`, `FR-019`, `FR-020`, `UC-07`, `UC-08`)
- **CO-FR-07 (Buyer Orders):** `GET /orders` (lọc `status?`, phân trang `(created_at DESC, id DESC)`) và `GET /orders/{id}` trả snapshot `items[]` + `shipping` chỉ cho chủ đơn (`buyer_id = actor_id`).
- **CO-FR-08 (`PATCH /orders/{id}/cancel`):** Khóa đơn -> khóa sản phẩm theo ID -> chuyển `pending → cancelled` và hoàn tồn theo snapshot đúng 1 lần (kể cả SKU đã ẩn). Hủy lặp trả `200 cancelled`; nếu Seller đã xác nhận trước trả `409 ORDER_STATE_CONFLICT`.
- **CO-FR-09 (Seller Orders):** `GET /seller/orders`, `GET /seller/orders/{id}` (trường `shipping` chờ chốt `R07`), `PATCH /seller/orders/{id}` chuyển tiến `pending → confirmed → shipping → delivered` đúng shop sở hữu, cạnh tranh trên khóa hàng `orders`.

## 3. Tiêu chí nghiệm thu (AC)

| Mã AC | Phạm vi | Điều kiện đạt |
|---|---|---|
| `CO-AC-01` | Sprint 6B Address | `app_runtime` chỉ gọi 3 hàm allowlist Address; Buyer A/B cô lập 100% (sửa chéo trả `404`), Admin `403`, Guest `401`; phân trang + cursor HMAC chính xác; `DELETE` và đổi `customer_id` bị chặn ở cả ACL và RLS; `test:foundation` + Cart + Catalog không hồi quy. |
| `CO-AC-02` | Sprint 6C Checkout | Đạt đủ `TC-ORDER-01/02/03/05/06/07/08` và `DB-CONC-01/06/07/08` bằng 2 kết nối PostgreSQL 17 thật dưới `app_runtime`. |
| `CO-AC-03` | Sprint 6D Orders | Đạt đủ `TC-ORDER-04`, `TC-AUTH-07` và `DB-CONC-03/04/05`; không tràn `integer` khi hoàn kho; không lộ shipping ngoài phạm vi duyệt. |

## 4. Điểm cần chốt trước các sprint kế tiếp
- **Trước Sprint 6C (Checkout):** Chốt TTL mặc định của `quote_token` (đề xuất 5 phút theo API §5 ví dụ `09:05:00Z`) và `Retry-After` cho `202 processing` (đề xuất 2 giây).
- **Trước Sprint 6D (Orders):** Project Lead chốt projection `shipping` tối thiểu trên `GET /seller/orders/{id}` (quyết định `R07` trong `backend-foundation-access-matrix.md`).
