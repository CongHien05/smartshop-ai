-- T013 phase 1. Apply in the migration transaction on the T010 baseline.
-- Keep runtime/writer fail closed until the verified T014/T015 context and
-- per-operation grants/functions are reviewed. No business access is activated.
SET LOCAL ROLE app_owner;
SET LOCAL search_path = pg_catalog;

DO $boundary$
DECLARE
  expected_tables constant text[] := ARRAY[
    'addresses', 'audit_logs', 'cart_items', 'carts', 'categories',
    'checkout_requests', 'order_items', 'orders', 'product_images', 'products',
    'profiles', 'seller_applications', 'shops', 'user_roles', 'video_products', 'videos'
  ];
  actual_tables text[];
  table_name text;
BEGIN
  IF current_user <> 'app_owner'
     OR NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'app' AND nspowner = current_user::regrole) THEN
    RAISE EXCEPTION 'T013 requires app_owner on the approved app schema' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
      SELECT 1 FROM pg_roles
      WHERE rolname IN ('app_runtime', 'app_writer')
        AND (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication
             OR rolcanlogin IS DISTINCT FROM (rolname = 'app_runtime'))
     )
     OR pg_has_role('app_runtime', 'app_owner', 'MEMBER')
     OR pg_has_role('app_runtime', 'app_writer', 'MEMBER')
     OR pg_has_role('app_writer', 'app_owner', 'MEMBER')
     OR has_schema_privilege('app_runtime', 'app', 'CREATE')
     OR has_schema_privilege('app_writer', 'app', 'CREATE')
     OR EXISTS (
       SELECT 1 FROM unnest(ARRAY['anon', 'authenticated', 'service_role']) AS api(role_name)
       WHERE has_schema_privilege(role_name, 'app', 'USAGE, CREATE')
     ) THEN
    RAISE EXCEPTION 'T013 role, membership or schema ACL differs from baseline' USING ERRCODE = '42501';
  END IF;

  SELECT array_agg(c.relname::text ORDER BY c.relname::text COLLATE "C")
  INTO actual_tables
  FROM pg_class c
  WHERE c.relnamespace = 'app'::regnamespace AND c.relkind IN ('r', 'p');

  IF actual_tables IS DISTINCT FROM expected_tables
     OR EXISTS (
       SELECT 1
       FROM pg_class c
       WHERE c.relnamespace = 'app'::regnamespace
         AND c.relname::text = ANY(expected_tables)
         AND (c.relkind <> 'r' OR c.relowner <> current_user::regrole OR NOT c.relrowsecurity)
     )
     OR EXISTS (
       SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
       WHERE c.relnamespace = 'app'::regnamespace
     )
     OR EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace = 'app'::regnamespace)
     OR EXISTS (
       SELECT 1
       FROM pg_class c
       CROSS JOIN unnest(ARRAY['app_runtime', 'app_writer', 'anon', 'authenticated', 'service_role']) AS actors(role_name)
       WHERE c.relnamespace = 'app'::regnamespace AND c.relname::text = ANY(expected_tables)
         AND (has_table_privilege(role_name, c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN')
              OR has_any_column_privilege(role_name, c.oid, 'SELECT, INSERT, UPDATE, REFERENCES'))
     ) THEN
    RAISE EXCEPTION 'T013 requires 16 owner-managed RLS tables with no business policies, functions or data grants';
  END IF;

  FOREACH table_name IN ARRAY expected_tables LOOP
    -- Restrictive so an added permissive policy cannot activate access during
    -- this phase. Remove this barrier only in the reviewed activation migration.
    EXECUTE format(
      'CREATE POLICY t013_pending_verified_context ON app.%I AS RESTRICTIVE FOR ALL '
      'TO app_runtime, app_writer USING (false) WITH CHECK (false)',
      table_name
    );
  END LOOP;
END
$boundary$;

-- Journal writes stay with the migration login.
SET LOCAL ROLE NONE;
