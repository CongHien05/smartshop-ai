# Nhiệm vụ 007 · T012–015 đã đạt ngoại tuyến, T016 đạt cục bộ với fixture

## Kết quả kiểm tra Sprint 15D.2

- Edge Deno foundation đạt 142, lỗi 0, bỏ qua 75 ca theo điều kiện môi trường. Ma trận 39 route có 82 ca hợp đồng đạt.
- Chạy `supabase/tests/database/run_local_pg_11c.ps1 -Bin <thư mục bin PG17 đầy đủ> -RecommendationOnly` trên PostgreSQL 17.12 loopback. Bốn ca đạt gồm kiểm tái lập UUID, chiến lược, giới hạn và kịch bản nhiều yêu cầu HTTP qua private gateway với app_runtime. Chứng minh 401/403/400/429, cache no-store, hai chủ, ngữ cảnh, giá đổi, hết hàng, sản phẩm không công khai và kết quả rỗng.
- Fixture 256 mục: dựng TF-IDF và xếp một yêu cầu mất 95 ms trong một lần chạy, JSON 168.483 byte. Chưa đo p95 dưới tải hoặc mức dùng RAM trên Edge.
- Lab: `node --test ml/tests/lab_integration.cjs` đạt 2/2, tsc --noEmit trên cả hai ứng dụng đạt. Kiểm HTML từ JSX với thành phần native thay thế dùng cho ca văn bản. Bản sao tệp đã ghim ở mỗi ứng dụng khớp SHA-256 a9f2b2250549b5f701965b22fad061cd025c7161daa49d377a3fca498dcb1d3c. Cập nhật hai bản sao cùng lúc khi công bố phiên bản Lab mới. T049–050 còn ảnh và nghiệm thu trình duyệt/thiết bị.
- Chuỗi thử từng gặp lỗi initdb do bộ công cụ thiếu share và vướng pipe pg_ctl trên Windows. Runner riêng đã dùng bộ PG17 đầy đủ, tách output tiến trình nền. Lỗi kiểu dữ liệu JSON fixture và bảng quota hồi quy được sửa trước lần chạy đạt.


[Phân việc A–G của Sprint 15A](sprint-15a.md) chi tiết hóa T011–015 và T070. Không cộng thêm mã vào sổ chính.

20/12/2026 · Sprint 15B–15C · HEAD 0e584dd trước thay đổi cục bộ. T012–015 đạt ngoại tuyến. UCI 352 có 541.909 dòng, còn 386.326 lượt của 4.334 người trên 3.659 hàng. Đã học 4/4 mô hình, 14/14 kiểm thử, 7 notebook, 16 biểu đồ. Kết hợp đạt Precision@4 0,064152, Recall@4 0,024744, NDCG@4 0,071002, độ phủ 32,92%, p95 CPU 1,070 ms. [Báo cáo](../../ml/README.md) · [Notebook](../../ml/notebooks/) · [Gói mô hình](../../ml/artifacts/) · [Lab](../../ml/reports/lab.json). Dữ liệu riêng ở %LOCALAPPDATA%/SmartShopAI/ml-15a/runs/uci352-v1. Sprint 15D đề xuất chốt phần T011 còn lại trước T016 gồm nguồn Việt Nam, ánh xạ SKU, kiến trúc, quyền, API, ngân sách và cách kiểm Deno. Không đưa mã UCI vào SmartShop. T070 chưa tái lập trên môi trường độc lập.

Mã T trong tài liệu này thuộc [sổ điều phối duy nhất](../../docs/plans/MASTER-DELIVERY-PLAN.md). Các dòng dưới là trích dẫn theo mã, cập nhật trạng thái ở sổ chính. T001 là điều kiện chung. Thực hiện theo phụ thuộc từng dòng, A có thể chuẩn bị T002 trong lúc B rà T001. Không song song hai việc của B.

- [ ] T011 [US1] P0 · 007 · B 2h + 1h máy · 001 · M · Chặn · `specs/007-recommendation-engine/contracts/recommendations.md` — Duyệt thay đổi SRS, API, kiến trúc và dữ liệu trước mã. Biên bản nhóm và phiên bản tài liệu nguồn đồng bộ, có ngân sách tài nguyên.
- [x] T012 [US1] P0 · 007 · B 3h + 2h máy · 011 (ngoại tuyến) · M · Đạt cục bộ · `ml/prepare.py` — Chuẩn hóa danh mục và sự kiện, chia tập. Bảng nguồn, quyền, hash, số loại bỏ và kiểm giao thời gian.
- [x] T013 [US1] P0 · 007 · B 2h + 2h máy · 012 · M · Đạt cục bộ · `ml/train.py` — Huấn luyện phổ biến và nội dung. Hai tệp điểm, kiểm tay một truy vấn và hash khi lặp.
- [x] T014 [US1] P0 · 007 · B 3h + 2h máy · 013 · M · Đạt cục bộ · `ml/train.py` — Huấn luyện phân rã ma trận và phối hợp. Nhật ký hội tụ, trọng số và kiểm nhánh lạnh.
- [x] T015 [US2] P0 · 007 · B 3h + 2h máy · 014 · M · Đạt cục bộ · `ml/evaluate.py` — Khóa cấu hình, đo độc lập và xuất Lab. Bảng sáu chỉ số, biểu đồ, log tái lập và tệp tổng hợp khớp.
- [x] T016 [US3] P0 · 007 · B 3h + 3h máy · 011,015 · M · Đạt cục bộ 15D.2 · `supabase/functions/api-v1-private` — Phục vụ xếp hạng và lọc lại dữ liệu. Kiểm HTTP cục bộ đúng top K, lỗi phiên, chéo chủ, hết tồn và giới hạn bộ nhớ.
- [ ] T017 [US3] P0 · 007 · B 2h + 1h máy · 016,009 · H · Chặn · `supabase/functions/api-v1-private` — Duyệt RC mới và cập nhật Test có dữ liệu đa sản phẩm riêng. Đối chiếu hash và chạy lại kiểm quyền, TLS, CORS phần thay đổi, ghi p95.
- [ ] T047 [US3] P0 · 007 · A 2h + 2h máy · 002,022,016 · M · Chặn · `apps/web/src/app/san-pham/[id]/page.tsx` — J15 Web · Cá nhân hóa, nối U GET /recommendations đề xuất. Kiểm cục bộ J15, lưu kết quả và ảnh trạng thái.
- [ ] T048 [US3] P0 · 007 · A 2h + 2h máy · 003,023,016 · M · Chặn · `apps/mobile/src/app/product/[id].tsx` — J15 Android · Cá nhân hóa, nối U GET /recommendations đề xuất. Kiểm cục bộ J15, lưu kết quả và ảnh trạng thái.
- [ ] T049 [US2] P0 · 007 · A 2h + 2h máy · 002,015 · M · Đã nối số liệu, đang nghiệm thu giao diện · `apps/web/src/app/ai-lab/page.tsx` — J16 Web · Phòng nghiên cứu, nối Bản công bố tổng hợp đã duyệt, không cần phiên. Kiểm cục bộ J16, lưu kết quả và ảnh trạng thái.
- [ ] T050 [US2] P0 · 007 · A 2h + 2h máy · 003,015 · M · Đã nối số liệu, đang nghiệm thu giao diện · `apps/mobile/src/app/research/ai-lab.tsx` — J16 Android · Phòng nghiên cứu, nối Bản công bố tổng hợp đã duyệt, không cần phiên. Kiểm cục bộ J16, lưu kết quả và ảnh trạng thái.
- [ ] T066 [US3] P0 · 007 · A 1h + 0.5h máy · 051 · H · Chặn · `docs/testing/J15.md` — J15 · Cá nhân hóa trên Web và Android. So hai lịch sử với kết quả chuẩn, mở đúng ID, thử khách hàng mới và hàng vừa ẩn · phiếu E2E.
- [ ] T067 [US2] P0 · 007 · A 1h + 0.5h máy · 051 · H · Chặn · `docs/testing/J16.md` — J16 · Phòng nghiên cứu trên Web và Android. Đối chiếu từng cột và biểu đồ bốn mô hình với tệp test cùng phiên bản, thiếu tệp không hiện điểm · phiếu E2E.
- [ ] T070 [US2] P0 · 007 · B 3h + 2h máy · 015 · M · Chặn · `ml/README.md` — Đóng gói nghiên cứu và chạy lại độc lập. So hash dữ liệu, điểm và bảng sai số, ghi hạn chế.
