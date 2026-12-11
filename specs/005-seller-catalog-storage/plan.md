# Implementation Plan: Quản lý sản phẩm Seller, Kho hàng an toàn & Lưu trữ ảnh riêng tư (`T020–T021`)

**Branch**: `feat/backend-seller-catalog-storage` | **Date**: 2026-12-11 | **Spec**: [spec.md](spec.md)

**Input**: Đặc tả tính năng tại `/specs/005-seller-catalog-storage/spec.md`

## Summary

Triển khai migration production RLS `#14` (`20261211200000_seller_catalog_storage_rls.sql`) mở quyền Seller CRUD tối thiểu cho `app_writer` trên `app.products` và `app.product_images` kèm trigger `app_owner` bảo vệ tuyệt đối `moderation_hidden_at` trước mọi chỉnh sửa không phải Admin, cùng 6 hàm allowlist `SECURITY DEFINER` mới (nâng allowlist `app_runtime` từ 26 → **32 hàm**; giữ nguyên **15** barrier `app_runtime`, **1** barrier `app_writer` `video_products` và đúng **15 cột `SELECT`** của `app_runtime`). Xây dựng tầng lưu trữ riêng tư `_shared/storage.ts` (`StorageAdapter`, HMAC `image_token`, xác minh magic bytes JPEG/PNG và giới hạn 5 MB, ký URL đọc 5 phút, kiểm thử đầy đủ `T020` trong `supabase/tests/edge/storage_test.ts`), triển khai 4 tuyến Seller Products tại `_shared/seller_products.ts` (gồm khóa tồn kho `DB-CONC-02/05`, đồng bộ vị trí ảnh không xung đột và kiểm điều kiện `PRODUCT_NOT_READY`), và nối vào `createPrivateGateway` (`_shared/gateway.ts`) đạt **29 / 38 tuyến P0**. Kiểm chứng đầy đủ cục bộ trên PostgreSQL 17.12 + Deno 2.9.8 cùng 7 bộ hồi quy.

## Technical Context

**Language/Version**: TypeScript (Deno `2.9.8`), SQL / PL/pgSQL (PostgreSQL `17.12`)  
**Primary Dependencies**: `postgres` (`postgres.js` 3.4.10), `@supabase/supabase-js` (Storage adapter), Web Crypto API (`crypto.subtle`)  
**Storage**: PostgreSQL 17 (`app` schema) + Private Storage bucket `smartshop-media` (runtime adapter + memory fixture adapter cho `T020` cục bộ; Hosted Cloud giữ NOT VERIFIED)  
**Testing**: `supabase/tests/edge/storage_test.ts` (`T020` offline), `seller_catalog_rls_test.sql`, `seller_products_access_test.ts` (2-connection `DB-CONC-02/05`, `TC-PROD-01`, `TC-AUTH-06`), + 7 bộ hồi quy  
**Target Platform**: Supabase Edge Functions, PostgreSQL 17 & Supabase Storage (LOCAL verified; Hosted Cloud NOT VERIFIED)  
**Project Type**: Backend API service (`supabase/` — Backend Member B ONLY)  
**Performance Goals**: Keyset pagination `O(log N)` dùng `products_shop_created_at_idx`; xác minh Storage hoàn toàn ngoài khóa DB  
**Constraints**: Không sửa `apps/`; không đổi API v1.0 Approved; không sửa migration đã merge trên `main`; cấm lộ `storage_path`, cấm ghi đè đối tượng, cấm Seller sửa `shop_id` hoặc `moderation_hidden_at`; không dùng `BYPASSRLS`  
**Scale/Scope**: 4 tuyến Seller Products + tầng Storage riêng tư `T020–T021` (local) + nối Gateway (`29 / 38` tuyến P0 hoạt động cục bộ)

## Constitution Check

*GATE: Đánh giá trước Phase 0 và sau Phase 1 — **PASS 8/8 nguyên tắc, 0 vi phạm**.*

| Nguyên tắc Hiến chương | Trước Phase 0 | Sau Phase 1 Design | Bằng chứng thiết kế |
|---|---|---|---|
| **I. Đặc tả trước khi viết mã** | PASS | PASS | Đủ `spec.md`, checklist, `research.md`, `data-model.md`, `contracts/`, `quickstart.md` trước khi viết mã; dừng chờ Lead duyệt trước `$speckit-implement`. |
| **II. Bảo mật & phân quyền ngay từ thiết kế** | PASS | PASS | `image_token` ký HMAC gắn `(shop_id, product_id, storage_path)`, kiểm magic bytes thực, signed download kiểm lại quyền DB ngay lúc ký; trigger + RLS chặn tuyệt đối Seller đổi `shop_id`/`moderation_hidden_at`; không lộ `storage_path`. |
| **III. Toàn vẹn dữ liệu & giao dịch** | PASS | PASS | Khóa `FOR NO KEY UPDATE`, đối chiếu `expected_stock_quantity` (`DB-CONC-02`), kiểm cận hoàn kho `stock + pending_qty <= 2147483647` (`DB-CONC-05`), đồng bộ ảnh nguyên tử không collision. |
| **IV. AI tư vấn** | N/A | N/A | Ngoài phạm vi Sprint 9; sản phẩm kích hoạt `active` có ảnh hợp lệ sẽ tự động sẵn sàng cho kênh công khai & AI sau này. |
| **V. Đồng nhất đa nền tảng** | PASS | PASS | Khớp 100% `router.ts` (`81/81` contract tests) và API v1.0 §4.2, §5, §12.1. |
| **VI. Kiểm thử chức năng quan trọng** | PASS | PASS | Phủ đủ `T020` (`storage_test.ts`), `TC-PROD-01`, `TC-AUTH-06`, `DB-CONC-02`, `DB-CONC-05`, sealed baseline và 7 bộ hồi quy. |
| **VII. Ưu tiên MVP P0** | PASS | PASS | 100% thuộc P0 (`FR-008..FR-010`, `T020–T021`); không đưa P1 vào phạm vi. |
| **VIII. Truy vết yêu cầu** | PASS | PASS | Truy vết 2 chiều đủ `FR-008..010`, `UC-03`, `BR-002/005/010`, `NFR-004/006/013/014`, `TC-PROD-01`, `TC-AUTH-06`, `DB-CONC-02/05`, `T020–T021`, `SC-FR-01..06` và `tasks.md`. |

## Project Structure

### Documentation (this feature)

```text
specs/005-seller-catalog-storage/
├── plan.md                                # Kế hoạch triển khai (tệp này)
├── spec.md                                # Đặc tả tính năng
├── research.md                            # Quyết định thiết kế Phase 0
├── data-model.md                          # Ràng buộc dữ liệu & RLS Phase 1
├── quickstart.md                          # Hướng dẫn kiểm chứng cục bộ
├── checklists/
│   └── requirements.md                    # Checklist chất lượng đặc tả
├── contracts/
│   └── seller-catalog-storage-v1.md       # Hợp đồng 4 route Seller Products & Storage
└── tasks.md                               # Danh sách nhiệm vụ ($speckit-tasks)
```

### Source Code (repository root — Backend Member B ONLY)

```text
supabase/
├── migrations/
│   └── 20261211200000_seller_catalog_storage_rls.sql
├── functions/
│   └── _shared/
│       ├── storage.ts                     # Mới (T021): StorageAdapter, HMAC image_token, magic bytes, signed URLs
│       ├── seller_products.ts             # Mới: createSellerProductHandlers & createSellerProductRouter (4 tuyến)
│       └── gateway.ts                     # Nối seller_products + tùy chọn storage signer vào public/private gateway
└── tests/
    ├── database/
    │   ├── seller_catalog_access_fixture.sql  # Fixture chỉ dữ liệu (sản phẩm draft/active/pending-order)
    │   └── seller_catalog_rls_test.sql        # Kiểm chứng boundary, 32 allowlist, trigger & ACL
    └── edge/
        ├── storage_test.ts                    # Mới (T020): bộ test bảo mật Storage ngoại tuyến đầy đủ
        └── seller_products_access_test.ts     # JWT offline, sealed baseline, TC-PROD-01, TC-AUTH-06, DB-CONC-02/05
```

**Structure Decision**: Bổ sung đúng `_shared/storage.ts` & `tests/edge/storage_test.ts` theo đường dẫn của `specs/001-backend-foundation/tasks.md` (`T020–T021`), kèm `_shared/seller_products.ts` và migration `#14`, giữ nguyên cấu trúc sạch của Backend B.

## Complexity Tracking

*Không có vi phạm Constitution Check nào cần giải trình.*
