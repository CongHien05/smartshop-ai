-- Sprint 9 (005-seller-catalog-storage) SQL RLS, ACL, trigger & 32-function allowlist verification.
-- Run as the real login role app_runtime against smartshop_catalog_test (14 migrations).
\set ON_ERROR_STOP on
\pset pager off

BEGIN;

-- S01: Verify exact cumulative schema/RLS/ACL/allowlist/trigger invariants after migration #14.
DO $s01$
DECLARE
  expected_allowlist constant text[] := ARRAY[
    'app.admin_has_access()',
    'app.advance_seller_order(uuid,text)',
    'app.assert_seller_product_owner(uuid)',
    'app.cancel_buyer_order(uuid)',
    'app.cart_has_buyer_access()',
    'app.create_address(text,text,text)',
    'app.create_seller_product(uuid,text,bigint,text,jsonb)',
    'app.ensure_profile()',
    'app.finalize_checkout(uuid,uuid[],uuid,text,text,uuid,jsonb)',
    'app.hide_content(text,uuid,uuid)',
    'app.list_admin_orders(text,uuid,integer,timestamp with time zone,uuid)',
    'app.list_admin_seller_applications(text,integer,timestamp with time zone,uuid)',
    'app.list_admin_users(integer,timestamp with time zone,uuid)',
    'app.list_buyer_orders(text,integer,timestamp with time zone,uuid)',
    'app.list_own_addresses(integer,timestamp with time zone,uuid)',
    'app.list_seller_orders(text,integer,timestamp with time zone,uuid)',
    'app.list_seller_products(text,integer,timestamp with time zone,uuid)',
    'app.quote_checkout(uuid[],uuid,text)',
    'app.read_buyer_order(uuid)',
    'app.read_checkout_result(uuid)',
    'app.read_own_cart()',
    'app.read_seller_order(uuid)',
    'app.register_checkout(uuid,bytea,smallint)',
    'app.resolve_public_product_image_path(uuid,uuid)',
    'app.resolve_seller_product_image_path(uuid,uuid)',
    'app.review_seller_application(uuid,text,uuid)',
    'app.seller_has_shop_access()',
    'app.set_cart_quantity(uuid,integer)',
    'app.submit_seller_application()',
    'app.update_address(uuid,jsonb)',
    'app.update_profile(text)',
    'app.update_seller_product(uuid,jsonb,jsonb)'
  ];
  actual_allowlist text[];
  actual_writer_barriers text[];
  runtime_barriers integer;
  bad_fn_count integer;
  unsafe_defacl integer;
BEGIN
  IF current_user <> 'app_runtime' THEN
    RAISE EXCEPTION 'seller_catalog_rls_test.sql must run as app_runtime, got %', current_user;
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
  IF actual_writer_barriers IS DISTINCT FROM ARRAY['video_products'] THEN
    RAISE EXCEPTION 'Unexpected app_writer barriers: %', actual_writer_barriers;
  END IF;

  -- Exact 32-function app_runtime EXECUTE allowlist.
  SELECT array_agg(p.oid::regprocedure::text ORDER BY p.oid::regprocedure::text COLLATE "C")
  INTO actual_allowlist
  FROM pg_proc p
  WHERE p.pronamespace = 'app'::regnamespace
    AND has_function_privilege('app_runtime', p.oid, 'EXECUTE');
  IF actual_allowlist IS DISTINCT FROM expected_allowlist THEN
    RAISE EXCEPTION 'Unexpected app_runtime allowlist: %', actual_allowlist;
  END IF;

  -- Every allowlisted function must be SECURITY DEFINER owned by app_writer (or app_catalog_reader
  -- for resolve_public_product_image_path) with pinned search_path & row_security=on.
  SELECT count(*) INTO bad_fn_count
  FROM pg_proc p
  WHERE p.pronamespace = 'app'::regnamespace
    AND p.oid::regprocedure::text = ANY(expected_allowlist)
    AND (
      (p.oid::regprocedure::text = 'app.resolve_public_product_image_path(uuid,uuid)' AND p.proowner <> 'app_catalog_reader'::regrole)
      OR (p.oid::regprocedure::text <> 'app.resolve_public_product_image_path(uuid,uuid)' AND p.proowner <> 'app_writer'::regrole)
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

  -- Least-privilege checks on app.products & app.product_images.
  IF has_table_privilege('app_writer', 'app.products', 'DELETE, TRUNCATE')
     OR has_column_privilege('app_writer', 'app.products', 'shop_id', 'UPDATE')
     OR has_column_privilege('app_writer', 'app.products', 'id', 'UPDATE')
     OR has_column_privilege('app_writer', 'app.products', 'created_at', 'UPDATE')
     OR has_table_privilege('app_runtime', 'app.products', 'SELECT, INSERT, UPDATE, DELETE')
     OR has_table_privilege('app_runtime', 'app.product_images', 'SELECT, INSERT, UPDATE, DELETE')
     OR has_schema_privilege('app_writer', 'app', 'CREATE')
     OR has_schema_privilege('app_catalog_reader', 'app', 'CREATE') THEN
    RAISE EXCEPTION 'Seller catalog least-privilege ACL violation detected';
  END IF;

  -- Moderation trigger must exist on app.products.
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger t
    WHERE t.tgrelid = 'app.products'::regclass
      AND t.tgname = 'products_protect_moderation_hidden_at_trg'
      AND NOT t.tgisinternal
  ) THEN
    RAISE EXCEPTION 'Missing moderation_hidden_at protection trigger';
  END IF;

  SELECT count(*) INTO unsafe_defacl
  FROM pg_default_acl d, aclexplode(d.defaclacl) a
  WHERE d.defaclrole IN ('app_writer'::regrole, 'app_role_reader'::regrole, 'app_catalog_reader'::regrole)
    AND (a.grantee = 0 OR a.grantee IN ('anon'::regrole, 'authenticated'::regrole, 'service_role'::regrole, 'app_runtime'::regrole));
  IF unsafe_defacl <> 0 THEN
    RAISE EXCEPTION 'Unsafe default ACL grants found: %', unsafe_defacl;
  END IF;
END
$s01$;
SELECT 'S01_SELLER_CATALOG_BOUNDARY_ACL_ALLOWLIST|PASS';

-- S02: Fail-closed contexts, Guest-only public image resolver, and Seller-only denials.
DO $s02$
DECLARE
  v_caught boolean;
  v_path text;
BEGIN
  -- Missing / Guest / Customer / Admin denied on Seller product routines.
  v_caught := false;
  BEGIN PERFORM app.list_seller_products(NULL, 20, NULL, NULL); EXCEPTION WHEN SQLSTATE 'P0C02' THEN v_caught := true; END;
  IF NOT v_caught THEN RAISE EXCEPTION 'Missing context passed list_seller_products'; END IF;

  PERFORM set_config('app.actor_kind', 'guest', true);
  PERFORM set_config('app.actor_id', '', true);
  -- Public image resolver returns path ONLY for public active product(1), NULL for hidden(5) & moderated(6)!
  SELECT app.resolve_public_product_image_path(
    '40000000-0000-4000-8000-000000000001',
    '50000000-0000-4000-8000-000000000001'
  ) INTO v_path;
  IF v_path IS DISTINCT FROM 'fixture-private-path/01' THEN
    RAISE EXCEPTION 'Public image resolver failed on active product(1): %', v_path;
  END IF;

  SELECT app.resolve_public_product_image_path(
    '40000000-0000-4000-8000-000000000005',
    '50000000-0000-4000-8000-000000000005'
  ) INTO v_path;
  IF v_path IS NOT NULL THEN
    RAISE EXCEPTION 'Public image resolver leaked hidden product(5) path!';
  END IF;

  SELECT app.resolve_public_product_image_path(
    '40000000-0000-4000-8000-000000000006',
    '50000000-0000-4000-8000-000000000006'
  ) INTO v_path;
  IF v_path IS NOT NULL THEN
    RAISE EXCEPTION 'Public image resolver leaked moderated product(6) path!';
  END IF;

  -- Under authenticated context, public image resolver MUST return NULL (strict Guest-only)!
  PERFORM set_config('app.actor_kind', 'authenticated', true);
  PERFORM set_config('app.actor_id', '10000000-0000-4000-8000-000000000002', true);
  SELECT app.resolve_public_product_image_path(
    '40000000-0000-4000-8000-000000000001',
    '50000000-0000-4000-8000-000000000001'
  ) INTO v_path;
  IF v_path IS NOT NULL THEN
    RAISE EXCEPTION 'Public image resolver leaked path under authenticated context!';
  END IF;

  -- Buyer B denied Seller product list.
  v_caught := false;
  BEGIN PERFORM app.list_seller_products(NULL, 20, NULL, NULL); EXCEPTION WHEN SQLSTATE 'P0C02' THEN v_caught := true; END;
  IF NOT v_caught THEN RAISE EXCEPTION 'Buyer B passed list_seller_products'; END IF;
END
$s02$;
SELECT 'S02_FAIL_CLOSED_AND_IMAGE_RESOLVER|PASS';

ROLLBACK;
