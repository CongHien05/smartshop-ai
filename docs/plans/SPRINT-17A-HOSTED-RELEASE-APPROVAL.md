# Sprint 17A — Đề nghị duyệt phát hành Hosted Test

**Trạng thái** Chờ Project Lead. Đích duy nhất `smartshop-ai-migration-test` (`fflaqgakytndxbmrhlkt`). RC là commit cục bộ tạo tài liệu này trên `codex/sprint-17a-product-reviews`. Xác minh SHA đầy đủ trong đề nghị duyệt bằng `git log -1 --format=%H -- docs/plans/SPRINT-17A-HOSTED-RELEASE-APPROVAL.md` và dùng checkout riêng sạch, LF (`core.autocrlf=false`). Baseline Edge đang được chấp nhận là `3553820d56968b118ba1b40ed0ad290e62343459`. PR #23 giữ nguyên.

**Migration #16** `supabase/migrations/20261220180000_product_reviews.sql` · SHA-256 LF `11874b4a59240925c68750963dea2a9d89d0be50f534bd5d2ff423ee0a3dc8be`. Journal dự kiến 15 → 16, chỉ thêm `20261220180000`. Hash tệp làm việc và blob Git phải khớp.

## Điều kiện trước khi ghi

- Xác nhận ref, hai deployment hiện tại và nguồn rollback, journal #1–15, migration pending duy nhất #16, executor và quyền migration hiện có. Dùng preflight `BEGIN READ ONLY`, xác nhận `transaction_read_only=on`, Session Pooler Test :5432 đã ghim, CA đã duyệt, TLS `verify-full` và `pg_stat_ssl.ssl=true`. Kiểm kê fixture chính xác trước khi chạy.
- Lead xác nhận operator, cửa sổ ngừng ghi (ứng dụng và Auth), nguồn snapshot, kho ngoài Git mã hóa với ACL riêng, bản sao độc lập và đích diễn tập cách ly. Ghi UTC, SHA-256 và manifest nhất quán cho dữ liệu `app`, journal, các quan hệ và số đếm. Xác nhận phương thức bảo toàn UUID Auth, byte Storage private, owner/grant và cấu hình phát hành. Lưu cấu hình tham chiếu hoặc thông tin kiểm kê đã lọc, không ghi credential vào artifact bằng chứng.
- Kiểm khả năng khôi phục trên đích được duyệt, đối chiếu journal, UUID Auth, quan hệ đơn hàng, dữ liệu và object quan trọng, ACL/RLS và audit. Đo theo mục tiêu hiện có RPO 24 giờ, RTO 4 giờ, giữ 7 bản ngày và bản trước phát hành ít nhất 14 ngày. T011 Hosted còn mở. Ngoại lệ phục hồi #6–15 không bao phủ #16. Dừng trước migration nếu thiếu bằng chứng, đích diễn tập, operator, cửa sổ hoặc quyền. [Runbook backup](SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md) · [Phục hồi](../../supabase/tests/database/restore.md).

## Thứ tự phát hành và xử lý lỗi

1. Sau khi backup/recovery đạt, áp đúng migration #16 trong cửa sổ đóng ghi qua CLI 3.4.0 đã ghim. Kiểm nhật ký, bảng FORCE RLS, hạn chế quyền bảng, bốn EXECUTE mới, ràng buộc audit và không đổi fixture.
2. Deploy public với `verify_jwt=false`, xác minh trạng thái, TLS và smoke Guest catalogue/reviews. Chỉ sau khi đạt, deploy private với `verify_jwt=true`, kiểm relay 401, truy cập hợp lệ và TLS runtime. Giữ cấu hình pooler, secrets, bucket và policy hiện tại.
3. Chạy một lượt E2E giới hạn dưới đây bằng API v1 và Web BFF của RC trỏ Test. Kiểm đọc Client Mobile bằng bản cục bộ nếu thiết bị sẵn có. Hồ sơ này không bao gồm publication Git, triển khai frontend hoặc APK.
4. Khi lỗi, dừng và kiểm kê chỉ đọc journal, deployment và mọi ID đã sinh. Migration lỗi trong giao dịch phải rollback, kiểm journal trước khi quyết định. Nếu Edge lỗi sau khi migration đã commit, đề xuất phục hồi các function đã thay về RC `3553820` với đúng cờ JWT theo xác nhận của Lead. Giữ schema bổ sung và audit để phiên bản API cũ tiếp tục phục vụ. Hoàn nguyên DB hoặc restore thật trên nguồn cần duyệt riêng. Không xóa audit, drop bảng, sửa journal, tự retry hoặc nới ACL.

Ba lệnh đề nghị cho phép `--yes` đúng một lần mỗi lệnh, theo thứ tự và chỉ khi bước trước đạt. `$root` là checkout SHA ghim, `$ref='fflaqgakytndxbmrhlkt'`, `$cli` là CLI 3.4.0 đã xác minh. Các quyền `--yes` cũ đã hết hạn.

```powershell
& $cli --workdir $root migration up "--remote=$ref" --yes
& $cli --workdir $root functions deploy api-v1-public "--remote=$ref" --use-api --no-verify-jwt --import-map supabase/functions/deno.json --yes
& $cli --workdir $root functions deploy api-v1-private "--remote=$ref" --use-api --import-map supabase/functions/deno.json --yes
```

API v1 thêm bốn route, giữ hợp đồng cũ, phương thức, envelope và phân quyền hiện hành. #16 mở rộng CHECK audit bằng một cặp mới, giữ mọi cặp cũ. Local đã kiểm hợp đồng 43 route. Trên Test chỉ kiểm tương thích có trọng điểm: Guest catalogue và review có `no-store`, Customer đọc đúng đơn, JWT/RBAC của private. G1–G9, Gemini và Redis không chạy lại.

## E2E duy nhất và ledger được ghim

Tái sử dụng [sổ fixture đã duyệt](SPRINT-16C-HOSTED-E2E-LEDGER.md). Chỉ sign-in Buyer A/B và Admin qua kho credential hiện có. Đối chiếu quyền và các ID sau trong giao dịch đọc; cần A1 công khai, dòng hàng thuộc đúng đơn `delivered`, chưa có review từ Buyer A. Đơn Buyer B phải vẫn là `cancelled`. Nếu lệch, dừng, không tạo fixture thay thế.

| Fixture | ID |
|---|---|
| Buyer A | `01ed37eb-e679-4d23-91c0-f20b6f3f17b0` |
| Đơn Buyer A đã giao | `1953badb-d369-4cae-b570-2f67d94b9d98` |
| Sản phẩm A1 | `d0e1d7a1-f6c6-4c9e-8a05-64c7c1270ba3` |
| Buyer B | `b51cf237-8031-47aa-ac4b-0625b2194da9` |
| Đơn Buyer B đã hủy | `6bb35ca4-bc74-4d8b-b2fb-6b299341af1b` |
| Sản phẩm B1 | `e3b7f960-0ea3-4b75-8b97-e6662ebe0df0` |
| Test Admin | `cbd361b6-d0ba-452b-9b44-cc670a3c9d6e` |

- Ghi baseline A1 (tổng, điểm, tập hiển thị). Buyer B thử đơn A1 của Buyer A (404) và đơn B1 đã hủy của chính mình (422). Hai yêu cầu này phải tạo 0 dòng. Guest/Buyer kiểm private hoặc Admin theo đúng ma trận 401/403.
- Buyer A tạo đúng một review A1, 4 sao, văn bản `Sprint 17A Hosted Test`, mong đợi 201, ghi UUID và request ID ngay. Gửi lại đúng một lần, 409 và không thêm dòng. Guest thấy review, tổng tăng 1 và điểm làm tròn từ toàn bộ tập mới, không lộ mã buyer/đơn.
- Admin ẩn đúng UUID vừa tạo với `{visible:false}`, lặp lại đúng một lần, đều 200 với cùng dấu thời gian. Guest không còn thấy review, tổng/điểm trở về baseline nếu tập cũ giữ nguyên. Kiểm audit đúng 1 hàng mới với actor, target và request ID khớp. Ghi ID audit trong ledger. Giữ review ẩn và audit append-only làm bằng chứng. Quy tắc UNIQUE tiếp tục dành cặp Buyer A/A1 cho lượt test này. Không xóa hàng hay sửa fixture sẵn có.
- Trần ghi E2E là 1 review tạo, 1 chuyển trạng thái ẩn và 1 audit tạo. Tất cả bước khác chỉ đọc, sign-in được phép hoặc phải bị từ chối mà không ghi nghiệp vụ. Dừng ngay khi sai thứ tự, số lượng, HTTP hoặc fixture. Ghi evidence đã lọc, không lưu token, mật khẩu, hay dữ liệu giao hàng.
