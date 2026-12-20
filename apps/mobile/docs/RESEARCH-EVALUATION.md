# SMARTSHOP AI V6.1 / V7 — BÁO CÁO ĐÁNH GIÁ HỌC THUẬT & THỰC NGHIỆM (REPRODUCIBLE EVALUATION)

- **Phiên bản bộ đánh giá:** `smartshop-ai-eval-v1.0` (`src/lib/evaluation/eval-dataset-v1.json`)
- **Bộ chạy tái lập:** `src/lib/evaluation/benchmark-v61.ts` (được kiểm chứng tự động qua `src/tests/v61-stage5-benchmark.test.ts`)
- **Ngày chạy & ghi nhận số liệu:** 2026-12-19 (`node --test`, Exit Code `0`)

> **Tuyên bố minh bạch bắt buộc (Academic Honesty Notice):**
> 1. Toàn bộ số liệu dưới đây chạy trên **tập kịch bản tổng hợp có kiểm soát** (`N = 30` kịch bản xếp hạng gợi ý + `N = 12` kịch bản hỏi-đáp theo mốc video) gắn với danh mục Demo cục bộ gồm **10 sản phẩm** (`9` còn hàng, `1` hết hàng là `prod-07`) và **6 video mẫu kỹ thuật**. Đây **không phải log hành vi người dùng thật**.
> 2. Điểm của `Model C / D` phản ánh thuật toán **heuristic tuyến tính minh bạch có trọng số FairFeed + kiểm chứng TrustLens**, không phải mô hình deep-learning huấn luyện trên tập dữ liệu quy mô lớn.
> 3. Vì 6 video hiện tại đều là clip mẫu kỹ thuật (CC0/CC-BY/Pexels 16:9), lớp `EvidenceRepository` hạ toàn bộ tuyên bố `visual_demo` xuống `insufficient`; do đó `VisualEvidenceCoverageRate` trung thực là **`0.000`** (`0%`) — chứng minh hệ thống không tự thưởng điểm hình ảnh ảo.

---

## 1. Thiết kế bộ đánh giá & Các mô hình đối chiếu

- **Các chỉ số đo lường xếp hạng (`k = 4` và `k = 5`):**
  - `Precision@K` và `Recall@K`: Độ chính xác & độ phủ trên tập sản phẩm kỳ vọng của từng kịch bản.
  - `nDCG@K`: Độ ưu tiên thứ tự xếp hạng có bảo vệ chia 0 khi `IDCG = 0` (`calcNdcgAtK` trả về `0`, không bao giờ `NaN`).
  - `CatalogCoverage`: Tỷ lệ sản phẩm còn hàng được xuất hiện ít nhất 1 lần trong top-K.
  - `Intra-list Diversity`: Tỷ lệ trung bình số danh mục khác nhau trong danh sách top-K (`uniqueCategories / K`).
  - `BudgetViolationRate`: Tỷ lệ mặt hàng vượt trần ngân sách trong các kịch bản có đặt `budgetLimitVnd`.
  - `CatalogUnsupportedRate`: Tỷ lệ mặt hàng chưa có cả bằng chứng video lẫn đối chiếu thông số Catalog (`0` supported claims).
  - `VisualEvidenceCoverageRate`: Tỷ lệ mặt hàng có bằng chứng hình ảnh video thực (`visual_demo === 'supported'`).

- **6 cấu hình được chạy trên cùng `30` kịch bản (`strict`):
  1. `Baseline A`: Thứ tự Catalog mặc định (`in_stock` catalog order).
  2. `Baseline B`: Lọc khớp danh mục quan tâm + trần ngân sách.
  3. `Model C (Hybrid V3)`: Tín hiệu video (chỉ khi `consentGranted = true`) + sở thích danh mục + soft budget penalty (chưa dùng TrustLens/Diversity).
  4. `Model D (TrustLens + FairFeed V4 Strict Cap)`: Kết hợp trọng số TrustLens (`evidenceQuality=1.5`), ngân sách cứng (`strictBudgetFilter=true`), phù hợp giá (`1.4`), đa dạng hóa danh mục (`discoveryDiversity=1.3`, `repetitionAvoidance=1.2`).
  5. `Ablation D1 (-Evidence)`: Giống Model D nhưng đặt `evidenceQuality = 0`.
  6. `Ablation D2 (-Diversity)`: Giống Model D nhưng tắt đa dạng (`discoveryDiversity = 1.0`, `repetitionAvoidance = 0`).

---

## 2. Bảng kết quả thực nghiệm tái lập (Observed Output `2026-12-19`)

### 2.1. Kết quả tại `K = 4` (`N = 30` kịch bản)

| Mô hình | P@4 | R@4 | nDCG@4 | Coverage | Diversity | Budget Viol. | No-Ev Rate | Visual Ev. |
|---|---|---|---|---|---|---|---|---|
| **Baseline A: Thứ tự Catalog** | `0.258` | `0.371` | `0.381` | `0.444` | `0.500` | `52.0%` | `50.0%` | `0.0%` |
| **Baseline B: Danh mục + Giá** | `0.533` | `0.805` | `0.792` | `1.000` | `0.683` | `21.0%` | `66.7%` | `0.0%` |
| **Model C: Hybrid V3 (Soft Budget)** | `0.608` | `0.918` | `0.922` | `1.000` | `0.725` | `6.0%` | `71.7%` | `0.0%` |
| **Model D: TrustLens + FairFeed V4** | **`0.650`** | **`0.977`** | **`0.974`** | **`1.000`** | `0.750` | **`0.0%`** | **`61.7%`** | `0.0%` |
| **Ablation D1 (-Evidence Weight)** | `0.583` | `0.885` | `0.905` | `1.000` | `0.783` | `0.0%` | `76.5%` | `0.0%` |
| **Ablation D2 (-Diversity Weight)** | `0.650` | `0.977` | `0.969` | `1.000` | `0.700` | `0.0%` | `61.7%` | `0.0%` |

### 2.2. Kết quả tại `K = 5` (`N = 30` kịch bản)

| Mô hình | P@5 | R@5 | nDCG@5 | Coverage | Diversity | Budget Viol. | No-Ev Rate | Visual Ev. |
|---|---|---|---|---|---|---|---|---|
| **Baseline A: Thứ tự Catalog** | `0.260` | `0.479` | `0.435` | `0.556` | `0.600` | `47.2%` | `60.0%` | `0.0%` |
| **Baseline B: Danh mục + Giá** | `0.460` | `0.861` | `0.819` | `1.000` | `0.587` | `28.8%` | `62.7%` | `0.0%` |
| **Model C: Hybrid V3 (Soft Budget)** | `0.507` | `0.942` | `0.932` | `1.000` | `0.700` | `7.2%` | `71.3%` | `0.0%` |
| **Model D: TrustLens + FairFeed V4** | **`0.540`** | **`1.000`** | **`0.984`** | **`1.000`** | **`0.758`** | **`0.0%`** | `63.4%` | `0.0%` |
| **Ablation D1 (-Evidence Weight)** | `0.493` | `0.919` | `0.921` | `1.000` | `0.792` | `0.0%` | `76.1%` | `0.0%` |
| **Ablation D2 (-Diversity Weight)** | `0.540` | `1.000` | `0.979` | `1.000` | `0.685` | `0.0%` | `63.4%` | `0.0%` |

### 2.3. Nhận xét định lượng từ Ablation Study

1. **Tác động của bộ lọc ngân sách cứng (`Model C -> Model D`):** Loại bỏ hoàn toàn vi phạm trần ngân sách (`6.0% -> 0.0%` tại `K=4`, `7.2% -> 0.0%` tại `K=5`), đồng thời nâng `nDCG@4` từ `0.922 -> 0.974`.
2. **Tác động của TrustLens (`Ablation D1 vs Model D`):** Khi tắt trọng số bằng chứng (`evidenceQuality=0`), tỷ lệ mặt hàng không có bằng chứng đối chiếu tăng vọt từ `61.7% -> 76.5%` và `nDCG@4` giảm từ `0.974 -> 0.905`.
3. **Tác động của FairFeed Diversity (`Ablation D2 vs Model D`):** Khi tắt `discoveryDiversity` & `repetitionAvoidance`, độ đa dạng danh mục (`Intra-list Diversity`) giảm từ `0.750 -> 0.700` tại `K=4` (và `0.758 -> 0.685` tại `K=5`).

---

## 3. Đánh giá Grounded QA — Ask This Moment (`N = 12` kịch bản)

Trong quá trình đo thực tế ở Stage 5, kết quả chạy ban đầu phát hiện **lỗi citation precision chỉ đạt `0.636`** do bộ khớp chuỗi con cũ (`"mp4"` khớp nhầm chữ số `"4"`) và giữ lại các trích dẫn nhiễu 1-hit. Sau khi nâng cấp `src/lib/ask-this-moment.ts` sang **khớp token nguyên từ (word-boundary tokenization)** và **lọc ngưỡng chất lượng trích dẫn yếu**, kết quả trên 12 kịch bản đạt:

| Chỉ tiêu QA (`N = 12` ca) | Giá trị đo thực tế | Ghi chú kỹ thuật |
|---|---|---|
| `statusAccuracy` (`grounded` vs `insufficient`) | **`1.000`** (`12/12`) | Không bịa câu trả lời khi thiếu ngữ cảnh |
| `citationPrecision` | **`1.000`** | Loại bỏ hoàn toàn trích dẫn nhiễu 1-hit |
| `citationRecall` | **`1.000`** | Truy xuất đúng mọi `expectedClaimIds` |
| `abstentionCorrectRate` | **`1.000`** | Từ chối `100%` trên clip dự phòng CC0, lệch `mediaVersion`, query rỗng, video không tồn tại |
| `technicalVisualDownrankCount` | **`1`** | Mốc `visual_demo` (`tl-05-1`) tự hạ cấp xuống `insufficient` trên clip mẫu kỹ thuật |

---

## 4. Micro-Benchmark Hiệu năng Engine & Quản lý Decoder Pool

Đo bằng `performance.now()` trong `measureEnginePerfBenchmark()` (trên Node.js Runtime Windows, chạy lặp chuẩn hóa):
- `500` lần gọi `computeRecommendations()` liên tiếp: **`28.051 ms`** (trung bình **`0.056 ms/lần`**).
- `200` lần mô phỏng vuốt dọc `allocatePlayerSlots()`: **`0.275 ms`**, số lượng decoder cấp phát đồng thời tối đa **`maxAllocatedPlayerSlots = 2`** (đúng trần `<= 2`).
- **Lưu ý giới hạn:** Chỉ số FPS render, drop frame ExoPlayer/AVPlayer và tiêu thụ RAM/pin thực địa trên Android/iOS được đánh dấu **`NOT VERIFIED`** do chưa có thiết bị/emulator gắn vào máy.

---

## 5. Giới hạn học thuật & Hướng nâng cấp dữ liệu thật

1. **Kích thước catalog nhỏ (`N=10`, `9` còn hàng):** Không đại diện cho độ trễ hay nhiễu phân phối của sàn TMDT hàng nghìn SKU.
2. **Chưa có telemetry người dùng thật & chưa có video quay sản phẩm thật (`9:16`):** Bộ trọng số FairFeed và Ask This Moment mới dừng ở mô phỏng quy tắc xác định trên metadata Catalog & tuyên bố mẫu; khi có `3–6` clip sản phẩm thật + `frame-annotation` đầy đủ mới nên mở khóa đánh giá mô-đun thử nghiệm `Frame2Shop` (`ENABLE_EXPERIMENTAL_FRAME2SHOP`).
3. **Cách tự tái lập lại toàn bộ số liệu trên máy bất kỳ:**
   ```powershell
   cd apps/mobile
   $out = "$env:TEMP\eval-out"
   $files = @("expo-env.d.ts") + (Get-ChildItem src/tests/*.ts).FullName
   npx tsc --ignoreConfig $files --outDir $out --module commonjs --moduleResolution node --ignoreDeprecations 6.0 --target es2022 --esModuleInterop --skipLibCheck --resolveJsonModule --jsx react-jsx
   node --test "$out/tests/v61-stage5-benchmark.test.js"
   ```
