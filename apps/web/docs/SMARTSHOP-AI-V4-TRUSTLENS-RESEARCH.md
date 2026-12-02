# SMARTSHOP AI V4 — TRUSTLENS COMMERCE: BÁO CÁO THIẾT KẾ NGHIÊN CỨU & KIẾN TRÚC HỆ THỐNG

**Phiên bản:** V4 (TrustLens Commerce) · **Phạm vi:** `apps/web/` (Next.js 16, React, TypeScript, Tailwind CSS)

---

## 1. Đặt vấn đề và Mục tiêu nghiên cứu

Mua sắm qua video ngắn giúp người dùng quan sát sản phẩm trực quan hơn, nhưng thường thiếu cơ chế kiểm chứng tuyên bố của người bán, thiếu hỗ trợ lập kế hoạch theo mục tiêu/ngân sách, và không cho phép người dùng tự kiểm soát thuật toán gợi ý.

**Mục tiêu nghiên cứu của SmartShop TrustLens Commerce (V4):**
1. Chuyển đổi trải nghiệm video commerce thành hệ thống hỗ trợ quyết định mua sắm **có căn cứ bằng chứng (evidence-grounded)**, **giải thích được (explainable)**, **nhận thức ngân sách (budget-aware)**, và **do người dùng kiểm soát (user-controlled)**.
2. Đánh giá định lượng bằng bộ đo lường thực nghiệm tái lập được trên các mô hình baseline và mô hình đề xuất, không hardcode số liệu.

---

## 2. Đóng góp kỹ thuật đề xuất

1. **TrustLens (`trustlens-claims.ts`, `TrustLensPanel.tsx`):** Kiểm chứng tuyên bố theo cấu trúc (`supported`, `contradicted`, `insufficient`, `not_evaluated`), phân biệt 4 nguồn thông tin (`Tuyên bố của Seller`, `Hình ảnh trình diễn`, `Thông số Catalog`, `Diễn giải hỗ trợ AI`), gắn mốc thời gian chính xác để tua video và cam kết không quy chụp gian lận khi thiếu bằng chứng.
2. **IntentPilot (`intent-pilot.ts`, `/intent-pilot`):** Trợ lý lập kế hoạch mua sắm theo nhiệm vụ ngôn ngữ tự nhiên, ràng buộc ngân sách, danh mục, thuộc tính bắt buộc/tùy chọn, cảnh báo trung thực mặt hàng chưa có trong catalog, phân tích đánh đổi (trade-offs) và nhóm đơn theo đúng quy tắc **1 Seller / 1 Checkout**.
3. **FairFeed (`FairFeedControls` trong `recommendation-demo-engine.ts` & `RecommendedProducts.tsx`):** Trung tâm điều khiển 5 chiều xếp hạng theo thời gian thực (Độ liên quan cá nhân, Phù hợp giá, Khám phá/Đa dạng, Chất lượng bằng chứng TrustLens, Tránh lặp danh mục) giữ nguyên opt-in consent và cold-start fallback.
4. **Research Validation V4 (`ai-evaluation.ts`, `/ai-lab`):** Bổ sung các chỉ số đặc thù cho video commerce có kiểm chứng: `Evidence Retrieval Accuracy`, `Timestamp Localization Quality`, `Unsupported Answer Rate`, và `Budget-Constraint Violation Rate` bên cạnh `Precision@K`, `NDCG@K`, `Coverage`, `Diversity`, `Latency`.

---

## 3. Kiến trúc hệ thống & Nguồn gốc dữ liệu (Provenance)

- **Storefront & Giao dịch truyền thống:** `/`, `/san-pham`, `/san-pham/[id]`, `/cua-hang/[id]`, `/gio-hang`, `/thanh-toan`, `/don-hang`, `/seller/*`, `/admin/*` được bảo toàn nguyên vẹn.
- **Lớp Video & TrustLens:** `/video` (feed dọc 9:16 + chấm mốc bằng chứng trên thanh tiến trình + TrustLens sheet) và `/video/[id]?t=<giây>`.
- **Lớp Quyết định Thông minh:** `/intent-pilot`, `/so-sanh`, `/ngan-sach`, `/ai`, `/ai-lab`.
- **Phân tách dữ liệu:**
  - *Đã triển khai thực tế trên Frontend (Demo Mode):* Toàn bộ thuật toán xếp hạng `computeExplainableRecommendations`, bộ lập kế hoạch `planShoppingMission`, bộ so sánh `buildComparisonAnalysis`, bộ đánh giá `runEvaluationBenchmark`, và dữ liệu fixture kiểm chứng.
  - *Mô phỏng (Mock):* Catalog 12 sản phẩm, 6 video MP4 mẫu công khai, giỏ hàng Demo, trạng thái phiên in-memory.
  - *Đề xuất tương lai (Proposal):* Lưu trữ DB dài hạn và pipeline Multimodal phía Backend.

---

## 4. Cấu trúc dữ liệu & Thuật toán xếp hạng

- **`TrustLensClaim`:** `{ id, videoId, productId, timestampSeconds, claimText, sourceType, evidenceType, verificationStatus, evidenceSummary }`.
- **Công thức xếp hạng FairFeed + TrustLens:**
  $$Score_{raw}(p) = \alpha_{rel} S_{video+cat}(p) + \alpha_{ev} S_{trustlens}(p) + \alpha_{price} S_{budget}(p) + S_{req}(p) + \alpha_{div} S_{discovery}(p) + \alpha_{rep} S_{repeat}(p)$$
  Trong đó $\alpha_{rel}, \alpha_{price}, \alpha_{div}, \alpha_{ev}, \alpha_{rep} \in [0, 2]$ do người dùng điều chỉnh trực tiếp trên UI FairFeed.

---

## 5. Phương pháp đánh giá & Baselines (`/ai-lab`)

Hệ thống so sánh **4 phương pháp** trên 5 kịch bản tổng hợp (`seed = 2026`, `K = 4`):
- **Baseline A:** Popularity Ranking.
- **Baseline B:** Category Ranking.
- **Model C:** Explainable Hybrid (V3).
- **Model D:** TrustLens + FairFeed (V4) (ưu tiên bằng chứng TrustLens & ràng buộc ngân sách).

Toàn bộ chỉ số (`Precision@4`, `NDCG@4`, `Catalog Coverage`, `Category Diversity`, `Unsupported Answer Rate`, `Budget Violation Rate`, `Evidence Retrieval Accuracy`, `Timestamp Localization Quality`, `Latency`) được tính toán trực tiếp khi chạy.

---

## 6. Nghiên cứu khả năng Multimodal tương lai (Không triển khai mù quáng)

Để mở rộng sang phân tích video tự động trong tương lai, cần thiết kế kiến trúc **bất đồng bộ (asynchronous background pipeline)** sau khi Seller tải video lên, **tuyệt đối không chạy suy luận GPU nặng trong luồng HTTP request-response đồng bộ**:

1. **Frame2Shop (Chọn vật thể trên khung hình tạm dừng):**
   - *Kiến trúc:* Client gửi `(video_id, timestamp_ms, bounding_box/point)` tới Backend; worker trích xuất frame hoặc dùng embedding đã index sẵn theo keyframe để truy vấn vector tương đồng sản phẩm trong shop.
   - *Chi phí/Tài nguyên:* Yêu cầu lưu trữ vector embedding (~512–768 chiều/keyframe) và GPU worker khi index; chi phí truy vấn thấp nếu chỉ tìm trong tập sản phẩm của đúng Seller đó.
2. **Ask This Moment (Hỏi đáp có căn cứ tại mốc thời gian):**
   - *Kiến trúc:* Kết hợp transcript ASR + OCR theo cửa sổ thời gian $[t - 10s, t + 10s]$ + catalog specs + TrustLens claims làm ngữ cảnh RAG cho LLM trên Edge/Server; bắt buộc trích dẫn nguồn hoặc trả lời `"Không đủ bằng chứng"` nếu thiếu.
   - *Chi phí/Tài nguyên:* Chi phí token LLM theo mỗi lượt hỏi; cần rate limit và caching theo `(video_id, bucket_timestamp)`.
3. **ASR, OCR, Visual Embeddings & Video-to-Product Retrieval:**
   - *Kiến trúc:* Chạy offline job ngay khi `POST /seller/videos` hoàn tất: Whisper/ASR tạo transcript có timestamp, OCR đọc text trên khung hình, CLIP/SigLIP tạo frame embeddings; sinh nháp `TrustLensClaim` với trạng thái `not_evaluated` để Seller/Admin xác nhận.
   - *Rủi ro & Điều kiện tiên quyết:* Chỉ triển khai khi có hạ tầng queue/GPU worker được cấp phép, media bản quyền hợp lệ và ngân sách vận hành được duyệt.

---

## 7. Hạn chế của tập dữ liệu & Phụ thuộc Backend (Member B)

- **Hạn chế:** Tập dữ liệu Demo gồm 12 sản phẩm và 6 video; nhãn đánh giá tổng hợp chưa phản ánh hành vi thực tế quy mô lớn.
- **Phụ thuộc Member B (đề xuất, không tự sửa `supabase/` hay contract P0):**
  - Bảng & API cho `trustlens_claims`, `user_personalization_settings`, `video_watch_signals` (có opt-in và xóa dữ liệu).
  - Bổ sung Edge Function cho AI IntentPilot & Evaluation logging khi chuyển sang Real Mode.

---

## 8. Kịch bản Demo 6 phút trước Giảng viên

1. **Phút 0:00–0:45:** Mở `/` và `/san-pham/prod-01` để chứng minh nền tảng e-commerce truyền thống vẫn hoạt động đầy đủ.
2. **Phút 0:45–2:00:** Mở `/video`, bật nút **TrustLens** trên video `vid-01` và `vid-03`, chỉ ra 4 trạng thái bằng chứng (`Được chứng minh`, `Mâu thuẫn` ở `vid-03`, `Chưa đủ bằng chứng` ở `vid-01`, `Chưa đánh giá` ở `vid-06`), bấm vào claim để video tự tua đúng mốc `00:10` / `00:12`.
3. **Phút 2:00–3:15:** Ở bảng **FairFeed** bên phải Video Feed, bật opt-in cá nhân hóa, kéo thanh trượt **Chất lượng bằng chứng TrustLens** hoặc **Phù hợp giá**, chỉ ra thứ tự gợi ý thay đổi ngay lập tức kèm giải thích `"Tại sao tôi thấy sản phẩm này?"`.
4. **Phút 3:15–4:30:** Mở `/intent-pilot`, chạy nhiệm vụ mẫu *"Tôi có 2 triệu đồng, muốn mua tai nghe, webcam và đèn phục vụ học online"*, chỉ ra hệ thống chọn `prod-01` + `prod-06` từ catalog thực, cảnh báo trung thực `webcam` chưa có trong catalog Demo, hiển thị trade-offs và phân nhóm Checkout theo từng Seller.
5. **Phút 4:30–6:00:** Mở `/so-sanh` (so sánh đa chiều + xuất tóm tắt) và `/ai-lab` (bảng 4 mô hình Baseline A/B vs Model C/D với `Evidence Retrieval Accuracy`, `Unsupported Rate`, `Budget Violation Rate` và Live Weight Tuner) để kết thúc phần bảo vệ.
