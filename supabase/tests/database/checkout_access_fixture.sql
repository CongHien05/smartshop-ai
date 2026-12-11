-- Data-only isolated test fixture for Sprint 6C Checkout Quote & Transaction verification.
-- Creates NO fixture roles, NO fixture policies, and NO fixture functions.
-- Run in smartshop_catalog_test after applying all 10 migrations.
\ir addresses_access_fixture.sql

-- Additional sellable products for Sprint 6C tests:
-- product(11): Shop 1, price=125000, stock=5 (price-change / rollback tests)
-- product(12): Shop 1, price=9223372036854775807 (bigint max), stock=5 (total overflow test with qty=2)
INSERT INTO app.products(id, shop_id, category_id, name, description, attributes, price_amount,
                         stock_quantity, status, moderation_hidden_at, created_at)
VALUES
  (
    '40000000-0000-4000-8000-000000000011',
    '20000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000001',
    'Checkout hoodie',
    'Heavyweight cotton',
    '{"size":"L"}'::jsonb,
    125000,
    5,
    'active',
    NULL,
    '2026-01-01 00:00:00.300000+00'
  ),
  (
    '40000000-0000-4000-8000-000000000012',
    '20000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000001',
    'Overflow test item',
    NULL,
    '{}'::jsonb,
    9223372036854775807,
    5,
    'active',
    NULL,
    '2026-01-01 00:00:00.400000+00'
  );

INSERT INTO app.product_images(id, product_id, storage_path, position) VALUES
  ('50000000-0000-4000-8000-000000000012', '40000000-0000-4000-8000-000000000011', 'fixture-private-path/11b', 0),
  ('50000000-0000-4000-8000-000000000013', '40000000-0000-4000-8000-000000000012', 'fixture-private-path/12', 0);

-- Expand Buyer A cart (70000000-...-0001):
--   existing: 80000000-...-0001 (product 1, Shop 1, qty=2, stock=2)
--   existing: 80000000-...-0005 (product 5, hidden, qty=1)
--   added:    80000000-...-0003 (product 3, Shop 1, stock=1, qty=1 -> last unit race!)
--   added:    80000000-...-0010 (product 10, Shop 3, stock=5, qty=1 -> second Seller!)
--   added:    80000000-...-0011 (product 11, Shop 1, stock=5, qty=2 -> price/rollback test!)
INSERT INTO app.cart_items (id, cart_id, product_id, quantity) VALUES
  ('80000000-0000-4000-8000-000000000003', '70000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000003', 1),
  ('80000000-0000-4000-8000-000000000010', '70000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000010', 1),
  ('80000000-0000-4000-8000-000000000011', '70000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000011', 2);

-- Buyer B cart (70000000-...-0002):
--   80000000-...-0023 (product 3, Shop 1, stock=1, qty=1 -> races Buyer A for last unit!)
--   80000000-...-0021 (product 10, Shop 3, stock=5, qty=2 -> independent buyer test)
--   80000000-...-0024 (product 12, Shop 1, price=int64 max, qty=2 -> total overflow test!)
INSERT INTO app.carts (id, customer_id) VALUES
  ('70000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002');

INSERT INTO app.cart_items (id, cart_id, product_id, quantity) VALUES
  ('80000000-0000-4000-8000-000000000023', '70000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000003', 1),
  ('80000000-0000-4000-8000-000000000021', '70000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000010', 2),
  ('80000000-0000-4000-8000-000000000024', '70000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000012', 2);
