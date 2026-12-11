-- Sprint 8 (004-admin-governance): Non-recursive Admin role reader, Admin governance RLS,
-- atomic audit_logs INSERT-only grants, and 6 allowlisted SECURITY DEFINER routines.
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
           AND pg_get_expr(p.polwithcheck, p.polrelid) = 'false') <> 3
     OR EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_role_reader')
     OR has_any_column_privilege('app_writer', 'app.audit_logs', 'SELECT, INSERT, UPDATE, REFERENCES')
     OR has_any_column_privilege('app_writer', 'app.videos', 'SELECT, INSERT, UPDATE, REFERENCES')
     OR has_any_column_privilege('app_writer', 'app.seller_applications', 'UPDATE')
     OR has_any_column_privilege('app_writer', 'app.shops', 'INSERT, UPDATE')
     OR has_table_privilege('app_runtime', 'app.audit_logs', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     OR has_table_privilege('app_runtime', 'app.videos', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     OR has_schema_privilege('app_writer', 'app', 'CREATE')
     OR EXISTS (
       SELECT 1 FROM unnest(ARRAY['anon', 'authenticated', 'service_role']) AS api(role_name)
       WHERE has_schema_privilege(api.role_name, 'app', 'USAGE, CREATE')
     ) THEN
    RAISE EXCEPTION 'Admin Governance RLS requires the sealed Sprint 7 Identity/Gateway baseline' USING ERRCODE = '42501';
  END IF;

  SELECT array_agg(p.oid::regprocedure::text ORDER BY p.oid::regprocedure::text COLLATE "C")
  INTO callable_fns
  FROM pg_proc p
  WHERE p.pronamespace = 'app'::regnamespace
    AND has_function_privilege('app_runtime', p.oid, 'EXECUTE');

  IF callable_fns IS DISTINCT FROM expected_callable_fns THEN
    RAISE EXCEPTION 'Unexpected app_runtime EXECUTE allowlist before Sprint 8: %', callable_fns USING ERRCODE = '42501';
  END IF;
END
$baseline$;

SET LOCAL ROLE NONE;
-- Dedicated non-recursive role lookup principal: NOLOGIN, NOBYPASSRLS, owns ZERO tables.
CREATE ROLE app_role_reader NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOREPLICATION NOINHERIT;
GRANT app_role_reader TO CURRENT_USER WITH INHERIT FALSE, SET TRUE;
GRANT app_writer TO CURRENT_USER WITH INHERIT FALSE, SET TRUE;

SET LOCAL ROLE app_owner;
GRANT USAGE, CREATE ON SCHEMA app TO app_role_reader;
GRANT SELECT (user_id, role) ON app.user_roles TO app_role_reader;

-- Non-recursive RLS policy for app_role_reader: pure column comparison, ZERO subqueries.
CREATE POLICY role_reader_own_admin_select ON app.user_roles
  FOR SELECT TO app_role_reader
  USING (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND user_id::text = pg_catalog.current_setting('app.actor_id', true)
    AND role = 'admin'
  );

SET LOCAL ROLE app_role_reader;
SET LOCAL search_path = pg_catalog, pg_temp;
ALTER DEFAULT PRIVILEGES FOR ROLE app_role_reader REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

-- Internal non-recursive Admin check helper (callable ONLY by app_writer, NOT app_runtime/PUBLIC).
CREATE FUNCTION app.is_authenticated_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
  SELECT pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
     AND pg_catalog.current_setting('app.actor_id', true) ~ '^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
     AND pg_catalog.current_setting('app.actor_id', true) <> '00000000-0000-0000-0000-000000000000'
     AND EXISTS (
       SELECT 1 FROM app.user_roles r
       WHERE r.user_id::text = pg_catalog.current_setting('app.actor_id', true)
         AND r.role = 'admin'
     );
$$;

REVOKE ALL ON FUNCTION app.is_authenticated_admin()
  FROM PUBLIC, anon, authenticated, service_role, app_runtime;
GRANT EXECUTE ON FUNCTION app.is_authenticated_admin() TO app_writer;

SET LOCAL ROLE app_owner;
SET LOCAL search_path = pg_catalog;
GRANT CREATE ON SCHEMA app TO app_writer;

-- Least-privilege column grants for app_writer Admin operations.
-- app_runtime receives ZERO new table or column privileges.
-- app.audit_logs receives INSERT ONLY (no SELECT, no UPDATE, no DELETE).
GRANT SELECT (created_at) ON app.profiles TO app_writer;
GRANT UPDATE (status, reviewed_by, reviewed_at) ON app.seller_applications TO app_writer;
GRANT INSERT (owner_id, name) ON app.shops TO app_writer;
GRANT UPDATE (moderation_hidden_at) ON app.products TO app_writer;
GRANT SELECT (id, moderation_hidden_at),
      UPDATE (moderation_hidden_at, updated_at)
  ON app.videos TO app_writer;
GRANT INSERT (actor_id, action, target_type, target_id, request_id)
  ON app.audit_logs TO app_writer;

-- Lift restrictive barrier ONLY for app_writer on audit_logs and videos.
-- app_runtime keeps all 15 barriers; app_writer keeps 1 barrier (video_products).
ALTER POLICY t013_pending_verified_context ON app.audit_logs TO app_runtime;
ALTER POLICY t013_pending_verified_context ON app.videos TO app_runtime;

-- Admin RLS policies for app_writer (all non-recursively gated by app.is_authenticated_admin()).
CREATE POLICY writer_admin_profiles_select ON app.profiles
  FOR SELECT TO app_writer
  USING (app.is_authenticated_admin());

CREATE POLICY writer_admin_roles_select ON app.user_roles
  FOR SELECT TO app_writer
  USING (app.is_authenticated_admin());

-- Strict anti-escalation RLS: Admin approval may ONLY insert role = 'seller', NEVER 'admin'.
CREATE POLICY writer_admin_grant_seller_role_insert ON app.user_roles
  FOR INSERT TO app_writer
  WITH CHECK (
    app.is_authenticated_admin()
    AND role = 'seller'
  );

CREATE POLICY writer_admin_seller_apps_select ON app.seller_applications
  FOR SELECT TO app_writer
  USING (app.is_authenticated_admin());

-- USING allows FOR UPDATE to inspect already-decided rows for idempotent 200 / 409 conflict;
-- WITH CHECK enforces terminal decision + server reviewed_by/reviewed_at.
CREATE POLICY writer_admin_seller_apps_update ON app.seller_applications
  FOR UPDATE TO app_writer
  USING (app.is_authenticated_admin())
  WITH CHECK (
    app.is_authenticated_admin()
    AND status IN ('approved', 'rejected')
    AND reviewed_by::text = pg_catalog.current_setting('app.actor_id', true)
    AND reviewed_at IS NOT NULL
  );

CREATE POLICY writer_admin_shops_insert ON app.shops
  FOR INSERT TO app_writer
  WITH CHECK (
    app.is_authenticated_admin()
    AND EXISTS (
      SELECT 1 FROM app.user_roles r
      WHERE r.user_id = app.shops.owner_id
        AND r.role = 'seller'
    )
  );

CREATE POLICY writer_admin_products_select ON app.products
  FOR SELECT TO app_writer
  USING (app.is_authenticated_admin());

-- Tighten Sprint 6C permissive WITH CHECK so it cannot be satisfied via permissive OR
-- when an Admin attempts to unhide a moderated product outside a cart checkout.
ALTER POLICY writer_checkout_products_stock_update ON app.products
  WITH CHECK (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND status = 'active'
    AND moderation_hidden_at IS NULL
    AND stock_quantity >= 0
    AND EXISTS (
      SELECT 1
      FROM app.cart_items ci
      JOIN app.carts c ON c.id = ci.cart_id
      WHERE ci.product_id = app.products.id
        AND c.customer_id::text = pg_catalog.current_setting('app.actor_id', true)
    )
  );

CREATE POLICY writer_admin_products_hide_update ON app.products
  FOR UPDATE TO app_writer
  USING (app.is_authenticated_admin())
  WITH CHECK (
    app.is_authenticated_admin()
    AND moderation_hidden_at IS NOT NULL
  );

CREATE POLICY writer_admin_videos_select ON app.videos
  FOR SELECT TO app_writer
  USING (app.is_authenticated_admin());

CREATE POLICY writer_admin_videos_hide_update ON app.videos
  FOR UPDATE TO app_writer
  USING (app.is_authenticated_admin())
  WITH CHECK (
    app.is_authenticated_admin()
    AND moderation_hidden_at IS NOT NULL
  );

CREATE POLICY writer_admin_orders_select ON app.orders
  FOR SELECT TO app_writer
  USING (app.is_authenticated_admin());

CREATE POLICY writer_admin_audit_logs_insert ON app.audit_logs
  FOR INSERT TO app_writer
  WITH CHECK (
    app.is_authenticated_admin()
    AND actor_id::text = pg_catalog.current_setting('app.actor_id', true)
  );

SET LOCAL ROLE app_writer;
SET LOCAL search_path = pg_catalog, pg_temp;

-- Internal SECURITY INVOKER helper (NOT in app_runtime allowlist).
CREATE FUNCTION app.admin_writer_actor_id() RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY INVOKER
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF NOT app.is_authenticated_admin() THEN
    RETURN NULL;
  END IF;
  RETURN pg_catalog.current_setting('app.actor_id', true)::uuid;
END;
$$;

-- Allowlist entrypoint 1: Admin authorization check for Edge gateway authorize('A').
CREATE FUNCTION app.admin_has_access() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
  SELECT app.admin_writer_actor_id() IS NOT NULL;
$$;

-- Allowlist entrypoint 2: Admin seller-application review queue (FIFO: created_at ASC, id ASC).
CREATE FUNCTION app.list_admin_seller_applications(
  p_status text,
  p_limit integer,
  p_after_created_at timestamptz,
  p_after_id uuid
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
DECLARE
  v_admin uuid := app.admin_writer_actor_id();
  v_rows jsonb;
BEGIN
  IF v_admin IS NULL THEN
    RAISE EXCEPTION 'Admin access denied' USING ERRCODE = 'P0C02';
  END IF;
  IF (p_status IS NOT NULL AND p_status NOT IN ('pending', 'approved', 'rejected'))
     OR p_limit IS NULL OR p_limit < 1 OR p_limit > 50
     OR (p_after_created_at IS NULL) <> (p_after_id IS NULL) THEN
    RAISE EXCEPTION 'Invalid seller application list parameters' USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', page.id,
        'customer_id', page.customer_id,
        'status', page.status,
        'created_at', pg_catalog.to_char(page.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'reviewed_at', CASE
          WHEN page.reviewed_at IS NULL THEN NULL
          ELSE pg_catalog.to_char(page.reviewed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
        END,
        'sort_value', pg_catalog.to_char(page.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
      )
      ORDER BY page.created_at ASC, page.id ASC
    ),
    '[]'::jsonb
  )
  INTO v_rows
  FROM (
    SELECT sa.id, sa.customer_id, sa.status, sa.created_at, sa.reviewed_at
    FROM app.seller_applications sa
    WHERE (p_status IS NULL OR sa.status = p_status)
      AND (
        p_after_created_at IS NULL
        OR (sa.created_at, sa.id) > (p_after_created_at, p_after_id)
      )
    ORDER BY sa.created_at ASC, sa.id ASC
    LIMIT p_limit + 1
  ) AS page;

  RETURN v_rows;
END;
$$;

-- Allowlist entrypoint 3: Atomic Admin seller application review (TC-ADMIN-02).
-- Grants role='seller' + creates 1 shop (on approved) + inserts exactly 1 audit_logs row in same tx.
CREATE FUNCTION app.review_seller_application(
  p_application_id uuid,
  p_decision text,
  p_request_id uuid
) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
DECLARE
  v_admin uuid := app.admin_writer_actor_id();
  v_app record;
  v_display_name text;
  v_shop_name text;
  v_now timestamptz := pg_catalog.now();
BEGIN
  IF v_admin IS NULL THEN
    RAISE EXCEPTION 'Admin access denied' USING ERRCODE = 'P0C02';
  END IF;
  IF p_application_id IS NULL
     OR p_decision IS NULL
     OR p_decision NOT IN ('approved', 'rejected')
     OR p_request_id IS NULL THEN
    RAISE EXCEPTION 'Invalid seller application review input' USING ERRCODE = '22023';
  END IF;

  SELECT sa.id, sa.customer_id, sa.status, sa.created_at, sa.reviewed_at
  INTO v_app
  FROM app.seller_applications sa
  WHERE sa.id = p_application_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Seller application not found' USING ERRCODE = 'P0A01';
  END IF;

  -- Idempotent repeat with exact same decision: return current row WITHOUT duplicate audit row.
  IF v_app.status = p_decision THEN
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
  END IF;

  IF v_app.status <> 'pending' THEN
    RAISE EXCEPTION 'Seller application already decided' USING ERRCODE = 'P0A02';
  END IF;

  UPDATE app.seller_applications
  SET status = p_decision,
      reviewed_by = v_admin,
      reviewed_at = v_now
  WHERE id = v_app.id
    AND status = 'pending'
  RETURNING id, customer_id, status, created_at, reviewed_at
  INTO v_app;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Seller application state changed concurrently' USING ERRCODE = 'P0A02';
  END IF;

  IF p_decision = 'approved' THEN
    INSERT INTO app.user_roles (user_id, role)
    VALUES (v_app.customer_id, 'seller')
    ON CONFLICT (user_id, role) DO NOTHING;

    SELECT p.display_name INTO v_display_name
    FROM app.profiles p
    WHERE p.id = v_app.customer_id;

    v_shop_name := COALESCE(
      NULLIF(pg_catalog.btrim(v_display_name), ''),
      'Shop ' || pg_catalog.left(v_app.customer_id::text, 8)
    );

    INSERT INTO app.shops (owner_id, name)
    VALUES (v_app.customer_id, v_shop_name)
    ON CONFLICT (owner_id) DO NOTHING;
  END IF;

  INSERT INTO app.audit_logs (actor_id, action, target_type, target_id, request_id)
  VALUES (
    v_admin,
    CASE WHEN p_decision = 'approved' THEN 'approve_seller' ELSE 'reject_seller' END,
    'seller_application',
    v_app.id,
    p_request_id
  );

  RETURN pg_catalog.jsonb_build_object(
    'id', v_app.id,
    'customer_id', v_app.customer_id,
    'status', v_app.status,
    'created_at', pg_catalog.to_char(v_app.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    'reviewed_at', pg_catalog.to_char(v_app.reviewed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
END;
$$;

-- Allowlist entrypoint 4: Admin user directory (R08 APPROVED: id, display_name, roles, created_at only).
CREATE FUNCTION app.list_admin_users(
  p_limit integer,
  p_after_created_at timestamptz,
  p_after_id uuid
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
DECLARE
  v_admin uuid := app.admin_writer_actor_id();
  v_rows jsonb;
BEGIN
  IF v_admin IS NULL THEN
    RAISE EXCEPTION 'Admin access denied' USING ERRCODE = 'P0C02';
  END IF;
  IF p_limit IS NULL OR p_limit < 1 OR p_limit > 50
     OR (p_after_created_at IS NULL) <> (p_after_id IS NULL) THEN
    RAISE EXCEPTION 'Invalid admin users list parameters' USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', page.id,
        'display_name', page.display_name,
        'roles', page.roles,
        'created_at', pg_catalog.to_char(page.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'sort_value', pg_catalog.to_char(page.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
      )
      ORDER BY page.created_at DESC, page.id DESC
    ),
    '[]'::jsonb
  )
  INTO v_rows
  FROM (
    SELECT
      p.id,
      p.display_name,
      p.created_at,
      COALESCE(
        (
          SELECT pg_catalog.jsonb_agg(
            r.role
            ORDER BY CASE r.role
              WHEN 'customer' THEN 1
              WHEN 'seller' THEN 2
              WHEN 'admin' THEN 3
              ELSE 4
            END
          )
          FROM app.user_roles r
          WHERE r.user_id = p.id
        ),
        '[]'::jsonb
      ) AS roles
    FROM app.profiles p
    WHERE p_after_created_at IS NULL
       OR (p.created_at, p.id) < (p_after_created_at, p_after_id)
    ORDER BY p.created_at DESC, p.id DESC
    LIMIT p_limit + 1
  ) AS page;

  RETURN v_rows;
END;
$$;

-- Allowlist entrypoint 5: Atomic content moderation hide (TC-ADMIN-01).
-- Writes exactly 1 audit_logs row on first hide; idempotent no-op when already hidden.
CREATE FUNCTION app.hide_content(
  p_resource_type text,
  p_target_id uuid,
  p_request_id uuid
) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
DECLARE
  v_admin uuid := app.admin_writer_actor_id();
  v_hidden_at timestamptz;
  v_now timestamptz := pg_catalog.now();
BEGIN
  IF v_admin IS NULL THEN
    RAISE EXCEPTION 'Admin access denied' USING ERRCODE = 'P0C02';
  END IF;
  IF p_resource_type IS NULL
     OR p_resource_type NOT IN ('product', 'video')
     OR p_target_id IS NULL
     OR p_request_id IS NULL THEN
    RAISE EXCEPTION 'Invalid content moderation input' USING ERRCODE = '22023';
  END IF;

  IF p_resource_type = 'product' THEN
    SELECT p.moderation_hidden_at INTO v_hidden_at
    FROM app.products p
    WHERE p.id = p_target_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product not found' USING ERRCODE = 'P0A01';
    END IF;

    IF v_hidden_at IS NULL THEN
      UPDATE app.products
      SET moderation_hidden_at = v_now,
          updated_at = v_now
      WHERE id = p_target_id;

      INSERT INTO app.audit_logs (actor_id, action, target_type, target_id, request_id)
      VALUES (v_admin, 'hide_content', 'product', p_target_id, p_request_id);
    END IF;
  ELSE
    SELECT v.moderation_hidden_at INTO v_hidden_at
    FROM app.videos v
    WHERE v.id = p_target_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Video not found' USING ERRCODE = 'P0A01';
    END IF;

    IF v_hidden_at IS NULL THEN
      UPDATE app.videos
      SET moderation_hidden_at = v_now,
          updated_at = v_now
      WHERE id = p_target_id;

      INSERT INTO app.audit_logs (actor_id, action, target_type, target_id, request_id)
      VALUES (v_admin, 'hide_content', 'video', p_target_id, p_request_id);
    END IF;
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'id', p_target_id,
    'resource_type', p_resource_type,
    'visible', false
  );
END;
$$;

-- Allowlist entrypoint 6: Admin platform order oversight (OrderSummary only; strictly NO shipping/buyer_id).
CREATE FUNCTION app.list_admin_orders(
  p_status text,
  p_shop_id uuid,
  p_limit integer,
  p_after_created_at timestamptz,
  p_after_id uuid
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
DECLARE
  v_admin uuid := app.admin_writer_actor_id();
  v_rows jsonb;
BEGIN
  IF v_admin IS NULL THEN
    RAISE EXCEPTION 'Admin access denied' USING ERRCODE = 'P0C02';
  END IF;
  IF (p_status IS NOT NULL AND p_status NOT IN ('pending', 'confirmed', 'shipping', 'delivered', 'cancelled'))
     OR p_limit IS NULL OR p_limit < 1 OR p_limit > 50
     OR (p_after_created_at IS NULL) <> (p_after_id IS NULL) THEN
    RAISE EXCEPTION 'Invalid admin orders list parameters' USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', page.id,
        'shop_id', page.shop_id,
        'status', page.status,
        'payment_method', page.payment_method,
        'total_amount', page.total_amount::text,
        'currency', 'VND',
        'created_at', pg_catalog.to_char(page.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'sort_value', pg_catalog.to_char(page.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
      )
      ORDER BY page.created_at DESC, page.id DESC
    ),
    '[]'::jsonb
  )
  INTO v_rows
  FROM (
    SELECT o.id, o.shop_id, o.status, o.payment_method, o.total_amount, o.created_at
    FROM app.orders o
    WHERE (p_status IS NULL OR o.status = p_status)
      AND (p_shop_id IS NULL OR o.shop_id = p_shop_id)
      AND (
        p_after_created_at IS NULL
        OR (o.created_at, o.id) < (p_after_created_at, p_after_id)
      )
    ORDER BY o.created_at DESC, o.id DESC
    LIMIT p_limit + 1
  ) AS page;

  RETURN v_rows;
END;
$$;

REVOKE ALL ON FUNCTION
  app.admin_writer_actor_id(),
  app.admin_has_access(),
  app.list_admin_seller_applications(text, integer, timestamptz, uuid),
  app.review_seller_application(uuid, text, uuid),
  app.list_admin_users(integer, timestamptz, uuid),
  app.hide_content(text, uuid, uuid),
  app.list_admin_orders(text, uuid, integer, timestamptz, uuid)
  FROM PUBLIC, anon, authenticated, service_role, app_runtime;

GRANT EXECUTE ON FUNCTION
  app.admin_has_access(),
  app.list_admin_seller_applications(text, integer, timestamptz, uuid),
  app.review_seller_application(uuid, text, uuid),
  app.list_admin_users(integer, timestamptz, uuid),
  app.hide_content(text, uuid, uuid),
  app.list_admin_orders(text, uuid, integer, timestamptz, uuid)
  TO app_runtime;

SET LOCAL ROLE app_owner;
REVOKE CREATE ON SCHEMA app FROM app_writer;
REVOKE CREATE ON SCHEMA app FROM app_role_reader;

SET LOCAL ROLE NONE;
REVOKE app_writer FROM CURRENT_USER;
GRANT app_role_reader TO CURRENT_USER WITH INHERIT FALSE, SET FALSE;
