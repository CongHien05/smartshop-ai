-- Data-only isolated test fixture for Sprint 8 (004-admin-governance).
-- Creates NO fixture roles, NO fixture policies, and NO fixture functions.
-- Run in smartshop_catalog_test after applying all 13 migrations.
\ir identity_shop_access_fixture.sql

-- Additional customers for seller-application review queue & 2-connection race tests:
--   10000000-...-0006: Customer D (pending app f0000000-...-0002 -> Admin approves!)
--   10000000-...-0007: Customer E (pending app f0000000-...-0003 -> Admin rejects!)
--   10000000-...-0008: Customer F (pending app f0000000-...-0004 -> 2-connection approve vs reject race!)
INSERT INTO auth.users(id) VALUES
  ('10000000-0000-4000-8000-000000000006'),
  ('10000000-0000-4000-8000-000000000007'),
  ('10000000-0000-4000-8000-000000000008');

INSERT INTO app.profiles(id, display_name, created_at) VALUES
  ('10000000-0000-4000-8000-000000000006', 'Tiem Ao Moi', '2026-01-11 00:00:00.100001+00'),
  ('10000000-0000-4000-8000-000000000007', NULL,          '2026-01-11 00:00:00.100002+00'),
  ('10000000-0000-4000-8000-000000000008', 'Race Shop',   '2026-01-11 00:00:00.100003+00');

INSERT INTO app.user_roles(user_id, role) VALUES
  ('10000000-0000-4000-8000-000000000006', 'customer'),
  ('10000000-0000-4000-8000-000000000007', 'customer'),
  ('10000000-0000-4000-8000-000000000008', 'customer');

INSERT INTO app.seller_applications(id, customer_id, status, reviewed_by, reviewed_at, created_at) VALUES
  (
    'f0000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000006',
    'pending', NULL, NULL,
    '2026-01-12 00:00:00.100001+00'
  ),
  (
    'f0000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000007',
    'pending', NULL, NULL,
    '2026-01-12 00:00:00.100002+00'
  ),
  (
    'f0000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000000008',
    'pending', NULL, NULL,
    '2026-01-12 00:00:00.100003+00'
  );

-- Seeded ready public video belonging to Shop 1 for TC-ADMIN-01 video moderation test.
INSERT INTO app.videos(
  id, shop_id, storage_path, caption, upload_status, upload_expires_at,
  size_bytes, duration_ms, content_type, is_public, published_at, moderation_hidden_at
) VALUES (
  '60000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  'fixture-private-video/shop1-v1.mp4',
  'Review ao thun moi',
  'ready',
  '2026-01-15 00:00:00+00',
  1048576,
  15000,
  'video/mp4',
  true,
  '2026-01-12 01:00:00+00',
  NULL
);
