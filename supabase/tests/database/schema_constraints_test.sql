-- T005 / BF-AC-01. Run separately with an authorized synthetic shop in a disposable database.
-- The runner must stop on error. No fixture, Auth record, or test row is committed.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET CONSTRAINTS ALL IMMEDIATE;

DO $test$
DECLARE
  fixture_shop uuid := nullif(current_setting('smartshop_test.synthetic_shop_id', true), '')::uuid;
  category_id uuid := gen_random_uuid();
  missing_category_id uuid := gen_random_uuid();
  test_slug text := 't005-' || gen_random_uuid()::text;
  probe record;
  actual_state text;
BEGIN
  IF fixture_shop IS NULL OR NOT EXISTS (SELECT 1 FROM app.shops WHERE id = fixture_shop) THEN
    RAISE EXCEPTION 'T005 requires smartshop_test.synthetic_shop_id for a seeded synthetic shop';
  END IF;

  -- A valid control row prevents negative probes from passing on an unrelated setup error.
  INSERT INTO app.categories (id, name, slug) VALUES (category_id, 'T005 category', test_slug);
  INSERT INTO app.products (shop_id, category_id, name, attributes, price_amount, stock_quantity, status)
  VALUES (fixture_shop, category_id, 'T005 product', '{}'::jsonb, 1000, 1, 'draft');

  BEGIN
    INSERT INTO app.categories (id, name, slug) VALUES (gen_random_uuid(), 'T005 duplicate', test_slug);
    RAISE EXCEPTION 'T005 expected UNIQUE rejection for categories.slug (23505)';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;

  FOR probe IN
    SELECT *
    FROM (VALUES
      ('missing category', '23503', missing_category_id, 'T005 product', '{}'::jsonb, 1000::bigint, 1, 'draft'),
      ('blank product name', '23514', category_id, '', '{}'::jsonb, 1000::bigint, 1, 'draft'),
      ('array attributes', '23514', category_id, 'T005 product', '[]'::jsonb, 1000::bigint, 1, 'draft'),
      ('negative price', '23514', category_id, 'T005 product', '{}'::jsonb, -1::bigint, 1, 'draft'),
      ('negative stock', '23514', category_id, 'T005 product', '{}'::jsonb, 1000::bigint, -1, 'draft'),
      ('unknown status', '23514', category_id, 'T005 product', '{}'::jsonb, 1000::bigint, 1, 't005-invalid')
    ) AS cases(label, expected_state, category_key, product_name, attributes, price, stock, status)
  LOOP
    BEGIN
      INSERT INTO app.products (shop_id, category_id, name, attributes, price_amount, stock_quantity, status)
      VALUES (fixture_shop, probe.category_key, probe.product_name, probe.attributes, probe.price, probe.stock, probe.status);
      RAISE EXCEPTION 'T005 expected % rejection (%)', probe.label, probe.expected_state;
    EXCEPTION WHEN foreign_key_violation OR check_violation THEN
      GET STACKED DIAGNOSTICS actual_state = RETURNED_SQLSTATE;
      IF actual_state <> probe.expected_state THEN
        RAISE;
      END IF;
    END;
  END LOOP;

  RAISE NOTICE 'T005 PASS: FK, CHECK and UNIQUE rejection verified';
END
$test$;

ROLLBACK;
