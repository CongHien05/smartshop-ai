-- Sprint 8 (004-admin-governance) SQL RLS, ACL, app_role_reader & 26-function allowlist verification.
-- Run as the real login role app_runtime against smartshop_catalog_test (13 migrations).
\set ON_ERROR_STOP on
\pset pager off

BEGIN;

-- G01: Verify exact cumulative schema/RLS/ACL/allowlist/role invariants after migration #13.
DO $g01$
DECLARE
  expected_allowlist constant text[] := ARRAY[
    'app.admin_has_access()',
    'app.advance_seller_order(uuid,text)',
    'app.cancel_buyer_order(uuid)',
    'app.cart_has_buyer_access()',
    'app.create_address(text,text,text)',
    'app.ensure_profile()',
    'app.finalize_checkout(uuid,uuid[],uuid,text,text,uuid,jsonb)',
    'app.hide_content(text,uuid,uuid)',
    'app.list_admin_orders(text,uuid,integer,timestamp with time zone,uuid)',
    'app.list_admin_seller_applications(text,integer,timestamp with time zone,uuid)',
    'app.list_admin_users(integer,timestamp with time zone,uuid)',
    'app.list_buyer_orders(text,integer,timestamp with time zone,uuid)',
    'app.list_own_addresses(integer,timestamp with time zone,uuid)',
    'app.list_seller_orders(text,integer,timestamp with time zone,uuid)',
    'app.quote_checkout(uuid[],uuid,text)',
    'app.read_buyer_order(uuid)',
    'app.read_checkout_result(uuid)',
    'app.read_own_cart()',
    'app.read_seller_order(uuid)',
    'app.register_checkout(uuid,bytea,smallint)',
    'app.review_seller_application(uuid,text,uuid)',
    'app.seller_has_shop_access()',
    'app.set_cart_quantity(uuid,integer)',
    'app.submit_seller_application()',
    'app.update_address(uuid,jsonb)',
    'app.update_profile(text)'
  ];
  expected_writer_barriers constant text[] := ARRAY['video_products'];
  actual_allowlist text[];
  actual_writer_barriers text[];
  runtime_barriers integer;
  bad_fn_count integer;
  invoker_helpers integer;
  unsafe_defacl integer;
BEGIN
  IF current_user <> 'app_runtime' THEN
    RAISE EXCEPTION 'admin_governance_rls_test.sql must run as app_runtime, got %', current_user;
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

  -- Exact 1 restrictive barrier remains for app_writer (video_products).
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

  -- app_role_reader must be NOLOGIN, NOSUPERUSER, NOBYPASSRLS, owning ZERO tables.
  IF NOT EXISTS (
    SELECT 1 FROM pg_roles
    WHERE rolname = 'app_role_reader'
      AND NOT rolcanlogin AND NOT rolsuper AND NOT rolbypassrls
      AND NOT rolcreaterole AND NOT rolcreatedb AND NOT rolreplication
  ) OR EXISTS (
    SELECT 1 FROM pg_class
    WHERE relnamespace = 'app'::regnamespace AND relkind = 'r'
      AND relowner = 'app_role_reader'::regrole
  ) THEN
    RAISE EXCEPTION 'app_role_reader role invariants violated';
  END IF;

  -- Exact 26-function app_runtime EXECUTE allowlist.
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

  -- Sealed internal helpers: 3 app_writer SECURITY INVOKER + 1 app_role_reader SECURITY DEFINER.
  SELECT count(*) INTO invoker_helpers
  FROM pg_proc p
  WHERE p.pronamespace = 'app'::regnamespace
    AND p.oid::regprocedure::text IN (
      'app.cart_writer_buyer_id()',
      'app.seller_writer_shop_id()',
      'app.admin_writer_actor_id()'
    )
    AND p.proowner = 'app_writer'::regrole
    AND NOT p.prosecdef
    AND NOT has_function_privilege('app_runtime', p.oid, 'EXECUTE')
    AND NOT has_function_privilege('public', p.oid, 'EXECUTE');
  IF invoker_helpers <> 3 THEN
    RAISE EXCEPTION 'Expected 3 sealed SECURITY INVOKER helpers, got %', invoker_helpers;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p
    WHERE p.pronamespace = 'app'::regnamespace
      AND p.oid::regprocedure::text = 'app.is_authenticated_admin()'
      AND p.proowner = 'app_role_reader'::regrole
      AND p.prosecdef
      AND 'search_path=pg_catalog, pg_temp' = ANY(coalesce(p.proconfig, ARRAY[]::text[]))
      AND 'row_security=on' = ANY(coalesce(p.proconfig, ARRAY[]::text[]))
      AND has_function_privilege('app_writer', p.oid, 'EXECUTE')
      AND NOT has_function_privilege('app_runtime', p.oid, 'EXECUTE')
      AND NOT has_function_privilege('public', p.oid, 'EXECUTE')
  ) THEN
    RAISE EXCEPTION 'app.is_authenticated_admin() helper invariants violated';
  END IF;

  -- Exact 15-column app_runtime SELECT allowlist (unchanged!).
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

  -- audit_logs MUST be INSERT-only for app_writer (no SELECT/UPDATE/DELETE) and zero privileges for app_runtime.
  IF has_table_privilege('app_writer', 'app.audit_logs', 'SELECT, UPDATE, DELETE, TRUNCATE')
     OR has_any_column_privilege('app_writer', 'app.audit_logs', 'SELECT, UPDATE')
     OR has_table_privilege('app_runtime', 'app.audit_logs', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE')
     OR has_column_privilege('app_writer', 'app.videos', 'storage_path', 'SELECT')
     OR has_table_privilege('app_writer', 'app.videos', 'INSERT, DELETE')
     OR has_column_privilege('app_writer', 'app.seller_applications', 'customer_id', 'UPDATE')
     OR has_table_privilege('app_writer', 'app.seller_applications', 'DELETE')
     OR has_schema_privilege('app_writer', 'app', 'CREATE')
     OR has_schema_privilege('app_role_reader', 'app', 'CREATE') THEN
    RAISE EXCEPTION 'Admin least-privilege ACL violation detected';
  END IF;

  -- Default privileges for app_writer & app_role_reader remain locked.
  SELECT count(*) INTO unsafe_defacl
  FROM pg_default_acl d, aclexplode(d.defaclacl) a
  WHERE d.defaclrole IN ('app_writer'::regrole, 'app_role_reader'::regrole)
    AND (a.grantee = 0 OR a.grantee IN ('anon'::regrole, 'authenticated'::regrole, 'service_role'::regrole, 'app_runtime'::regrole));
  IF unsafe_defacl <> 0 THEN
    RAISE EXCEPTION 'Unsafe default ACL grants found: %', unsafe_defacl;
  END IF;
END
$g01$;
SELECT 'G01_ADMIN_BOUNDARY_ACL_ALLOWLIST|PASS';

-- G02: Fail-closed contexts, non-Admin denials, internal helper denials, and Admin access verification.
DO $g02$
DECLARE
  v_caught boolean;
  v_allowed boolean;
BEGIN
  -- Direct call to internal helpers must fail with 42501.
  v_caught := false;
  BEGIN PERFORM app.is_authenticated_admin(); EXCEPTION WHEN insufficient_privilege THEN v_caught := true; END;
  IF NOT v_caught THEN RAISE EXCEPTION 'app_runtime executed app.is_authenticated_admin()'; END IF;

  v_caught := false;
  BEGIN PERFORM app.admin_writer_actor_id(); EXCEPTION WHEN insufficient_privilege THEN v_caught := true; END;
  IF NOT v_caught THEN RAISE EXCEPTION 'app_runtime executed app.admin_writer_actor_id()'; END IF;

  -- Direct SELECT on audit_logs / videos must fail with 42501.
  v_caught := false;
  BEGIN PERFORM 1 FROM app.audit_logs LIMIT 1; EXCEPTION WHEN insufficient_privilege THEN v_caught := true; END;
  IF NOT v_caught THEN RAISE EXCEPTION 'app_runtime selected app.audit_logs directly'; END IF;

  -- Missing / Guest / Customer / Seller contexts fail closed on admin_has_access and list_admin_users.
  SELECT app.admin_has_access() INTO v_allowed;
  IF v_allowed IS DISTINCT FROM false THEN RAISE EXCEPTION 'Missing context passed admin_has_access'; END IF;

  PERFORM set_config('app.actor_kind', 'authenticated', true);
  PERFORM set_config('app.actor_id', '10000000-0000-4000-8000-000000000002', true); -- Buyer B
  SELECT app.admin_has_access() INTO v_allowed;
  IF v_allowed IS DISTINCT FROM false THEN RAISE EXCEPTION 'Buyer B passed admin_has_access'; END IF;

  PERFORM set_config('app.actor_id', '10000000-0000-4000-8000-000000000001', true); -- Seller A
  SELECT app.admin_has_access() INTO v_allowed;
  IF v_allowed IS DISTINCT FROM false THEN RAISE EXCEPTION 'Seller A passed admin_has_access'; END IF;

  v_caught := false;
  BEGIN PERFORM app.list_admin_users(20, NULL, NULL); EXCEPTION WHEN SQLSTATE 'P0C02' THEN v_caught := true; END;
  IF NOT v_caught THEN RAISE EXCEPTION 'Seller A was not denied list_admin_users'; END IF;

  -- Admin context passes admin_has_access and non-recursive list_admin_users!
  PERFORM set_config('app.actor_id', '30000000-0000-4000-8000-000000000001', true);
  SELECT app.admin_has_access() INTO v_allowed;
  IF v_allowed IS DISTINCT FROM true THEN RAISE EXCEPTION 'Admin failed admin_has_access'; END IF;
  PERFORM app.list_admin_users(5, NULL, NULL);
END
$g02$;
SELECT 'G02_FAIL_CLOSED_AND_NON_RECURSIVE_ADMIN_CHECK|PASS';

ROLLBACK;
