-- Sprint 6B production Buyer Addresses RLS verification suite under real app_runtime login.
-- Run with: psql -X -w -v ON_ERROR_STOP=1 against loopback DB smartshop_catalog_test
-- as real login app_runtime (after all 9 migrations + data-only addresses_access_fixture.sql).
\set ON_ERROR_STOP on

-- =============================================================================
-- 1. Verify runtime identity, barriers (15 runtime, 8 writer), ACLs, allowlist (6 fns),
--    and default privileges.
-- =============================================================================
BEGIN READ ONLY;
SET LOCAL search_path = pg_catalog;

DO $verify_boundary$
DECLARE
  callable_fns text[];
  expected_callable_fns constant text[] := ARRAY[
    'app.cart_has_buyer_access()',
    'app.create_address(text,text,text)',
    'app.list_own_addresses(integer,timestamp with time zone,uuid)',
    'app.read_own_cart()',
    'app.set_cart_quantity(uuid,integer)',
    'app.update_address(uuid,jsonb)'
  ];
  writer_barrier_tables text[];
  expected_writer_barriers constant text[] := ARRAY[
    'audit_logs', 'checkout_requests', 'order_items', 'orders',
    'profiles', 'seller_applications', 'video_products', 'videos'
  ];
  runtime_barrier_count integer;
BEGIN
  IF current_database() <> 'smartshop_catalog_test'
     OR inet_server_addr() IS DISTINCT FROM '127.0.0.1'::inet THEN
    RAISE EXCEPTION 'Sprint 6B runtime tests require dedicated loopback DB smartshop_catalog_test';
  END IF;

  IF session_user <> 'app_runtime' OR current_user <> 'app_runtime'
     OR current_setting('row_security') <> 'on' THEN
    RAISE EXCEPTION 'Must run as real app_runtime login with row_security=on';
  END IF;

  -- Zero fixture roles or fixture policies.
  IF EXISTS (
    SELECT 1 FROM pg_roles WHERE rolname IN ('catalog_test_reader', 'cart_local_executor')
  ) THEN
    RAISE EXCEPTION 'Fixture role leaked into production RLS test DB';
  END IF;

  -- Runtime has ZERO privileges on app.addresses.
  IF has_table_privilege('app_runtime', 'app.addresses', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     OR has_any_column_privilege('app_runtime', 'app.addresses', 'SELECT, INSERT, UPDATE, REFERENCES') THEN
    RAISE EXCEPTION 'app_runtime has unexpected direct privileges on app.addresses';
  END IF;

  -- Writer has least-privilege grants on app.addresses (no DELETE, no UPDATE customer_id/id/created_at).
  IF has_table_privilege('app_writer', 'app.addresses', 'DELETE, TRUNCATE')
     OR has_column_privilege('app_writer', 'app.addresses', 'customer_id', 'UPDATE')
     OR has_column_privilege('app_writer', 'app.addresses', 'id', 'UPDATE')
     OR has_column_privilege('app_writer', 'app.addresses', 'created_at', 'UPDATE')
     OR has_schema_privilege('app_writer', 'app', 'CREATE') THEN
    RAISE EXCEPTION 'app_writer privileges on app.addresses exceed least privilege';
  END IF;

  -- Exact restrictive barrier counts: 15 for app_runtime, 8 remaining for app_writer.
  SELECT count(*)::integer INTO runtime_barrier_count
  FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
  WHERE c.relnamespace = 'app'::regnamespace AND c.relkind = 'r' AND c.relrowsecurity
    AND p.polname = 't013_pending_verified_context' AND p.polcmd = '*' AND NOT p.polpermissive
    AND 'app_runtime'::regrole::oid = ANY(p.polroles)
    AND pg_get_expr(p.polqual, p.polrelid) = 'false'
    AND pg_get_expr(p.polwithcheck, p.polrelid) = 'false';

  IF runtime_barrier_count <> 15 THEN
    RAISE EXCEPTION 'Expected 15 runtime restrictive barriers, got %', runtime_barrier_count;
  END IF;

  SELECT array_agg(c.relname::text ORDER BY c.relname::text COLLATE "C")
  INTO writer_barrier_tables
  FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
  WHERE c.relnamespace = 'app'::regnamespace AND c.relkind = 'r' AND c.relrowsecurity
    AND p.polname = 't013_pending_verified_context' AND p.polcmd = '*' AND NOT p.polpermissive
    AND 'app_writer'::regrole::oid = ANY(p.polroles)
    AND pg_get_expr(p.polqual, p.polrelid) = 'false'
    AND pg_get_expr(p.polwithcheck, p.polrelid) = 'false';

  IF writer_barrier_tables IS DISTINCT FROM expected_writer_barriers THEN
    RAISE EXCEPTION 'app_writer restrictive barriers drifted: %', writer_barrier_tables;
  END IF;

  -- Exact 6 allowlisted EXECUTE functions for app_runtime.
  SELECT array_agg(p.oid::regprocedure::text ORDER BY p.oid::regprocedure::text COLLATE "C")
  INTO callable_fns
  FROM pg_proc p
  WHERE p.pronamespace = 'app'::regnamespace
    AND has_function_privilege('app_runtime', p.oid, 'EXECUTE');

  IF callable_fns IS DISTINCT FROM expected_callable_fns THEN
    RAISE EXCEPTION 'app_runtime EXECUTE allowlist mismatch: %', callable_fns;
  END IF;

  -- Verify SECURITY DEFINER, owner, search_path, row_security on the 3 Address routines.
  IF (SELECT count(*) FROM pg_proc p
      WHERE p.pronamespace = 'app'::regnamespace
        AND p.proname IN ('list_own_addresses', 'create_address', 'update_address')
        AND p.proowner = 'app_writer'::regrole
        AND p.prosecdef = true
        AND p.proconfig @> ARRAY['search_path=pg_catalog, pg_temp', 'row_security=on']) <> 3 THEN
    RAISE EXCEPTION 'Address routines missing expected owner/SECURITY DEFINER/search_path/row_security';
  END IF;

  -- Verify PUBLIC/API/catalog_reader have ZERO EXECUTE on any app.* function.
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    CROSS JOIN unnest(ARRAY['public', 'anon', 'authenticated', 'service_role', 'app_catalog_reader']) AS r(role_name)
    WHERE p.pronamespace = 'app'::regnamespace
      AND has_function_privilege(r.role_name, p.oid, 'EXECUTE')
  ) THEN
    RAISE EXCEPTION 'Unauthorized role has EXECUTE on app.* function';
  END IF;
END
$verify_boundary$;

SELECT 'A01_ADDRESS_BOUNDARY_ACL_ALLOWLIST' AS test_case, 'PASS' AS status;
ROLLBACK;

-- =============================================================================
-- 2. Verify Fail-Closed Contexts (empty, guest, invalid, Admin, roleless) & Escalation
-- =============================================================================
BEGIN;
SET LOCAL search_path = pg_catalog;

DO $verify_denied$
DECLARE
  ctx record;
  stmt text;
BEGIN
  FOR ctx IN
    SELECT * FROM (VALUES
      ('empty', '', ''),
      ('guest empty', 'guest', ''),
      ('guest with buyerA', 'guest', '10000000-0000-4000-8000-000000000001'),
      ('invalid uuid', 'authenticated', 'invalid'),
      ('nil uuid', 'authenticated', '00000000-0000-0000-0000-000000000000'),
      ('admin account', 'authenticated', '30000000-0000-4000-8000-000000000001'),
      ('roleless account', 'authenticated', '30000000-0000-4000-8000-000000000002')
    ) AS cases(label, kind, actor_id)
  LOOP
    PERFORM set_config('app.actor_kind', ctx.kind, true);
    PERFORM set_config('app.actor_id', ctx.actor_id, true);

    BEGIN
      PERFORM app.list_own_addresses(20, NULL, NULL);
      RAISE EXCEPTION 'Expected P0C02 on list_own_addresses for %', ctx.label;
    EXCEPTION WHEN SQLSTATE 'P0C02' THEN NULL;
    END;

    BEGIN
      PERFORM app.create_address('Name', '0900000000', 'Address');
      RAISE EXCEPTION 'Expected P0C02 on create_address for %', ctx.label;
    EXCEPTION WHEN SQLSTATE 'P0C02' THEN NULL;
    END;

    BEGIN
      PERFORM app.update_address('90000000-0000-4000-8000-000000000001'::uuid, '{"address_text":"Hack"}'::jsonb);
      RAISE EXCEPTION 'Expected P0C02 on update_address for %', ctx.label;
    EXCEPTION WHEN SQLSTATE 'P0C02' THEN NULL;
    END;
  END LOOP;

  -- Direct table access and role escalation under authenticated Buyer A must fail with 42501.
  PERFORM set_config('app.actor_kind', 'authenticated', true);
  PERFORM set_config('app.actor_id', '10000000-0000-4000-8000-000000000001', true);
  FOR stmt IN
    SELECT unnest(ARRAY[
      'SELECT * FROM app.addresses',
      'INSERT INTO app.addresses(customer_id, recipient_name, recipient_phone, address_text) VALUES (''10000000-0000-4000-8000-000000000001'',''A'',''090'',''B'')',
      'UPDATE app.addresses SET recipient_name = ''X''',
      'DELETE FROM app.addresses',
      'SET LOCAL ROLE app_writer',
      'SET LOCAL ROLE app_owner'
    ])
  LOOP
    BEGIN
      EXECUTE stmt;
      RAISE EXCEPTION 'Expected 42501 for: %', stmt;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
  END LOOP;
END
$verify_denied$;

SELECT 'A02_FAIL_CLOSED_CONTEXTS_AND_ESCALATION_DENIED' AS test_case, 'PASS' AS status;
ROLLBACK;

-- =============================================================================
-- 3. Verify Buyer A/B Isolation, Keyset Pagination (microsecond tie-break),
--    CRUD, Cross-Owner 404 (P0A01), and Input Validation (22023)
-- =============================================================================
BEGIN;
SET LOCAL search_path = pg_catalog;

DO $verify_crud$
DECLARE
  buyer_a constant text := '10000000-0000-4000-8000-000000000001';
  buyer_b constant text := '10000000-0000-4000-8000-000000000002';
  seller_b constant text := '10000000-0000-4000-8000-000000000003';
  p1 jsonb;
  p2 jsonb;
  p3 jsonb;
  created jsonb;
  updated jsonb;
  b_list jsonb;
BEGIN
  PERFORM set_config('app.actor_kind', 'authenticated', true);
  PERFORM set_config('app.actor_id', buyer_a, true);

  -- Keyset pagination: limit=1 returns 2 rows (1 + lookahead) ordered (created_at DESC, id DESC): 03 -> 02 -> 01
  p1 := app.list_own_addresses(1, NULL, NULL);
  IF jsonb_array_length(p1) <> 2 OR (p1->0->>'id') <> '90000000-0000-4000-8000-000000000003' THEN
    RAISE EXCEPTION 'Unexpected page 1: %', p1;
  END IF;
  IF position(buyer_a in p1::text) > 0 THEN
    RAISE EXCEPTION 'customer_id leaked in address list';
  END IF;

  p2 := app.list_own_addresses(1, (p1->0->>'sort_value')::timestamptz, (p1->0->>'id')::uuid);
  IF jsonb_array_length(p2) <> 2 OR (p2->0->>'id') <> '90000000-0000-4000-8000-000000000002' THEN
    RAISE EXCEPTION 'Unexpected page 2 (tie-break failed): %', p2;
  END IF;

  p3 := app.list_own_addresses(1, (p2->0->>'sort_value')::timestamptz, (p2->0->>'id')::uuid);
  IF jsonb_array_length(p3) <> 1 OR (p3->0->>'id') <> '90000000-0000-4000-8000-000000000001' THEN
    RAISE EXCEPTION 'Unexpected page 3: %', p3;
  END IF;

  -- Buyer A cannot update Buyer B's address (P0A01 -> 404).
  BEGIN
    PERFORM app.update_address('90000000-0000-4000-8000-000000000011'::uuid, '{"recipient_name":"Hijack"}'::jsonb);
    RAISE EXCEPTION 'Expected P0A01 when Buyer A updates Buyer B address';
  EXCEPTION WHEN SQLSTATE 'P0A01' THEN NULL;
  END;

  -- Create and update own address.
  created := app.create_address('Người nhận mới', '+84 909 123 456', '99 Đường Pasteur, Q3');
  IF (created->>'recipient_name') <> 'Người nhận mới' OR (created->>'id') IS NULL THEN
    RAISE EXCEPTION 'Unexpected create_address result: %', created;
  END IF;

  updated := app.update_address((created->>'id')::uuid, '{"address_text":"100 Đường Pasteur, Q3"}'::jsonb);
  IF (updated->>'id') <> (created->>'id')
     OR (updated->>'recipient_name') <> 'Người nhận mới'
     OR (updated->>'address_text') <> '100 Đường Pasteur, Q3' THEN
    RAISE EXCEPTION 'Unexpected update_address result: %', updated;
  END IF;

  -- Reject empty patch, unknown keys (including customer_id!), bad phone, half cursor, invalid limit.
  BEGIN
    PERFORM app.update_address((created->>'id')::uuid, '{}'::jsonb);
    RAISE EXCEPTION 'Expected 22023 on empty patch';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM app.update_address((created->>'id')::uuid, '{"customer_id":"10000000-0000-4000-8000-000000000002"}'::jsonb);
    RAISE EXCEPTION 'Expected 22023 on customer_id in patch';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM app.create_address('A', 'abc\\123', 'Addr');
    RAISE EXCEPTION 'Expected 22023 on invalid phone with backslash/letters';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM app.list_own_addresses(20, now(), NULL);
    RAISE EXCEPTION 'Expected 22023 on half cursor';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM app.list_own_addresses(51, NULL, NULL);
    RAISE EXCEPTION 'Expected 22023 on limit > 50';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;

  -- Buyer B only sees own 1 address, unchanged by Buyer A.
  PERFORM set_config('app.actor_id', buyer_b, true);
  b_list := app.list_own_addresses(20, NULL, NULL);
  IF jsonb_array_length(b_list) <> 1
     OR (b_list->0->>'id') <> '90000000-0000-4000-8000-000000000011'
     OR (b_list->0->>'recipient_name') <> 'Trần Thị B' THEN
    RAISE EXCEPTION 'Unexpected Buyer B address list: %', b_list;
  END IF;

  -- Seller B (has no addresses) sees empty list and cannot see Buyer A/B addresses.
  PERFORM set_config('app.actor_id', seller_b, true);
  IF app.list_own_addresses(20, NULL, NULL) IS DISTINCT FROM '[]'::jsonb THEN
    RAISE EXCEPTION 'Seller B saw another user address';
  END IF;
END
$verify_crud$;

SELECT 'A03_ADDRESS_ISOLATION_PAGINATION_CRUD_VALIDATION' AS test_case, 'PASS' AS status;
ROLLBACK;

-- =============================================================================
-- 4. Verify Rollback & Context Cleanup on Reused Connection
-- =============================================================================
SELECT pg_backend_pid() AS pid_before \gset

BEGIN;
SET LOCAL search_path = pg_catalog;
SELECT set_config('app.actor_kind', 'authenticated', true),
       set_config('app.actor_id', '10000000-0000-4000-8000-000000000002', true);
SELECT app.create_address('Rollback User', '0909999999', 'Rollback Street') IS NOT NULL;
ROLLBACK;

BEGIN READ ONLY;
SET LOCAL search_path = pg_catalog;
SELECT set_config('smartshop.addr_pid_before', :'pid_before', true) IS NOT NULL;
DO $verify_cleanup$
BEGIN
  IF pg_backend_pid()::text <> current_setting('smartshop.addr_pid_before', true) THEN
    RAISE EXCEPTION 'PID changed';
  END IF;
  IF nullif(current_setting('app.actor_id', true), '') IS NOT NULL
     OR nullif(current_setting('app.actor_kind', true), '') IS NOT NULL THEN
    RAISE EXCEPTION 'Transaction context leaked after ROLLBACK';
  END IF;
  PERFORM set_config('app.actor_kind', 'authenticated', true);
  PERFORM set_config('app.actor_id', '10000000-0000-4000-8000-000000000002', true);
  IF jsonb_array_length(app.list_own_addresses(20, NULL, NULL)) <> 1 THEN
    RAISE EXCEPTION 'Rolled-back address persisted';
  END IF;
END
$verify_cleanup$;
SELECT 'A04_ROLLBACK_AND_CONTEXT_CLEANUP_SAME_PID' AS test_case, 'PASS' AS status;
ROLLBACK;
