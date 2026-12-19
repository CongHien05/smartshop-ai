# Bản đồ tích hợp API (Mobile ↔ API Design v1.0)

Nguồn chuẩn: `docs/api/API-DESIGN-v1.0.md`. Mobile **không** thêm/sửa endpoint nào trong 38 endpoint P0.

## Quy tắc gọi (`src/lib/api/http-core.ts`, `routing.ts`, `endpoints.ts`, `client.ts`)
| Hạng mục | Cách làm |
|---|---|
| Đích | `<EXPO_PUBLIC_SUPABASE_URL>/functions/v1/<function>/<resource>` — **không** gọi `localhost:3000/api/v1` |
| Route công khai (7 PUB) | `api-v1-public`, chỉ header `apikey` |
| Route bảo vệ | `api-v1-private`, `apikey` + `Authorization: Bearer <JWT>` (JWT lấy từ SecureStore) |
| Typed endpoints P0 | `createApiEndpoints` / `mobileApi` trong `src/lib/api/endpoints.ts` |
| Checkout | Header `Idempotency-Key` do client giữ nguyên khi gửi lại; 202 → chờ `Retry-After` |
| Timeout | 15 giây, lỗi mạng/timeout trả mã nội bộ `NETWORK_UNAVAILABLE`/`TIMEOUT` |
| Signed playback URL | `isPlaybackUrlExpired()` để lấy lại link trước khi hết hạn |
| Bí mật | Chỉ khóa công khai (anon). Không có `service_role` trong app |

## Ánh xạ màn hình → endpoint (khi bật Real mode)
| Màn hình | Endpoint | Trạng thái nối |
|---|---|---|
| Trang chủ / Danh mục | `GET /categories`, `GET /products` | Có typed wrapper (`mobileApi`); UI đang dùng mock |
| Chi tiết sản phẩm | `GET /products/{id}` | Có typed wrapper (`mobileApi`); UI đang dùng mock |
| Cửa hàng | `GET /shops/{id}` | Có typed wrapper (`mobileApi`); UI đang dùng mock |
| Video feed | `GET /videos/feed`, `GET /videos/{id}/playback`, `GET /videos/{id}/products` | Có typed wrapper (`mobileApi`); UI đang dùng mock |
| Giỏ hàng | `GET /cart`, `PUT /cart` | Có typed wrapper (`mobileApi`); UI đang dùng mock |
| Địa chỉ | `GET/POST /addresses`, `PATCH /addresses/{id}` | Có typed wrapper (`mobileApi`); UI đang dùng mock |
| Checkout | `POST /checkout/quote`, `POST /checkout` | Có typed wrapper (`mobileApi`) + Demo xử lý `202`/Retry/`QUOTE_EXPIRED`/`INSUFFICIENT_STOCK` |
| Đơn hàng | `GET /orders`, `GET /orders/{id}`, `PATCH /orders/{id}/cancel` | Có typed wrapper (`mobileApi`); UI đang dùng mock |
| AI Shopping | `POST /ai/chat` | Có typed wrapper (`mobileApi`); UI đang dùng bộ lọc Demo (**không phải LLM**) |
| Đăng ký Seller | `POST /seller-applications` | Có typed wrapper (`mobileApi`); UI `/seller/apply` chạy Demo cục bộ |
| Seller | `GET/POST/PATCH /seller/products`, `/seller/videos`, `/seller/orders` | Có typed wrapper (`mobileApi`); UI đang dùng mock |
| Đăng nhập/đăng ký | Supabase Auth SDK (không phải Edge route) | Chưa nối |

> Lớp `apiRequest` + `mobileApi` (`createApiEndpoints`) đã sẵn sàng và có unit test; việc chuyển từng màn hình từ mock sang API thật cần Backend của Member B hoạt động để kiểm chứng. Không được tuyên bố "đã tích hợp" trước khi gọi thử thành công trên môi trường được cấp quyền.

## Tính năng nghiên cứu cần đề xuất thêm (chưa phải P0)
- Lưu consent/tín hiệu xem video, chú thích TrustLens, gợi ý phía server: xem `backend-integration-proposal.md` (đề xuất, cần Member B và Project Lead duyệt).
