\set ON_ERROR_STOP on
-- The old orders fixture is loaded before migration 17.
BEGIN;

DO $$
BEGIN
  IF (SELECT count(*) FROM app.orders) <> 6 OR EXISTS (SELECT FROM app.order_email_outbox)
  THEN RAISE EXCEPTION 'Historical orders were backfilled or fixture is missing'; END IF;
  IF EXISTS (
    SELECT FROM unnest(ARRAY['app_runtime','anon','authenticated','authenticator','service_role','app_order_email_worker']) r
    WHERE has_any_column_privilege(r, 'app.order_email_outbox', 'SELECT,INSERT,UPDATE,REFERENCES')
      OR has_table_privilege(r, 'app.order_email_outbox', 'DELETE')
  ) OR has_function_privilege('app_runtime','app.claim_order_email(timestamptz)','EXECUTE')
    OR has_schema_privilege('app_order_email_worker','auth','USAGE')
    OR has_schema_privilege('app_order_email_store','auth','USAGE')
    OR has_any_column_privilege('app_order_email_store','auth.users','SELECT')
    OR EXISTS (SELECT FROM pg_policy WHERE polrelid='auth.users'::regclass AND polname='order_email_verified_auth')
  THEN RAISE EXCEPTION 'Outbox ACL leak'; END IF;
END
$$;


SET LOCAL ROLE app_runtime;
SELECT set_config('app.actor_kind','authenticated',true),
       set_config('app.actor_id','10000000-0000-4000-8000-000000000001',true);
DO $$
DECLARE
  cart_line uuid := '80000000-0000-4000-8000-000000000001';
  another_line uuid := '80000000-0000-4000-8000-000000000003';
  address uuid := '90000000-0000-4000-8000-000000000001';
  first_key uuid := '99000000-0000-4000-8000-000000000001';
  second_key uuid := '99000000-0000-4000-8000-000000000002';
  cart_lines uuid[];
  checkout_key uuid;
  req uuid;
  quote jsonb;
  result jsonb;
BEGIN
  FOREACH checkout_key IN ARRAY ARRAY[first_key,second_key] LOOP
    cart_lines := ARRAY[CASE WHEN checkout_key=first_key THEN cart_line ELSE another_line END];
    quote := app.quote_checkout(cart_lines, address, 'demo_cod');
    req := (app.register_checkout(checkout_key, decode(repeat('11',32),'hex'), 1::smallint)->>'request_id')::uuid;
    result := app.finalize_checkout(req, cart_lines, address, 'demo_cod', 'valid',
      (quote->>'shop_id')::uuid, quote->'items');
    IF result->>'state' IS DISTINCT FROM 'succeeded'
      OR result IS DISTINCT FROM app.finalize_checkout(req, cart_lines, address, 'demo_cod', 'valid',
        (quote->>'shop_id')::uuid, quote->'items')
    THEN RAISE EXCEPTION 'Checkout/replay changed: %',result; END IF;
    PERFORM set_config(CASE WHEN checkout_key=first_key THEN 'test.mail_delivery' ELSE 'test.mail_cancel' END,
      result->>'order_id',true);
  END LOOP;

  PERFORM app.cancel_buyer_order(current_setting('test.mail_cancel')::uuid);
  PERFORM app.cancel_buyer_order(current_setting('test.mail_cancel')::uuid);
  -- This order predates the migration and must not be enrolled even on a valid transition.
  PERFORM app.advance_seller_order('d0000000-0000-4000-8000-000000000002','confirmed');
  PERFORM app.advance_seller_order(current_setting('test.mail_delivery')::uuid,'confirmed');
  PERFORM app.advance_seller_order(current_setting('test.mail_delivery')::uuid,'confirmed');
  BEGIN
    PERFORM app.advance_seller_order(current_setting('test.mail_delivery')::uuid,'shipping');
    RAISE SQLSTATE 'P0T01';
  EXCEPTION WHEN SQLSTATE 'P0T01' THEN NULL;
  END;
  PERFORM app.advance_seller_order(current_setting('test.mail_delivery')::uuid,'shipping');
  PERFORM app.advance_seller_order(current_setting('test.mail_delivery')::uuid,'delivered');
END
$$;
RESET ROLE;

DO $$
DECLARE
  delivery uuid := current_setting('test.mail_delivery')::uuid;
  cancellation uuid := current_setting('test.mail_cancel')::uuid;
BEGIN
  IF (SELECT array_agg(status ORDER BY status) FROM app.order_email_outbox WHERE order_id=delivery)
       IS DISTINCT FROM ARRAY['confirmed','delivered','pending','shipping']
    OR (SELECT array_agg(status ORDER BY status) FROM app.order_email_outbox WHERE order_id=cancellation)
       IS DISTINCT FROM ARRAY['cancelled','pending']
    OR (SELECT count(*) FROM app.order_email_outbox) <> 6
    OR (SELECT status FROM app.orders WHERE id=delivery) <> 'delivered'
    OR (SELECT status FROM app.orders WHERE id=cancellation) <> 'cancelled'
    OR (SELECT stock_quantity FROM app.products WHERE id='40000000-0000-4000-8000-000000000001') <> 0
    OR (SELECT stock_quantity FROM app.products WHERE id='40000000-0000-4000-8000-000000000003') <> 1
  THEN RAISE EXCEPTION 'Outbox, authoritative order state or stock mismatch'; END IF;
END
$$;
\echo PASS checkout and replay, delivery, cancellation, rollback, stock and historical exclusion

SET LOCAL ROLE app_order_email_worker;
DO $$
DECLARE
  claim jsonb;
  resolved jsonb;
  cutoff timestamptz := clock_timestamp() - interval '1 minute';
  event_id uuid;
  lease uuid;
BEGIN
  IF app.claim_order_email(clock_timestamp() + interval '1 day') IS NOT NULL THEN RAISE EXCEPTION 'Pre-enable order claimed'; END IF;
  claim := app.claim_order_email(cutoff);
  event_id := (claim->>'id')::uuid;
  lease := (claim->>'lease_token')::uuid;
  IF event_id IS NULL OR lease IS NULL THEN RAISE EXCEPTION 'Missing claim'; END IF;
  IF app.resolve_order_email(event_id, gen_random_uuid()) IS NOT NULL THEN RAISE EXCEPTION 'Stale lease resolved recipient'; END IF;
  resolved := app.resolve_order_email(event_id, lease);
  IF resolved->>'buyer_id' IS DISTINCT FROM '10000000-0000-4000-8000-000000000001'
    OR resolved ? 'recipient' THEN RAISE EXCEPTION 'Incorrect lease-bound buyer projection'; END IF;
  IF NOT app.prepare_order_email(event_id, lease, 'fake', repeat('a',64)) THEN RAISE EXCEPTION 'Prepare failed'; END IF;
  IF app.prepare_order_email(event_id, lease, 'fake', repeat('b',64)) THEN RAISE EXCEPTION 'Changed payload allowed'; END IF;
  IF app.finish_order_email(event_id, gen_random_uuid(), 'accepted', 'test-id', 0) IS NOT NULL THEN RAISE EXCEPTION 'Stale lease acknowledged'; END IF;
  IF app.finish_order_email(event_id, lease, 'uncertain', NULL, 0) IS DISTINCT FROM 'queued' THEN RAISE EXCEPTION 'Retry was not recorded'; END IF;
  PERFORM set_config('test.mail_retry',event_id::text,true);
END
$$;
RESET ROLE;

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM app.order_email_outbox WHERE id=current_setting('test.mail_retry')::uuid
    AND delivery_state='queued' AND delivery_uncertain AND available_at > statement_timestamp())
    OR (SELECT status FROM app.orders WHERE id=current_setting('test.mail_delivery')::uuid) <> 'delivered'
  THEN RAISE EXCEPTION 'Provider failure invalidated order or retry not scheduled'; END IF;
END
$$;
\echo PASS lease-bound buyer, no Auth grants or policy, rollout cutoff, stale leases, payload pin, retry and committed order
ROLLBACK;
