// ============================================================
// STAGE 3: CHECKOUT STATE MACHINE & IDEMPOTENCY PERSISTENCE
// Strict API Design v1.0 compliance:
// - States: review -> submitting -> processing_unknown -> succeeded | failed
// - Canonical payload digest prevents key reuse across mutated cart/address
// - Scopes pending attempts per (mode, accountId) to prevent cross-account leak
// - Masks full Idempotency-Key in UI strings
// ============================================================

import type { CartItem, PaymentMethod } from '../types';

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
  | 'check_orders'
  | 'reauth_same_account'
  | 'none';

export const CHECKOUT_BACKOFF_SCHEDULE_MS = [2000, 4000, 8000] as const;
export const MAX_AUTO_CHECKOUT_RETRIES = 3;

export interface CheckoutQuoteSnapshot {
  shopId: string;
  cartItemIds: string[];
  addressId: string;
  paymentMethod: PaymentMethod;
  items: {
    cart_item_id: string;
    product_name: string;
    quantity: number;
    unit_price: string;
  }[];
  totalAmount: string;
  currency: string;
  quoteToken: string;
  expiresAtIso: string;
  payloadDigest: string;
}

export function isQuoteValidForPayload(
  quote: CheckoutQuoteSnapshot | null,
  payloadDigest: string,
  nowMs = Date.now()
): boolean {
  if (!quote) return false;
  if (quote.payloadDigest !== payloadDigest) return false;
  const expMs = Date.parse(quote.expiresAtIso);
  return Number.isFinite(expMs) && expMs > nowMs;
}

/**
 * Computes exact wait before next checkout reconciliation retry.
 * Honors server `Retry-After` seconds strictly; falls back to repo backoff 2s / 4s / 8s.
 */
export function computeCheckoutRetryDelayMs(
  retryAfterSeconds: number | null | undefined,
  retryIndex: number
): number {
  if (typeof retryAfterSeconds === 'number' && Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
    return Math.ceil(retryAfterSeconds * 1000);
  }
  const idx = Math.max(0, Math.min(CHECKOUT_BACKOFF_SCHEDULE_MS.length - 1, retryIndex));
  return CHECKOUT_BACKOFF_SCHEDULE_MS[idx];
}

export interface PendingCheckoutAttempt {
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

    // If previous attempt failed with IDEMPOTENCY_CONFLICT, KEY_EXPIRED or quote invalidation, force fresh key
    const mustRotateKey =
      prev.failureAction === 'refresh_key' ||
      prev.failureAction === 'refresh_quote' ||
      prev.failureAction === 'check_orders' ||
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

  if (outcome.status === 202 || outcome.status === 429) {
    const waitSec = outcome.retryAfterSeconds ?? 2;
    return {
      ...attempt,
      state: 'processing_unknown',
      lastHttpStatus: outcome.status,
      lastErrorCode: outcome.errorCode ?? (outcome.status === 429 ? 'RATE_LIMITED' : 'PROCESSING'),
      retryAfterSeconds: waitSec,
      errorTitle:
        outcome.status === 429
          ? '429 Rate Limited — Tạm chờ đối soát'
          : '202 Processing — Đang xử lý giao dịch',
      errorDetail: `Giữ nguyên mã giao dịch (${maskedKey}) và tải trọng cũ để đối soát sau ${waitSec} giây (chống tạo trùng đơn).`,
      failureAction: 'retry_same_key',
      updatedAtMs: now,
    };
  }

  if (outcome.status === 401 || outcome.errorCode === 'UNAUTHENTICATED') {
    return {
      ...attempt,
      state: 'processing_unknown',
      lastHttpStatus: 401,
      lastErrorCode: 'UNAUTHENTICATED',
      retryAfterSeconds: null,
      errorTitle: '401 Phiên đăng nhập hết hạn',
      errorDetail:
        'Vui lòng đăng nhập lại bằng ĐÚNG tài khoản đã đặt đơn để tiếp tục đối soát giao dịch này.',
      failureAction: 'reauth_same_account',
      updatedAtMs: now,
    };
  }

  if (
    outcome.status === 503 ||
    outcome.status === 0 ||
    outcome.errorCode === 'CHECKOUT_OUTCOME_UNKNOWN' ||
    outcome.errorCode === 'TIMEOUT' ||
    outcome.errorCode === 'NETWORK_UNAVAILABLE' ||
    outcome.errorCode === 'INVALID_RESPONSE'
  ) {
    return {
      ...attempt,
      state: 'processing_unknown',
      lastHttpStatus: outcome.status,
      lastErrorCode: outcome.errorCode ?? 'CHECKOUT_OUTCOME_UNKNOWN',
      retryAfterSeconds: outcome.retryAfterSeconds ?? null,
      errorTitle: 'Chưa xác định kết quả đặt hàng',
      errorDetail:
        outcome.errorMessage ||
        `Không thể xác nhận máy chủ đã tạo đơn hay chưa. Giữ nguyên mã ${maskedKey} và tải trọng cũ để đối soát lại hoặc kiểm tra Lịch sử đơn.`,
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
      errorTitle: '410 Key Expired — Hết cửa sổ đối soát giao dịch',
      errorDetail:
        'Phiên đối soát đã hết hạn trên Backend. Vui lòng mở Lịch sử đơn kiểm tra trước khi xác nhận đặt đơn mới.',
      failureAction: 'check_orders',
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
        errorTitle: '409 IDEMPOTENCY_CONFLICT — Tải trọng giao dịch khác bản gốc',
        errorDetail:
          'Dừng gửi tự động. Hãy đối soát bản gốc hoặc mở Lịch sử đơn để kiểm tra, không tạo khóa mới đè lên giao dịch đang xung đột.',
        failureAction: 'check_orders',
        updatedAtMs: now,
      };
    }
    if (code === 'INSUFFICIENT_STOCK' || code === 'STOCK_CHANGED') {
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
    if (code === 'PRICE_CHANGED' || code === 'CART_CHANGED') {
      return {
        ...attempt,
        state: 'failed',
        lastHttpStatus: 409,
        lastErrorCode: code,
        retryAfterSeconds: null,
        errorTitle:
          code === 'CART_CHANGED'
            ? '409 CART_CHANGED — Giỏ hàng đã thay đổi'
            : '409 PRICE_CHANGED — Giá sản phẩm đã cập nhật',
        errorDetail:
          'Giá hoặc số lượng trên máy chủ đã thay đổi. Vui lòng tải lại báo giá mới và xác nhận lại.',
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
  return `${CHECKOUT_ATTEMPT_STORAGE_PREFIX}${ownerScope}_${shopId}`;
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

export interface CheckoutConfirmCallResult {
  ok: boolean;
  status: number;
  state?: 'succeeded' | 'processing';
  orderId?: string;
  errorCode?: string;
  errorMessage?: string;
  retryAfterSec?: number | null;
}

/**
 * Pure deterministic checkout confirmation coordinator (API Design v1.0 Section 7.1 + C03/C04/C05):
 * - Reuses the EXACT idempotencyKey and payload (including quote_token) across retries
 * - Honors `Retry-After` strictly (or 2s / 4s / 8s backoff, max 3 automatic retries)
 * - Stops immediately if unmounted/aborted or account/ownerScope changes mid-flight
 */
export async function runCheckoutConfirmationLoop(params: {
  attempt: PendingCheckoutAttempt;
  expectedOwnerScope: string;
  getCurrentOwnerScope: () => string;
  confirmCall: (idempotencyKey: string, retryIndex: number) => Promise<CheckoutConfirmCallResult>;
  sleep: (ms: number) => Promise<void>;
  maxAutoRetries?: number;
  isCancelled?: () => boolean;
  onAttemptUpdate?: (next: PendingCheckoutAttempt) => void;
}): Promise<{
  finalAttempt: PendingCheckoutAttempt;
  attemptsExecuted: number;
  waitedDelaysMs: number[];
  abortedOrAccountChanged: boolean;
}> {
  const maxRetries = params.maxAutoRetries ?? MAX_AUTO_CHECKOUT_RETRIES;
  let current = params.attempt;
  let attemptsExecuted = 0;
  const waitedDelaysMs: number[] = [];

  for (let retryIdx = 0; retryIdx <= maxRetries; retryIdx += 1) {
    if (params.isCancelled?.() || params.getCurrentOwnerScope() !== params.expectedOwnerScope) {
      return {
        finalAttempt: current,
        attemptsExecuted,
        waitedDelaysMs,
        abortedOrAccountChanged: true,
      };
    }

    attemptsExecuted += 1;
    const res = await params.confirmCall(current.idempotencyKey, retryIdx);

    if (params.isCancelled?.() || params.getCurrentOwnerScope() !== params.expectedOwnerScope) {
      return {
        finalAttempt: current,
        attemptsExecuted,
        waitedDelaysMs,
        abortedOrAccountChanged: true,
      };
    }

    const isSucceeded = res.ok && res.status === 200 && res.state === 'succeeded' && Boolean(res.orderId);
    const isCreated = res.ok && res.status === 201 && Boolean(res.orderId);
    const isProcessing202 = res.status === 202 || (res.ok && res.state === 'processing');

    const next = resolveCheckoutOutcome(current, {
      ok: isSucceeded || isCreated,
      status: isProcessing202 ? 202 : res.status,
      orderId: res.orderId,
      errorCode: res.errorCode ?? (isProcessing202 ? 'PROCESSING' : undefined),
      errorMessage: res.errorMessage,
      retryAfterSeconds: res.retryAfterSec ?? null,
    });
    current = next;
    params.onAttemptUpdate?.(next);

    if (next.state === 'succeeded' || next.state === 'failed') {
      return {
        finalAttempt: next,
        attemptsExecuted,
        waitedDelaysMs,
        abortedOrAccountChanged: false,
      };
    }

    if (next.failureAction !== 'retry_same_key' || retryIdx >= maxRetries) {
      return {
        finalAttempt: next,
        attemptsExecuted,
        waitedDelaysMs,
        abortedOrAccountChanged: false,
      };
    }

    const waitMs = computeCheckoutRetryDelayMs(next.retryAfterSeconds, retryIdx);
    waitedDelaysMs.push(waitMs);
    await params.sleep(waitMs);
  }

  return {
    finalAttempt: current,
    attemptsExecuted,
    waitedDelaysMs,
    abortedOrAccountChanged: false,
  };
}
