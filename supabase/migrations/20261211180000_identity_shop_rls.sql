-- Sprint 7 (003-identity-gateway): Identity Profile, Seller Application RLS,
-- Public Shop View, least-privilege grants, and 3 allowlisted SECURITY DEFINER routines.
-- Run as the migration principal in one transaction.
SET LOCAL ROLE app_owner;
SET LOCAL search_path = pg_catalog;

DO $baseline$
DECLARE
  callable_fns text[];
  expected_callable_fns constant text[] := ARRAY[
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
BEGIN
  IF current_user <> 'app_owner'
     OR NOT EXISTS (
       SELECT 1 FROM pg_namespace
       WHERE nspname = 'app' AND nspowner = current_user::regrole
     )
     OR (SELECT count(*) FROM pg_class c
         WHERE c.relnamespace = 'app'::regnamespace AND c.relkind = 'r'
           AND c.relowner = current_user::regrole AND c.relrowsecurity) <> 16
     OR (SELECT count(*) FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
         WHERE c.relnamespace = 'app'::regnamespace AND c.relkind = 'r'
           AND p.polname = 't013_pending_verified_context' AND p.polcmd = '*' AND NOT p.polpermissive
           AND 'app_runtime'::regrole::oid = ANY(p.polroles)
           AND pg_get_expr(p.polqual, p.polrelid) = 'false'
           AND pg_get_expr(p.polwithcheck, p.polrelid) = 'false') <> 15
     OR (SELECT count(*) FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
         WHERE c.relnamespace = 'app'::regnamespace AND c.relkind = 'r'
           AND p.polname = 't013_pending_verified_context' AND p.polcmd = '*' AND NOT p.polpermissive
           AND 'app_writer'::regrole::oid = ANY(p.polroles)
           AND pg_get_expr(p.polqual, p.polrelid) = 'false'
           AND pg_get_expr(p.polwithcheck, p.polrelid) = 'false') <> 5
     OR has_any_column_privilege('app_writer', 'app.profiles', 'SELECT, INSERT, UPDATE, REFERENCES')
     OR has_any_column_privilege('app_writer', 'app.seller_applications', 'SELECT, INSERT, UPDATE, REFERENCES')
     OR has_any_column_privilege('app_writer', 'app.user_roles', 'INSERT, UPDATE')
     OR has_column_privilege('app_catalog_reader', 'app.shops', 'name', 'SELECT')
     OR to_regclass('app.public_catalog_shops') IS NOT NULL
     OR has_table_privilege('app_runtime', 'app.profiles', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     OR has_table_privilege('app_runtime', 'app.seller_applications', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     OR has_table_privilege('app_runtime', 'app.shops', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     OR has_schema_privilege('app_writer', 'app', 'CREATE')
     OR has_schema_privilege('app_catalog_reader', 'app', 'CREATE')
     OR EXISTS (
       SELECT 1 FROM unnest(ARRAY['anon', 'authenticated', 'service_role']) AS api(role_name)
       WHERE has_schema_privilege(api.role_name, 'app', 'USAGE, CREATE')
     ) THEN
    RAISE EXCEPTION 'Identity & Shop RLS requires the sealed Sprint 6D Orders baseline' USING ERRCODE = '42501';
  END IF;

  SELECT array_agg(p.oid::regprocedure::text ORDER BY p.oid::regprocedure::text COLLATE "C")
  INTO callable_fns
  FROM pg_proc p
  WHERE p.pronamespace = 'app'::regnamespace
    AND has_function_privilege('app_runtime', p.oid, 'EXECUTE');

  IF callable_fns IS DISTINCT FROM expected_callable_fns THEN
    RAISE EXCEPTION 'Unexpected app_runtime EXECUTE allowlist before Sprint 7: %', callable_fns USING ERRCODE = '42501';
  END IF;
END
$baseline$;

SET LOCAL ROLE NONE;
GRANT app_writer TO CURRENT_USER WITH INHERIT FALSE, SET TRUE;
GRANT app_catalog_reader TO CURRENT_USER WITH INHERIT FALSE, SET TRUE;

SET LOCAL ROLE app_owner;
GRANT CREATE ON SCHEMA app TO app_writer;
GRANT CREATE ON SCHEMA app TO app_catalog_reader;

-- Least-privilege grants for public shop view owner (app_catalog_reader).
GRANT SELECT (name) ON app.shops TO app_catalog_reader;

-- Least-privilege column grants for app_writer on profiles, user_roles (INSERT customer only via RLS),
-- and seller_applications (no UPDATE, no DELETE, no SELECT reviewed_by).
-- app_runtime receives ZERO new base-table privileges.
GRANT SELECT (id, display_name),
      INSERT (id),
      UPDATE (display_name, updated_at)
  ON app.profiles TO app_writer;

GRANT INSERT (user_id, role)
  ON app.user_roles TO app_writer;

GRANT SELECT (id, customer_id, status, created_at, reviewed_at),
      INSERT (customer_id, status)
  ON app.seller_applications TO app_writer;

-- Lift restrictive barrier ONLY for app_writer on profiles and seller_applications.
-- app_runtime keeps all 15 barriers; app_writer keeps 3 barriers (audit_logs, video_products, videos).
ALTER POLICY t013_pending_verified_context ON app.profiles TO app_runtime;
ALTER POLICY t013_pending_verified_context ON app.seller_applications TO app_runtime;

-- Profiles RLS: strict self-only read/insert/update for authenticated actors.
CREATE POLICY writer_identity_profiles_select ON app.profiles
  FOR SELECT TO app_writer
  USING (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND id::text = pg_catalog.current_setting('app.actor_id', true)
  );

CREATE POLICY writer_identity_profiles_insert ON app.profiles
  FOR INSERT TO app_writer
  WITH CHECK (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND id::text = pg_catalog.current_setting('app.actor_id', true)
  );

CREATE POLICY writer_identity_profiles_update ON app.profiles
  FOR UPDATE TO app_writer
  USING (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND id::text = pg_catalog.current_setting('app.actor_id', true)
  )
  WITH CHECK (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND id::text = pg_catalog.current_setting('app.actor_id', true)
  );

-- User roles RLS: authenticated caller may read ALL of their OWN roles (so GET /me works for Admin-only too),
-- and may ONLY insert role = 'customer' for themselves during first-time profile init (never seller/admin).
CREATE POLICY writer_identity_own_roles_select ON app.user_roles
  FOR SELECT TO app_writer
  USING (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND user_id::text = pg_catalog.current_setting('app.actor_id', true)
  );

CREATE POLICY writer_identity_customer_role_insert ON app.user_roles
  FOR INSERT TO app_writer
  WITH CHECK (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND user_id::text = pg_catalog.current_setting('app.actor_id', true)
    AND role = 'customer'
  );

-- Seller applications RLS: customer reads/inserts ONLY their own 'pending' application.
CREATE POLICY writer_identity_seller_apps_select ON app.seller_applications
  FOR SELECT TO app_writer
  USING (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND customer_id::text = pg_catalog.current_setting('app.actor_id', true)
  );

CREATE POLICY writer_identity_seller_apps_insert ON app.seller_applications
  FOR INSERT TO app_writer
  WITH CHECK (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND customer_id::text = pg_catalog.current_setting('app.actor_id', true)
    AND status = 'pending'
    AND EXISTS (
      SELECT 1 FROM app.user_roles r
      WHERE r.user_id = app.seller_applications.customer_id
        AND r.role = 'customer'
    )
  );

-- Public Shop View owned by app_catalog_reader (security_barrier=true, security_invoker=false).
-- Exposes ONLY (id, name) under explicit Guest context for shops whose owner holds role='seller'.
SET LOCAL ROLE app_catalog_reader;
CREATE VIEW app.public_catalog_shops WITH (security_barrier = true, security_invoker = false) AS
SELECT s.id, s.name
FROM app.shops s
WHERE pg_catalog.current_setting('app.actor_kind', true) = 'guest'
  AND pg_catalog.current_setting('app.actor_id', true) = ''
  AND EXISTS (
    SELECT 1 FROM app.user_roles r
    WHERE r.user_id = s.owner_id AND r.role = 'seller'
  );

REVOKE ALL ON app.public_catalog_shops FROM PUBLIC, anon, authenticated, service_role, app_writer, app_runtime;
GRANT SELECT (id, name) ON app.public_catalog_shops TO app_runtime;

-- Allowlisted Identity & Seller Application SECURITY DEFINER routines owned by app_writer.
SET LOCAL ROLE app_writer;
SET LOCAL search_path = pg_catalog, pg_temp;

-- Allowlist entrypoint 1: Idempotent profile read & safe first-time customer init (GET /me).
-- Only grants role='customer' when creating a brand-new profile row; never escalates seeded Admin-only profiles.
CREATE FUNCTION app.ensure_profile() RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
DECLARE
  actor_kind text := pg_catalog.current_setting('app.actor_kind', true);
  raw_actor text := pg_catalog.current_setting('app.actor_id', true);
  actor uuid;
  v_created_id uuid;
  v_profile record;
  v_roles jsonb;
BEGIN
  IF actor_kind IS DISTINCT FROM 'authenticated'
     OR raw_actor IS NULL
     OR raw_actor !~ '^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
     OR raw_actor = '00000000-0000-0000-0000-000000000000' THEN
    RAISE EXCEPTION 'Identity access denied' USING ERRCODE = 'P0C02';
  END IF;

  actor := raw_actor::uuid;

  INSERT INTO app.profiles (id)
  VALUES (actor)
  ON CONFLICT (id) DO NOTHING
  RETURNING id INTO v_created_id;

  IF v_created_id IS NOT NULL THEN
    INSERT INTO app.user_roles (user_id, role)
    VALUES (actor, 'customer')
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;

  SELECT p.id, p.display_name
  INTO v_profile
  FROM app.profiles p
  WHERE p.id = actor;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found' USING ERRCODE = 'P0A01';
  END IF;

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      r.role
      ORDER BY CASE r.role
        WHEN 'customer' THEN 1
        WHEN 'seller' THEN 2
        WHEN 'admin' THEN 3
        ELSE 4
      END
    ),
    '[]'::jsonb
  )
  INTO v_roles
  FROM app.user_roles r
  WHERE r.user_id = actor;

  RETURN pg_catalog.jsonb_build_object(
    'id', v_profile.id,
    'display_name', v_profile.display_name,
    'roles', v_roles
  );
END;
$$;

-- Allowlist entrypoint 2: Update own display_name only (PATCH /me).
CREATE FUNCTION app.update_profile(p_display_name text) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
DECLARE
  actor_kind text := pg_catalog.current_setting('app.actor_kind', true);
  raw_actor text := pg_catalog.current_setting('app.actor_id', true);
  actor uuid;
  v_trimmed text;
  v_created_id uuid;
  v_profile record;
  v_roles jsonb;
BEGIN
  IF actor_kind IS DISTINCT FROM 'authenticated'
     OR raw_actor IS NULL
     OR raw_actor !~ '^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
     OR raw_actor = '00000000-0000-0000-0000-000000000000' THEN
    RAISE EXCEPTION 'Identity access denied' USING ERRCODE = 'P0C02';
  END IF;

  v_trimmed := pg_catalog.btrim(p_display_name);
  IF v_trimmed IS NULL OR v_trimmed = '' THEN
    RAISE EXCEPTION 'Invalid display_name' USING ERRCODE = '22023';
  END IF;

  actor := raw_actor::uuid;

  INSERT INTO app.profiles (id)
  VALUES (actor)
  ON CONFLICT (id) DO NOTHING
  RETURNING id INTO v_created_id;

  IF v_created_id IS NOT NULL THEN
    INSERT INTO app.user_roles (user_id, role)
    VALUES (actor, 'customer')
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;

  UPDATE app.profiles
  SET display_name = v_trimmed,
      updated_at = pg_catalog.now()
  WHERE id = actor
  RETURNING id, display_name INTO v_profile;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found' USING ERRCODE = 'P0A01';
  END IF;

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      r.role
      ORDER BY CASE r.role
        WHEN 'customer' THEN 1
        WHEN 'seller' THEN 2
        WHEN 'admin' THEN 3
        ELSE 4
      END
    ),
    '[]'::jsonb
  )
  INTO v_roles
  FROM app.user_roles r
  WHERE r.user_id = actor;

  RETURN pg_catalog.jsonb_build_object(
    'id', v_profile.id,
    'display_name', v_profile.display_name,
    'roles', v_roles
  );
END;
$$;

-- Allowlist entrypoint 3: Customer submits a single pending seller application (POST /seller-applications).
CREATE FUNCTION app.submit_seller_application() RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
DECLARE
  actor_kind text := pg_catalog.current_setting('app.actor_kind', true);
  raw_actor text := pg_catalog.current_setting('app.actor_id', true);
  actor uuid;
  v_profile_id uuid;
  v_app record;
BEGIN
  IF actor_kind IS DISTINCT FROM 'authenticated'
     OR raw_actor IS NULL
     OR raw_actor !~ '^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
     OR raw_actor = '00000000-0000-0000-0000-000000000000' THEN
    RAISE EXCEPTION 'Seller application access denied' USING ERRCODE = 'P0C02';
  END IF;

  actor := raw_actor::uuid;

  SELECT p.id INTO v_profile_id
  FROM app.profiles p
  WHERE p.id = actor
  FOR KEY SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Customer profile required' USING ERRCODE = 'P0C02';
  END IF;

  IF EXISTS (
    SELECT 1 FROM app.user_roles r
    WHERE r.user_id = actor AND r.role = 'seller'
  ) THEN
    RAISE EXCEPTION 'Account is already a seller' USING ERRCODE = 'P0S01';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM app.user_roles r
    WHERE r.user_id = actor AND r.role = 'customer'
  ) THEN
    RAISE EXCEPTION 'Customer role required to apply as seller' USING ERRCODE = 'P0C02';
  END IF;

  BEGIN
    INSERT INTO app.seller_applications (customer_id, status)
    VALUES (actor, 'pending')
    RETURNING id, customer_id, status, created_at, reviewed_at
    INTO v_app;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'Seller application already pending' USING ERRCODE = 'P0S02';
  END;

  RETURN pg_catalog.jsonb_build_object(
    'id', v_app.id,
    'customer_id', v_app.customer_id,
    'status', v_app.status,
    'created_at', pg_catalog.to_char(v_app.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    'reviewed_at', CASE
      WHEN v_app.reviewed_at IS NULL THEN NULL
      ELSE pg_catalog.to_char(v_app.reviewed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
    END
  );
END;
$$;

REVOKE ALL ON FUNCTION
  app.ensure_profile(),
  app.update_profile(text),
  app.submit_seller_application()
  FROM PUBLIC, anon, authenticated, service_role, app_runtime;

GRANT EXECUTE ON FUNCTION
  app.ensure_profile(),
  app.update_profile(text),
  app.submit_seller_application()
  TO app_runtime;

SET LOCAL ROLE app_owner;
REVOKE CREATE ON SCHEMA app FROM app_writer;
REVOKE CREATE ON SCHEMA app FROM app_catalog_reader;

SET LOCAL ROLE NONE;
REVOKE app_writer FROM CURRENT_USER;
GRANT app_catalog_reader TO CURRENT_USER WITH INHERIT FALSE, SET FALSE;
