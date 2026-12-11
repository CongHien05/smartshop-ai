-- Sprint 9 (005-seller-catalog-storage): Seller Products CRUD RLS, moderation_hidden_at
-- protection trigger, optimistic stock & pending-order ceiling checks, and Private Storage
-- image path resolvers (6 new allowlisted routines: 26 -> 32).
-- Run as the migration principal in one transaction.
SET LOCAL ROLE app_owner;
SET LOCAL search_path = pg_catalog;

DO $baseline$
DECLARE
  callable_fns text[];
  expected_callable_fns constant text[] := ARRAY[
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
           AND pg_get_expr(p.polwithcheck, p.polrelid) = 'false') <> 1
     OR has_any_column_privilege('app_writer', 'app.products', 'INSERT')
     OR has_any_column_privilege('app_writer', 'app.product_images', 'INSERT, UPDATE')
     OR has_table_privilege('app_writer', 'app.product_images', 'DELETE')
     OR has_column_privilege('app_catalog_reader', 'app.product_images', 'storage_path', 'SELECT')
     OR has_schema_privilege('app_writer', 'app', 'CREATE')
     OR has_schema_privilege('app_catalog_reader', 'app', 'CREATE')
     OR EXISTS (
       SELECT 1 FROM unnest(ARRAY['anon', 'authenticated', 'service_role']) AS api(role_name)
       WHERE has_schema_privilege(api.role_name, 'app', 'USAGE, CREATE')
     ) THEN
    RAISE EXCEPTION 'Seller Catalog & Storage RLS requires the sealed Sprint 8 Admin baseline' USING ERRCODE = '42501';
  END IF;

  SELECT array_agg(p.oid::regprocedure::text ORDER BY p.oid::regprocedure::text COLLATE "C")
  INTO callable_fns
  FROM pg_proc p
  WHERE p.pronamespace = 'app'::regnamespace
    AND has_function_privilege('app_runtime', p.oid, 'EXECUTE');

  IF callable_fns IS DISTINCT FROM expected_callable_fns THEN
    RAISE EXCEPTION 'Unexpected app_runtime EXECUTE allowlist before Sprint 9: %', callable_fns USING ERRCODE = '42501';
  END IF;
END
$baseline$;

SET LOCAL ROLE NONE;
GRANT app_writer TO CURRENT_USER WITH INHERIT FALSE, SET TRUE;
GRANT app_catalog_reader TO CURRENT_USER WITH INHERIT FALSE, SET TRUE;

SET LOCAL ROLE app_owner;
GRANT CREATE ON SCHEMA app TO app_writer;
GRANT CREATE ON SCHEMA app TO app_catalog_reader;

-- Allow app_catalog_reader to resolve storage_path strictly inside its Guest-only public image resolver.
GRANT SELECT (storage_path) ON app.product_images TO app_catalog_reader;

-- Least-privilege column grants for app_writer on app.products & app.product_images.
-- app_runtime receives ZERO new base-table privileges.
-- app.products still forbids DELETE and UPDATE on (id, shop_id, created_at).
GRANT SELECT (description, attributes, created_at, updated_at),
      INSERT (shop_id, category_id, name, description, attributes, price_amount, stock_quantity, status),
      UPDATE (category_id, name, description, attributes, price_amount, status)
  ON app.products TO app_writer;

GRANT SELECT (id, storage_path, position),
      INSERT (product_id, storage_path, position),
      UPDATE (position),
      DELETE
  ON app.product_images TO app_writer;

-- Defense-in-depth trigger owned by app_owner:
-- 1) Prevents any non-Admin app_writer UPDATE (or Admin unhide) from changing moderation_hidden_at.
-- 2) Prevents Buyer checkout/restock permissive UPDATE policies on app.products from ever modifying
--    foreign shop catalog fields (category_id, name, description, attributes, price_amount, status).
CREATE FUNCTION app.products_protect_moderation_hidden_at() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF current_user = 'app_writer' THEN
    IF NEW.moderation_hidden_at IS DISTINCT FROM OLD.moderation_hidden_at
       AND (NOT app.is_authenticated_admin() OR NEW.moderation_hidden_at IS NULL) THEN
      RAISE EXCEPTION 'Only admin may hide product via moderation_hidden_at' USING ERRCODE = '42501';
    END IF;

    IF (
         NEW.category_id IS DISTINCT FROM OLD.category_id
      OR NEW.name IS DISTINCT FROM OLD.name
      OR NEW.description IS DISTINCT FROM OLD.description
      OR NEW.attributes IS DISTINCT FROM OLD.attributes
      OR NEW.price_amount IS DISTINCT FROM OLD.price_amount
      OR NEW.status IS DISTINCT FROM OLD.status
    ) AND OLD.shop_id IS DISTINCT FROM app.seller_writer_shop_id() THEN
      RAISE EXCEPTION 'Only owning seller may modify product catalog fields' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION app.products_protect_moderation_hidden_at()
  FROM PUBLIC, anon, authenticated, service_role, app_runtime;

CREATE TRIGGER products_protect_moderation_hidden_at_trg
  BEFORE UPDATE ON app.products
  FOR EACH ROW
  EXECUTE FUNCTION app.products_protect_moderation_hidden_at();

-- Seller RLS policies on app.products (strictly scoped to caller's verified shop).
CREATE POLICY writer_seller_products_select ON app.products
  FOR SELECT TO app_writer
  USING (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND shop_id = app.seller_writer_shop_id()
  );

CREATE POLICY writer_seller_products_insert ON app.products
  FOR INSERT TO app_writer
  WITH CHECK (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND shop_id = app.seller_writer_shop_id()
    AND status = 'draft'
    AND stock_quantity = 0
    AND moderation_hidden_at IS NULL
  );

CREATE POLICY writer_seller_products_update ON app.products
  FOR UPDATE TO app_writer
  USING (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND shop_id = app.seller_writer_shop_id()
  )
  WITH CHECK (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND shop_id = app.seller_writer_shop_id()
  );

-- Seller RLS policies on app.product_images (strictly scoped to products owned by caller's shop).
CREATE POLICY writer_seller_images_insert ON app.product_images
  FOR INSERT TO app_writer
  WITH CHECK (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND EXISTS (
      SELECT 1 FROM app.products p
      WHERE p.id = app.product_images.product_id
        AND p.shop_id = app.seller_writer_shop_id()
    )
  );

CREATE POLICY writer_seller_images_update ON app.product_images
  FOR UPDATE TO app_writer
  USING (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND EXISTS (
      SELECT 1 FROM app.products p
      WHERE p.id = app.product_images.product_id
        AND p.shop_id = app.seller_writer_shop_id()
    )
  )
  WITH CHECK (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND EXISTS (
      SELECT 1 FROM app.products p
      WHERE p.id = app.product_images.product_id
        AND p.shop_id = app.seller_writer_shop_id()
    )
  );

CREATE POLICY writer_seller_images_delete ON app.product_images
  FOR DELETE TO app_writer
  USING (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND EXISTS (
      SELECT 1 FROM app.products p
      WHERE p.id = app.product_images.product_id
        AND p.shop_id = app.seller_writer_shop_id()
    )
  );

-- Allowlist entrypoint 1 (owned by app_catalog_reader, Guest-only):
-- Re-verifies current public product visibility before returning storage_path for Edge signing.
SET LOCAL ROLE app_catalog_reader;
SET LOCAL search_path = pg_catalog, pg_temp;
ALTER DEFAULT PRIVILEGES FOR ROLE app_catalog_reader REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

CREATE FUNCTION app.resolve_public_product_image_path(
  p_product_id uuid,
  p_image_id uuid
) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
  SELECT i.storage_path
  FROM app.public_catalog_products p
  JOIN app.product_images i
    ON i.product_id = p.id
   AND i.id = p_image_id
  WHERE pg_catalog.current_setting('app.actor_kind', true) = 'guest'
    AND pg_catalog.current_setting('app.actor_id', true) = ''
    AND p.id = p_product_id;
$$;

REVOKE ALL ON FUNCTION app.resolve_public_product_image_path(uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role, app_writer, app_runtime;
GRANT EXECUTE ON FUNCTION app.resolve_public_product_image_path(uuid, uuid)
  TO app_runtime;

-- Allowlist entrypoints 2..6 (owned by app_writer, Seller-only):
SET LOCAL ROLE app_writer;
SET LOCAL search_path = pg_catalog, pg_temp;

-- Allowlist entrypoint 2: Seller product list (includes draft, active, hidden & moderated own products).
CREATE FUNCTION app.list_seller_products(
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
    RAISE EXCEPTION 'Seller access denied' USING ERRCODE = 'P0C02';
  END IF;
  IF (p_status IS NOT NULL AND p_status NOT IN ('draft', 'active', 'hidden'))
     OR p_limit IS NULL OR p_limit < 1 OR p_limit > 50
     OR (p_after_created_at IS NULL) <> (p_after_id IS NULL) THEN
    RAISE EXCEPTION 'Invalid seller product list parameters' USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', page.id,
        'shop_id', page.shop_id,
        'category_id', page.category_id,
        'name', page.name,
        'description', page.description,
        'attributes', page.attributes,
        'price_amount', page.price_amount::text,
        'stock_quantity', page.stock_quantity,
        'status', page.status,
        'moderation_hidden', (page.moderation_hidden_at IS NOT NULL),
        'images', page.images,
        'sort_value', pg_catalog.to_char(page.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
      )
      ORDER BY page.created_at DESC, page.id DESC
    ),
    '[]'::jsonb
  )
  INTO v_rows
  FROM (
    SELECT
      p.id, p.shop_id, p.category_id, p.name, p.description, p.attributes,
      p.price_amount, p.stock_quantity, p.status, p.moderation_hidden_at, p.created_at,
      COALESCE(
        (
          SELECT pg_catalog.jsonb_agg(
            pg_catalog.jsonb_build_object(
              'id', i.id,
              'storage_path', i.storage_path,
              'position', i.position
            )
            ORDER BY i.position ASC
          )
          FROM app.product_images i
          WHERE i.product_id = p.id
        ),
        '[]'::jsonb
      ) AS images
    FROM app.products p
    WHERE p.shop_id = v_shop_id
      AND (p_status IS NULL OR p.status = p_status)
      AND (
        p_after_created_at IS NULL
        OR (p.created_at, p.id) < (p_after_created_at, p_after_id)
      )
    ORDER BY p.created_at DESC, p.id DESC
    LIMIT p_limit + 1
  ) AS page;

  RETURN v_rows;
END;
$$;

-- Allowlist entrypoint 3: Seller creates draft product (stock=0, status='draft').
CREATE FUNCTION app.create_seller_product(
  p_category_id uuid,
  p_name text,
  p_price_amount bigint,
  p_description text,
  p_attributes jsonb
) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
DECLARE
  v_shop_id uuid := app.seller_writer_shop_id();
  v_name text;
  v_attrs jsonb;
  v_prod record;
BEGIN
  IF v_shop_id IS NULL THEN
    RAISE EXCEPTION 'Seller access denied' USING ERRCODE = 'P0C02';
  END IF;

  v_name := pg_catalog.btrim(p_name);
  v_attrs := COALESCE(p_attributes, '{}'::jsonb);

  IF p_category_id IS NULL
     OR v_name IS NULL OR v_name = ''
     OR p_price_amount IS NULL OR p_price_amount < 0
     OR pg_catalog.jsonb_typeof(v_attrs) <> 'object' THEN
    RAISE EXCEPTION 'Invalid product input' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM app.categories c
    WHERE c.id = p_category_id AND c.is_active
  ) THEN
    RAISE EXCEPTION 'Invalid or inactive category' USING ERRCODE = '22023';
  END IF;

  INSERT INTO app.products (
    shop_id, category_id, name, description, attributes, price_amount, stock_quantity, status
  ) VALUES (
    v_shop_id, p_category_id, v_name, p_description, v_attrs, p_price_amount, 0, 'draft'
  )
  RETURNING id, shop_id, category_id, name, description, attributes, price_amount,
            stock_quantity, status, moderation_hidden_at
  INTO v_prod;

  RETURN pg_catalog.jsonb_build_object(
    'id', v_prod.id,
    'shop_id', v_prod.shop_id,
    'category_id', v_prod.category_id,
    'name', v_prod.name,
    'description', v_prod.description,
    'attributes', v_prod.attributes,
    'price_amount', v_prod.price_amount::text,
    'stock_quantity', v_prod.stock_quantity,
    'status', v_prod.status,
    'moderation_hidden', (v_prod.moderation_hidden_at IS NOT NULL),
    'images', '[]'::jsonb
  );
END;
$$;

-- Allowlist entrypoint 4: Verify Seller owns product before issuing object-scoped upload grant.
CREATE FUNCTION app.assert_seller_product_owner(p_product_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
DECLARE
  v_shop_id uuid := app.seller_writer_shop_id();
  v_found uuid;
BEGIN
  IF v_shop_id IS NULL THEN
    RAISE EXCEPTION 'Seller access denied' USING ERRCODE = 'P0C02';
  END IF;
  IF p_product_id IS NULL THEN
    RAISE EXCEPTION 'Invalid product id' USING ERRCODE = '22023';
  END IF;

  SELECT p.id INTO v_found
  FROM app.products p
  WHERE p.id = p_product_id
    AND p.shop_id = v_shop_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product not found' USING ERRCODE = 'P0A01';
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'shop_id', v_shop_id,
    'product_id', v_found
  );
END;
$$;

-- Allowlist entrypoint 5: Atomic Seller product update, optimistic stock + pending ceiling (DB-CONC-02/05),
-- image replacement/reordering without UNIQUE(product_id, position) collision, and activation check.
CREATE FUNCTION app.update_seller_product(
  p_product_id uuid,
  p_patch jsonb,
  p_verified_images jsonb
) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
DECLARE
  v_shop_id uuid := app.seller_writer_shop_id();
  v_prod record;
  v_bad_keys integer;
  v_name text;
  v_category_id uuid;
  v_price bigint;
  v_desc text;
  v_attrs jsonb;
  v_status text;
  v_stock integer;
  v_expected_stock integer;
  v_pending_qty bigint;
  v_img_count integer;
  v_kept_ids uuid[];
  v_existing_match integer;
  v_img_entry jsonb;
  v_images_out jsonb;
BEGIN
  IF v_shop_id IS NULL THEN
    RAISE EXCEPTION 'Seller access denied' USING ERRCODE = 'P0C02';
  END IF;
  IF p_product_id IS NULL
     OR p_patch IS NULL
     OR pg_catalog.jsonb_typeof(p_patch) <> 'object' THEN
    RAISE EXCEPTION 'Invalid product patch input' USING ERRCODE = '22023';
  END IF;

  SELECT pg_catalog.count(*)::integer INTO v_bad_keys
  FROM pg_catalog.jsonb_object_keys(p_patch) AS k(key)
  WHERE k.key NOT IN (
    'name', 'category_id', 'price_amount', 'description', 'attributes',
    'status', 'stock_quantity', 'expected_stock_quantity', 'images'
  );
  IF v_bad_keys > 0 THEN
    RAISE EXCEPTION 'Unsupported product patch fields' USING ERRCODE = '22023';
  END IF;

  IF (p_patch ? 'stock_quantity') <> (p_patch ? 'expected_stock_quantity') THEN
    RAISE EXCEPTION 'stock_quantity and expected_stock_quantity must be paired' USING ERRCODE = '22023';
  END IF;

  -- Lock product row exclusively for stock/image/status consistency (DB Design §10.1).
  SELECT id, shop_id, category_id, name, description, attributes, price_amount,
         stock_quantity, status, moderation_hidden_at
  INTO v_prod
  FROM app.products
  WHERE id = p_product_id
    AND shop_id = v_shop_id
  FOR NO KEY UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product not found' USING ERRCODE = 'P0A01';
  END IF;

  -- Resolve field updates.
  IF p_patch ? 'name' THEN
    v_name := pg_catalog.btrim(p_patch->>'name');
    IF v_name IS NULL OR v_name = '' THEN
      RAISE EXCEPTION 'Invalid product name' USING ERRCODE = '22023';
    END IF;
  ELSE
    v_name := v_prod.name;
  END IF;

  IF p_patch ? 'category_id' THEN
    v_category_id := (p_patch->>'category_id')::uuid;
    IF NOT EXISTS (SELECT 1 FROM app.categories c WHERE c.id = v_category_id AND c.is_active) THEN
      RAISE EXCEPTION 'Invalid or inactive category' USING ERRCODE = '22023';
    END IF;
  ELSE
    v_category_id := v_prod.category_id;
  END IF;

  IF p_patch ? 'price_amount' THEN
    v_price := (p_patch->>'price_amount')::bigint;
    IF v_price IS NULL OR v_price < 0 THEN
      RAISE EXCEPTION 'Invalid price_amount' USING ERRCODE = '22023';
    END IF;
  ELSE
    v_price := v_prod.price_amount;
  END IF;

  IF p_patch ? 'description' THEN
    IF pg_catalog.jsonb_typeof(p_patch->'description') = 'null' THEN
      v_desc := NULL;
    ELSE
      v_desc := p_patch->>'description';
    END IF;
  ELSE
    v_desc := v_prod.description;
  END IF;

  IF p_patch ? 'attributes' THEN
    v_attrs := p_patch->'attributes';
    IF pg_catalog.jsonb_typeof(v_attrs) <> 'object' THEN
      RAISE EXCEPTION 'Invalid attributes' USING ERRCODE = '22023';
    END IF;
  ELSE
    v_attrs := v_prod.attributes;
  END IF;

  IF p_patch ? 'status' THEN
    v_status := p_patch->>'status';
    IF v_status NOT IN ('draft', 'active', 'hidden') THEN
      RAISE EXCEPTION 'Invalid product status' USING ERRCODE = '22023';
    END IF;
  ELSE
    v_status := v_prod.status;
  END IF;

  -- Optimistic stock & pending-order restock ceiling check (DB-CONC-02 & DB-CONC-05).
  IF p_patch ? 'stock_quantity' THEN
    v_stock := (p_patch->>'stock_quantity')::integer;
    v_expected_stock := (p_patch->>'expected_stock_quantity')::integer;
    IF v_stock IS NULL OR v_stock < 0 OR v_expected_stock IS NULL OR v_expected_stock < 0 THEN
      RAISE EXCEPTION 'Invalid stock quantity' USING ERRCODE = '22023';
    END IF;
    IF v_prod.stock_quantity <> v_expected_stock THEN
      RAISE EXCEPTION 'Product stock changed concurrently' USING ERRCODE = 'P0P01';
    END IF;

    SELECT COALESCE(pg_catalog.sum(oi.quantity)::bigint, 0)
    INTO v_pending_qty
    FROM app.order_items oi
    JOIN app.orders o ON o.id = oi.order_id
    WHERE oi.product_id = v_prod.id
      AND oi.shop_id = v_shop_id
      AND o.status = 'pending';

    IF v_stock::bigint + v_pending_qty > 2147483647 THEN
      RAISE EXCEPTION 'Stock plus pending restock exceeds integer limit' USING ERRCODE = 'P0O02';
    END IF;
  ELSE
    v_stock := v_prod.stock_quantity;
  END IF;

  -- Synchronize product_images atomically if images list was provided.
  IF p_verified_images IS NOT NULL THEN
    IF pg_catalog.jsonb_typeof(p_verified_images) <> 'array' THEN
      RAISE EXCEPTION 'Invalid verified images list' USING ERRCODE = '22023';
    END IF;

    SELECT COALESCE(pg_catalog.array_agg((elem->>'image_id')::uuid), ARRAY[]::uuid[])
    INTO v_kept_ids
    FROM pg_catalog.jsonb_array_elements(p_verified_images) AS elem
    WHERE elem ? 'image_id' AND elem->>'image_id' IS NOT NULL;

    -- Verify every referenced existing image_id actually belongs to THIS product (prevents cross-product attach!).
    IF pg_catalog.cardinality(v_kept_ids) > 0 THEN
      SELECT pg_catalog.count(*)::integer INTO v_existing_match
      FROM app.product_images i
      WHERE i.product_id = v_prod.id
        AND i.id = ANY(v_kept_ids);

      IF v_existing_match <> (
        SELECT pg_catalog.count(DISTINCT x)::integer FROM unnest(v_kept_ids) AS x
      ) OR v_existing_match <> pg_catalog.cardinality(v_kept_ids) THEN
        RAISE EXCEPTION 'Image does not belong to product' USING ERRCODE = 'P0M01';
      END IF;
    END IF;

    -- Delete images removed from the new list.
    DELETE FROM app.product_images
    WHERE product_id = v_prod.id
      AND NOT (id = ANY(v_kept_ids));

    -- Shift kept image positions temporarily (+1000000, >= 0) to allow conflict-free position swapping.
    UPDATE app.product_images
    SET position = position + 1000000
    WHERE product_id = v_prod.id;

    BEGIN
      FOR v_img_entry IN SELECT elem FROM pg_catalog.jsonb_array_elements(p_verified_images) AS elem LOOP
        IF v_img_entry ? 'image_id' AND v_img_entry->>'image_id' IS NOT NULL THEN
          UPDATE app.product_images
          SET position = (v_img_entry->>'position')::integer
          WHERE id = (v_img_entry->>'image_id')::uuid
            AND product_id = v_prod.id;
        ELSE
          INSERT INTO app.product_images (product_id, storage_path, position)
          VALUES (
            v_prod.id,
            v_img_entry->>'storage_path',
            (v_img_entry->>'position')::integer
          );
        END IF;
      END LOOP;
    EXCEPTION WHEN unique_violation THEN
      RAISE EXCEPTION 'Duplicate image path or position' USING ERRCODE = 'P0M01';
    END;
  END IF;

  -- Activation readiness gate (API §4.2): active products MUST have >= 1 verified image & active category.
  IF v_status = 'active' THEN
    SELECT pg_catalog.count(*)::integer INTO v_img_count
    FROM app.product_images i
    WHERE i.product_id = v_prod.id;

    IF v_img_count < 1 OR NOT EXISTS (
      SELECT 1 FROM app.categories c WHERE c.id = v_category_id AND c.is_active
    ) THEN
      RAISE EXCEPTION 'Product is not ready for activation' USING ERRCODE = 'P0P02';
    END IF;
  END IF;

  UPDATE app.products
  SET category_id = v_category_id,
      name = v_name,
      description = v_desc,
      attributes = v_attrs,
      price_amount = v_price,
      stock_quantity = v_stock,
      status = v_status,
      updated_at = pg_catalog.now()
  WHERE id = v_prod.id
    AND shop_id = v_shop_id
  RETURNING id, shop_id, category_id, name, description, attributes, price_amount,
            stock_quantity, status, moderation_hidden_at
  INTO v_prod;

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', i.id,
        'storage_path', i.storage_path,
        'position', i.position
      )
      ORDER BY i.position ASC
    ),
    '[]'::jsonb
  )
  INTO v_images_out
  FROM app.product_images i
  WHERE i.product_id = v_prod.id;

  RETURN pg_catalog.jsonb_build_object(
    'id', v_prod.id,
    'shop_id', v_prod.shop_id,
    'category_id', v_prod.category_id,
    'name', v_prod.name,
    'description', v_prod.description,
    'attributes', v_prod.attributes,
    'price_amount', v_prod.price_amount::text,
    'stock_quantity', v_prod.stock_quantity,
    'status', v_prod.status,
    'moderation_hidden', (v_prod.moderation_hidden_at IS NOT NULL),
    'images', v_images_out
  );
END;
$$;

-- Allowlist entrypoint 6: Resolve storage_path strictly for an image owned by the Seller's shop.
CREATE FUNCTION app.resolve_seller_product_image_path(
  p_product_id uuid,
  p_image_id uuid
) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
DECLARE
  v_shop_id uuid := app.seller_writer_shop_id();
  v_path text;
BEGIN
  IF v_shop_id IS NULL THEN
    RAISE EXCEPTION 'Seller access denied' USING ERRCODE = 'P0C02';
  END IF;

  SELECT i.storage_path INTO v_path
  FROM app.product_images i
  JOIN app.products p ON p.id = i.product_id
  WHERE p.id = p_product_id
    AND p.shop_id = v_shop_id
    AND i.id = p_image_id;

  RETURN v_path;
END;
$$;

REVOKE ALL ON FUNCTION
  app.list_seller_products(text, integer, timestamptz, uuid),
  app.create_seller_product(uuid, text, bigint, text, jsonb),
  app.assert_seller_product_owner(uuid),
  app.update_seller_product(uuid, jsonb, jsonb),
  app.resolve_seller_product_image_path(uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role, app_runtime;

GRANT EXECUTE ON FUNCTION
  app.list_seller_products(text, integer, timestamptz, uuid),
  app.create_seller_product(uuid, text, bigint, text, jsonb),
  app.assert_seller_product_owner(uuid),
  app.update_seller_product(uuid, jsonb, jsonb),
  app.resolve_seller_product_image_path(uuid, uuid)
  TO app_runtime;

SET LOCAL ROLE app_owner;
REVOKE CREATE ON SCHEMA app FROM app_writer;
REVOKE CREATE ON SCHEMA app FROM app_catalog_reader;

SET LOCAL ROLE NONE;
REVOKE app_writer FROM CURRENT_USER;
GRANT app_catalog_reader TO CURRENT_USER WITH INHERIT FALSE, SET FALSE;
