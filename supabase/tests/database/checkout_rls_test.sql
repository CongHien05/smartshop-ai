-- Sprint 6C production Checkout RLS verification suite under real app_runtime login.
-- Run with: psql -X -w -v ON_ERROR_STOP=1 against smartshop_catalog_test after all 10 migrations.
\set ON_ERROR_STOP on

-- =============================================================================
-- 1. Verify runtime identity, barriers (15 runtime, 5 writer), ACLs, allowlist (10 fns)
-- =============================================================================
BEGIN READ ONLY;
SET LOCAL search_path = pg_catalog;

DO $verify_boundary$
DECLARE
  callable_fns text[];
  expected_callable_fns constant text[] := ARRAY[
    'app.cart_has_buyer_access()',
    'app.create_address(text,text,text)',
    'app.finalize_checkout(uuid,uuid[],uuid,text,text,uuid,jsonb)',
    'app.list_own_addresses(integer,timestamp with time zone,uuid)',
    'app.quote_checkout(uuid[],uuid,text)',
    'app.read_checkout_result(uuid)',
    'app.read_own_cart()',
    'app.register_checkout(uuid,bytea,smallint)',
    'app.set_cart_quantity(uuid,integer)',
    'app.update_address(uuid,jsonb)'
  ];
  writer_barrier_tables text[];
  expected_writer_barriers constant text[] := ARRAY[
    'audit_logs', 'profiles', 'seller_applications', 'video_products', 'videos'
  ];
  runtime_barrier_count integer;
BEGIN
  IF current_database() <> 'smartshop_catalog_test'
     OR inet_server_addr() IS DISTINCT FROM '127.0.0.1'::inet THEN
    RAISE EXCEPTION 'Sprint 6C runtime tests require dedicated loopback DB smartshop_catalog_test';
  END IF;

  IF session_user <> 'app_runtime' OR current_user <> 'app_runtime'
     OR current_setting('row_security') <> 'on' THEN
    RAISE EXCEPTION 'Must run as real app_runtime login with row_security=on';
  END IF;

  -- Zero fixture roles.
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN ('catalog_test_reader', 'cart_local_executor')) THEN
    RAISE EXCEPTION 'Fixture role leaked into production DB';
  END IF;

  -- Runtime has ZERO direct privileges on checkout_requests, orders, order_items, products.
  IF EXISTS (
    SELECT 1 FROM unnest(ARRAY['checkout_requests', 'orders', 'order_items', 'products']) AS t(name)
    WHERE has_table_privilege('app_runtime', ('app.' || t.name)::regclass, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
       OR has_any_column_privilege('app_runtime', ('app.' || t.name)::regclass, 'SELECT, INSERT, UPDATE, REFERENCES')
  ) THEN
    RAISE EXCEPTION 'app_runtime has unexpected direct table privileges';
  END IF;

  -- Writer least-privilege checks on checkout tables and products.
  IF has_table_privilege('app_writer', 'app.checkout_requests', 'DELETE, TRUNCATE')
     OR has_column_privilege('app_writer', 'app.checkout_requests', 'customer_id', 'UPDATE')
     OR has_column_privilege('app_writer', 'app.checkout_requests', 'idempotency_key', 'UPDATE')
     OR has_column_privilege('app_writer', 'app.checkout_requests', 'request_hash', 'UPDATE')
     OR has_table_privilege('app_writer', 'app.orders', 'UPDATE, DELETE, TRUNCATE')
     OR has_column_privilege('app_writer', 'app.orders', 'shipping_phone', 'SELECT')
     OR has_table_privilege('app_writer', 'app.order_items', 'SELECT, UPDATE, DELETE, TRUNCATE')
     OR has_column_privilege('app_writer', 'app.products', 'price_amount', 'UPDATE')
     OR has_column_privilege('app_writer', 'app.products', 'name', 'UPDATE')
     OR has_column_privilege('app_writer', 'app.products', 'status', 'UPDATE')
     OR has_column_privilege('app_writer', 'app.products', 'shop_id', 'UPDATE')
     OR has_column_privilege('app_writer', 'app.products', 'moderation_hidden_at', 'UPDATE')
     OR has_schema_privilege('app_writer', 'app', 'CREATE') THEN
    RAISE EXCEPTION 'app_writer privileges exceed Checkout least-privilege design';
  END IF;

  -- Exact restrictive barrier counts: 15 runtime, 5 writer.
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

  -- Exact 10 allowlisted functions for app_runtime.
  SELECT array_agg(p.oid::regprocedure::text ORDER BY p.oid::regprocedure::text COLLATE "C")
  INTO callable_fns
  FROM pg_proc p
  WHERE p.pronamespace = 'app'::regnamespace
    AND has_function_privilege('app_runtime', p.oid, 'EXECUTE');

  IF callable_fns IS DISTINCT FROM expected_callable_fns THEN
    RAISE EXCEPTION 'app_runtime EXECUTE allowlist mismatch: %', callable_fns;
  END IF;

  IF (SELECT count(*) FROM pg_proc p
      WHERE p.pronamespace = 'app'::regnamespace
        AND p.proname IN ('quote_checkout', 'register_checkout', 'finalize_checkout', 'read_checkout_result')
        AND p.proowner = 'app_writer'::regrole
        AND p.prosecdef = true
        AND p.proconfig @> ARRAY['search_path=pg_catalog, pg_temp', 'row_security=on']) <> 4 THEN
    RAISE EXCEPTION 'Checkout routines missing expected SECURITY DEFINER / search_path / row_security';
  END IF;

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

SELECT 'K01_CHECKOUT_BOUNDARY_ACL_ALLOWLIST' AS test_case, 'PASS' AS status;
ROLLBACK;

-- =============================================================================
-- 2. Verify Fail-Closed Contexts (empty, guest, admin, roleless) & Direct Access Denied
-- =============================================================================
BEGIN;
SET LOCAL search_path = pg_catalog;

DO $verify_denied$
DECLARE
  ctx record;
  stmt text;
  dummy_hash constant bytea := decode(repeat('ab', 32), 'hex');
BEGIN
  FOR ctx IN
    SELECT * FROM (VALUES
      ('empty', '', ''),
      ('guest', 'guest', ''),
      ('admin', 'authenticated', '30000000-0000-4000-8000-000000000001'),
      ('roleless', 'authenticated', '30000000-0000-4000-8000-000000000002')
    ) AS cases(label, kind, actor_id)
  LOOP
    PERFORM set_config('app.actor_kind', ctx.kind, true);
    PERFORM set_config('app.actor_id', ctx.actor_id, true);

    BEGIN
      PERFORM app.quote_checkout(ARRAY['80000000-0000-4000-8000-000000000001'::uuid], '90000000-0000-4000-8000-000000000001'::uuid, 'demo_cod');
      RAISE EXCEPTION 'Expected P0C02 on quote_checkout for %', ctx.label;
    EXCEPTION WHEN SQLSTATE 'P0C02' THEN NULL;
    END;

    BEGIN
      PERFORM app.register_checkout('60000000-0000-4000-8000-000000000001'::uuid, dummy_hash, 1::smallint);
      RAISE EXCEPTION 'Expected P0C02 on register_checkout for %', ctx.label;
    EXCEPTION WHEN SQLSTATE 'P0C02' THEN NULL;
    END;

    BEGIN
      PERFORM app.read_checkout_result('60000000-0000-4000-8000-000000000001'::uuid);
      RAISE EXCEPTION 'Expected P0C02 on read_checkout_result for %', ctx.label;
    EXCEPTION WHEN SQLSTATE 'P0C02' THEN NULL;
    END;
  END LOOP;

  PERFORM set_config('app.actor_kind', 'authenticated', true);
  PERFORM set_config('app.actor_id', '10000000-0000-4000-8000-000000000001', true);
  FOR stmt IN
    SELECT unnest(ARRAY[
      'SELECT * FROM app.checkout_requests',
      'SELECT * FROM app.orders',
      'SELECT * FROM app.order_items',
      'UPDATE app.products SET stock_quantity = 0',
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

SELECT 'K02_FAIL_CLOSED_AND_ESCALATION_DENIED' AS test_case, 'PASS' AS status;
ROLLBACK;
