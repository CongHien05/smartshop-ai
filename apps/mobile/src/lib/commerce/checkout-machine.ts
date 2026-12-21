// ============================================================
// STAGE 3: CHECKOUT STATE MACHINE & IDEMPOTENCY PERSISTENCE
// Strict API Design v1.0 compliance:
// - States: review -> submitting -> processing_unknown -> succeeded | failed
// - Canonical payload digest prevents key reuse across mutated cart/address
// - Scopes pending attempts per (mode, accountId) to prevent cross-account leak
// - Masks full Idempotency-Key in UI strings
// ============================================================

import type { CartItem, PaymentMethod } from '../types';
import type { CheckoutConfirmRequest } from '../api/endpoints';

export type CheckoutMachineState =
  | 'review'
  | 'submitting'
  | 'processing_unknown'
  | 'succeeded'
  | 'failed';

export type CheckoutFailureAction =
  | 'retry_same_key'
  | 'refresh_quote'
  | 'refresh_key'
  | 'adjust_cart'
  | 'none';

export interface PendingCheckoutAttempt {
  request?: CheckoutConfirmRequest;
  ownerScope: string;
  shopId: string;
  payloadDigest: string;
  idempotencyKey: string;
  quoteVersion: number;
  state: CheckoutMachineState;
  lastHttpStatus: number | null;
  lastErrorCode: string | null;
  retryAfterSeconds: number | null;
  orderId: string | null;
  errorTitle: string | null;
  errorDetail: string | null;
  failureAction: CheckoutFailureAction;
  updatedAtMs: number;
}

export interface CheckoutHttpOutcomeInput {
  ok: boolean;
  status: number;
  orderId?: string;
  errorCode?: string;
  errorMessage?: string;
  retryAfterSeconds?: number | null;
}

export const CHECKOUT_ATTEMPT_STORAGE_PREFIX = 'smartshop_pending_checkout_v1_';

export function buildCheckoutOwnerScope(
  mode: 'demo' | 'real',
  accountId: string | null | undefined
): string {
  const cleanId = accountId?.trim() || 'guest';
  return `${mode}:${cleanId}`;
}

export function maskIdempotencyKey(key: string): string {
  const clean = key.trim();
  if (!clean) return 'chưa khởi tạo';
  if (clean.length <= 12) return `${clean.slice(0, 4)}…`;
  return `${clean.slice(0, 8)}…${clean.slice(-4)}`;
}

/**
 * Computes a deterministic canonical digest over shop, sorted line items (id+qty+price),
 * address, payment method, and quote version.
 */
export function createCanonicalCheckoutDigest(params: {
  shopId: string;
  items: Pick<CartItem, 'id' | 'product_id' | 'quantity' | 'product'>[];
  addressId: string;
  paymentMethod: PaymentMethod;
  quoteVersion: number;
}): string {
  const normalizedLines = [...params.items]
    .map((item) => ({
      cartItemId: item.id,
      productId: item.product_id,
      quantity: item.quantity,
      unitPrice: item.product?.price_amount ?? '0',
    }))
    .sort((a, b) => a.productId.localeCompare(b.productId));

  const canonical = JSON.stringify({
    shopId: params.shopId,
    addressId: params.addressId,
    paymentMethod: params.paymentMethod,
    quoteVersion: params.quoteVersion,
    lines: normalizedLines,
  });

  // Deterministic 32-bit FNV-1a digest encoded in base36 (no RN native deps)
  let hash = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i += 1) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `chk-${params.shopId}-q${params.quoteVersion}-${(hash >>> 0).toString(36)}`;
}

export function beginCheckoutAttempt(params: {
  currentAttempt: PendingCheckoutAttempt | null;
  ownerScope: string;
  shopId: string;
  payloadDigest: string;
  quoteVersion: number;
  nowMs?: number;
  idempotencyFactory: () => string;
}):
  | {
      allowed: true;
      reusedKey: boolean;
      attempt: PendingCheckoutAttempt;
    }
  | {
      allowed: false;
      reason: 'IN_FLIGHT_SUBMITTING' | 'PAYLOAD_MUTATED_UNDER_PENDING_ATTEMPT';
      message: string;
    } {
  const now = params.nowMs ?? Date.now();
  const prev = params.currentAttempt;

  if (prev && prev.ownerScope === params.ownerScope && prev.shopId === params.shopId) {
    if (prev.state === 'submitting') {
      return {
        allowed: false,
        reason: 'IN_FLIGHT_SUBMITTING',
        message: 'Giao dịch đang được gửi, vui lòng chờ để tránh đặt trùng đơn.',
      };
    }

    if (prev.state === 'processing_unknown') {
      if (prev.payloadDigest !== params.payloadDigest) {
        return {
          allowed: false,
          reason: 'PAYLOAD_MUTATED_UNDER_PENDING_ATTEMPT',
          message:
            'Đang có giao dịch chưa rõ kết quả với thông tin cũ. Hãy thử lại đúng giao dịch cũ hoặc Làm mới báo giá trước khi đổi đơn.',
        };
      }
      return {
        allowed: true,
        reusedKey: true,
        attempt: {
          ...prev,
          state: 'submitting',
          updatedAtMs: now,
        },
      };
    }

    // If previous attempt failed with IDEMPOTENCY_CONFLICT or KEY_EXPIRED, force fresh key
    const mustRotateKey =
      prev.failureAction === 'refresh_key' ||
      prev.failureAction === 'refresh_quote' ||
      prev.state === 'succeeded' ||
      prev.payloadDigest !== params.payloadDigest;

    return {
      allowed: true,
      reusedKey: !mustRotateKey,
      attempt: {
        ownerScope: params.ownerScope,
        shopId: params.shopId,
        payloadDigest: params.payloadDigest,
        idempotencyKey: mustRotateKey ? params.idempotencyFactory() : prev.idempotencyKey,
        quoteVersion: params.quoteVersion,
        state: 'submitting',
        lastHttpStatus: null,
        lastErrorCode: null,
        retryAfterSeconds: null,
        orderId: null,
        errorTitle: null,
        errorDetail: null,
        failureAction: 'none',
        updatedAtMs: now,
      },
    };
  }

  return {
    allowed: true,
    reusedKey: false,
    attempt: {
      ownerScope: params.ownerScope,
      shopId: params.shopId,
      payloadDigest: params.payloadDigest,
      idempotencyKey: params.idempotencyFactory(),
      quoteVersion: params.quoteVersion,
      state: 'submitting',
      lastHttpStatus: null,
      lastErrorCode: null,
      retryAfterSeconds: null,
      orderId: null,
      errorTitle: null,
      errorDetail: null,
      failureAction: 'none',
      updatedAtMs: now,
    },
  };
}

export function resolveCheckoutOutcome(
  attempt: PendingCheckoutAttempt,
  outcome: CheckoutHttpOutcomeInput,
  nowMs?: number
): PendingCheckoutAttempt {
  const now = nowMs ?? Date.now();
  const maskedKey = maskIdempotencyKey(attempt.idempotencyKey);

  if (outcome.ok && (outcome.status === 200 || outcome.status === 201)) {
    return {
      ...attempt,
      state: 'succeeded',
      lastHttpStatus: outcome.status,
      lastErrorCode: null,
      retryAfterSeconds: null,
      orderId: outcome.orderId ?? null,
      errorTitle: null,
      errorDetail: null,
      failureAction: 'none',
      updatedAtMs: now,
    };
  }

  if (outcome.status === 202) {
    const waitSec = outcome.retryAfterSeconds ?? 2;
    return {
      ...attempt,
      state: 'processing_unknown',
      lastHttpStatus: 202,
      lastErrorCode: outcome.errorCode ?? 'PROCESSING',
      retryAfterSeconds: waitSec,
      errorTitle: '202 Processing — Đang xử lý giao dịch',
      errorDetail: `Giữ nguyên mã giao dịch (${maskedKey}) và tải trọng cũ để thử lại sau ${waitSec} giây (chống tạo trùng đơn).`,
      failureAction: 'retry_same_key',
      updatedAtMs: now,
    };
  }

  if (
    outcome.status === 503 ||
    outcome.status === 0 ||
    outcome.errorCode === 'CHECKOUT_OUTCOME_UNKNOWN' ||
    outcome.errorCode === 'TIMEOUT' ||
    outcome.errorCode === 'NETWORK_UNAVAILABLE'
  ) {
    return {
      ...attempt,
      state: 'processing_unknown',
      lastHttpStatus: outcome.status,
      lastErrorCode: outcome.errorCode ?? 'CHECKOUT_OUTCOME_UNKNOWN',
      retryAfterSeconds: outcome.retryAfterSeconds ?? 3,
      errorTitle: '503 / Gián đoạn mạng — Chưa rõ kết quả giao dịch',
      errorDetail:
        outcome.errorMessage ||
        `Không thể xác nhận máy chủ đã tạo đơn hay chưa. Cần bấm Thử lại với đúng mã ${maskedKey} và không sửa giỏ hàng/địa chỉ.`,
      failureAction: 'retry_same_key',
      updatedAtMs: now,
    };
  }

  if (outcome.status === 410 || outcome.errorCode === 'IDEMPOTENCY_KEY_EXPIRED') {
    return {
      ...attempt,
      state: 'failed',
      lastHttpStatus: 410,
      lastErrorCode: 'IDEMPOTENCY_KEY_EXPIRED',
      retryAfterSeconds: null,
      errorTitle: '410 Key Expired — Mã giao dịch đã hết hạn',
      errorDetail: 'Phiên chờ idempotency đã hết hạn trên Backend. Vui lòng tạo báo giá và mã giao dịch mới.',
      failureAction: 'refresh_key',
      updatedAtMs: now,
    };
  }

  if (outcome.status === 409) {
    const code = outcome.errorCode ?? 'CONFLICT';
    if (code === 'IDEMPOTENCY_CONFLICT') {
      return {
        ...attempt,
        state: 'failed',
        lastHttpStatus: 409,
        lastErrorCode: code,
        retryAfterSeconds: null,
        errorTitle: '409 IDEMPOTENCY_CONFLICT — Tải trọng giao dịch thay đổi',
        errorDetail: 'Mã giao dịch cũ đã gắn với thông tin đơn khác. Vui lòng làm mới báo giá để tiếp tục.',
        failureAction: 'refresh_key',
        updatedAtMs: now,
      };
    }
    if (code === 'INSUFFICIENT_STOCK') {
      return {
        ...attempt,
        state: 'failed',
        lastHttpStatus: 409,
        lastErrorCode: code,
        retryAfterSeconds: null,
        errorTitle: '409 INSUFFICIENT_STOCK — Không đủ tồn kho',
        errorDetail:
          outcome.errorMessage ||
          'Số lượng tồn kho trên Backend không còn đủ. Vui lòng quay lại giỏ hàng để điều chỉnh.',
        failureAction: 'adjust_cart',
        updatedAtMs: now,
      };
    }
    if (code === 'PRICE_CHANGED') {
      return {
        ...attempt,
        state: 'failed',
        lastHttpStatus: 409,
        lastErrorCode: code,
        retryAfterSeconds: null,
        errorTitle: '409 PRICE_CHANGED — Giá sản phẩm đã cập nhật',
        errorDetail: 'Giá Backend đã thay đổi so với lúc mở trang. Vui lòng lấy báo giá mới trước khi đặt đơn.',
        failureAction: 'refresh_quote',
        updatedAtMs: now,
      };
    }
    return {
      ...attempt,
      state: 'failed',
      lastHttpStatus: 409,
      lastErrorCode: code,
      retryAfterSeconds: null,
      errorTitle: '409 QUOTE_EXPIRED — Báo giá đã hết hạn',
      errorDetail: 'Báo giá checkout hết hạn (5 phút). Vui lòng bấm Lấy báo giá mới trước khi xác nhận.',
      failureAction: 'refresh_quote',
      updatedAtMs: now,
    };
  }

  return {
    ...attempt,
    state: 'failed',
    lastHttpStatus: outcome.status,
    lastErrorCode: outcome.errorCode ?? 'CHECKOUT_FAILED',
    retryAfterSeconds: null,
    errorTitle: 'Không thể hoàn tất đơn hàng',
    errorDetail: outcome.errorMessage ?? 'Đã xảy ra lỗi khi xử lý thanh toán.',
    failureAction: 'refresh_quote',
    updatedAtMs: now,
  };
}

export interface KeyValueStorageAdapter {
  save: (key: string, value: string) => Promise<void>;
  get: (key: string) => Promise<string | null>;
  remove: (key: string) => Promise<void>;
}

function getPendingStorageKey(ownerScope: string, shopId: string): string {
  // SecureStore accepts dots but rejects the colon that separates mode from account ID.
  return `${CHECKOUT_ATTEMPT_STORAGE_PREFIX}${ownerScope.replace(':', '.')}_${shopId}`;
}

export async function persistPendingCheckoutAttempt(
  storage: KeyValueStorageAdapter,
  attempt: PendingCheckoutAttempt
): Promise<void> {
  await storage.save(getPendingStorageKey(attempt.ownerScope, attempt.shopId), JSON.stringify(attempt));
}

export async function loadPendingCheckoutAttempt(
  storage: KeyValueStorageAdapter,
  ownerScope: string,
  shopId: string
): Promise<PendingCheckoutAttempt | null> {
  const raw = await storage.get(getPendingStorageKey(ownerScope, shopId));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as PendingCheckoutAttempt;
    if (
      parsed &&
      parsed.ownerScope === ownerScope &&
      parsed.shopId === shopId &&
      typeof parsed.idempotencyKey === 'string'
    ) {
      // If the app crashed mid-submitting, recover as processing_unknown so retry preserves key
      return parsed.state === 'submitting'
        ? {
            ...parsed,
            state: 'processing_unknown',
            errorTitle: 'Phiên đặt đơn trước bị gián đoạn',
            errorDetail: `Khôi phục trạng thái chưa rõ kết quả cho mã ${maskIdempotencyKey(parsed.idempotencyKey)}. Vui lòng bấm Thử lại hoặc Làm mới báo giá.`,
            failureAction: 'retry_same_key',
          }
        : parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export async function clearPendingCheckoutAttempt(
  storage: KeyValueStorageAdapter,
  ownerScope: string,
  shopId: string
): Promise<void> {
  await storage.remove(getPendingStorageKey(ownerScope, shopId));
}
