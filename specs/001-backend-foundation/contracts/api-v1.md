# Hợp đồng bàn giao Edge API v1

API Design 1.0 là nguồn chuẩn cho method/path, quyền, trường, body, status và cách xử lý lỗi. Bảng này là chỉ mục để kiểm kê và bàn giao. Mỗi dòng hiện **đã khai báo** theo thiết kế. Trạng thái mock, handler hoạt động và đã tích hợp cần bằng chứng riêng. [API Design 1.0](../../../docs/api/API-DESIGN-v1.0.md) · [BF-01](../spec.md)

## Định tuyến và danh tính

- Web gọi cùng origin theo `/api/v1/<resource>`. Next.js proxy thay tiền tố đúng một lần và giữ dữ liệu yêu cầu, status, body và header theo API §2.1. Expo gọi trực tiếp `/functions/v1/<function>/<resource>`.
- `api-v1-public` nhận PUB theo ngữ cảnh Guest, `verify_jwt = false`. `api-v1-private` nhận U/C/S/A, `verify_jwt = true` và handler xác minh JWT cùng quyền theo route. Publishable key đi qua `apikey`. Route bảo vệ dùng JWT người dùng ở `Authorization`.
- Auth SDK và truyền tệp trực tiếp với Storage dùng đường riêng. Client gọi API nghiệp vụ qua hai điểm vào Edge.

| Cặp method/path tương đối | Quyền | Edge Function | Nguồn API |
| --- | --- | --- | --- |
| `GET /me` | U | `api-v1-private` | §4.1 |
| `PATCH /me` | U | `api-v1-private` | §4.1 |
| `POST /seller-applications` | C | `api-v1-private` | §4.1 |
| `GET /shops/{id}` | PUB | `api-v1-public` | §4.1 |
| `GET /categories` | PUB | `api-v1-public` | §4.2 |
| `GET /products` | PUB | `api-v1-public` | §4.2 |
| `GET /products/{id}` | PUB | `api-v1-public` | §4.2 |
| `GET /seller/products` | S | `api-v1-private` | §4.2 |
| `POST /seller/products` | S | `api-v1-private` | §4.2 |
| `POST /seller/products/{id}/image-upload-session` | S | `api-v1-private` | §4.2 |
| `PATCH /seller/products/{id}` | S | `api-v1-private` | §4.2 |
| `GET /cart` | C | `api-v1-private` | §4.3 |
| `PUT /cart` | C | `api-v1-private` | §4.3 |
| `GET /addresses` | C | `api-v1-private` | §4.3 |
| `POST /addresses` | C | `api-v1-private` | §4.3 |
| `PATCH /addresses/{id}` | C | `api-v1-private` | §4.3 |
| `POST /checkout/quote` | C | `api-v1-private` | §4.4 |
| `POST /checkout` | C | `api-v1-private` | §4.4 |
| `GET /orders` | C | `api-v1-private` | §4.4 |
| `GET /orders/{id}` | C | `api-v1-private` | §4.4 |
| `PATCH /orders/{id}/cancel` | C | `api-v1-private` | §4.4 |
| `GET /seller/orders` | S | `api-v1-private` | §4.4 |
| `GET /seller/orders/{id}` | S | `api-v1-private` | §4.4 |
| `PATCH /seller/orders/{id}` | S | `api-v1-private` | §4.4 |
| `POST /seller/videos/upload-session` | S | `api-v1-private` | §4.5 |
| `POST /seller/videos` | S | `api-v1-private` | §4.5 |
| `GET /seller/videos` | S | `api-v1-private` | §4.5 |
| `PATCH /seller/videos/{id}` | S | `api-v1-private` | §4.5 |
| `DELETE /seller/videos/{id}` | S | `api-v1-private` | §4.5 |
| `GET /videos/feed` | PUB | `api-v1-public` | §4.5 |
| `GET /videos/{id}/playback` | PUB | `api-v1-public` | §4.5 |
| `GET /videos/{id}/products` | PUB | `api-v1-public` | §4.5 |
| `POST /ai/chat` | C | `api-v1-private` | §4.5 |
| `GET /admin/seller-applications` | A | `api-v1-private` | §4.5 |
| `PATCH /admin/seller-applications/{id}` | A | `api-v1-private` | §4.5 |
| `GET /admin/users` | A | `api-v1-private` | §4.5 |
| `PATCH /admin/content/{id}/visibility` | A | `api-v1-private` | §4.5 |
| `GET /admin/orders` | A | `api-v1-private` | §4.5 |

## Quy ước và ca bàn giao

- Áp dụng validation, `snake_case`, `data`, phản hồi `204` rỗng, phân trang, kiểu tiền và thời gian theo API §2/§5. Lỗi nghiệp vụ dùng `error.code`, `error.message`, `error.request_id` khớp `X-Request-Id`. Áp dụng `Cache-Control: no-store` và `Retry-After` khi hợp đồng quy định. Lỗi gateway và mạng được proxy/adapter chuẩn hóa theo API §6. `AUTH_REVOCATION_UNCONFIRMED` thuộc Auth SDK adapter.
- Ca minh họa theo API §4.1–4.2 gồm `GET /categories` với `200 Page<Category>`, `GET /me` với `200 Profile`, và thiếu JWT với `401 UNAUTHENTICATED` ở handler hoặc lỗi gateway được adapter chuẩn hóa. Dùng ca thật khi handler Approved tương ứng đã hoạt động. Dùng fixture nội bộ cho ca chưa có handler.
- B ghi method/path, nguồn schema, vai trò, fixture, ví dụ request/response hoặc lỗi, các header, trạng thái và bằng chứng đã lọc. Ghi lựa chọn công khai theo môi trường. JWT, URL ký và thông tin đăng nhập thử được loại khỏi gói bàn giao. ID tương quan có thể khác giữa lần gọi và phải nhất quán trong mỗi phản hồi.
- Bàn giao nêu rõ **đã khai báo**, **mock**, **handler hoạt động** hoặc **đã tích hợp** theo bằng chứng. T022 đóng gói kết quả B, T023 bổ sung kết quả qua Web/Android và báo cáo iOS riêng.

[Quickstart kiểm chứng](../quickstart.md) · [Tasks](../tasks.md)
