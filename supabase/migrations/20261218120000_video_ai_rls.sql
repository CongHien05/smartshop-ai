-- Sprint 10B / Q5. Apply as migration principal inside ONE transaction.
-- Approval is local only. No changes to runtime table access or to the #13 Admin policies.
SET LOCAL ROLE app_owner;
SET LOCAL search_path = pg_catalog;

DO $baseline$
DECLARE
  prior constant text[] := ARRAY[
    'app.admin_has_access()',
    'app.advance_seller_order(uuid,text)',
    'app.assert_seller_product_owner(uuid)',
    'app.cancel_buyer_order(uuid)',
    'app.cart_has_buyer_access()',
    'app.create_address(text,text,text)',
    'app.create_seller_product(uuid,text,bigint,text,jsonb)',
    'app.ensure_profile()',
    'app.finalize_checkout(uuid,uuid[],uuid,text,text,uuid,jsonb)',
    'app.hide_content(text,uuid,uuid)',
    'app.list_admin_orders(text,uuid,integer,timestamp with time zone,uuid)',
    'app.list_admin_seller_applications(text,integer,timestamp with time zone,uuid)',
    'app.list_admin_users(integer,timestamp with time zone,uuid)',
    'app.list_buyer_orders(text,integer,timestamp with time zone,uuid)',
    'app.list_own_addresses(integer,timestamp with time zone,uuid)',
    'app.list_seller_orders(text,integer,timestamp with time zone,uuid)',
    'app.list_seller_products(text,integer,timestamp with time zone,uuid)',
    'app.quote_checkout(uuid[],uuid,text)',
    'app.read_buyer_order(uuid)',
    'app.read_checkout_result(uuid)',
    'app.read_own_cart()',
    'app.read_seller_order(uuid)',
    'app.register_checkout(uuid,bytea,smallint)',
    'app.resolve_public_product_image_path(uuid,uuid)',
    'app.resolve_seller_product_image_path(uuid,uuid)',
    'app.review_seller_application(uuid,text,uuid)',
    'app.seller_has_shop_access()',
    'app.set_cart_quantity(uuid,integer)',
    'app.submit_seller_application()',
    'app.update_address(uuid,jsonb)',
    'app.update_profile(text)',
    'app.update_seller_product(uuid,jsonb,jsonb)'
  ];
BEGIN
  IF current_user <> 'app_owner' OR NOT EXISTS (
       SELECT FROM pg_namespace WHERE nspname='app' AND nspowner=current_user::regrole)
    OR (SELECT count(*) FROM pg_class WHERE relnamespace='app'::regnamespace AND relkind='r'
        AND relowner='app_owner'::regrole AND relrowsecurity)<>16
    OR EXISTS (SELECT FROM pg_roles WHERE rolname IN ('app_writer','app_catalog_reader','app_runtime')
        AND (rolsuper OR rolbypassrls OR rolcanlogin<>(rolname='app_runtime') OR has_schema_privilege(oid,'app','CREATE')))
    OR EXISTS (SELECT FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role')
        AND has_schema_privilege(oid,'app','USAGE,CREATE'))
    OR EXISTS (SELECT FROM pg_auth_members WHERE member='app_runtime'::regrole)
    OR EXISTS (SELECT FROM pg_class c WHERE c.relnamespace='app'::regnamespace AND c.relkind IN ('r','v')
        AND (has_table_privilege('app_runtime',c.oid,'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
          OR has_any_column_privilege('app_runtime',c.oid,'INSERT,UPDATE,REFERENCES')))
    OR ARRAY(SELECT oid::regprocedure::text FROM pg_proc WHERE pronamespace='app'::regnamespace
        AND has_function_privilege('app_runtime',oid,'EXECUTE') ORDER BY oid::regprocedure::text COLLATE "C") IS DISTINCT FROM prior
    OR ARRAY(SELECT c.relname||'.'||a.attname FROM pg_class c JOIN pg_attribute a ON c.oid=a.attrelid
        WHERE c.relnamespace='app'::regnamespace AND c.relkind IN ('r','v') AND a.attnum>0 AND NOT a.attisdropped
        AND has_column_privilege('app_runtime',c.oid,a.attnum,'SELECT')
        ORDER BY (c.relname||'.'||a.attname) COLLATE "C") IS DISTINCT FROM ARRAY[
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
    'public_catalog_products.shop_id',
    'public_catalog_shops.id',
    'public_catalog_shops.name'
    ]
    OR (SELECT count(*) FROM pg_policy WHERE polrelid IN ('app.videos'::regclass,'app.video_products'::regclass))<>4
    OR (SELECT count(*) FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid
        WHERE c.relnamespace='app'::regnamespace AND p.polname='t013_pending_verified_context'
          AND NOT p.polpermissive AND p.polcmd='*' AND 'app_runtime'::regrole=ANY(p.polroles)
          AND pg_get_expr(p.polqual,p.polrelid)='false' AND pg_get_expr(p.polwithcheck,p.polrelid)='false')<>15
    OR NOT EXISTS (SELECT FROM pg_policy WHERE polrelid='app.video_products'::regclass
      AND polname='t013_pending_verified_context' AND cardinality(polroles)=2
      AND polroles @> ARRAY['app_writer'::regrole::oid,'app_runtime'::regrole::oid]
      AND NOT polpermissive AND pg_get_expr(polqual,polrelid)='false' AND pg_get_expr(polwithcheck,polrelid)='false')
    OR (SELECT count(*) FROM pg_policy WHERE polname='t013_pending_verified_context'
        AND 'app_writer'::regrole=ANY(polroles))<>1
    OR EXISTS (SELECT FROM pg_proc WHERE pronamespace='app'::regnamespace AND proname LIKE '%video%')
    OR EXISTS (SELECT FROM pg_class c WHERE c.oid IN ('app.videos'::regclass,'app.video_products'::regclass)
       AND (has_any_column_privilege('app_catalog_reader',c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
          OR has_table_privilege('app_catalog_reader',c.oid,'DELETE,TRUNCATE,TRIGGER,MAINTAIN')
          OR has_table_privilege('app_writer',c.oid,'DELETE,TRUNCATE,TRIGGER,MAINTAIN')))
    OR has_any_column_privilege('app_writer','app.video_products','SELECT,INSERT,UPDATE,REFERENCES')
    OR EXISTS (SELECT FROM pg_attribute a CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','REFERENCES']) op
       WHERE a.attrelid='app.videos'::regclass AND a.attnum>0 AND NOT a.attisdropped
       AND has_column_privilege('app_writer',a.attrelid,a.attnum,op) IS DISTINCT FROM
         ((op='SELECT' AND a.attname IN ('id','moderation_hidden_at')) OR
          (op='UPDATE' AND a.attname IN ('moderation_hidden_at','updated_at'))))
    THEN RAISE EXCEPTION 'Q5 requires sealed migration 14' USING ERRCODE='42501'; END IF;
END
$baseline$;

SET LOCAL ROLE NONE;
GRANT app_writer TO CURRENT_USER WITH INHERIT FALSE, SET TRUE;
GRANT app_catalog_reader TO CURRENT_USER WITH INHERIT FALSE, SET TRUE;
SET LOCAL ROLE app_owner;
GRANT CREATE ON SCHEMA app TO app_writer, app_catalog_reader;

GRANT SELECT (shop_id, storage_path, caption, upload_status, upload_expires_at,
              duration_ms, is_public, published_at, deleted_at, created_at),
      INSERT (id, shop_id, storage_path, upload_expires_at),
      UPDATE (caption, upload_status, size_bytes, duration_ms, content_type,
              is_public, published_at, deleted_at)
  ON app.videos TO app_writer;
GRANT SELECT (video_id, product_id, shop_id), INSERT (video_id, product_id, shop_id), DELETE
  ON app.video_products TO app_writer;
GRANT SELECT (id, shop_id, caption, duration_ms, published_at, storage_path)
  ON app.videos TO app_catalog_reader;
GRANT SELECT (video_id, product_id, shop_id) ON app.video_products TO app_catalog_reader;

ALTER POLICY t013_pending_verified_context ON app.video_products TO app_runtime;

CREATE POLICY writer_seller_videos_select ON app.videos FOR SELECT TO app_writer
  USING (shop_id=app.seller_writer_shop_id());
CREATE POLICY writer_seller_videos_insert ON app.videos FOR INSERT TO app_writer
  WITH CHECK (shop_id=app.seller_writer_shop_id() AND upload_status='pending' AND NOT is_public
    AND published_at IS NULL AND deleted_at IS NULL AND moderation_hidden_at IS NULL
    AND size_bytes IS NULL AND duration_ms IS NULL AND content_type IS NULL);
CREATE POLICY writer_seller_videos_update ON app.videos FOR UPDATE TO app_writer
  USING (shop_id=app.seller_writer_shop_id() AND deleted_at IS NULL)
  WITH CHECK (shop_id=app.seller_writer_shop_id()
    AND (NOT is_public OR (deleted_at IS NULL AND upload_status='ready' AND published_at IS NOT NULL)));

CREATE POLICY writer_seller_links_select ON app.video_products FOR SELECT TO app_writer
  USING (shop_id=app.seller_writer_shop_id() AND EXISTS (
    SELECT FROM app.videos v WHERE v.id=video_products.video_id AND v.shop_id=video_products.shop_id AND v.deleted_at IS NULL));
CREATE POLICY writer_seller_links_insert ON app.video_products FOR INSERT TO app_writer
  WITH CHECK (shop_id=app.seller_writer_shop_id() AND EXISTS (
    SELECT FROM app.videos v WHERE v.id=video_products.video_id AND v.shop_id=video_products.shop_id
      AND v.deleted_at IS NULL AND v.upload_status='ready')
    AND EXISTS (SELECT FROM app.products p JOIN app.categories c ON c.id=p.category_id AND c.is_active
      WHERE p.id=video_products.product_id AND p.shop_id=video_products.shop_id
        AND p.status='active' AND p.moderation_hidden_at IS NULL
        AND EXISTS (SELECT FROM app.product_images i WHERE i.product_id=p.id)));
CREATE POLICY writer_seller_links_delete ON app.video_products FOR DELETE TO app_writer
  USING (shop_id=app.seller_writer_shop_id() AND EXISTS (
    SELECT FROM app.videos v WHERE v.id=video_products.video_id AND v.shop_id=video_products.shop_id AND v.deleted_at IS NULL));

-- Only policy expressions inspect private state. G1-G3 have no SELECT on those columns.
CREATE POLICY reader_public_videos_select ON app.videos FOR SELECT TO app_catalog_reader
  USING (current_setting('app.actor_kind',true)='guest' AND current_setting('app.actor_id',true)=''
    AND upload_status='ready' AND is_public AND published_at IS NOT NULL
    AND deleted_at IS NULL AND moderation_hidden_at IS NULL
    AND EXISTS (SELECT FROM app.public_catalog_shops s WHERE s.id=videos.shop_id));
CREATE POLICY reader_public_links_select ON app.video_products FOR SELECT TO app_catalog_reader
  USING (current_setting('app.actor_kind',true)='guest' AND current_setting('app.actor_id',true)=''
    AND EXISTS (SELECT FROM app.videos v WHERE v.id=video_products.video_id AND v.shop_id=video_products.shop_id)
    AND EXISTS (SELECT FROM app.public_catalog_products p
      WHERE p.id=video_products.product_id AND p.shop_id=video_products.shop_id));

-- Permissive Admin and Seller UPDATE policies combine with OR. Enforce column separation
-- even for a principal holding both roles. Only the existing Admin RPC exposes moderation.
CREATE FUNCTION app.videos_protect_update() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,pg_temp SET row_security=on
AS $$
BEGIN
  IF current_user <> 'app_writer' THEN RAISE insufficient_privilege; END IF;
  IF NEW.moderation_hidden_at IS DISTINCT FROM OLD.moderation_hidden_at THEN
    IF app.is_authenticated_admin() IS NOT TRUE OR OLD.moderation_hidden_at IS NOT NULL
      OR NEW.moderation_hidden_at IS NULL
      OR (to_jsonb(NEW)-'moderation_hidden_at'-'updated_at') IS DISTINCT FROM
         (to_jsonb(OLD)-'moderation_hidden_at'-'updated_at')
      THEN RAISE insufficient_privilege; END IF;
    RETURN NEW;
  END IF;
  IF OLD.shop_id IS DISTINCT FROM app.seller_writer_shop_id() OR OLD.deleted_at IS NOT NULL
    OR (NEW.id,NEW.shop_id,NEW.storage_path,NEW.upload_expires_at,NEW.created_at)
       IS DISTINCT FROM (OLD.id,OLD.shop_id,OLD.storage_path,OLD.upload_expires_at,OLD.created_at)
    OR (OLD.published_at IS NOT NULL AND NEW.published_at IS DISTINCT FROM OLD.published_at)
    OR (OLD.published_at IS NULL AND NEW.published_at IS NOT NULL AND NOT NEW.is_public)
    OR (OLD.upload_status<>'pending' AND (NEW.upload_status,NEW.size_bytes,NEW.duration_ms,NEW.content_type)
       IS DISTINCT FROM (OLD.upload_status,OLD.size_bytes,OLD.duration_ms,OLD.content_type))
    OR (NEW.upload_status<>'ready' AND
        (NEW.size_bytes IS NOT NULL OR NEW.duration_ms IS NOT NULL OR NEW.content_type IS NOT NULL))
    THEN RAISE insufficient_privilege; END IF;
  IF OLD.upload_status='pending' AND NEW.upload_status<>'pending' THEN
    IF clock_timestamp()>=OLD.upload_expires_at THEN RAISE SQLSTATE 'P0V05'; END IF;
    IF NEW.upload_status='ready' AND (NEW.content_type IS DISTINCT FROM 'video/mp4'
        OR NEW.duration_ms IS NULL OR NEW.duration_ms NOT BETWEEN 1 AND 60000
        OR NEW.size_bytes IS NULL OR NEW.size_bytes NOT BETWEEN 1 AND 50000000
        OR NEW.storage_path IS DISTINCT FROM format('videos/%s/%s/%s.mp4',NEW.shop_id,NEW.id,NEW.size_bytes))
      THEN RAISE SQLSTATE 'P0V06'; END IF;
  END IF;
  IF NEW.is_public AND NOT OLD.is_public AND (NEW.moderation_hidden_at IS NOT NULL OR NOT EXISTS (
    SELECT FROM app.video_products l JOIN app.products p ON p.id=l.product_id AND p.shop_id=l.shop_id
    JOIN app.categories c ON c.id=p.category_id AND c.is_active
    WHERE l.video_id=OLD.id AND l.shop_id=OLD.shop_id AND p.status='active' AND p.moderation_hidden_at IS NULL
      AND EXISTS (SELECT FROM app.product_images i WHERE i.product_id=p.id)))
    THEN RAISE SQLSTATE 'P0V04'; END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION app.videos_protect_update() FROM PUBLIC, anon, authenticated, service_role, app_runtime;
CREATE TRIGGER videos_protect_update_trg BEFORE UPDATE ON app.videos
  FOR EACH ROW EXECUTE FUNCTION app.videos_protect_update();

SET LOCAL ROLE app_writer;

CREATE FUNCTION app.seller_video_json(p_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog,pg_temp SET row_security=on
AS $$
  SELECT jsonb_build_object('id',v.id,'caption',v.caption,'upload_status',v.upload_status,
    'is_public',v.is_public,'moderation_hidden',v.moderation_hidden_at IS NOT NULL,
    'duration_ms',v.duration_ms,'product_ids',coalesce((
      SELECT jsonb_agg(l.product_id ORDER BY l.product_id)
      FROM app.video_products l WHERE l.video_id=v.id AND l.shop_id=v.shop_id
    ),'[]'::jsonb))
  FROM app.videos v WHERE v.id=p_id AND v.shop_id=app.seller_writer_shop_id() AND v.deleted_at IS NULL
$$;

CREATE FUNCTION app.open_seller_video_upload(p_type text,p_size bigint) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,pg_temp SET row_security=on
AS $$
DECLARE
  shop uuid := app.seller_writer_shop_id();
  vid uuid := gen_random_uuid();
  object_key text;
  expires timestamptz;
BEGIN
  IF shop IS NULL THEN RAISE SQLSTATE 'P0V01'; END IF;
  IF p_type IS DISTINCT FROM 'video/mp4' OR p_size IS NULL OR p_size NOT BETWEEN 1 AND 50000000 THEN
    RAISE SQLSTATE 'P0V06';
  END IF;
  PERFORM p.id FROM app.products p JOIN app.categories c ON c.id=p.category_id AND c.is_active
  WHERE p.shop_id=shop AND p.status='active' AND p.moderation_hidden_at IS NULL
    AND EXISTS (SELECT FROM app.product_images i WHERE i.product_id=p.id)
  ORDER BY p.id LIMIT 1 FOR SHARE OF p;
  IF NOT FOUND THEN RAISE SQLSTATE 'P0V03'; END IF;
  object_key := format('videos/%s/%s/%s.mp4',shop,vid,p_size);
  expires := clock_timestamp()+interval '30 minutes';
  INSERT INTO app.videos(id,shop_id,storage_path,upload_expires_at)
  VALUES(vid,shop,object_key,expires);
  RETURN jsonb_build_object('video_id',vid,'storage_path',object_key,'expires_at',expires);
END
$$;

CREATE FUNCTION app.read_seller_video_upload(p_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp SET row_security=on
AS $$
DECLARE
  shop uuid := app.seller_writer_shop_id();
  rec record;
BEGIN
  IF shop IS NULL THEN RAISE SQLSTATE 'P0V01'; END IF;
  SELECT v.upload_status,v.storage_path,v.upload_expires_at INTO rec FROM app.videos v
  WHERE v.id=p_id AND v.shop_id=shop AND v.deleted_at IS NULL;
  IF NOT FOUND THEN RAISE SQLSTATE 'P0V02'; END IF;
  IF rec.upload_status='rejected' THEN RAISE SQLSTATE 'P0V06'; END IF;
  IF rec.upload_status='pending' AND clock_timestamp()>=rec.upload_expires_at THEN RAISE SQLSTATE 'P0V05'; END IF;
  RETURN jsonb_build_object('video',app.seller_video_json(p_id),'storage_path',rec.storage_path,
    'expires_at',rec.upload_expires_at);
END
$$;

CREATE FUNCTION app.lock_seller_video_upload(p_id uuid,p_path text) RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=pg_catalog,pg_temp SET row_security=on
AS $$
DECLARE
  shop uuid := app.seller_writer_shop_id();
  rec record;
BEGIN
  IF shop IS NULL THEN RAISE SQLSTATE 'P0V01'; END IF;
  SELECT v.upload_status,v.upload_expires_at INTO rec FROM app.videos v
  WHERE v.id=p_id AND v.shop_id=shop AND v.storage_path=p_path AND v.deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE SQLSTATE 'P0V02'; END IF;
  IF rec.upload_status='pending' AND clock_timestamp()>=rec.upload_expires_at THEN RAISE SQLSTATE 'P0V05'; END IF;
  RETURN rec.upload_status;
END
$$;

CREATE FUNCTION app.finalize_seller_video_upload(p_id uuid,p_path text,p_bytes bigint,p_ms integer,p_type text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,pg_temp SET row_security=on
AS $$
DECLARE
  state text := app.lock_seller_video_upload(p_id,p_path);
  shop uuid := app.seller_writer_shop_id();
BEGIN
  IF state='rejected' THEN RAISE SQLSTATE 'P0V06'; END IF;
  IF state='pending' THEN
    IF p_type IS DISTINCT FROM 'video/mp4' OR p_bytes IS NULL OR p_bytes NOT BETWEEN 1 AND 50000000
      OR p_ms IS NULL OR p_ms NOT BETWEEN 1 AND 60000
      OR p_path IS DISTINCT FROM format('videos/%s/%s/%s.mp4',shop,p_id,p_bytes)
    THEN RAISE SQLSTATE 'P0V06'; END IF;
    UPDATE app.videos SET upload_status='ready',size_bytes=p_bytes,duration_ms=p_ms,content_type=p_type,
      updated_at=clock_timestamp()
    WHERE id=p_id AND shop_id=shop AND upload_status='pending' AND upload_expires_at>clock_timestamp();
    IF NOT FOUND THEN RAISE SQLSTATE 'P0V05'; END IF;
  END IF;
  RETURN app.seller_video_json(p_id);
END
$$;

CREATE FUNCTION app.reject_seller_video_upload(p_id uuid,p_path text) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,pg_temp SET row_security=on
AS $$
BEGIN
  IF app.lock_seller_video_upload(p_id,p_path)='pending' THEN
    UPDATE app.videos SET upload_status='rejected',updated_at=clock_timestamp()
    WHERE id=p_id AND shop_id=app.seller_writer_shop_id() AND upload_status='pending'
      AND upload_expires_at>clock_timestamp();
    IF NOT FOUND THEN RAISE SQLSTATE 'P0V05'; END IF;
  END IF;
  RETURN app.seller_video_json(p_id);
END
$$;

CREATE FUNCTION app.list_seller_videos(n integer,after_at timestamptz,after_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp SET row_security=on
AS $$
DECLARE shop uuid := app.seller_writer_shop_id();
BEGIN
  IF shop IS NULL THEN RAISE SQLSTATE 'P0V01'; END IF;
  IF n IS NULL OR n NOT BETWEEN 2 AND 51 OR (after_at IS NULL)<>(after_id IS NULL) THEN RAISE SQLSTATE 'P0V07'; END IF;
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('item',app.seller_video_json(x.id),'at',x.created_at)
    ORDER BY x.created_at DESC,x.id DESC),'[]'::jsonb)
    FROM (SELECT v.id,v.created_at FROM app.videos v
      WHERE v.shop_id=shop AND v.deleted_at IS NULL AND (after_at IS NULL OR (v.created_at,v.id)<(after_at,after_id))
      ORDER BY v.created_at DESC,v.id DESC LIMIT n) x);
END
$$;

CREATE FUNCTION app.update_seller_video(p_id uuid,patch jsonb) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,pg_temp SET row_security=on
AS $$
DECLARE
  shop uuid := app.seller_writer_shop_id();
  rec record;
  pub boolean;
  ids uuid[];
  linked integer;
BEGIN
  IF shop IS NULL THEN RAISE SQLSTATE 'P0V01'; END IF;
  SELECT v.upload_status,v.is_public,v.moderation_hidden_at INTO rec
  FROM app.videos v WHERE v.id=p_id AND v.shop_id=shop AND v.deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE SQLSTATE 'P0V02'; END IF;
  IF jsonb_typeof(patch) IS DISTINCT FROM 'object' THEN RAISE SQLSTATE 'P0V07'; END IF;
  IF patch - ARRAY['caption','is_public','product_ids'] <> '{}'::jsonb
    OR jsonb_typeof(patch->'caption') NOT IN ('string','null')
    OR jsonb_typeof(patch->'is_public') <> 'boolean'
    OR jsonb_typeof(patch->'product_ids') <> 'array'
  THEN RAISE SQLSTATE 'P0V07'; END IF;
  pub := coalesce((patch->>'is_public')::boolean,rec.is_public);
  IF patch ? 'product_ids' OR patch->'is_public'='true'::jsonb THEN
    IF rec.upload_status<>'ready' OR (pub AND rec.moderation_hidden_at IS NOT NULL) THEN RAISE SQLSTATE 'P0V04'; END IF;
    IF patch ? 'product_ids' THEN
      IF EXISTS (SELECT FROM jsonb_array_elements_text(patch->'product_ids') i(val)
        WHERE val IS NULL OR val !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$') THEN RAISE SQLSTATE 'P0V07'; END IF;
      ids := ARRAY(SELECT val::uuid FROM jsonb_array_elements_text(patch->'product_ids') i(val));
    ELSE
      ids := ARRAY(SELECT product_id FROM app.video_products WHERE video_id=p_id AND shop_id=shop);
    END IF;
    IF pub AND cardinality(ids)=0 THEN RAISE SQLSTATE 'P0V04'; END IF;
    -- Lock in deterministic order, then use a fresh snapshot for catalog and image checks.
    PERFORM p.id FROM app.products p WHERE p.shop_id=shop AND p.id=ANY(ids) ORDER BY p.id FOR SHARE OF p;
    SELECT count(*) INTO linked FROM app.products p JOIN app.categories c ON c.id=p.category_id AND c.is_active
    WHERE p.shop_id=shop AND p.id=ANY(ids) AND p.status='active' AND p.moderation_hidden_at IS NULL
      AND EXISTS (SELECT FROM app.product_images i WHERE i.product_id=p.id);
    IF linked<>cardinality(ids) THEN RAISE SQLSTATE 'P0V03'; END IF;
    IF patch ? 'product_ids' THEN
      DELETE FROM app.video_products WHERE video_id=p_id AND shop_id=shop AND NOT(product_id=ANY(ids));
      INSERT INTO app.video_products(video_id,product_id,shop_id)
      SELECT p_id,x,shop FROM unnest(ids) AS i(x)
      WHERE NOT EXISTS (SELECT FROM app.video_products l WHERE l.video_id=p_id AND l.shop_id=shop AND l.product_id=x);
    END IF;
  END IF;
  UPDATE app.videos SET caption=CASE WHEN patch ? 'caption' THEN patch->>'caption' ELSE caption END,
    is_public=pub, published_at=CASE WHEN pub THEN coalesce(published_at,clock_timestamp()) ELSE published_at END,
    updated_at=clock_timestamp()
  WHERE id=p_id AND shop_id=shop AND deleted_at IS NULL;
  IF NOT FOUND THEN RAISE SQLSTATE 'P0V02'; END IF;
  RETURN app.seller_video_json(p_id);
END
$$;

CREATE FUNCTION app.soft_delete_seller_video(p_id uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,pg_temp SET row_security=on
AS $$
DECLARE shop uuid := app.seller_writer_shop_id();
BEGIN
  IF shop IS NULL THEN RAISE SQLSTATE 'P0V01'; END IF;
  UPDATE app.videos SET deleted_at=clock_timestamp(),is_public=false,updated_at=clock_timestamp()
  WHERE id=p_id AND shop_id=shop AND deleted_at IS NULL;
  IF NOT FOUND AND NOT EXISTS(SELECT FROM app.videos WHERE id=p_id AND shop_id=shop AND deleted_at IS NOT NULL)
    THEN RAISE SQLSTATE 'P0V02'; END IF;
END
$$;

REVOKE ALL ON FUNCTION app.seller_video_json(uuid), app.lock_seller_video_upload(uuid,text)
  FROM PUBLIC, anon, authenticated, service_role, app_runtime;
REVOKE ALL ON FUNCTION
  app.open_seller_video_upload(text,bigint),
  app.read_seller_video_upload(uuid),
  app.finalize_seller_video_upload(uuid,text,bigint,integer,text),
  app.reject_seller_video_upload(uuid,text),
  app.list_seller_videos(integer,timestamptz,uuid),
  app.update_seller_video(uuid,jsonb),
  app.soft_delete_seller_video(uuid)
  FROM PUBLIC, anon, authenticated, service_role, app_runtime;
GRANT EXECUTE ON FUNCTION
  app.open_seller_video_upload(text,bigint),
  app.read_seller_video_upload(uuid),
  app.finalize_seller_video_upload(uuid,text,bigint,integer,text),
  app.reject_seller_video_upload(uuid,text),
  app.list_seller_videos(integer,timestamptz,uuid),
  app.update_seller_video(uuid,jsonb),
  app.soft_delete_seller_video(uuid)
  TO app_runtime;

SET LOCAL ROLE app_catalog_reader;
CREATE FUNCTION app.list_public_videos(n integer,after_at timestamptz,after_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp SET row_security=on
AS $$
BEGIN
  IF current_setting('app.actor_kind',true) IS DISTINCT FROM 'guest'
    OR current_setting('app.actor_id',true) IS DISTINCT FROM '' THEN RAISE SQLSTATE 'P0V01'; END IF;
  IF n IS NULL OR n NOT BETWEEN 2 AND 51 OR (after_at IS NULL)<>(after_id IS NULL) THEN RAISE SQLSTATE 'P0V07'; END IF;
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('at',x.published_at,'item',to_jsonb(x))
    ORDER BY x.published_at DESC,x.id DESC),'[]'::jsonb)
    FROM (SELECT v.id,v.caption,v.duration_ms,v.published_at,v.shop_id FROM app.videos v
      WHERE v.published_at IS NOT NULL
      AND (after_at IS NULL OR (v.published_at,v.id)<(after_at,after_id))
      ORDER BY v.published_at DESC,v.id DESC LIMIT n) x);
END
$$;

CREATE FUNCTION app.resolve_public_video_path(p_id uuid) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp SET row_security=on
AS $$
DECLARE object_key text;
BEGIN
  IF current_setting('app.actor_kind',true) IS DISTINCT FROM 'guest'
    OR current_setting('app.actor_id',true) IS DISTINCT FROM '' THEN RAISE SQLSTATE 'P0V01'; END IF;
  SELECT v.storage_path INTO object_key FROM app.videos v
  WHERE v.id=p_id AND v.published_at IS NOT NULL;
  IF NOT FOUND THEN RAISE SQLSTATE 'P0V02'; END IF;
  RETURN object_key;
END
$$;

CREATE FUNCTION app.list_public_video_products(p_id uuid,n integer,after_at timestamptz,after_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp SET row_security=on
AS $$
DECLARE shop uuid;
BEGIN
  IF current_setting('app.actor_kind',true) IS DISTINCT FROM 'guest'
    OR current_setting('app.actor_id',true) IS DISTINCT FROM '' THEN RAISE SQLSTATE 'P0V01'; END IF;
  IF n IS NULL OR n NOT BETWEEN 2 AND 51 OR (after_at IS NULL)<>(after_id IS NULL) THEN RAISE SQLSTATE 'P0V07'; END IF;
  SELECT v.shop_id INTO shop FROM app.videos v
  WHERE v.id=p_id AND v.published_at IS NOT NULL;
  IF NOT FOUND THEN RAISE SQLSTATE 'P0V02'; END IF;
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('at',x.created_at,'item',to_jsonb(x)-'created_at')
    ORDER BY x.created_at DESC,x.id DESC),'[]'::jsonb)
    FROM (SELECT p.id,p.shop_id,p.category_id,p.name,p.price_amount::text AS price_amount,p.in_stock,p.images,p.created_at
      FROM app.video_products l JOIN app.videos v ON v.id=l.video_id AND v.shop_id=l.shop_id
      JOIN app.public_catalog_products p ON p.id=l.product_id AND p.shop_id=l.shop_id
      WHERE l.video_id=p_id AND l.shop_id=shop
        AND (after_at IS NULL OR (p.created_at,p.id)<(after_at,after_id))
      ORDER BY p.created_at DESC,p.id DESC LIMIT n) x);
END
$$;

REVOKE ALL ON FUNCTION
  app.list_public_videos(integer,timestamptz,uuid),
  app.resolve_public_video_path(uuid),
  app.list_public_video_products(uuid,integer,timestamptz,uuid)
  FROM PUBLIC, anon, authenticated, service_role, app_runtime;
GRANT EXECUTE ON FUNCTION
  app.list_public_videos(integer,timestamptz,uuid),
  app.resolve_public_video_path(uuid),
  app.list_public_video_products(uuid,integer,timestamptz,uuid)
  TO app_runtime;

SET LOCAL ROLE app_owner;
REVOKE CREATE ON SCHEMA app FROM app_writer, app_catalog_reader;
SET LOCAL ROLE NONE;
REVOKE app_writer FROM CURRENT_USER;
GRANT app_catalog_reader TO CURRENT_USER WITH INHERIT FALSE, SET FALSE;
