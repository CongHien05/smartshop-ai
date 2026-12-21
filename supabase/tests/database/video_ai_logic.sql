-- 006 Q5 pending. Only unit-test bodies in a fresh synthetic database.
-- No policy/ACL changes. app_owner's existing default ACL denies EXECUTE to PUBLIC.
-- Run with psql -1. Never install this file as a production migration.
DO $isolation$
BEGIN
  IF current_database() <> 'smartshop_catalog_test' OR inet_server_addr() IS DISTINCT FROM '127.0.0.1'::inet
    OR current_setting('smartshop.video_unit',true) IS DISTINCT FROM 'isolated'
    OR EXISTS (SELECT FROM pg_proc WHERE pronamespace='app'::regnamespace AND proname LIKE '%video%')
    OR NOT EXISTS (SELECT FROM pg_default_acl WHERE defaclrole='app_owner'::regrole
       AND defaclnamespace=0 AND defaclobjtype='f' AND NOT EXISTS (
         SELECT FROM aclexplode(defaclacl) WHERE grantee<>defaclrole AND privilege_type='EXECUTE'))
  THEN RAISE EXCEPTION 'Dedicated sealed fixture required'; END IF;
END
$isolation$;
SET LOCAL ROLE app_owner;
SET LOCAL search_path = pg_catalog;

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
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=pg_catalog,pg_temp SET row_security=on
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
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog,pg_temp SET row_security=on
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
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=pg_catalog,pg_temp SET row_security=on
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
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=pg_catalog,pg_temp SET row_security=on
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
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog,pg_temp SET row_security=on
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
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=pg_catalog,pg_temp SET row_security=on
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
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=pg_catalog,pg_temp SET row_security=on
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

CREATE FUNCTION app.list_public_videos(n integer,after_at timestamptz,after_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog,pg_temp SET row_security=on
AS $$
BEGIN
  IF current_setting('app.actor_kind',true) IS DISTINCT FROM 'guest'
    OR current_setting('app.actor_id',true) IS DISTINCT FROM '' THEN RAISE SQLSTATE 'P0V01'; END IF;
  IF n IS NULL OR n NOT BETWEEN 2 AND 51 OR (after_at IS NULL)<>(after_id IS NULL) THEN RAISE SQLSTATE 'P0V07'; END IF;
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('at',x.published_at,'item',to_jsonb(x))
    ORDER BY x.published_at DESC,x.id DESC),'[]'::jsonb)
    FROM (SELECT v.id,v.caption,v.duration_ms,v.published_at,v.shop_id FROM app.videos v
      WHERE v.is_public AND v.upload_status='ready' AND v.published_at IS NOT NULL
      AND v.deleted_at IS NULL AND v.moderation_hidden_at IS NULL
      AND EXISTS (SELECT FROM app.public_catalog_shops s WHERE s.id=v.shop_id)
      AND (after_at IS NULL OR (v.published_at,v.id)<(after_at,after_id))
      ORDER BY v.published_at DESC,v.id DESC LIMIT n) x);
END
$$;

CREATE FUNCTION app.resolve_public_video_path(p_id uuid) RETURNS text
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog,pg_temp SET row_security=on
AS $$
DECLARE object_key text;
BEGIN
  IF current_setting('app.actor_kind',true) IS DISTINCT FROM 'guest'
    OR current_setting('app.actor_id',true) IS DISTINCT FROM '' THEN RAISE SQLSTATE 'P0V01'; END IF;
  SELECT v.storage_path INTO object_key FROM app.videos v
  WHERE v.id=p_id AND v.is_public AND v.upload_status='ready' AND v.published_at IS NOT NULL
      AND v.deleted_at IS NULL AND v.moderation_hidden_at IS NULL
      AND EXISTS (SELECT FROM app.public_catalog_shops s WHERE s.id=v.shop_id);
  IF NOT FOUND THEN RAISE SQLSTATE 'P0V02'; END IF;
  RETURN object_key;
END
$$;

CREATE FUNCTION app.list_public_video_products(p_id uuid,n integer,after_at timestamptz,after_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog,pg_temp SET row_security=on
AS $$
DECLARE shop uuid;
BEGIN
  IF current_setting('app.actor_kind',true) IS DISTINCT FROM 'guest'
    OR current_setting('app.actor_id',true) IS DISTINCT FROM '' THEN RAISE SQLSTATE 'P0V01'; END IF;
  IF n IS NULL OR n NOT BETWEEN 2 AND 51 OR (after_at IS NULL)<>(after_id IS NULL) THEN RAISE SQLSTATE 'P0V07'; END IF;
  SELECT v.shop_id INTO shop FROM app.videos v
  WHERE v.id=p_id AND v.is_public AND v.upload_status='ready' AND v.published_at IS NOT NULL
      AND v.deleted_at IS NULL AND v.moderation_hidden_at IS NULL
      AND EXISTS (SELECT FROM app.public_catalog_shops s WHERE s.id=v.shop_id);
  IF NOT FOUND THEN RAISE SQLSTATE 'P0V02'; END IF;
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('at',x.created_at,'item',to_jsonb(x)-'created_at')
    ORDER BY x.created_at DESC,x.id DESC),'[]'::jsonb)
    FROM (SELECT p.id,p.shop_id,p.category_id,p.name,p.price_amount::text AS price_amount,p.in_stock,p.images,p.created_at
      FROM app.video_products l JOIN app.public_catalog_products p ON p.id=l.product_id AND p.shop_id=l.shop_id
      WHERE l.video_id=p_id AND l.shop_id=shop
        AND (after_at IS NULL OR (p.created_at,p.id)<(after_at,after_id))
      ORDER BY p.created_at DESC,p.id DESC LIMIT n) x);
END
$$;
SET LOCAL ROLE NONE;
