-- Data-only isolated test fixture for Sprint 6A production Cart RLS verification.
-- Creates NO fixture roles, NO fixture policies, and NO fixture functions.
-- Run as the migration principal in the dedicated loopback database smartshop_catalog_test
-- after applying all 8 migrations (T004-T009, T013 sealed, public catalog, buyer cart RLS).
\ir public_catalog_access_fixture.sql

INSERT INTO auth.users(id) VALUES
  ('10000000-0000-4000-8000-000000000003'),
  ('30000000-0000-4000-8000-000000000001'),
  ('30000000-0000-4000-8000-000000000002');

INSERT INTO app.profiles(id) VALUES
  ('10000000-0000-4000-8000-000000000003'),
  ('30000000-0000-4000-8000-000000000001'),
  ('30000000-0000-4000-8000-000000000002');

-- 10000000-...-0001 = Seller A (from public_catalog_fixture, role='seller'; tests Seller-as-Buyer BR-011)
-- 10000000-...-0002 = Buyer B (from public_catalog_fixture, role='customer'; starts with no cart)
-- 10000000-...-0003 = Seller B (role='seller'; owns second sellable shop for multi-seller cart tests)
-- 30000000-...-0001 = Admin only (role='admin'; must be denied Cart access)
-- 30000000-...-0002 = Roleless authenticated user (must be denied Cart access)
INSERT INTO app.user_roles(user_id, role) VALUES
  ('10000000-0000-4000-8000-000000000003', 'seller'),
  ('30000000-0000-4000-8000-000000000001', 'admin');

INSERT INTO app.shops(id, owner_id, name) VALUES
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003', 'Fixture seller B');

INSERT INTO app.products(id, shop_id, category_id, name, description, attributes, price_amount,
                         stock_quantity, status, moderation_hidden_at, created_at)
VALUES (
  '40000000-0000-4000-8000-000000000010',
  '20000000-0000-4000-8000-000000000003',
  '30000000-0000-4000-8000-000000000002',
  'Seller B jacket',
  'Waterproof shell',
  '{"color":"navy"}'::jsonb,
  450000,
  5,
  'active',
  NULL,
  '2026-01-01 00:00:00.200000+00'
);

INSERT INTO app.product_images(id, product_id, storage_path, position) VALUES
  ('50000000-0000-4000-8000-000000000010', '40000000-0000-4000-8000-000000000010', 'fixture-private-path/10', 0);

-- Buyer A (Seller A) starts with one active item and one hidden item. Buyer B has no cart.
INSERT INTO app.carts (id, customer_id) VALUES
  ('70000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001');

INSERT INTO app.cart_items (id, cart_id, product_id, quantity) VALUES
  ('80000000-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 2),
  ('80000000-0000-4000-8000-000000000005', '70000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000005', 1);
