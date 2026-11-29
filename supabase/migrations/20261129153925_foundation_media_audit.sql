-- Database Design v1.0 §4.14–4.16, §7 và §8. Chạy bằng role migration của T004
-- trong một transaction. Với psql, dùng --single-transaction.
SET LOCAL ROLE app_owner;

DO $ownership$
BEGIN
  IF current_user <> 'app_owner' THEN
    RAISE EXCEPTION 'T009 yêu cầu SET LOCAL ROLE app_owner trong transaction' USING ERRCODE = '42501';
  END IF;
END
$ownership$;

CREATE TABLE app.videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES app.shops (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  storage_path text NOT NULL UNIQUE,
  caption text,
  upload_status text NOT NULL DEFAULT 'pending',
  upload_expires_at timestamptz NOT NULL,
  size_bytes bigint,
  duration_ms integer,
  content_type text,
  is_public boolean NOT NULL DEFAULT false,
  published_at timestamptz,
  moderation_hidden_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, shop_id),
  CONSTRAINT videos_storage_path_check CHECK (storage_path ~ '[^[:space:]]'),
  CONSTRAINT videos_upload_status_check CHECK (upload_status IN ('pending', 'ready', 'rejected')),
  CONSTRAINT videos_size_bytes_check CHECK (size_bytes > 0),
  CONSTRAINT videos_duration_ms_check CHECK (duration_ms > 0),
  -- Backend xác minh đối tượng, MIME và giới hạn nội dung theo cấu hình.
  CONSTRAINT videos_ready_metadata_check CHECK (
    upload_status <> 'ready'
    OR (size_bytes IS NOT NULL AND duration_ms IS NOT NULL
        AND content_type IS NOT NULL AND content_type ~ '[^[:space:]]')
  ),
  CONSTRAINT videos_public_state_check CHECK (
    NOT is_public OR (upload_status = 'ready' AND published_at IS NOT NULL AND deleted_at IS NULL)
  )
);

CREATE INDEX videos_shop_created_at_idx ON app.videos (shop_id, created_at DESC, id DESC);
CREATE INDEX videos_feed_idx ON app.videos (published_at DESC, id DESC)
  WHERE upload_status = 'ready' AND is_public AND moderation_hidden_at IS NULL AND deleted_at IS NULL;

CREATE TABLE app.video_products (
  video_id uuid NOT NULL,
  product_id uuid NOT NULL,
  shop_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (video_id, product_id),
  CONSTRAINT video_products_video_shop_fkey FOREIGN KEY (video_id, shop_id)
    REFERENCES app.videos (id, shop_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT video_products_product_shop_fkey FOREIGN KEY (product_id, shop_id)
    REFERENCES app.products (id, shop_id) ON UPDATE RESTRICT ON DELETE RESTRICT
);

CREATE INDEX video_products_product_shop_idx ON app.video_products (product_id, shop_id);

-- DB §4.16 lưu dấu vết có cấu trúc. Luồng Admin xác minh actor và target_id.
CREATE TABLE app.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL REFERENCES app.profiles (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id uuid NOT NULL,
  request_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT audit_logs_action_target_check CHECK (
    (action IN ('approve_seller', 'reject_seller') AND target_type = 'seller_application')
    OR (action = 'hide_content' AND target_type IN ('product', 'video'))
  )
);

CREATE INDEX audit_logs_target_created_at_idx ON app.audit_logs (target_type, target_id, created_at DESC);

-- Dùng default ACL từ T004. T013 bổ sung policy và grants theo DB §8.
ALTER TABLE app.videos ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.video_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.audit_logs ENABLE ROW LEVEL SECURITY;

-- Trả về role đăng nhập để CLI ghi migration journal trong cùng transaction.
SET LOCAL ROLE NONE;
