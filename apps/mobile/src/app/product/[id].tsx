import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { isRealModeConfigured, mobileApi } from '@/lib/api/client';
import { getProductEvidenceBreakdown } from '@/lib/evidence/evidence-repository';
import { useAppStore } from '@/features/store/app-store';
import { formatMobileShopFallback } from '@/lib/commerce/v8-helpers';
import { formatVND, formatTimestampMmSs } from '@/lib/utils';
import {
  AppButton,
  StatusBadge,
  EmptyStateView,
  ProductVisual,
  HeaderCartButton,
  getProductVisualSpec,
} from '@/components/ui/MobileUI';
import type { ProductDetail, TrustLensClaim } from '@/lib/types';
import { ProductReviews } from '@/components/ui/ProductReviews';

const SPEC_LABELS_VI: Record<string, string> = {
  brand: 'Thương hiệu',
  anc: 'Chống ồn ANC',
  bluetooth: 'Kết nối Bluetooth',
  battery: 'Thời lượng pin',
  material: 'Chất liệu',
  fit: 'Kiểu dáng',
  sizes: 'Kích cỡ',
  display: 'Màn hình',
  waterproof: 'Kháng nước',
  sole: 'Đế giày',
  weight: 'Trọng lượng',
  capacity: 'Dung tích',
  laptop: 'Ngăn laptop',
  power: 'Công suất',
  modes: 'Chế độ chiếu sáng',
  usb: 'Cổng sạc USB',
  rotation: 'Góc xoay',
  megapixels: 'Độ phân giải',
  zoom: 'Thu phóng quang học',
  video: 'Quay video',
  adjustable: 'Điều chỉnh độ dài',
  stretch: 'Độ co giãn',
  pockets: 'Túi chứa',
};

const CLAIM_META: Record<
  TrustLensClaim['verificationStatus'],
  {
    label: string;
    tone: 'evidence' | 'error' | 'warning' | 'neutral';
    icon: keyof typeof Ionicons.glyphMap;
    color: string;
  }
> = {
  supported: { label: 'Được chứng minh', tone: 'evidence', icon: 'checkmark-circle', color: Palette.evidenceText },
  contradicted: { label: 'Mâu thuẫn', tone: 'error', icon: 'close-circle', color: Palette.rose },
  insufficient: { label: 'Chưa đủ bằng chứng', tone: 'warning', icon: 'alert-circle', color: Palette.warning },
  not_evaluated: { label: 'Chưa đánh giá', tone: 'neutral', icon: 'ellipse-outline', color: Palette.muted },
};

export default function ProductDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const {
    addToCart,
    setCartQuantity,
    toggleCompareProduct,
    savedCompareIds,
    budgetLimitVnd,
    allCatalogProducts,
    catalogCategories,
    cartItems,
    shopNamesById,
    ensureShopName,
    wishlistIds,
    toggleWishlist,
    recordRecentlyViewed,
  } = useAppStore();
  const [qty, setQty] = useState(1);
  const [buyingNow, setBuyingNow] = useState(false);

  const [resource, setResource] = useState<{ id: string; data?: ProductDetail; error?: string }>();
  const real = isRealModeConfigured();
  useEffect(() => {
    if (!real || !id) return;
    let live = true;
    void mobileApi.getProductDetail(id).then(result => {
      if (live) setResource(result.ok ? { id, data: result.data } : { id, error: result.error.message });
    });
    return () => { live = false; };
  }, [id, real]);
  const product = real ? (resource?.id === id ? resource?.data : undefined) : allCatalogProducts.find(p => p.id === id);
  const cartCount = cartItems.reduce((s, i) => s + i.quantity, 0);

  useEffect(() => {
    if (product?.id) {
      recordRecentlyViewed(product.id);
    }
    if (product?.shop_id) {
      void ensureShopName(product.shop_id);
    }
  }, [product?.id, product?.shop_id, recordRecentlyViewed, ensureShopName]);

  if (!product) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={{ padding: Spacing.lg }}>
          <EmptyStateView
            title={resource?.error ?? (real ? 'Đang tải sản phẩm…' : 'Không tìm thấy sản phẩm')}
            actionLabel="Quay lại"
            onAction={() => router.back()}
          />
        </View>
      </SafeAreaView>
    );
  }

  const shopName = shopNamesById[product.shop_id] ?? formatMobileShopFallback(product.shop_id);
  const category = catalogCategories.find((c) => c.id === product.category_id);
  const evidence = real ? null : getProductEvidenceBreakdown(product.id);
  const claims = evidence?.claims ?? [];
  const supportedCount = evidence ? evidence.visualSupportedCount + evidence.catalogSupportedCount : 0;
  const supportedRatio = claims.length > 0 ? Math.round((supportedCount / claims.length) * 100) : 0;
  const isSavedCompare = savedCompareIds.includes(product.id);
  const isWishlisted = wishlistIds.includes(product.id);
  const price = Number(product.price_amount);
  const withinBudget = budgetLimitVnd ? price <= budgetLimitVnd : null;
  const visualSpec = getProductVisualSpec(product.id, product.category_id);

  const attrs = Object.entries(product.attributes ?? {});

  const handleBuyNow = async () => {
    if (!product.in_stock || buyingNow) return;
    setBuyingNow(true);
    try {
      const ok = await setCartQuantity(product, qty);
      if (!ok) return;
      router.push(`/checkout?shopId=${product.shop_id}&productId=${product.id}`);
    } finally {
      setBuyingNow(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle} numberOfLines={1}>
          Chi tiết sản phẩm
        </Text>
        <HeaderCartButton count={cartCount} onPress={() => router.push('/(tabs)/cart')} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Studio Product Stage */}
        <View
          style={[
            styles.heroVisual,
            Shadows.card,
            { backgroundColor: visualSpec.bg },
          ]}
        >
          <View style={[styles.stageOrb, { backgroundColor: visualSpec.glowSoft }]} />
          <View style={[styles.stageRing, { borderColor: visualSpec.glowSoft }]} />

          <ProductVisual
            productId={product.id}
            categoryId={product.category_id}
            thumbnailUrl={product.thumbnail_url}
            size={146}
            iconSize={74}
            borderRadius={999}
          />

          <View style={styles.heroTopLeft}>
            <TouchableOpacity
              onPress={() => toggleWishlist(product.id)}
              style={styles.glassSpecTag}
              accessibilityRole="button"
              accessibilityLabel={isWishlisted ? 'Bỏ yêu thích' : 'Lưu yêu thích'}
            >
              <Ionicons
                name={isWishlisted ? 'heart' : 'heart-outline'}
                size={16}
                color={isWishlisted ? Palette.rose : Palette.text}
              />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            onPress={() => toggleCompareProduct(product.id)}
            style={styles.heroTopRight}
          >
            <Ionicons
              name={isSavedCompare ? 'checkmark-circle' : 'git-compare-outline'}
              size={15}
              color={isSavedCompare ? Palette.primary : Palette.text}
            />
            <Text style={styles.compareFloatText}>
              {isSavedCompare ? 'Đã lưu so sánh' : 'So sánh'}
            </Text>
          </TouchableOpacity>

          <View style={styles.stockFloat}>
            <StatusBadge
              label={product.in_stock ? (real ? 'Còn hàng' : 'Còn hàng (Demo)') : 'Hết hàng'}
              tone={product.in_stock ? 'success' : 'error'}
              icon={product.in_stock ? 'checkmark-circle' : 'close-circle'}
            />
          </View>
        </View>

        {/* Core Product Info Card */}
        <View style={[styles.card, Shadows.card]}>
          {category ? (
            <Text style={styles.catLabel}>{category.name.toUpperCase()}</Text>
          ) : null}
          <Text style={styles.title}>{product.name}</Text>

          <View style={styles.priceRow}>
            <Text style={styles.price}>{formatVND(product.price_amount)}</Text>
            <Text style={styles.demoPriceNote}>
              {real ? 'Giá niêm yết · Xác nhận khi đặt hàng' : 'Giá Demo · VAT tính ở Backend'}
            </Text>
          </View>

          {withinBudget !== null && (
            <View style={{ marginTop: 10 }}>
              <StatusBadge
                label={
                  withinBudget
                    ? `Trong ngân sách (≤ ${formatVND(budgetLimitVnd!)})`
                    : `Vượt ngân sách (${formatVND(budgetLimitVnd!)})`
                }
                tone={withinBudget ? 'success' : 'warning'}
                icon={withinBudget ? 'wallet-outline' : 'warning-outline'}
              />
            </View>
          )}

          {/* Quantity Selector */}
          <View style={styles.actionMetaRow}>
            <Text style={styles.qtyLabel}>Số lượng chọn mua</Text>
            <View style={styles.qtyBox}>
              <TouchableOpacity onPress={() => setQty((q) => Math.max(1, q - 1))} style={styles.qtyBtn}>
                <Ionicons name="remove" size={16} color={Palette.text} />
              </TouchableOpacity>
              <Text style={styles.qtyText}>{qty}</Text>
              <TouchableOpacity onPress={() => setQty((q) => Math.min(10, q + 1))} style={styles.qtyBtn}>
                <Ionicons name="add" size={16} color={Palette.text} />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Shop Card */}
        <TouchableOpacity
          onPress={() => router.push(`/shop/${product.shop_id}`)}
          style={[styles.card, styles.shopRow, Shadows.card]}
        >
          <View style={styles.shopAvatar}>
            <Text style={styles.shopAvatarText}>{shopName.charAt(0).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.shopLabel}>Cửa hàng bán sản phẩm (1 Seller / 1 Đơn)</Text>
            <Text style={styles.shopName}>{shopName}</Text>
          </View>
          <View style={styles.viewShopPill}>
            <Text style={styles.viewShop}>Xem shop</Text>
            <Ionicons name="chevron-forward" size={13} color={Palette.primary} />
          </View>
        </TouchableOpacity>

        {/* TrustLens Evidence Confidence & Timestamps */}
        <View style={[styles.card, Shadows.card]}>
          <View style={styles.tlHeaderRow}>
            <View style={styles.tlTitleWrap}>
              <Ionicons name="shield-checkmark" size={18} color={Palette.evidence} />
              <Text style={styles.blockTitle}>Bằng chứng &amp; Thông số (TrustLens)</Text>
            </View>
            {evidence && claims.length > 0 && (
              <StatusBadge
                label={
                  evidence.visualSupportedCount > 0
                    ? `${evidence.visualSupportedCount}/${claims.length} video xác thực`
                    : `${supportedCount}/${claims.length} khớp Catalog`
                }
                tone={evidence.visualSupportedCount > 0 ? 'evidence' : 'indigo'}
              />
            )}
          </View>

          {real ? (
            <Text style={styles.mutedBody}>
              Mốc bằng chứng TrustLens cho dữ liệu thật đang chờ mở khóa từ Backend. Hãy tham khảo mô tả, thông số kỹ thuật và đánh giá thực bên dưới.
            </Text>
          ) : claims.length === 0 ? (
            <Text style={styles.mutedBody}>
              Chưa có mốc bằng chứng video nào cho sản phẩm này. Thiếu bằng chứng không đồng nghĩa sản phẩm vi phạm.
            </Text>
          ) : (
            <View style={{ gap: 10, marginTop: 10 }}>
              <View style={styles.confidenceBarTrack}>
                <View style={[styles.confidenceBarFill, { width: `${supportedRatio}%` }]} />
              </View>
              {claims.map((c) => {
                const meta = CLAIM_META[c.verificationStatus];
                return (
                  <TouchableOpacity
                    key={c.id}
                    onPress={() =>
                      router.push(`/(tabs)/video?v=${c.videoId}&t=${c.timestampSeconds}&req=${c.id}`)
                    }
                    style={styles.claimRow}
                  >
                    <View style={styles.timePill}>
                      <Ionicons name="play" size={10} color={Palette.white} />
                      <Text style={styles.timePillText}>{formatTimestampMmSs(c.timestampSeconds)}</Text>
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={styles.claimStatusLine}>
                        <Ionicons name={meta.icon} size={13} color={meta.color} />
                        <Text style={[styles.claimStatusLabel, { color: meta.color }]}>{meta.label}</Text>
                      </View>
                      <Text style={styles.claimTitle}>{c.claimText}</Text>
                      <Text style={styles.claimSub}>{c.evidenceSummary}</Text>
                    </View>
                    <Ionicons name="chevron-forward-circle" size={22} color={Palette.primary} />
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>

        {/* Description */}
        <View style={[styles.card, Shadows.card]}>
          <Text style={styles.blockTitle}>Mô tả sản phẩm</Text>
          <Text style={styles.bodyText}>{product.description || 'Chưa có thông tin mô tả.'}</Text>
        </View>

        {/* Specifications Table */}
        <View style={[styles.card, Shadows.card]}>
          <Text style={styles.blockTitle}>Thông số kỹ thuật</Text>
          {attrs.length === 0 ? (
            <Text style={styles.mutedBody}>Chưa có thông tin thông số.</Text>
          ) : (
            <View style={styles.specTable}>
              {attrs.map(([k, v], idx) => (
                <View
                  key={k}
                  style={[styles.specRow, idx % 2 === 0 && styles.specRowAlt]}
                >
                  <Text style={styles.specKey}>{SPEC_LABELS_VI[k] ?? k}</Text>
                  <Text style={styles.specVal}>{Array.isArray(v) ? v.join(', ') : String(v)}</Text>
                </View>
              ))}
            </View>
          )}
        </View>
        {real && <ProductReviews key={product.id} productId={product.id} />}
      </ScrollView>

      {/* Bottom Sticky Dual CTA */}
      <View style={[styles.bottomBar, Shadows.floating]}>
        <AppButton
          title="Thêm vào giỏ"
          variant="secondary"
          disabled={!product.in_stock}
          icon="cart-outline"
          onPress={() => addToCart(product, qty)}
          style={{ flex: 1 }}
        />
        <AppButton
          title={product.in_stock ? 'Mua ngay' : 'Hết hàng'}
          variant="dark"
          loading={buyingNow}
          disabled={!product.in_stock || buyingNow}
          icon="flash-outline"
          onPress={() => void handleBuyNow()}
          style={{ flex: 1 }}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Palette.background },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    backgroundColor: Palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSubtle,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { ...Typography.h3, color: Palette.text, flex: 1, textAlign: 'center', marginHorizontal: 8 },
  content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: 32 },
  heroVisual: {
    height: 244,
    borderRadius: Radius.xxl,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.8)',
  },
  stageOrb: {
    position: 'absolute',
    top: -50,
    left: -30,
    width: 170,
    height: 170,
    borderRadius: 999,
    opacity: 0.4,
  },
  stageRing: {
    position: 'absolute',
    width: 186,
    height: 186,
    borderRadius: 999,
    borderWidth: 2,
    opacity: 0.4,
  },
  heroTopLeft: { position: 'absolute', top: 12, left: 12 },
  glassSpecTag: {
    backgroundColor: 'rgba(255,255,255,0.92)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  glassSpecText: { fontSize: 11, fontWeight: '800' },
  heroTopRight: {
    position: 'absolute',
    top: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.94)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
  },
  compareFloatText: { fontSize: 11, fontWeight: '700', color: Palette.text },
  stockFloat: { position: 'absolute', bottom: 12, left: 12 },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.lg,
  },
  catLabel: { fontSize: 11, fontWeight: '800', color: Palette.primary, letterSpacing: 0.6 },
  title: { ...Typography.h1, color: Palette.text, marginTop: 4 },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: 8,
    flexWrap: 'wrap',
    gap: 6,
  },
  price: { fontSize: 23, fontWeight: '900', color: Palette.primaryDark },
  demoPriceNote: { fontSize: 11, color: Palette.muted },
  actionMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Palette.surfaceMuted,
  },
  qtyLabel: { fontSize: 13, fontWeight: '600', color: Palette.textSecondary },
  qtyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.md,
    overflow: 'hidden',
  },
  qtyBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Palette.surfaceMuted,
  },
  qtyText: { width: 34, textAlign: 'center', fontWeight: '800', color: Palette.text },
  shopRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  shopAvatar: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    backgroundColor: Palette.obsidian,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shopAvatarText: { fontSize: 17, fontWeight: '900', color: Palette.white },
  shopLabel: { fontSize: 11, color: Palette.muted },
  shopName: { ...Typography.bodyMedium, color: Palette.text, marginTop: 1 },
  viewShopPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: Palette.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
  },
  viewShop: { fontSize: 12, fontWeight: '700', color: Palette.primary },
  tlHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  tlTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  blockTitle: { ...Typography.h3, color: Palette.text },
  confidenceBarTrack: {
    height: 5,
    borderRadius: 99,
    backgroundColor: Palette.surfaceMuted,
    overflow: 'hidden',
  },
  confidenceBarFill: {
    height: '100%',
    backgroundColor: Palette.emerald,
    borderRadius: 99,
  },
  bodyText: { ...Typography.body, color: Palette.textSecondary, marginTop: 6 },
  mutedBody: { ...Typography.caption, color: Palette.muted, marginTop: 6 },
  claimRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 11,
    borderRadius: Radius.lg,
    backgroundColor: Palette.background,
    borderWidth: 1,
    borderColor: Palette.border,
  },
  timePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Palette.obsidian,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: Radius.sm,
  },
  timePillText: { color: Palette.white, fontSize: 11, fontWeight: '800' },
  claimStatusLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  claimStatusLabel: { fontSize: 10, fontWeight: '800' },
  claimTitle: { fontSize: 13, fontWeight: '700', color: Palette.text },
  claimSub: { fontSize: 11, color: Palette.muted },
  specTable: {
    marginTop: 10,
    borderRadius: Radius.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
  },
  specRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: Palette.surface,
  },
  specRowAlt: {
    backgroundColor: Palette.background,
  },
  specKey: { fontSize: 13, color: Palette.muted, fontWeight: '500' },
  specVal: { fontSize: 13, fontWeight: '700', color: Palette.text },
  bottomBar: {
    flexDirection: 'row',
    gap: Spacing.sm,
    padding: Spacing.md,
    backgroundColor: Palette.surface,
    borderTopWidth: 1,
    borderTopColor: Palette.borderSubtle,
  },
});
