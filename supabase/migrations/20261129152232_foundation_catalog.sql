-- Database Design v1.0 §4.4–4.7 và §8.1. Chạy bằng role migration của T004
-- trong một transaction. Với psql, dùng --single-transaction.
SET LOCAL ROLE app_owner;

DO $ownership$
BEGIN
  IF current_user <> 'app_owner' THEN
    RAISE EXCEPTION 'T007 yêu cầu SET LOCAL ROLE app_owner trong transaction' USING ERRCODE = '42501';
  END IF;
END
$ownership$;

-- Luồng duyệt Seller xác định owner_id. FK chỉ kiểm tra hồ sơ tồn tại.
CREATE TABLE app.shops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL UNIQUE REFERENCES app.profiles (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT shops_name_check CHECK (name ~ '[^[:space:]]')
);

CREATE TABLE app.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT categories_name_check CHECK (name ~ '[^[:space:]]'),
  CONSTRAINT categories_slug_check CHECK (slug COLLATE "C" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

CREATE TABLE app.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES app.shops (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  category_id uuid NOT NULL REFERENCES app.categories (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  name text NOT NULL,
  description text,
  attributes jsonb NOT NULL DEFAULT '{}'::jsonb,
  price_amount bigint NOT NULL,
  stock_quantity integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'draft',
  moderation_hidden_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, shop_id),
  CONSTRAINT products_name_check CHECK (name ~ '[^[:space:]]'),
  CONSTRAINT products_attributes_check CHECK (jsonb_typeof(attributes) = 'object'),
  CONSTRAINT products_price_amount_check CHECK (price_amount >= 0),
  CONSTRAINT products_stock_quantity_check CHECK (stock_quantity >= 0),
  CONSTRAINT products_status_check CHECK (status IN ('draft', 'active', 'hidden'))
);

CREATE INDEX products_shop_created_at_idx ON app.products (shop_id, created_at DESC, id DESC);

CREATE TABLE app.product_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES app.products (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  storage_path text NOT NULL UNIQUE,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, position),
  CONSTRAINT product_images_storage_path_check CHECK (storage_path ~ '[^[:space:]]'),
  CONSTRAINT product_images_position_check CHECK (position >= 0)
);

-- Dùng default ACL từ T004. T013 bổ sung policy và grants theo DB §8.
ALTER TABLE app.shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.product_images ENABLE ROW LEVEL SECURITY;

-- Trả về role đăng nhập để CLI ghi migration journal trong cùng transaction.
SET LOCAL ROLE NONE;
