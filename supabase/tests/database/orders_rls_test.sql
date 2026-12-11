-- Sprint 6D SQL RLS, ACL, default-privilege, and allowlist verification.
-- Run as the real login role app_runtime against smartshop_catalog_test (11 migrations).
\set ON_ERROR_STOP on
\pset pager off

BEGIN;

-- O01: Verify exact cumulative schema/RLS/ACL/allowlist invariants after Sprint 6D.
DO $o01$
DECLARE
  expected_allowlist constant text[] := ARRAY[
    'app.advance_seller_order(uuid,text)',
    'app.cancel_buyer_order(uuid)',
    'app.cart_has_buyer_access()',
    'app.create_address(text,text,text)',
    'app.finalize_checkout(uuid,uuid[],uuid,text,text,uuid,jsonb)',
    'app.list_buyer_orders(text,integer,timestamp with time zone,uuid)',
    'app.list_own_addresses(integer,timestamp with time zone,uuid)',
    'app.list_seller_orders(text,integer,timestamp with time zone,uuid)',
    'app.quote_checkout(uuid[],uuid,text)',
    'app.read_buyer_order(uuid)',
    'app.read_checkout_result(uuid)',
    'app.read_own_cart()',
    'app.read_seller_order(uuid)',
    'app.register_checkout(uuid,bytea,smallint)',
    'app.seller_has_shop_access()',
    'app.set_cart_quantity(uuid,integer)',
    'app.update_address(uuid,jsonb)'
  ];
  expected_writer_barriers constant text[] := ARRAY[
    'audit_logs',
    'profiles',
    'seller_applications',
    'video_products',
    'videos'
  ];
  actual_allowlist text[];
  actual_writer_barriers text[];
  runtime_barriers integer;
  bad_fn_count integer;
  helper_count integer;
  unsafe_defacl integer;
BEGIN
  IF current_user <> 'app_runtime' THEN
    RAISE EXCEPTION 'orders_rls_test.sql must run as app_runtime, got %', current_user;
  END IF;

  -- 15 restrictive barriers remain for app_runtime.
  SELECT count(*) INTO runtime_barriers
  FROM pg_policy p
  JOIN pg_class c ON c.oid = p.polrelid
  WHERE c.relnamespace = 'app'::regnamespace AND c.relkind = 'r'
    AND p.polname = 't013_pending_verified_context' AND p.polcmd = '*' AND NOT p.polpermissive
    AND 'app_runtime'::regrole::oid = ANY(p.polroles);
  IF runtime_barriers <> 15 THEN
    RAISE EXCEPTION 'Expected 15 app_runtime restrictive barriers, got %', runtime_barriers;
  END IF;

  -- Exact 5 restrictive barriers remain for app_writer.
  SELECT array_agg(c.relname::text ORDER BY c.relname::text COLLATE "C")
  INTO actual_writer_barriers
  FROM pg_policy p
  JOIN pg_class c ON c.oid = p.polrelid
  WHERE c.relnamespace = 'app'::regnamespace AND c.relkind = 'r'
    AND p.polname = 't013_pending_verified_context' AND p.polcmd = '*' AND NOT p.polpermissive
    AND 'app_writer'::regrole::oid = ANY(p.polroles);
  IF actual_writer_barriers IS DISTINCT FROM expected_writer_barriers THEN
    RAISE EXCEPTION 'Unexpected app_writer barriers: %', actual_writer_barriers;
  END IF;

  -- Exact 17-function app_runtime EXECUTE allowlist.
  SELECT array_agg(p.oid::regprocedure::text ORDER BY p.oid::regprocedure::text COLLATE "C")
  INTO actual_allowlist
  FROM pg_proc p
  WHERE p.pronamespace = 'app'::regnamespace
    AND has_function_privilege('app_runtime', p.oid, 'EXECUTE');
  IF actual_allowlist IS DISTINCT FROM expected_allowlist THEN
    RAISE EXCEPTION 'Unexpected app_runtime allowlist: %', actual_allowlist;
  END IF;

  -- Every allowlisted function must be SECURITY DEFINER owned by app_writer with pinned search_path & row_security=on,
  -- and NOT executable by PUBLIC or Data API roles.
  SELECT count(*) INTO bad_fn_count
  FROM pg_proc p
  WHERE p.pronamespace = 'app'::regnamespace
    AND p.oid::regprocedure::text = ANY(expected_allowlist)
    AND (
      p.proowner <> 'app_writer'::regrole
      OR NOT p.prosecdef
      OR NOT ('search_path=pg_catalog, pg_temp' = ANY(coalesce(p.proconfig, ARRAY[]::text[])))
      OR NOT ('row_security=on' = ANY(coalesce(p.proconfig, ARRAY[]::text[])))
      OR has_function_privilege('public', p.oid, 'EXECUTE')
      OR has_function_privilege('anon', p.oid, 'EXECUTE')
      OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
      OR has_function_privilege('service_role', p.oid, 'EXECUTE')
    );
  IF bad_fn_count <> 0 THEN
    RAISE EXCEPTION 'Found % misconfigured allowlisted functions', bad_fn_count;
  END IF;

  -- Both internal helpers must be SECURITY INVOKER and denied to app_runtime & PUBLIC.
  SELECT count(*) INTO helper_count
  FROM pg_proc p
  WHERE p.pronamespace = 'app'::regnamespace
    AND p.oid::regprocedure::text IN ('app.cart_writer_buyer_id()', 'app.seller_writer_shop_id()')
    AND p.proowner = 'app_writer'::regrole
    AND NOT p.prosecdef
    AND NOT has_function_privilege('app_runtime', p.oid, 'EXECUTE')
    AND NOT has_function_privilege('public', p.oid, 'EXECUTE');
  IF helper_count <> 2 THEN
    RAISE EXCEPTION 'Expected 2 sealed SECURITY INVOKER helpers, got %', helper_count;
  END IF;

  -- Least-privilege table & column ACL checks on app.orders & app.order_items.
  IF has_table_privilege('app_runtime', 'app.orders', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     OR has_any_column_privilege('app_runtime', 'app.orders', 'SELECT, INSERT, UPDATE, REFERENCES')
     OR has_table_privilege('app_runtime', 'app.order_items', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     OR has_any_column_privilege('app_runtime', 'app.order_items', 'SELECT, INSERT, UPDATE, REFERENCES')
     OR has_table_privilege('app_writer', 'app.orders', 'DELETE, TRUNCATE')
     OR has_table_privilege('app_writer', 'app.order_items', 'UPDATE, DELETE, TRUNCATE')
     OR has_column_privilege('app_writer', 'app.orders', 'buyer_id', 'UPDATE')
     OR has_column_privilege('app_writer', 'app.orders', 'shop_id', 'UPDATE')
     OR has_column_privilege('app_writer', 'app.orders', 'checkout_request_id', 'UPDATE')
     OR has_column_privilege('app_writer', 'app.orders', 'payment_method', 'UPDATE')
     OR has_column_privilege('app_writer', 'app.orders', 'total_amount', 'UPDATE')
     OR has_column_privilege('app_writer', 'app.orders', 'shipping_name', 'UPDATE')
     OR has_column_privilege('app_writer', 'app.orders', 'shipping_phone', 'UPDATE')
     OR has_column_privilege('app_writer', 'app.orders', 'shipping_address', 'UPDATE')
     OR has_schema_privilege('app_writer', 'app', 'CREATE') THEN
    RAISE EXCEPTION 'Orders least-privilege ACL violation detected';
  END IF;

  -- Default privileges for app_writer revoke PUBLIC EXECUTE.
  IF NOT EXISTS (
    SELECT 1 FROM pg_default_acl d
    WHERE d.defaclrole = 'app_writer'::regrole
      AND d.defaclnamespace = 0
      AND d.defaclobjtype = 'f'
  ) THEN
    RAISE EXCEPTION 'Missing app_writer default function ACL entry';
  END IF;

  SELECT count(*) INTO unsafe_defacl
  FROM pg_default_acl d, aclexplode(d.defaclacl) a
  WHERE d.defaclrole = 'app_writer'::regrole
    AND (a.grantee = 0 OR a.grantee IN ('anon'::regrole, 'authenticated'::regrole, 'service_role'::regrole, 'app_runtime'::regrole));
  IF unsafe_defacl <> 0 THEN
    RAISE EXCEPTION 'Unsafe app_writer default ACL grants found: %', unsafe_defacl;
  END IF;
END
$o01$;
SELECT 'O01_ORDERS_BOUNDARY_ACL_ALLOWLIST|PASS';

-- O02: Fail-closed contexts, direct DML denial, helper denial, and role escalation checks.
DO $o02$
DECLARE
  v_allowed boolean;
  v_caught boolean;
BEGIN
  -- Direct SELECT on app.orders must fail with 42501.
  v_caught := false;
  BEGIN
    PERFORM 1 FROM app.orders LIMIT 1;
  EXCEPTION WHEN insufficient_privilege THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'app_runtime could SELECT app.orders directly'; END IF;

  -- Direct call to internal helper must fail with 42501.
  v_caught := false;
  BEGIN
    PERFORM app.seller_writer_shop_id();
  EXCEPTION WHEN insufficient_privilege THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'app_runtime could execute app.seller_writer_shop_id()'; END IF;

  -- SET ROLE app_writer must fail with 42501.
  v_caught := false;
  BEGIN
    EXECUTE 'SET LOCAL ROLE app_writer';
  EXCEPTION WHEN insufficient_privilege THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'app_runtime escalated to app_writer'; END IF;

  -- Missing / Guest / Admin / Buyer-only contexts cannot access seller_has_shop_access or Seller order routines.
  SELECT app.seller_has_shop_access() INTO v_allowed;
  IF v_allowed IS DISTINCT FROM false THEN RAISE EXCEPTION 'Missing context passed seller_has_shop_access'; END IF;

  PERFORM set_config('app.actor_kind', 'guest', true);
  PERFORM set_config('app.actor_id', '', true);
  SELECT app.seller_has_shop_access() INTO v_allowed;
  IF v_allowed IS DISTINCT FROM false THEN RAISE EXCEPTION 'Guest passed seller_has_shop_access'; END IF;

  -- Buyer B (customer only, no shop) must get false on seller_has_shop_access and P0C02 on list_seller_orders.
  PERFORM set_config('app.actor_kind', 'authenticated', true);
  PERFORM set_config('app.actor_id', '10000000-0000-4000-8000-000000000002', true);
  SELECT app.seller_has_shop_access() INTO v_allowed;
  IF v_allowed IS DISTINCT FROM false THEN RAISE EXCEPTION 'Customer-only passed seller_has_shop_access'; END IF;

  v_caught := false;
  BEGIN
    PERFORM app.list_seller_orders(NULL, 20, NULL, NULL);
  EXCEPTION WHEN SQLSTATE 'P0C02' THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'Customer-only was not denied list_seller_orders'; END IF;

  -- Admin-only must be denied both Buyer and Seller order access.
  PERFORM set_config('app.actor_id', '30000000-0000-4000-8000-000000000001', true);
  SELECT app.seller_has_shop_access() INTO v_allowed;
  IF v_allowed IS DISTINCT FROM false THEN RAISE EXCEPTION 'Admin passed seller_has_shop_access'; END IF;

  v_caught := false;
  BEGIN
    PERFORM app.list_buyer_orders(NULL, 20, NULL, NULL);
  EXCEPTION WHEN SQLSTATE 'P0C02' THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'Admin was not denied list_buyer_orders'; END IF;

  -- Seller A (owns Shop 1) must pass seller_has_shop_access.
  PERFORM set_config('app.actor_id', '10000000-0000-4000-8000-000000000001', true);
  SELECT app.seller_has_shop_access() INTO v_allowed;
  IF v_allowed IS DISTINCT FROM true THEN RAISE EXCEPTION 'Seller A failed seller_has_shop_access'; END IF;
END
$o02$;
SELECT 'O02_FAIL_CLOSED_AND_ESCALATION_DENIED|PASS';

ROLLBACK;
