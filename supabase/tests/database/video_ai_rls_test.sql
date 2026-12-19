-- Direct denials apply both before and after Q5. Never assume SET ROLE proves login.
\set ON_ERROR_STOP on
BEGIN;
DO $test$
DECLARE
  stmt text;
  actor text;
  activated boolean := coalesce(has_function_privilege(current_user,
    to_regprocedure('app.list_public_videos(integer,timestamptz,uuid)'), 'EXECUTE'),false);
  v uuid := '60000000-0000-4000-8000-000000000001';
BEGIN
  IF current_database() <> 'smartshop_catalog_test' OR inet_server_addr() IS DISTINCT FROM '127.0.0.1'::inet
    OR current_user <> 'app_runtime' OR session_user <> 'app_runtime'
    OR NOT EXISTS (SELECT FROM pg_stat_activity WHERE pid=pg_backend_pid() AND usename='app_runtime') THEN
    RAISE EXCEPTION 'Only the isolated app_runtime session is supported';
  END IF;
  IF NOT activated AND ((SELECT count(*) FROM pg_proc WHERE pronamespace='app'::regnamespace
      AND has_function_privilege(current_user,oid,'execute')) <> 32
    OR (SELECT count(*) FROM pg_policy WHERE polname='t013_pending_verified_context' AND NOT polpermissive
        AND 'app_runtime'::regrole=ANY(polroles)) <> 15
    OR NOT EXISTS (SELECT FROM pg_policy WHERE polrelid='app.video_products'::regclass
        AND polname='t013_pending_verified_context' AND 'app_writer'::regrole=ANY(polroles)
        AND NOT polpermissive AND pg_get_expr(polqual,polrelid)='false' AND pg_get_expr(polwithcheck,polrelid)='false')
    OR EXISTS (SELECT FROM pg_proc WHERE pronamespace='app'::regnamespace AND proname LIKE '%video%'
        AND (prosecdef OR has_function_privilege(current_user,oid,'execute')
          OR has_function_privilege('anon',oid,'execute') OR has_function_privilege('authenticated',oid,'execute')
          OR has_function_privilege('service_role',oid,'execute')))) THEN
    RAISE EXCEPTION 'Baseline privilege drift';
  END IF;
  FOREACH actor IN ARRAY ARRAY['','10000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000001'] LOOP
    PERFORM set_config('app.actor_kind',CASE WHEN actor='' THEN 'guest' ELSE 'authenticated' END,true);
    PERFORM set_config('app.actor_id',actor,true);
    FOREACH stmt IN ARRAY ARRAY[
      'select storage_path from app.videos','select product_id from app.video_products',
      'update app.videos set moderation_hidden_at=null','delete from app.videos',
      'insert into app.videos default values','insert into app.video_products default values',
      'delete from app.video_products','update app.video_products set shop_id=null',
      'select app.seller_writer_shop_id()','select app.is_authenticated_admin()'] LOOP
      BEGIN
        EXECUTE stmt;
        RAISE EXCEPTION 'Direct access unexpectedly allowed';
      EXCEPTION WHEN insufficient_privilege THEN NULL;
      END;
    END LOOP;
    IF actor <> '30000000-0000-4000-8000-000000000001' THEN
      BEGIN
        PERFORM app.hide_content('video',v,gen_random_uuid());
        RAISE EXCEPTION 'Non-admin moderation allowed';
      EXCEPTION WHEN SQLSTATE 'P0C02' THEN NULL;
      END;
    ELSE
      PERFORM app.hide_content('video',v,gen_random_uuid());
      PERFORM app.hide_content('video',v,gen_random_uuid());
    END IF;
  END LOOP;
END
$test$;
ROLLBACK;
DO $clean$
BEGIN
  IF nullif(current_setting('app.actor_id',true),'') IS NOT NULL OR nullif(current_setting('app.actor_kind',true),'') IS NOT NULL THEN
    RAISE EXCEPTION 'Context leaked after rollback';
  END IF;
END
$clean$;
SELECT 'LOGIN '||session_user||'|40 direct denials, 3 non-admin denials, Admin repeat, rollback|PASS';
