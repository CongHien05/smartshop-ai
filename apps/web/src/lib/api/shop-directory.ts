'use client';

import { useEffect, useState } from 'react';
import { requestBusiness } from './commerce';
import type { Shop, ShopDetail } from '../types';

const shopCache = new Map<string, Shop>();
const inflightShopRequests = new Map<string, Promise<Shop | null>>();

export function getCachedShop(shopId: string): Shop | undefined {
  return shopCache.get(shopId);
}

export function primeShopCache(shop: Shop): void {
  if (shop?.id && shop?.name) {
    shopCache.set(shop.id, shop);
  }
}

export async function fetchShopInfo(shopId: string): Promise<Shop | null> {
  if (!shopId) return null;
  const cached = shopCache.get(shopId);
  if (cached) return cached;

  const existing = inflightShopRequests.get(shopId);
  if (existing) return existing;

  const req = requestBusiness<ShopDetail>(`/shops/${encodeURIComponent(shopId)}`)
    .then((detail) => {
      if (detail?.shop?.id && detail?.shop?.name) {
        shopCache.set(shopId, detail.shop);
        return detail.shop;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      inflightShopRequests.delete(shopId);
    });

  inflightShopRequests.set(shopId, req);
  return req;
}

export function useShopDirectory(shopIds: readonly string[]): Record<string, Shop> {
  const uniqueKey = [...new Set(shopIds.filter(Boolean))].sort().join(',');
  const [shops, setShops] = useState<Record<string, Shop>>(() => {
    const initial: Record<string, Shop> = {};
    for (const id of shopIds) {
      const hit = shopCache.get(id);
      if (hit) initial[id] = hit;
    }
    return initial;
  });

  useEffect(() => {
    const ids = uniqueKey ? uniqueKey.split(',') : [];
    if (ids.length === 0) return;

    let active = true;
    const missing = ids.filter((id) => !shopCache.has(id));

    const syncFromCache = () => {
      if (!active) return;
      const next: Record<string, Shop> = {};
      for (const id of ids) {
        const hit = shopCache.get(id);
        if (hit) next[id] = hit;
      }
      setShops(next);
    };

    syncFromCache();
    if (missing.length === 0) return;

    void Promise.all(missing.map((id) => fetchShopInfo(id))).then(() => {
      syncFromCache();
    });

    return () => {
      active = false;
    };
  }, [uniqueKey]);

  return shops;
}

export function formatShopFallbackName(shopId: string, resolvedName?: string | null): string {
  if (resolvedName && resolvedName.trim()) return resolvedName.trim();
  if (!shopId) return 'Cửa hàng SmartShop';
  return 'Cửa hàng đối tác';
}
