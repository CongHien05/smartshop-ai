import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { MOCK_SHOPS, MOCK_CATEGORIES } from '@/lib/mocks/catalog';
import { getProductEvidenceBreakdown } from '@/lib/evidence/evidence-repository';
import { useAppStore } from '@/features/store/app-store';
import { useNoel } from '@/lib/noel/noel-store';
import { getPulseClipByProductId } from '@/lib/pulse/pulse-media';
import { formatVND, formatTimestampMmSs } from '@/lib/utils';
import {
  AppButton,
  StatusBadge,
  EmptyStateView,
  ProductVisual,
  HeaderCartButton,
  getProductVisualSpec,
} from '@/components/ui/MobileUI';
import type { TrustLensClaim } from '@/lib/types';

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
    setCartProductQty,
    setSelectedCartItemIds,
    setAiContext,
    toggleCompareProduct,
    savedCompareIds,
    budgetLimitVnd,
    allCatalogProducts,
    cartItems,
    showToast,
  } = useAppStore();
  const {
    palette,
    isWishlisted,
    toggleWishlist,
    addProductToGiftBox,
    recordRecentlyViewed,
  } = useNoel();
  const [qty, setQty] = useState(1);
  const [buyNowConflictOpen, setBuyNowConflictOpen] = useState(false);
  const [buyNowBusy, setBuyNowBusy] = useState(false);
  const buyNowLockRef = useRef(false);

  const product = allCatalogProducts.find((p) => p.id === id);

  useEffect(() => {
    if (product?.id) {
      recordRecentlyViewed(product.id);
    }
  }, [product?.id, recordRecentlyViewed]);
  const cartCount = cartItems.reduce((s, i) => s + i.quantity, 0);
  const existingCartItem = product
    ? cartItems.find((i) => i.product_id === product.id)
    : undefined;

  if (!product) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={{ padding: Spacing.lg }}>
          <EmptyStateView
            title="Không tìm thấy sản phẩm"
            actionLabel="Quay lại"
            onAction={() => router.back()}
          />
        </View>
      </SafeAreaView>
    );
  }

  const shop = MOCK_SHOPS.find((s) => s.id === product.shop_id);
  const category = MOCK_CATEGORIES.find((c) => c.id === product.category_id);
  const evidence = getProductEvidenceBreakdown(product.id);
  const claims = evidence.claims;
  const supportedCount = evidence.visualSupportedCount + evidence.catalogSupportedCount;
  const supportedRatio = claims.length > 0 ? Math.round((supportedCount / claims.length) * 100) : 0;
  const isSavedCompare = savedCompareIds.includes(product.id);
  const price = Number(product.price_amount);
  const withinBudget = budgetLimitVnd ? price <= budgetLimitVnd : null;
  const visualSpec = getProductVisualSpec(product.id, product.category_id);

  const attrs = Object.entries(product.attributes ?? {});

  const navigateToSingleItemCheckout = (cartItemId: string) => {
    setSelectedCartItemIds([cartItemId]);
    router.push(`/checkout?items=${encodeURIComponent(cartItemId)}`);
    setTimeout(() => {
      buyNowLockRef.current = false;
      setBuyNowBusy(false);
    }, 500);
  };

  const handleBuyNow = () => {
    if (!product.in_stock || buyNowLockRef.current) return;

    if (existingCartItem) {
      if (existingCartItem.quantity !== qty) {
        setBuyNowConflictOpen(true);
        return;
      }
      buyNowLockRef.current = true;
      setBuyNowBusy(true);
      navigateToSingleItemCheckout(existingCartItem.id);
      return;
    }

    buyNowLockRef.current = true;
    setBuyNowBusy(true);
    const outcome = addToCart(product, qty);
    if (outcome.ok && outcome.cartItemId) {
      navigateToSingleItemCheckout(outcome.cartItemId);
    } else {
      buyNowLockRef.current = false;
      setBuyNowBusy(false);
    }
  };

  const handleBuyNowUseExisting = () => {
    if (!existingCartItem || buyNowLockRef.current) return;
    setBuyNowConflictOpen(false);
    buyNowLockRef.current = true;
    setBuyNowBusy(true);
    navigateToSingleItemCheckout(existingCartItem.id);
  };

  const handleBuyNowReplaceQty = () => {
    if (!existingCartItem || buyNowLockRef.current) return;
    setBuyNowConflictOpen(false);
    buyNowLockRef.current = true;
    setBuyNowBusy(true);
    const updated = setCartProductQty(product, qty);
    if (updated.ok && updated.cartItemId) {
      showToast(`Đã cập nhật số lượng sang ${updated.nextQty} để thanh toán`, 'info');
      navigateToSingleItemCheckout(updated.cartItemId);
    } else {
      buyNowLockRef.current = false;
      setBuyNowBusy(false);
    }
  };

  const handleAskSimilarAi = () => {
    setAiContext(product.id, null);
    router.push({
      pathname: '/(tabs)/ai',
      params: { contextProductId: product.id },
    });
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
            imageUrl={product.thumbnail_url}
            size={180}
            iconSize={74}
            borderRadius={Radius.xl}
          />

          <View style={styles.heroTopLeft}>
            <TouchableOpacity
              onPress={() => toggleWishlist(product.id, product.name)}
              accessibilityRole="button"
              accessibilityLabel={
                isWishlisted(product.id) ? `Bỏ lưu ${product.name}` : `Lưu ${product.name} vào Đã lưu`
              }
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                backgroundColor: 'rgba(255,255,255,0.95)',
                paddingHorizontal: 10,
                paddingVertical: 7,
                borderRadius: Radius.pill,
                borderWidth: 1,
                borderColor: palette.line,
              }}
            >
              <Ionicons
                name={isWishlisted(product.id) ? 'heart' : 'heart-outline'}
                size={15}
                color={isWishlisted(product.id) ? palette.saved : palette.primary}
              />
              <Text style={{ fontSize: 12, fontWeight: '700', color: palette.ink }}>
                {isWishlisted(product.id) ? 'Đã lưu' : 'Lưu'}
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            onPress={() => addProductToGiftBox(product.id)}
            accessibilityRole="button"
            accessibilityLabel={`Thêm ${product.name} vào Hộp quà`}
            style={[styles.heroTopRight, { top: 56 }]}
          >
            <Ionicons name="gift-outline" size={15} color={palette.primary} />
            <Text style={[styles.compareFloatText, { color: palette.primary }]}>+ Hộp quà</Text>
          </TouchableOpacity>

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
              label={product.in_stock ? 'Còn hàng (Demo)' : 'Hết hàng'}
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
            <Text style={styles.demoPriceNote}>Giá Demo · VAT tính ở Backend</Text>
          </View>

          {withinBudget !== null && budgetLimitVnd !== null && (
            <View style={{ marginTop: 10 }}>
              <StatusBadge
                label={
                  withinBudget
                    ? `Trong ngân sách · Còn ${formatVND(budgetLimitVnd - price)}`
                    : `Vượt ngân sách ${formatVND(price - budgetLimitVnd)}`
                }
                tone={withinBudget ? 'success' : 'warning'}
                icon={withinBudget ? 'wallet-outline' : 'warning-outline'}
              />
            </View>
          )}

          {/* Quantity Selector */}
          <View style={styles.actionMetaRow}>
            <View>
              <Text style={styles.qtyLabel}>Số lượng chọn mua</Text>
              {existingCartItem ? (
                <Text style={styles.inCartHint}>
                  Đang có {existingCartItem.quantity} trong giỏ hàng
                </Text>
              ) : null}
            </View>
            <View style={styles.qtyBox}>
              <TouchableOpacity
                onPress={() => setQty((q) => Math.max(1, q - 1))}
                style={styles.qtyBtn}
                accessibilityRole="button"
                accessibilityLabel="Giảm số lượng chọn mua"
              >
                <Ionicons name="remove" size={16} color={Palette.text} />
              </TouchableOpacity>
              <Text style={styles.qtyText}>{qty}</Text>
              <TouchableOpacity
                onPress={() => setQty((q) => Math.min(10, q + 1))}
                style={styles.qtyBtn}
                accessibilityRole="button"
                accessibilityLabel="Tăng số lượng chọn mua"
              >
                <Ionicons name="add" size={16} color={Palette.text} />
              </TouchableOpacity>
            </View>
          </View>

          <TouchableOpacity
            onPress={handleAskSimilarAi}
            style={styles.similarAiBtn}
            accessibilityRole="button"
            accessibilityLabel={`Tìm sản phẩm tương tự ${product.name} trong ngân sách`}
          >
            <Ionicons name="sparkles-outline" size={16} color={Palette.primary} />
            <Text style={styles.similarAiText}>Tìm món tương tự trong ngân sách</Text>
            <Ionicons name="chevron-forward" size={14} color={Palette.primary} />
          </TouchableOpacity>

          {(() => {
            const pulseClip = getPulseClipByProductId(product.id);
            if (!pulseClip) return null;
            return (
              <TouchableOpacity
                onPress={() => router.push(`/(tabs)/video?v=${encodeURIComponent(pulseClip.id)}`)}
                style={[
                  styles.similarAiBtn,
                  {
                    backgroundColor: '#17181F',
                    borderColor: 'rgba(209,255,81,0.35)',
                    marginTop: 8,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel={`Xem video 3D minh họa của ${product.name}`}
              >
                <Ionicons name="play-circle" size={17} color="#D1FF51" />
                <Text style={[styles.similarAiText, { color: '#FFFFFF' }]}>
                  Xem video 3D · “{pulseClip.hook}”
                </Text>
                <Ionicons name="chevron-forward" size={14} color="#D1FF51" />
              </TouchableOpacity>
            );
          })()}
        </View>

        {/* Shop Card */}
        {shop && (
          <TouchableOpacity
            onPress={() => router.push(`/shop/${shop.id}`)}
            style={[styles.card, styles.shopRow, Shadows.card]}
          >
            <View style={styles.shopAvatar}>
              <Text style={styles.shopAvatarText}>{shop.name.charAt(0)}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.shopLabel}>Cửa hàng chính thức (1 Seller / 1 Đơn)</Text>
              <Text style={styles.shopName}>{shop.name}</Text>
            </View>
            <View style={styles.viewShopPill}>
              <Text style={styles.viewShop}>Xem shop</Text>
              <Ionicons name="chevron-forward" size={13} color={Palette.primary} />
            </View>
          </TouchableOpacity>
        )}

        {/* TrustLens Evidence Confidence & Timestamps */}
        <View style={[styles.card, Shadows.card]}>
          <View style={styles.tlHeaderRow}>
            <View style={styles.tlTitleWrap}>
              <Ionicons name="shield-checkmark" size={18} color={Palette.evidence} />
              <Text style={styles.blockTitle}>Bằng chứng &amp; Thông số (TrustLens)</Text>
            </View>
            {claims.length > 0 && (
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

          {claims.length === 0 ? (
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
          title={product.in_stock ? (buyNowBusy ? 'Đang mở...' : 'Mua ngay') : 'Hết hàng'}
          variant="dark"
          disabled={!product.in_stock || buyNowBusy}
          loading={buyNowBusy}
          icon="flash-outline"
          onPress={handleBuyNow}
          style={{ flex: 1 }}
        />
      </View>

      {/* Buy Now Quantity Conflict Modal (prevents silently adding on top of existing cart qty) */}
      <Modal
        visible={buyNowConflictOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setBuyNowConflictOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setBuyNowConflictOpen(false)} />
          <View style={[styles.modalCard, Shadows.floating]}>
            <Text style={styles.modalTitle}>Sản phẩm đã có trong giỏ hàng</Text>
            <Text style={styles.modalDesc}>
              &quot;{product.name}&quot; hiện đã có {existingCartItem?.quantity ?? 0} sản phẩm trong giỏ,
              trong khi bạn đang chọn mua {qty}. Mua ngay chỉ thanh toán riêng sản phẩm này và giữ nguyên các món khác.
            </Text>
            <View style={{ gap: 8, marginTop: 14 }}>
              <AppButton
                title={`Dùng số đang có trong giỏ (${existingCartItem?.quantity ?? 1})`}
                variant="secondary"
                onPress={handleBuyNowUseExisting}
              />
              <AppButton
                title={`Đổi sang số lượng mới (${qty})`}
                variant="dark"
                onPress={handleBuyNowReplaceQty}
              />
              <AppButton
                title="Hủy"
                variant="ghost"
                onPress={() => setBuyNowConflictOpen(false)}
              />
            </View>
          </View>
        </View>
      </Modal>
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
  content: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: 32,
    width: '100%',
    maxWidth: 1040,
    alignSelf: 'center',
  },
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
  inCartHint: { fontSize: 11, fontWeight: '700', color: Palette.primary, marginTop: 2 },
  similarAiBtn: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.md,
    backgroundColor: Palette.primaryLight,
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  similarAiText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '800',
    color: Palette.primaryDark,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.52)',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  modalCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xxl,
    padding: Spacing.xl,
  },
  modalTitle: { ...Typography.h2, color: Palette.text },
  modalDesc: { ...Typography.body, color: Palette.textSecondary, marginTop: 8, lineHeight: 20 },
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
    width: '100%',
    maxWidth: 1040,
    alignSelf: 'center',
  },
});
