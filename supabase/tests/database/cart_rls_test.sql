-- Sprint 6A production Cart RLS verification suite under real app_runtime login.
-- Run with: psql -X -w -v ON_ERROR_STOP=1 against loopback DB smartshop_catalog_test
-- as real login app_runtime (after all 8 migrations + data-only cart_access_fixture.sql).
\set ON_ERROR_STOP on

-- =============================================================================
-- 1. Verify runtime identity, barriers, least-privilege ACLs, allowlist, and
--    default privileges (read-only transaction).
-- =============================================================================
BEGIN READ ONLY;
SET LOCAL search_path = pg_catalog;

DO $verify_boundary$
DECLARE
  runtime_select_cols text[];
  expected_runtime_cols constant text[] := ARRAY[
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
    'public_catalog_products.shop_id'
  ];
  callable_fns text[];
  expected_callable_fns constant text[] := ARRAY[
    'app.cart_has_buyer_access()',
    'app.read_own_cart()',
    'app.set_cart_quantity(uuid,integer)'
  ];
  writer_barrier_tables text[];
  expected_writer_barriers constant text[] := ARRAY[
    'addresses', 'audit_logs', 'checkout_requests', 'order_items', 'orders',
    'profiles', 'seller_applications', 'video_products', 'videos'
  ];
  runtime_barrier_count integer;
  writer_default_acl_count integer;
  owner_default_acl_count integer;
BEGIN
  IF current_database() <> 'smartshop_catalog_test'
     OR inet_server_addr() IS DISTINCT FROM '127.0.0.1'::inet THEN
    RAISE EXCEPTION 'Sprint 6A runtime tests require dedicated loopback DB smartshop_catalog_test';
  END IF;

  IF session_user <> 'app_runtime' OR current_user <> 'app_runtime'
     OR current_setting('row_security') <> 'on' THEN
    RAISE EXCEPTION 'Must run as real app_runtime login with row_security=on';
  END IF;

  -- Confirm NO fixture roles or fixture policies exist.
  IF EXISTS (
       SELECT 1 FROM pg_roles
       WHERE rolname IN ('catalog_test_reader', 'cart_local_executor')
     )
     OR EXISTS (
       SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
       WHERE c.relnamespace = 'app'::regnamespace
         AND (p.polname LIKE 'cart_local_%' OR p.polname LIKE 'catalog_fixture_%')
     ) THEN
    RAISE EXCEPTION 'Fixture role or fixture policy leaked into production RLS test DB';
  END IF;

  -- Confirm app_runtime & app_writer role attributes and zero forbidden memberships.
  IF EXISTS (
       SELECT 1 FROM pg_roles
       WHERE rolname IN ('app_runtime', 'app_writer', 'app_catalog_reader')
         AND (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication)
     )
     OR pg_has_role('app_runtime', 'app_owner', 'MEMBER')
     OR pg_has_role('app_runtime', 'app_writer', 'MEMBER')
     OR pg_has_role('app_runtime', 'app_catalog_reader', 'MEMBER')
     OR pg_has_role('app_writer', 'app_owner', 'MEMBER')
     OR has_schema_privilege('app_runtime', 'app', 'CREATE')
     OR has_schema_privilege('app_writer', 'app', 'CREATE')
     OR has_schema_privilege('app_catalog_reader', 'app', 'CREATE') THEN
    RAISE EXCEPTION 'Unsafe role attributes, membership, or schema CREATE privilege';
  END IF;

  -- Confirm app_runtime column SELECT allowlist is unchanged (no direct products/user_roles/carts).
  SELECT array_agg(c.relname || '.' || a.attname ORDER BY (c.relname || '.' || a.attname) COLLATE "C")
  INTO runtime_select_cols
  FROM pg_class c
  JOIN pg_attribute a ON a.attrelid = c.oid
  WHERE c.relnamespace = 'app'::regnamespace
    AND c.relkind IN ('r', 'v')
    AND a.attnum > 0 AND NOT a.attisdropped
    AND has_column_privilege('app_runtime', c.oid, a.attnum, 'SELECT');

  IF runtime_select_cols IS DISTINCT FROM expected_runtime_cols THEN
    RAISE EXCEPTION 'app_runtime SELECT columns drifted: %', runtime_select_cols;
  END IF;

  -- Confirm app_runtime has ZERO write privileges on all app tables/views.
  IF EXISTS (
    SELECT 1 FROM pg_class c
    WHERE c.relnamespace = 'app'::regnamespace AND c.relkind IN ('r', 'v')
      AND (has_table_privilege('app_runtime', c.oid, 'INSERT, UPDATE, DELETE, TRUNCATE, TRIGGER, REFERENCES')
        OR has_any_column_privilege('app_runtime', c.oid, 'INSERT, UPDATE, REFERENCES'))
  ) THEN
    RAISE EXCEPTION 'app_runtime has unexpected write/reference privileges';
  END IF;

  -- Confirm exact restrictive barrier counts: 15 for app_runtime, 9 non-Cart tables for app_writer.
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

  -- Confirm app_writer has ZERO grants on all 9 non-Cart tables and no disallowed columns on Cart tables.
  IF EXISTS (
       SELECT 1 FROM pg_class c
       WHERE c.relnamespace = 'app'::regnamespace AND c.relname = ANY(expected_writer_barriers)
         AND (has_table_privilege('app_writer', c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
           OR has_any_column_privilege('app_writer', c.oid, 'SELECT, INSERT, UPDATE, REFERENCES'))
     )
     OR has_table_privilege('app_writer', 'app.carts', 'DELETE, TRUNCATE')
     OR has_column_privilege('app_writer', 'app.carts', 'customer_id', 'UPDATE')
     OR has_column_privilege('app_writer', 'app.cart_items', 'cart_id', 'UPDATE')
     OR has_column_privilege('app_writer', 'app.cart_items', 'product_id', 'UPDATE')
     OR has_column_privilege('app_writer', 'app.product_images', 'storage_path', 'SELECT')
     OR has_column_privilege('app_writer', 'app.products', 'description', 'SELECT')
     OR has_column_privilege('app_writer', 'app.products', 'attributes', 'SELECT')
     OR has_table_privilege('app_writer', 'app.products', 'INSERT, UPDATE, DELETE')
     OR has_table_privilege('app_writer', 'app.user_roles', 'INSERT, UPDATE, DELETE') THEN
    RAISE EXCEPTION 'app_writer privileges exceed least-privilege Cart design';
  END IF;

  -- Confirm exact EXECUTE allowlist for app_runtime and SECURITY DEFINER hardening.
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
        AND p.proname IN ('cart_has_buyer_access', 'read_own_cart', 'set_cart_quantity')
        AND p.proowner = 'app_writer'::regrole
        AND p.prosecdef = true
        AND p.proconfig @> ARRAY['search_path=pg_catalog, pg_temp', 'row_security=on']) <> 3 THEN
    RAISE EXCEPTION 'Allowlisted Cart routines missing expected owner, SECURITY DEFINER, search_path, or row_security';
  END IF;

  -- Confirm internal helper is SECURITY INVOKER and uncallable by runtime/PUBLIC/API roles.
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p
    WHERE p.pronamespace = 'app'::regnamespace
      AND p.proname = 'cart_writer_buyer_id'
      AND p.proowner = 'app_writer'::regrole
      AND p.prosecdef = false
      AND p.proconfig @> ARRAY['search_path=pg_catalog, pg_temp', 'row_security=on']
  ) THEN
    RAISE EXCEPTION 'Internal helper cart_writer_buyer_id metadata mismatch';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_proc p
    CROSS JOIN unnest(ARRAY['public', 'anon', 'authenticated', 'service_role', 'app_catalog_reader']) AS r(role_name)
    WHERE p.pronamespace = 'app'::regnamespace
      AND has_function_privilege(r.role_name, p.oid, 'EXECUTE')
  ) THEN
    RAISE EXCEPTION 'PUBLIC or unauthorized role has EXECUTE on app.* function';
  END IF;

  -- Confirm Data API roles still have ZERO access on schema app or its tables/views.
  IF EXISTS (
    SELECT 1 FROM unnest(ARRAY['anon', 'authenticated', 'service_role']) AS api(role_name)
    WHERE has_schema_privilege(api.role_name, 'app', 'USAGE, CREATE')
       OR EXISTS (
         SELECT 1 FROM pg_class c
         WHERE c.relnamespace = 'app'::regnamespace AND c.relkind IN ('r', 'v')
           AND has_any_column_privilege(api.role_name, c.oid, 'SELECT, INSERT, UPDATE')
       )
  ) THEN
    RAISE EXCEPTION 'Data API role has unexpected access to schema app';
  END IF;

  -- Confirm pg_default_acl explicitly revokes built-in PUBLIC EXECUTE on FUNCTIONS
  -- for both app_owner and app_writer, and grants nothing to API/runtime roles on any object type.
  SELECT count(*)::integer INTO owner_default_acl_count
  FROM pg_default_acl
  WHERE defaclrole = 'app_owner'::regrole
    AND defaclnamespace = 0
    AND defaclobjtype = 'f'
    AND NOT EXISTS (
      SELECT 1 FROM unnest(coalesce(defaclacl, ARRAY[]::aclitem[])) AS item
      WHERE item::text LIKE '=%'
         OR item::text LIKE 'anon=%'
         OR item::text LIKE 'authenticated=%'
         OR item::text LIKE 'service_role=%'
         OR item::text LIKE 'app_runtime=%'
    );

  SELECT count(*)::integer INTO writer_default_acl_count
  FROM pg_default_acl
  WHERE defaclrole = 'app_writer'::regrole
    AND defaclnamespace = 0
    AND defaclobjtype = 'f'
    AND NOT EXISTS (
      SELECT 1 FROM unnest(coalesce(defaclacl, ARRAY[]::aclitem[])) AS item
      WHERE item::text LIKE '=%'
         OR item::text LIKE 'anon=%'
         OR item::text LIKE 'authenticated=%'
         OR item::text LIKE 'service_role=%'
         OR item::text LIKE 'app_runtime=%'
    );

  IF owner_default_acl_count <> 1 OR writer_default_acl_count <> 1
     OR EXISTS (
       SELECT 1 FROM pg_default_acl
       WHERE defaclrole IN ('app_owner'::regrole, 'app_writer'::regrole)
         AND EXISTS (
           SELECT 1 FROM unnest(coalesce(defaclacl, ARRAY[]::aclitem[])) AS item
           WHERE item::text LIKE '=%'
              OR item::text LIKE 'anon=%'
              OR item::text LIKE 'authenticated=%'
              OR item::text LIKE 'service_role=%'
              OR item::text LIKE 'app_runtime=%'
         )
     ) THEN
    RAISE EXCEPTION 'Missing or unsafe default privileges: owner_f=%, writer_f=%', owner_default_acl_count, writer_default_acl_count;
  END IF;
END
$verify_boundary$;

SELECT 'T01_BOUNDARY_ACL_ALLOWLIST_DEFAULT_PRIVS' AS test_case, 'PASS' AS status;
ROLLBACK;

-- =============================================================================
-- 2. Verify fail-closed context handling (missing, guest, malformed, nil, spoofed)
-- =============================================================================
BEGIN;
SET LOCAL search_path = pg_catalog;

DO $verify_fail_closed$
DECLARE
  ctx record;
BEGIN
  -- Calling without setting any context must fail closed.
  IF app.cart_has_buyer_access() IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Expected cart_has_buyer_access()=false with empty context';
  END IF;
  BEGIN
    PERFORM app.read_own_cart();
    RAISE EXCEPTION 'Expected P0C02 with empty context';
  EXCEPTION WHEN SQLSTATE 'P0C02' THEN NULL;
  END;

  FOR ctx IN
    SELECT * FROM (VALUES
      ('guest empty', 'guest', ''),
      ('guest with buyerA UUID', 'guest', '10000000-0000-4000-8000-000000000001'),
      ('authenticated empty', 'authenticated', ''),
      ('authenticated invalid uuid', 'authenticated', 'not-a-uuid'),
      ('authenticated nil uuid', 'authenticated', '00000000-0000-4000-8000-000000000000'),
      ('authenticated true nil uuid', 'authenticated', '00000000-0000-0000-0000-000000000000'),
      ('authenticated uppercase uuid', 'authenticated', '10000000-0000-4000-8000-000000000001'::text),
      ('spoofed admin kind', 'admin', '10000000-0000-4000-8000-000000000001'),
      ('admin account', 'authenticated', '30000000-0000-4000-8000-000000000001'),
      ('roleless account', 'authenticated', '30000000-0000-4000-8000-000000000002')
    ) AS cases(label, kind, actor_id)
  LOOP
    -- Skip valid lowercase buyerA UUID row; test uppercase specifically below.
    IF ctx.label = 'authenticated uppercase uuid' THEN
      PERFORM set_config('app.actor_kind', 'authenticated', true);
      PERFORM set_config('app.actor_id', '10000000-0000-4000-8000-00000000000A', true);
    ELSE
      PERFORM set_config('app.actor_kind', ctx.kind, true);
      PERFORM set_config('app.actor_id', ctx.actor_id, true);
    END IF;

    IF app.cart_has_buyer_access() IS DISTINCT FROM false THEN
      RAISE EXCEPTION 'Expected cart_has_buyer_access()=false for %', ctx.label;
    END IF;

    BEGIN
      PERFORM app.read_own_cart();
      RAISE EXCEPTION 'Expected P0C02 on read_own_cart for %', ctx.label;
    EXCEPTION WHEN SQLSTATE 'P0C02' THEN NULL;
    END;

    BEGIN
      PERFORM app.set_cart_quantity('40000000-0000-4000-8000-000000000001'::uuid, 1);
      RAISE EXCEPTION 'Expected P0C02 on set_cart_quantity for %', ctx.label;
    EXCEPTION WHEN SQLSTATE 'P0C02' THEN NULL;
    END;
  END LOOP;
END
$verify_fail_closed$;

SELECT 'T02_FAIL_CLOSED_CONTEXTS_GUEST_ADMIN_ROLELESS' AS test_case, 'PASS' AS status;
ROLLBACK;

-- =============================================================================
-- 3. Verify Role Escalation, Unauthorized EXECUTE, Direct DML Denied, and
--    Public Catalog Regression under app_runtime
-- =============================================================================
BEGIN;
SET LOCAL search_path = pg_catalog;

DO $verify_escalation$
DECLARE
  stmt text;
  pub_cats integer;
  pub_prods integer;
  auth_cats integer;
  auth_prods integer;
BEGIN
  PERFORM set_config('app.actor_kind', 'authenticated', true);
  PERFORM set_config('app.actor_id', '10000000-0000-4000-8000-000000000001', true);

  FOR stmt IN
    SELECT unnest(ARRAY[
      'SET LOCAL ROLE app_writer',
      'SET LOCAL ROLE app_owner',
      'SET LOCAL ROLE app_catalog_reader',
      'SELECT app.cart_writer_buyer_id()',
      'SELECT * FROM app.user_roles',
      'SELECT * FROM app.carts',
      'SELECT * FROM app.cart_items',
      'SELECT * FROM app.products',
      'SELECT * FROM app.shops',
      'SELECT * FROM app.product_images',
      'SELECT * FROM app.orders',
      'SELECT * FROM app.addresses',
      'SELECT * FROM app.audit_logs',
      'INSERT INTO app.carts(customer_id) VALUES (''10000000-0000-4000-8000-000000000001'')',
      'DELETE FROM app.cart_items',
      'UPDATE app.products SET stock_quantity = 999'
    ])
  LOOP
    BEGIN
      EXECUTE stmt;
      RAISE EXCEPTION 'Expected 42501 for: %', stmt;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
  END LOOP;

  -- Authenticated context must NOT see Guest-only public catalog projections.
  SELECT count(*)::integer INTO auth_cats FROM app.categories;
  SELECT count(*)::integer INTO auth_prods FROM app.public_catalog_products;
  IF auth_cats <> 0 OR auth_prods <> 0 THEN
    RAISE EXCEPTION 'Guest catalog leaked to authenticated context: cats=%, prods=%', auth_cats, auth_prods;
  END IF;

  -- Guest context regression check: Public Catalog still works identically.
  PERFORM set_config('app.actor_kind', 'guest', true);
  PERFORM set_config('app.actor_id', '', true);
  SELECT count(*)::integer INTO pub_cats FROM app.categories;
  SELECT count(*)::integer INTO pub_prods FROM app.public_catalog_products;
  IF pub_cats <> 3 OR pub_prods <> 4 THEN
    RAISE EXCEPTION 'Public catalog regression failed: cats=%, prods=%', pub_cats, pub_prods;
  END IF;
END
$verify_escalation$;

SELECT 'T03_ESCALATION_DENIED_AND_PUBLIC_CATALOG_REGRESSION' AS test_case, 'PASS' AS status;
ROLLBACK;

-- =============================================================================
-- 4. Verify GET /cart, PUT /cart, Buyer A/B Isolation, Multi-Seller Cart,
--    Idempotency, Hidden/Draft/Moderated Rejection, Zero-Stock & Bigint Max
-- =============================================================================
BEGIN;
SET LOCAL search_path = pg_catalog;

DO $verify_cart_flows$
DECLARE
  buyer_a constant text := '10000000-0000-4000-8000-000000000001';
  buyer_b constant text := '10000000-0000-4000-8000-000000000002';
  cart_a jsonb;
  cart_a_after jsonb;
  cart_b jsonb;
  line_3_first jsonb;
  line_3_second jsonb;
  line_3_replay jsonb;
  line_2 jsonb;
  line_5 jsonb;
  bad_product uuid;
  bad_products constant uuid[] := ARRAY[
    '40000000-0000-4000-8000-000000000004'::uuid, -- draft
    '40000000-0000-4000-8000-000000000005'::uuid, -- hidden (already in Buyer A cart!)
    '40000000-0000-4000-8000-000000000006'::uuid, -- moderated
    '40000000-0000-4000-8000-000000000007'::uuid, -- non-seller shop
    '40000000-0000-4000-8000-000000000008'::uuid, -- inactive category
    '40000000-0000-4000-8000-000000000009'::uuid, -- no verified image
    '40000000-0000-4000-8000-000000000099'::uuid  -- nonexistent
  ];
BEGIN
  -- Buyer A (Seller A inheriting Buyer access per BR-011) reads own cart.
  PERFORM set_config('app.actor_kind', 'authenticated', true);
  PERFORM set_config('app.actor_id', buyer_a, true);

  IF app.cart_has_buyer_access() IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Expected Seller A to have buyer access';
  END IF;

  cart_a := app.read_own_cart();
  IF jsonb_array_length(cart_a->'items') <> 2 THEN
    RAISE EXCEPTION 'Expected 2 items in Buyer A cart, got %', cart_a;
  END IF;
  IF (cart_a->'items'->0->>'availability') <> 'available'
     OR (cart_a->'items'->0->'product'->>'price_amount') <> '10'
     OR (cart_a->'items'->0->'product'->>'in_stock') <> 'true'
     OR (cart_a->'items'->0->'product'->'thumbnail_url') <> 'null'::jsonb THEN
    RAISE EXCEPTION 'Unexpected public item projection: %', cart_a->'items'->0;
  END IF;

  line_5 := cart_a->'items'->1;
  IF (line_5->>'product_id') <> '40000000-0000-4000-8000-000000000005'
     OR (line_5->>'shop_id') <> '20000000-0000-4000-8000-000000000001'
     OR (line_5->>'availability') <> 'unavailable'
     OR (line_5->'product') <> 'null'::jsonb THEN
    RAISE EXCEPTION 'Unexpected hidden item projection: %', line_5;
  END IF;

  -- Verify no private fields leaked.
  IF position(buyer_a in cart_a::text) > 0 OR position('storage_path' in cart_a::text) > 0 THEN
    RAISE EXCEPTION 'Private field leaked in cart response';
  END IF;

  -- Buyer B isolation: empty cart, and PUT qty=0 on Buyer A's product does not affect Buyer A.
  PERFORM set_config('app.actor_id', buyer_b, true);
  IF app.cart_has_buyer_access() IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Expected Buyer B to have buyer access';
  END IF;
  cart_b := app.read_own_cart();
  IF cart_b IS DISTINCT FROM '{"items":[]}'::jsonb THEN
    RAISE EXCEPTION 'Expected empty cart for Buyer B, got %', cart_b;
  END IF;
  cart_b := app.set_cart_quantity('40000000-0000-4000-8000-000000000001'::uuid, 0);
  IF cart_b IS DISTINCT FROM '{"items":[]}'::jsonb THEN
    RAISE EXCEPTION 'Expected empty cart for Buyer B after qty=0, got %', cart_b;
  END IF;
  -- Buyer B cannot add Buyer A's hidden product.
  BEGIN
    PERFORM app.set_cart_quantity('40000000-0000-4000-8000-000000000005'::uuid, 2);
    RAISE EXCEPTION 'Expected P0C01 for Buyer B adding hidden product';
  EXCEPTION WHEN SQLSTATE 'P0C01' THEN NULL;
  END;

  -- Switch back to Buyer A and verify Buyer A cart untouched.
  PERFORM set_config('app.actor_id', buyer_a, true);
  IF app.read_own_cart() IS DISTINCT FROM cart_a THEN
    RAISE EXCEPTION 'Buyer A cart was modified by Buyer B';
  END IF;

  -- Invalid inputs must raise 22023.
  BEGIN
    PERFORM app.set_cart_quantity('40000000-0000-4000-8000-000000000001'::uuid, -1);
    RAISE EXCEPTION 'Expected 22023 on negative quantity';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM app.set_cart_quantity(NULL, 1);
    RAISE EXCEPTION 'Expected 22023 on NULL product_id';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;

  -- Reject all non-public products (including hidden product already in Buyer A cart).
  FOREACH bad_product IN ARRAY bad_products LOOP
    BEGIN
      PERFORM app.set_cart_quantity(bad_product, 2);
      RAISE EXCEPTION 'Expected P0C01 for unavailable product %', bad_product;
    EXCEPTION WHEN SQLSTATE 'P0C01' THEN NULL;
    END;
  END LOOP;

  -- Buyer A removes hidden product(5) via qty=0.
  cart_a_after := app.set_cart_quantity('40000000-0000-4000-8000-000000000005'::uuid, 0);
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(cart_a_after->'items') AS elem
    WHERE elem->>'product_id' = '40000000-0000-4000-8000-000000000005'
  ) THEN
    RAISE EXCEPTION 'Hidden line was not deleted by qty=0';
  END IF;

  -- Add product(3) (Shop 1) and product(10) (Shop 3) -> multi-seller cart!
  cart_a_after := app.set_cart_quantity('40000000-0000-4000-8000-000000000003'::uuid, 3);
  SELECT elem INTO line_3_first
  FROM jsonb_array_elements(cart_a_after->'items') AS elem
  WHERE elem->>'product_id' = '40000000-0000-4000-8000-000000000003';
  IF (line_3_first->>'quantity')::int <> 3 THEN
    RAISE EXCEPTION 'Expected qty=3 for product(3), got %', line_3_first;
  END IF;

  -- Update absolute quantity -> preserves line id; replay -> idempotent.
  cart_a_after := app.set_cart_quantity('40000000-0000-4000-8000-000000000003'::uuid, 7);
  SELECT elem INTO line_3_second
  FROM jsonb_array_elements(cart_a_after->'items') AS elem
  WHERE elem->>'product_id' = '40000000-0000-4000-8000-000000000003';
  IF (line_3_second->>'id') <> (line_3_first->>'id') OR (line_3_second->>'quantity')::int <> 7 THEN
    RAISE EXCEPTION 'Expected preserved line id and qty=7, got %', line_3_second;
  END IF;

  cart_a_after := app.set_cart_quantity('40000000-0000-4000-8000-000000000003'::uuid, 7);
  SELECT elem INTO line_3_replay
  FROM jsonb_array_elements(cart_a_after->'items') AS elem
  WHERE elem->>'product_id' = '40000000-0000-4000-8000-000000000003';
  IF line_3_replay IS DISTINCT FROM line_3_second THEN
    RAISE EXCEPTION 'Replay update was not idempotent';
  END IF;

  -- Add Seller B product(10) to verify multi-seller cart support.
  cart_a_after := app.set_cart_quantity('40000000-0000-4000-8000-000000000010'::uuid, 2);
  IF (SELECT count(DISTINCT elem->>'shop_id') FROM jsonb_array_elements(cart_a_after->'items') AS elem) <> 2 THEN
    RAISE EXCEPTION 'Expected multi-seller cart with 2 distinct shops, got %', cart_a_after;
  END IF;

  -- Delete product(3) with qty=0 and replay qty=0 idempotently.
  cart_a_after := app.set_cart_quantity('40000000-0000-4000-8000-000000000003'::uuid, 0);
  IF cart_a_after IS DISTINCT FROM app.set_cart_quantity('40000000-0000-4000-8000-000000000003'::uuid, 0) THEN
    RAISE EXCEPTION 'Replay delete qty=0 was not idempotent';
  END IF;

  -- Add zero-stock public product(2) with bigint max price.
  cart_a_after := app.set_cart_quantity('40000000-0000-4000-8000-000000000002'::uuid, 1);
  SELECT elem INTO line_2
  FROM jsonb_array_elements(cart_a_after->'items') AS elem
  WHERE elem->>'product_id' = '40000000-0000-4000-8000-000000000002';
  IF (line_2->>'availability') <> 'out_of_stock'
     OR (line_2->'product'->>'in_stock') <> 'false'
     OR (line_2->'product'->>'price_amount') <> '9223372036854775807' THEN
    RAISE EXCEPTION 'Unexpected zero-stock / bigint max projection: %', line_2;
  END IF;
END
$verify_cart_flows$;

SELECT 'T04_CART_CRUD_ISOLATION_MULTISELLER_IDEMPOTENCY_UNAVAILABLE' AS test_case, 'PASS' AS status;
ROLLBACK;

-- =============================================================================
-- 5. Verify Rollback Semantics & Transaction-Local Context Cleanup on Reused PID
-- =============================================================================
SELECT pg_backend_pid() AS pid_before \gset

BEGIN;
SET LOCAL search_path = pg_catalog;
SELECT set_config('app.actor_kind', 'authenticated', true),
       set_config('app.actor_id', '10000000-0000-4000-8000-000000000001', true);
SELECT app.set_cart_quantity('40000000-0000-4000-8000-000000000003'::uuid, 9) IS NOT NULL;
ROLLBACK;

-- After ROLLBACK on the exact same connection, context must be cleared and write reverted.
BEGIN READ ONLY;
SET LOCAL search_path = pg_catalog;
DO $verify_cleanup$
DECLARE
  cart_a jsonb;
BEGIN
  IF nullif(current_setting('app.actor_id', true), '') IS NOT NULL
     OR nullif(current_setting('app.actor_kind', true), '') IS NOT NULL THEN
    RAISE EXCEPTION 'Transaction-local context leaked after ROLLBACK';
  END IF;
  IF app.cart_has_buyer_access() IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Buyer access persisted after ROLLBACK';
  END IF;

  PERFORM set_config('app.actor_kind', 'authenticated', true);
  PERFORM set_config('app.actor_id', '10000000-0000-4000-8000-000000000001', true);
  cart_a := app.read_own_cart();
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(cart_a->'items') AS elem
    WHERE elem->>'product_id' = '40000000-0000-4000-8000-000000000003'
  ) THEN
    RAISE EXCEPTION 'Rolled-back cart write persisted';
  END IF;
END
$verify_cleanup$;
COMMIT;

-- After COMMIT on the exact same connection, context must also be cleared.
BEGIN READ ONLY;
SET LOCAL search_path = pg_catalog;
SELECT set_config('smartshop.test_pid_before', :'pid_before', true) IS NOT NULL;
DO $verify_commit_cleanup$
BEGIN
  IF pg_backend_pid()::text <> current_setting('smartshop.test_pid_before', true) THEN
    RAISE EXCEPTION 'Backend PID changed unexpectedly';
  END IF;
  IF nullif(current_setting('app.actor_id', true), '') IS NOT NULL
     OR nullif(current_setting('app.actor_kind', true), '') IS NOT NULL THEN
    RAISE EXCEPTION 'Transaction-local context leaked after COMMIT';
  END IF;
  IF app.cart_has_buyer_access() IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Buyer access persisted after COMMIT';
  END IF;
END
$verify_commit_cleanup$;
SELECT 'T05_ROLLBACK_AND_CONTEXT_CLEANUP_SAME_PID' AS test_case, 'PASS' AS status;
ROLLBACK;
