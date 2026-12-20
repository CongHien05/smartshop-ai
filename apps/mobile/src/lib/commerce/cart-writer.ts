// ============================================================
// SERIALIZED CART WRITE COORDINATOR (C02 — Add N vs Set N)
// PUT /cart accepts an ABSOLUTE quantity and returns full Cart.
// - Serializes concurrent SKU writes so stale responses never overwrite newer ones
// - Computes Add N from the latest confirmed server snapshot
// - Re-reads GET /cart after uncertain outcomes before adding again
// ============================================================

import type { CartItem } from '../types';
import type { ApiResult } from '../api/http-core';

export interface CartWriteResult {
  ok: boolean;
  items: CartItem[];
  productId: string;
  appliedQuantity: number;
  uncertain?: boolean;
  errorCode?: string;
  errorMessage?: string;
}

export interface CartWriterDeps {
  getCart: () => Promise<ApiResult<{ items: CartItem[] }>>;
  putCart: (productId: string, absoluteQuantity: number) => Promise<ApiResult<{ items: CartItem[] }>>;
  initialItems?: CartItem[];
}

export function createSerializedCartWriter(deps: CartWriterDeps) {
  let confirmedItems: CartItem[] = [...(deps.initialItems ?? [])];
  let needsSyncBeforeAdd = false;
  let queue: Promise<unknown> = Promise.resolve();
  let generation = 0;

  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.then(task, task);
    queue = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  function resetAccount(nextItems: CartItem[] = []) {
    generation += 1;
    confirmedItems = [...nextItems];
    needsSyncBeforeAdd = false;
  }

  function getConfirmedItems(): CartItem[] {
    return confirmedItems;
  }

  async function refreshFromServer(): Promise<ApiResult<{ items: CartItem[] }>> {
    const gen = generation;
    const res = await deps.getCart();
    if (res.ok && gen === generation) {
      confirmedItems = Array.isArray(res.data?.items) ? res.data.items : [];
      needsSyncBeforeAdd = false;
    }
    return res;
  }

  /**
   * "Add N": reads confirmed quantity of productId (syncing via GET /cart if previous write was uncertain)
   * and writes absolute quantity `current + delta`.
   */
  function addDelta(productId: string, delta: number): Promise<CartWriteResult> {
    const gen = generation;
    return enqueue(async () => {
      if (gen !== generation) {
        return {
          ok: false,
          items: confirmedItems,
          productId,
          appliedQuantity: 0,
          errorCode: 'ACCOUNT_CHANGED',
          errorMessage: 'Tài khoản đã thay đổi trong lúc thao tác giỏ hàng.',
        };
      }
      if (needsSyncBeforeAdd) {
        const synced = await refreshFromServer();
        if (!synced.ok) {
          return {
            ok: false,
            items: confirmedItems,
            productId,
            appliedQuantity: 0,
            uncertain: true,
            errorCode: synced.error.code,
            errorMessage: 'Không thể đồng bộ giỏ hàng trước khi cộng thêm. Vui lòng thử lại.',
          };
        }
      }
      const existing = confirmedItems.find((i) => i.product_id === productId)?.quantity ?? 0;
      const targetQty = Math.max(0, existing + Math.floor(delta));
      return executePut(productId, targetQty, gen);
    });
  }

  /**
   * "Set N": writes exact absolute quantity (send 0 to remove).
   */
  function setAbsolute(productId: string, absoluteQuantity: number): Promise<CartWriteResult> {
    const gen = generation;
    return enqueue(async () => {
      if (gen !== generation) {
        return {
          ok: false,
          items: confirmedItems,
          productId,
          appliedQuantity: 0,
          errorCode: 'ACCOUNT_CHANGED',
          errorMessage: 'Tài khoản đã thay đổi trong lúc thao tác giỏ hàng.',
        };
      }
      const targetQty = Math.max(0, Math.floor(absoluteQuantity));
      return executePut(productId, targetQty, gen);
    });
  }

  async function executePut(
    productId: string,
    targetQty: number,
    expectedGen: number
  ): Promise<CartWriteResult> {
    const res = await deps.putCart(productId, targetQty);
    if (expectedGen !== generation) {
      return {
        ok: false,
        items: confirmedItems,
        productId,
        appliedQuantity: 0,
        errorCode: 'ACCOUNT_CHANGED',
        errorMessage: 'Phiên đăng nhập đã thay đổi.',
      };
    }

    if (res.ok) {
      confirmedItems = Array.isArray(res.data?.items) ? res.data.items : confirmedItems;
      needsSyncBeforeAdd = false;
      const actual = confirmedItems.find((i) => i.product_id === productId)?.quantity ?? 0;
      return {
        ok: true,
        items: confirmedItems,
        productId,
        appliedQuantity: actual,
      };
    }

    if (res.status === 0 || res.status >= 500) {
      needsSyncBeforeAdd = true;
    }

    return {
      ok: false,
      items: confirmedItems,
      productId,
      appliedQuantity: confirmedItems.find((i) => i.product_id === productId)?.quantity ?? 0,
      uncertain: res.status === 0 || res.status >= 500,
      errorCode: res.error.code,
      errorMessage: res.error.message,
    };
  }

  return {
    addDelta,
    setAbsolute,
    refreshFromServer,
    resetAccount,
    getConfirmedItems,
  };
}
