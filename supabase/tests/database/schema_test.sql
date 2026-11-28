-- T005 / BF-AC-01. Read-only catalog report for Database Design v1.0 §§4.1–4.16.
-- Run schema_constraints_test.sql separately to test rejection of invalid data.
WITH
expected_columns(table_name, column_name, data_type, is_not_null) AS (
  VALUES
    ('profiles', 'id', 'uuid', true),
    ('profiles', 'display_name', 'text', false),
    ('profiles', 'created_at', 'timestamp with time zone', true),
    ('profiles', 'updated_at', 'timestamp with time zone', true),
    ('user_roles', 'user_id', 'uuid', true),
    ('user_roles', 'role', 'text', true),
    ('user_roles', 'granted_at', 'timestamp with time zone', true),
    ('seller_applications', 'id', 'uuid', true),
    ('seller_applications', 'customer_id', 'uuid', true),
    ('seller_applications', 'status', 'text', true),
    ('seller_applications', 'reviewed_by', 'uuid', false),
    ('seller_applications', 'reviewed_at', 'timestamp with time zone', false),
    ('seller_applications', 'created_at', 'timestamp with time zone', true),
    ('shops', 'id', 'uuid', true),
    ('shops', 'owner_id', 'uuid', true),
    ('shops', 'name', 'text', true),
    ('shops', 'created_at', 'timestamp with time zone', true),
    ('categories', 'id', 'uuid', true),
    ('categories', 'name', 'text', true),
    ('categories', 'slug', 'text', true),
    ('categories', 'is_active', 'boolean', true),
    ('categories', 'created_at', 'timestamp with time zone', true),
    ('products', 'id', 'uuid', true),
    ('products', 'shop_id', 'uuid', true),
    ('products', 'category_id', 'uuid', true),
    ('products', 'name', 'text', true),
    ('products', 'description', 'text', false),
    ('products', 'attributes', 'jsonb', true),
    ('products', 'price_amount', 'bigint', true),
    ('products', 'stock_quantity', 'integer', true),
    ('products', 'status', 'text', true),
    ('products', 'moderation_hidden_at', 'timestamp with time zone', false),
    ('products', 'created_at', 'timestamp with time zone', true),
    ('products', 'updated_at', 'timestamp with time zone', true),
    ('product_images', 'id', 'uuid', true),
    ('product_images', 'product_id', 'uuid', true),
    ('product_images', 'storage_path', 'text', true),
    ('product_images', 'position', 'integer', true),
    ('product_images', 'created_at', 'timestamp with time zone', true),
    ('addresses', 'id', 'uuid', true),
    ('addresses', 'customer_id', 'uuid', true),
    ('addresses', 'recipient_name', 'text', true),
    ('addresses', 'recipient_phone', 'text', true),
    ('addresses', 'address_text', 'text', true),
    ('addresses', 'created_at', 'timestamp with time zone', true),
    ('addresses', 'updated_at', 'timestamp with time zone', true),
    ('carts', 'id', 'uuid', true),
    ('carts', 'customer_id', 'uuid', true),
    ('carts', 'created_at', 'timestamp with time zone', true),
    ('carts', 'updated_at', 'timestamp with time zone', true),
    ('cart_items', 'id', 'uuid', true),
    ('cart_items', 'cart_id', 'uuid', true),
    ('cart_items', 'product_id', 'uuid', true),
    ('cart_items', 'quantity', 'integer', true),
    ('cart_items', 'created_at', 'timestamp with time zone', true),
    ('cart_items', 'updated_at', 'timestamp with time zone', true),
    ('checkout_requests', 'id', 'uuid', true),
    ('checkout_requests', 'customer_id', 'uuid', true),
    ('checkout_requests', 'idempotency_key', 'uuid', true),
    ('checkout_requests', 'hash_version', 'smallint', true),
    ('checkout_requests', 'request_hash', 'bytea', true),
    ('checkout_requests', 'status', 'text', true),
    ('checkout_requests', 'result_code', 'text', false),
    ('checkout_requests', 'finished_at', 'timestamp with time zone', false),
    ('checkout_requests', 'replay_until', 'timestamp with time zone', false),
    ('checkout_requests', 'created_at', 'timestamp with time zone', true),
    ('orders', 'id', 'uuid', true),
    ('orders', 'buyer_id', 'uuid', true),
    ('orders', 'shop_id', 'uuid', true),
    ('orders', 'checkout_request_id', 'uuid', true),
    ('orders', 'status', 'text', true),
    ('orders', 'payment_method', 'text', true),
    ('orders', 'total_amount', 'bigint', true),
    ('orders', 'shipping_name', 'text', true),
    ('orders', 'shipping_phone', 'text', true),
    ('orders', 'shipping_address', 'text', true),
    ('orders', 'created_at', 'timestamp with time zone', true),
    ('orders', 'updated_at', 'timestamp with time zone', true),
    ('order_items', 'order_id', 'uuid', true),
    ('order_items', 'product_id', 'uuid', true),
    ('order_items', 'shop_id', 'uuid', true),
    ('order_items', 'product_name', 'text', true),
    ('order_items', 'unit_price', 'bigint', true),
    ('order_items', 'quantity', 'integer', true),
    ('videos', 'id', 'uuid', true),
    ('videos', 'shop_id', 'uuid', true),
    ('videos', 'storage_path', 'text', true),
    ('videos', 'caption', 'text', false),
    ('videos', 'upload_status', 'text', true),
    ('videos', 'upload_expires_at', 'timestamp with time zone', true),
    ('videos', 'size_bytes', 'bigint', false),
    ('videos', 'duration_ms', 'integer', false),
    ('videos', 'content_type', 'text', false),
    ('videos', 'is_public', 'boolean', true),
    ('videos', 'published_at', 'timestamp with time zone', false),
    ('videos', 'moderation_hidden_at', 'timestamp with time zone', false),
    ('videos', 'deleted_at', 'timestamp with time zone', false),
    ('videos', 'created_at', 'timestamp with time zone', true),
    ('videos', 'updated_at', 'timestamp with time zone', true),
    ('video_products', 'video_id', 'uuid', true),
    ('video_products', 'product_id', 'uuid', true),
    ('video_products', 'shop_id', 'uuid', true),
    ('video_products', 'created_at', 'timestamp with time zone', true),
    ('audit_logs', 'id', 'uuid', true),
    ('audit_logs', 'actor_id', 'uuid', true),
    ('audit_logs', 'action', 'text', true),
    ('audit_logs', 'target_type', 'text', true),
    ('audit_logs', 'target_id', 'uuid', true),
    ('audit_logs', 'request_id', 'uuid', true),
    ('audit_logs', 'created_at', 'timestamp with time zone', true)
),
expected_keys(table_name, kind, column_names) AS (
  VALUES
    ('profiles', 'p', ARRAY['id']),
    ('user_roles', 'p', ARRAY['user_id', 'role']),
    ('seller_applications', 'p', ARRAY['id']),
    ('shops', 'p', ARRAY['id']),
    ('categories', 'p', ARRAY['id']),
    ('products', 'p', ARRAY['id']),
    ('product_images', 'p', ARRAY['id']),
    ('addresses', 'p', ARRAY['id']),
    ('carts', 'p', ARRAY['id']),
    ('cart_items', 'p', ARRAY['id']),
    ('checkout_requests', 'p', ARRAY['id']),
    ('orders', 'p', ARRAY['id']),
    ('order_items', 'p', ARRAY['order_id', 'product_id']),
    ('videos', 'p', ARRAY['id']),
    ('video_products', 'p', ARRAY['video_id', 'product_id']),
    ('audit_logs', 'p', ARRAY['id']),
    ('shops', 'u', ARRAY['owner_id']),
    ('categories', 'u', ARRAY['slug']),
    ('products', 'u', ARRAY['id', 'shop_id']),
    ('product_images', 'u', ARRAY['storage_path']),
    ('product_images', 'u', ARRAY['product_id', 'position']),
    ('carts', 'u', ARRAY['customer_id']),
    ('cart_items', 'u', ARRAY['cart_id', 'product_id']),
    ('checkout_requests', 'u', ARRAY['customer_id', 'idempotency_key']),
    ('checkout_requests', 'u', ARRAY['id', 'customer_id']),
    ('orders', 'u', ARRAY['checkout_request_id']),
    ('orders', 'u', ARRAY['id', 'shop_id']),
    ('videos', 'u', ARRAY['storage_path']),
    ('videos', 'u', ARRAY['id', 'shop_id'])
),
expected_fks(table_name, column_names, target_schema, target_table, target_columns) AS (
  VALUES
    ('profiles', ARRAY['id'], 'auth', 'users', ARRAY['id']),
    ('user_roles', ARRAY['user_id'], 'app', 'profiles', ARRAY['id']),
    ('seller_applications', ARRAY['customer_id'], 'app', 'profiles', ARRAY['id']),
    ('seller_applications', ARRAY['reviewed_by'], 'app', 'profiles', ARRAY['id']),
    ('shops', ARRAY['owner_id'], 'app', 'profiles', ARRAY['id']),
    ('products', ARRAY['shop_id'], 'app', 'shops', ARRAY['id']),
    ('products', ARRAY['category_id'], 'app', 'categories', ARRAY['id']),
    ('product_images', ARRAY['product_id'], 'app', 'products', ARRAY['id']),
    ('addresses', ARRAY['customer_id'], 'app', 'profiles', ARRAY['id']),
    ('carts', ARRAY['customer_id'], 'app', 'profiles', ARRAY['id']),
    ('cart_items', ARRAY['cart_id'], 'app', 'carts', ARRAY['id']),
    ('cart_items', ARRAY['product_id'], 'app', 'products', ARRAY['id']),
    ('checkout_requests', ARRAY['customer_id'], 'app', 'profiles', ARRAY['id']),
    ('orders', ARRAY['buyer_id'], 'app', 'profiles', ARRAY['id']),
    ('orders', ARRAY['shop_id'], 'app', 'shops', ARRAY['id']),
    ('orders', ARRAY['checkout_request_id', 'buyer_id'], 'app', 'checkout_requests', ARRAY['id', 'customer_id']),
    ('order_items', ARRAY['order_id', 'shop_id'], 'app', 'orders', ARRAY['id', 'shop_id']),
    ('order_items', ARRAY['product_id', 'shop_id'], 'app', 'products', ARRAY['id', 'shop_id']),
    ('videos', ARRAY['shop_id'], 'app', 'shops', ARRAY['id']),
    ('video_products', ARRAY['video_id', 'shop_id'], 'app', 'videos', ARRAY['id', 'shop_id']),
    ('video_products', ARRAY['product_id', 'shop_id'], 'app', 'products', ARRAY['id', 'shop_id']),
    ('audit_logs', ARRAY['actor_id'], 'app', 'profiles', ARRAY['id'])
),
-- A CHECK can enforce several rules in one expression. Match by referenced columns.
expected_checks(table_name, column_names) AS (
  VALUES
    ('profiles', ARRAY['display_name']),
    ('user_roles', ARRAY['role']),
    ('seller_applications', ARRAY['status']),
    ('seller_applications', ARRAY['status', 'reviewed_by']),
    ('seller_applications', ARRAY['status', 'reviewed_at']),
    ('shops', ARRAY['name']),
    ('categories', ARRAY['name']),
    ('categories', ARRAY['slug']),
    ('products', ARRAY['name']),
    ('products', ARRAY['attributes']),
    ('products', ARRAY['price_amount']),
    ('products', ARRAY['stock_quantity']),
    ('products', ARRAY['status']),
    ('product_images', ARRAY['storage_path']),
    ('product_images', ARRAY['position']),
    ('addresses', ARRAY['recipient_name']),
    ('addresses', ARRAY['recipient_phone']),
    ('addresses', ARRAY['address_text']),
    ('cart_items', ARRAY['quantity']),
    ('checkout_requests', ARRAY['hash_version']),
    ('checkout_requests', ARRAY['request_hash']),
    ('checkout_requests', ARRAY['status']),
    ('checkout_requests', ARRAY['status', 'result_code']),
    ('checkout_requests', ARRAY['status', 'finished_at']),
    ('checkout_requests', ARRAY['status', 'replay_until']),
    ('checkout_requests', ARRAY['finished_at', 'replay_until']),
    ('orders', ARRAY['status']),
    ('orders', ARRAY['payment_method']),
    ('orders', ARRAY['total_amount']),
    ('orders', ARRAY['shipping_name']),
    ('orders', ARRAY['shipping_phone']),
    ('orders', ARRAY['shipping_address']),
    ('order_items', ARRAY['product_name']),
    ('order_items', ARRAY['unit_price']),
    ('order_items', ARRAY['quantity']),
    ('videos', ARRAY['storage_path']),
    ('videos', ARRAY['upload_status']),
    ('videos', ARRAY['size_bytes']),
    ('videos', ARRAY['duration_ms']),
    ('videos', ARRAY['upload_status', 'size_bytes']),
    ('videos', ARRAY['upload_status', 'duration_ms']),
    ('videos', ARRAY['upload_status', 'content_type']),
    ('videos', ARRAY['is_public', 'upload_status']),
    ('videos', ARRAY['is_public', 'published_at']),
    ('videos', ARRAY['is_public', 'deleted_at']),
    ('audit_logs', ARRAY['action']),
    ('audit_logs', ARRAY['target_type'])
),
expected_tables AS (
  SELECT DISTINCT table_name FROM expected_columns
),
actual_tables AS (
  SELECT relation.oid, relation.relname::text AS table_name
  FROM pg_catalog.pg_class AS relation
  JOIN pg_catalog.pg_namespace AS schema ON schema.oid = relation.relnamespace
  WHERE schema.nspname = 'app' AND relation.relkind IN ('r', 'p')
),
actual_columns AS (
  SELECT tables.table_name, attribute.attname::text AS column_name,
         pg_catalog.format_type(attribute.atttypid, attribute.atttypmod) AS data_type,
         attribute.attnotnull AS is_not_null
  FROM actual_tables AS tables
  JOIN pg_catalog.pg_attribute AS attribute ON attribute.attrelid = tables.oid
  WHERE attribute.attnum > 0 AND NOT attribute.attisdropped
),
actual_constraints AS (
  SELECT tables.table_name, c.contype::text AS kind, c.convalidated AS validated,
         ARRAY(
           SELECT attribute.attname::text
           FROM unnest(c.conkey) WITH ORDINALITY AS key(attnum, position)
           JOIN pg_catalog.pg_attribute AS attribute
             ON attribute.attrelid = c.conrelid AND attribute.attnum = key.attnum
           ORDER BY key.position
         ) AS column_names,
         target_schema.nspname::text AS target_schema,
         target.relname::text AS target_table,
         ARRAY(
           SELECT attribute.attname::text
           FROM unnest(c.confkey) WITH ORDINALITY AS key(attnum, position)
           JOIN pg_catalog.pg_attribute AS attribute
             ON attribute.attrelid = c.confrelid AND attribute.attnum = key.attnum
           ORDER BY key.position
         ) AS target_columns,
         c.confdeltype::text AS delete_action,
         c.confupdtype::text AS update_action
  FROM actual_tables AS tables
  JOIN pg_catalog.pg_constraint AS c ON c.conrelid = tables.oid
  LEFT JOIN pg_catalog.pg_class AS target ON target.oid = c.confrelid
  LEFT JOIN pg_catalog.pg_namespace AS target_schema ON target_schema.oid = target.relnamespace
  WHERE c.contype IN ('p', 'u', 'f', 'c')
),
actual_keys AS (
  SELECT table_name, kind, column_names FROM actual_constraints WHERE kind IN ('p', 'u') AND validated
),
actual_fks AS (
  SELECT table_name, column_names, target_schema, target_table, target_columns
  FROM actual_constraints
  WHERE kind = 'f' AND validated AND delete_action = 'r' AND update_action IN ('a', 'r')
),
issues(code, object_name, detail) AS (
  SELECT 'MISSING_TABLE', e.table_name, 'Expected table in app'
  FROM expected_tables AS e LEFT JOIN actual_tables AS a USING (table_name)
  WHERE a.oid IS NULL
  UNION ALL
  SELECT 'EXTRA_TABLE', a.table_name, 'Table outside the approved P0 inventory'
  FROM actual_tables AS a LEFT JOIN expected_tables AS e USING (table_name)
  WHERE e.table_name IS NULL
  UNION ALL
  SELECT 'MISSING_COLUMN', e.table_name || '.' || e.column_name, e.data_type
  FROM expected_columns AS e JOIN actual_tables USING (table_name)
  LEFT JOIN actual_columns AS a USING (table_name, column_name)
  WHERE a.column_name IS NULL
  UNION ALL
  SELECT 'EXTRA_COLUMN', a.table_name || '.' || a.column_name, a.data_type
  FROM actual_columns AS a JOIN expected_tables USING (table_name)
  LEFT JOIN expected_columns AS e USING (table_name, column_name)
  WHERE e.column_name IS NULL
  UNION ALL
  SELECT 'COLUMN_MISMATCH', e.table_name || '.' || e.column_name,
         format('Expected %s (NOT NULL=%s); found %s (NOT NULL=%s)',
                e.data_type, e.is_not_null, a.data_type, a.is_not_null)
  FROM expected_columns AS e JOIN actual_columns AS a USING (table_name, column_name)
  WHERE (e.data_type, e.is_not_null) IS DISTINCT FROM (a.data_type, a.is_not_null)
  UNION ALL
  SELECT 'MISSING_KEY', e.table_name, format('%s (%s)',
             CASE e.kind WHEN 'p' THEN 'PRIMARY KEY' ELSE 'UNIQUE' END, array_to_string(e.column_names, ', '))
  FROM expected_keys AS e JOIN actual_tables USING (table_name)
  LEFT JOIN actual_keys AS a USING (table_name, kind, column_names)
  WHERE a.kind IS NULL
  UNION ALL
  SELECT 'EXTRA_KEY', a.table_name, format('%s (%s)',
             CASE a.kind WHEN 'p' THEN 'PRIMARY KEY' ELSE 'UNIQUE' END, array_to_string(a.column_names, ', '))
  FROM actual_keys AS a JOIN expected_tables USING (table_name)
  LEFT JOIN expected_keys AS e USING (table_name, kind, column_names)
  WHERE e.kind IS NULL
  UNION ALL
  SELECT 'MISSING_OR_WRONG_FK', e.table_name,
         format('(%s) -> %s.%s(%s); expected validated and ON DELETE RESTRICT',
                array_to_string(e.column_names, ', '), e.target_schema, e.target_table,
                array_to_string(e.target_columns, ', '))
  FROM expected_fks AS e JOIN actual_tables USING (table_name)
  LEFT JOIN actual_fks AS a USING (table_name, column_names, target_schema, target_table, target_columns)
  WHERE a.target_table IS NULL
  UNION ALL
  SELECT 'EXTRA_OR_WRONG_FK', a.table_name,
         format('(%s) -> %s.%s(%s); validated=%s; delete=%s; update=%s',
                array_to_string(a.column_names, ', '), a.target_schema, a.target_table,
                array_to_string(a.target_columns, ', '), a.validated, a.delete_action, a.update_action)
  FROM actual_constraints AS a JOIN expected_tables USING (table_name)
  LEFT JOIN expected_fks AS e USING (table_name, column_names, target_schema, target_table, target_columns)
  WHERE a.kind = 'f'
    AND (e.target_table IS NULL OR NOT a.validated OR a.delete_action <> 'r' OR a.update_action NOT IN ('a', 'r'))
  UNION ALL
  SELECT 'MISSING_CHECK', e.table_name, format('Validated CHECK referencing (%s)', array_to_string(e.column_names, ', '))
  FROM expected_checks AS e JOIN actual_tables USING (table_name)
  WHERE NOT EXISTS (
    SELECT 1 FROM actual_constraints AS a
    WHERE a.table_name = e.table_name AND a.kind = 'c' AND a.validated
      AND a.column_names @> e.column_names
  )
  UNION ALL
  SELECT 'MISSING_PARTIAL_UNIQUE', tables.table_name, 'Expected UNIQUE (customer_id) for pending applications'
  FROM actual_tables AS tables
  WHERE tables.table_name = 'seller_applications'
    AND NOT EXISTS (
      SELECT 1
      FROM pg_catalog.pg_index AS idx
      JOIN pg_catalog.pg_attribute AS attribute
        ON attribute.attrelid = idx.indrelid AND attribute.attnum = idx.indkey[0]
      WHERE idx.indrelid = tables.oid AND idx.indisunique AND idx.indisvalid
        AND idx.indisready AND idx.indislive AND idx.indimmediate AND idx.indnkeyatts = 1
        AND idx.indpred IS NOT NULL AND idx.indexprs IS NULL AND attribute.attname = 'customer_id'
        AND pg_catalog.pg_get_expr(idx.indpred, idx.indrelid)
          IN ('(status = ''pending''::text)', '(''pending''::text = status)')
    )
)
SELECT CASE WHEN count(*) = 0 THEN 'PASS' ELSE 'FAIL' END AS status,
       (SELECT count(*) FROM expected_tables) AS expected_tables,
       (SELECT count(*) FROM actual_tables) AS actual_tables,
       count(*) AS issue_count,
       coalesce(jsonb_agg(to_jsonb(issues) ORDER BY code, object_name, detail), '[]'::jsonb) AS issues
FROM issues;
