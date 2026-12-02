# SMARTSHOP AI V3 — NGHIÊN CỨU & ĐỔI MỚI: THƯƠNG MẠI VIDEO CÓ KHẢ NĂNG GIẢI THÍCH VÀ HỖ TRỢ QUYẾT ĐỊNH MUA SẮM THÔNG MINH

**Phạm vi tài liệu:** Báo cáo kỹ thuật & học thuật cho đồ án tốt nghiệp đại học trên ứng dụng Web (`apps/web`, nhánh `feat/web-explainable-ai-shopping`).

---

## 1. Đặt vấn đề (Problem Statement)

Thương mại điện tử kết hợp video ngắn (Short-Video Commerce) giúp người dùng khám phá sản phẩm trực quan hơn, nhưng thường gặp 4 hạn chế thực tế:
1. **Hộp đen gợi ý (Black-box Recommendation):** Người mua thấy sản phẩm xuất hiện liên tiếp nhưng không biết *tại sao* sản phẩm đó được đề xuất, không chỉnh sửa được sở thích hoặc kiểm soát dữ liệu hành vi.
2. **Quyết định mua theo cảm tính:** Xem video ngắn dễ dẫn đến mua bốc đồng mà thiếu đối chiếu thông số kỹ thuật, giá cả và mức độ phù hợp với nhu cầu thực tế.
3. **Khó kiểm chứng thông tin trong video:** Người dùng phải tua thủ công để tìm đoạn nói về chất liệu, thử nghiệm thực tế hay phụ kiện đi kèm.
4. **Thiếu kiểm soát ngân sách:** Chưa có cơ chế liên kết trực tiếp giới hạn chi tiêu của người mua với thứ tự xếp hạng sản phẩm và tổng giỏ hàng dự kiến.

---

## 2. Mục tiêu nghiên cứu

- Xây dựng quy trình hỗ trợ quyết định mua sắm **có thể giải thích (Explainable)**, **có bằng chứng đối chiếu (Evidence-supported)** và **nhận thức ngân sách (Budget-aware)**, đồng thời bảo toàn toàn bộ nền tảng thương mại điện tử truyền thống.
- Thiết kế mô hình xếp hạng kết hợp (Hybrid Heuristic Ranking) minh bạch, tất định (deterministic), tôn trọng quyền riêng tư theo cơ chế **opt-in**.
- Xây dựng môi trường thực nghiệm offline (**AI Evaluation Lab**) để đo lường khách quan bằng các chỉ số chuẩn (`Precision@K`, `NDCG@K`, `Catalog Coverage`, `Category Diversity`, `Cold-start`, `Latency`).

---

## 3. Điểm khác biệt so với mua sắm video thông thường

Thay vì sao chép mô hình giải trí thuần túy, SmartShop AI V3 tập trung vào **quy trình hỗ trợ quyết định mua sắm có trách nhiệm và kiểm chứng được**:
- **Giải thích từng đặc trưng (Feature-level Explanation):** Hiển thị điểm đóng góp cụ thể của từng yếu tố (xem hết video, click sản phẩm, khớp ngân sách, sở thích danh mục, kiểm soát lặp).
- **Bằng chứng theo mốc thời gian (Video Evidence Markers):** Liên kết trực tiếp thông số/tuyên bố sản phẩm tới đúng giây (`mm:ss`) trong video, phân biệt rõ nguồn gốc thông tin (`Trình diễn trong video`, `Thông tin từ Seller`, `Thông số xác thực`).
- **So sánh đa chiều & Đánh đổi (Trade-offs):** Workspace `/so-sanh` cho phép gom sản phẩm từ nhiều video để đối chiếu trung thực (kể cả phần `"Chưa có thông tin"`), không mặc định sản phẩm đắt nhất là tốt nhất.
- **Kiểm soát ngân sách chủ động (Budget Guardian):** Cho phép đặt ngưỡng VND và tự động điều chỉnh xếp hạng gợi ý, cảnh báo vượt ngân sách giỏ hàng.

---

## 4. Kiến trúc hệ thống (Frontend & Tích hợp Backend)

- **Tầng Giao diện (Next.js 16 App Router + Tailwind CSS v4):**
  - Storefront truyền thống: `/`, `/san-pham`, `/san-pham/[id]`, `/cua-hang/[id]`, `/gio-hang`, `/thanh-toan`, `/don-hang`, `/seller/*`, `/admin/*`.
  - Video Commerce V2/V3: `/video`, `/video/[id]`.
  - Quyết định thông minh V3: `/so-sanh`, `/ngan-sach`, `/ai`, `/ai-lab`.
- **Tầng Thuật toán & Trạng thái phiên (`src/lib/`):**
  - `recommendation-demo-engine.ts`: Quản lý opt-in consent, tín hiệu phiên in-memory, cấu hình ngân sách/sở thích và hàm xếp hạng thuần túy `computeExplainableRecommendations`.
  - `comparison-helper.ts`: Phân tích so sánh dựa trên quy tắc cho 2–4 sản phẩm.
  - `v3-fixtures.ts`: Dữ liệu mốc bằng chứng video được xác minh cho Demo Mode.
  - `ai-evaluation.ts`: Offline benchmark chạy 3 mô hình trên 5 kịch bản tổng hợp.
- **Tách biệt ranh giới Backend:** Toàn bộ 38 endpoint P0 trong `API-DESIGN-v1.0.md` và thư mục `supabase/` được giữ nguyên; các phần cần mở rộng phía server được tách thành tài liệu đề xuất cho Member B.

---

## 5. Thuật toán gợi ý có khả năng giải thích

Mô hình sử dụng **Explainable Hybrid Heuristic Ranking** (không phải mạng nơ-ron học sâu). Mỗi sản phẩm còn hàng $p \in \mathcal{P}_{stock}$ được tính điểm từ tập tín hiệu hợp lệ $\mathcal{S}$ (chỉ kích hoạt khi `consentGranted = true`) và hồ sơ người dùng $\mathcal{U}$ (danh mục ưa thích, ngân sách $B$, yêu cầu bắt buộc/tùy chọn).

Các trường hợp biên được xử lý rõ ràng:
- **Cold-start / Chưa có lịch sử:** Trả về danh sách mặc định theo thứ tự ổn định kèm lý do `"Sản phẩm nổi bật (Cold-start)"`.
- **Từ chối cá nhân hóa (`consentGranted = false`):** Bỏ qua hoàn toàn tín hiệu hành vi video, chỉ dùng gợi ý mặc định hoặc sở thích/ngân sách người dùng chủ động nhập.
- **Catalog rỗng:** Trả về mảng rỗng an toàn.
- **Kiểm soát lặp danh mục:** Từ sản phẩm thứ 3 trở đi trong cùng một danh mục, trừ nhẹ điểm `-0.8` để tăng độ đa dạng.

---

## 6. Công thức xếp hạng & Trọng số đặc trưng

Điểm thô của sản phẩm $p$ được tính theo công thức:

$$Score_{raw}(p) = S_{video}(p) + S_{cat}(p) + S_{budget}(p) + S_{req}(p) + S_{div}(p)$$

Trong đó (theo `DEFAULT_RANKING_WEIGHTS`):
- **Click sản phẩm từ video:** `+5.0`
- **Thích video gắn sản phẩm:** `+3.0`
- **Xem trọn vẹn video:** `+2.5`
- **Tỷ lệ thời lượng xem:** tối đa `+2.0` (`watchSeconds / durationSeconds * 2.0`)
- **Lướt bỏ qua nhanh (< 3 giây):** `-1.5`
- **Danh mục người dùng tự chọn:** `+3.5`
- **Tương đồng danh mục từ video đã xem:** `0.6 × affinity(category)`
- **Phù hợp ngân sách ($price \le B$):** `+2.0`; vượt nhẹ ($\le 1.2B$): `-1.0`; vượt nhiều ($> 1.2B$): `-3.5`
- **Khớp yêu cầu kỹ thuật:** `+1.5` (bắt buộc) / `+0.9` (tùy chọn)
- **Kiểm soát lặp danh mục (thứ 3+):** `-0.8`

**Chuẩn hóa & Tie-breaking:** Điểm chuẩn hóa về $[0, 1]$ bằng $\min(\max(Score_{raw} / 12, 0), 1)$. Khi bằng điểm, sắp xếp tăng dần theo `product.id` để đảm bảo tính lặp lại tuyệt đối (reproducibility).

---

## 7. Phương pháp so sánh sản phẩm thông minh (`/so-sanh`)

- Hỗ trợ chọn 2–4 sản phẩm từ video hoặc trang chi tiết.
- Đối chiếu các trường xác thực: giá hiển thị, danh mục, cửa hàng, thương hiệu, tồn kho, mức độ phù hợp ngân sách, thông số kỹ thuật, và mốc bằng chứng video.
- **Nguyên tắc trung thực:** Mọi thuộc tính không có trong dữ liệu được ghi `"Chưa có thông tin"`, tuyệt đối không bịa đặt đánh giá hay thông số.
- Panel **"Quyết định hỗ trợ bởi AI"** tóm tắt 5 khía cạnh: phù hợp yêu cầu nhất, phù hợp ngân sách nhất, đánh đổi (trade-offs), thông tin còn thiếu, và lý do đề xuất. Giữ nguyên quy tắc mỗi đơn checkout chỉ thuộc 1 Seller.

---

## 8. Thiết kế Video Evidence (`/video/[id]` và `/video`)

- Mỗi mốc bằng chứng (`VideoEvidenceMarker`) lưu `{ id, videoId, timestampSeconds, title, description, sourceType, productIds }`.
- Khi người dùng nhấn vào mốc thời gian trên `/video/[id]`, `/san-pham/[id]`, `/so-sanh`, hoặc trong Feed `/video`, trình phát HTML5 tự động tua (`video.currentTime = timestampSeconds`) và làm nổi bật sản phẩm liên kết.
- **Định hướng tương lai (Proposal):** Có thể tích hợp pipeline Multimodal Vision/ASR phía Backend để gợi ý trích xuất mốc thời gian tự động từ phụ đề và khung hình, sau đó Seller duyệt trước khi xuất bản. Trong V3 hiện tại, toàn bộ mốc là fixture được biên soạn thủ công và gắn nhãn nguồn rõ ràng.

---

## 9. Cơ chế gợi ý nhận thức ngân sách (`/ngan-sach`)

- Người dùng đặt tổng ngân sách tối đa $B$ (VND), chọn danh mục ưu tiên và các tiêu chí bắt buộc/tùy chọn.
- Hệ thống ước tính tổng giỏ hàng Demo hiện tại, cảnh báo nếu vượt $B$, gợi ý sản phẩm thay thế giá niêm yết thấp hơn cùng lý do, và cập nhật ngay trọng số $S_{budget}(p)$ trong engine gợi ý.
- Phân biệt rõ **Giá hiển thị Demo / Tổng ước tính** với **Báo giá xác nhận cuối cùng bởi Backend** (`POST /checkout/quote`).

---

## 10. Phương pháp đánh giá & Kết quả tái lập (`/ai-lab`)

- Bộ đánh giá offline chạy 3 mô hình trên 5 kịch bản chuẩn (`seed = 2026`, `K = 4`, 12 sản phẩm trong catalog, 11 sản phẩm còn hàng):
  - **Baseline A:** Popularity-based ranking
  - **Baseline B:** Category-based ranking
  - **Model C:** Explainable Hybrid Ranking (V3)
- Các chỉ số `Precision@4`, `NDCG@4`, `Catalog Coverage`, `Category Diversity`, `Cold-start Precision@4`, và `Latency (ms)` được tính toán trực tiếp tại runtime bởi `runEvaluationBenchmark(4)`.

---

## 11. Trạng thái triển khai thực tế

| Hạng mục | Trạng thái | Ghi chú |
| --- | --- | --- |
| Storefront, Cart, Checkout Demo, Seller, Admin | **Đã hoàn thiện (Demo)** | Bảo toàn 100% từ V1 |
| Video Feed cuộn dọc & phát MP4 thật | **Đã hoàn thiện (Demo)** | Dùng luồng MP4 mẫu công khai qua `getVideoPlayback` |
| Explainable AI Engine & UI ("Tại sao tôi thấy...") | **Đã hoàn thiện (In-memory)** | Opt-in consent, xóa tín hiệu, sửa sở thích |
| So sánh sản phẩm (`/so-sanh`) | **Đã hoàn thiện (Rule-based)** | 2–4 sản phẩm, phân tích trade-off |
| Video Evidence Markers & Tua đúng giây | **Đã hoàn thiện (Verified Fixtures)** | Hỗ trợ `?t=` và sheet trong feed |
| Budget Guardian (`/ngan-sach`) | **Đã hoàn thiện (Demo)** | Đồng bộ với AI ranking & ước tính giỏ |
| AI Evaluation Lab (`/ai-lab`) + Unit Tests | **Đã hoàn thiện** | 8/8 unit tests pass |
| Kết nối Supabase Edge Functions & LLM thật | **Chờ Backend (Member B)** | Đã có tài liệu đề xuất chi tiết |

---

## 12. Hạn chế kỹ thuật

- Tập dữ liệu Demo gồm 12 sản phẩm và 6 video nên độ phủ đánh giá còn nhỏ.
- Tín hiệu xem video chỉ lưu trong bộ nhớ phiên trình duyệt (mất khi tải lại trang) để đảm bảo không lưu vết khi chưa có Backend consent storage.
- Mốc bằng chứng video được gắn nhãn tĩnh trong Demo fixtures, chưa có mô hình Computer Vision/ASR chạy thực tế.

---

## 13. Hướng phát triển & Yêu cầu Backend (Member B)

1. Bổ sung bảng & endpoint lưu trữ opt-in consent và sự kiện xem video (`POST /api/v1/recommendations/events`, `DELETE /api/v1/recommendations/events`).
2. Bổ sung `GET /api/v1/recommendations/products` trả về điểm và danh sách yếu tố giải thích từ server.
3. Mở rộng schema `video_evidence_markers` cho phép Seller tạo/chỉnh sửa mốc thời gian khi đăng video.
4. Thực hiện kiểm thử A/B trên lưu lượng người dùng thật để hiệu chỉnh trọng số hoặc kết hợp mô hình học máy thực thụ.

---

## 14. Kịch bản Demo 5–7 phút trình bày trước Giảng viên

1. **Phút 0:00–0:45 (Storefront truyền thống):** Mở `/` và `/san-pham/prod-01`, giới thiệu nền tảng e-commerce đầy đủ vẫn hoạt động bình thường.
2. **Phút 0:45–1:45 (Video Shopping Feed):** Chuyển sang `/video`, cuộn dọc giữa các video phát thật, nhấn mở bảng sản phẩm và thêm nhanh vào giỏ.
3. **Phút 1:45–2:45 (Opt-in & Explainable AI):** Ở cột phải Video Feed (hoặc `/ai`), bật công tắc **Đồng ý cá nhân hóa**, xem hết 1 video / thích video, sau đó mở panel **"Tại sao tôi thấy sản phẩm này?"** để chỉ ra điểm đóng góp từng đặc trưng và nút xóa tín hiệu.
4. **Phút 2:45–3:45 (Smart Compare):** Nhấn **"+ So sánh"** trên 2 sản phẩm từ video khác nhau, mở `/so-sanh`, xem bảng đối chiếu trung thực (bao gồm mục `"Chưa có thông tin"`) và 5 kết luận ở panel **"Quyết định hỗ trợ bởi AI"**.
5. **Phút 3:45–4:45 (Video Evidence):** Từ bảng so sánh hoặc `/san-pham/prod-01`, nhấn vào một mốc thời gian (ví dụ `00:10 — Thử nghiệm bật/tắt chống ồn ANC`) để nhảy thẳng tới `/video/vid-01?t=10` và quan sát video tự động tua đúng giây đó.
6. **Phút 4:45–5:30 (Budget Guardian):** Mở `/ngan-sach`, đặt ngân sách `500.000 ₫`, quan sát cảnh báo vượt ngân sách trên giỏ hàng Demo, gợi ý thay thế giá thấp hơn, và tác động trực tiếp lên thứ tự xếp hạng AI.
7. **Phút 5:30–6:30 (AI Evaluation Lab & Kết luận):** Mở `/ai-lab`, chạy qua 5 kịch bản 1-click, chỉ ra bảng so sánh Baseline A/B vs Model C, công thức `Precision@4` / `NDCG@4`, và kết thúc bằng đóng góp kiến trúc & hướng phát triển Backend.
