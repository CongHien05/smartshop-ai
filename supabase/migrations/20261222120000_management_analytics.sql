-- Sprint 23: account state, delivery transitions, and least-privilege reporting.
SET LOCAL ROLE NONE;
CREATE ROLE app_account_guard NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOREPLICATION NOINHERIT;
GRANT app_account_guard, app_writer TO CURRENT_USER WITH INHERIT FALSE, SET TRUE;

SET LOCAL ROLE app_owner;
SET LOCAL search_path = pg_catalog, pg_temp;

ALTER TABLE app.profiles ADD COLUMN suspended_at timestamptz;
ALTER TABLE app.orders ADD COLUMN delivered_at timestamptz;

-- Only recorded transitions qualify for historical date attribution.
CREATE POLICY management_backfill_orders ON app.orders TO app_owner USING (true) WITH CHECK (true);
CREATE POLICY management_backfill_events ON app.order_email_outbox FOR SELECT TO app_owner USING (status = 'delivered');
UPDATE app.orders o
SET delivered_at = e.created_at
FROM app.order_email_outbox e
WHERE e.order_id = o.id AND e.status = 'delivered' AND o.status = 'delivered';
DROP POLICY management_backfill_events ON app.order_email_outbox;
DROP POLICY management_backfill_orders ON app.orders;

CREATE FUNCTION app.stamp_order_delivery() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF NEW.status = 'delivered' AND OLD.status <> 'delivered' THEN
    NEW.delivered_at := clock_timestamp();
  ELSE
    NEW.delivered_at := OLD.delivered_at;
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION app.stamp_order_delivery() FROM PUBLIC;
CREATE TRIGGER management_stamp_delivery BEFORE UPDATE OF status, delivered_at ON app.orders
FOR EACH ROW EXECUTE FUNCTION app.stamp_order_delivery();

ALTER TABLE app.audit_logs DROP CONSTRAINT audit_logs_action_target_check;
ALTER TABLE app.audit_logs ADD CONSTRAINT audit_logs_action_target_check CHECK (
  (action IN ('approve_seller', 'reject_seller') AND target_type = 'seller_application')
  OR (action = 'hide_content' AND target_type IN ('product', 'video', 'product_review'))
  OR (action IN ('suspend_account', 'reactivate_account') AND target_type = 'profile')
);

GRANT USAGE, CREATE ON SCHEMA app TO app_account_guard;
GRANT CREATE ON SCHEMA app TO app_writer;
GRANT SELECT (id, suspended_at), UPDATE (suspended_at) ON app.profiles TO app_account_guard;
GRANT SELECT (id, owner_id) ON app.shops TO app_account_guard;
GRANT SELECT (user_id, role) ON app.user_roles TO app_account_guard;
CREATE POLICY account_guard_read_profiles ON app.profiles FOR SELECT TO app_account_guard USING (true);
CREATE POLICY account_guard_lock_profiles ON app.profiles FOR UPDATE TO app_account_guard USING (true) WITH CHECK (false);
CREATE POLICY account_guard_read_shops ON app.shops FOR SELECT TO app_account_guard USING (true);
CREATE POLICY account_guard_read_roles ON app.user_roles FOR SELECT TO app_account_guard USING (role IN ('admin', 'seller'));

SET LOCAL ROLE app_account_guard;

CREATE VIEW app.active_catalog_sellers WITH (security_barrier = true) AS
SELECT p.id FROM app.profiles p JOIN app.user_roles r ON r.user_id = p.id
WHERE p.suspended_at IS NULL AND r.role = 'seller';
REVOKE ALL ON app.active_catalog_sellers FROM PUBLIC, anon, authenticated, authenticator, service_role, app_runtime;
GRANT SELECT ON app.active_catalog_sellers TO app_catalog_reader, app_owner;

CREATE FUNCTION app.account_is_active(p_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp SET row_security = on
RETURN NOT EXISTS (SELECT FROM app.profiles WHERE id = p_id AND suspended_at IS NOT NULL);

-- Uninitialized verified signups can still use the existing identity bootstrap.
CREATE FUNCTION app.session_account_active() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp SET row_security = on
RETURN CASE
  WHEN current_setting('app.actor_kind', true) = 'guest'
    THEN current_setting('app.actor_id', true) = ''
  WHEN current_setting('app.actor_kind', true) = 'authenticated'
    AND current_setting('app.actor_id', true) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    THEN app.account_is_active(current_setting('app.actor_id', true)::uuid)
  ELSE false
END;

-- A final order insert that races suspension either precedes it or aborts.
CREATE FUNCTION app.guard_new_order_shop() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp SET row_security = on
AS $$
DECLARE unavailable boolean;
BEGIN
  SELECT p.suspended_at IS NOT NULL INTO unavailable
  FROM app.shops s JOIN app.profiles p ON p.id = s.owner_id
  WHERE s.id = NEW.shop_id
  FOR SHARE OF p;
  IF unavailable THEN
    RAISE EXCEPTION 'Shop unavailable' USING ERRCODE = 'P0C01';
  END IF;
  RETURN NEW;
END
$$;

CREATE FUNCTION app.guard_admin_account_state() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp SET row_security = on
AS $$
DECLARE inactive boolean;
BEGIN
  IF TG_TABLE_NAME = 'profiles' THEN
    IF NEW.suspended_at IS NOT NULL AND EXISTS (
      SELECT FROM app.user_roles WHERE user_id = NEW.id AND role = 'admin'
    ) THEN
      RAISE EXCEPTION 'Cannot suspend an administrator' USING ERRCODE = 'P0C02';
    END IF;
  ELSIF NEW.role = 'admin' THEN
    SELECT suspended_at IS NOT NULL INTO inactive
    FROM app.profiles WHERE id = NEW.user_id FOR SHARE;
    IF inactive THEN
      RAISE EXCEPTION 'Cannot grant admin to a suspended account' USING ERRCODE = 'P0C02';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION app.account_is_active(uuid), app.session_account_active(),
  app.guard_new_order_shop(), app.guard_admin_account_state()
FROM PUBLIC, anon, authenticated, authenticator, service_role, app_runtime;
GRANT EXECUTE ON FUNCTION app.account_is_active(uuid) TO app_writer, app_catalog_reader, app_owner;
GRANT EXECUTE ON FUNCTION app.session_account_active() TO app_writer, app_runtime, app_owner;
GRANT EXECUTE ON FUNCTION app.guard_new_order_shop(), app.guard_admin_account_state() TO app_owner;

SET LOCAL ROLE app_owner;
CREATE TRIGGER management_protect_admin_profile BEFORE UPDATE OF suspended_at ON app.profiles
FOR EACH ROW EXECUTE FUNCTION app.guard_admin_account_state();
CREATE TRIGGER management_protect_admin_role BEFORE INSERT OR UPDATE OF role, user_id ON app.user_roles
FOR EACH ROW EXECUTE FUNCTION app.guard_admin_account_state();
CREATE TRIGGER management_guard_new_order BEFORE INSERT ON app.orders
FOR EACH ROW EXECUTE FUNCTION app.guard_new_order_shop();

-- Catalog, media signing and feed use the same existing seller-role projection.
ALTER POLICY catalog_reader_sellers ON app.user_roles USING (
  role = 'seller' AND EXISTS (SELECT FROM app.active_catalog_sellers active WHERE active.id = user_roles.user_id)
);
CREATE POLICY writer_seller_availability ON app.user_roles AS RESTRICTIVE FOR SELECT TO app_writer USING (
  role <> 'seller' OR (SELECT app.is_authenticated_admin()) OR app.account_is_active(user_id)
);

-- Existing RPCs remain protected even when invoked without the Edge router.
DO $policies$
DECLARE relation text;
BEGIN
  FOREACH relation IN ARRAY ARRAY[
    'profiles','user_roles','seller_applications','shops','categories','products','product_images',
    'addresses','carts','cart_items','checkout_requests','orders','order_items',
    'videos','video_products','audit_logs','product_reviews'
  ] LOOP
    EXECUTE format(
      'CREATE POLICY management_active_session ON app.%I AS RESTRICTIVE TO app_writer USING ((SELECT app.session_account_active())) WITH CHECK ((SELECT app.session_account_active()))',
      relation
    );
  END LOOP;
END
$policies$;

GRANT SELECT (suspended_at, updated_at), UPDATE (suspended_at) ON app.profiles TO app_writer;
GRANT SELECT (delivered_at) ON app.orders TO app_writer;
GRANT SELECT (name, created_at) ON app.shops TO app_writer;
GRANT SELECT (reviewed_by) ON app.seller_applications TO app_writer;
GRANT SELECT (id, actor_id, action, target_type, target_id, request_id, created_at) ON app.audit_logs TO app_writer;
CREATE POLICY management_admin_order_items ON app.order_items FOR SELECT TO app_writer
USING ((SELECT app.is_authenticated_admin()));
CREATE POLICY management_admin_shops ON app.shops FOR SELECT TO app_writer
USING ((SELECT app.is_authenticated_admin()));
CREATE POLICY management_admin_audit ON app.audit_logs FOR SELECT TO app_writer
USING ((SELECT app.is_authenticated_admin()));
CREATE POLICY management_admin_profile_update ON app.profiles FOR UPDATE TO app_writer
USING ((SELECT app.is_authenticated_admin()))
WITH CHECK ((SELECT app.is_authenticated_admin()));

-- Existing self-service profile policy is permissive. Only the admin RPC is
-- allowed to modify suspension, regardless of future uses of app_writer.
CREATE FUNCTION app.protect_account_suspension() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF current_user = 'app_writer' AND NOT app.is_authenticated_admin() THEN
    RAISE EXCEPTION 'Admin access denied' USING ERRCODE = 'P0C02';
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION app.protect_account_suspension() FROM PUBLIC;
CREATE TRIGGER management_suspension_admin_only BEFORE UPDATE OF suspended_at ON app.profiles
FOR EACH ROW EXECUTE FUNCTION app.protect_account_suspension();

SET LOCAL ROLE app_writer;

CREATE FUNCTION app.set_account_suspension(p_id uuid, p_suspend boolean, p_request uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp SET row_security = on
AS $$
DECLARE
  actor uuid := app.admin_writer_actor_id();
  current_state timestamptz;
BEGIN
  IF actor IS NULL OR NOT app.session_account_active() THEN RAISE SQLSTATE 'P0C02'; END IF;
  IF p_id IS NULL OR p_suspend IS NULL OR p_request IS NULL THEN RAISE SQLSTATE '22023'; END IF;
  SELECT p.suspended_at INTO current_state FROM app.profiles p WHERE p.id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE SQLSTATE 'P0A01'; END IF;
  IF EXISTS (SELECT FROM app.user_roles WHERE user_id = p_id AND role = 'admin') THEN
    RAISE SQLSTATE 'P0C02';
  END IF;
  IF (current_state IS NOT NULL) <> p_suspend THEN
    current_state := CASE WHEN p_suspend THEN clock_timestamp() END;
    UPDATE app.profiles SET suspended_at = current_state WHERE id = p_id;
    INSERT INTO app.audit_logs (actor_id, action, target_type, target_id, request_id)
    VALUES (actor, CASE WHEN p_suspend THEN 'suspend_account' ELSE 'reactivate_account' END,
            'profile', p_id, p_request);
  END IF;
  RETURN jsonb_build_object('id', p_id, 'suspended_at', current_state);
END
$$;

-- Internal helper, called only by the Admin/Seller dashboards after authorization.
CREATE FUNCTION app.management_revenue(p_shop uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog, pg_temp
AS $$
  WITH reporting_zone AS MATERIALIZED (
    -- Some portable PostgreSQL distributions omit Vietnam's zone files.
    -- UTC-7 is POSIX notation for Vietnam's UTC+07:00 in the supported reporting era.
    SELECT coalesce(
      (SELECT name FROM pg_timezone_names WHERE name IN ('Asia/Ho_Chi_Minh', 'Asia/Saigon') ORDER BY name LIMIT 1),
      'UTC-7'
    ) AS name
  ), delivered AS MATERIALIZED (
    SELECT total_amount, (delivered_at AT TIME ZONE z.name)::date AS delivery_date
    FROM app.orders CROSS JOIN reporting_zone z
    WHERE status = 'delivered' AND (p_shop IS NULL OR shop_id = p_shop)
  ), days AS (
    SELECT delivery_date AS period, sum(total_amount) AS amount
    FROM delivered WHERE delivery_date IS NOT NULL GROUP BY 1
  ), months AS (
    SELECT date_trunc('month', period::timestamp)::date AS period, sum(amount) AS amount
    FROM days GROUP BY 1
  ), bounds AS (
    SELECT (now() AT TIME ZONE name)::date AS today FROM reporting_zone
  )
  SELECT jsonb_build_object(
    'gross', coalesce(sum(total_amount), 0)::text,
    'undated_count', count(*) FILTER (WHERE delivery_date IS NULL),
    'undated_gross', coalesce(sum(total_amount) FILTER (WHERE delivery_date IS NULL), 0)::text,
    'daily', (
      SELECT jsonb_agg(jsonb_build_object('period', d.period, 'amount', coalesce(a.amount, 0)::text) ORDER BY d.period)
      FROM (SELECT today - n AS period FROM bounds CROSS JOIN generate_series(0, 13) n) d
      LEFT JOIN days a USING (period)
    ),
    'monthly', (
      SELECT jsonb_agg(jsonb_build_object('period', to_char(m.period, 'YYYY-MM'), 'amount', coalesce(a.amount, 0)::text) ORDER BY m.period)
      FROM (SELECT (date_trunc('month', today::timestamp) - make_interval(months => n))::date AS period
            FROM bounds CROSS JOIN generate_series(0, 11) n) m
      LEFT JOIN months a USING (period)
    )
  )
  FROM delivered
$$;

CREATE FUNCTION app.admin_dashboard() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp SET row_security = on
AS $$
BEGIN
  IF app.admin_writer_actor_id() IS NULL OR NOT app.session_account_active() THEN RAISE SQLSTATE 'P0C02'; END IF;
  RETURN jsonb_build_object(
    'users', (SELECT count(*) FROM app.profiles),
    'sellers', (SELECT count(*) FROM app.user_roles WHERE role = 'seller'),
    'shops', (SELECT count(*) FROM app.shops),
    'products', (SELECT count(*) FROM app.products),
    'videos', (SELECT count(*) FROM app.videos WHERE deleted_at IS NULL),
    'orders', (SELECT count(*) FROM app.orders),
    'pending_applications', (SELECT count(*) FROM app.seller_applications WHERE status = 'pending'),
    'revenue', app.management_revenue(NULL)
  );
END
$$;

CREATE FUNCTION app.seller_analytics() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp SET row_security = on
AS $$
DECLARE seller_shop uuid := app.seller_writer_shop_id();
BEGIN
  IF seller_shop IS NULL OR NOT app.session_account_active() THEN RAISE SQLSTATE 'P0C02'; END IF;
  RETURN jsonb_build_object(
    'revenue', app.management_revenue(seller_shop),
    'orders', (SELECT count(*) FROM app.orders WHERE shop_id = seller_shop),
    'statuses', (
      SELECT jsonb_object_agg(s.status, coalesce(o.count, 0))
      FROM unnest(ARRAY['pending','confirmed','shipping','delivered','cancelled']) s(status)
      LEFT JOIN (SELECT status, count(*) FROM app.orders WHERE shop_id = seller_shop GROUP BY status) o USING (status)
    ),
    'videos', (SELECT count(*) FROM app.videos WHERE shop_id = seller_shop AND deleted_at IS NULL),
    'stock', (
      SELECT jsonb_build_object('products', count(*), 'units', coalesce(sum(stock_quantity), 0),
        'out_of_stock', count(*) FILTER (WHERE stock_quantity = 0),
        'low_stock', count(*) FILTER (WHERE stock_quantity BETWEEN 1 AND 5))
      FROM app.products WHERE shop_id = seller_shop
    ),
    'best_sellers', (
      SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY s.quantity DESC, s.product_id), '[]'::jsonb)
      FROM (
        SELECT i.product_id, p.name, sum(i.quantity) AS quantity
        FROM app.order_items i JOIN app.orders o ON o.id = i.order_id AND o.shop_id = i.shop_id
        JOIN app.products p ON p.id = i.product_id AND p.shop_id = i.shop_id
        WHERE o.shop_id = seller_shop AND o.status = 'delivered'
        GROUP BY i.product_id, p.name
        ORDER BY quantity DESC, i.product_id LIMIT 10
      ) s
    )
  );
END
$$;

CREATE FUNCTION app.list_management(
  p_kind text, p_search text, p_status text, p_role text,
  p_limit integer, p_after_at timestamptz, p_after_id uuid
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp SET row_security = on
AS $$
DECLARE needle text := lower(btrim(coalesce(p_search, '')));
BEGIN
  IF app.admin_writer_actor_id() IS NULL OR NOT app.session_account_active() THEN RAISE SQLSTATE 'P0C02'; END IF;
  IF p_kind IS NULL OR p_kind NOT IN ('users','shops','applications','orders','products','videos','reviews','audit')
    OR length(needle) > 120 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50
    OR (p_after_at IS NULL) <> (p_after_id IS NULL) THEN
    RAISE SQLSTATE '22023';
  END IF;

  RETURN (
    WITH entries AS (
      SELECT p.id, p.created_at, concat_ws(' ', p.id, p.display_name) AS searchable,
        CASE WHEN p.suspended_at IS NULL THEN 'active' ELSE 'suspended' END AS status,
        jsonb_build_object('display_name', p.display_name, 'updated_at', p.updated_at,
          'suspended_at', p.suspended_at,
          'roles', coalesce(roles.values, '[]'::jsonb)) AS data
      FROM app.profiles p
      LEFT JOIN LATERAL (
        SELECT jsonb_agg(r.role ORDER BY r.role) AS values FROM app.user_roles r WHERE r.user_id = p.id
      ) roles ON true
      WHERE p_kind = 'users' AND (p_role IS NULL OR roles.values ? p_role)

      UNION ALL
      SELECT s.id, s.created_at, concat_ws(' ', s.id, s.name, p.id, p.display_name),
        CASE WHEN p.suspended_at IS NULL THEN 'active' ELSE 'suspended' END,
        jsonb_build_object('name', s.name, 'owner_id', p.id, 'owner_name', p.display_name, 'suspended_at', p.suspended_at,
          'owner_admin', EXISTS (SELECT FROM app.user_roles r WHERE r.user_id = p.id AND r.role = 'admin'))
      FROM app.shops s JOIN app.profiles p ON p.id = s.owner_id WHERE p_kind = 'shops'

      UNION ALL
      SELECT a.id, a.created_at, concat_ws(' ', a.id, a.customer_id, p.display_name), a.status,
        jsonb_build_object('customer_id', a.customer_id, 'applicant_name', p.display_name,
          'reviewed_at', a.reviewed_at, 'reviewer_name', reviewer.display_name)
      FROM app.seller_applications a JOIN app.profiles p ON p.id = a.customer_id
      LEFT JOIN app.profiles reviewer ON reviewer.id = a.reviewed_by WHERE p_kind = 'applications'

      UNION ALL
      SELECT o.id, o.created_at, concat_ws(' ', o.id, o.buyer_id, p.display_name, s.name, o.shipping_name, o.shipping_phone), o.status,
        jsonb_build_object('buyer_name', coalesce(p.display_name, o.shipping_name), 'shop_name', s.name,
          'total_amount', o.total_amount::text)
      FROM app.orders o JOIN app.shops s ON s.id = o.shop_id
      JOIN app.profiles p ON p.id = o.buyer_id WHERE p_kind = 'orders'

      UNION ALL
      SELECT p.id, p.created_at, concat_ws(' ', p.id, p.name, s.name),
        CASE WHEN p.moderation_hidden_at IS NOT NULL THEN 'moderated' ELSE p.status END,
        jsonb_build_object('name', p.name, 'shop_name', s.name, 'price_amount', p.price_amount::text,
          'hidden_at', p.moderation_hidden_at)
      FROM app.products p JOIN app.shops s ON s.id = p.shop_id WHERE p_kind = 'products'

      UNION ALL
      SELECT v.id, v.created_at, concat_ws(' ', v.id, v.caption, s.name),
        CASE WHEN v.moderation_hidden_at IS NOT NULL THEN 'moderated' WHEN v.is_public THEN 'public' ELSE v.upload_status END,
        jsonb_build_object('caption', v.caption, 'shop_name', s.name, 'hidden_at', v.moderation_hidden_at)
      FROM app.videos v JOIN app.shops s ON s.id = v.shop_id WHERE p_kind = 'videos' AND v.deleted_at IS NULL

      UNION ALL
      SELECT r.id, r.created_at, concat_ws(' ', r.id, r.body, p.name, b.display_name),
        CASE WHEN r.hidden_at IS NULL THEN 'public' ELSE 'moderated' END,
        jsonb_build_object('body', r.body, 'product_name', p.name, 'buyer_name', b.display_name,
          'stars', r.stars, 'hidden_at', r.hidden_at)
      FROM app.product_reviews r JOIN app.products p ON p.id = r.product_id
      JOIN app.profiles b ON b.id = r.buyer_id WHERE p_kind = 'reviews'

      UNION ALL
      SELECT a.id, a.created_at, concat_ws(' ', a.id, a.target_id, a.actor_id, p.display_name, a.action), a.action,
        jsonb_build_object('actor_id', a.actor_id, 'actor_name', p.display_name, 'action', a.action,
          'target_id', a.target_id, 'target_type', a.target_type, 'request_id', a.request_id)
      FROM app.audit_logs a JOIN app.profiles p ON p.id = a.actor_id WHERE p_kind = 'audit'
    ), page AS (
      SELECT id, created_at, status, data
      FROM entries
      WHERE (p_status IS NULL OR status = p_status)
        AND (needle = '' OR strpos(lower(searchable), needle) > 0)
        AND (p_after_at IS NULL OR (created_at, id) < (p_after_at, p_after_id))
      ORDER BY created_at DESC, id DESC LIMIT p_limit + 1
    )
    SELECT coalesce(jsonb_agg(
      jsonb_build_object('id', p.id, 'created_at', p.created_at, 'status', p.status) || p.data ||
      CASE WHEN p_kind <> 'shops' THEN '{}'::jsonb ELSE jsonb_build_object(
        'products', (SELECT count(*) FROM app.products WHERE shop_id = p.id),
        'videos', (SELECT count(*) FROM app.videos WHERE shop_id = p.id AND deleted_at IS NULL),
        'orders', (SELECT count(*) FROM app.orders WHERE shop_id = p.id),
        'gross', (SELECT coalesce(sum(total_amount), 0)::text FROM app.orders WHERE shop_id = p.id AND status = 'delivered')
      ) END ORDER BY p.created_at DESC, p.id DESC
    ), '[]'::jsonb) FROM page p
  );
END
$$;

CREATE FUNCTION app.read_management_order(p_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp SET row_security = on
AS $$
DECLARE result jsonb;
BEGIN
  IF app.admin_writer_actor_id() IS NULL OR NOT app.session_account_active() THEN RAISE SQLSTATE 'P0C02'; END IF;
  SELECT jsonb_build_object(
    'id', o.id, 'buyer_id', o.buyer_id, 'shop_id', o.shop_id, 'shop_name', s.name,
    'status', o.status, 'total_amount', o.total_amount::text, 'payment_method', o.payment_method,
    'created_at', o.created_at, 'delivered_at', o.delivered_at,
    'shipping_name', o.shipping_name, 'shipping_phone', o.shipping_phone, 'shipping_address', o.shipping_address,
    'items', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'product_id', i.product_id, 'product_name', i.product_name,
        'unit_price', i.unit_price::text, 'quantity', i.quantity
      ) ORDER BY i.product_id)
      FROM app.order_items i WHERE i.order_id = o.id
    ), '[]'::jsonb)
  ) INTO result FROM app.orders o JOIN app.shops s ON s.id = o.shop_id WHERE o.id = p_id;
  IF result IS NULL THEN RAISE SQLSTATE 'P0A01'; END IF;
  RETURN result;
END
$$;

REVOKE ALL ON FUNCTION app.management_revenue(uuid), app.admin_dashboard(), app.seller_analytics(),
  app.set_account_suspension(uuid, boolean, uuid), app.list_management(text, text, text, text, integer, timestamptz, uuid),
  app.read_management_order(uuid)
FROM PUBLIC, anon, authenticated, authenticator, service_role, app_runtime;
GRANT EXECUTE ON FUNCTION app.admin_dashboard(), app.seller_analytics(),
  app.set_account_suspension(uuid, boolean, uuid), app.list_management(text, text, text, text, integer, timestamptz, uuid),
  app.read_management_order(uuid)
TO app_runtime;

SET LOCAL ROLE app_owner;
REVOKE CREATE ON SCHEMA app FROM app_account_guard, app_writer;
SET LOCAL ROLE NONE;
GRANT app_account_guard, app_writer TO CURRENT_USER WITH INHERIT FALSE, SET FALSE;
