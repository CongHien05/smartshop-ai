# Sprint 24B — Đề xuất phát hành tích hợp cuối

**Trạng thái:** Lead đã duyệt phát hành và merge khi kiểm tra đạt. Baseline `origin/main` `a4d6feda3caf4b37cf79df6906abf3ff1db44e53` gồm PR #29 và #30. Nhánh cô lập `fix/sprint-24b-final-integration`. Manifest ban đầu đã duyệt có SHA-256 `92d051ca3a7f33ab93c71ac8e72d5c465bbad4fcd504f427206c0542caa2984c`.

## Phạm vi xin duyệt

- Duyệt bổ sung `thumbnail_url: string | null` trong từng sản phẩm của `POST /ai/chat` theo [API Design §9](../api/API-DESIGN-v1.0.md) và yêu cầu V7. Tương thích API/client cũ. Truy vết UC-12, FR-030–034, AC08–10, AC15–16 trong `specs/006-video-ai/spec.md`.
- Cho phép commit các thay đổi Sprint 24B, push nhánh trên và mở PR vào main mới nhất và merge sau hậu kiểm đạt theo chỉ thị của Lead.
- Cho phép triển khai **chỉ private Edge `api-v1-private`** tới Hosted Test `fflaqgakytndxbmrhlkt`, giữ xác thực JWT. Baseline đã ghi nhận private v5, public v2, journal 21. Không có migration, SQL DDL, cấu hình Auth/RLS/Storage, public Edge, seed, tác vụ email hoặc scheduler trong bản phát hành. Không build APK.
- Hậu kiểm chỉ đọc bằng tài khoản synthetic có sẵn. Kiểm tối đa hai câu AI (danh mục dưới 200k và dưới 1 đồng), đối chiếu ID/giá/tồn với sản phẩm công khai và tải ảnh HTTPS được ký từ Storage khi có ảnh. Kiểm GET catalogue, recommendation, cart, hồ sơ Seller và video playback; không đặt đơn, sửa hồ sơ, sản phẩm, review hoặc tài khoản. Dùng cấu hình vault hiện hữu; không lưu credentials hoặc signed URL trong bằng chứng.
- Trước deploy đối chiếu project ref, version/exposure/JWT, journal, kiểm thay đổi giới hạn và trạng thái email/scheduler OFF. Chuẩn bị redeploy private Edge từ mã baseline nếu kiểm tra sau phát hành thất bại; dừng và báo lỗi nếu có bất thường, không tác động dữ liệu. Không có bước DB migration cần recovery waiver mới.

## Kiểm tra artefact

SHA-256 của hai tệp nguồn Edge trong working tree hiện tại:

- `supabase/functions/_shared/ai_chat.ts`: `3f8963903015192cfe43ecd370282ba0f9bf5b3f3912c76d7fd2e857d60fb49e`
- `supabase/functions/_shared/gateway.ts`: `1c9a5c7e4ad66feb2ac5cb2c1c69643e8f7ad5a6b4b6268c7a89306c41f8675f`

## Cách thực hiện và trạng thái

Dịch vụ ký ảnh hiện hữu chạy với guest context và gọi `app.resolve_public_product_image_path`, kiểm ảnh thuộc đúng sản phẩm còn công khai. Chỉ gọi sau bước xác minh kết quả AI. TTL 300 giây; Storage lỗi trả null, UI fallback. Không đưa dữ liệu ảnh vào prompt Gemini. Web bỏ request `/products?limit=100`; Mobile dùng URL phản hồi trước, giữ fallback catalogue đã tải nếu API cũ thiếu trường. Giới hạn khung ảnh Web dùng chung để ảnh không che thao tác giỏ hàng/checkout.

Kết quả và giới hạn kiểm thử xem [BACKEND-STATE.md](BACKEND-STATE.md) và [AGENT-HANDOFF.md](AGENT-HANDOFF.md). Matrix kiểm thử bao phủ 56 route được duyệt, bao gồm 48 route private yêu cầu JWT và kiểm chính xác quyền từng route. Router giữ nguyên. Smart Compare Web trong main vẫn dùng danh mục Demo, không xác nhận so sánh ID thật từ AI. Không mở rộng các hạng mục này trong gate ảnh AI. Expo Web origin 8083 bị chặn trực tiếp bởi CORS Hosted; kiểm phát video thật qua bridge BFF chỉ đọc đã đạt. Giữ CORS hiện hành. Xác minh Android trên thiết bị được hoãn.

Thực thi Cloud và Git theo phê duyệt gộp của Lead.
