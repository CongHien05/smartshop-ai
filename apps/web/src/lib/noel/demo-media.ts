// ============================================================
// DEMO PRODUCT STUDIO MEDIA & HERO BANNER RESOLVER (Next.js Web)
// Strictly Demo-only fallback; NEVER used in Real Mode or TrustLens evidence.
// ============================================================

export const NOEL_HERO_BANNER_SRC = '/noel/noel.webp';

const DEMO_PRODUCT_PHOTO_MAP: Record<string, string> = {
  'prod-01': '/noel/products/prod-01.webp',
  'prod-02': '/noel/products/prod-02.webp',
  'prod-03': '/noel/products/prod-03.webp',
  'prod-04': '/noel/products/prod-04.webp',
  'prod-05': '/noel/products/prod-05.webp',
  'prod-06': '/noel/products/prod-06.webp',
  'prod-07': '/noel/products/prod-07.webp',
  'prod-08': '/noel/products/prod-08.webp',
  'prod-09': '/noel/products/prod-09.webp',
  'prod-10': '/noel/products/prod-10.webp',
  'prod-11': '/noel/products/prod-11.webp',
  'prod-12': '/noel/products/prod-12.webp',
};

export function resolveWebProductImage(params: {
  productId: string;
  imageUrl?: string | null;
  isDemoMode: boolean;
  allowDemoIllustration?: boolean;
}): { src: string | null; isDemoIllustration: boolean } {
  const realUrl = params.imageUrl?.trim();
  if (realUrl && /^https?:\/\//i.test(realUrl)) {
    return { src: realUrl, isDemoIllustration: false };
  }
  if (params.isDemoMode && params.allowDemoIllustration !== false) {
    const localSrc = DEMO_PRODUCT_PHOTO_MAP[params.productId];
    if (localSrc) {
      return { src: localSrc, isDemoIllustration: true };
    }
  }
  return { src: null, isDemoIllustration: false };
}
