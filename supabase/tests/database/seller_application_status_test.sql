\set ON_ERROR_STOP on
BEGIN;
INSERT INTO auth.users(id) VALUES ('24000000-0000-4000-8000-000000000001'),('24000000-0000-4000-8000-000000000002'),('24000000-0000-4000-8000-000000000003');
INSERT INTO app.profiles(id) SELECT id FROM auth.users WHERE id::text LIKE '24000000-%';
INSERT INTO app.user_roles(user_id, role) VALUES ('24000000-0000-4000-8000-000000000001','customer'),('24000000-0000-4000-8000-000000000002','customer'),('24000000-0000-4000-8000-000000000003','admin');
SET LOCAL ROLE app_runtime;
SELECT set_config('app.actor_kind','authenticated',true),set_config('app.actor_id','24000000-0000-4000-8000-000000000001',true);
DO $$ BEGIN
 IF app.read_own_seller_application()->'application' <> 'null'::jsonb THEN RAISE EXCEPTION 'New buyer must have no application'; END IF;
END $$;
SELECT app.submit_seller_application()->>'id' AS application1 \gset
SELECT set_config('app.actor_id','24000000-0000-4000-8000-000000000002',true);
DO $$ BEGIN
 IF app.read_own_seller_application()->'application' <> 'null'::jsonb THEN RAISE EXCEPTION 'Cross buyer leakage'; END IF;
END $$;
SELECT app.submit_seller_application()->>'id' AS application2 \gset
SELECT set_config('app.actor_id','24000000-0000-4000-8000-000000000003',true);
SELECT app.review_seller_application(:'application1'::uuid,'rejected','24000000-0000-4000-8000-000000000011'::uuid);
SELECT app.review_seller_application(:'application2'::uuid,'approved','24000000-0000-4000-8000-000000000012'::uuid);
DO $$ BEGIN
 BEGIN PERFORM app.read_own_seller_application(); RAISE EXCEPTION 'Admin must not act as Buyer'; EXCEPTION WHEN SQLSTATE 'P0C02' THEN NULL; END;
END $$;
SELECT set_config('app.actor_id','24000000-0000-4000-8000-000000000001',true);
DO $$ BEGIN
 IF app.read_own_seller_application()->'application'->>'status' <> 'rejected' OR app.seller_has_shop_access() THEN RAISE EXCEPTION 'Reject mismatch'; END IF;
END $$;
SELECT set_config('app.actor_id','24000000-0000-4000-8000-000000000002',true);
DO $$ BEGIN
 IF app.read_own_seller_application()->'application'->>'status' <> 'approved' OR NOT app.seller_has_shop_access() THEN RAISE EXCEPTION 'Approve mismatch'; END IF;
END $$;
SELECT set_config('app.actor_kind','guest',true),set_config('app.actor_id','',true);
DO $$ BEGIN
 BEGIN PERFORM app.read_own_seller_application(); RAISE EXCEPTION 'Guest must not read'; EXCEPTION WHEN SQLSTATE 'P0C02' THEN NULL; END;
END $$;
ROLLBACK;
SELECT 'PASS own application read, reject, approve, role isolation';
