import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, type LayoutChangeEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { MOCK_SHOPS, MOCK_CATEGORIES } from '@/lib/mocks/catalog';
import { getProductEvidenceBreakdown } from '@/lib/evidence/evidence-repository';
import { useAppStore } from '@/features/store/app-store';
import { ProductCardView, EmptyStateView, StatusBadge, HeaderCartButton } from '@/components/ui/MobileUI';
import {
  LAYOUT_MAX_WIDTH,
  computeProductGridMetrics,
  useHydratedDimensions,
} from '@/lib/ui/responsive';

export default function ShopDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width: viewportWidth, fontScale } = useHydratedDimensions();
  const [measuredWidth, setMeasuredWidth] = useState(0);
  const { addToCart, catalogProducts, catalogVideos, cartItems } = useAppStore();

  const shop = MOCK_SHOPS.find((s) => s.id === id);
  const products = catalogProducts.filter((p) => p.shop_id === id);
  const shopVideos = catalogVideos.filter((v) => v.shop_id === id);
  const cartCount = cartItems.reduce((s, i) => s + i.quantity, 0);

  const effectiveWidth = measuredWidth > 0 ? measuredWidth : viewportWidth;
  const gridMetrics = useMemo(
    () =>
      computeProductGridMetrics({
        containerWidth: effectiveWidth,
        fontScale,
        horizontalPadding: Spacing.lg,
        gap: Spacing.md,
        maxContainerWidth: LAYOUT_MAX_WIDTH.browse,
      }),
    [effectiveWidth, fontScale]
  );

  const handleShellLayout = (e: LayoutChangeEvent) => {
    const nextW = Math.round(e.nativeEvent.layout.width);
    if (nextW > 0 && Math.abs(nextW - measuredWidth) > 2) {
      setMeasuredWidth(nextW);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle} numberOfLines={1}>
          {shop?.name ?? 'Cửa hàng'}
        </Text>
        <HeaderCartButton count={cartCount} onPress={() => router.push('/(tabs)/cart')} />
      </View>

      <ScrollView contentContainerStyle={styles.content} onLayout={handleShellLayout}>
        {!shop ? (
          <EmptyStateView title="Cửa hàng không tồn tại" actionLabel="Quay lại" onAction={() => router.back()} />
        ) : (
          <>
            <View style={[styles.shopBanner, Shadows.floating]}>
              <View style={styles.bannerOrb} />
              <View style={styles.shopBannerTop}>
                <View style={styles.shopAvatar}>
                  <Text style={styles.shopAvatarText}>{shop.name.charAt(0)}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <StatusBadge label="Gian hàng đối tác (Demo)" tone="indigo" icon="shield-checkmark" />
                  <Text style={styles.shopBannerTitle}>{shop.name}</Text>
                </View>
              </View>

              <View style={styles.statsRow}>
                <View style={styles.statBox}>
                  <Text style={styles.statVal}>{products.length}</Text>
                  <Text style={styles.statLabel}>Sản phẩm</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statBox}>
                  <Text style={styles.statVal}>{shopVideos.length}</Text>
                  <Text style={styles.statLabel}>Video review</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statBox}>
                  <Text style={styles.statVal}>1:1</Text>
                  <Text style={styles.statLabel}>Thanh toán riêng</Text>
                </View>
              </View>

              {shopVideos[0] && (
                <TouchableOpacity
                  onPress={() => router.push(`/(tabs)/video?v=${shopVideos[0].id}`)}
                  style={styles.watchVideoBtn}
                >
                  <Ionicons name="play-circle" size={16} color={Palette.white} />
                  <Text style={styles.watchVideoText}>Xem video của cửa hàng ({shopVideos.length})</Text>
                </TouchableOpacity>
              )}
            </View>

            <View style={[styles.grid, { gap: gridMetrics.gap }]}>
              {products.map((p) => {
                const cat = MOCK_CATEGORIES.find((c) => c.id === p.category_id);
                const ev = getProductEvidenceBreakdown(p.id);
                return (
                  <ProductCardView
                    key={p.id}
                    product={p}
                    categoryName={cat?.name}
                    hasVideoEvidence={ev.visualSupportedCount > 0}
                    catalogVerified={ev.catalogSupportedCount > 0}
                    widthStyle={{ width: gridMetrics.cardWidth }}
                    thumbHeight={gridMetrics.thumbHeight}
                    onPress={() => router.push(`/product/${p.id}`)}
                    onQuickAdd={() => addToCart(p, 1)}
                  />
                );
              })}
            </View>
          </>
        )}
      </ScrollView>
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
    borderBottomColor: Palette.border,
  },
  backBtn: {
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
    maxWidth: LAYOUT_MAX_WIDTH.browse,
    alignSelf: 'center',
  },
  shopBanner: {
    backgroundColor: Palette.obsidian,
    borderRadius: Radius.xxl,
    padding: Spacing.xl,
    gap: 14,
    overflow: 'hidden',
  },
  bannerOrb: {
    position: 'absolute',
    top: -40,
    right: -30,
    width: 145,
    height: 145,
    borderRadius: 999,
    backgroundColor: 'rgba(99,102,241,0.28)',
  },
  shopBannerTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  shopAvatar: {
    width: 54,
    height: 54,
    borderRadius: Radius.lg,
    backgroundColor: Palette.primary,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shopAvatarText: { color: Palette.white, fontSize: 22, fontWeight: '900' },
  shopBannerTitle: { ...Typography.h1, color: Palette.white, marginTop: 4 },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.12)',
  },
  statBox: { flex: 1, alignItems: 'center' },
  statVal: { fontSize: 16, fontWeight: '900', color: Palette.white },
  statLabel: { fontSize: 11, color: '#94A3B8', marginTop: 2 },
  statDivider: { width: 1, height: 24, backgroundColor: 'rgba(255,255,255,0.14)' },
  watchVideoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    borderRadius: Radius.md,
    paddingVertical: 9,
  },
  watchVideoText: { color: Palette.white, fontSize: 12, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md },
});
