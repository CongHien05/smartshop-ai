-- Sprint 6D: Buyer & Seller Order Management RLS, least-privilege app_writer grants,
-- and allowlisted SECURITY DEFINER order routines (DB Design §8, §10; API Design §4.4, §5; R07 Option A).
-- Run as the migration principal in one transaction.
SET LOCAL ROLE app_owner;
SET LOCAL search_path = pg_catalog;

DO $baseline$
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
     OR has_any_column_privilege('app_writer', 'app.orders', 'UPDATE')
     OR has_any_column_privilege('app_writer', 'app.order_items', 'SELECT, UPDATE')
     OR has_table_privilege('app_writer', 'app.orders', 'DELETE')
     OR has_table_privilege('app_writer', 'app.order_items', 'DELETE')
     OR has_table_privilege('app_runtime', 'app.orders', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     OR has_table_privilege('app_runtime', 'app.order_items', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     OR has_schema_privilege('app_writer', 'app', 'CREATE')
     OR EXISTS (
       SELECT 1 FROM unnest(ARRAY['anon', 'authenticated', 'service_role']) AS api(role_name)
       WHERE has_schema_privilege(api.role_name, 'app', 'USAGE, CREATE')
     ) THEN
    RAISE EXCEPTION 'Orders Management RLS requires the sealed Sprint 6C Checkout baseline' USING ERRCODE = '42501';
  END IF;

  SELECT array_agg(p.oid::regprocedure::text ORDER BY p.oid::regprocedure::text COLLATE "C")
  INTO callable_fns
  FROM pg_proc p
  WHERE p.pronamespace = 'app'::regnamespace
    AND has_function_privilege('app_runtime', p.oid, 'EXECUTE');

  IF callable_fns IS DISTINCT FROM expected_callable_fns THEN
    RAISE EXCEPTION 'Unexpected app_runtime EXECUTE allowlist before Sprint 6D: %', callable_fns USING ERRCODE = '42501';
  END IF;
END
$baseline$;

SET LOCAL ROLE NONE;
GRANT app_writer TO CURRENT_USER WITH INHERIT FALSE, SET TRUE;

SET LOCAL ROLE app_owner;
GRANT CREATE ON SCHEMA app TO app_writer;

-- Least-privilege column grants for app_writer on app.orders & app.order_items.
-- app_runtime receives ZERO new table or column privileges; no DELETE, no UPDATE on
-- immutable columns (buyer_id, shop_id, checkout_request_id, total_amount, shipping_*).
GRANT SELECT (payment_method, total_amount, shipping_name, shipping_phone, shipping_address, created_at, updated_at),
      UPDATE (status, updated_at)
  ON app.orders TO app_writer;

GRANT SELECT (order_id, product_id, shop_id, product_name, unit_price, quantity)
  ON app.order_items TO app_writer;

-- Seller read policy on app.orders: only authenticated Seller who owns the shop.
CREATE POLICY writer_seller_orders_select ON app.orders
  FOR SELECT TO app_writer
  USING (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND EXISTS (
      SELECT 1
      FROM app.shops s
      JOIN app.user_roles r ON r.user_id = s.owner_id AND r.role = 'seller'
      WHERE s.id = app.orders.shop_id
        AND s.owner_id::text = pg_catalog.current_setting('app.actor_id', true)
    )
  );

-- Buyer cancel policy on app.orders: USING scopes to caller's own order so
-- SELECT ... FOR UPDATE can distinguish 200 idempotent 'cancelled' and 409 conflicts;
-- WITH CHECK restricts writes strictly to status = 'cancelled'.
CREATE POLICY writer_buyer_orders_cancel_update ON app.orders
  FOR UPDATE TO app_writer
  USING (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND buyer_id::text = pg_catalog.current_setting('app.actor_id', true)
    AND EXISTS (
      SELECT 1 FROM app.user_roles r
      WHERE r.user_id = app.orders.buyer_id
        AND r.role IN ('customer', 'seller')
    )
  )
  WITH CHECK (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND buyer_id::text = pg_catalog.current_setting('app.actor_id', true)
    AND status = 'cancelled'
    AND EXISTS (
      SELECT 1 FROM app.user_roles r
      WHERE r.user_id = app.orders.buyer_id
        AND r.role IN ('customer', 'seller')
    )
  );

-- Seller status progression policy on app.orders: USING scopes to owned shop so
-- SELECT ... FOR UPDATE can distinguish 200 idempotent 'delivered' and 409 conflicts;
-- WITH CHECK restricts writes strictly to ('confirmed', 'shipping', 'delivered').
CREATE POLICY writer_seller_orders_advance_update ON app.orders
  FOR UPDATE TO app_writer
  USING (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND EXISTS (
      SELECT 1
      FROM app.shops s
      JOIN app.user_roles r ON r.user_id = s.owner_id AND r.role = 'seller'
      WHERE s.id = app.orders.shop_id
        AND s.owner_id::text = pg_catalog.current_setting('app.actor_id', true)
    )
  )
  WITH CHECK (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND status IN ('confirmed', 'shipping', 'delivered')
    AND EXISTS (
      SELECT 1
      FROM app.shops s
      JOIN app.user_roles r ON r.user_id = s.owner_id AND r.role = 'seller'
      WHERE s.id = app.orders.shop_id
        AND s.owner_id::text = pg_catalog.current_setting('app.actor_id', true)
    )
  );

-- Order items read policy inherits strict Buyer or Seller ownership from app.orders.
CREATE POLICY writer_orders_items_select ON app.order_items
  FOR SELECT TO app_writer
  USING (
    EXISTS (
      SELECT 1 FROM app.orders o
      WHERE o.id = app.order_items.order_id
    )
  );

-- Narrow product SELECT & stock restore UPDATE policies for Buyer cancellation of a pending order
-- (permits restoring stock on hidden/moderated products per DB Design §10.1 & TC-ORDER-04,
-- strictly scoped to products referenced by the caller's own pending order).
CREATE POLICY writer_order_cancel_products_select ON app.products
  FOR SELECT TO app_writer
  USING (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND EXISTS (
      SELECT 1
      FROM app.order_items oi
      JOIN app.orders o ON o.id = oi.order_id
      WHERE oi.product_id = app.products.id
        AND oi.shop_id = app.products.shop_id
        AND o.buyer_id::text = pg_catalog.current_setting('app.actor_id', true)
        AND o.status = 'pending'
    )
  );

CREATE POLICY writer_order_cancel_products_stock_update ON app.products
  FOR UPDATE TO app_writer
  USING (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND EXISTS (
      SELECT 1
      FROM app.order_items oi
      JOIN app.orders o ON o.id = oi.order_id
      WHERE oi.product_id = app.products.id
        AND oi.shop_id = app.products.shop_id
        AND o.buyer_id::text = pg_catalog.current_setting('app.actor_id', true)
        AND o.status = 'pending'
    )
  )
  WITH CHECK (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND stock_quantity >= 0
    AND EXISTS (
      SELECT 1
      FROM app.order_items oi
      JOIN app.orders o ON o.id = oi.order_id
      WHERE oi.product_id = app.products.id
        AND oi.shop_id = app.products.shop_id
        AND o.buyer_id::text = pg_catalog.current_setting('app.actor_id', true)
        AND o.status = 'pending'
    )
  );

SET LOCAL ROLE app_writer;
SET LOCAL search_path = pg_catalog, pg_temp;

-- Internal SECURITY INVOKER helper (NOT in app_runtime allowlist): resolves verified Seller shop_id.
CREATE FUNCTION app.seller_writer_shop_id() RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY INVOKER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  actor_kind text := pg_catalog.current_setting('app.actor_kind', true);
  raw_actor text := pg_catalog.current_setting('app.actor_id', true);
  actor uuid;
  v_shop_id uuid;
BEGIN
  IF actor_kind IS DISTINCT FROM 'authenticated'
     OR raw_actor IS NULL
     OR raw_actor !~ '^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
     OR raw_actor = '00000000-0000-0000-0000-000000000000' THEN
    RETURN NULL;
  END IF;

  actor := raw_actor::uuid;

  SELECT s.id INTO v_shop_id
  FROM app.shops s
  JOIN app.user_roles r ON r.user_id = s.owner_id AND r.role = 'seller'
  WHERE s.owner_id = actor;

  RETURN v_shop_id;
END;
$$;

-- Allowlist entrypoint 1: Seller access check for Edge router authorize('S').
CREATE FUNCTION app.seller_has_shop_access() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
  SELECT app.seller_writer_shop_id() IS NOT NULL;
$$;

-- Allowlist entrypoint 2: Buyer order history list (OrderSummary, no shipping).
CREATE FUNCTION app.list_buyer_orders(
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
  buyer uuid := app.cart_writer_buyer_id();
  v_rows jsonb;
BEGIN
  IF buyer IS NULL THEN
    RAISE EXCEPTION 'Order access denied' USING ERRCODE = 'P0C02';
  END IF;
  IF (p_status IS NOT NULL AND p_status NOT IN ('pending', 'confirmed', 'shipping', 'delivered', 'cancelled'))
     OR p_limit IS NULL OR p_limit < 1 OR p_limit > 50
     OR (p_after_created_at IS NULL) <> (p_after_id IS NULL) THEN
    RAISE EXCEPTION 'Invalid order list parameters' USING ERRCODE = '22023';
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
    WHERE o.buyer_id = buyer
      AND (p_status IS NULL OR o.status = p_status)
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

-- Allowlist entrypoint 3: Buyer order detail (OrderDetail with full shipping snapshot).
CREATE FUNCTION app.read_buyer_order(p_order_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
DECLARE
  buyer uuid := app.cart_writer_buyer_id();
  v_order record;
  v_items jsonb;
BEGIN
  IF buyer IS NULL THEN
    RAISE EXCEPTION 'Order access denied' USING ERRCODE = 'P0C02';
  END IF;
  IF p_order_id IS NULL THEN
    RAISE EXCEPTION 'Invalid order id' USING ERRCODE = '22023';
  END IF;

  SELECT o.id, o.shop_id, o.status, o.payment_method, o.total_amount, o.created_at,
         o.shipping_name, o.shipping_phone, o.shipping_address
  INTO v_order
  FROM app.orders o
  WHERE o.id = p_order_id
    AND o.buyer_id = buyer;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found' USING ERRCODE = 'P0A01';
  END IF;

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'product_id', oi.product_id,
        'product_name', oi.product_name,
        'unit_price', oi.unit_price::text,
        'quantity', oi.quantity
      )
      ORDER BY oi.product_id ASC
    ),
    '[]'::jsonb
  )
  INTO v_items
  FROM app.order_items oi
  WHERE oi.order_id = v_order.id;

  RETURN pg_catalog.jsonb_build_object(
    'id', v_order.id,
    'shop_id', v_order.shop_id,
    'status', v_order.status,
    'payment_method', v_order.payment_method,
    'total_amount', v_order.total_amount::text,
    'currency', 'VND',
    'created_at', pg_catalog.to_char(v_order.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    'items', v_items,
    'shipping', pg_catalog.jsonb_build_object(
      'recipient_name', v_order.shipping_name,
      'recipient_phone', v_order.shipping_phone,
      'address_text', v_order.shipping_address
    )
  );
END;
$$;

-- Allowlist entrypoint 4: Buyer atomic cancel + stock restore (including hidden products).
-- Lock order per DB Design §10.1: orders (FOR UPDATE) -> products (FOR NO KEY UPDATE, id ASC).
CREATE FUNCTION app.cancel_buyer_order(p_order_id uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
DECLARE
  buyer uuid := app.cart_writer_buyer_id();
  v_order record;
  v_item_count integer;
  v_locked_count integer;
  v_overflow boolean;
  v_restored_count integer;
  v_updated_orders integer;
BEGIN
  IF buyer IS NULL THEN
    RAISE EXCEPTION 'Order access denied' USING ERRCODE = 'P0C02';
  END IF;
  IF p_order_id IS NULL THEN
    RAISE EXCEPTION 'Invalid order id' USING ERRCODE = '22023';
  END IF;

  -- Step 1: Lock the order row exclusively.
  SELECT o.id, o.status
  INTO v_order
  FROM app.orders o
  WHERE o.id = p_order_id
    AND o.buyer_id = buyer
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found' USING ERRCODE = 'P0A01';
  END IF;

  -- Idempotent repeat cancel: already cancelled -> return current state without touching stock.
  IF v_order.status = 'cancelled' THEN
    RETURN pg_catalog.jsonb_build_object(
      'order_id', v_order.id,
      'status', 'cancelled'
    );
  END IF;

  IF v_order.status <> 'pending' THEN
    RAISE EXCEPTION 'Order cannot be cancelled in current state' USING ERRCODE = 'P0O01';
  END IF;

  -- Step 2: Lock referenced products in deterministic id ASC order while order is still pending.
  SELECT pg_catalog.count(*)::integer
  INTO v_item_count
  FROM app.order_items oi
  WHERE oi.order_id = v_order.id;

  IF v_item_count < 1 THEN
    RAISE EXCEPTION 'Order has no items' USING ERRCODE = 'P0O01';
  END IF;

  WITH locked_products AS MATERIALIZED (
    SELECT p.id, p.stock_quantity
    FROM app.products p
    WHERE p.id IN (
      SELECT oi.product_id
      FROM app.order_items oi
      WHERE oi.order_id = v_order.id
    )
    ORDER BY p.id ASC
    FOR NO KEY UPDATE
  )
  SELECT
    pg_catalog.count(*)::integer,
    pg_catalog.bool_or(lp.stock_quantity::bigint + oi.quantity::bigint > 2147483647)
  INTO v_locked_count, v_overflow
  FROM locked_products lp
  JOIN app.order_items oi
    ON oi.order_id = v_order.id
   AND oi.product_id = lp.id;

  IF v_locked_count <> v_item_count THEN
    RAISE EXCEPTION 'Unable to lock order products for restock' USING ERRCODE = 'P0O01';
  END IF;
  IF COALESCE(v_overflow, false) THEN
    RAISE EXCEPTION 'Restored stock exceeds integer limit' USING ERRCODE = 'P0O02';
  END IF;

  -- Step 3: Restore exact snapshot quantities (while order status is still 'pending' for RLS).
  UPDATE app.products p
  SET stock_quantity = p.stock_quantity + oi.quantity,
      updated_at = pg_catalog.now()
  FROM app.order_items oi
  WHERE oi.order_id = v_order.id
    AND p.id = oi.product_id
    AND p.shop_id = oi.shop_id;
  GET DIAGNOSTICS v_restored_count = ROW_COUNT;

  IF v_restored_count <> v_item_count THEN
    RAISE EXCEPTION 'Restock count mismatch' USING ERRCODE = 'P0O01';
  END IF;

  -- Step 4: Transition order status pending -> cancelled atomically in the same transaction.
  UPDATE app.orders
  SET status = 'cancelled',
      updated_at = pg_catalog.now()
  WHERE id = v_order.id
    AND buyer_id = buyer
    AND status = 'pending';
  GET DIAGNOSTICS v_updated_orders = ROW_COUNT;

  IF v_updated_orders <> 1 THEN
    RAISE EXCEPTION 'Order status changed concurrently' USING ERRCODE = 'P0O01';
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'order_id', v_order.id,
    'status', 'cancelled'
  );
END;
$$;

-- Allowlist entrypoint 5: Seller shop orders list (OrderSummary, strictly no shipping/buyer PII).
CREATE FUNCTION app.list_seller_orders(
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
  v_shop_id uuid := app.seller_writer_shop_id();
  v_rows jsonb;
BEGIN
  IF v_shop_id IS NULL THEN
    RAISE EXCEPTION 'Seller order access denied' USING ERRCODE = 'P0C02';
  END IF;
  IF (p_status IS NOT NULL AND p_status NOT IN ('pending', 'confirmed', 'shipping', 'delivered', 'cancelled'))
     OR p_limit IS NULL OR p_limit < 1 OR p_limit > 50
     OR (p_after_created_at IS NULL) <> (p_after_id IS NULL) THEN
    RAISE EXCEPTION 'Invalid seller order list parameters' USING ERRCODE = '22023';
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
    WHERE o.shop_id = v_shop_id
      AND (p_status IS NULL OR o.status = p_status)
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

-- Allowlist entrypoint 6: Seller order detail with R07 Option A shipping projection
-- (shipping snapshot exposed ONLY for 'confirmed' and 'shipping' orders; NULL otherwise).
CREATE FUNCTION app.read_seller_order(p_order_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
DECLARE
  v_shop_id uuid := app.seller_writer_shop_id();
  v_order record;
  v_items jsonb;
BEGIN
  IF v_shop_id IS NULL THEN
    RAISE EXCEPTION 'Seller order access denied' USING ERRCODE = 'P0C02';
  END IF;
  IF p_order_id IS NULL THEN
    RAISE EXCEPTION 'Invalid order id' USING ERRCODE = '22023';
  END IF;

  SELECT o.id, o.shop_id, o.status, o.payment_method, o.total_amount, o.created_at,
         o.shipping_name, o.shipping_phone, o.shipping_address
  INTO v_order
  FROM app.orders o
  WHERE o.id = p_order_id
    AND o.shop_id = v_shop_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found' USING ERRCODE = 'P0A01';
  END IF;

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'product_id', oi.product_id,
        'product_name', oi.product_name,
        'unit_price', oi.unit_price::text,
        'quantity', oi.quantity
      )
      ORDER BY oi.product_id ASC
    ),
    '[]'::jsonb
  )
  INTO v_items
  FROM app.order_items oi
  WHERE oi.order_id = v_order.id;

  RETURN pg_catalog.jsonb_build_object(
    'id', v_order.id,
    'shop_id', v_order.shop_id,
    'status', v_order.status,
    'payment_method', v_order.payment_method,
    'total_amount', v_order.total_amount::text,
    'currency', 'VND',
    'created_at', pg_catalog.to_char(v_order.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    'items', v_items,
    'shipping', CASE
      WHEN v_order.status IN ('confirmed', 'shipping') THEN pg_catalog.jsonb_build_object(
        'recipient_name', v_order.shipping_name,
        'recipient_phone', v_order.shipping_phone,
        'address_text', v_order.shipping_address
      )
      ELSE NULL
    END
  );
END;
$$;

-- Allowlist entrypoint 7: Seller single-step status progression (DB Design §10, API §4.4).
CREATE FUNCTION app.advance_seller_order(
  p_order_id uuid,
  p_target_status text
) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
DECLARE
  v_shop_id uuid := app.seller_writer_shop_id();
  v_order record;
  v_valid_next boolean;
  v_updated integer;
BEGIN
  IF v_shop_id IS NULL THEN
    RAISE EXCEPTION 'Seller order access denied' USING ERRCODE = 'P0C02';
  END IF;
  IF p_order_id IS NULL
     OR p_target_status IS NULL
     OR p_target_status NOT IN ('confirmed', 'shipping', 'delivered') THEN
    RAISE EXCEPTION 'Invalid order status update input' USING ERRCODE = '22023';
  END IF;

  SELECT o.id, o.status
  INTO v_order
  FROM app.orders o
  WHERE o.id = p_order_id
    AND o.shop_id = v_shop_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found' USING ERRCODE = 'P0A01';
  END IF;

  -- Idempotent repeat when order is already at the exact requested target status.
  IF v_order.status = p_target_status THEN
    RETURN pg_catalog.jsonb_build_object(
      'order_id', v_order.id,
      'status', v_order.status
    );
  END IF;

  v_valid_next :=
    (v_order.status = 'pending' AND p_target_status = 'confirmed')
    OR (v_order.status = 'confirmed' AND p_target_status = 'shipping')
    OR (v_order.status = 'shipping' AND p_target_status = 'delivered');

  IF NOT v_valid_next THEN
    RAISE EXCEPTION 'Invalid order state transition' USING ERRCODE = 'P0O01';
  END IF;

  UPDATE app.orders
  SET status = p_target_status,
      updated_at = pg_catalog.now()
  WHERE id = v_order.id
    AND shop_id = v_shop_id
    AND status = v_order.status;
  GET DIAGNOSTICS v_updated = ROW_COUNT;

  IF v_updated <> 1 THEN
    RAISE EXCEPTION 'Order status changed concurrently' USING ERRCODE = 'P0O01';
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'order_id', v_order.id,
    'status', p_target_status
  );
END;
$$;

-- Explicit least-privilege EXECUTE allowlist: revoke PUBLIC/Data API roles, grant ONLY the 7 entrypoints.
REVOKE ALL ON FUNCTION
  app.seller_writer_shop_id(),
  app.seller_has_shop_access(),
  app.list_buyer_orders(text, integer, timestamptz, uuid),
  app.read_buyer_order(uuid),
  app.cancel_buyer_order(uuid),
  app.list_seller_orders(text, integer, timestamptz, uuid),
  app.read_seller_order(uuid),
  app.advance_seller_order(uuid, text)
  FROM PUBLIC, anon, authenticated, service_role, app_runtime;

GRANT EXECUTE ON FUNCTION
  app.seller_has_shop_access(),
  app.list_buyer_orders(text, integer, timestamptz, uuid),
  app.read_buyer_order(uuid),
  app.cancel_buyer_order(uuid),
  app.list_seller_orders(text, integer, timestamptz, uuid),
  app.read_seller_order(uuid),
  app.advance_seller_order(uuid, text)
  TO app_runtime;

SET LOCAL ROLE app_owner;
REVOKE CREATE ON SCHEMA app FROM app_writer;

SET LOCAL ROLE NONE;
REVOKE app_writer FROM CURRENT_USER;
