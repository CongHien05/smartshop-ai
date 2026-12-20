\set ON_ERROR_STOP on
-- Run in a scratch database after migrations 1–16 and orders_access_fixture.sql.
BEGIN;
UPDATE app.orders SET status = 'delivered' WHERE id = 'd0000000-0000-4000-8000-000000000004';
CREATE FUNCTION pg_temp.reject_review_audit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.request_id = '88000000-0000-4000-8000-000000000002' THEN RAISE SQLSTATE 'P0T01'; END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER test_reject_review_audit BEFORE INSERT ON app.audit_logs
FOR EACH ROW EXECUTE FUNCTION pg_temp.reject_review_audit();

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_class WHERE oid = 'app.product_reviews'::regclass AND relrowsecurity AND relforcerowsecurity)
    OR EXISTS (
      SELECT FROM unnest(ARRAY['app_runtime','anon','authenticated','authenticator','service_role']) role_name
      WHERE has_any_column_privilege(role_name, 'app.product_reviews', 'SELECT,INSERT,UPDATE,REFERENCES')
        OR has_table_privilege(role_name, 'app.product_reviews', 'DELETE')
    )
    OR has_function_privilege('app_runtime','app.review_product_is_public(uuid)','EXECUTE')
    OR has_function_privilege('authenticated','app.create_product_review(uuid,uuid,integer,text)','EXECUTE')
  THEN RAISE EXCEPTION 'Review ACL/FORCE RLS mismatch'; END IF;
END
$$;
\echo PASS review ACL and forced RLS

SET LOCAL ROLE app_runtime;
SELECT set_config('app.actor_kind','authenticated',true),
       set_config('app.actor_id','10000000-0000-4000-8000-000000000002',true);
DO $$
DECLARE
  product uuid := '40000000-0000-4000-8000-000000000010';
  delivered uuid := 'd0000000-0000-4000-8000-000000000005';
  result jsonb;
BEGIN
  BEGIN
    PERFORM app.create_product_review(product, 'd0000000-0000-4000-8000-000000000004', 3, 'Other purchaser');
    RAISE EXCEPTION 'Cross-customer creation permitted';
  EXCEPTION WHEN SQLSTATE 'P0R01' THEN NULL;
  END;
  BEGIN
    PERFORM app.create_product_review('40000000-0000-4000-8000-000000000001',
      'd0000000-0000-4000-8000-000000000006', 3, 'Confirmed only');
    RAISE EXCEPTION 'Undelivered order permitted';
  EXCEPTION WHEN SQLSTATE 'P0R03' THEN NULL;
  END;
  BEGIN
    PERFORM app.create_product_review('40000000-0000-4000-8000-000000000001', delivered, 3, 'Wrong product');
    RAISE EXCEPTION 'Item outside order permitted';
  EXCEPTION WHEN SQLSTATE 'P0R03' THEN NULL;
  END;
  BEGIN
    PERFORM app.create_product_review('40000000-0000-4000-8000-000000000005', delivered, 3, 'Hidden product');
    RAISE EXCEPTION 'Hidden product permitted';
  EXCEPTION WHEN SQLSTATE 'P0R01' THEN NULL;
  END;
  BEGIN
    PERFORM app.create_product_review(product, delivered, 3, U&'\00A0\3000');
    RAISE EXCEPTION 'Whitespace permitted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  BEGIN
    PERFORM app.create_product_review(product, delivered, 3, E'left\tright');
    RAISE EXCEPTION 'Control character permitted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  BEGIN
    PERFORM app.create_product_review(product, delivered, 0, 'Bad stars');
    RAISE EXCEPTION 'Bad stars permitted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  result := app.create_product_review(product, delivered, 3, U&'\00A0' || E'<b>Plain</b>\r\nParagraph ');
  IF result->>'body' IS DISTINCT FROM E'<b>Plain</b>\nParagraph'
    OR result ?| ARRAY['buyer_id','product_id','order_id','hidden_at']
    OR current_setting('app.actor_id') <> '10000000-0000-4000-8000-000000000002'
    OR current_setting('app.actor_kind') <> 'authenticated'
  THEN RAISE EXCEPTION 'Unexpected projection, text or restored actor'; END IF;
  PERFORM set_config('test.reviews_first',result->>'id',true);
  BEGIN
    PERFORM app.create_product_review(product, delivered, 5, 'Duplicate');
    RAISE EXCEPTION 'Duplicate permitted';
  EXCEPTION WHEN SQLSTATE 'P0R04' THEN NULL;
  END;
  BEGIN
    PERFORM app.hide_product_review((result->>'id')::uuid, gen_random_uuid());
    RAISE EXCEPTION 'Non-admin hide permitted';
  EXCEPTION WHEN SQLSTATE 'P0R02' THEN NULL;
  END;
END
$$;
\echo PASS delivered ownership, input constraints, projection, duplicate and actor restoration

SELECT set_config('app.actor_id','10000000-0000-4000-8000-000000000001',true);
SELECT app.create_product_review('40000000-0000-4000-8000-000000000010',
  'd0000000-0000-4000-8000-000000000004', 4, 'Second customer');
SELECT set_config('app.actor_kind','guest',true), set_config('app.actor_id','',true);
DO $$
DECLARE result jsonb := app.list_product_reviews('40000000-0000-4000-8000-000000000010', 2, NULL, NULL);
BEGIN
  IF result->'summary' IS DISTINCT FROM '{"count":2,"average_rating":3.5}'::jsonb
    OR jsonb_array_length(result->'items') <> 2 THEN RAISE EXCEPTION 'Incorrect public aggregate'; END IF;
END
$$;

SELECT set_config('app.actor_kind','authenticated',true),
       set_config('app.actor_id','30000000-0000-4000-8000-000000000001',true);
DO $$
DECLARE
  target uuid := current_setting('test.reviews_first')::uuid;
  result jsonb;
BEGIN
  BEGIN
    PERFORM app.hide_product_review(target, '88000000-0000-4000-8000-000000000002');
    RAISE EXCEPTION 'Audit failure was swallowed';
  EXCEPTION WHEN SQLSTATE 'P0T01' THEN NULL;
  END;
  IF jsonb_array_length(app.list_admin_product_reviews('hidden', 2, NULL, NULL)) <> 0
  THEN RAISE EXCEPTION 'Failed audit did not roll back hide'; END IF;
  result := app.hide_product_review(target, '88000000-0000-4000-8000-000000000001');
  IF result->>'hidden_at' IS NULL OR result IS DISTINCT FROM app.hide_product_review(target, gen_random_uuid())
  THEN RAISE EXCEPTION 'Hide was not idempotent'; END IF;
  IF jsonb_array_length(app.list_admin_product_reviews('hidden', 2, NULL, NULL)) <> 1
  THEN RAISE EXCEPTION 'Admin hidden filter incorrect'; END IF;
END
$$;
SELECT set_config('app.actor_id','10000000-0000-4000-8000-000000000002',true);
DO $$
BEGIN
  BEGIN
    PERFORM app.create_product_review('40000000-0000-4000-8000-000000000010',
      'd0000000-0000-4000-8000-000000000005', 5, 'Still a duplicate');
    RAISE EXCEPTION 'Hidden review released duplicate constraint';
  EXCEPTION WHEN SQLSTATE 'P0R04' THEN NULL;
  END;
END
$$;
SELECT set_config('app.actor_kind','guest',true), set_config('app.actor_id','',true);
DO $$
DECLARE result jsonb := app.list_product_reviews('40000000-0000-4000-8000-000000000010', 2, NULL, NULL);
BEGIN
  IF result->'summary' IS DISTINCT FROM '{"count":1,"average_rating":4.0}'::jsonb
    OR jsonb_array_length(result->'items') <> 1 OR result->'items'->0->>'id' = current_setting('test.reviews_first')
    THEN RAISE EXCEPTION 'Moderation not reflected publicly'; END IF;
  result := app.list_product_reviews('40000000-0000-4000-8000-000000000001', 2, NULL, NULL);
  IF result IS DISTINCT FROM '{"items":[],"summary":{"count":0,"average_rating":null}}'::jsonb
    THEN RAISE EXCEPTION 'Empty aggregate incorrect'; END IF;
END
$$;
RESET ROLE;
DO $$
BEGIN
  IF (SELECT count(*) FROM app.audit_logs
      WHERE target_type = 'product_review' AND target_id = current_setting('test.reviews_first')::uuid
        AND actor_id = '30000000-0000-4000-8000-000000000001'
        AND request_id = '88000000-0000-4000-8000-000000000001') <> 1
    OR (SELECT count(*) FROM app.audit_logs WHERE target_type = 'product_review') <> 1
  THEN RAISE EXCEPTION 'Moderation audit mismatch'; END IF;
END
$$;
\echo PASS accurate aggregates, hidden exclusion, audit rollback and idempotency
ROLLBACK;
