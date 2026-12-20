// ============================================================
// STATIC METRO ASSET MAP FOR CHRISTMAS BANNER & DEMO PRODUCT IMAGES
// - Bundled locally inside apps/mobile/assets/noel/ (never imports from .agents/)
// - Used ONLY in Demo mode when valid product.image_url is absent
// - Real mode returns null for missing image_url (neutral placeholder, never AI illustration)
// ============================================================

import type { ImageSourcePropType } from 'react-native';

export const NOEL_HERO_ASSET: ImageSourcePropType = require('../../../assets/noel/noel.webp');

const DEMO_PRODUCT_IMAGE_MAP: Record<string, ImageSourcePropType> = {
  'prod-01': require('../../../assets/noel/products/prod-01.webp'),
  'prod-02': require('../../../assets/noel/products/prod-02.webp'),
  'prod-03': require('../../../assets/noel/products/prod-03.webp'),
  'prod-04': require('../../../assets/noel/products/prod-04.webp'),
  'prod-05': require('../../../assets/noel/products/prod-05.webp'),
  'prod-06': require('../../../assets/noel/products/prod-06.webp'),
  'prod-07': require('../../../assets/noel/products/prod-07.webp'),
  'prod-08': require('../../../assets/noel/products/prod-08.webp'),
  'prod-09': require('../../../assets/noel/products/prod-09.webp'),
  'prod-10': require('../../../assets/noel/products/prod-10.webp'),
  'prod-11': require('../../../assets/noel/products/prod-11.webp'),
  'prod-12': require('../../../assets/noel/products/prod-12.webp'),
};

export function resolveProductImageSource(params: {
  productId: string;
  imageUrl?: string | null;
  isDemoMode?: boolean;
}): { source: ImageSourcePropType | null; isDemoIllustration: boolean } {
  const trimmed = params.imageUrl?.trim() ?? '';
  if (trimmed && /^https?:\/\//i.test(trimmed)) {
    return { source: { uri: trimmed }, isDemoIllustration: false };
  }
  const demo = params.isDemoMode !== false;
  if (demo && DEMO_PRODUCT_IMAGE_MAP[params.productId]) {
    return { source: DEMO_PRODUCT_IMAGE_MAP[params.productId], isDemoIllustration: true };
  }
  return { source: null, isDemoIllustration: false };
}

export const NOEL_FONT_ASSETS = {
  Inter_400Regular: require('../../../assets/fonts/Inter_400Regular.ttf'),
  Inter_700Bold: require('../../../assets/fonts/Inter_700Bold.ttf'),
  Lora_400Regular: require('../../../assets/fonts/Lora_400Regular.ttf'),
  Lora_400Regular_Italic: require('../../../assets/fonts/Lora_400Regular_Italic.ttf'),
};
