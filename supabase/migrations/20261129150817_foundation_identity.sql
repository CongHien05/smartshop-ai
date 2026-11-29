-- Database Design v1.0 §4.1–4.3 và §8.1. Chạy cả file trong một transaction
-- bằng tài khoản migration của T004. Với psql, dùng --single-transaction.
DO $migration$
BEGIN
  IF current_user <> session_user THEN
    RAISE EXCEPTION 'T006 yêu cầu bắt đầu bằng role đăng nhập của migration' USING ERRCODE = '42501';
  END IF;
END
$migration$;

SET LOCAL ROLE app_owner;

DO $ownership$
BEGIN
  IF current_user <> 'app_owner' THEN
    RAISE EXCEPTION 'T006 yêu cầu SET LOCAL ROLE app_owner trong transaction' USING ERRCODE = '42501';
  END IF;
END
$ownership$;

CREATE TABLE app.profiles (
  id uuid PRIMARY KEY,
  display_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profiles_display_name_check CHECK (display_name ~ '[^[:space:]]')
);

CREATE TABLE app.user_roles (
  user_id uuid NOT NULL REFERENCES app.profiles (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  role text NOT NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role),
  CONSTRAINT user_roles_role_check CHECK (role IN ('customer', 'seller', 'admin'))
);

CREATE TABLE app.seller_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES app.profiles (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'pending',
  reviewed_by uuid REFERENCES app.profiles (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT seller_applications_status_check CHECK (status IN ('pending', 'approved', 'rejected')),
  CONSTRAINT seller_applications_review_fields_check CHECK (
    (status = 'pending' AND reviewed_by IS NULL AND reviewed_at IS NULL)
    OR (status <> 'pending' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)
  )
);

CREATE UNIQUE INDEX seller_applications_one_pending_per_customer_idx
  ON app.seller_applications (customer_id) WHERE status = 'pending';
CREATE INDEX seller_applications_queue_idx
  ON app.seller_applications (status, created_at, id);
CREATE INDEX seller_applications_customer_history_idx
  ON app.seller_applications (customer_id, created_at DESC, id DESC);

-- Dùng default ACL từ T004. T013 bổ sung policy và grants theo DB §8.
ALTER TABLE app.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.seller_applications ENABLE ROW LEVEL SECURITY;

-- Role migration kế thừa ownership qua membership của T004 và dùng quyền
-- USAGE trên auth, REFERENCES trên auth.users(id) đã có. Giữ nguyên ACL Auth.
SET LOCAL ROLE NONE;

ALTER TABLE app.profiles
  ADD CONSTRAINT profiles_id_fkey
  FOREIGN KEY (id) REFERENCES auth.users (id) ON UPDATE RESTRICT ON DELETE RESTRICT;
