-- T009 / BF-AC-01. Chạy trên PostgreSQL cô lập sau T004 và T006–T009.
-- Dùng superuser thử nghiệm, fixture auth.users(id uuid PRIMARY KEY) và runner dừng khi lỗi.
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
      ('videos', 'id', 'uuid', true, 'gen_random_uuid()'),
      ('videos', 'shop_id', 'uuid', true, NULL),
      ('videos', 'storage_path', 'text', true, NULL),
      ('videos', 'caption', 'text', false, NULL),
      ('videos', 'upload_status', 'text', true, '''pending''::text'),
      ('videos', 'upload_expires_at', 'timestamp with time zone', true, NULL),
      ('videos', 'size_bytes', 'bigint', false, NULL),
      ('videos', 'duration_ms', 'integer', false, NULL),
      ('videos', 'content_type', 'text', false, NULL),
      ('videos', 'is_public', 'boolean', true, 'false'),
      ('videos', 'published_at', 'timestamp with time zone', false, NULL),
      ('videos', 'moderation_hidden_at', 'timestamp with time zone', false, NULL),
      ('videos', 'deleted_at', 'timestamp with time zone', false, NULL),
      ('videos', 'created_at', 'timestamp with time zone', true, 'now()'),
      ('videos', 'updated_at', 'timestamp with time zone', true, 'now()'),
      ('video_products', 'video_id', 'uuid', true, NULL),
      ('video_products', 'product_id', 'uuid', true, NULL),
      ('video_products', 'shop_id', 'uuid', true, NULL),
      ('video_products', 'created_at', 'timestamp with time zone', true, 'now()'),
      ('audit_logs', 'id', 'uuid', true, 'gen_random_uuid()'),
      ('audit_logs', 'actor_id', 'uuid', true, NULL),
      ('audit_logs', 'action', 'text', true, NULL),
      ('audit_logs', 'target_type', 'text', true, NULL),
      ('audit_logs', 'target_id', 'uuid', true, NULL),
      ('audit_logs', 'request_id', 'uuid', true, NULL),
      ('audit_logs', 'created_at', 'timestamp with time zone', true, 'now()')
  ), actual AS (
    SELECT t.relname::text, a.attname::text, format_type(a.atttypid, a.atttypmod),
           a.attnotnull, pg_get_expr(d.adbin, d.adrelid)
    FROM pg_class AS t
    JOIN pg_attribute AS a ON a.attrelid = t.oid AND a.attnum > 0 AND NOT a.attisdropped
    LEFT JOIN pg_attrdef AS d ON (d.adrelid, d.adnum) = (a.attrelid, a.attnum)
    WHERE t.relnamespace = 'app'::regnamespace AND t.relkind = 'r'
      AND t.relname IN ('videos', 'video_products', 'audit_logs')
  ), differences AS (
    (SELECT * FROM expected EXCEPT SELECT * FROM actual)
    UNION ALL
    (SELECT * FROM actual EXCEPT SELECT * FROM expected)
  )
  SELECT jsonb_agg(to_jsonb(differences)) INTO mismatch FROM differences;

  IF mismatch IS NOT NULL THEN
    RAISE EXCEPTION 'T009 sai bảng, cột, kiểu, NULL hoặc default: %', mismatch;
  END IF;

  -- T005 đối chiếu cột của từng PK, UNIQUE và FK. Kiểm thêm ON UPDATE.
  IF (
    SELECT count(*) FROM pg_constraint
    WHERE conrelid IN ('app.videos'::regclass, 'app.video_products'::regclass, 'app.audit_logs'::regclass)
      AND contype = 'f' AND convalidated AND confupdtype = 'r' AND confdeltype = 'r'
  ) <> 4 THEN
    RAISE EXCEPTION 'T009 cần đủ bốn FK đã validate, dùng RESTRICT khi sửa hoặc xóa khóa cha';
  END IF;

  FOREACH checked_table IN ARRAY ARRAY['app.videos'::regclass, 'app.video_products'::regclass, 'app.audit_logs'::regclass]
  LOOP
    IF NOT EXISTS (
      SELECT FROM pg_class WHERE oid = checked_table AND relowner = 'app_owner'::regrole AND relrowsecurity
    ) OR EXISTS (
      SELECT FROM pg_index AS i JOIN pg_class AS idx ON idx.oid = i.indexrelid
      WHERE i.indrelid = checked_table AND idx.relowner <> 'app_owner'::regrole
    ) OR EXISTS (SELECT FROM pg_policy WHERE polrelid = checked_table) THEN
      RAISE EXCEPTION 'T009 sai owner, trạng thái RLS hoặc có policy sớm trên %', checked_table;
    END IF;

    FOREACH checked_role IN ARRAY ARRAY['public', 'anon', 'authenticated', 'authenticator', 'service_role', 'app_runtime', 'app_writer']
    LOOP
      IF has_table_privilege(checked_role, checked_table, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
         OR has_any_column_privilege(checked_role, checked_table, 'SELECT, INSERT, UPDATE, REFERENCES') THEN
        RAISE EXCEPTION 'T009 có quyền trực tiếp cho % trên %', checked_role, checked_table;
      END IF;
    END LOOP;
  END LOOP;
END
$catalog$;

DO $constraints$
DECLARE
  seller_a uuid := gen_random_uuid();
  seller_b uuid := gen_random_uuid();
  admin_actor uuid := gen_random_uuid();
  missing_id uuid := gen_random_uuid();
  correlation_id uuid := gen_random_uuid();
  shop_a uuid;
  shop_b uuid;
  category uuid;
  product_a uuid;
  product_b uuid;
  video app.videos%ROWTYPE;
  pending_video uuid;
  audit_id uuid;
  probe record;
  actual_state text;
  actual_constraint text;
BEGIN
  INSERT INTO auth.users (id) VALUES (seller_a), (seller_b), (admin_actor);
  INSERT INTO app.profiles (id) VALUES (seller_a), (seller_b), (admin_actor);
  INSERT INTO app.shops (owner_id, name) VALUES (seller_a, 'T009 shop A') RETURNING id INTO shop_a;
  INSERT INTO app.shops (owner_id, name) VALUES (seller_b, 'T009 shop B') RETURNING id INTO shop_b;
  INSERT INTO app.categories (name, slug) VALUES ('T009 category', 't009-' || gen_random_uuid()) RETURNING id INTO category;
  INSERT INTO app.products (shop_id, category_id, name, price_amount, status)
  VALUES (shop_a, category, 'T009 product A', 1000, 'active') RETURNING id INTO product_a;
  INSERT INTO app.products (shop_id, category_id, name, price_amount, status)
  VALUES (shop_b, category, 'T009 product B', 2000, 'active') RETURNING id INTO product_b;

  INSERT INTO app.videos (shop_id, storage_path, upload_expires_at)
  VALUES (shop_a, 't009/' || gen_random_uuid() || '.mp4', now() + interval '15 minutes')
  RETURNING * INTO video;
  IF video.upload_status IS DISTINCT FROM 'pending' OR video.is_public IS DISTINCT FROM false
     OR video.size_bytes IS NOT NULL OR video.duration_ms IS NOT NULL OR video.content_type IS NOT NULL THEN
    RAISE EXCEPTION 'T009 sai mặc định video mới';
  END IF;
  INSERT INTO app.videos (shop_id, storage_path, upload_expires_at)
  VALUES (shop_a, 't009/' || gen_random_uuid() || '.mp4', now() + interval '15 minutes')
  RETURNING id INTO pending_video;

  UPDATE app.videos
  SET upload_status = 'ready', size_bytes = 2048, duration_ms = 1000, content_type = 'video/mp4'
  WHERE id = video.id;
  UPDATE app.videos SET is_public = true, published_at = now() WHERE id = video.id;
  -- Dấu ẩn Admin độc lập với ý định công khai do Seller lưu.
  UPDATE app.videos SET moderation_hidden_at = now() WHERE id = video.id;
  INSERT INTO app.video_products (video_id, product_id, shop_id) VALUES (video.id, product_a, shop_a);

  INSERT INTO app.audit_logs (actor_id, action, target_type, target_id, request_id)
  VALUES (admin_actor, 'approve_seller', 'seller_application', gen_random_uuid(), correlation_id),
         (admin_actor, 'reject_seller', 'seller_application', gen_random_uuid(), correlation_id),
         (admin_actor, 'hide_content', 'product', product_a, correlation_id);
  INSERT INTO app.audit_logs (actor_id, action, target_type, target_id, request_id)
  VALUES (admin_actor, 'hide_content', 'video', video.id, correlation_id) RETURNING id INTO audit_id;

  FOR probe IN
    SELECT * FROM (VALUES
      ('video có shop không tồn tại', '23503', 'videos_shop_id_fkey',
        format('UPDATE app.videos SET shop_id = %L WHERE id = %L', missing_id, pending_video)),
      ('khóa Storage chỉ toàn khoảng trắng', '23514', 'videos_storage_path_check',
        format('UPDATE app.videos SET storage_path = %L WHERE id = %L', chr(9), pending_video)),
      ('khóa Storage trùng', '23505', 'videos_storage_path_key',
        format('UPDATE app.videos SET storage_path = %L WHERE id = %L', video.storage_path, pending_video)),
      ('hạn phiên tải NULL', '23502', '',
        format('UPDATE app.videos SET upload_expires_at = NULL WHERE id = %L', pending_video)),
      ('upload status sai', '23514', 'videos_upload_status_check',
        format('UPDATE app.videos SET upload_status = %L WHERE id = %L', 'uploaded', pending_video)),
      ('dung lượng bằng 0', '23514', 'videos_size_bytes_check',
        format('UPDATE app.videos SET size_bytes = 0 WHERE id = %L', pending_video)),
      ('thời lượng âm', '23514', 'videos_duration_ms_check',
        format('UPDATE app.videos SET duration_ms = -1 WHERE id = %L', pending_video)),
      ('ready thiếu dung lượng', '23514', 'videos_ready_metadata_check',
        format('UPDATE app.videos SET size_bytes = NULL WHERE id = %L', video.id)),
      ('ready thiếu thời lượng', '23514', 'videos_ready_metadata_check',
        format('UPDATE app.videos SET duration_ms = NULL WHERE id = %L', video.id)),
      ('ready thiếu content type', '23514', 'videos_ready_metadata_check',
        format('UPDATE app.videos SET content_type = NULL WHERE id = %L', video.id)),
      ('ready có content type trống', '23514', 'videos_ready_metadata_check',
        format('UPDATE app.videos SET content_type = %L WHERE id = %L', ' ', video.id)),
      ('pending bị đặt công khai', '23514', 'videos_public_state_check',
        format('UPDATE app.videos SET is_public = true, published_at = now() WHERE id = %L', pending_video)),
      ('video công khai thiếu published_at', '23514', 'videos_public_state_check',
        format('UPDATE app.videos SET published_at = NULL WHERE id = %L', video.id)),
      ('video đã xóa vẫn công khai', '23514', 'videos_public_state_check',
        format('UPDATE app.videos SET deleted_at = now() WHERE id = %L', video.id)),
      ('video khác shop của liên kết', '23503', 'video_products_video_shop_fkey',
        format('INSERT INTO app.video_products (video_id, product_id, shop_id) VALUES (%L, %L, %L)', video.id, product_b, shop_b)),
      ('sản phẩm khác shop của video', '23503', 'video_products_product_shop_fkey',
        format('INSERT INTO app.video_products (video_id, product_id, shop_id) VALUES (%L, %L, %L)', video.id, product_b, shop_a)),
      ('trùng liên kết video và sản phẩm', '23505', 'video_products_pkey',
        format('INSERT INTO app.video_products (video_id, product_id, shop_id) VALUES (%L, %L, %L)', video.id, product_a, shop_a)),
      ('xóa video còn liên kết', '23503', 'video_products_video_shop_fkey',
        format('DELETE FROM app.videos WHERE id = %L', video.id)),
      ('audit actor không tồn tại', '23503', 'audit_logs_actor_id_fkey',
        format('UPDATE app.audit_logs SET actor_id = %L WHERE id = %L', missing_id, audit_id)),
      ('audit action ngoài P0', '23514', 'audit_logs_action_target_check',
        format('UPDATE app.audit_logs SET action = %L WHERE id = %L', 'edit_profile', audit_id)),
      ('audit target type ngoài P0', '23514', 'audit_logs_action_target_check',
        format('UPDATE app.audit_logs SET target_type = %L WHERE id = %L', 'order', audit_id)),
      ('audit action sai loại đối tượng', '23514', 'audit_logs_action_target_check',
        format('UPDATE app.audit_logs SET action = %L WHERE id = %L', 'approve_seller', audit_id)),
      ('audit request_id NULL', '23502', '',
        format('UPDATE app.audit_logs SET request_id = NULL WHERE id = %L', audit_id)),
      ('xóa profile còn audit', '23503', 'audit_logs_actor_id_fkey',
        format('DELETE FROM app.profiles WHERE id = %L', admin_actor))
    ) AS cases(label, expected_state, expected_constraint, statement)
  LOOP
    BEGIN
      EXECUTE probe.statement;
      RAISE EXCEPTION 'T009 cần từ chối ca %', probe.label;
    EXCEPTION WHEN integrity_constraint_violation THEN
      GET STACKED DIAGNOSTICS actual_state = RETURNED_SQLSTATE, actual_constraint = CONSTRAINT_NAME;
      IF (actual_state, actual_constraint) IS DISTINCT FROM (probe.expected_state, probe.expected_constraint) THEN
        RAISE EXCEPTION 'T009 ca % trả (% / %), mong đợi (% / %)',
          probe.label, actual_state, actual_constraint, probe.expected_state, probe.expected_constraint;
      END IF;
    END;
  END LOOP;

  UPDATE app.videos SET upload_status = 'rejected' WHERE id = pending_video;
  UPDATE app.videos SET is_public = false, deleted_at = now() WHERE id = video.id;
END
$constraints$;

SET LOCAL SESSION AUTHORIZATION app_runtime;
DO $runtime$
DECLARE
  statement text;
BEGIN
  FOREACH statement IN ARRAY ARRAY[
    'CREATE TABLE app.t009_permission_probe (id uuid)',
    'SELECT storage_path FROM app.videos',
    'UPDATE app.videos SET is_public = true',
    'SELECT request_id FROM app.audit_logs',
    'UPDATE app.audit_logs SET request_id = gen_random_uuid()',
    'DELETE FROM app.audit_logs',
    'SET LOCAL ROLE app_owner',
    'SET LOCAL ROLE app_writer'
  ]
  LOOP
    BEGIN
      EXECUTE statement;
      RAISE EXCEPTION 'T009 runtime thực thi được câu lệnh bị cấm: %', statement;
    EXCEPTION WHEN insufficient_privilege THEN
      NULL;
    END;
  END LOOP;
END
$runtime$;
RESET SESSION AUTHORIZATION;

DO $result$
BEGIN
  RAISE NOTICE 'T009 PASS: schema media và audit, ràng buộc và quyền PostgreSQL';
END
$result$;
ROLLBACK;
