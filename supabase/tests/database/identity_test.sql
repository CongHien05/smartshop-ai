-- T006 / BF-AC-01. Chạy trên PostgreSQL 16+ cô lập với runner dừng khi lỗi.
-- Áp dụng T004 và T006 trước. Dùng superuser thử nghiệm và fixture Auth tối thiểu
-- auth.users(id uuid PRIMARY KEY) để chèn UUID giả và mô phỏng các role kết nối.
BEGIN;
SET LOCAL search_path = pg_catalog;

DO $catalog$
DECLARE
  mismatch jsonb;
  checked_table regclass;
  checked_role text;
BEGIN
  WITH expected(table_name, column_name, data_type, not_null, default_expr) AS (
    VALUES
      ('profiles', 'id', 'uuid', true, NULL::text),
      ('profiles', 'display_name', 'text', false, NULL),
      ('profiles', 'created_at', 'timestamp with time zone', true, 'now()'),
      ('profiles', 'updated_at', 'timestamp with time zone', true, 'now()'),
      ('user_roles', 'user_id', 'uuid', true, NULL),
      ('user_roles', 'role', 'text', true, NULL),
      ('user_roles', 'granted_at', 'timestamp with time zone', true, 'now()'),
      ('seller_applications', 'id', 'uuid', true, 'gen_random_uuid()'),
      ('seller_applications', 'customer_id', 'uuid', true, NULL),
      ('seller_applications', 'status', 'text', true, '''pending''::text'),
      ('seller_applications', 'reviewed_by', 'uuid', false, NULL),
      ('seller_applications', 'reviewed_at', 'timestamp with time zone', false, NULL),
      ('seller_applications', 'created_at', 'timestamp with time zone', true, 'now()')
  ), actual AS (
    SELECT t.relname::text, a.attname::text, format_type(a.atttypid, a.atttypmod),
           a.attnotnull, pg_get_expr(d.adbin, d.adrelid)
    FROM pg_class AS t
    JOIN pg_namespace AS n ON n.oid = t.relnamespace
    JOIN pg_attribute AS a ON a.attrelid = t.oid AND a.attnum > 0 AND NOT a.attisdropped
    LEFT JOIN pg_attrdef AS d ON (d.adrelid, d.adnum) = (a.attrelid, a.attnum)
    WHERE n.nspname = 'app' AND t.relkind = 'r'
      AND t.relname IN ('profiles', 'user_roles', 'seller_applications')
  ), differences AS (
    (SELECT * FROM expected EXCEPT SELECT * FROM actual)
    UNION ALL
    (SELECT * FROM actual EXCEPT SELECT * FROM expected)
  )
  SELECT jsonb_agg(to_jsonb(differences)) INTO mismatch FROM differences;

  IF mismatch IS NOT NULL THEN
    RAISE EXCEPTION 'T006 sai bảng, cột, kiểu, NULL hoặc default: %', mismatch;
  END IF;

  WITH expected(table_name, definition) AS (
    VALUES
      ('app.profiles', 'PRIMARY KEY (id)'),
      ('app.profiles', 'FOREIGN KEY (id) REFERENCES auth.users(id) ON UPDATE RESTRICT ON DELETE RESTRICT'),
      ('app.user_roles', 'PRIMARY KEY (user_id, role)'),
      ('app.user_roles', 'FOREIGN KEY (user_id) REFERENCES app.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT'),
      ('app.seller_applications', 'PRIMARY KEY (id)'),
      ('app.seller_applications', 'FOREIGN KEY (customer_id) REFERENCES app.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT'),
      ('app.seller_applications', 'FOREIGN KEY (reviewed_by) REFERENCES app.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT')
  ), actual AS (
    SELECT conrelid::regclass::text, pg_get_constraintdef(oid)
    FROM pg_constraint
    WHERE conrelid IN ('app.profiles'::regclass, 'app.user_roles'::regclass, 'app.seller_applications'::regclass)
      AND contype IN ('p', 'f', 'u')
  ), differences AS (
    (SELECT * FROM expected EXCEPT SELECT * FROM actual)
    UNION ALL
    (SELECT * FROM actual EXCEPT SELECT * FROM expected)
  )
  SELECT jsonb_agg(to_jsonb(differences)) INTO mismatch FROM differences;

  IF mismatch IS NOT NULL THEN
    RAISE EXCEPTION 'T006 sai định nghĩa PK, FK hoặc UNIQUE: %', mismatch;
  END IF;

  IF (
    SELECT count(*) FROM pg_constraint
    WHERE conrelid IN ('app.profiles'::regclass, 'app.user_roles'::regclass, 'app.seller_applications'::regclass)
      AND contype = 'c' AND convalidated
  ) <> 4 THEN
    RAISE EXCEPTION 'T006 cần đủ bốn CHECK đã được validate';
  END IF;

  IF NOT EXISTS (
    SELECT FROM pg_constraint
    WHERE conrelid = 'app.user_roles'::regclass
      AND contype = 'c' AND convalidated
      AND pg_get_constraintdef(oid) = 'CHECK ((role = ANY (ARRAY[''customer''::text, ''seller''::text, ''admin''::text])))'
  ) THEN
    RAISE EXCEPTION 'T006 sai tập giá trị user_roles.role';
  END IF;

  WITH expected(definition) AS (
    VALUES
      ('CREATE UNIQUE INDEX seller_applications_one_pending_per_customer_idx ON app.seller_applications USING btree (customer_id) WHERE (status = ''pending''::text)'),
      ('CREATE INDEX seller_applications_queue_idx ON app.seller_applications USING btree (status, created_at, id)'),
      ('CREATE INDEX seller_applications_customer_history_idx ON app.seller_applications USING btree (customer_id, created_at DESC, id DESC)')
  )
  SELECT jsonb_agg(definition) INTO mismatch
  FROM expected
  WHERE definition NOT IN (
    SELECT pg_get_indexdef(indexrelid)
    FROM pg_index
    WHERE indrelid = 'app.seller_applications'::regclass AND indisvalid AND indisready
  );

  IF mismatch IS NOT NULL THEN
    RAISE EXCEPTION 'T006 thiếu hoặc sai chỉ mục Seller: %', mismatch;
  END IF;

  IF NOT EXISTS (
    SELECT FROM pg_namespace WHERE nspname = 'app' AND nspowner = 'app_owner'::regrole
  ) OR EXISTS (
    SELECT FROM pg_roles
    WHERE rolname IN ('app_runtime', 'app_writer') AND (rolsuper OR rolbypassrls)
  ) THEN
    RAISE EXCEPTION 'T006 sai owner schema hoặc thuộc tính bảo mật runtime/writer';
  END IF;

  FOREACH checked_table IN ARRAY ARRAY['app.profiles'::regclass, 'app.user_roles'::regclass,
                                        'app.seller_applications'::regclass]
  LOOP
    IF NOT EXISTS (
      SELECT FROM pg_class WHERE oid = checked_table AND relowner = 'app_owner'::regrole AND relrowsecurity
    ) OR EXISTS (
      SELECT FROM pg_index AS i JOIN pg_class AS idx ON idx.oid = i.indexrelid
      WHERE i.indrelid = checked_table AND idx.relowner <> 'app_owner'::regrole
    ) OR EXISTS (
      SELECT FROM pg_policy WHERE polrelid = checked_table
    ) THEN
      RAISE EXCEPTION 'T006 sai owner, trạng thái RLS hoặc có policy sớm trên %', checked_table;
    END IF;

    FOREACH checked_role IN ARRAY ARRAY['public', 'anon', 'authenticated', 'service_role', 'app_runtime', 'app_writer']
    LOOP
      IF has_table_privilege(checked_role, checked_table, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
         OR has_any_column_privilege(checked_role, checked_table, 'SELECT, INSERT, UPDATE, REFERENCES') THEN
        RAISE EXCEPTION 'T006 có quyền trực tiếp cho % trên %', checked_role, checked_table;
      END IF;
    END LOOP;
  END LOOP;

  FOREACH checked_role IN ARRAY ARRAY['public', 'anon', 'authenticated', 'service_role']
  LOOP
    IF has_schema_privilege(checked_role, 'app', 'USAGE, CREATE') THEN
      RAISE EXCEPTION 'T006 có quyền schema app cho %', checked_role;
    END IF;
  END LOOP;

  FOREACH checked_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'app_runtime']
  LOOP
    IF pg_has_role(checked_role, 'app_owner', 'SET')
       OR pg_has_role(checked_role, 'app_writer', 'SET')
       OR pg_has_role(checked_role, 'app_owner', 'USAGE')
       OR pg_has_role(checked_role, 'app_writer', 'USAGE') THEN
      RAISE EXCEPTION 'T006 có membership ngoài thiết kế cho %', checked_role;
    END IF;
  END LOOP;

  IF NOT has_schema_privilege('app_runtime', 'app', 'USAGE')
     OR has_schema_privilege('app_runtime', 'app', 'CREATE')
     OR has_database_privilege('app_runtime', current_database(), 'CREATE') THEN
    RAISE EXCEPTION 'T006 sai quyền CREATE hoặc USAGE của app_runtime';
  END IF;
END
$catalog$;

DO $constraints$
DECLARE
  customer uuid := gen_random_uuid();
  reviewer uuid := gen_random_uuid();
  auth_only uuid := gen_random_uuid();
  missing_user uuid := gen_random_uuid();
  previous_application uuid;
  pending_application app.seller_applications%ROWTYPE;
  probe record;
  actual_state text;
  actual_constraint text;
BEGIN
  INSERT INTO auth.users (id) VALUES (customer), (reviewer), (auth_only);
  INSERT INTO app.profiles (id, display_name) VALUES (customer, NULL), (reviewer, 'T006 synthetic reviewer');
  INSERT INTO app.user_roles (user_id, role) VALUES (customer, 'customer');
  INSERT INTO app.seller_applications (customer_id)
  VALUES (customer) RETURNING * INTO pending_application;

  IF pending_application.id IS NULL OR pending_application.status IS DISTINCT FROM 'pending'
     OR pending_application.created_at IS DISTINCT FROM now()
     OR pending_application.reviewed_by IS NOT NULL OR pending_application.reviewed_at IS NOT NULL THEN
    RAISE EXCEPTION 'T006 sai giá trị khi tạo hồ sơ Seller pending';
  END IF;

  UPDATE app.seller_applications
  SET status = 'approved', reviewed_by = reviewer, reviewed_at = now()
  WHERE id = pending_application.id;
  INSERT INTO app.seller_applications (customer_id, status, reviewed_by, reviewed_at)
  VALUES (customer, 'rejected', reviewer, now()) RETURNING id INTO previous_application;
  INSERT INTO app.seller_applications (customer_id) VALUES (customer);
  INSERT INTO app.seller_applications (customer_id) VALUES (reviewer);

  FOR probe IN
    SELECT * FROM (VALUES
      ('profile thiếu Auth', '23503', 'profiles_id_fkey',
        format('INSERT INTO app.profiles (id) VALUES (%L)', missing_user)),
      ('profile trùng', '23505', 'profiles_pkey',
        format('INSERT INTO app.profiles (id) VALUES (%L)', customer)),
      ('tên hồ sơ rỗng', '23514', 'profiles_display_name_check',
        format('UPDATE app.profiles SET display_name = %L WHERE id = %L', ' ' || chr(9) || chr(10), customer)),
      ('role trùng', '23505', 'user_roles_pkey',
        format('INSERT INTO app.user_roles (user_id, role) VALUES (%L, %L)', customer, 'customer')),
      ('role Guest không hợp lệ', '23514', 'user_roles_role_check',
        format('UPDATE app.user_roles SET role = %L WHERE user_id = %L', 'guest', customer)),
      ('role thiếu profile', '23503', 'user_roles_user_id_fkey',
        format('INSERT INTO app.user_roles (user_id, role) VALUES (%L, %L)', auth_only, 'customer')),
      ('role NULL', '23502', '',
        format('INSERT INTO app.user_roles (user_id) VALUES (%L)', reviewer)),
      ('pending trùng khi chèn', '23505', 'seller_applications_one_pending_per_customer_idx',
        format('INSERT INTO app.seller_applications (customer_id) VALUES (%L)', customer)),
      ('pending trùng khi sửa', '23505', 'seller_applications_one_pending_per_customer_idx',
        format('UPDATE app.seller_applications SET status = %L, reviewed_by = NULL, reviewed_at = NULL WHERE id = %L',
               'pending', previous_application)),
      ('customer thiếu profile', '23503', 'seller_applications_customer_id_fkey',
        format('INSERT INTO app.seller_applications (customer_id) VALUES (%L)', auth_only)),
      ('reviewer thiếu profile', '23503', 'seller_applications_reviewed_by_fkey',
        format('INSERT INTO app.seller_applications (customer_id, status, reviewed_by, reviewed_at) VALUES (%L, %L, %L, now())',
               customer, 'approved', auth_only)),
      ('status không hợp lệ', '23514', 'seller_applications_status_check',
        format('UPDATE app.seller_applications SET status = %L WHERE id = %L', 'unknown', previous_application)),
      ('pending có người duyệt', '23514', 'seller_applications_review_fields_check',
        format('INSERT INTO app.seller_applications (customer_id, reviewed_by) VALUES (%L, %L)', customer, reviewer)),
      ('pending có thời điểm duyệt', '23514', 'seller_applications_review_fields_check',
        format('INSERT INTO app.seller_applications (customer_id, reviewed_at) VALUES (%L, now())', customer)),
      ('approved thiếu người duyệt', '23514', 'seller_applications_review_fields_check',
        format('UPDATE app.seller_applications SET reviewed_by = NULL WHERE id = %L', pending_application.id)),
      ('rejected thiếu thời điểm duyệt', '23514', 'seller_applications_review_fields_check',
        format('UPDATE app.seller_applications SET reviewed_at = NULL WHERE id = %L', previous_application)),
      ('xóa Auth đang được tham chiếu', '23503', 'profiles_id_fkey',
        format('DELETE FROM auth.users WHERE id = %L', customer)),
      ('sửa Auth ID đang được tham chiếu', '23503', 'profiles_id_fkey',
        format('UPDATE auth.users SET id = %L WHERE id = %L', missing_user, customer))
    ) AS cases(label, expected_state, expected_constraint, statement)
  LOOP
    BEGIN
      EXECUTE probe.statement;
      RAISE EXCEPTION 'T006 cần từ chối ca %', probe.label;
    EXCEPTION WHEN integrity_constraint_violation THEN
      GET STACKED DIAGNOSTICS actual_state = RETURNED_SQLSTATE, actual_constraint = CONSTRAINT_NAME;
      IF (actual_state, actual_constraint) IS DISTINCT FROM (probe.expected_state, probe.expected_constraint) THEN
        RAISE EXCEPTION 'T006 ca % trả (% / %), mong đợi (% / %)',
          probe.label, actual_state, actual_constraint, probe.expected_state, probe.expected_constraint;
      END IF;
    END;
  END LOOP;
END
$constraints$;

-- Mô phỏng danh tính kết nối thật để SET ROLE kiểm quyền của runtime.
SET LOCAL SESSION AUTHORIZATION app_runtime;
DO $runtime$
DECLARE
  statement text;
BEGIN
  FOREACH statement IN ARRAY ARRAY[
    'CREATE TABLE app.t006_permission_probe (id uuid)',
    'SELECT id FROM app.profiles',
    'UPDATE app.seller_applications SET status = ''approved''',
    'SET LOCAL ROLE app_owner',
    'SET LOCAL ROLE app_writer'
  ]
  LOOP
    BEGIN
      EXECUTE statement;
      RAISE EXCEPTION 'T006 runtime thực thi được câu lệnh bị cấm: %', statement;
    EXCEPTION WHEN insufficient_privilege THEN
      NULL;
    END;
  END LOOP;
END
$runtime$;
RESET SESSION AUTHORIZATION;

SET LOCAL SESSION AUTHORIZATION authenticated;
DO $customer$
DECLARE
  statement text;
BEGIN
  FOREACH statement IN ARRAY ARRAY[
    'INSERT INTO app.user_roles (user_id, role) VALUES (gen_random_uuid(), ''seller'')',
    'INSERT INTO app.user_roles (user_id, role) VALUES (gen_random_uuid(), ''admin'')',
    'INSERT INTO app.seller_applications (customer_id) VALUES (gen_random_uuid())'
  ]
  LOOP
    BEGIN
      EXECUTE statement;
      RAISE EXCEPTION 'T006 authenticated thực thi được câu lệnh bị cấm: %', statement;
    EXCEPTION WHEN insufficient_privilege THEN
      NULL;
    END;
  END LOOP;
END
$customer$;
RESET SESSION AUTHORIZATION;

DO $result$
BEGIN
  RAISE NOTICE 'T006 PASS: catalog, ràng buộc và quyền PostgreSQL';
END
$result$;
ROLLBACK;
