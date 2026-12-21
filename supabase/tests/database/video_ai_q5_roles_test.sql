-- Dedicated role probes and expiry fixture. No test-specific grants or policies.
\set ON_ERROR_STOP on
DO $env$
BEGIN
  IF current_database()<>'smartshop_catalog_test' OR inet_server_addr() IS DISTINCT FROM '127.0.0.1'::inet
    OR current_setting('smartshop.video_unit',true) IS DISTINCT FROM 'isolated'
    OR EXISTS (SELECT FROM pg_auth_members WHERE member=current_user::regrole
      AND (roleid='app_writer'::regrole OR (roleid='app_catalog_reader'::regrole AND (set_option OR inherit_option))))
    THEN RAISE EXCEPTION 'Unexpected principal or environment'; END IF;
END
$env$;
INSERT INTO app.videos(id,shop_id,storage_path,upload_expires_at)
VALUES ('60000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001',
  'videos/20000000-0000-4000-8000-000000000001/60000000-0000-4000-8000-000000000002/10.mp4',
  clock_timestamp()-interval '1 minute');

BEGIN;
-- B is both Seller and Admin in this transaction only. A owns the seeded videos.
INSERT INTO app.user_roles(user_id,role) VALUES ('10000000-0000-4000-8000-000000000003','admin');
SET LOCAL ROLE app_writer;
SET LOCAL app.actor_kind='authenticated';
SET LOCAL app.actor_id='10000000-0000-4000-8000-000000000001';
DO $writer$
DECLARE
  v constant uuid := '60000000-0000-4000-8000-000000000001';
  bad text;
BEGIN
  IF NOT row_security_active('app.videos') OR NOT row_security_active('app.video_products')
     OR NOT EXISTS(SELECT FROM app.videos WHERE id=v) THEN RAISE EXCEPTION 'Writer positive control'; END IF;
  FOREACH bad IN ARRAY ARRAY['moderation_hidden_at=now()', 'upload_status=''pending'',is_public=false',
    'duration_ms=1','published_at=now()','storage_path=''wrong''','upload_expires_at=now()',
    'shop_id=gen_random_uuid()','size_bytes=123','content_type=''wrong'''] LOOP
    BEGIN
      EXECUTE 'UPDATE app.videos SET '||bad||' WHERE id=$1' USING v;
      RAISE EXCEPTION 'Invalid update allowed %',bad;
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  END LOOP;
  BEGIN
    INSERT INTO app.video_products(video_id,product_id,shop_id)
    VALUES (v,'40000000-0000-4000-8000-000000000006','20000000-0000-4000-8000-000000000001');
    RAISE EXCEPTION 'Link hidden product allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('app.actor_id','10000000-0000-4000-8000-000000000003',true);
  BEGIN PERFORM app.update_seller_video(v,'{"caption":"other"}'); RAISE EXCEPTION 'Admin + seller bypass';
  EXCEPTION WHEN SQLSTATE 'P0V02' THEN NULL; END;
  BEGIN UPDATE app.videos SET moderation_hidden_at=clock_timestamp(),caption='mixed' WHERE id=v;
    RAISE EXCEPTION 'Mixed moderation';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM app.hide_content('video',v,gen_random_uuid());
  PERFORM app.hide_content('video',v,gen_random_uuid());
  BEGIN UPDATE app.videos SET caption='other' WHERE id=v; RAISE EXCEPTION 'OR scope widening';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN UPDATE app.videos SET moderation_hidden_at=NULL WHERE id=v; RAISE EXCEPTION 'Unhide';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('app.actor_id','10000000-0000-4000-8000-000000000001',true);
  BEGIN UPDATE app.videos SET moderation_hidden_at=NULL WHERE id=v; RAISE EXCEPTION 'Seller unhide';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$writer$;
RESET ROLE;
DO $audit$
BEGIN
  IF (SELECT count(*) FROM app.audit_logs WHERE target_id='60000000-0000-4000-8000-000000000001'
       AND action='hide_content' AND actor_id='10000000-0000-4000-8000-000000000003')<>1 THEN RAISE EXCEPTION 'Audit count'; END IF;
END
$audit$;
SET LOCAL ROLE app_catalog_reader;
SET LOCAL app.actor_kind='guest';
SET LOCAL app.actor_id='';
DO $reader$
BEGIN
  IF NOT row_security_active('app.videos') OR EXISTS(SELECT FROM app.videos) THEN RAISE EXCEPTION 'Private media exposed'; END IF;
  BEGIN PERFORM upload_status FROM app.videos; RAISE EXCEPTION 'Reader state leak';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$reader$;
ROLLBACK;
SELECT 'Q5|writer & reader RLS, protected columns, mixed role, atomic audit, moderation, private media|PASS';
