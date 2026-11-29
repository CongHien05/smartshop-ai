-- T008 / BF-AC-01. Chạy trên PostgreSQL cô lập sau T004 và T006–T008.
-- Dùng superuser thử nghiệm, fixture auth.users(id uuid PRIMARY KEY) và runner dừng khi lỗi.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL TIME ZONE 'America/New_York';

DO $catalog$
DECLARE
  mismatch jsonb;
  checked_table regclass;
  checked_role text;
BEGIN
  WITH expected(table_name, column_name, data_type, not_null, default_expr) AS (
    VALUES
      ('addresses', 'id', 'uuid', true, 'gen_random_uuid()'),
      ('addresses', 'customer_id', 'uuid', true, NULL),
      ('addresses', 'recipient_name', 'text', true, NULL),
      ('addresses', 'recipient_phone', 'text', true, NULL),
      ('addresses', 'address_text', 'text', true, NULL),
      ('addresses', 'created_at', 'timestamp with time zone', true, 'now()'),
      ('addresses', 'updated_at', 'timestamp with time zone', true, 'now()'),
      ('carts', 'id', 'uuid', true, 'gen_random_uuid()'),
      ('carts', 'customer_id', 'uuid', true, NULL),
      ('carts', 'created_at', 'timestamp with time zone', true, 'now()'),
      ('carts', 'updated_at', 'timestamp with time zone', true, 'now()'),
      ('cart_items', 'id', 'uuid', true, 'gen_random_uuid()'),
      ('cart_items', 'cart_id', 'uuid', true, NULL),
      ('cart_items', 'product_id', 'uuid', true, NULL),
      ('cart_items', 'quantity', 'integer', true, NULL),
      ('cart_items', 'created_at', 'timestamp with time zone', true, 'now()'),
      ('cart_items', 'updated_at', 'timestamp with time zone', true, 'now()'),
      ('checkout_requests', 'id', 'uuid', true, 'gen_random_uuid()'),
      ('checkout_requests', 'customer_id', 'uuid', true, NULL),
      ('checkout_requests', 'idempotency_key', 'uuid', true, NULL),
      ('checkout_requests', 'hash_version', 'smallint', true, '1'),
      ('checkout_requests', 'request_hash', 'bytea', true, NULL),
      ('checkout_requests', 'status', 'text', true, '''processing''::text'),
      ('checkout_requests', 'result_code', 'text', false, NULL),
      ('checkout_requests', 'finished_at', 'timestamp with time zone', false, NULL),
      ('checkout_requests', 'replay_until', 'timestamp with time zone', false, NULL),
      ('checkout_requests', 'created_at', 'timestamp with time zone', true, 'now()'),
      ('orders', 'id', 'uuid', true, 'gen_random_uuid()'),
      ('orders', 'buyer_id', 'uuid', true, NULL),
      ('orders', 'shop_id', 'uuid', true, NULL),
      ('orders', 'checkout_request_id', 'uuid', true, NULL),
      ('orders', 'status', 'text', true, '''pending''::text'),
      ('orders', 'payment_method', 'text', true, NULL),
      ('orders', 'total_amount', 'bigint', true, NULL),
      ('orders', 'shipping_name', 'text', true, NULL),
      ('orders', 'shipping_phone', 'text', true, NULL),
      ('orders', 'shipping_address', 'text', true, NULL),
      ('orders', 'created_at', 'timestamp with time zone', true, 'now()'),
      ('orders', 'updated_at', 'timestamp with time zone', true, 'now()'),
      ('order_items', 'order_id', 'uuid', true, NULL),
      ('order_items', 'product_id', 'uuid', true, NULL),
      ('order_items', 'shop_id', 'uuid', true, NULL),
      ('order_items', 'product_name', 'text', true, NULL),
      ('order_items', 'unit_price', 'bigint', true, NULL),
      ('order_items', 'quantity', 'integer', true, NULL)
  ), actual AS (
    SELECT t.relname::text, a.attname::text, format_type(a.atttypid, a.atttypmod),
           a.attnotnull, pg_get_expr(d.adbin, d.adrelid)
    FROM pg_class AS t
    JOIN pg_attribute AS a ON a.attrelid = t.oid AND a.attnum > 0 AND NOT a.attisdropped
    LEFT JOIN pg_attrdef AS d ON (d.adrelid, d.adnum) = (a.attrelid, a.attnum)
    WHERE t.relnamespace = 'app'::regnamespace AND t.relkind = 'r'
      AND t.relname IN ('addresses', 'carts', 'cart_items', 'checkout_requests', 'orders', 'order_items')
  ), differences AS (
    (SELECT * FROM expected EXCEPT SELECT * FROM actual)
    UNION ALL
    (SELECT * FROM actual EXCEPT SELECT * FROM expected)
  )
  SELECT jsonb_agg(to_jsonb(differences)) INTO mismatch FROM differences;

  IF mismatch IS NOT NULL THEN
    RAISE EXCEPTION 'T008 sai bảng, cột, kiểu, NULL hoặc default: %', mismatch;
  END IF;

  -- T005 đối chiếu cột của từng PK, UNIQUE và FK. Kiểm thêm ON UPDATE.
  IF (
    SELECT count(*) FROM pg_constraint
    WHERE conrelid IN ('app.addresses'::regclass, 'app.carts'::regclass, 'app.cart_items'::regclass,
                       'app.checkout_requests'::regclass, 'app.orders'::regclass, 'app.order_items'::regclass)
      AND contype = 'f' AND convalidated AND confupdtype = 'r' AND confdeltype = 'r'
  ) <> 10 THEN
    RAISE EXCEPTION 'T008 cần đủ mười FK đã validate, dùng RESTRICT khi sửa hoặc xóa khóa cha';
  END IF;

  FOREACH checked_table IN ARRAY ARRAY[
    'app.addresses'::regclass, 'app.carts'::regclass, 'app.cart_items'::regclass,
    'app.checkout_requests'::regclass, 'app.orders'::regclass, 'app.order_items'::regclass
  ]
  LOOP
    IF NOT EXISTS (
      SELECT FROM pg_class WHERE oid = checked_table AND relowner = 'app_owner'::regrole AND relrowsecurity
    ) OR EXISTS (
      SELECT FROM pg_index AS i JOIN pg_class AS idx ON idx.oid = i.indexrelid
      WHERE i.indrelid = checked_table AND idx.relowner <> 'app_owner'::regrole
    ) OR EXISTS (SELECT FROM pg_policy WHERE polrelid = checked_table) THEN
      RAISE EXCEPTION 'T008 sai owner, trạng thái RLS hoặc có policy sớm trên %', checked_table;
    END IF;

    FOREACH checked_role IN ARRAY ARRAY['public', 'anon', 'authenticated', 'authenticator', 'service_role', 'app_runtime', 'app_writer']
    LOOP
      IF has_table_privilege(checked_role, checked_table, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
         OR has_any_column_privilege(checked_role, checked_table, 'SELECT, INSERT, UPDATE, REFERENCES') THEN
        RAISE EXCEPTION 'T008 có quyền trực tiếp cho % trên %', checked_role, checked_table;
      END IF;
    END LOOP;
  END LOOP;
END
$catalog$;

DO $constraints$
DECLARE
  buyer uuid := gen_random_uuid();
  other_buyer uuid := gen_random_uuid();
  seller_a uuid := gen_random_uuid();
  seller_b uuid := gen_random_uuid();
  missing_id uuid := gen_random_uuid();
  checkout_key uuid := gen_random_uuid();
  fixture_hash bytea := decode(repeat('a1', 32), 'hex');
  completion timestamptz := '2026-03-07 12:00:00-05';
  deadline timestamptz := '2026-03-08 13:00:00-04';
  address uuid;
  cart uuid;
  shop_a uuid;
  shop_b uuid;
  category uuid;
  product_a uuid;
  product_b uuid;
  checkout app.checkout_requests%ROWTYPE;
  rejected_checkout uuid;
  purchase uuid;
  probe record;
  actual_state text;
  actual_constraint text;
BEGIN
  INSERT INTO auth.users (id) VALUES (buyer), (other_buyer), (seller_a), (seller_b);
  INSERT INTO app.profiles (id) VALUES (buyer), (other_buyer), (seller_a), (seller_b);
  INSERT INTO app.shops (owner_id, name) VALUES (seller_a, 'T008 shop A') RETURNING id INTO shop_a;
  INSERT INTO app.shops (owner_id, name) VALUES (seller_b, 'T008 shop B') RETURNING id INTO shop_b;
  INSERT INTO app.categories (name, slug) VALUES ('T008 category', 't008-' || gen_random_uuid()) RETURNING id INTO category;
  INSERT INTO app.products (shop_id, category_id, name, price_amount, stock_quantity)
  VALUES (shop_a, category, 'T008 product A', 1050, 2) RETURNING id INTO product_a;
  INSERT INTO app.products (shop_id, category_id, name, price_amount, stock_quantity)
  VALUES (shop_b, category, 'T008 product B', 1150, 2) RETURNING id INTO product_b;

  INSERT INTO app.addresses (customer_id, recipient_name, recipient_phone, address_text)
  VALUES (buyer, 'T008 name', 'T008 phone', 'T008 address') RETURNING id INTO address;
  INSERT INTO app.carts (customer_id) VALUES (buyer) RETURNING id INTO cart;
  INSERT INTO app.cart_items (cart_id, product_id, quantity) VALUES (cart, product_a, 2), (cart, product_b, 1);

  INSERT INTO app.checkout_requests (customer_id, idempotency_key, request_hash, created_at)
  VALUES (buyer, checkout_key, fixture_hash, completion - interval '1 minute') RETURNING * INTO checkout;
  IF checkout.status <> 'processing' OR checkout.hash_version <> 1 OR checkout.result_code IS NOT NULL
     OR checkout.finished_at IS NOT NULL OR checkout.replay_until IS NOT NULL THEN
    RAISE EXCEPTION 'T008 sai mặc định của checkout đang xử lý';
  END IF;

  -- Cùng UUID ở hai Customer hợp lệ. Hạn +24 giờ thực đi qua ngày đổi DST.
  INSERT INTO app.checkout_requests
    (customer_id, idempotency_key, request_hash, status, result_code, created_at, finished_at, replay_until)
  VALUES (other_buyer, checkout_key, fixture_hash, 'rejected', 'INSUFFICIENT_STOCK',
          completion - interval '1 minute', completion, deadline + interval '1 hour')
  RETURNING id INTO rejected_checkout;
  UPDATE app.checkout_requests
  SET status = 'succeeded', finished_at = completion, replay_until = deadline WHERE id = checkout.id;

  INSERT INTO app.orders
    (buyer_id, shop_id, checkout_request_id, payment_method, total_amount, shipping_name, shipping_phone, shipping_address)
  SELECT buyer, shop_a, checkout.id, 'demo_cod', 2100, recipient_name, recipient_phone, address_text
  FROM app.addresses WHERE id = address RETURNING id INTO purchase;
  INSERT INTO app.order_items (order_id, product_id, shop_id, product_name, unit_price, quantity)
  SELECT purchase, id, shop_id, name, price_amount, 2 FROM app.products WHERE id = product_a;
  UPDATE app.products SET name = 'T008 updated name', price_amount = 1200 WHERE id = product_a;
  UPDATE app.addresses SET address_text = 'T008 updated address' WHERE id = address;
  DELETE FROM app.addresses WHERE id = address;

  IF NOT EXISTS (
    SELECT FROM app.orders AS o JOIN app.order_items AS i ON i.order_id = o.id
    WHERE o.id = purchase AND o.status = 'pending' AND o.total_amount = 2100
      AND (o.shipping_name, o.shipping_phone, o.shipping_address) = ('T008 name', 'T008 phone', 'T008 address')
      AND (i.product_name, i.unit_price, i.quantity) = ('T008 product A', 1050::bigint, 2)
  ) THEN
    RAISE EXCEPTION 'T008 snapshot không giữ nguyên sau khi đổi giá, tên sản phẩm và địa chỉ';
  END IF;

  FOR probe IN
    SELECT * FROM (VALUES
      ('địa chỉ sai chủ', '23503', 'addresses_customer_id_fkey',
        format('INSERT INTO app.addresses (customer_id, recipient_name, recipient_phone, address_text) VALUES (%L, %L, %L, %L)',
               missing_id, 'T008 name', 'T008 phone', 'T008 address')),
      ('địa chỉ trống', '23514', 'addresses_address_text_check',
        format('INSERT INTO app.addresses (customer_id, recipient_name, recipient_phone, address_text) VALUES (%L, %L, %L, %L)',
               buyer, 'T008 name', 'T008 phone', chr(9))),
      ('giỏ sai chủ', '23503', 'carts_customer_id_fkey',
        format('INSERT INTO app.carts (customer_id) VALUES (%L)', missing_id)),
      ('giỏ trùng chủ', '23505', 'carts_customer_id_key',
        format('INSERT INTO app.carts (customer_id) VALUES (%L)', buyer)),
      ('dòng giỏ sai giỏ', '23503', 'cart_items_cart_id_fkey',
        format('INSERT INTO app.cart_items (cart_id, product_id, quantity) VALUES (%L, %L, 1)', missing_id, product_a)),
      ('dòng giỏ sai sản phẩm', '23503', 'cart_items_product_id_fkey',
        format('INSERT INTO app.cart_items (cart_id, product_id, quantity) VALUES (%L, %L, 1)', cart, missing_id)),
      ('dòng giỏ trùng sản phẩm', '23505', 'cart_items_cart_id_product_id_key',
        format('INSERT INTO app.cart_items (cart_id, product_id, quantity) VALUES (%L, %L, 1)', cart, product_a)),
      ('số lượng giỏ bằng 0', '23514', 'cart_items_quantity_check',
        format('UPDATE app.cart_items SET quantity = 0 WHERE cart_id = %L', cart)),
      ('khóa checkout trùng theo Customer', '23505', 'checkout_requests_customer_id_idempotency_key_key',
        format('INSERT INTO app.checkout_requests (customer_id, idempotency_key, request_hash) VALUES (%L, %L, %L)',
               buyer, checkout_key, fixture_hash)),
      ('khóa checkout NULL', '23502', '',
        format('UPDATE app.checkout_requests SET idempotency_key = NULL WHERE id = %L', checkout.id)),
      ('hash ngắn', '23514', 'checkout_requests_request_hash_check',
        format('UPDATE app.checkout_requests SET request_hash = decode(repeat(%L, 31), %L) WHERE id = %L', 'a1', 'hex', checkout.id)),
      ('hash dài', '23514', 'checkout_requests_request_hash_check',
        format('UPDATE app.checkout_requests SET request_hash = decode(repeat(%L, 33), %L) WHERE id = %L', 'a1', 'hex', checkout.id)),
      ('phiên bản hash bằng 0', '23514', 'checkout_requests_hash_version_check',
        format('UPDATE app.checkout_requests SET hash_version = 0 WHERE id = %L', checkout.id)),
      ('trạng thái checkout sai', '23514', 'checkout_requests_status_check',
        format('UPDATE app.checkout_requests SET status = %L WHERE id = %L', 'unknown', checkout.id)),
      ('processing có thời điểm hoàn tất', '23514', 'checkout_requests_replay_window_check',
        format('UPDATE app.checkout_requests SET status = %L WHERE id = %L', 'processing', checkout.id)),
      ('checkout kết thúc thiếu finished_at', '23514', 'checkout_requests_replay_window_check',
        format('UPDATE app.checkout_requests SET finished_at = NULL WHERE id = %L', checkout.id)),
      ('checkout kết thúc thiếu replay_until', '23514', 'checkout_requests_replay_window_check',
        format('UPDATE app.checkout_requests SET replay_until = NULL WHERE id = %L', checkout.id)),
      ('hạn replay thiếu 1 microsecond', '23514', 'checkout_requests_replay_window_check',
        format('UPDATE app.checkout_requests SET replay_until = %L WHERE id = %L', deadline - interval '1 microsecond', checkout.id)),
      ('hạn theo lịch chỉ đủ 23 giờ qua DST', '23514', 'checkout_requests_replay_window_check',
        format('UPDATE app.checkout_requests SET replay_until = %L WHERE id = %L', completion + interval '1 day', checkout.id)),
      ('hạn replay vô hạn', '23514', 'checkout_requests_replay_window_check',
        format('UPDATE app.checkout_requests SET replay_until = %L WHERE id = %L', 'infinity', checkout.id)),
      ('succeeded có mã lỗi', '23514', 'checkout_requests_result_code_check',
        format('UPDATE app.checkout_requests SET result_code = %L WHERE id = %L', 'INSUFFICIENT_STOCK', checkout.id)),
      ('rejected thiếu mã lỗi', '23514', 'checkout_requests_result_code_check',
        format('UPDATE app.checkout_requests SET result_code = NULL WHERE id = %L', rejected_checkout)),
      ('rejected có mã lỗi trống', '23514', 'checkout_requests_result_code_check',
        format('UPDATE app.checkout_requests SET result_code = %L WHERE id = %L', ' ', rejected_checkout)),
      ('đơn sai buyer của checkout', '23503', 'orders_checkout_request_buyer_fkey',
        format('UPDATE app.orders SET buyer_id = %L WHERE id = %L', other_buyer, purchase)),
      ('đơn sai shop', '23503', 'orders_shop_id_fkey',
        format('INSERT INTO app.orders (buyer_id, shop_id, checkout_request_id, payment_method, total_amount, shipping_name, shipping_phone, shipping_address)
                VALUES (%L, %L, %L, %L, 0, %L, %L, %L)',
               other_buyer, missing_id, rejected_checkout, 'demo_paid', 'T008 name', 'T008 phone', 'T008 address')),
      ('checkout tạo đơn thứ hai', '23505', 'orders_checkout_request_id_key',
        format('INSERT INTO app.orders (buyer_id, shop_id, checkout_request_id, payment_method, total_amount, shipping_name, shipping_phone, shipping_address)
                SELECT buyer_id, shop_id, checkout_request_id, payment_method, total_amount, shipping_name, shipping_phone, shipping_address
                FROM app.orders WHERE id = %L', purchase)),
      ('thanh toán ngoài demo', '23514', 'orders_payment_method_check',
        format('UPDATE app.orders SET payment_method = %L WHERE id = %L', 'card', purchase)),
      ('trạng thái đơn sai', '23514', 'orders_status_check',
        format('UPDATE app.orders SET status = %L WHERE id = %L', 'refunded', purchase)),
      ('tổng tiền âm', '23514', 'orders_total_amount_check',
        format('UPDATE app.orders SET total_amount = -1 WHERE id = %L', purchase)),
      ('snapshot giao hàng trống', '23514', 'orders_shipping_address_check',
        format('UPDATE app.orders SET shipping_address = %L WHERE id = %L', ' ', purchase)),
      ('dòng đơn sai shop của order', '23503', 'order_items_order_shop_fkey',
        format('INSERT INTO app.order_items (order_id, product_id, shop_id, product_name, unit_price, quantity) VALUES (%L, %L, %L, %L, 1150, 1)',
               purchase, product_b, shop_b, 'T008 product B')),
      ('dòng đơn sai shop của product', '23503', 'order_items_product_shop_fkey',
        format('INSERT INTO app.order_items (order_id, product_id, shop_id, product_name, unit_price, quantity) VALUES (%L, %L, %L, %L, 1150, 1)',
               purchase, product_b, shop_a, 'T008 product B')),
      ('dòng đơn trùng sản phẩm', '23505', 'order_items_pkey',
        format('INSERT INTO app.order_items SELECT * FROM app.order_items WHERE order_id = %L', purchase)),
      ('tên snapshot trống', '23514', 'order_items_product_name_check',
        format('UPDATE app.order_items SET product_name = %L WHERE order_id = %L', ' ', purchase)),
      ('đơn giá âm', '23514', 'order_items_unit_price_check',
        format('UPDATE app.order_items SET unit_price = -1 WHERE order_id = %L', purchase)),
      ('số lượng mua âm', '23514', 'order_items_quantity_check',
        format('UPDATE app.order_items SET quantity = -1 WHERE order_id = %L', purchase)),
      ('xóa checkout còn đơn', '23503', 'orders_checkout_request_buyer_fkey',
        format('DELETE FROM app.checkout_requests WHERE id = %L', checkout.id))
    ) AS cases(label, expected_state, expected_constraint, statement)
  LOOP
    BEGIN
      EXECUTE probe.statement;
      RAISE EXCEPTION 'T008 cần từ chối ca %', probe.label;
    EXCEPTION WHEN integrity_constraint_violation THEN
      GET STACKED DIAGNOSTICS actual_state = RETURNED_SQLSTATE, actual_constraint = CONSTRAINT_NAME;
      IF (actual_state, actual_constraint) IS DISTINCT FROM (probe.expected_state, probe.expected_constraint) THEN
        RAISE EXCEPTION 'T008 ca % trả (% / %), mong đợi (% / %)',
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
    'CREATE TABLE app.t008_permission_probe (id uuid)',
    'CREATE SCHEMA t008_permission_probe',
    'SELECT shipping_address FROM app.orders',
    'UPDATE app.orders SET status = ''cancelled''',
    'SET LOCAL ROLE app_owner',
    'SET LOCAL ROLE app_writer'
  ]
  LOOP
    BEGIN
      EXECUTE statement;
      RAISE EXCEPTION 'T008 runtime thực thi được câu lệnh bị cấm: %', statement;
    EXCEPTION WHEN insufficient_privilege THEN
      NULL;
    END;
  END LOOP;
END
$runtime$;
RESET SESSION AUTHORIZATION;

DO $result$
BEGIN
  RAISE NOTICE 'T008 PASS: schema giỏ và đơn, ràng buộc, snapshot và quyền PostgreSQL';
END
$result$;
ROLLBACK;
