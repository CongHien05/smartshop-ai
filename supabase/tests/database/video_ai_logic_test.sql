-- Shared cases for #14 test bodies and #15 through a real app_runtime login.
\set ON_ERROR_STOP on
SELECT session_user='app_runtime' AS runtime \gset
\if :runtime
\echo Testing Q5 using restricted login
\else
-- Separate regression through the real #13 role/policies before the unit tests.
BEGIN;
SET LOCAL ROLE app_writer;
DO $sealed$
DECLARE
  who text;
  v constant uuid := '60000000-0000-4000-8000-000000000001';
BEGIN
  IF current_database() <> 'smartshop_catalog_test' OR inet_server_addr() IS DISTINCT FROM '127.0.0.1'::inet
     OR current_setting('smartshop.video_unit',true) IS DISTINCT FROM 'isolated'
     OR NOT row_security_active('app.videos') OR NOT row_security_active('app.video_products') THEN
    RAISE EXCEPTION 'Only sealed isolated writer tests';
  END IF;
  PERFORM set_config('app.actor_kind','authenticated',true);
  FOREACH who IN ARRAY ARRAY['10000000-0000-4000-8000-000000000001',
                             '10000000-0000-4000-8000-000000000003'] LOOP
    PERFORM set_config('app.actor_id',who,true);
    IF EXISTS (SELECT v1.id FROM app.videos v1 WHERE v1.id=v) THEN RAISE EXCEPTION 'Seller read before Q5'; END IF;
    UPDATE app.videos SET moderation_hidden_at=clock_timestamp() WHERE id=v;
    IF FOUND THEN RAISE EXCEPTION 'Seller could moderate'; END IF;
    BEGIN PERFORM storage_path FROM app.videos; RAISE EXCEPTION 'Writer got path before Q5';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    BEGIN DELETE FROM app.video_products; RAISE EXCEPTION 'Writer deleted links before Q5';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  END LOOP;
  PERFORM set_config('app.actor_id','30000000-0000-4000-8000-000000000001',true);
  IF NOT EXISTS (SELECT id FROM app.videos WHERE id=v AND moderation_hidden_at IS NULL) THEN
    RAISE EXCEPTION 'Admin positive control missing';
  END IF;
  PERFORM app.hide_content('video',v,gen_random_uuid());
  BEGIN
    UPDATE app.videos SET moderation_hidden_at=null WHERE id=v;
    RAISE EXCEPTION 'Admin unhide accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$sealed$;
ROLLBACK;
SELECT 'BASELINE_ONLY|writer RLS, A/B denial, Admin positive control and unhide denial|PASS';
\endif

BEGIN;
DO $cases$
DECLARE
  a constant text := '10000000-0000-4000-8000-000000000001';
  b constant text := '10000000-0000-4000-8000-000000000003';
  admin_id constant text := '30000000-0000-4000-8000-000000000001';
  p constant uuid := '40000000-0000-4000-8000-000000000001';
  p2 constant uuid := '40000000-0000-4000-8000-000000000002';
  invalid_id uuid;
  u jsonb; r jsonb; original jsonb; page1 jsonb;
  v uuid; path text; stamp timestamptz;
  bad integer;
  runtime boolean := session_user='app_runtime';
BEGIN
  IF current_database() <> 'smartshop_catalog_test' OR inet_server_addr() IS DISTINCT FROM '127.0.0.1'::inet THEN
    RAISE EXCEPTION 'Only isolated test DB';
  END IF;
  BEGIN PERFORM app.list_public_videos(2,null,null); RAISE EXCEPTION 'missing context';
  EXCEPTION WHEN SQLSTATE 'P0V01' THEN NULL; END;
  PERFORM set_config('app.actor_kind','authenticated',true);
  PERFORM set_config('app.actor_id',admin_id,true);
  BEGIN PERFORM app.open_seller_video_upload('video/mp4',10); RAISE EXCEPTION 'admin only';
  EXCEPTION WHEN SQLSTATE 'P0V01' THEN NULL; END;
  PERFORM set_config('app.actor_id',a,true);
  BEGIN PERFORM app.open_seller_video_upload('video/mp4',50000001); RAISE EXCEPTION 'oversize';
  EXCEPTION WHEN SQLSTATE 'P0V06' THEN NULL; END;
  BEGIN PERFORM app.open_seller_video_upload('text/plain',12); RAISE EXCEPTION 'bad MIME';
  EXCEPTION WHEN SQLSTATE 'P0V06' THEN NULL; END;
  u := app.open_seller_video_upload('video/mp4',50000000);
  v := (u->>'video_id')::uuid; path := u->>'storage_path';
  IF v IS NULL OR path IS NULL OR (app.read_seller_video_upload(v)->'video'->>'upload_status') IS DISTINCT FROM 'pending'
    OR (u->>'expires_at')::timestamptz NOT BETWEEN clock_timestamp()+interval '29 minutes' AND clock_timestamp()+interval '31 minutes'
    THEN RAISE EXCEPTION 'open'; END IF;
  PERFORM set_config('app.actor_id',b,true);
  BEGIN PERFORM app.read_seller_video_upload(v); RAISE EXCEPTION 'cross read';
  EXCEPTION WHEN SQLSTATE 'P0V02' THEN NULL; END;
  BEGIN PERFORM app.update_seller_video(v,'{"caption":"foreign"}'); RAISE EXCEPTION 'cross write';
  EXCEPTION WHEN SQLSTATE 'P0V02' THEN NULL; END;
  BEGIN PERFORM app.finalize_seller_video_upload(v,path,50000000,3,'video/mp4'); RAISE EXCEPTION 'cross finalize';
  EXCEPTION WHEN SQLSTATE 'P0V02' THEN NULL; END;
  BEGIN PERFORM app.reject_seller_video_upload(v,path); RAISE EXCEPTION 'cross reject';
  EXCEPTION WHEN SQLSTATE 'P0V02' THEN NULL; END;
  BEGIN PERFORM app.soft_delete_seller_video(v); RAISE EXCEPTION 'cross delete';
  EXCEPTION WHEN SQLSTATE 'P0V02' THEN NULL; END;
  IF app.list_seller_videos(2,null,null) <> '[]'::jsonb THEN RAISE EXCEPTION 'cross list'; END IF;
  PERFORM set_config('app.actor_id',a,true);
  BEGIN PERFORM app.list_seller_videos(52,null,null); RAISE EXCEPTION 'page size';
  EXCEPTION WHEN SQLSTATE 'P0V07' THEN NULL; END;
  BEGIN PERFORM app.list_seller_videos(2,null,v); RAISE EXCEPTION 'partial cursor';
  EXCEPTION WHEN SQLSTATE 'P0V07' THEN NULL; END;
  BEGIN PERFORM app.update_seller_video(v,'{"is_public":true}'); RAISE EXCEPTION 'publish pending';
  EXCEPTION WHEN SQLSTATE 'P0V04' THEN NULL; END;
  BEGIN PERFORM app.finalize_seller_video_upload(v,path||'x',50000000,3,'video/mp4'); RAISE EXCEPTION 'object mismatch';
  EXCEPTION WHEN SQLSTATE 'P0V02' THEN NULL; END;
  FOREACH bad IN ARRAY ARRAY[0,60001] LOOP
    BEGIN PERFORM app.finalize_seller_video_upload(v,path,50000000,bad,'video/mp4'); RAISE EXCEPTION 'duration';
    EXCEPTION WHEN SQLSTATE 'P0V06' THEN NULL; END;
  END LOOP;
  BEGIN PERFORM app.finalize_seller_video_upload(v,path,4,3,'video/mp4'); RAISE EXCEPTION 'size mismatch';
  EXCEPTION WHEN SQLSTATE 'P0V06' THEN NULL; END;
  r := app.finalize_seller_video_upload(v,path,50000000,60000,'video/mp4');
  IF r->>'upload_status' IS DISTINCT FROM 'ready' OR r->>'is_public' IS DISTINCT FROM 'false'
    OR r IS DISTINCT FROM app.finalize_seller_video_upload(v,path,50000000,1,'video/mp4')
    OR r IS DISTINCT FROM app.reject_seller_video_upload(v,path)
    OR r ? 'storage_path' THEN RAISE EXCEPTION 'terminal ready'; END IF;
  IF NOT runtime THEN UPDATE app.videos SET upload_expires_at=clock_timestamp()-interval '1 second' WHERE id=v; END IF;
  IF app.finalize_seller_video_upload(v,path,50000000,1,'video/mp4') IS DISTINCT FROM r
    THEN RAISE EXCEPTION 'late replay of ready'; END IF;
  BEGIN PERFORM app.update_seller_video(v,'{"is_public":true}'); RAISE EXCEPTION 'publish empty';
  EXCEPTION WHEN SQLSTATE 'P0V04' THEN NULL; END;
  r := app.update_seller_video(v,jsonb_build_object('caption','sample','product_ids',ARRAY[p,p2],'is_public',true));
  PERFORM set_config('app.actor_kind','guest',true); PERFORM set_config('app.actor_id','',true);
  stamp := (app.list_public_videos(2,null,null)->0->>'at')::timestamptz;
  PERFORM set_config('app.actor_kind','authenticated',true); PERFORM set_config('app.actor_id',a,true);
  IF stamp IS NULL OR r->'product_ids' IS DISTINCT FROM to_jsonb(ARRAY[p,p2]) THEN RAISE EXCEPTION 'publish'; END IF;
  FOREACH bad IN ARRAY ARRAY[1,4,5,6,8,9,10,99] LOOP
    invalid_id := ('40000000-0000-4000-8000-'||lpad(bad::text,12,'0'))::uuid;
    BEGIN
      PERFORM app.update_seller_video(v,jsonb_build_object('caption','bad','product_ids',ARRAY[p,invalid_id]));
      RAISE EXCEPTION 'accepted invalid product %',bad;
    EXCEPTION WHEN SQLSTATE 'P0V03' THEN NULL; END;
    IF app.read_seller_video_upload(v)->'video' IS DISTINCT FROM r THEN RAISE EXCEPTION 'partial write'; END IF;
  END LOOP;
  BEGIN
    PERFORM app.update_seller_video(v,jsonb_build_object('caption','rollback','product_ids',ARRAY[p2]));
    RAISE EXCEPTION USING ERRCODE='P0T01';
  EXCEPTION WHEN SQLSTATE 'P0T01' THEN NULL; END;
  IF app.read_seller_video_upload(v)->'video' IS DISTINCT FROM r THEN RAISE EXCEPTION 'rollback'; END IF;
  BEGIN PERFORM app.update_seller_video(v,'{"moderation_hidden_at":null}'); RAISE EXCEPTION 'protected patch';
  EXCEPTION WHEN SQLSTATE 'P0V07' THEN NULL; END;
  PERFORM app.update_seller_video(v,'{"is_public":false}');
  PERFORM app.update_seller_video(v,'{"caption":null,"product_ids":[]}');
  BEGIN PERFORM app.update_seller_video(v,'{"is_public":true}'); RAISE EXCEPTION 'empty republish';
  EXCEPTION WHEN SQLSTATE 'P0V04' THEN NULL; END;
  PERFORM app.update_seller_video(v,jsonb_build_object('product_ids',ARRAY[p,p2]));
  PERFORM set_config('app.actor_kind','guest',true); PERFORM set_config('app.actor_id','',true);
  BEGIN PERFORM app.resolve_public_video_path(v); RAISE EXCEPTION 'private playback';
  EXCEPTION WHEN SQLSTATE 'P0V02' THEN NULL; END;
  PERFORM set_config('app.actor_kind','authenticated',true); PERFORM set_config('app.actor_id',a,true);
  PERFORM app.update_seller_video(v,'{"is_public":true}');
  BEGIN PERFORM app.list_public_videos(2,null,null); RAISE EXCEPTION 'wrong channel';
  EXCEPTION WHEN SQLSTATE 'P0V01' THEN NULL; END;
  PERFORM set_config('app.actor_kind','guest',true); PERFORM set_config('app.actor_id','',true);
  page1 := app.list_public_videos(2,null,null);
  IF (page1->0->>'at')::timestamptz IS DISTINCT FROM stamp THEN RAISE EXCEPTION 'republish'; END IF;
  IF jsonb_array_length(page1)<>2 OR page1->0->'item'->>'id' IS DISTINCT FROM v::text
    OR page1::text LIKE '%storage_path%' OR page1::text LIKE '%moderation%'
    OR app.resolve_public_video_path(v) IS DISTINCT FROM path
    OR app.list_public_videos(2, stamp,v)->0 IS DISTINCT FROM page1->1 THEN RAISE EXCEPTION 'feed or path'; END IF;
  original := app.list_public_video_products(v,2,null,null);
  IF jsonb_array_length(original)<>2 OR original->0->'item'->>'price_amount' IS DISTINCT FROM '9223372036854775807'
    OR original->0->'item'->>'in_stock' IS DISTINCT FROM 'false'
    OR app.list_public_video_products(v,2,(original->0->>'at')::timestamptz,p2)->0 IS DISTINCT FROM original->1
    OR original::text LIKE '%storage_path%' THEN RAISE EXCEPTION 'linked page'; END IF;
  PERFORM set_config('app.actor_kind','authenticated',true); PERFORM set_config('app.actor_id',admin_id,true);
  PERFORM app.hide_content('product',p,gen_random_uuid());
  PERFORM app.hide_content('product',p2,gen_random_uuid());
  PERFORM set_config('app.actor_kind','guest',true); PERFORM set_config('app.actor_id','',true);
  IF app.list_public_video_products(v,2,null,null)<>'[]'::jsonb OR app.resolve_public_video_path(v) IS DISTINCT FROM path
    THEN RAISE EXCEPTION 'Q6'; END IF;
  PERFORM set_config('app.actor_kind','authenticated',true); PERFORM set_config('app.actor_id',a,true);
  BEGIN PERFORM app.update_seller_video(v,'{"is_public":true}'); RAISE EXCEPTION 'Q6 stale republish';
  EXCEPTION WHEN SQLSTATE 'P0V03' THEN NULL; END;
  PERFORM set_config('app.actor_kind','authenticated',true); PERFORM set_config('app.actor_id',admin_id,true);
  PERFORM app.hide_content('video',v,gen_random_uuid());
  PERFORM app.hide_content('video',v,gen_random_uuid());
  IF NOT runtime THEN
    IF (SELECT count(*) FROM app.audit_logs WHERE target_id=v AND action='hide_content')<>1 THEN RAISE EXCEPTION 'audit'; END IF;
  END IF;
  PERFORM set_config('app.actor_id',a,true);
  BEGIN PERFORM app.update_seller_video(v,'{"is_public":true}'); RAISE EXCEPTION 'moderation bypass';
  EXCEPTION WHEN SQLSTATE 'P0V04' THEN NULL; END;
  PERFORM set_config('app.actor_kind','guest',true); PERFORM set_config('app.actor_id','',true);
  BEGIN PERFORM app.resolve_public_video_path(v); RAISE EXCEPTION 'hidden playback';
  EXCEPTION WHEN SQLSTATE 'P0V02' THEN NULL; END;
  BEGIN PERFORM app.list_public_video_products(v,2,null,null); RAISE EXCEPTION 'hidden products';
  EXCEPTION WHEN SQLSTATE 'P0V02' THEN NULL; END;
  IF app.list_public_videos(2,null,null)::text LIKE '%'||v::text||'%' THEN RAISE EXCEPTION 'hidden feed'; END IF;
  PERFORM set_config('app.actor_kind','authenticated',true); PERFORM set_config('app.actor_id',a,true);
  PERFORM app.soft_delete_seller_video(v); PERFORM app.soft_delete_seller_video(v);
  BEGIN PERFORM app.finalize_seller_video_upload(v,path,50000000,1,'video/mp4'); RAISE EXCEPTION 'resurrection';
  EXCEPTION WHEN SQLSTATE 'P0V02' THEN NULL; END;
  IF app.list_seller_videos(5,null,null)::text LIKE '%'||v::text||'%' THEN RAISE EXCEPTION 'deleted visible'; END IF;
  u := app.open_seller_video_upload('video/mp4',10);
  v := (u->>'video_id')::uuid; path := u->>'storage_path';
  PERFORM app.reject_seller_video_upload(v,path);
  BEGIN PERFORM app.finalize_seller_video_upload(v,path,10,42,'video/mp4'); RAISE EXCEPTION 'rejected retry';
  EXCEPTION WHEN SQLSTATE 'P0V06' THEN NULL; END;
  IF runtime THEN
    v := '60000000-0000-4000-8000-000000000001';
    path := app.read_seller_video_upload(v)->>'storage_path';
    IF app.finalize_seller_video_upload(v,path,10,42,'video/mp4')->>'duration_ms' IS DISTINCT FROM '15000'
      THEN RAISE EXCEPTION 'expired ready lost result'; END IF;
    v := '60000000-0000-4000-8000-000000000002';
    path := 'videos/20000000-0000-4000-8000-000000000001/'||v||'/10.mp4';
  ELSE
    u := app.open_seller_video_upload('video/mp4',10);
    v := (u->>'video_id')::uuid; path := u->>'storage_path';
    UPDATE app.videos SET upload_expires_at=clock_timestamp() WHERE id=v;
  END IF;
  BEGIN PERFORM app.finalize_seller_video_upload(v,path,10,42,'video/mp4'); RAISE EXCEPTION 'expiry';
  EXCEPTION WHEN SQLSTATE 'P0V05' THEN NULL; END;
  PERFORM set_config('app.actor_id',admin_id,true);
  PERFORM app.hide_content('product','40000000-0000-4000-8000-000000000003',gen_random_uuid());
  PERFORM set_config('app.actor_id',a,true);
  BEGIN PERFORM app.open_seller_video_upload('video/mp4',10); RAISE EXCEPTION 'empty shop';
  EXCEPTION WHEN SQLSTATE 'P0V03' THEN NULL; END;
END
$cases$;
ROLLBACK;
SELECT session_user||'|ownership, terminal, invalid links, rollback, publish, Q6, Guest, moderation, deletion, expiry|PASS';
