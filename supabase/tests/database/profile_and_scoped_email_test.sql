-- Synthetic fixtures only, against migration 19 on an isolated loopback database.
\set ON_ERROR_STOP on
BEGIN;

INSERT INTO auth.users(id) VALUES
  ('190b0000-0000-4000-8000-000000000001'),
  ('190b0000-0000-4000-8000-000000000002'),
  ('190b0000-0000-4000-8000-000000000003');
INSERT INTO app.profiles(id) VALUES
  ('190b0000-0000-4000-8000-000000000002'),
  ('190b0000-0000-4000-8000-000000000003');
INSERT INTO app.user_roles(user_id, role) VALUES
  ('190b0000-0000-4000-8000-000000000002', 'admin'),
  ('190b0000-0000-4000-8000-000000000003', 'seller');
INSERT INTO app.shops(id, owner_id, name) VALUES
  ('190b0000-0000-4000-8000-000000000004',
   '190b0000-0000-4000-8000-000000000003', 'Synthetic shop');

SET LOCAL ROLE app_runtime;
SELECT set_config('app.actor_kind','authenticated',true),
       set_config('app.actor_id','190b0000-0000-4000-8000-000000000001',true),
       set_config('app.signup_display_name','Nguyễn Minh Anh',true);
DO $$
BEGIN
  IF app.ensure_profile() IS DISTINCT FROM
     '{"id":"190b0000-0000-4000-8000-000000000001","display_name":"Nguyễn Minh Anh","roles":["customer"]}'::jsonb
  THEN RAISE EXCEPTION 'Signup profile was not initialized'; END IF;
  IF app.update_profile('Tên đã sửa')->>'display_name' <> 'Tên đã sửa'
  THEN RAISE EXCEPTION 'Name update failed'; END IF;
  IF app.ensure_profile()->>'display_name' <> 'Tên đã sửa'
  THEN RAISE EXCEPTION 'Existing name was overwritten'; END IF;
END $$;

SELECT set_config('app.actor_id','190b0000-0000-4000-8000-000000000002',true),
       set_config('app.signup_display_name','Tên quản trị',true);
DO $$
BEGIN
  IF app.ensure_profile() IS DISTINCT FROM
     '{"id":"190b0000-0000-4000-8000-000000000002","display_name":"Tên quản trị","roles":["admin"]}'::jsonb
  THEN RAISE EXCEPTION 'Admin role or missing profile name was changed incorrectly'; END IF;
END $$;
RESET ROLE;

-- Create one old and one new
-- outbox event through the order trigger, then claim only the new UUID.
DO $$
DECLARE
  request_id uuid;
  v_order_id uuid;
  event_id uuid;
  old_event uuid;
  cutoff timestamptz;
BEGIN
  FOR i IN 1..2 LOOP
    INSERT INTO app.checkout_requests(customer_id,idempotency_key,hash_version,request_hash,status,finished_at,replay_until)
    VALUES ('190b0000-0000-4000-8000-000000000001',gen_random_uuid(),1,
      decode(repeat('11',32),'hex'),'succeeded',now(),now()+interval '24 hours')
    RETURNING id INTO request_id;
    INSERT INTO app.orders(buyer_id,shop_id,checkout_request_id,payment_method,total_amount,
      shipping_name,shipping_phone,shipping_address,created_at)
    VALUES ('190b0000-0000-4000-8000-000000000001','190b0000-0000-4000-8000-000000000004',
      request_id,'demo_cod',10,'Fixture','+84909090000','Local',clock_timestamp())
    RETURNING id INTO v_order_id;
    SELECT id INTO event_id FROM app.order_email_outbox WHERE app.order_email_outbox.order_id=v_order_id;
    IF i=1 THEN
      old_event := event_id;
      cutoff := clock_timestamp();
    END IF;
  END LOOP;
  PERFORM set_config('test.old_event',old_event::text,true);
  PERFORM set_config('test.new_event',event_id::text,true);
  PERFORM set_config('test.cutoff',cutoff::text,true);
END $$;

SET LOCAL ROLE app_order_email_worker;
SELECT set_config('app.order_email_claim_id',current_setting('test.new_event'),true);
DO $$
BEGIN
  IF app.claim_order_email(current_setting('test.cutoff')::timestamptz)->>'id'
       IS DISTINCT FROM current_setting('test.new_event')
  THEN RAISE EXCEPTION 'Scoped claim did not select the approved event'; END IF;
  IF app.claim_order_email(current_setting('test.cutoff')::timestamptz) IS NOT NULL
  THEN RAISE EXCEPTION 'Scoped claim selected another event'; END IF;
END $$;
RESET ROLE;

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM app.order_email_outbox
    WHERE id=current_setting('test.old_event')::uuid AND delivery_state='queued'
      AND attempt_count=0 AND result_code IS NULL AND first_send_at IS NULL)
  THEN RAISE EXCEPTION 'Old queued event was modified'; END IF;
  IF has_schema_privilege('app_writer','app','CREATE')
    OR has_schema_privilege('app_order_email_store','app','CREATE')
    OR has_any_column_privilege('app_runtime','app.profiles','INSERT,UPDATE')
    OR has_any_column_privilege('app_order_email_worker','app.order_email_outbox','SELECT,UPDATE')
  THEN RAISE EXCEPTION 'Privilege expansion detected'; END IF;
END $$;

ROLLBACK;
\echo 'Profile persistence, independent roles, and scoped email backlog preservation PASS'
