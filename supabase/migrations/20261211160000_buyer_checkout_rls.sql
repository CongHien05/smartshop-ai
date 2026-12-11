-- Sprint 6C: Buyer Checkout RLS, least-privilege app_writer grants, and
-- allowlisted SECURITY DEFINER checkout routines (DB Design §9-10, API Design §7).
-- Run as the migration principal in one transaction.
SET LOCAL ROLE app_owner;
SET LOCAL search_path = pg_catalog;

DO $baseline$
DECLARE
  callable_fns text[];
  expected_callable_fns constant text[] := ARRAY[
    'app.cart_has_buyer_access()',
    'app.create_address(text,text,text)',
    'app.list_own_addresses(integer,timestamp with time zone,uuid)',
    'app.read_own_cart()',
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
           AND pg_get_expr(p.polwithcheck, p.polrelid) = 'false') <> 8
     OR EXISTS (
       SELECT 1 FROM unnest(ARRAY['checkout_requests', 'orders', 'order_items']) AS t(name)
       WHERE has_table_privilege('app_writer', ('app.' || t.name)::regclass, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
          OR has_any_column_privilege('app_writer', ('app.' || t.name)::regclass, 'SELECT, INSERT, UPDATE, REFERENCES')
          OR has_table_privilege('app_runtime', ('app.' || t.name)::regclass, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
          OR has_any_column_privilege('app_runtime', ('app.' || t.name)::regclass, 'SELECT, INSERT, UPDATE, REFERENCES')
     )
     OR has_any_column_privilege('app_writer', 'app.products', 'INSERT, UPDATE')
     OR has_schema_privilege('app_writer', 'app', 'CREATE')
     OR EXISTS (
       SELECT 1 FROM unnest(ARRAY['anon', 'authenticated', 'service_role']) AS api(role_name)
       WHERE has_schema_privilege(api.role_name, 'app', 'USAGE, CREATE')
     ) THEN
    RAISE EXCEPTION 'Buyer Checkout RLS requires the sealed Sprint 6B Addresses baseline' USING ERRCODE = '42501';
  END IF;

  SELECT array_agg(p.oid::regprocedure::text ORDER BY p.oid::regprocedure::text COLLATE "C")
  INTO callable_fns
  FROM pg_proc p
  WHERE p.pronamespace = 'app'::regnamespace
    AND has_function_privilege('app_runtime', p.oid, 'EXECUTE');

  IF callable_fns IS DISTINCT FROM expected_callable_fns THEN
    RAISE EXCEPTION 'Unexpected app_runtime EXECUTE allowlist before Sprint 6C: %', callable_fns USING ERRCODE = '42501';
  END IF;
END
$baseline$;

SET LOCAL ROLE NONE;
GRANT app_writer TO CURRENT_USER WITH INHERIT FALSE, SET TRUE;

SET LOCAL ROLE app_owner;
GRANT CREATE ON SCHEMA app TO app_writer;

-- Least-privilege column grants for app_writer on Checkout tables.
-- app_runtime receives ZERO new table or column privileges.
GRANT SELECT (id, customer_id, idempotency_key, hash_version, request_hash, status, result_code, finished_at, replay_until),
      INSERT (customer_id, idempotency_key, hash_version, request_hash, status),
      UPDATE (status, result_code, finished_at, replay_until)
  ON app.checkout_requests TO app_writer;

GRANT SELECT (id, buyer_id, shop_id, checkout_request_id, status),
      INSERT (buyer_id, shop_id, checkout_request_id, status, payment_method, total_amount,
              shipping_name, shipping_phone, shipping_address)
  ON app.orders TO app_writer;

GRANT INSERT (order_id, product_id, shop_id, product_name, unit_price, quantity)
  ON app.order_items TO app_writer;

-- Narrow stock decrement permission on app.products (no price/name/status/shop/moderation updates).
GRANT UPDATE (stock_quantity, updated_at) ON app.products TO app_writer;

-- Lift restrictive barrier ONLY for app_writer on checkout_requests, orders, order_items.
-- app_runtime keeps all 15 barriers; app_writer keeps 5 barriers (audit_logs, profiles,
-- seller_applications, video_products, videos).
ALTER POLICY t013_pending_verified_context ON app.checkout_requests TO app_runtime;
ALTER POLICY t013_pending_verified_context ON app.orders TO app_runtime;
ALTER POLICY t013_pending_verified_context ON app.order_items TO app_runtime;

CREATE POLICY writer_checkout_requests_select ON app.checkout_requests
  FOR SELECT TO app_writer
  USING (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND customer_id::text = pg_catalog.current_setting('app.actor_id', true)
    AND EXISTS (
      SELECT 1 FROM app.user_roles r
      WHERE r.user_id = app.checkout_requests.customer_id
        AND r.role IN ('customer', 'seller')
    )
  );

CREATE POLICY writer_checkout_requests_insert ON app.checkout_requests
  FOR INSERT TO app_writer
  WITH CHECK (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND customer_id::text = pg_catalog.current_setting('app.actor_id', true)
    AND EXISTS (
      SELECT 1 FROM app.user_roles r
      WHERE r.user_id = app.checkout_requests.customer_id
        AND r.role IN ('customer', 'seller')
    )
  );

CREATE POLICY writer_checkout_requests_update ON app.checkout_requests
  FOR UPDATE TO app_writer
  USING (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND customer_id::text = pg_catalog.current_setting('app.actor_id', true)
    AND EXISTS (
      SELECT 1 FROM app.user_roles r
      WHERE r.user_id = app.checkout_requests.customer_id
        AND r.role IN ('customer', 'seller')
    )
  )
  WITH CHECK (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND customer_id::text = pg_catalog.current_setting('app.actor_id', true)
    AND EXISTS (
      SELECT 1 FROM app.user_roles r
      WHERE r.user_id = app.checkout_requests.customer_id
        AND r.role IN ('customer', 'seller')
    )
  );

CREATE POLICY writer_checkout_orders_select ON app.orders
  FOR SELECT TO app_writer
  USING (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND buyer_id::text = pg_catalog.current_setting('app.actor_id', true)
    AND EXISTS (
      SELECT 1 FROM app.user_roles r
      WHERE r.user_id = app.orders.buyer_id
        AND r.role IN ('customer', 'seller')
    )
  );

CREATE POLICY writer_checkout_orders_insert ON app.orders
  FOR INSERT TO app_writer
  WITH CHECK (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND buyer_id::text = pg_catalog.current_setting('app.actor_id', true)
    AND EXISTS (
      SELECT 1 FROM app.user_roles r
      WHERE r.user_id = app.orders.buyer_id
        AND r.role IN ('customer', 'seller')
    )
  );

CREATE POLICY writer_checkout_order_items_insert ON app.order_items
  FOR INSERT TO app_writer
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM app.orders o
      WHERE o.id = app.order_items.order_id
        AND o.buyer_id::text = pg_catalog.current_setting('app.actor_id', true)
    )
  );

-- Narrow stock update RLS per DB Design §8.1: app_writer may only update stock
-- on active, unmoderated products currently linked from the caller's own cart.
CREATE POLICY writer_checkout_products_stock_update ON app.products
  FOR UPDATE TO app_writer
  USING (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND status = 'active'
    AND moderation_hidden_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM app.cart_items ci
      JOIN app.carts c ON c.id = ci.cart_id
      WHERE ci.product_id = app.products.id
        AND c.customer_id::text = pg_catalog.current_setting('app.actor_id', true)
    )
  )
  WITH CHECK (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND status = 'active'
    AND moderation_hidden_at IS NULL
    AND stock_quantity >= 0
  );

SET LOCAL ROLE app_writer;
SET LOCAL search_path = pg_catalog, pg_temp;

-- Allowlist entrypoint 1: validate selection, address, single shop, stock and compute exact VND quote.
CREATE FUNCTION app.quote_checkout(
  p_cart_item_ids uuid[],
  p_address_id uuid,
  p_payment_method text
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
DECLARE
  buyer uuid := app.cart_writer_buyer_id();
  v_cart_id uuid;
  v_selected_count integer;
  v_unique_count integer;
  v_shop_count integer;
  v_shop_id uuid;
  v_unavailable boolean;
  v_insufficient boolean;
  v_total_num numeric;
  v_items jsonb;
BEGIN
  IF buyer IS NULL THEN
    RAISE EXCEPTION 'Checkout access denied' USING ERRCODE = 'P0C02';
  END IF;
  IF p_payment_method NOT IN ('demo_cod', 'demo_paid') OR p_address_id IS NULL THEN
    RAISE EXCEPTION 'Invalid checkout input' USING ERRCODE = '22023';
  END IF;
  IF p_cart_item_ids IS NULL OR pg_catalog.cardinality(p_cart_item_ids) = 0 THEN
    RAISE EXCEPTION 'Empty cart selection' USING ERRCODE = 'P0V01';
  END IF;
  SELECT count(DISTINCT x)::integer INTO v_unique_count
  FROM unnest(p_cart_item_ids) AS t(x)
  WHERE x IS NOT NULL;
  IF v_unique_count <> pg_catalog.cardinality(p_cart_item_ids) THEN
    RAISE EXCEPTION 'Duplicate or null cart item IDs' USING ERRCODE = 'P0V01';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM app.addresses a
    WHERE a.id = p_address_id AND a.customer_id = buyer
  ) THEN
    RAISE EXCEPTION 'Address not found' USING ERRCODE = 'P0A01';
  END IF;

  SELECT c.id INTO v_cart_id FROM app.carts c WHERE c.customer_id = buyer;
  IF v_cart_id IS NULL THEN
    RAISE EXCEPTION 'Cart selection invalid' USING ERRCODE = 'P0V01';
  END IF;

  WITH lines AS (
    SELECT ci.id AS cart_item_id,
           ci.product_id,
           ci.quantity,
           p.shop_id,
           p.name AS product_name,
           p.price_amount,
           p.stock_quantity,
           (
             p.status = 'active'
             AND p.moderation_hidden_at IS NULL
             AND EXISTS (SELECT 1 FROM app.categories cat WHERE cat.id = p.category_id AND cat.is_active)
             AND EXISTS (
               SELECT 1 FROM app.shops s
               JOIN app.user_roles r ON r.user_id = s.owner_id AND r.role = 'seller'
               WHERE s.id = p.shop_id
             )
             AND EXISTS (SELECT 1 FROM app.product_images img WHERE img.product_id = p.id)
           ) AS is_sellable
    FROM app.cart_items ci
    JOIN app.products p ON p.id = ci.product_id
    WHERE ci.cart_id = v_cart_id
      AND ci.id = ANY(p_cart_item_ids)
  )
  SELECT count(*)::integer,
         count(DISTINCT shop_id)::integer,
         min(shop_id::text)::uuid,
         bool_or(NOT is_sellable),
         bool_or(stock_quantity < quantity),
         sum(price_amount::numeric * quantity::numeric),
         pg_catalog.jsonb_agg(
           pg_catalog.jsonb_build_object(
             'cart_item_id', cart_item_id,
             'product_id', product_id,
             'product_name', product_name,
             'quantity', quantity,
             'unit_price', price_amount::text
           ) ORDER BY cart_item_id ASC
         )
  INTO v_selected_count, v_shop_count, v_shop_id, v_unavailable, v_insufficient, v_total_num, v_items
  FROM lines;

  IF v_selected_count IS DISTINCT FROM pg_catalog.cardinality(p_cart_item_ids) THEN
    RAISE EXCEPTION 'Cart selection invalid' USING ERRCODE = 'P0V01';
  END IF;
  IF v_shop_count <> 1 THEN
    RAISE EXCEPTION 'Multiple sellers in checkout selection' USING ERRCODE = 'P0V02';
  END IF;
  IF v_unavailable THEN
    RAISE EXCEPTION 'Product unavailable' USING ERRCODE = 'P0C01';
  END IF;
  IF v_insufficient THEN
    RAISE EXCEPTION 'Insufficient stock' USING ERRCODE = 'P0C03';
  END IF;
  IF v_total_num IS NULL OR v_total_num < 0 OR v_total_num > 9223372036854775807::numeric THEN
    RAISE EXCEPTION 'Order total out of range' USING ERRCODE = 'P0V03';
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'shop_id', v_shop_id,
    'total_amount', v_total_num::bigint::text,
    'items', v_items
  );
END;
$$;

-- Allowlist entrypoint 2: short coordination transaction to register or inspect
-- an idempotent checkout request per DB Design §9.2 Step 2.
CREATE FUNCTION app.register_checkout(
  p_idempotency_key uuid,
  p_request_hash bytea,
  p_hash_version smallint DEFAULT 1
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
DECLARE
  buyer uuid := app.cart_writer_buyer_id();
  v_req record;
  v_order_id uuid;
  v_attempts integer := 0;
BEGIN
  IF buyer IS NULL THEN
    RAISE EXCEPTION 'Checkout access denied' USING ERRCODE = 'P0C02';
  END IF;
  IF p_idempotency_key IS NULL
     OR p_request_hash IS NULL
     OR pg_catalog.octet_length(p_request_hash) <> 32
     OR p_hash_version IS NULL
     OR p_hash_version <= 0 THEN
    RAISE EXCEPTION 'Invalid checkout registration input' USING ERRCODE = '22023';
  END IF;

  LOOP
    v_attempts := v_attempts + 1;

    -- Read existing committed coordination row via lock-free MVCC SELECT first
    -- so retries during an active Tx 2 FOR UPDATE lock never wait inside
    -- INSERT ... ON CONFLICT index conflict checks.
    SELECT id, hash_version, request_hash, status, result_code, replay_until
    INTO v_req
    FROM app.checkout_requests
    WHERE customer_id = buyer
      AND idempotency_key = p_idempotency_key;

    EXIT WHEN FOUND;

    INSERT INTO app.checkout_requests (customer_id, idempotency_key, hash_version, request_hash, status)
    VALUES (buyer, p_idempotency_key, p_hash_version, p_request_hash, 'processing')
    ON CONFLICT (customer_id, idempotency_key) DO NOTHING
    RETURNING id, hash_version, request_hash, status, result_code, replay_until
    INTO v_req;

    IF FOUND THEN
      RETURN pg_catalog.jsonb_build_object(
        'action', 'proceed',
        'request_id', v_req.id
      );
    END IF;

    IF v_attempts >= 3 THEN
      RAISE EXCEPTION 'Unable to coordinate checkout key' USING ERRCODE = '40001';
    END IF;
  END LOOP;

  IF v_req.hash_version <> p_hash_version OR v_req.request_hash <> p_request_hash THEN
    RETURN pg_catalog.jsonb_build_object('action', 'conflict');
  END IF;

  IF v_req.status = 'processing' THEN
    RETURN pg_catalog.jsonb_build_object(
      'action', 'proceed',
      'request_id', v_req.id
    );
  END IF;

  IF pg_catalog.now() >= v_req.replay_until THEN
    RETURN pg_catalog.jsonb_build_object('action', 'expired');
  END IF;

  IF v_req.status = 'succeeded' THEN
    SELECT o.id INTO v_order_id
    FROM app.orders o
    WHERE o.checkout_request_id = v_req.id
      AND o.buyer_id = buyer;
    RETURN pg_catalog.jsonb_build_object(
      'action', 'succeeded',
      'order_id', v_order_id
    );
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'action', 'rejected',
    'result_code', v_req.result_code
  );
END;
$$;

-- Allowlist entrypoint 3: atomic business transaction per DB Design §9.2 & §10.1.
-- Lock order: checkout_requests (FOR UPDATE NOWAIT) -> carts -> cart_items (id ASC)
-- -> addresses (FOR KEY SHARE) -> products (FOR NO KEY UPDATE, id ASC).
CREATE FUNCTION app.finalize_checkout(
  p_request_id uuid,
  p_cart_item_ids uuid[],
  p_address_id uuid,
  p_payment_method text,
  p_quote_status text,
  p_expected_shop_id uuid,
  p_expected_items jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
DECLARE
  buyer uuid := app.cart_writer_buyer_id();
  v_req record;
  v_order_id uuid;
  v_cart_id uuid;
  v_addr record;
  v_now timestamptz;
  v_locked_cart_count integer;
  v_cart_mismatch boolean;
  v_product_ids uuid[];
  v_locked_prod_count integer;
  v_shop_mismatch boolean;
  v_unavailable boolean;
  v_price_changed boolean;
  v_insufficient boolean;
  v_total_num numeric;
  v_total_bigint bigint;
  v_updated_stock integer;
  v_deleted_lines integer;
BEGIN
  IF buyer IS NULL THEN
    RAISE EXCEPTION 'Checkout access denied' USING ERRCODE = 'P0C02';
  END IF;
  IF p_request_id IS NULL
     OR p_address_id IS NULL
     OR p_payment_method NOT IN ('demo_cod', 'demo_paid')
     OR p_quote_status NOT IN ('valid', 'expired', 'invalid')
     OR p_cart_item_ids IS NULL
     OR pg_catalog.cardinality(p_cart_item_ids) = 0 THEN
    RAISE EXCEPTION 'Invalid finalize checkout input' USING ERRCODE = '22023';
  END IF;

  -- Step 1: Acquire FOR UPDATE NOWAIT on the coordination row.
  BEGIN
    SELECT id, status, result_code, replay_until
    INTO v_req
    FROM app.checkout_requests
    WHERE id = p_request_id
      AND customer_id = buyer
    FOR UPDATE NOWAIT;
  EXCEPTION WHEN lock_not_available THEN
    -- Another transaction is actively processing this exact checkout request.
    RETURN pg_catalog.jsonb_build_object('state', 'processing');
  END;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Checkout request not found' USING ERRCODE = 'P0A01';
  END IF;

  -- Re-check state under lock in case a concurrent transaction just committed.
  IF v_req.status <> 'processing' THEN
    IF pg_catalog.now() >= v_req.replay_until THEN
      RETURN pg_catalog.jsonb_build_object('state', 'expired');
    END IF;
    IF v_req.status = 'succeeded' THEN
      SELECT o.id INTO v_order_id
      FROM app.orders o
      WHERE o.checkout_request_id = v_req.id AND o.buyer_id = buyer;
      RETURN pg_catalog.jsonb_build_object('state', 'succeeded', 'order_id', v_order_id);
    END IF;
    RETURN pg_catalog.jsonb_build_object('state', 'rejected', 'result_code', v_req.result_code);
  END IF;

  v_now := pg_catalog.now();

  -- Verify signed quote status only for a genuinely pending processing attempt.
  IF p_quote_status = 'invalid' THEN
    UPDATE app.checkout_requests
    SET status = 'rejected', result_code = 'QUOTE_INVALID',
        finished_at = v_now, replay_until = v_now + interval '24 hours'
    WHERE id = v_req.id;
    RETURN pg_catalog.jsonb_build_object('state', 'rejected', 'result_code', 'QUOTE_INVALID');
  END IF;

  IF p_quote_status = 'expired' THEN
    UPDATE app.checkout_requests
    SET status = 'rejected', result_code = 'QUOTE_EXPIRED',
        finished_at = v_now, replay_until = v_now + interval '24 hours'
    WHERE id = v_req.id;
    RETURN pg_catalog.jsonb_build_object('state', 'rejected', 'result_code', 'QUOTE_EXPIRED');
  END IF;

  IF p_expected_shop_id IS NULL
     OR p_expected_items IS NULL
     OR pg_catalog.jsonb_typeof(p_expected_items) <> 'array' THEN
    RAISE EXCEPTION 'Missing verified quote items' USING ERRCODE = '22023';
  END IF;

  -- Step 2: Lock parent cart row first.
  SELECT c.id INTO v_cart_id
  FROM app.carts c
  WHERE c.customer_id = buyer
  FOR NO KEY UPDATE;

  IF v_cart_id IS NULL THEN
    UPDATE app.checkout_requests
    SET status = 'rejected', result_code = 'CART_CHANGED',
        finished_at = v_now, replay_until = v_now + interval '24 hours'
    WHERE id = v_req.id;
    RETURN pg_catalog.jsonb_build_object('state', 'rejected', 'result_code', 'CART_CHANGED');
  END IF;

  -- Step 3: Lock selected cart_items in deterministic ID order and verify against quote.
  PERFORM ci.id
  FROM app.cart_items ci
  WHERE ci.cart_id = v_cart_id
    AND ci.id = ANY(p_cart_item_ids)
  ORDER BY ci.id ASC
  FOR UPDATE;

  WITH quoted AS (
    SELECT (e->>'cart_item_id')::uuid AS cart_item_id,
           (e->>'product_id')::uuid AS product_id,
           (e->>'quantity')::integer AS quantity,
           (e->>'unit_price')::bigint AS unit_price
    FROM pg_catalog.jsonb_array_elements(p_expected_items) AS t(e)
  ),
  locked_lines AS (
    SELECT ci.id AS cart_item_id, ci.product_id, ci.quantity
    FROM app.cart_items ci
    WHERE ci.cart_id = v_cart_id
      AND ci.id = ANY(p_cart_item_ids)
  )
  SELECT count(l.cart_item_id)::integer,
         bool_or(
           l.cart_item_id IS NULL
           OR l.product_id <> q.product_id
           OR l.quantity <> q.quantity
         ),
         array_agg(DISTINCT l.product_id ORDER BY l.product_id)
  INTO v_locked_cart_count, v_cart_mismatch, v_product_ids
  FROM quoted q
  LEFT JOIN locked_lines l ON l.cart_item_id = q.cart_item_id;

  IF v_locked_cart_count IS DISTINCT FROM pg_catalog.cardinality(p_cart_item_ids)
     OR coalesce(v_cart_mismatch, true) THEN
    UPDATE app.checkout_requests
    SET status = 'rejected', result_code = 'CART_CHANGED',
        finished_at = v_now, replay_until = v_now + interval '24 hours'
    WHERE id = v_req.id;
    RETURN pg_catalog.jsonb_build_object('state', 'rejected', 'result_code', 'CART_CHANGED');
  END IF;

  -- Step 4: Hold FOR KEY SHARE lock on verified Buyer address.
  SELECT a.recipient_name, a.recipient_phone, a.address_text
  INTO v_addr
  FROM app.addresses a
  WHERE a.id = p_address_id
    AND a.customer_id = buyer
  FOR KEY SHARE;

  IF NOT FOUND THEN
    UPDATE app.checkout_requests
    SET status = 'rejected', result_code = 'NOT_FOUND',
        finished_at = v_now, replay_until = v_now + interval '24 hours'
    WHERE id = v_req.id;
    RETURN pg_catalog.jsonb_build_object('state', 'rejected', 'result_code', 'NOT_FOUND');
  END IF;

  -- Step 5: Lock products in deterministic ID order using FOR NO KEY UPDATE.
  PERFORM p.id
  FROM app.products p
  WHERE p.id = ANY(v_product_ids)
  ORDER BY p.id ASC
  FOR NO KEY UPDATE;

  WITH quoted AS (
    SELECT (e->>'cart_item_id')::uuid AS cart_item_id,
           (e->>'product_id')::uuid AS product_id,
           (e->>'quantity')::integer AS quantity,
           (e->>'unit_price')::bigint AS unit_price
    FROM pg_catalog.jsonb_array_elements(p_expected_items) AS t(e)
  ),
  checked AS (
    SELECT q.product_id,
           q.quantity,
           q.unit_price,
           p.shop_id,
           p.price_amount,
           p.stock_quantity,
           (
             p.status = 'active'
             AND p.moderation_hidden_at IS NULL
             AND EXISTS (SELECT 1 FROM app.categories cat WHERE cat.id = p.category_id AND cat.is_active)
             AND EXISTS (
               SELECT 1 FROM app.shops s
               JOIN app.user_roles r ON r.user_id = s.owner_id AND r.role = 'seller'
               WHERE s.id = p.shop_id
             )
             AND EXISTS (SELECT 1 FROM app.product_images img WHERE img.product_id = p.id)
           ) AS is_sellable
    FROM quoted q
    JOIN app.products p ON p.id = q.product_id
  )
  SELECT count(*)::integer,
         bool_or(shop_id <> p_expected_shop_id),
         bool_or(NOT is_sellable),
         bool_or(price_amount <> unit_price),
         bool_or(stock_quantity < quantity),
         sum(price_amount::numeric * quantity::numeric)
  INTO v_locked_prod_count, v_shop_mismatch, v_unavailable, v_price_changed, v_insufficient, v_total_num
  FROM checked;

  IF v_locked_prod_count IS DISTINCT FROM pg_catalog.cardinality(v_product_ids)
     OR coalesce(v_unavailable, true) THEN
    UPDATE app.checkout_requests
    SET status = 'rejected', result_code = 'PRODUCT_UNAVAILABLE',
        finished_at = v_now, replay_until = v_now + interval '24 hours'
    WHERE id = v_req.id;
    RETURN pg_catalog.jsonb_build_object('state', 'rejected', 'result_code', 'PRODUCT_UNAVAILABLE');
  END IF;

  IF v_shop_mismatch THEN
    UPDATE app.checkout_requests
    SET status = 'rejected', result_code = 'MULTIPLE_SELLERS',
        finished_at = v_now, replay_until = v_now + interval '24 hours'
    WHERE id = v_req.id;
    RETURN pg_catalog.jsonb_build_object('state', 'rejected', 'result_code', 'MULTIPLE_SELLERS');
  END IF;

  IF v_price_changed THEN
    UPDATE app.checkout_requests
    SET status = 'rejected', result_code = 'PRICE_CHANGED',
        finished_at = v_now, replay_until = v_now + interval '24 hours'
    WHERE id = v_req.id;
    RETURN pg_catalog.jsonb_build_object('state', 'rejected', 'result_code', 'PRICE_CHANGED');
  END IF;

  IF v_insufficient THEN
    UPDATE app.checkout_requests
    SET status = 'rejected', result_code = 'INSUFFICIENT_STOCK',
        finished_at = v_now, replay_until = v_now + interval '24 hours'
    WHERE id = v_req.id;
    RETURN pg_catalog.jsonb_build_object('state', 'rejected', 'result_code', 'INSUFFICIENT_STOCK');
  END IF;

  IF v_total_num IS NULL OR v_total_num < 0 OR v_total_num > 9223372036854775807::numeric THEN
    UPDATE app.checkout_requests
    SET status = 'rejected', result_code = 'ORDER_TOTAL_OUT_OF_RANGE',
        finished_at = v_now, replay_until = v_now + interval '24 hours'
    WHERE id = v_req.id;
    RETURN pg_catalog.jsonb_build_object('state', 'rejected', 'result_code', 'ORDER_TOTAL_OUT_OF_RANGE');
  END IF;

  v_total_bigint := v_total_num::bigint;

  -- Step 6: Atomic writes — order, immutable snapshots, conditional stock decrement,
  -- removal of purchased cart lines only, and idempotency succeeded result.
  INSERT INTO app.orders (
    buyer_id, shop_id, checkout_request_id, status, payment_method, total_amount,
    shipping_name, shipping_phone, shipping_address
  )
  VALUES (
    buyer, p_expected_shop_id, v_req.id, 'pending', p_payment_method, v_total_bigint,
    v_addr.recipient_name, v_addr.recipient_phone, v_addr.address_text
  )
  RETURNING id INTO v_order_id;

  WITH quoted AS (
    SELECT (e->>'product_id')::uuid AS product_id,
           (e->>'quantity')::integer AS quantity
    FROM pg_catalog.jsonb_array_elements(p_expected_items) AS t(e)
  )
  INSERT INTO app.order_items (order_id, product_id, shop_id, product_name, unit_price, quantity)
  SELECT v_order_id, p.id, p.shop_id, p.name, p.price_amount, q.quantity
  FROM quoted q
  JOIN app.products p ON p.id = q.product_id
  ORDER BY p.id ASC;

  -- Update product stock BEFORE deleting cart_items so writer_checkout_products_stock_update
  -- verifies the cart linkage while decrementing stock conditionally.
  WITH quoted AS (
    SELECT (e->>'product_id')::uuid AS product_id,
           (e->>'quantity')::integer AS quantity
    FROM pg_catalog.jsonb_array_elements(p_expected_items) AS t(e)
  )
  UPDATE app.products p
  SET stock_quantity = p.stock_quantity - q.quantity,
      updated_at = pg_catalog.statement_timestamp()
  FROM quoted q
  WHERE p.id = q.product_id
    AND p.stock_quantity >= q.quantity;

  GET DIAGNOSTICS v_updated_stock = ROW_COUNT;
  IF v_updated_stock <> pg_catalog.cardinality(v_product_ids) THEN
    RAISE EXCEPTION 'Stock decrement mismatch' USING ERRCODE = 'P0K01';
  END IF;

  DELETE FROM app.cart_items
  WHERE cart_id = v_cart_id
    AND id = ANY(p_cart_item_ids);

  GET DIAGNOSTICS v_deleted_lines = ROW_COUNT;
  IF v_deleted_lines <> pg_catalog.cardinality(p_cart_item_ids) THEN
    RAISE EXCEPTION 'Cart line removal mismatch' USING ERRCODE = 'P0K02';
  END IF;

  UPDATE app.carts
  SET updated_at = pg_catalog.statement_timestamp()
  WHERE id = v_cart_id;

  v_now := pg_catalog.clock_timestamp();
  UPDATE app.checkout_requests
  SET status = 'succeeded',
      finished_at = v_now,
      replay_until = v_now + interval '24 hours'
  WHERE id = v_req.id;

  RETURN pg_catalog.jsonb_build_object(
    'state', 'succeeded',
    'order_id', v_order_id
  );
END;
$$;

-- Allowlist entrypoint 4: read filtered checkout outcome by idempotency key
-- (never exposes request_hash or internal coordination metadata).
CREATE FUNCTION app.read_checkout_result(p_idempotency_key uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
DECLARE
  buyer uuid := app.cart_writer_buyer_id();
  v_req record;
  v_order_id uuid;
BEGIN
  IF buyer IS NULL THEN
    RAISE EXCEPTION 'Checkout access denied' USING ERRCODE = 'P0C02';
  END IF;
  IF p_idempotency_key IS NULL THEN
    RAISE EXCEPTION 'Invalid idempotency key' USING ERRCODE = '22023';
  END IF;

  SELECT id, status, result_code, replay_until
  INTO v_req
  FROM app.checkout_requests
  WHERE customer_id = buyer
    AND idempotency_key = p_idempotency_key;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF v_req.status = 'processing' THEN
    RETURN pg_catalog.jsonb_build_object('state', 'processing');
  END IF;

  IF pg_catalog.now() >= v_req.replay_until THEN
    RETURN pg_catalog.jsonb_build_object('state', 'expired');
  END IF;

  IF v_req.status = 'succeeded' THEN
    SELECT o.id INTO v_order_id
    FROM app.orders o
    WHERE o.checkout_request_id = v_req.id AND o.buyer_id = buyer;
    RETURN pg_catalog.jsonb_build_object('state', 'succeeded', 'order_id', v_order_id);
  END IF;

  RETURN pg_catalog.jsonb_build_object('state', 'rejected', 'result_code', v_req.result_code);
END;
$$;

REVOKE ALL ON FUNCTION
  app.quote_checkout(uuid[], uuid, text),
  app.register_checkout(uuid, bytea, smallint),
  app.finalize_checkout(uuid, uuid[], uuid, text, text, uuid, jsonb),
  app.read_checkout_result(uuid)
FROM PUBLIC, anon, authenticated, service_role, app_runtime, app_owner, app_catalog_reader;

GRANT EXECUTE ON FUNCTION
  app.quote_checkout(uuid[], uuid, text),
  app.register_checkout(uuid, bytea, smallint),
  app.finalize_checkout(uuid, uuid[], uuid, text, text, uuid, jsonb),
  app.read_checkout_result(uuid)
TO app_runtime;

SET LOCAL ROLE app_owner;
REVOKE CREATE ON SCHEMA app FROM app_writer;

SET LOCAL ROLE NONE;
GRANT app_writer TO CURRENT_USER WITH INHERIT FALSE, SET FALSE;
