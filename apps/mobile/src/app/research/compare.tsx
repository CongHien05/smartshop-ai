import React, { useMemo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { analyzeMobileComparison } from '@/lib/recommendation-engine';
import { useAppStore } from '@/features/store/app-store';
import { filterRealMobileProductIds, formatMobileShopFallback } from '@/lib/commerce/v8-helpers';
import { formatVND, formatTimestampMmSs } from '@/lib/utils';
import { AppButton, ProductVisual, StatusBadge, HeaderCartButton } from '@/components/ui/MobileUI';

export default function MobileCompareScreen() {
  const {
    isRealMode,
    savedCompareIds,
    toggleCompareProduct,
    budgetLimitVnd,
    addToCart,
    catalogProducts,
    catalogCategories,
    shopNamesById,
    cartItems,
  } = useAppStore();
  const cartCount = cartItems.reduce((s, i) => s + i.quantity, 0);

  const validCompareIds = useMemo(
    () =>
      isRealMode
        ? filterRealMobileProductIds(
            savedCompareIds,
            catalogProducts.map((p) => p.id)
          )
        : savedCompareIds,
    [isRealMode, savedCompareIds, catalogProducts]
  );

  const analysis = useMemo(
    () => analyzeMobileComparison(validCompareIds, budgetLimitVnd, catalogProducts),
    [validCompareIds, budgetLimitVnd, catalogProducts]
  );

  const resolveCategoryName = (catId: string, fallback: string) =>
    catalogCategories.find((c) => c.id === catId)?.name ?? fallback;

  const resolveShopName = (shopId: string, fallback: string) =>
    shopNamesById[shopId] ?? (isRealMode ? formatMobileShopFallback(shopId) : fallback);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>So sánh sản phẩm ({validCompareIds.length}/4)</Text>
        <HeaderCartButton count={cartCount} onPress={() => router.push('/(tabs)/cart')} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Product Selector Chips */}
        <View style={[styles.card, Shadows.card]}>
          <Text style={styles.cardTitle}>Chọn sản phẩm đối chiếu (2–4 món)</Text>
          <View style={styles.chipsWrap}>
            {catalogProducts.map((p) => {
              const active = validCompareIds.includes(p.id);
              return (
                <TouchableOpacity
                  key={p.id}
                  onPress={() => toggleCompareProduct(p.id)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && { color: Palette.white }]}>
                    {active ? '✓ ' : '+ '}
                    {p.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Obsidian Decision Summary */}
        <View style={[styles.decisionBanner, Shadows.floating]}>
          <View style={styles.decisionOrb} />
          <StatusBadge
            label={isRealMode ? 'SO SÁNH DANH MỤC THỰC' : 'PHÂN TÍCH ĐỐI CHIẾU QUY TẮC (DEMO)'}
            tone="indigo"
            icon="git-compare"
          />
          <Text style={styles.decisionNote}>
            {isRealMode && analysis.items.length >= 2 && analysis.bestBudget
              ? `${analysis.bestBudget.name} đang có mức giá tốt nhất (${formatVND(analysis.bestBudget.price_amount)}) trong ${analysis.items.length} sản phẩm đang so sánh.`
              : analysis.note}
          </Text>
          {(analysis.bestBudget || (!isRealMode && analysis.bestEvidence)) && (
            <View style={styles.winnersRow}>
              {analysis.bestBudget && (
                <View style={styles.winnerBox}>
                  <Text style={styles.winnerLabel}>Giá tối ưu nhất</Text>
                  <Text style={styles.winnerName} numberOfLines={1}>
                    {analysis.bestBudget.name}
                  </Text>
                  <Text style={styles.winnerMeta}>{formatVND(analysis.bestBudget.price_amount)}</Text>
                </View>
              )}
              {!isRealMode && analysis.bestEvidence && (
                <View style={styles.winnerBox}>
                  <Text style={styles.winnerLabel}>Nhiều bằng chứng nhất</Text>
                  <Text style={styles.winnerName} numberOfLines={1}>
                    {analysis.bestEvidence.name}
                  </Text>
                  <Text style={styles.winnerMeta}>
                    {analysis.items.find((i) => i.product.id === analysis.bestEvidence?.id)?.breakdown
                      .visualSupportedCount
                      ? 'Video Xác Thực'
                      : 'Thông số Catalog'}
                  </Text>
                </View>
              )}
            </View>
          )}
        </View>

        {/* Horizontal Side-by-Side Comparison Matrix */}
        {analysis.items.length >= 2 && (
          <View style={[styles.card, Shadows.card]}>
            <Text style={styles.cardTitle}>Bảng ma trận đối đầu trực diện</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }}>
              <View style={styles.matrixWrap}>
                {/* Row Headers */}
                <View style={[styles.matrixCol, styles.matrixLabelCol]}>
                  <View style={[styles.matrixCell, styles.matrixHeadCell]}>
                    <Text style={styles.matrixHeadText}>Tiêu chí</Text>
                  </View>
                  <View style={styles.matrixCell}>
                    <Text style={styles.matrixRowLabel}>Giá bán</Text>
                  </View>
                  <View style={styles.matrixCell}>
                    <Text style={styles.matrixRowLabel}>Cửa hàng</Text>
                  </View>
                  {!isRealMode && (
                    <View style={styles.matrixCell}>
                      <Text style={styles.matrixRowLabel}>TrustLens</Text>
                    </View>
                  )}
                  <View style={styles.matrixCell}>
                    <Text style={styles.matrixRowLabel}>Tồn kho</Text>
                  </View>
                </View>

                {analysis.items.map((item) => {
                  const isBestPrice = analysis.bestBudget?.id === item.product.id;
                  const isBestEv = !isRealMode && analysis.bestEvidence?.id === item.product.id;
                  const supCount = item.claims.filter((c) => c.verificationStatus === 'supported').length;
                  const resolvedShop = resolveShopName(item.product.shop_id, item.shop);
                  return (
                    <View key={item.product.id} style={styles.matrixCol}>
                      <TouchableOpacity
                        onPress={() => router.push(`/product/${item.product.id}`)}
                        style={[styles.matrixCell, styles.matrixHeadCell]}
                      >
                        <Text style={styles.matrixProdHead} numberOfLines={2}>
                          {item.product.name}
                        </Text>
                      </TouchableOpacity>
                      <View style={[styles.matrixCell, isBestPrice && styles.matrixHighlight]}>
                        <Text style={[styles.matrixVal, isBestPrice && { color: Palette.emerald }]}>
                          {formatVND(item.product.price_amount)}
                        </Text>
                      </View>
                      <View style={styles.matrixCell}>
                        <Text style={styles.matrixVal} numberOfLines={1}>
                          {resolvedShop}
                        </Text>
                      </View>
                      {!isRealMode && (
                        <View style={[styles.matrixCell, isBestEv && styles.matrixHighlight]}>
                          <Text
                            style={[
                              styles.matrixVal,
                              isBestEv && { color: Palette.evidenceText },
                            ]}
                          >
                            {supCount}/{item.claims.length}{' '}
                            {item.breakdown.visualSupportedCount > 0 ? 'video' : 'catalog'}
                          </Text>
                        </View>
                      )}
                      <View style={styles.matrixCell}>
                        <Text
                          style={[
                            styles.matrixVal,
                            { color: item.product.in_stock ? Palette.emerald : Palette.rose },
                          ]}
                        >
                          {item.product.in_stock ? 'Còn hàng' : 'Hết hàng'}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            </ScrollView>
          </View>
        )}

        {/* Detailed Product Cards */}
        {analysis.items.map((item) => {
          const evCount = item.claims.filter((c) => c.verificationStatus === 'supported').length;
          const evPct = Math.min(100, evCount * 45);
          const budgetPct = item.withinBudget === true ? 100 : item.withinBudget === false ? 30 : 70;
          const resolvedCat = resolveCategoryName(item.product.category_id, item.cat);
          const resolvedShop = resolveShopName(item.product.shop_id, item.shop);
          return (
            <View key={item.product.id} style={[styles.card, Shadows.card]}>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <ProductVisual
                  productId={item.product.id}
                  categoryId={item.product.category_id}
                  thumbnailUrl={item.product.thumbnail_url}
                  size={52}
                  iconSize={25}
                  borderRadius={Radius.lg}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.prodName}>{item.product.name}</Text>
                  <Text style={styles.prodPrice}>{formatVND(item.product.price_amount)}</Text>
                </View>
              </View>
              <Text style={styles.meta}>
                {resolvedCat} · {resolvedShop}
                {item.brand !== 'Chưa có thông tin' ? ` · Thương hiệu: ${item.brand}` : ''}
              </Text>
              <Text style={styles.meta}>
                Kho: {item.product.in_stock ? 'Còn hàng' : 'Hết hàng'}
                {item.withinBudget !== null
                  ? ` · ${item.withinBudget ? 'Phù hợp ngân sách' : 'Vượt ngân sách'}`
                  : ''}
              </Text>

              {(!isRealMode || item.withinBudget !== null) && (
                <View style={{ gap: 6, marginTop: 4 }}>
                  {item.withinBudget !== null && (
                    <>
                      <View style={styles.rowBetween}>
                        <Text style={styles.barLabel}>Hợp ngân sách</Text>
                        <Text style={styles.barLabel}>{item.withinBudget ? 'Đạt' : 'Vượt'}</Text>
                      </View>
                      <View style={styles.barBg}>
                        <View style={[styles.barFg, { width: `${budgetPct}%`, backgroundColor: item.withinBudget ? Palette.emerald : Palette.warning }]} />
                      </View>
                    </>
                  )}
                  {!isRealMode && (
                    <>
                      <View style={styles.rowBetween}>
                        <Text style={styles.barLabel}>Bằng chứng TrustLens</Text>
                        <Text style={styles.barLabel}>{evPct}%</Text>
                      </View>
                      <View style={styles.barBg}>
                        <View style={[styles.barFg, { width: `${evPct}%`, backgroundColor: Palette.primary }]} />
                      </View>
                    </>
                  )}
                </View>
              )}

              {!isRealMode && item.missing.length > 0 && (
                <Text style={styles.missing}>Thiếu dữ liệu: {item.missing.join(', ')}</Text>
              )}

              {!isRealMode && item.claims.length > 0 && (
                <View style={{ gap: 6, marginTop: 4 }}>
                  {item.claims.slice(0, 2).map((c) => (
                    <TouchableOpacity
                      key={c.id}
                      onPress={() => router.push(`/(tabs)/video?v=${c.videoId}&t=${c.timestampSeconds}`)}
                      style={styles.evLink}
                    >
                      <Ionicons name="play-circle" size={14} color={Palette.primary} />
                      <Text style={styles.evLinkText}>
                        {formatTimestampMmSs(c.timestampSeconds)} · {c.claimText}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                <AppButton
                  title="Thêm vào giỏ"
                  size="sm"
                  disabled={!item.product.in_stock}
                  onPress={() => addToCart(item.product, 1)}
                  style={{ flex: 1 }}
                />
                <AppButton
                  title="Chi tiết"
                  variant="outline"
                  size="sm"
                  onPress={() => router.push(`/product/${item.product.id}`)}
                />
              </View>
            </View>
          );
        })}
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
  topTitle: { ...Typography.h3, color: Palette.text },
  content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: 32 },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.lg,
    gap: 8,
  },
  cardTitle: { ...Typography.h3, color: Palette.text },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surfaceMuted,
  },
  chipActive: { backgroundColor: Palette.obsidian },
  chipText: { fontSize: 11, fontWeight: '700', color: Palette.textSecondary },
  decisionBanner: {
    backgroundColor: Palette.obsidian,
    borderRadius: Radius.xxl,
    padding: Spacing.xl,
    gap: 10,
    overflow: 'hidden',
  },
  decisionOrb: {
    position: 'absolute',
    top: -35,
    right: -30,
    width: 130,
    height: 130,
    borderRadius: 999,
    backgroundColor: 'rgba(99,102,241,0.32)',
  },
  decisionNote: { fontSize: 14, fontWeight: '700', color: Palette.white, lineHeight: 20 },
  winnersRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
  winnerBox: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: Radius.lg,
    padding: 10,
    gap: 2,
  },
  winnerLabel: { fontSize: 10, color: '#94A3B8', fontWeight: '700' },
  winnerName: { fontSize: 12, color: Palette.white, fontWeight: '800' },
  winnerMeta: { fontSize: 11, color: '#34D399', fontWeight: '700' },
  matrixWrap: { flexDirection: 'row', borderRadius: Radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: Palette.border },
  matrixCol: { width: 122, borderRightWidth: 1, borderRightColor: Palette.borderSubtle },
  matrixLabelCol: { width: 92, backgroundColor: Palette.background },
  matrixCell: {
    height: 48,
    paddingHorizontal: 10,
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSubtle,
  },
  matrixHeadCell: { height: 54, backgroundColor: Palette.surfaceMuted },
  matrixHeadText: { fontSize: 11, fontWeight: '800', color: Palette.text },
  matrixRowLabel: { fontSize: 11, fontWeight: '700', color: Palette.textSecondary },
  matrixProdHead: { fontSize: 11, fontWeight: '800', color: Palette.primaryDark },
  matrixVal: { fontSize: 12, fontWeight: '700', color: Palette.text },
  matrixHighlight: { backgroundColor: '#ECFDF5' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  prodName: { fontSize: 14, fontWeight: '800', color: Palette.text },
  prodPrice: { fontSize: 15, fontWeight: '900', color: Palette.primaryDark, marginTop: 2 },
  meta: { fontSize: 12, color: Palette.textSecondary },
  missing: { fontSize: 11, color: Palette.warning, fontWeight: '700' },
  evLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Palette.primaryLight,
    padding: 9,
    borderRadius: Radius.md,
  },
  evLinkText: { fontSize: 11, fontWeight: '700', color: Palette.primaryDark, flex: 1 },
  barLabel: { fontSize: 11, color: Palette.muted, fontWeight: '600' },
  barBg: { height: 6, borderRadius: 99, backgroundColor: Palette.surfaceMuted, overflow: 'hidden' },
  barFg: { height: '100%', borderRadius: 99 },
});
