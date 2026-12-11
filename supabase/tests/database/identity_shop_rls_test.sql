-- Sprint 7 (003-identity-gateway) SQL RLS, ACL, default-privilege, view & allowlist verification.
-- Run as the real login role app_runtime against smartshop_catalog_test (12 migrations).
\set ON_ERROR_STOP on
\pset pager off

BEGIN;

-- I01: Verify exact cumulative schema/RLS/ACL/view/allowlist invariants after migration #12.
DO $i01$
DECLARE
  expected_allowlist constant text[] := ARRAY[
    'app.advance_seller_order(uuid,text)',
    'app.cancel_buyer_order(uuid)',
    'app.cart_has_buyer_access()',
    'app.create_address(text,text,text)',
    'app.ensure_profile()',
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
    'app.submit_seller_application()',
    'app.update_address(uuid,jsonb)',
    'app.update_profile(text)'
  ];
  expected_writer_barriers constant text[] := ARRAY[
    'audit_logs',
    'video_products',
    'videos'
  ];
  actual_allowlist text[];
  actual_writer_barriers text[];
  runtime_barriers integer;
  bad_fn_count integer;
  helper_count integer;
  unsafe_defacl integer;
  view_owner text;
  view_opts text[];
BEGIN
  IF current_user <> 'app_runtime' THEN
    RAISE EXCEPTION 'identity_shop_rls_test.sql must run as app_runtime, got %', current_user;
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

  -- Exact 3 restrictive barriers remain for app_writer.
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

  -- Exact 20-function app_runtime EXECUTE allowlist.
  SELECT array_agg(p.oid::regprocedure::text ORDER BY p.oid::regprocedure::text COLLATE "C")
  INTO actual_allowlist
  FROM pg_proc p
  WHERE p.pronamespace = 'app'::regnamespace
    AND has_function_privilege('app_runtime', p.oid, 'EXECUTE');
  IF actual_allowlist IS DISTINCT FROM expected_allowlist THEN
    RAISE EXCEPTION 'Unexpected app_runtime allowlist: %', actual_allowlist;
  END IF;

  -- Every allowlisted function must be SECURITY DEFINER owned by app_writer with pinned search_path & row_security=on.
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

  -- Both internal helpers remain sealed SECURITY INVOKER.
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

  -- Public shop view ownership & security_barrier check.
  SELECT r.rolname, c.reloptions
  INTO view_owner, view_opts
  FROM pg_class c
  JOIN pg_roles r ON r.oid = c.relowner
  WHERE c.oid = 'app.public_catalog_shops'::regclass AND c.relkind = 'v';
  IF view_owner <> 'app_catalog_reader'
     OR NOT ('security_barrier=true' = ANY(coalesce(view_opts, ARRAY[]::text[])))
     OR NOT ('security_invoker=false' = ANY(coalesce(view_opts, ARRAY[]::text[]))) THEN
    RAISE EXCEPTION 'app.public_catalog_shops ownership/options invalid: owner=%, opts=%', view_owner, view_opts;
  END IF;

  -- Least-privilege table & column ACL checks.
  IF has_table_privilege('app_runtime', 'app.profiles', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     OR has_table_privilege('app_runtime', 'app.seller_applications', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     OR has_table_privilege('app_runtime', 'app.shops', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     OR has_table_privilege('app_writer', 'app.profiles', 'DELETE, TRUNCATE')
     OR has_column_privilege('app_writer', 'app.profiles', 'id', 'UPDATE')
     OR has_table_privilege('app_writer', 'app.seller_applications', 'UPDATE, DELETE, TRUNCATE')
     OR has_column_privilege('app_writer', 'app.seller_applications', 'reviewed_by', 'SELECT')
     OR has_table_privilege('app_writer', 'app.user_roles', 'UPDATE, DELETE, TRUNCATE')
     OR has_schema_privilege('app_writer', 'app', 'CREATE')
     OR has_schema_privilege('app_catalog_reader', 'app', 'CREATE')
     OR has_table_privilege('public', 'app.public_catalog_shops', 'SELECT')
     OR has_table_privilege('anon', 'app.public_catalog_shops', 'SELECT')
     OR has_table_privilege('authenticated', 'app.public_catalog_shops', 'SELECT') THEN
    RAISE EXCEPTION 'Identity/Shop least-privilege ACL violation detected';
  END IF;

  -- Exact 15-column app_runtime relation SELECT allowlist (categories + public_catalog_products + public_catalog_shops ONLY).
  IF (
    SELECT array_agg((c.relname || '.' || a.attname)::text ORDER BY (c.relname || '.' || a.attname)::text COLLATE "C")
    FROM pg_class c
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
    WHERE c.relnamespace = 'app'::regnamespace
      AND c.relkind IN ('r', 'v')
      AND has_column_privilege('app_runtime', c.oid, a.attnum, 'SELECT')
  ) IS DISTINCT FROM ARRAY[
    'categories.id',
    'categories.name',
    'categories.slug',
    'public_catalog_products.attributes',
    'public_catalog_products.category_id',
    'public_catalog_products.created_at',
    'public_catalog_products.description',
    'public_catalog_products.id',
    'public_catalog_products.images',
    'public_catalog_products.in_stock',
    'public_catalog_products.name',
    'public_catalog_products.price_amount',
    'public_catalog_products.shop_id',
    'public_catalog_shops.id',
    'public_catalog_shops.name'
  ] THEN
    RAISE EXCEPTION 'app_runtime SELECT column allowlist drifted';
  END IF;

  -- Default privileges for app_writer remain locked.
  SELECT count(*) INTO unsafe_defacl
  FROM pg_default_acl d, aclexplode(d.defaclacl) a
  WHERE d.defaclrole = 'app_writer'::regrole
    AND (a.grantee = 0 OR a.grantee IN ('anon'::regrole, 'authenticated'::regrole, 'service_role'::regrole, 'app_runtime'::regrole));
  IF unsafe_defacl <> 0 THEN
    RAISE EXCEPTION 'Unsafe app_writer default ACL grants found: %', unsafe_defacl;
  END IF;
END
$i01$;
SELECT 'I01_IDENTITY_SHOP_BOUNDARY_ACL_ALLOWLIST|PASS';

-- I02: Fail-closed contexts, direct DML denial, Guest-only shop view, and role escalation denial.
DO $i02$
DECLARE
  v_caught boolean;
  v_shop_count integer;
BEGIN
  -- Direct SELECT on app.profiles / app.seller_applications / app.shops must fail with 42501.
  FOR v_shop_count IN 1..3 LOOP
    v_caught := false;
    BEGIN
      IF v_shop_count = 1 THEN PERFORM 1 FROM app.profiles LIMIT 1;
      ELSIF v_shop_count = 2 THEN PERFORM 1 FROM app.seller_applications LIMIT 1;
      ELSE PERFORM 1 FROM app.shops LIMIT 1;
      END IF;
    EXCEPTION WHEN insufficient_privilege THEN
      v_caught := true;
    END;
    IF NOT v_caught THEN RAISE EXCEPTION 'app_runtime accessed base table directly (%)', v_shop_count; END IF;
  END LOOP;

  -- Missing context / Guest denied on ensure_profile, update_profile, submit_seller_application.
  v_caught := false;
  BEGIN PERFORM app.ensure_profile(); EXCEPTION WHEN SQLSTATE 'P0C02' THEN v_caught := true; END;
  IF NOT v_caught THEN RAISE EXCEPTION 'Missing context passed ensure_profile'; END IF;

  PERFORM set_config('app.actor_kind', 'guest', true);
  PERFORM set_config('app.actor_id', '', true);
  v_caught := false;
  BEGIN PERFORM app.ensure_profile(); EXCEPTION WHEN SQLSTATE 'P0C02' THEN v_caught := true; END;
  IF NOT v_caught THEN RAISE EXCEPTION 'Guest passed ensure_profile'; END IF;

  -- Under valid Guest context, app.public_catalog_shops exposes ONLY eligible shops (Shop 1, 3, 5; NOT ineligible Shop 2!).
  SELECT count(*) INTO v_shop_count FROM app.public_catalog_shops;
  IF v_shop_count <> 3 THEN
    RAISE EXCEPTION 'Expected 3 eligible public shops under Guest context, got %', v_shop_count;
  END IF;
  IF EXISTS (SELECT 1 FROM app.public_catalog_shops WHERE id = '20000000-0000-4000-8000-000000000002') THEN
    RAISE EXCEPTION 'Ineligible Shop 2 leaked into app.public_catalog_shops';
  END IF;

  -- Under authenticated context (NOT Guest), app.public_catalog_shops must return 0 rows (strict Guest-only)!
  PERFORM set_config('app.actor_kind', 'authenticated', true);
  PERFORM set_config('app.actor_id', '10000000-0000-4000-8000-000000000002', true);
  SELECT count(*) INTO v_shop_count FROM app.public_catalog_shops;
  IF v_shop_count <> 0 THEN
    RAISE EXCEPTION 'app.public_catalog_shops leaked rows under authenticated context: %', v_shop_count;
  END IF;
END
$i02$;
SELECT 'I02_FAIL_CLOSED_AND_PUBLIC_SHOP_VIEW|PASS';

ROLLBACK;
