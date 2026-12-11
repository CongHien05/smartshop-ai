-- Sprint 6A: Buyer Cart RLS, least-privilege app_writer grants, and allowlisted
-- SECURITY DEFINER routines. Run as the migration principal in one transaction.
SET LOCAL ROLE app_owner;
SET LOCAL search_path = pg_catalog;

DO $baseline$
BEGIN
  IF current_user <> 'app_owner'
     OR NOT EXISTS (
       SELECT 1 FROM pg_namespace
       WHERE nspname = 'app' AND nspowner = current_user::regrole
     )
     OR (SELECT count(*) FROM pg_class c
         WHERE c.relnamespace = 'app'::regnamespace AND c.relkind = 'r') <> 16
     OR (SELECT count(*) FROM pg_class c
         WHERE c.relnamespace = 'app'::regnamespace AND c.relkind = 'r'
           AND c.relowner = current_user::regrole AND c.relrowsecurity) <> 16
     OR NOT EXISTS (
       SELECT 1 FROM pg_class c
       WHERE c.relnamespace = 'app'::regnamespace
         AND c.relname = 'public_catalog_products'
         AND c.relkind = 'v'
         AND c.relowner = 'app_catalog_reader'::regrole
     )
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
           AND pg_get_expr(p.polwithcheck, p.polrelid) = 'false') <> 16
     OR EXISTS (
       SELECT 1 FROM pg_proc WHERE pronamespace = 'app'::regnamespace
     )
     OR EXISTS (
       SELECT 1 FROM pg_roles
       WHERE rolname IN ('app_runtime', 'app_writer')
         AND (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication
              OR rolcanlogin IS DISTINCT FROM (rolname = 'app_runtime'))
     )
     OR pg_has_role('app_runtime', 'app_owner', 'MEMBER')
     OR pg_has_role('app_runtime', 'app_writer', 'MEMBER')
     OR pg_has_role('app_runtime', 'app_catalog_reader', 'MEMBER')
     OR pg_has_role('app_writer', 'app_owner', 'MEMBER')
     OR pg_has_role('app_writer', 'app_catalog_reader', 'MEMBER')
     OR has_schema_privilege('app_runtime', 'app', 'CREATE')
     OR has_schema_privilege('app_writer', 'app', 'CREATE')
     OR EXISTS (
       SELECT 1 FROM pg_class c
       WHERE c.relnamespace = 'app'::regnamespace AND c.relkind = 'r'
         AND (has_table_privilege('app_writer', c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN')
           OR has_any_column_privilege('app_writer', c.oid, 'SELECT, INSERT, UPDATE, REFERENCES'))
     )
     OR EXISTS (
       SELECT 1 FROM unnest(ARRAY['anon', 'authenticated', 'service_role']) AS api(role_name)
       WHERE has_schema_privilege(role_name, 'app', 'USAGE, CREATE')
     ) THEN
    RAISE EXCEPTION 'Buyer Cart RLS requires the sealed public-catalog baseline' USING ERRCODE = '42501';
  END IF;
END
$baseline$;

-- Temporarily allow the migration session to assume app_writer to configure
-- default privileges and create SECURITY DEFINER routines owned by app_writer.
SET LOCAL ROLE NONE;
GRANT app_writer TO CURRENT_USER WITH INHERIT FALSE, SET TRUE;

SET LOCAL ROLE app_owner;
GRANT CREATE ON SCHEMA app TO app_writer;

-- Least-privilege column and operation grants for app_writer on the 7 Cart tables.
-- app_runtime receives zero new table or column privileges.
GRANT SELECT (user_id, role) ON app.user_roles TO app_writer;
GRANT SELECT (id, customer_id), INSERT (customer_id), UPDATE (updated_at) ON app.carts TO app_writer;
GRANT SELECT (id, cart_id, product_id, quantity), INSERT (cart_id, product_id, quantity),
      UPDATE (quantity, updated_at), DELETE ON app.cart_items TO app_writer;
GRANT SELECT (id, shop_id, category_id, name, price_amount, stock_quantity, status, moderation_hidden_at)
  ON app.products TO app_writer;
GRANT SELECT (id, is_active) ON app.categories TO app_writer;
GRANT SELECT (id, owner_id) ON app.shops TO app_writer;
GRANT SELECT (product_id) ON app.product_images TO app_writer;

-- Lift the restrictive barrier ONLY for app_writer on the 7 Cart tables.
-- app_runtime keeps all 15 restrictive barriers; app_writer keeps 9 barriers on
-- all non-Cart tables (profiles, seller_applications, addresses, checkout_requests,
-- orders, order_items, videos, video_products, audit_logs).
ALTER POLICY t013_pending_verified_context ON app.user_roles TO app_runtime;
ALTER POLICY t013_pending_verified_context ON app.carts TO app_runtime;
ALTER POLICY t013_pending_verified_context ON app.cart_items TO app_runtime;
ALTER POLICY t013_pending_verified_context ON app.products TO app_runtime;
ALTER POLICY t013_pending_verified_context ON app.shops TO app_runtime;
ALTER POLICY t013_pending_verified_context ON app.product_images TO app_runtime;
-- On app.categories, the barrier applied only to app_writer after 20261204150000;
-- app_runtime remains restricted to Guest-only active categories via catalog_guest_categories.
DROP POLICY t013_pending_verified_context ON app.categories;

-- Non-recursive role lookup policy for app_writer: only authenticated valid UUIDs;
-- exposes seller roles (for shop eligibility and Seller-as-Buyer) and the caller's
-- own customer role. Admin roles and other buyers' customer roles stay hidden.
CREATE POLICY writer_cart_roles_select ON app.user_roles
  FOR SELECT TO app_writer
  USING (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND pg_catalog.current_setting('app.actor_id', true) ~ '^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    AND pg_catalog.current_setting('app.actor_id', true) <> '00000000-0000-0000-0000-000000000000'
    AND (
      role = 'seller'
      OR (role = 'customer' AND user_id::text = pg_catalog.current_setting('app.actor_id', true))
    )
  );

-- Parent cart policies: actor must be authenticated, own the cart, and hold a
-- Buyer-eligible role (customer or seller per BR-011) in app.user_roles.
CREATE POLICY writer_cart_carts_select ON app.carts
  FOR SELECT TO app_writer
  USING (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND customer_id::text = pg_catalog.current_setting('app.actor_id', true)
    AND EXISTS (
      SELECT 1 FROM app.user_roles r
      WHERE r.user_id = app.carts.customer_id
        AND r.role IN ('customer', 'seller')
    )
  );

CREATE POLICY writer_cart_carts_insert ON app.carts
  FOR INSERT TO app_writer
  WITH CHECK (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND customer_id::text = pg_catalog.current_setting('app.actor_id', true)
    AND EXISTS (
      SELECT 1 FROM app.user_roles r
      WHERE r.user_id = app.carts.customer_id
        AND r.role IN ('customer', 'seller')
    )
  );

CREATE POLICY writer_cart_carts_update ON app.carts
  FOR UPDATE TO app_writer
  USING (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND customer_id::text = pg_catalog.current_setting('app.actor_id', true)
    AND EXISTS (
      SELECT 1 FROM app.user_roles r
      WHERE r.user_id = app.carts.customer_id
        AND r.role IN ('customer', 'seller')
    )
  )
  WITH CHECK (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND customer_id::text = pg_catalog.current_setting('app.actor_id', true)
    AND EXISTS (
      SELECT 1 FROM app.user_roles r
      WHERE r.user_id = app.carts.customer_id
        AND r.role IN ('customer', 'seller')
    )
  );

-- Cart line policies inherit strict ownership and Buyer-role checks from app.carts.
CREATE POLICY writer_cart_items_select ON app.cart_items
  FOR SELECT TO app_writer
  USING (EXISTS (SELECT 1 FROM app.carts c WHERE c.id = app.cart_items.cart_id));

CREATE POLICY writer_cart_items_insert ON app.cart_items
  FOR INSERT TO app_writer
  WITH CHECK (EXISTS (SELECT 1 FROM app.carts c WHERE c.id = app.cart_items.cart_id));

CREATE POLICY writer_cart_items_update ON app.cart_items
  FOR UPDATE TO app_writer
  USING (EXISTS (SELECT 1 FROM app.carts c WHERE c.id = app.cart_items.cart_id))
  WITH CHECK (EXISTS (SELECT 1 FROM app.carts c WHERE c.id = app.cart_items.cart_id));

CREATE POLICY writer_cart_items_delete ON app.cart_items
  FOR DELETE TO app_writer
  USING (EXISTS (SELECT 1 FROM app.carts c WHERE c.id = app.cart_items.cart_id));

CREATE POLICY writer_cart_categories_select ON app.categories
  FOR SELECT TO app_writer
  USING (
    is_active
    AND pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
  );

CREATE POLICY writer_cart_shops_select ON app.shops
  FOR SELECT TO app_writer
  USING (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND EXISTS (
      SELECT 1 FROM app.user_roles r
      WHERE r.user_id = app.shops.owner_id AND r.role = 'seller'
    )
  );

CREATE POLICY writer_cart_images_select ON app.product_images
  FOR SELECT TO app_writer
  USING (pg_catalog.current_setting('app.actor_kind', true) = 'authenticated');

-- Narrowed product read policy for app_writer:
-- 1) active, unmoderated products (for sellability verification and ProductCard projection), OR
-- 2) non-public products ONLY if already referenced in the authenticated actor's own cart
--    (so GET /cart can identify shop_id and render availability='unavailable', product=null).
-- Draft/hidden/moderated products outside the actor's own cart remain invisible.
CREATE POLICY writer_cart_products_select ON app.products
  FOR SELECT TO app_writer
  USING (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND (
      (status = 'active' AND moderation_hidden_at IS NULL)
      OR EXISTS (
        SELECT 1
        FROM app.cart_items ci
        JOIN app.carts c ON c.id = ci.cart_id
        WHERE ci.product_id = app.products.id
          AND c.customer_id::text = pg_catalog.current_setting('app.actor_id', true)
      )
    )
  );

-- Switch to app_writer to harden default privileges and author Cart routines.
SET LOCAL ROLE app_writer;
SET LOCAL search_path = pg_catalog, pg_temp;

-- Harden default privileges for app_writer so future routines never receive
-- implicit PUBLIC EXECUTE or Data API grants.
ALTER DEFAULT PRIVILEGES FOR ROLE app_writer
  REVOKE ALL PRIVILEGES ON FUNCTIONS FROM PUBLIC, anon, authenticated, service_role, app_runtime, app_owner, app_catalog_reader;
ALTER DEFAULT PRIVILEGES FOR ROLE app_writer
  REVOKE ALL PRIVILEGES ON TABLES FROM PUBLIC, anon, authenticated, service_role, app_runtime, app_owner, app_catalog_reader;
ALTER DEFAULT PRIVILEGES FOR ROLE app_writer
  REVOKE ALL PRIVILEGES ON SEQUENCES FROM PUBLIC, anon, authenticated, service_role, app_runtime, app_owner, app_catalog_reader;

-- Internal helper: SECURITY INVOKER, NOT granted to app_runtime or PUBLIC.
CREATE FUNCTION app.cart_writer_buyer_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
  SELECT r.user_id
  FROM app.user_roles r
  WHERE pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND pg_catalog.current_setting('app.actor_id', true) ~ '^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    AND pg_catalog.current_setting('app.actor_id', true) <> '00000000-0000-0000-0000-000000000000'
    AND r.user_id::text = pg_catalog.current_setting('app.actor_id', true)
    AND r.role IN ('customer', 'seller')
  LIMIT 1
$$;

-- Proposed allowlist entrypoint 1: check whether current actor has Buyer access.
CREATE FUNCTION app.cart_has_buyer_access() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
  SELECT app.cart_writer_buyer_id() IS NOT NULL
$$;

-- Proposed allowlist entrypoint 2: read caller's own multi-seller cart.
CREATE FUNCTION app.read_own_cart() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
DECLARE
  buyer uuid := app.cart_writer_buyer_id();
BEGIN
  IF buyer IS NULL THEN
    RAISE EXCEPTION 'Cart access denied' USING ERRCODE = 'P0C02';
  END IF;

  RETURN (
    WITH sellable AS (
      SELECT p.id, p.shop_id, p.category_id, p.name,
             p.price_amount::text AS price_amount,
             p.stock_quantity > 0 AS in_stock
      FROM app.products p
      JOIN app.categories cat ON cat.id = p.category_id AND cat.is_active
      JOIN app.shops s ON s.id = p.shop_id
      WHERE p.status = 'active'
        AND p.moderation_hidden_at IS NULL
        AND EXISTS (
          SELECT 1 FROM app.user_roles r
          WHERE r.user_id = s.owner_id AND r.role = 'seller'
        )
        AND EXISTS (
          SELECT 1 FROM app.product_images img
          WHERE img.product_id = p.id
        )
    )
    SELECT pg_catalog.jsonb_build_object(
      'items',
      coalesce(
        pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'id', i.id,
            'product_id', i.product_id,
            'shop_id', p.shop_id,
            'quantity', i.quantity,
            'availability', CASE
              WHEN v.id IS NULL THEN 'unavailable'
              WHEN v.in_stock THEN 'available'
              ELSE 'out_of_stock'
            END,
            'product', CASE
              WHEN v.id IS NOT NULL THEN pg_catalog.jsonb_build_object(
                'id', v.id,
                'shop_id', v.shop_id,
                'category_id', v.category_id,
                'name', v.name,
                'price_amount', v.price_amount,
                'thumbnail_url', NULL,
                'in_stock', v.in_stock
              )
            END
          ) ORDER BY i.id
        ),
        '[]'::jsonb
      )
    )
    FROM app.carts c
    JOIN app.cart_items i ON i.cart_id = c.id
    JOIN app.products p ON p.id = i.product_id
    LEFT JOIN sellable v ON v.id = p.id
    WHERE c.customer_id = buyer
  );
END;
$$;

-- Proposed allowlist entrypoint 3: set absolute quantity for one product in caller's cart.
CREATE FUNCTION app.set_cart_quantity(target_product uuid, requested_quantity integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
DECLARE
  buyer uuid := app.cart_writer_buyer_id();
  parent uuid;
  sellable boolean;
  changed boolean := false;
BEGIN
  IF buyer IS NULL THEN
    RAISE EXCEPTION 'Cart access denied' USING ERRCODE = 'P0C02';
  END IF;
  IF target_product IS NULL OR requested_quantity IS NULL OR requested_quantity < 0 THEN
    RAISE EXCEPTION 'Invalid cart input' USING ERRCODE = '22023';
  END IF;

  IF requested_quantity > 0 THEN
    INSERT INTO app.carts (customer_id) VALUES (buyer)
    ON CONFLICT (customer_id) DO NOTHING;
  END IF;

  -- Lock parent cart row first to serialize concurrent cart mutations per buyer.
  SELECT id INTO parent
  FROM app.carts
  WHERE customer_id = buyer
  FOR NO KEY UPDATE;

  IF parent IS NULL THEN
    RETURN app.read_own_cart();
  END IF;

  IF requested_quantity = 0 THEN
    DELETE FROM app.cart_items
    WHERE cart_id = parent AND product_id = target_product;
    changed := FOUND;
  ELSE
    WITH available AS MATERIALIZED (
      SELECT p.id
      FROM app.products p
      JOIN app.categories cat ON cat.id = p.category_id AND cat.is_active
      JOIN app.shops s ON s.id = p.shop_id
      WHERE p.id = target_product
        AND p.status = 'active'
        AND p.moderation_hidden_at IS NULL
        AND EXISTS (
          SELECT 1 FROM app.user_roles r
          WHERE r.user_id = s.owner_id AND r.role = 'seller'
        )
        AND EXISTS (
          SELECT 1 FROM app.product_images img
          WHERE img.product_id = p.id
        )
    ),
    written AS (
      INSERT INTO app.cart_items AS existing (cart_id, product_id, quantity)
      SELECT parent, id, requested_quantity FROM available
      ON CONFLICT (cart_id, product_id) DO UPDATE
        SET quantity = excluded.quantity,
            updated_at = pg_catalog.statement_timestamp()
        WHERE existing.quantity IS DISTINCT FROM excluded.quantity
      RETURNING id
    )
    SELECT EXISTS (SELECT 1 FROM available), EXISTS (SELECT 1 FROM written)
    INTO sellable, changed;

    IF NOT sellable THEN
      RAISE EXCEPTION 'Product unavailable' USING ERRCODE = 'P0C01';
    END IF;
  END IF;

  IF changed THEN
    UPDATE app.carts
    SET updated_at = pg_catalog.statement_timestamp()
    WHERE id = parent;
  END IF;

  RETURN app.read_own_cart();
END;
$$;

-- Explicit defense-in-depth REVOKE on every routine and narrow EXECUTE allowlist.
REVOKE ALL ON FUNCTION
  app.cart_writer_buyer_id(),
  app.cart_has_buyer_access(),
  app.read_own_cart(),
  app.set_cart_quantity(uuid, integer)
FROM PUBLIC, anon, authenticated, service_role, app_runtime, app_owner, app_catalog_reader;

GRANT EXECUTE ON FUNCTION
  app.cart_has_buyer_access(),
  app.read_own_cart(),
  app.set_cart_quantity(uuid, integer)
TO app_runtime;

-- Remove temporary schema CREATE privilege from app_writer and SET privilege from migration login.
SET LOCAL ROLE app_owner;
REVOKE CREATE ON SCHEMA app FROM app_writer;

SET LOCAL ROLE NONE;
GRANT app_writer TO CURRENT_USER WITH INHERIT FALSE, SET FALSE;
