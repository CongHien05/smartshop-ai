import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { analyzeMobileComparison } from '@/lib/recommendation-engine';
import { useAppStore } from '@/features/store/app-store';
import { formatVND, formatTimestampMmSs } from '@/lib/utils';
import {
  AppButton,
  EmptyStateView,
  ProductVisual,
  StatusBadge,
  HeaderCartButton,
} from '@/components/ui/MobileUI';

export default function MobileCompareScreen() {
  const {
    savedCompareIds,
    toggleCompareProduct,
    clearCompareIds,
    budgetLimitVnd,
    addToCart,
    catalogProducts,
    cartItems,
  } = useAppStore();
  const [diffOnly, setDiffOnly] = useState(false);

  const cartCount = cartItems.reduce((s, i) => s + i.quantity, 0);

  const analysis = useMemo(
    () => analyzeMobileComparison(savedCompareIds, budgetLimitVnd, catalogProducts),
    [savedCompareIds, budgetLimitVnd, catalogProducts]
  );

  const visibleAttrRows = useMemo(
    () =>
      diffOnly
        ? analysis.alignedAttributeRows.filter((r) => r.differs)
        : analysis.alignedAttributeRows,
    [analysis.alignedAttributeRows, diffOnly]
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.iconBtn}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>So sánh sản phẩm ({savedCompareIds.length}/4)</Text>
        <HeaderCartButton count={cartCount} onPress={() => router.push('/(tabs)/cart')} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Product Selector Chips */}
        <View style={[styles.card, Shadows.card]}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>Chọn sản phẩm đối chiếu (2–4 món)</Text>
            {savedCompareIds.length > 0 && (
              <TouchableOpacity
                onPress={clearCompareIds}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="Xóa toàn bộ danh sách so sánh"
              >
                <Text style={styles.clearLink}>Xóa tất cả</Text>
              </TouchableOpacity>
            )}
          </View>
          <View style={styles.chipsWrap}>
            {catalogProducts.map((p) => {
              const active = savedCompareIds.includes(p.id);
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

        {/* Budget Reference Strip */}
        <View style={[styles.budgetStrip, Shadows.card]}>
          <Ionicons name="wallet-outline" size={16} color={Palette.primary} />
          <Text style={styles.budgetStripText}>
            {budgetLimitVnd
              ? `Ngân sách đối chiếu: ${formatVND(budgetLimitVnd)} (tính chênh lệch VND thật)`
              : 'Chưa đặt ngân sách — đặt để xem chênh lệch VND thật cho từng sản phẩm.'}
          </Text>
          <TouchableOpacity onPress={() => router.push('/research/budget')}>
            <Text style={styles.budgetActionLink}>
              {budgetLimitVnd ? 'Đổi' : 'Đặt ngân sách'}
            </Text>
          </TouchableOpacity>
        </View>

        {analysis.items.length === 0 ? (
          <EmptyStateView
            icon="git-compare-outline"
            title="Chưa có sản phẩm nào để so sánh"
            description="Hãy chọn 2–4 sản phẩm ở trên hoặc nhấn '+ So sánh' từ Video Shopping và Chi tiết sản phẩm."
            actionLabel="Khám phá Video"
            onAction={() => router.push('/(tabs)/video')}
          />
        ) : (
          <>
            {/* Truthful Decision Summary */}
            <View style={[styles.decisionBanner, Shadows.floating]}>
              <View style={styles.decisionOrb} />
              <StatusBadge
                label={
                  analysis.isCrossCategory
                    ? 'KHÁC DANH MỤC · ĐỐI CHIẾU CƠ BẢN'
                    : 'ĐỐI CHIẾU DỮ LIỆU THẬT (DEMO)'
                }
                tone={analysis.isCrossCategory ? 'warning' : 'indigo'}
                icon="git-compare"
              />
              <Text style={styles.decisionNote}>{analysis.note}</Text>
              {!analysis.isCrossCategory && (analysis.bestBudget || analysis.bestEvidence) && (
                <View style={styles.winnersRow}>
                  {analysis.bestBudget && (
                    <View style={styles.winnerBox}>
                      <Text style={styles.winnerLabel}>Giá thấp nhất còn hàng</Text>
                      <Text style={styles.winnerName} numberOfLines={1}>
                        {analysis.bestBudget.name}
                      </Text>
                      <Text style={styles.winnerMeta}>{formatVND(analysis.bestBudget.price_amount)}</Text>
                    </View>
                  )}
                  {analysis.bestEvidence && (
                    <View style={styles.winnerBox}>
                      <Text style={styles.winnerLabel}>Nguồn bằng chứng nhiều nhất</Text>
                      <Text style={styles.winnerName} numberOfLines={1}>
                        {analysis.bestEvidence.name}
                      </Text>
                      <Text style={styles.winnerMeta}>
                        {analysis.items.find((i) => i.product.id === analysis.bestEvidence?.id)?.breakdown
                          .visualSupportedCount
                          ? 'Có video xác thực'
                          : 'Đối chiếu Catalog'}
                      </Text>
                    </View>
                  )}
                </View>
              )}
            </View>

            {/* Horizontal Side-by-Side Comparison Matrix */}
            {analysis.items.length >= 2 && (
              <View style={[styles.card, Shadows.card]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>Bảng so sánh trực diện</Text>
                  <TouchableOpacity
                    onPress={() => setDiffOnly((v) => !v)}
                    style={[styles.diffPill, diffOnly && styles.diffPillActive]}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: diffOnly }}
                  >
                    <Ionicons
                      name={diffOnly ? 'checkmark-circle' : 'filter-outline'}
                      size={13}
                      color={diffOnly ? Palette.white : Palette.primaryDark}
                    />
                    <Text style={[styles.diffPillText, diffOnly && { color: Palette.white }]}>
                      Chỉ xem khác biệt
                    </Text>
                  </TouchableOpacity>
                </View>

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
                        <Text style={styles.matrixRowLabel}>Ngân sách</Text>
                      </View>
                      <View style={styles.matrixCell}>
                        <Text style={styles.matrixRowLabel}>Tồn kho</Text>
                      </View>
                      <View style={styles.matrixCell}>
                        <Text style={styles.matrixRowLabel}>Cửa hàng</Text>
                      </View>
                      <View style={styles.matrixCell}>
                        <Text style={styles.matrixRowLabel}>Nguồn dữ liệu</Text>
                      </View>
                      {visibleAttrRows.map((attr) => (
                        <View key={attr.key} style={styles.matrixCell}>
                          <Text style={styles.matrixRowLabel} numberOfLines={2}>
                            {attr.label}
                          </Text>
                        </View>
                      ))}
                    </View>

                    {analysis.items.map((item, colIdx) => {
                      const isBestPrice =
                        !analysis.isCrossCategory && analysis.bestBudget?.id === item.product.id;
                      return (
                        <View key={item.product.id} style={styles.matrixCol}>
                          <View style={[styles.matrixCell, styles.matrixHeadCell]}>
                            <TouchableOpacity
                              onPress={() => router.push(`/product/${item.product.id}`)}
                              style={{ flex: 1, justifyContent: 'center' }}
                            >
                              <Text style={styles.matrixProdHead} numberOfLines={2}>
                                {item.product.name}
                              </Text>
                            </TouchableOpacity>
                          </View>
                          <View style={[styles.matrixCell, isBestPrice && styles.matrixHighlight]}>
                            <Text style={[styles.matrixVal, isBestPrice && { color: Palette.emerald }]}>
                              {formatVND(item.product.price_amount)}
                            </Text>
                          </View>
                          <View style={styles.matrixCell}>
                            <Text
                              style={[
                                styles.matrixVal,
                                item.withinBudget === true && { color: Palette.emerald },
                                item.withinBudget === false && { color: Palette.rose },
                              ]}
                              numberOfLines={2}
                            >
                              {item.budgetDeltaLabel}
                            </Text>
                          </View>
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
                          <View style={styles.matrixCell}>
                            <Text style={styles.matrixVal} numberOfLines={1}>
                              {item.shop}
                            </Text>
                          </View>
                          <View style={styles.matrixCell}>
                            <Text style={styles.matrixValSmall} numberOfLines={2}>
                              Video: {item.breakdown.visualSupportedCount} · Catalog:{' '}
                              {item.breakdown.catalogSupportedCount}
                            </Text>
                          </View>
                          {visibleAttrRows.map((attr) => (
                            <View
                              key={attr.key}
                              style={[styles.matrixCell, attr.differs && styles.matrixDiffCell]}
                            >
                              <Text style={styles.matrixValSmall} numberOfLines={2}>
                                {attr.values[colIdx]}
                              </Text>
                            </View>
                          ))}
                        </View>
                      );
                    })}
                  </View>
                </ScrollView>
              </View>
            )}

            {/* Individual Product Cards (NO fake percentage bars!) */}
            {analysis.items.map((item) => {
              const totalClaims = item.claims.length;
              return (
                <View key={item.product.id} style={[styles.card, Shadows.card]}>
                  <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                    <ProductVisual
                      productId={item.product.id}
                      categoryId={item.product.category_id}
                      size={52}
                      iconSize={25}
                      borderRadius={Radius.lg}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.prodName}>{item.product.name}</Text>
                      <Text style={styles.prodPrice}>{formatVND(item.product.price_amount)}</Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => toggleCompareProduct(item.product.id)}
                      style={styles.removeSmallBtn}
                      accessibilityRole="button"
                      accessibilityLabel={`Bỏ ${item.product.name} khỏi so sánh`}
                    >
                      <Ionicons name="close" size={16} color={Palette.muted} />
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.meta}>
                    {item.cat} · {item.shop} · Thương hiệu: {item.brand}
                  </Text>

                  {/* Verifiable VND budget delta & evidence source breakdown (no heuristic %) */}
                  <View style={styles.factsBox}>
                    <View style={styles.factRow}>
                      <Text style={styles.factLabel}>Chênh lệch ngân sách</Text>
                      <Text
                        style={[
                          styles.factVal,
                          item.withinBudget === true && { color: Palette.emerald },
                          item.withinBudget === false && { color: Palette.rose },
                        ]}
                      >
                        {item.budgetDeltaLabel}
                      </Text>
                    </View>
                    <View style={styles.factRow}>
                      <Text style={styles.factLabel}>Bằng chứng đối chiếu</Text>
                      <Text style={styles.factVal}>
                        Video: {item.breakdown.visualSupportedCount} · Catalog:{' '}
                        {item.breakdown.catalogSupportedCount} / {totalClaims} tuyên bố
                      </Text>
                    </View>
                    <View style={styles.factRow}>
                      <Text style={styles.factLabel}>Trạng thái kho</Text>
                      <Text
                        style={[
                          styles.factVal,
                          { color: item.product.in_stock ? Palette.emerald : Palette.rose },
                        ]}
                      >
                        {item.product.in_stock ? 'Còn hàng (Demo)' : 'Hết hàng'}
                      </Text>
                    </View>
                  </View>

                  {item.missing.length > 0 && (
                    <Text style={styles.missing}>Thiếu dữ liệu: {item.missing.join(', ')}</Text>
                  )}

                  {item.claims.length > 0 && (
                    <View style={{ gap: 6, marginTop: 4 }}>
                      {item.claims.slice(0, 2).map((c) => (
                        <TouchableOpacity
                          key={c.id}
                          onPress={() =>
                            router.push(`/(tabs)/video?v=${c.videoId}&t=${c.timestampSeconds}&req=cmp-${c.id}`)
                          }
                          style={styles.evLink}
                        >
                          <Ionicons name="play-circle" size={14} color={Palette.primary} />
                          <Text style={styles.evLinkText}>
                            Xem lại trong video ({formatTimestampMmSs(c.timestampSeconds)}) · {c.claimText}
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
  content: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: 32,
    width: '100%',
    maxWidth: 1080,
    alignSelf: 'center',
  },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.lg,
    gap: 8,
  },
  cardTitle: { ...Typography.h3, color: Palette.text },
  clearLink: { fontSize: 12, fontWeight: '800', color: Palette.rose },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surfaceMuted,
  },
  chipActive: { backgroundColor: Palette.obsidian },
  chipText: { fontSize: 11, fontWeight: '700', color: Palette.textSecondary },
  budgetStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Palette.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  budgetStripText: { flex: 1, fontSize: 11, fontWeight: '600', color: Palette.textSecondary },
  budgetActionLink: { fontSize: 12, fontWeight: '800', color: Palette.primary },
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
  decisionNote: { fontSize: 13.5, fontWeight: '700', color: Palette.white, lineHeight: 20 },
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
  diffPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    backgroundColor: Palette.primaryLight,
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  diffPillActive: {
    backgroundColor: Palette.primary,
    borderColor: Palette.primary,
  },
  diffPillText: { fontSize: 11, fontWeight: '800', color: Palette.primaryDark },
  matrixWrap: { flexDirection: 'row', borderRadius: Radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: Palette.border },
  matrixCol: { width: 132, borderRightWidth: 1, borderRightColor: Palette.borderSubtle },
  matrixLabelCol: { width: 96, backgroundColor: Palette.background },
  matrixCell: {
    minHeight: 48,
    paddingHorizontal: 10,
    paddingVertical: 6,
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSubtle,
  },
  matrixHeadCell: { minHeight: 54, backgroundColor: Palette.surfaceMuted },
  matrixHeadText: { fontSize: 11, fontWeight: '800', color: Palette.text },
  matrixRowLabel: { fontSize: 11, fontWeight: '700', color: Palette.textSecondary },
  matrixProdHead: { fontSize: 11, fontWeight: '800', color: Palette.primaryDark },
  matrixVal: { fontSize: 12, fontWeight: '700', color: Palette.text },
  matrixValSmall: { fontSize: 11, fontWeight: '600', color: Palette.textSecondary },
  matrixHighlight: { backgroundColor: '#ECFDF5' },
  matrixDiffCell: { backgroundColor: '#FEFCE8' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  prodName: { fontSize: 14, fontWeight: '800', color: Palette.text },
  prodPrice: { fontSize: 15, fontWeight: '900', color: Palette.primaryDark, marginTop: 2 },
  removeSmallBtn: {
    width: 34,
    height: 34,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: { fontSize: 12, color: Palette.textSecondary },
  factsBox: {
    backgroundColor: Palette.background,
    borderRadius: Radius.md,
    padding: 10,
    gap: 6,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
  },
  factRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  factLabel: { fontSize: 11, fontWeight: '600', color: Palette.muted },
  factVal: { fontSize: 11.5, fontWeight: '800', color: Palette.text, textAlign: 'right', flexShrink: 1 },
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
});
