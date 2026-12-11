-- Data-only isolated test fixture for Sprint 7 (003-identity-gateway).
-- Creates NO fixture roles, NO fixture policies, and NO fixture functions.
-- Run in smartshop_catalog_test after applying all 12 migrations.
\ir orders_access_fixture.sql

-- 1. Brand-new Auth user with NO app.profiles / app.user_roles row yet (tests GET /me concurrent idempotent init).
INSERT INTO auth.users(id) VALUES
  ('10000000-0000-4000-8000-000000000009');

-- 2. Customer C with a prior REJECTED seller application (tests re-applying -> 201 pending).
INSERT INTO auth.users(id) VALUES
  ('10000000-0000-4000-8000-000000000004');
INSERT INTO app.profiles(id, display_name) VALUES
  ('10000000-0000-4000-8000-000000000004', 'Customer Rejected Prior');
INSERT INTO app.user_roles(user_id, role) VALUES
  ('10000000-0000-4000-8000-000000000004', 'customer');
INSERT INTO app.seller_applications(id, customer_id, status, reviewed_by, reviewed_at, created_at) VALUES
  (
    'f0000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000004',
    'rejected',
    '30000000-0000-4000-8000-000000000001',
    '2026-01-10 00:00:00+00',
    '2026-01-09 00:00:00+00'
  );

-- 3. Eligible Seller C with an empty shop (0 public products) to verify GET /shops/{id} empty page.
INSERT INTO auth.users(id) VALUES
  ('10000000-0000-4000-8000-000000000005');
INSERT INTO app.profiles(id, display_name) VALUES
  ('10000000-0000-4000-8000-000000000005', 'Empty Shop Seller');
INSERT INTO app.user_roles(user_id, role) VALUES
  ('10000000-0000-4000-8000-000000000005', 'seller');
INSERT INTO app.shops(id, owner_id, name) VALUES
  ('20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005', 'Empty Eligible Shop');
