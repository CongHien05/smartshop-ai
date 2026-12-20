-- Sprint 17A: reviews are accessible only through the review RPCs.
SET LOCAL ROLE NONE;
GRANT app_writer TO CURRENT_USER WITH INHERIT FALSE, SET TRUE;
GRANT app_catalog_reader TO CURRENT_USER WITH INHERIT FALSE, SET TRUE;

SET LOCAL ROLE app_owner;
SET LOCAL search_path = pg_catalog, pg_temp;
GRANT CREATE ON SCHEMA app TO app_writer, app_catalog_reader;

CREATE FUNCTION app.normalize_review_body(value text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT
SET search_path = pg_catalog, pg_temp
RETURN btrim(replace(value, E'\r\n', E'\n'),
  U&'\0009\000A\000B\000C\000D\0020\0085\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000');

REVOKE ALL ON FUNCTION app.normalize_review_body(text)
  FROM PUBLIC, anon, authenticated, authenticator, service_role, app_runtime;
GRANT EXECUTE ON FUNCTION app.normalize_review_body(text) TO app_writer;

CREATE TABLE app.product_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL,
  order_id uuid NOT NULL,
  buyer_id uuid NOT NULL REFERENCES app.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  stars smallint NOT NULL CHECK (stars BETWEEN 1 AND 5),
  body text NOT NULL CHECK (
    char_length(body) BETWEEN 1 AND 1000
    AND body = app.normalize_review_body(body)
    AND body !~ U&'[\0001-\0009\000B-\001F\007F-\009F]'
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  hidden_at timestamptz,
  CONSTRAINT product_reviews_order_item_fk FOREIGN KEY (order_id, product_id)
    REFERENCES app.order_items(order_id, product_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT product_reviews_buyer_product_key UNIQUE (buyer_id, product_id)
);

CREATE INDEX product_reviews_public_idx
ON app.product_reviews (product_id, created_at DESC, id DESC) WHERE hidden_at IS NULL;

ALTER TABLE app.product_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.product_reviews FORCE ROW LEVEL SECURITY;
REVOKE ALL ON app.product_reviews FROM PUBLIC, anon, authenticated, authenticator, service_role, app_runtime;
GRANT SELECT, INSERT (order_id, product_id, buyer_id, stars, body), UPDATE (hidden_at)
  ON app.product_reviews TO app_writer;

ALTER TABLE app.audit_logs DROP CONSTRAINT audit_logs_action_target_check;
ALTER TABLE app.audit_logs ADD CONSTRAINT audit_logs_action_target_check CHECK (
  (action IN ('approve_seller', 'reject_seller') AND target_type = 'seller_application')
  OR (action = 'hide_content' AND target_type IN ('product', 'video', 'product_review'))
);

SET LOCAL ROLE app_catalog_reader;

-- Match the public view's joins and reuse the same catalogue reader RLS.
-- Return only existence and keep the buyer/admin transaction context intact.
CREATE FUNCTION app.review_product_is_public(p_product_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp SET row_security = on
RETURN EXISTS (
  SELECT FROM app.products p
  JOIN app.categories c ON c.id = p.category_id
  JOIN app.shops s ON s.id = p.shop_id
  WHERE p.id = p_product_id
    AND EXISTS (SELECT FROM app.product_images i WHERE i.product_id = p.id)
    AND EXISTS (SELECT FROM app.user_roles r WHERE r.user_id = s.owner_id AND r.role = 'seller')
);

REVOKE ALL ON FUNCTION app.review_product_is_public(uuid)
  FROM PUBLIC, anon, authenticated, authenticator, service_role, app_runtime;
GRANT EXECUTE ON FUNCTION app.review_product_is_public(uuid) TO app_owner, app_writer;

SET LOCAL ROLE app_owner;

CREATE POLICY review_writer_select ON app.product_reviews FOR SELECT TO app_writer
USING ((hidden_at IS NULL AND app.review_product_is_public(product_id))
  OR (SELECT app.is_authenticated_admin()));

CREATE POLICY review_writer_insert ON app.product_reviews FOR INSERT TO app_writer
WITH CHECK (
  hidden_at IS NULL
  AND buyer_id = (SELECT app.cart_writer_buyer_id())
  AND app.review_product_is_public(product_id)
  AND EXISTS (
    SELECT FROM app.orders o JOIN app.order_items i ON i.order_id = o.id
    WHERE o.id = product_reviews.order_id AND o.buyer_id = product_reviews.buyer_id
      AND o.status = 'delivered' AND i.product_id = product_reviews.product_id
  )
);

CREATE POLICY review_writer_moderate ON app.product_reviews FOR UPDATE TO app_writer
USING (hidden_at IS NULL AND (SELECT app.is_authenticated_admin()))
WITH CHECK (hidden_at IS NOT NULL AND (SELECT app.is_authenticated_admin()));

SET LOCAL ROLE app_writer;

CREATE FUNCTION app.list_product_reviews(p_product uuid, p_limit integer,
  p_after_at timestamptz, p_after_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp SET row_security = on
AS $$
BEGIN
  IF p_limit IS NULL OR p_limit NOT BETWEEN 2 AND 51
    OR (p_after_at IS NULL) <> (p_after_id IS NULL) THEN RAISE SQLSTATE '22023'; END IF;
  IF NOT app.review_product_is_public(p_product) THEN RAISE SQLSTATE 'P0R01'; END IF;

  RETURN (
    SELECT jsonb_build_object(
      'items', coalesce((
        SELECT jsonb_agg(to_jsonb(page) ORDER BY page.created_at DESC, page.id DESC)
        FROM (
          SELECT id, stars, body, created_at FROM app.product_reviews
          WHERE product_id = p_product AND hidden_at IS NULL
            AND (p_after_at IS NULL OR (created_at,id) < (p_after_at,p_after_id))
          ORDER BY created_at DESC, id DESC LIMIT p_limit
        ) page
      ), '[]'::jsonb),
      'summary', jsonb_build_object('count', count(*), 'average_rating', round(avg(stars), 1))
    )
    FROM app.product_reviews WHERE product_id = p_product AND hidden_at IS NULL
  );
END
$$;

CREATE FUNCTION app.create_product_review(p_product uuid, p_order uuid,
  p_stars integer, p_body text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp SET row_security = on
AS $$
DECLARE
  buyer uuid := app.cart_writer_buyer_id();
  order_status text;
  clean_body text := app.normalize_review_body(p_body);
  result jsonb;
BEGIN
  IF buyer IS NULL THEN RAISE SQLSTATE 'P0R02'; END IF;
  IF p_stars IS NULL OR p_stars NOT BETWEEN 1 AND 5 OR clean_body IS NULL
    OR char_length(clean_body) NOT BETWEEN 1 AND 1000
    OR clean_body ~ U&'[\0001-\0009\000B-\001F\007F-\009F]' THEN RAISE SQLSTATE '22023'; END IF;
  IF NOT app.review_product_is_public(p_product) THEN RAISE SQLSTATE 'P0R01'; END IF;

  SELECT o.status INTO order_status FROM app.orders o WHERE o.id = p_order AND o.buyer_id = buyer;
  IF NOT FOUND THEN RAISE SQLSTATE 'P0R01'; END IF;
  IF order_status <> 'delivered' OR NOT EXISTS (
    SELECT FROM app.order_items WHERE order_id = p_order AND product_id = p_product
  ) THEN RAISE SQLSTATE 'P0R03'; END IF;

  INSERT INTO app.product_reviews(order_id, product_id, buyer_id, stars, body)
  VALUES (p_order, p_product, buyer, p_stars, clean_body)
  ON CONFLICT ON CONSTRAINT product_reviews_buyer_product_key DO NOTHING
  RETURNING jsonb_build_object('id', id, 'stars', stars, 'body', body, 'created_at', created_at)
  INTO result;
  IF NOT FOUND THEN RAISE SQLSTATE 'P0R04'; END IF;
  RETURN result;
END
$$;

CREATE FUNCTION app.list_admin_product_reviews(p_visibility text, p_limit integer,
  p_after_at timestamptz, p_after_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp SET row_security = on
AS $$
BEGIN
  IF app.admin_writer_actor_id() IS NULL THEN RAISE SQLSTATE 'P0R02'; END IF;
  IF p_visibility IS NULL OR p_visibility NOT IN ('visible', 'hidden', 'all')
    OR p_limit IS NULL OR p_limit NOT BETWEEN 2 AND 51
    OR (p_after_at IS NULL) <> (p_after_id IS NULL) THEN RAISE SQLSTATE '22023'; END IF;
  RETURN (
    SELECT coalesce(jsonb_agg(to_jsonb(page) ORDER BY page.created_at DESC, page.id DESC), '[]'::jsonb)
    FROM (
      SELECT id, stars, body, created_at, product_id, hidden_at
      FROM app.product_reviews WHERE (p_visibility = 'all' OR (hidden_at IS NULL) = (p_visibility = 'visible'))
        AND (p_after_at IS NULL OR (created_at,id) < (p_after_at,p_after_id))
      ORDER BY created_at DESC, id DESC LIMIT p_limit
    ) page
  );
END
$$;

CREATE FUNCTION app.hide_product_review(p_id uuid, p_request_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp SET row_security = on
AS $$
DECLARE
  admin uuid := app.admin_writer_actor_id();
  hidden timestamptz;
BEGIN
  IF admin IS NULL THEN RAISE SQLSTATE 'P0R02'; END IF;
  IF p_request_id IS NULL THEN RAISE SQLSTATE '22023'; END IF;
  UPDATE app.product_reviews SET hidden_at = statement_timestamp()
    WHERE id = p_id AND hidden_at IS NULL RETURNING hidden_at INTO hidden;
  IF FOUND THEN
    INSERT INTO app.audit_logs(actor_id, action, target_type, target_id, request_id)
    VALUES (admin, 'hide_content', 'product_review', p_id, p_request_id);
  ELSE
    SELECT hidden_at INTO hidden FROM app.product_reviews WHERE id = p_id;
    IF NOT FOUND THEN RAISE SQLSTATE 'P0R01'; END IF;
  END IF;
  RETURN jsonb_build_object('id', p_id, 'hidden_at', hidden);
END
$$;

REVOKE ALL ON FUNCTION app.list_product_reviews(uuid,integer,timestamptz,uuid),
  app.create_product_review(uuid,uuid,integer,text),
  app.list_admin_product_reviews(text,integer,timestamptz,uuid), app.hide_product_review(uuid,uuid)
  FROM PUBLIC, anon, authenticated, authenticator, service_role, app_runtime;
GRANT EXECUTE ON FUNCTION app.list_product_reviews(uuid,integer,timestamptz,uuid),
  app.create_product_review(uuid,uuid,integer,text),
  app.list_admin_product_reviews(text,integer,timestamptz,uuid), app.hide_product_review(uuid,uuid)
  TO app_runtime;

SET LOCAL ROLE app_owner;
REVOKE CREATE ON SCHEMA app FROM app_writer, app_catalog_reader;
SET LOCAL ROLE NONE;
REVOKE app_writer FROM CURRENT_USER;
GRANT app_catalog_reader TO CURRENT_USER WITH INHERIT FALSE, SET FALSE;
