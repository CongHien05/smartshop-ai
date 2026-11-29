-- T010. Seed riêng sau migrations và sau khi B đã tạo các Auth fixture thử nghiệm.
-- bootstrap.ts xác thực endpoint, mở transaction và nạp input trong cùng phiên psql.
-- Tài khoản bootstrap cần đọc auth.users(id, email) và quyền app dành riêng cho đợt seed.
SET LOCAL search_path = pg_catalog;

DO $seed$
DECLARE
  seed_input jsonb := nullif(current_setting('smartshop.t010_seed_input', true), '')::jsonb;
  target jsonb := seed_input -> 'target';
  fixture_ids jsonb := seed_input -> 'ids';
  fixture record;
  auth_id uuid;
  admin_id uuid;
  new_application uuid;
  related_audits bigint;
  matching_audits bigint;
BEGIN
  IF current_setting('transaction_isolation') <> 'serializable'
     OR current_setting('transaction_read_only') <> 'off'
     OR pg_is_in_recovery()
     OR current_database()::text IS DISTINCT FROM (target ->> 'database')
     OR (SELECT oid::text FROM pg_database WHERE datname = current_database())
         IS DISTINCT FROM (target ->> 'databaseOid')
     OR session_user::text IS DISTINCT FROM (target ->> 'role')
     OR current_user <> session_user
     OR inet_server_port()::text IS DISTINCT FROM (target ->> 'port')
     OR inet_server_addr() IS NULL THEN
    RAISE EXCEPTION 'T010_TARGET_MISMATCH';
  END IF;

  CASE target ->> 'mode'
    WHEN 'local' THEN
      IF inet_server_addr() <> '127.0.0.1'::inet
         OR (SELECT system_identifier::text FROM pg_control_system())
             IS DISTINCT FROM (target ->> 'systemIdentifier') THEN
        RAISE EXCEPTION 'T010_TARGET_MISMATCH';
      END IF;
    WHEN 'hosted' THEN
      -- Tên endpoint/chứng chỉ do libpq xác thực trước khi gửi SQL.
      IF NOT EXISTS (SELECT FROM pg_stat_ssl WHERE pid = pg_backend_pid() AND ssl)
         OR inet_server_addr() <<= '127.0.0.0/8'::inet
         OR inet_server_addr() = '::1'::inet THEN
        RAISE EXCEPTION 'T010_TARGET_MISMATCH';
      END IF;
    ELSE
      RAISE EXCEPTION 'T010_TARGET_MISMATCH';
  END CASE;

  IF jsonb_typeof(fixture_ids) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'T010_FIXTURE_INPUT';
  END IF;
  IF (SELECT count(*) FROM jsonb_object_keys(fixture_ids)) <> 5 THEN
    RAISE EXCEPTION 'T010_FIXTURE_INPUT';
  END IF;

  admin_id := (fixture_ids ->> 'admin')::uuid;
  FOR fixture IN
    SELECT * FROM (VALUES
      ('admin', 't010-admin@example.test', 'T010 Admin', ARRAY['admin'], NULL::text, NULL::uuid, NULL::uuid),
      ('buyer_a', 't010-buyer-a@example.test', 'T010 Buyer A', ARRAY['customer'], NULL, NULL, NULL),
      ('buyer_b', 't010-buyer-b@example.test', 'T010 Buyer B', ARRAY['customer'], NULL, NULL, NULL),
      ('seller_a', 't010-seller-a@example.test', 'T010 Seller A', ARRAY['customer', 'seller'], 'T010 Shop A',
       '7e103e40-8d81-47bc-bd60-996fc3ce1911', 'c5b4932b-c28d-4dbe-9069-6c676485b0a1'),
      ('seller_b', 't010-seller-b@example.test', 'T010 Seller B', ARRAY['customer', 'seller'], 'T010 Shop B',
       '7e103e40-8d81-47bc-bd60-996fc3ce1912', 'c5b4932b-c28d-4dbe-9069-6c676485b0a2')
    ) AS accounts(fixture_name, expected_email, display_name, business_roles, shop_name, application_id, request_id)
    ORDER BY fixture_name
  LOOP
    auth_id := (fixture_ids ->> fixture.fixture_name)::uuid;
    IF NOT EXISTS (SELECT FROM auth.users WHERE id = auth_id AND email = fixture.expected_email) THEN
      RAISE EXCEPTION 'T010_AUTH_MISMATCH';
    END IF;

    INSERT INTO app.profiles (id, display_name) VALUES (auth_id, fixture.display_name)
    ON CONFLICT (id) DO NOTHING;

    IF fixture.application_id IS NOT NULL THEN
      INSERT INTO app.seller_applications (id, customer_id, status, reviewed_by, reviewed_at)
      VALUES (fixture.application_id, auth_id, 'approved', admin_id, now())
      ON CONFLICT (id) DO NOTHING RETURNING id INTO new_application;
      IF NOT EXISTS (
        SELECT FROM app.seller_applications
        WHERE id = fixture.application_id AND customer_id = auth_id
          AND reviewed_by = admin_id AND status = 'approved'
      ) THEN
        RAISE EXCEPTION 'T010_APPROVAL_DRIFT';
      END IF;

      SELECT count(*),
             count(*) FILTER (WHERE actor_id = admin_id AND action = 'approve_seller'
                AND target_type = 'seller_application' AND target_id = fixture.application_id
                AND request_id = fixture.request_id)
      INTO related_audits, matching_audits
      FROM app.audit_logs
      WHERE target_id = fixture.application_id OR request_id = fixture.request_id;

      IF new_application IS NOT NULL AND related_audits = 0 THEN
        INSERT INTO app.audit_logs (actor_id, action, target_type, target_id, request_id)
        VALUES (admin_id, 'approve_seller', 'seller_application', fixture.application_id, fixture.request_id);
      ELSIF new_application IS NOT NULL OR related_audits <> 1 OR matching_audits <> 1 THEN
        RAISE EXCEPTION 'T010_AUDIT_DRIFT';
      END IF;
    END IF;

    INSERT INTO app.user_roles (user_id, role)
    SELECT auth_id, role FROM unnest(fixture.business_roles) AS roles(role)
    ON CONFLICT (user_id, role) DO NOTHING;

    IF fixture.shop_name IS NOT NULL THEN
      INSERT INTO app.shops (owner_id, name) VALUES (auth_id, fixture.shop_name)
      ON CONFLICT (owner_id) DO NOTHING;
      IF NOT EXISTS (SELECT FROM app.shops WHERE owner_id = auth_id AND name = fixture.shop_name) THEN
        RAISE EXCEPTION 'T010_SHOP_DRIFT';
      END IF;
    END IF;
  END LOOP;
END
$seed$;
