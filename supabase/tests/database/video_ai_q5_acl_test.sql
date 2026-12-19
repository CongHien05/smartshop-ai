-- T020. Positive control for the login and exact post-#15 authorization surface.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL search_path=pg_catalog;
DO $acl$
DECLARE
  baseline constant text[] := ARRAY[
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
  seller constant text[] := ARRAY[
    'app.open_seller_video_upload(text,bigint)',
    'app.read_seller_video_upload(uuid)',
    'app.finalize_seller_video_upload(uuid,text,bigint,integer,text)',
    'app.reject_seller_video_upload(uuid,text)',
    'app.list_seller_videos(integer,timestamp with time zone,uuid)',
    'app.update_seller_video(uuid,jsonb)',
    'app.soft_delete_seller_video(uuid)'
  ];
  guest constant text[] := ARRAY[
    'app.list_public_videos(integer,timestamp with time zone,uuid)',
    'app.resolve_public_video_path(uuid)',
    'app.list_public_video_products(uuid,integer,timestamp with time zone,uuid)'
  ];
  allowed text[] := baseline || seller || guest;
  actual text[];
  role_name text;
  rel text;
  privilege text;
  expected text[];
  internal_name text;
BEGIN
  IF current_user <> 'app_runtime' OR session_user <> current_user OR NOT EXISTS (
    SELECT FROM pg_stat_activity WHERE pid=pg_backend_pid() AND usename=current_user AND client_addr='127.0.0.1')
    OR current_database()<>'smartshop_catalog_test' OR current_setting('row_security')<>'on' THEN
    RAISE EXCEPTION 'Real isolated runtime login required';
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname IN ('app_runtime','app_writer','app_catalog_reader')
        AND (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication
          OR rolcanlogin<>(rolname='app_runtime') OR has_schema_privilege(oid,'app','CREATE')))
     OR EXISTS (SELECT FROM pg_auth_members WHERE member='app_runtime'::regrole)
     OR EXISTS (SELECT FROM pg_class WHERE relnamespace='app'::regnamespace AND relkind='r'
        AND (relowner<>'app_owner'::regrole OR NOT relrowsecurity))
     OR EXISTS (SELECT FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role')
        AND has_schema_privilege(oid,'app','USAGE,CREATE')) THEN RAISE EXCEPTION 'Role boundary'; END IF;

  SELECT array_agg(oid::regprocedure::text ORDER BY oid::regprocedure::text COLLATE "C") INTO actual
    FROM pg_proc WHERE pronamespace='app'::regnamespace AND has_function_privilege(current_user,oid,'EXECUTE');
  IF cardinality(actual)<>42 OR actual IS DISTINCT FROM ARRAY(SELECT x FROM unnest(allowed) x ORDER BY x COLLATE "C")
    THEN RAISE EXCEPTION 'Wrong set of callable signatures: %',actual; END IF;
  IF EXISTS (
    SELECT FROM pg_proc f WHERE f.pronamespace='app'::regnamespace AND f.oid::regprocedure::text=ANY(allowed)
      AND (NOT f.prosecdef OR f.proowner <> CASE
        WHEN f.oid::regprocedure::text=ANY(guest) OR f.proname='resolve_public_product_image_path'
        THEN 'app_catalog_reader'::regrole ELSE 'app_writer'::regrole END
        OR NOT coalesce(f.proconfig,'{}') @> ARRAY['search_path=pg_catalog, pg_temp','row_security=on']
        OR EXISTS (SELECT FROM aclexplode(coalesce(f.proacl,acldefault('f',f.proowner))) x
          WHERE x.grantee NOT IN (f.proowner,'app_runtime'::regrole) OR x.is_grantable)
        OR EXISTS (SELECT FROM pg_roles r WHERE r.rolname IN ('anon','authenticated','service_role')
                    AND has_function_privilege(r.oid,f.oid,'EXECUTE'))))
    THEN RAISE EXCEPTION 'Wrong definer, config or ACL'; END IF;
  FOREACH internal_name IN ARRAY ARRAY['app.seller_video_json(uuid)','app.lock_seller_video_upload(uuid,text)',
                                      'app.videos_protect_update()'] LOOP
    IF NOT EXISTS (SELECT FROM pg_proc f WHERE f.oid=to_regprocedure(internal_name) AND NOT f.prosecdef
      AND f.proowner=CASE WHEN f.proname='videos_protect_update' THEN 'app_owner'::regrole ELSE 'app_writer'::regrole END
      AND f.proconfig @> ARRAY['search_path=pg_catalog, pg_temp','row_security=on']
      AND NOT EXISTS (SELECT FROM aclexplode(coalesce(f.proacl,acldefault('f',f.proowner))) a WHERE a.grantee<>f.proowner))
    THEN RAISE EXCEPTION 'Internal helper leaked: %',internal_name; END IF;
  END LOOP;
  IF (SELECT count(*) FROM pg_policy WHERE polname='t013_pending_verified_context'
    AND polroles=ARRAY['app_runtime'::regrole::oid] AND NOT polpermissive AND polcmd='*'
    AND pg_get_expr(polqual,polrelid)='false' AND pg_get_expr(polwithcheck,polrelid)='false')<>15
    OR EXISTS(SELECT FROM pg_policy WHERE polname='t013_pending_verified_context' AND 'app_writer'::regrole=ANY(polroles))
    OR (SELECT count(*) FROM pg_policy WHERE polrelid IN ('app.videos'::regclass,'app.video_products'::regclass))<>12
    OR NOT EXISTS(SELECT FROM pg_trigger WHERE tgrelid='app.videos'::regclass AND tgname='videos_protect_update_trg'
                  AND tgfoid='app.videos_protect_update()'::regprocedure AND tgenabled='O')
    THEN RAISE EXCEPTION 'Policy or trigger drift'; END IF;

  SELECT array_agg(c.relname||'.'||a.attname ORDER BY (c.relname||'.'||a.attname) COLLATE "C") INTO actual
    FROM pg_class c JOIN pg_attribute a ON c.oid=a.attrelid
    WHERE c.relnamespace='app'::regnamespace AND c.relkind IN ('r','v') AND a.attnum>0 AND NOT a.attisdropped
      AND has_column_privilege(current_user,c.oid,a.attnum,'SELECT');
  IF actual IS DISTINCT FROM ARRAY[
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
  ] OR EXISTS (SELECT FROM pg_class c WHERE c.relnamespace='app'::regnamespace AND c.relkind IN ('r','v')
    AND (has_table_privilege(current_user,c.oid,'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
      OR has_any_column_privilege(current_user,c.oid,'INSERT,UPDATE,REFERENCES')))
    THEN RAISE EXCEPTION 'Runtime read/write drift'; END IF;

  FOREACH role_name IN ARRAY ARRAY['app_writer','app_catalog_reader'] LOOP
    FOREACH rel IN ARRAY ARRAY['app.videos','app.video_products'] LOOP
      IF has_table_privilege(role_name,rel,'DELETE')<>(rel='app.video_products' AND role_name='app_writer')
        OR has_table_privilege(role_name,rel,'SELECT,INSERT,UPDATE,TRUNCATE,TRIGGER,REFERENCES,MAINTAIN')
        THEN RAISE EXCEPTION 'Table grants drift: % %',role_name,rel; END IF;
      FOREACH privilege IN ARRAY ARRAY['SELECT','INSERT','UPDATE','REFERENCES'] LOOP
        expected := CASE
          WHEN rel='app.video_products' AND (privilege='SELECT' OR (role_name='app_writer' AND privilege='INSERT'))
            THEN ARRAY['product_id','shop_id','video_id']
          WHEN rel='app.videos' AND role_name='app_catalog_reader' AND privilege='SELECT'
            THEN ARRAY['caption','duration_ms','id','published_at','shop_id','storage_path']
          WHEN rel='app.videos' AND role_name='app_writer' AND privilege='SELECT'
            THEN ARRAY['caption','created_at','deleted_at','duration_ms','id','is_public','moderation_hidden_at','published_at','shop_id','storage_path','upload_expires_at','upload_status']
          WHEN rel='app.videos' AND role_name='app_writer' AND privilege='INSERT'
            THEN ARRAY['id','shop_id','storage_path','upload_expires_at']
          WHEN rel='app.videos' AND role_name='app_writer' AND privilege='UPDATE'
            THEN ARRAY['caption','content_type','deleted_at','duration_ms','is_public','moderation_hidden_at','published_at','size_bytes','updated_at','upload_status']
          ELSE ARRAY[]::text[] END;
        actual := ARRAY(SELECT attname::text FROM pg_attribute WHERE attrelid=rel::regclass
          AND attnum>0 AND NOT attisdropped AND has_column_privilege(role_name,rel,attnum,privilege)
          ORDER BY attname COLLATE "C");
        IF actual IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Column mismatch % % % %',role_name,rel,privilege,actual; END IF;
      END LOOP;
    END LOOP;
  END LOOP;
END
$acl$;
SELECT 'Q5|login='||session_user||'|42 exact signatures, 15/0 barriers, 15 read columns, 0 direct DML, exact media ACL|PASS';
-- S02: Fail-closed contexts, Guest-only public image resolver, and Seller-only denials.
DO $s02$
DECLARE
  v_caught boolean;
  v_path text;
BEGIN
  -- Missing / Guest / Customer / Admin denied on Seller product routines.
  v_caught := false;
  BEGIN PERFORM app.list_seller_products(NULL, 20, NULL, NULL); EXCEPTION WHEN SQLSTATE 'P0C02' THEN v_caught := true; END;
  IF NOT v_caught THEN RAISE EXCEPTION 'Missing context passed list_seller_products'; END IF;

  PERFORM set_config('app.actor_kind', 'guest', true);
  PERFORM set_config('app.actor_id', '', true);
  -- Public image resolver returns path ONLY for public active product(1), NULL for hidden(5) & moderated(6)!
  SELECT app.resolve_public_product_image_path(
    '40000000-0000-4000-8000-000000000001',
    '50000000-0000-4000-8000-000000000001'
  ) INTO v_path;
  IF v_path IS DISTINCT FROM 'fixture-private-path/01' THEN
    RAISE EXCEPTION 'Public image resolver failed on active product(1): %', v_path;
  END IF;

  SELECT app.resolve_public_product_image_path(
    '40000000-0000-4000-8000-000000000005',
    '50000000-0000-4000-8000-000000000005'
  ) INTO v_path;
  IF v_path IS NOT NULL THEN
    RAISE EXCEPTION 'Public image resolver leaked hidden product(5) path!';
  END IF;

  SELECT app.resolve_public_product_image_path(
    '40000000-0000-4000-8000-000000000006',
    '50000000-0000-4000-8000-000000000006'
  ) INTO v_path;
  IF v_path IS NOT NULL THEN
    RAISE EXCEPTION 'Public image resolver leaked moderated product(6) path!';
  END IF;

  -- Under authenticated context, public image resolver MUST return NULL (strict Guest-only)!
  PERFORM set_config('app.actor_kind', 'authenticated', true);
  PERFORM set_config('app.actor_id', '10000000-0000-4000-8000-000000000002', true);
  SELECT app.resolve_public_product_image_path(
    '40000000-0000-4000-8000-000000000001',
    '50000000-0000-4000-8000-000000000001'
  ) INTO v_path;
  IF v_path IS NOT NULL THEN
    RAISE EXCEPTION 'Public image resolver leaked path under authenticated context!';
  END IF;

  -- Buyer B denied Seller product list.
  v_caught := false;
  BEGIN PERFORM app.list_seller_products(NULL, 20, NULL, NULL); EXCEPTION WHEN SQLSTATE 'P0C02' THEN v_caught := true; END;
  IF NOT v_caught THEN RAISE EXCEPTION 'Buyer B passed list_seller_products'; END IF;
END
$s02$;
SELECT 'S02_FAIL_CLOSED_AND_IMAGE_RESOLVER|PASS';


COMMIT;
DO $ctx$
BEGIN
  IF nullif(current_setting('app.actor_id',true),'') IS NOT NULL OR nullif(current_setting('app.actor_kind',true),'') IS NOT NULL
    THEN RAISE EXCEPTION 'Context leaked across commit'; END IF;
  BEGIN PERFORM app.list_seller_videos(2,null,null); RAISE EXCEPTION 'No actor';
  EXCEPTION WHEN SQLSTATE 'P0V01' THEN NULL; END;
  PERFORM set_config('app.actor_kind','guest',true);
  PERFORM set_config('app.actor_id','10000000-0000-4000-8000-000000000001',true);
  BEGIN PERFORM app.list_public_videos(2,null,null); RAISE EXCEPTION 'Malformed Guest';
  EXCEPTION WHEN SQLSTATE 'P0V01' THEN NULL; END;
  PERFORM set_config('app.actor_id','',true);
  BEGIN PERFORM app.open_seller_video_upload('video/mp4',1); RAISE EXCEPTION 'Guest as Seller';
  EXCEPTION WHEN SQLSTATE 'P0V01' THEN NULL; END;
  PERFORM set_config('app.actor_kind','authenticated',true);
  PERFORM set_config('app.actor_id','10000000-0000-4000-8000-000000000002',true);
  BEGIN PERFORM app.open_seller_video_upload('video/mp4',1); RAISE EXCEPTION 'Buyer as Seller';
  EXCEPTION WHEN SQLSTATE 'P0V01' THEN NULL; END;
  BEGIN PERFORM app.lock_seller_video_upload(null,null); RAISE EXCEPTION 'Helper grant';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$ctx$;
SELECT 'Q5|context after commit, malformed Guest, Guest/Buyer denials, private helper|PASS';
