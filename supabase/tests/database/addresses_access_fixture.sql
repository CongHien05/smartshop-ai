-- Data-only isolated test fixture for Sprint 6B Buyer Addresses RLS verification.
-- Creates NO fixture roles, NO fixture policies, and NO fixture functions.
-- Run in smartshop_catalog_test after applying all 9 migrations.
\ir cart_access_fixture.sql

-- Buyer A (Seller A, 10000000-...-0001) has 3 addresses; 2 share the exact same
-- microsecond created_at to verify deterministic keyset pagination (created_at DESC, id DESC).
-- Buyer B (Customer, 10000000-...-0002) has 1 address.
INSERT INTO app.addresses (id, customer_id, recipient_name, recipient_phone, address_text, created_at, updated_at) VALUES
  (
    '90000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    'Nguyễn Văn A (Nhà riêng)',
    '0901000001',
    '123 Đường Lê Lợi, Quận 1, TP.HCM',
    '2026-02-01 10:00:00.123456+00',
    '2026-02-01 10:00:00.123456+00'
  ),
  (
    '90000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000001',
    'Nguyễn Văn A (Văn phòng)',
    '+84 901-000-002',
    '456 Đường Nguyễn Huệ, Quận 1, TP.HCM',
    '2026-02-01 10:00:00.123456+00',
    '2026-02-01 10:00:00.123456+00'
  ),
  (
    '90000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000001',
    'Nguyễn Văn A (Kho)',
    '(028) 3822.0003',
    '789 Đường Võ Văn Kiệt, Quận 5, TP.HCM',
    '2026-02-01 10:00:00.123457+00',
    '2026-02-01 10:00:00.123457+00'
  ),
  (
    '90000000-0000-4000-8000-000000000011',
    '10000000-0000-4000-8000-000000000002',
    'Trần Thị B',
    '0902000011',
    '10 Đường Trần Hưng Đạo, Hà Nội',
    '2026-02-02 09:00:00.000000+00',
    '2026-02-02 09:00:00.000000+00'
  );
