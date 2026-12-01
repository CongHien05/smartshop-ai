// T010. Chạy seed bằng đúng một phiên psql với đích do Backend Lead duyệt.
import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { isAbsolute } from "node:path";
import process from "node:process";

const fixtureNames = ["admin", "buyer_a", "buyer_b", "seller_a", "seller_b"] as const;
const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const nilUuid = "00000000-0000-0000-0000-000000000000";
const identifier = /^[a-z_][a-z0-9_]{0,62}$/;
const sha256Pattern = /^[0-9a-f]{64}$/;

function readObject(path: string, label: string): Record<string, unknown> {
  let value: unknown;
  try {
    value = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    throw new Error(`Không đọc được JSON ${label}.`);
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`JSON ${label} phải là object.`);
  }
  return value as Record<string, unknown>;
}

function readFixtures(path: string): Record<string, string> {
  const values = readObject(path, "fixture");
  if (Object.keys(values).length !== fixtureNames.length) {
    throw new Error("Cần đúng năm bí danh admin, buyer_a, buyer_b, seller_a và seller_b.");
  }
  const ids: Record<string, string> = {};
  for (const name of fixtureNames) {
    const uuid = values[name];
    if (typeof uuid !== "string" || uuid.length !== 36 || !uuidPattern.test(uuid) || uuid === nilUuid) {
      throw new Error(`UUID fixture không hợp lệ cho ${name}.`);
    }
    ids[name] = uuid.toLowerCase();
  }
  if (new Set(Object.values(ids)).size !== fixtureNames.length) {
    throw new Error("Mỗi fixture cần một UUID Auth riêng.");
  }
  return ids;
}

function readTarget(path: string, approvedHash: string) {
  let content: Buffer;
  try {
    content = readFileSync(path);
  } catch {
    throw new Error("Không đọc được manifest đích.");
  }
  if (approvedHash.length !== 64 || !sha256Pattern.test(approvedHash) ||
      createHash("sha256").update(content).digest("hex") !== approvedHash) {
    throw new Error("Không xác minh được SHA-256 của manifest đích đã duyệt.");
  }

  let target: Record<string, unknown>;
  try {
    target = JSON.parse(content.toString("utf8"));
  } catch {
    throw new Error("Manifest đích sai định dạng JSON.");
  }
  if (typeof target !== "object" || target === null || Array.isArray(target)) {
    throw new Error("Manifest đích phải là JSON object.");
  }
  const { mode, database, databaseOid, role, port, systemIdentifier, projectRef, caPath, caSha256 } = target;
  if (typeof database !== "string" || !identifier.test(database) || database.trim() !== database ||
      typeof role !== "string" || !identifier.test(role) || role.trim() !== role ||
      ["app_owner", "app_runtime", "app_writer", "anon", "authenticated", "authenticator", "service_role"].includes(role) ||
      typeof databaseOid !== "number" || !Number.isInteger(databaseOid) || databaseOid < 1 || databaseOid > 4294967295 ||
      typeof port !== "number" || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Manifest đích thiếu database, OID, port hoặc role bootstrap hợp lệ.");
  }

  if (mode === "local" && Object.keys(target).length === 6 && !("projectRef" in target) &&
      typeof systemIdentifier === "string" && /^\d{1,20}$/.test(systemIdentifier) &&
      systemIdentifier.trim() === systemIdentifier) {
    return { connection: { mode, host: "127.0.0.1", database, databaseOid, role, port, systemIdentifier } };
  }
  if (mode === "hosted" && Object.keys(target).length === 8 && !("systemIdentifier" in target) &&
      typeof projectRef === "string" && projectRef.length === 20 && /^[a-z]{20}$/.test(projectRef) && port === 5432) {
    if (typeof caPath !== "string" || !isAbsolute(caPath) || typeof caSha256 !== "string" ||
        !sha256Pattern.test(caSha256)) {
      throw new Error("Hosted cần đường dẫn tuyệt đối và SHA-256 của file CA đã duyệt.");
    }
    let ca: Buffer;
    try {
      ca = readFileSync(caPath);
    } catch {
      throw new Error("Không đọc được file CA đã duyệt.");
    }
    if (createHash("sha256").update(ca).digest("hex") !== caSha256) {
      throw new Error("SHA-256 của file CA không khớp manifest đã duyệt.");
    }
    return { connection: { mode, host: `db.${projectRef}.supabase.co`, database, databaseOid, role, port }, caPath };
  }
  throw new Error("Manifest đích chưa xác minh được theo chế độ local hoặc hosted trực tiếp.");
}

function main(): number {
  const [psql, manifestPath, approvedHash, fixturePath] = process.argv.slice(2);
  if (process.argv.length !== 6 || !isAbsolute(psql)) {
    throw new Error("Cách dùng: node bootstrap.ts <psql tuyệt đối> <manifest.json> <SHA-256 đã duyệt> <fixture.json>");
  }
  const ids = readFixtures(fixturePath);
  const { connection: target, caPath } = readTarget(manifestPath, approvedHash);

  // Loại override libpq, gồm PGHOSTADDR, PGSERVICE, PGOPTIONS và PGPASSWORD.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => {
    const name = key.toUpperCase();
    return name === "PGPASSFILE" ||
      (!name.startsWith("PG") && !["SSL_CERT_DIR", "SSL_CERT_FILE", "OPENSSL_CONF"].includes(name));
  }));
  Object.assign(env, {
    PGCLIENTENCODING: "UTF8",
    PGCONNECT_TIMEOUT: "5",
    PGGSSENCMODE: "disable",
    PGSSLMODE: target.mode === "hosted" ? "verify-full" : "disable",
    PGTARGETSESSIONATTRS: "read-write",
  });
  if (caPath !== undefined) env.PGSSLROOTCERT = caPath;

  const binding = JSON.stringify({ target, ids });
  // Đầu vào đã giới hạn thành định danh, chữ số và UUID. Mã hóa hex để tránh ghép literal SQL thô.
  const hex = Buffer.from(binding, "utf8").toString("hex");
  const session = [
    "BEGIN ISOLATION LEVEL SERIALIZABLE;",
    `SELECT pg_catalog.set_config('smartshop.t010_seed_input', pg_catalog.convert_from(pg_catalog.decode('${hex}', 'hex'), 'UTF8'), true) IS NOT NULL;`,
    readFileSync(new URL("../../seed.sql", import.meta.url), "utf8"),
    "COMMIT;",
  ].join("\n");
  const result = spawnSync(psql, [
    "-X", "--no-password", "--quiet", "--tuples-only", "--no-align",
    "--set=ON_ERROR_STOP=1", "--set=VERBOSITY=terse",
    "--host", target.host, "--port", String(target.port),
    "--dbname", target.database, "--username", target.role, "--file=-",
  ], { env, input: session, encoding: "utf8", windowsHide: true });

  if (result.status !== 0) {
    // Chỉ hiện mã lỗi nội bộ. stderr của libpq/PostgreSQL có thể chứa chi tiết kết nối hoặc dữ liệu.
    const code = result.stderr?.match(/ERROR:\s+(T010_[A-Z_]+)(?:\b|$)/)?.[1];
    if (result.error && "code" in result.error && result.error.code === "ENOENT") {
      throw new Error("Không tìm thấy psql đã chỉ định.");
    }
    throw new Error(code ?? "Seed thất bại hoặc kết quả commit chưa rõ. Kiểm lại phiên và dữ liệu trước khi chạy lại.");
  }
  console.log("T010 seed thành công.");
  return 0;
}

if (import.meta.main) {
  try {
    process.exitCode = main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : "T010 seed thất bại.");
    process.exitCode = 1;
  }
}
