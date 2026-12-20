# Kế hoạch — Order Email Notifications

**Git** `codex/sprint-17b-order-email` · **Trạng thái** Thiết kế đã duyệt, triển khai cục bộ

## Bối cảnh và tích hợp

Đề xuất migration #17 `supabase/migrations/20261221100000_order_email_outbox.sql`. Trigger `AFTER INSERT OR UPDATE OF status` trên `app.orders` ghi trạng thái ban đầu và mọi thay đổi thực tế trong cùng giao dịch. Trả về ngay nếu trạng thái giữ nguyên. UNIQUE đơn/trạng thái phù hợp vòng đời hiện tại không có vòng lặp. Không backfill. Đơn chỉ được ghi nhận nếu có event pending từ khi tạo; worker còn yêu cầu mốc kích hoạt để chặn tồn đọng trước lần bật. Dùng ba đường hiện có: `finalize_checkout`, `advance_seller_order`, `cancel_buyer_order`. Không thay các RPC này, UI, API v1 hoặc giao dịch tồn kho. Nếu ghi outbox thất bại thì giao dịch DB chưa commit phải rollback; lỗi gửi sau commit chỉ cập nhật outbox.

Worker Deno chạy một lượt hữu hạn cho trình lập lịch nội bộ, không đăng ký tuyến người dùng. Sprint này không thiết lập lịch Hosted. Xử lý sự kiện đã commit bằng SQL claim ngắn kèm lease; sau commit mới gửi. Adapter giả mặc định cho local. Adapter thật chỉ bật sau duyệt và xác minh người gửi, khả năng idempotency và nguồn xác minh Auth.

## Kiểm tra Hiến chương

| Nguyên tắc | Kiểm tra trước và sau thiết kế |
|---|---|
| I, VIII | Spec và hợp đồng là cổng duyệt; MAIL-01–05 nối tới SRS, nhiệm vụ và ca kiểm thử. |
| II | DB role riêng, ACL/RLS, Auth tin cậy và bí mật ngoài client. |
| III | Cùng giao dịch outbox và đơn; so lại cạnh tranh checkout, chuyển trạng thái và giữ nguyên tồn kho. |
| IV, V | Hợp đồng AI, Web và Android giữ nguyên; không phụ thuộc vào client tại thời điểm gửi. |
| VI, VII | Kiểm thử DB và worker bằng fixture/adapter giả; chỉ năm trạng thái, một kênh và một provider hoạt động. |

## Tài liệu và đường dẫn dự kiến

[Mô hình](data-model.md) · [Hợp đồng worker](contracts/order-email-worker.md) · [Quyết định](research.md) · [Ca kiểm thử](quickstart.md) · [Nhiệm vụ](tasks.md).

Sau duyệt, migration và ca DB ở `supabase/migrations` và `supabase/tests/database`. Worker cùng interface adapter dự kiến ở `supabase/workers/order-email`. Thêm config và ca worker giả tại cùng mô-đun. Thử nghiệm local mặc định gửi giả và thực thi khi được duyệt, không cần thông tin provider.
