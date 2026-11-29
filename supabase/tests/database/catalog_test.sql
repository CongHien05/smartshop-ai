-- T007 / BF-AC-01. Chạy sau T004, T006 và T007 trên PostgreSQL cô lập.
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
      ('shops', 'id', 'uuid', true, 'gen_random_uuid()'),
      ('shops', 'owner_id', 'uuid', true, NULL),
      ('shops', 'name', 'text', true, NULL),
      ('shops', 'created_at', 'timestamp with time zone', true, 'now()'),
      ('categories', 'id', 'uuid', true, 'gen_random_uuid()'),
      ('categories', 'name', 'text', true, NULL),
      ('categories', 'slug', 'text', true, NULL),
      ('categories', 'is_active', 'boolean', true, 'true'),
      ('categories', 'created_at', 'timestamp with time zone', true, 'now()'),
      ('products', 'id', 'uuid', true, 'gen_random_uuid()'),
      ('products', 'shop_id', 'uuid', true, NULL),
      ('products', 'category_id', 'uuid', true, NULL),
      ('products', 'name', 'text', true, NULL),
      ('products', 'description', 'text', false, NULL),
      ('products', 'attributes', 'jsonb', true, '''{}''::jsonb'),
      ('products', 'price_amount', 'bigint', true, NULL),
      ('products', 'stock_quantity', 'integer', true, '0'),
      ('products', 'status', 'text', true, '''draft''::text'),
      ('products', 'moderation_hidden_at', 'timestamp with time zone', false, NULL),
      ('products', 'created_at', 'timestamp with time zone', true, 'now()'),
      ('products', 'updated_at', 'timestamp with time zone', true, 'now()'),
      ('product_images', 'id', 'uuid', true, 'gen_random_uuid()'),
      ('product_images', 'product_id', 'uuid', true, NULL),
      ('product_images', 'storage_path', 'text', true, NULL),
      ('product_images', 'position', 'integer', true, '0'),
      ('product_images', 'created_at', 'timestamp with time zone', true, 'now()')
  ), actual AS (
    SELECT t.relname::text, a.attname::text, format_type(a.atttypid, a.atttypmod),
           a.attnotnull, pg_get_expr(d.adbin, d.adrelid)
    FROM pg_class AS t
    JOIN pg_attribute AS a ON a.attrelid = t.oid AND a.attnum > 0 AND NOT a.attisdropped
    LEFT JOIN pg_attrdef AS d ON (d.adrelid, d.adnum) = (a.attrelid, a.attnum)
    WHERE t.relnamespace = 'app'::regnamespace AND t.relkind = 'r'
      AND t.relname IN ('shops', 'categories', 'products', 'product_images')
  ), differences AS (
    (SELECT * FROM expected EXCEPT SELECT * FROM actual)
    UNION ALL
    (SELECT * FROM actual EXCEPT SELECT * FROM expected)
  )
  SELECT jsonb_agg(to_jsonb(differences)) INTO mismatch FROM differences;

  IF mismatch IS NOT NULL THEN
    RAISE EXCEPTION 'T007 sai bảng, cột, kiểu, NULL hoặc default: %', mismatch;
  END IF;

  -- Kiểm kê T005 đối chiếu tập PK, FK và UNIQUE. Hai kiểm tra này bổ sung
  -- chiều ON UPDATE và thứ tự chỉ mục quản lý sản phẩm.
  IF (
    SELECT count(*) FROM pg_constraint
    WHERE connamespace = 'app'::regnamespace
      AND conrelid IN ('app.shops'::regclass, 'app.products'::regclass, 'app.product_images'::regclass)
      AND contype = 'f' AND convalidated AND confupdtype = 'r' AND confdeltype = 'r'
  ) <> 4 THEN
    RAISE EXCEPTION 'T007 cần đủ bốn FK đã validate, dùng RESTRICT khi sửa hoặc xóa khóa cha';
  END IF;

  IF NOT EXISTS (
    SELECT FROM pg_index
    WHERE indrelid = 'app.products'::regclass AND indisvalid AND indisready
      AND pg_get_indexdef(indexrelid) =
        'CREATE INDEX products_shop_created_at_idx ON app.products USING btree (shop_id, created_at DESC, id DESC)'
  ) THEN
    RAISE EXCEPTION 'T007 thiếu chỉ mục phân trang sản phẩm theo shop';
  END IF;

  FOREACH checked_table IN ARRAY ARRAY[
    'app.shops'::regclass, 'app.categories'::regclass, 'app.products'::regclass, 'app.product_images'::regclass
  ]
  LOOP
    IF NOT EXISTS (
      SELECT FROM pg_class WHERE oid = checked_table AND relowner = 'app_owner'::regrole AND relrowsecurity
    ) OR EXISTS (
      SELECT FROM pg_index AS i JOIN pg_class AS idx ON idx.oid = i.indexrelid
      WHERE i.indrelid = checked_table AND idx.relowner <> 'app_owner'::regrole
    ) OR EXISTS (
      SELECT FROM pg_policy WHERE polrelid = checked_table
    ) THEN
      RAISE EXCEPTION 'T007 sai owner, RLS hoặc có policy sớm trên %', checked_table;
    END IF;

    FOREACH checked_role IN ARRAY ARRAY['public', 'anon', 'authenticated', 'authenticator', 'service_role', 'app_runtime', 'app_writer']
    LOOP
      IF has_table_privilege(checked_role, checked_table, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
         OR has_any_column_privilege(checked_role, checked_table, 'SELECT, INSERT, UPDATE, REFERENCES') THEN
        RAISE EXCEPTION 'T007 có quyền trực tiếp cho % trên %', checked_role, checked_table;
      END IF;
    END LOOP;
  END LOOP;
END
$catalog$;

DO $constraints$
DECLARE
  shop_owner uuid := gen_random_uuid();
  other_owner uuid := gen_random_uuid();
  missing_id uuid := gen_random_uuid();
  shop uuid;
  other_shop uuid;
  category uuid;
  product app.products%ROWTYPE;
  other_product uuid;
  image_path text := 't007/' || gen_random_uuid()::text || '/cover.webp';
  category_slug text := 't007-' || gen_random_uuid()::text;
  probe record;
  actual_state text;
  actual_constraint text;
BEGIN
  INSERT INTO auth.users (id) VALUES (shop_owner), (other_owner);
  INSERT INTO app.profiles (id) VALUES (shop_owner), (other_owner);
  INSERT INTO app.shops (owner_id, name) VALUES (shop_owner, 'T007 shop') RETURNING id INTO shop;
  INSERT INTO app.shops (owner_id, name) VALUES (other_owner, 'T007 shop 2') RETURNING id INTO other_shop;
  INSERT INTO app.categories (name, slug) VALUES ('T007 category', category_slug) RETURNING id INTO category;

  INSERT INTO app.products (shop_id, category_id, name, price_amount)
  VALUES (shop, category, 'T007 product', 0) RETURNING * INTO product;
  IF product.stock_quantity IS DISTINCT FROM 0 OR product.status IS DISTINCT FROM 'draft'
     OR product.attributes IS DISTINCT FROM '{}'::jsonb
     OR product.created_at IS DISTINCT FROM now() OR product.updated_at IS DISTINCT FROM now() THEN
    RAISE EXCEPTION 'T007 sai mặc định sản phẩm';
  END IF;
  UPDATE app.products SET status = 'active' WHERE id = product.id;
  UPDATE app.products SET status = 'hidden' WHERE id = product.id;
  INSERT INTO app.products (shop_id, category_id, name, price_amount)
  VALUES (other_shop, category, 'T007 product 2', 9223372036854775807) RETURNING id INTO other_product;

  INSERT INTO app.product_images (product_id, storage_path)
  VALUES (product.id, image_path), (other_product, image_path || '-other');
  INSERT INTO app.product_images (product_id, storage_path, position)
  VALUES (product.id, image_path || '-detail', 1);

  FOR probe IN
    SELECT * FROM (VALUES
      ('shop thiếu profile', '23503', 'shops_owner_id_fkey',
        format('INSERT INTO app.shops (owner_id, name) VALUES (%L, %L)', missing_id, 'T007')),
      ('chủ có hai shop', '23505', 'shops_owner_id_key',
        format('INSERT INTO app.shops (owner_id, name) VALUES (%L, %L)', shop_owner, 'T007')),
      ('tên shop trống', '23514', 'shops_name_check',
        format('UPDATE app.shops SET name = %L WHERE id = %L', chr(9), shop)),
      ('tên danh mục trống', '23514', 'categories_name_check',
        format('UPDATE app.categories SET name = %L WHERE id = %L', ' ', category)),
      ('slug rỗng', '23514', 'categories_slug_check',
        format('UPDATE app.categories SET slug = %L WHERE id = %L', '', category)),
      ('slug chưa chuẩn hóa', '23514', 'categories_slug_check',
        format('UPDATE app.categories SET slug = %L WHERE id = %L', 'T007 Category', category)),
      ('slug trùng', '23505', 'categories_slug_key',
        format('INSERT INTO app.categories (name, slug) VALUES (%L, %L)', 'T007 duplicate', category_slug)),
      ('product thiếu shop', '23503', 'products_shop_id_fkey',
        format('UPDATE app.products SET shop_id = %L WHERE id = %L', missing_id, product.id)),
      ('product thiếu danh mục', '23503', 'products_category_id_fkey',
        format('UPDATE app.products SET category_id = %L WHERE id = %L', missing_id, product.id)),
      ('tên product rỗng', '23514', 'products_name_check',
        format('UPDATE app.products SET name = %L WHERE id = %L', '', product.id)),
      ('attributes không phải JSON object', '23514', 'products_attributes_check',
        format('UPDATE app.products SET attributes = %L WHERE id = %L', '[]', product.id)),
      ('giá âm', '23514', 'products_price_amount_check',
        format('UPDATE app.products SET price_amount = -1 WHERE id = %L', product.id)),
      ('giá NULL', '23502', '',
        format('UPDATE app.products SET price_amount = NULL WHERE id = %L', product.id)),
      ('tồn kho âm', '23514', 'products_stock_quantity_check',
        format('UPDATE app.products SET stock_quantity = -1 WHERE id = %L', product.id)),
      ('status sai', '23514', 'products_status_check',
        format('UPDATE app.products SET status = %L WHERE id = %L', 'published', product.id)),
      ('ảnh thiếu product', '23503', 'product_images_product_id_fkey',
        format('INSERT INTO app.product_images (product_id, storage_path) VALUES (%L, %L)', missing_id, image_path || '-missing')),
      ('đường dẫn ảnh trống', '23514', 'product_images_storage_path_check',
        format('UPDATE app.product_images SET storage_path = %L WHERE storage_path = %L', ' ', image_path)),
      ('đường dẫn ảnh trùng xuyên product', '23505', 'product_images_storage_path_key',
        format('INSERT INTO app.product_images (product_id, storage_path, position) VALUES (%L, %L, 1)', other_product, image_path)),
      ('vị trí ảnh âm', '23514', 'product_images_position_check',
        format('UPDATE app.product_images SET position = -1 WHERE storage_path = %L', image_path)),
      ('vị trí mặc định bị trùng', '23505', 'product_images_product_id_position_key',
        format('INSERT INTO app.product_images (product_id, storage_path) VALUES (%L, %L)', product.id, image_path || '-duplicate')),
      ('xóa profile có shop', '23503', 'shops_owner_id_fkey',
        format('DELETE FROM app.profiles WHERE id = %L', shop_owner)),
      ('xóa shop có product', '23503', 'products_shop_id_fkey',
        format('DELETE FROM app.shops WHERE id = %L', shop)),
      ('xóa danh mục có product', '23503', 'products_category_id_fkey',
        format('DELETE FROM app.categories WHERE id = %L', category)),
      ('xóa product có ảnh', '23503', 'product_images_product_id_fkey',
        format('DELETE FROM app.products WHERE id = %L', product.id))
    ) AS cases(label, expected_state, expected_constraint, statement)
  LOOP
    BEGIN
      EXECUTE probe.statement;
      RAISE EXCEPTION 'T007 cần từ chối ca %', probe.label;
    EXCEPTION WHEN integrity_constraint_violation THEN
      GET STACKED DIAGNOSTICS actual_state = RETURNED_SQLSTATE, actual_constraint = CONSTRAINT_NAME;
      IF (actual_state, actual_constraint) IS DISTINCT FROM (probe.expected_state, probe.expected_constraint) THEN
        RAISE EXCEPTION 'T007 ca % trả (% / %), mong đợi (% / %)',
          probe.label, actual_state, actual_constraint, probe.expected_state, probe.expected_constraint;
      END IF;
    END;
  END LOOP;
END
$constraints$;

SET LOCAL SESSION AUTHORIZATION app_runtime;
DO $runtime$
DECLARE
  statement text;
BEGIN
  FOREACH statement IN ARRAY ARRAY[
    'CREATE TABLE app.t007_permission_probe (id uuid)',
    'CREATE SCHEMA t007_permission_probe',
    'SELECT id FROM app.products',
    'UPDATE app.products SET moderation_hidden_at = now()',
    'SET LOCAL ROLE app_owner',
    'SET LOCAL ROLE app_writer'
  ]
  LOOP
    BEGIN
      EXECUTE statement;
      RAISE EXCEPTION 'T007 runtime thực thi được câu lệnh bị cấm: %', statement;
    EXCEPTION WHEN insufficient_privilege THEN
      NULL;
    END;
  END LOOP;
END
$runtime$;
RESET SESSION AUTHORIZATION;

DO $result$
BEGIN
  RAISE NOTICE 'T007 PASS: schema catalog, ràng buộc và quyền PostgreSQL';
END
$result$;
ROLLBACK;
