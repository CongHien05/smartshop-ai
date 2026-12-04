// ============================================================
// CROSS-SCREEN CATALOG & VIDEO SYNCHRONIZATION (DEFECT 5)
// Merges Seller in-session mutations (stock, price, visibility,
// drafts, video links) cleanly into Buyer Storefront & Cart.
// ============================================================

import type {
  CartItem,
  CartItemAvailability,
  ProductDetail,
  SellerProduct,
  SellerVideo,
  VideoCard,
} from '../types';

export interface MergedCatalogResult {
  /** Publicly visible products on Storefront / AI / Search (excludes hidden/draft/moderated items). */
  visibleProducts: ProductDetail[];
  /** Full catalog lookup including paused/draft Seller items (with updated price/stock). */
  allProducts: ProductDetail[];
  /** Seller lifecycle map for fast status lookup. */
  sellerById: Map<string, SellerProduct>;
}

/** Merge base catalog products with live Seller Portal mutations. */
export function mergeCatalogProducts(
  baseProducts: ProductDetail[],
  sellerProducts: SellerProduct[]
): MergedCatalogResult {
  const sellerById = new Map<string, SellerProduct>();
  for (const sp of sellerProducts) {
    sellerById.set(sp.id, sp);
  }

  const seen = new Set<string>();
  const allProducts: ProductDetail[] = [];

  for (const base of baseProducts) {
    seen.add(base.id);
    const sp = sellerById.get(base.id);
    if (!sp) {
      allProducts.push(base);
      continue;
    }
    const isActive = sp.status === 'active' && !sp.moderation_hidden;
    allProducts.push({
      ...base,
      name: sp.name,
      price_amount: sp.price_amount,
      description: sp.description,
      thumbnail_url: sp.thumbnail_url ?? base.thumbnail_url,
      in_stock: isActive && sp.stock_quantity > 0,
    });
  }

  // Prepend newly created Seller draft/published products not in base catalog
  const addedProducts: ProductDetail[] = [];
  for (const sp of sellerProducts) {
    if (seen.has(sp.id)) continue;
    const isActive = sp.status === 'active' && !sp.moderation_hidden;
    addedProducts.push({
      id: sp.id,
      shop_id: sp.shop_id,
      category_id: sp.category_id,
      name: sp.name,
      price_amount: sp.price_amount,
      thumbnail_url: sp.thumbnail_url,
      in_stock: isActive && sp.stock_quantity > 0,
      description: sp.description,
      attributes: sp.attributes,
      images: sp.images,
    });
  }

  const mergedAll = [...addedProducts, ...allProducts];
  const visibleProducts = mergedAll.filter((p) => {
    const sp = sellerById.get(p.id);
    if (!sp) return true;
    return sp.status === 'active' && !sp.moderation_hidden;
  });

  return { visibleProducts, allProducts: mergedAll, sellerById };
}

/** Merge base video feed with Seller video visibility & attached product mutations. */
export function mergeCatalogVideos(
  baseVideos: VideoCard[],
  sellerVideos: SellerVideo[]
): VideoCard[] {
  const sellerById = new Map<string, SellerVideo>();
  for (const sv of sellerVideos) {
    sellerById.set(sv.id, sv);
  }

  const out: VideoCard[] = [];
  for (const vid of baseVideos) {
    const sv = sellerById.get(vid.id);
    if (!sv) {
      out.push(vid);
      continue;
    }
    if (!sv.is_public || sv.moderation_hidden || sv.upload_status !== 'ready') {
      continue;
    }
    out.push({
      ...vid,
      caption: sv.caption ?? vid.caption,
      product_ids: [...sv.product_ids],
    });
  }
  return out;
}

/** Synchronize CartItem metadata & availability when Seller changes stock/price/visibility. */
export function syncCartWithCatalog(
  cartItems: CartItem[],
  merged: MergedCatalogResult
): CartItem[] {
  const prodById = new Map<string, ProductDetail>();
  for (const p of merged.allProducts) {
    prodById.set(p.id, p);
  }

  return cartItems.map((item) => {
    const latest = prodById.get(item.product_id);
    if (!latest) {
      return { ...item, availability: 'unavailable' as CartItemAvailability };
    }
    const sp = merged.sellerById.get(item.product_id);
    let availability: CartItemAvailability = 'available';
    if (sp && (sp.status !== 'active' || sp.moderation_hidden)) {
      availability = 'unavailable';
    } else if (!latest.in_stock) {
      availability = 'out_of_stock';
    }
    return {
      ...item,
      availability,
      product: latest,
    };
  });
}
