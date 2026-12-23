'use client';

import { useEffect, useState } from 'react';
import { webApi } from './client';
import type { Category, Page, ProductCard, ShopDetail } from '../types';
import { readAllPages } from '../../../../shared/shopping-tools';
import { displayCatalogLabel } from '../../../../shared/defense-catalog';

export function useShoppingCatalog() {
  const [data, setData] = useState<{ products: ProductCard[]; categories: Category[]; shops: Map<string,string> }>();
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function get<T>(path: string): Promise<T> {
      const result = await webApi.request<T>(path, { signal });
      if (!result.ok) throw Error(result.error.message);
      return result.data;
    }
    const path = (name: string, cursor?: string) => `${name}?limit=50${cursor ? '&cursor=' + encodeURIComponent(cursor) : ''}`;
    async function load() {
      try {
        const [products, categories] = await Promise.all([
          readAllPages(cursor => get<Page<ProductCard>>(path('/products',cursor))),
          readAllPages(cursor => get<Page<Category>>(path('/categories',cursor))),
        ]);
        const shopIds = [...new Set(products.map(p => p.shop_id))];
        const shops = await Promise.all(shopIds.map(async id => {
          const result = await get<ShopDetail>(`/shops/${id}?limit=1`);
          return [id, displayCatalogLabel(result.shop.name)] as const;
        }));
        if (!signal.aborted) setData({ products, categories: categories.map(c => ({...c,name:displayCatalogLabel(c.name)})), shops:new Map(shops) });
      } catch (e) { if (!signal.aborted) setError(e instanceof Error ? e.message : 'Không tải được danh mục.'); }
    }
    void load();
    return () => controller.abort();
  }, []);
  return { data, error, loading: !data && !error };
}
