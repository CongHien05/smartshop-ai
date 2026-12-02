import React, { useMemo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography } from '@/theme/tokens';
import { MOCK_PRODUCTS } from '@/lib/mocks/catalog';
import { analyzeMobileComparison } from '@/lib/recommendation-engine';
import { useAppStore } from '@/features/store/app-store';
import { formatVND, formatTimestampMmSs } from '@/lib/utils';
import { AppButton, ProductVisual } from '@/components/ui/MobileUI';

export default function MobileCompareScreen() {
  const { savedCompareIds, toggleCompareProduct, budgetLimitVnd, addToCart } = useAppStore();

  const analysis = useMemo(
    () => analyzeMobileComparison(savedCompareIds, budgetLimitVnd),
    [savedCompareIds, budgetLimitVnd]
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>So sánh sản phẩm ({savedCompareIds.length}/4)</Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Chọn sản phẩm so sánh (2–4 sản phẩm)</Text>
          <View style={styles.chipsWrap}>
            {MOCK_PRODUCTS.map((p) => {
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

        {/* Rule-based Decision Summary */}
        <View style={styles.decisionCard}>
          <Text style={styles.decisionBadge}>Phân tích dựa trên quy tắc (Demo)</Text>
          <Text style={styles.decisionNote}>{analysis.note}</Text>
          {analysis.bestBudget && (
            <Text style={styles.decisionLine}>
              • Giá thấp nhất: {analysis.bestBudget.name} ({formatVND(analysis.bestBudget.price_amount)})
            </Text>
          )}
          {analysis.bestEvidence && (
            <Text style={styles.decisionLine}>
              • Bằng chứng video tốt nhất: {analysis.bestEvidence.name}
            </Text>
          )}
        </View>

        {/* Product Comparison Cards */}
        {analysis.items.map((item) => {
          const evCount = item.claims.filter((c) => c.verificationStatus === 'supported').length;
          const evPct = Math.min(100, evCount * 45);
          const budgetPct = item.withinBudget === true ? 100 : item.withinBudget === false ? 30 : 70;
          return (
            <View key={item.product.id} style={styles.card}>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <ProductVisual productId={item.product.id} categoryId={item.product.category_id} size={48} iconSize={24} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.prodName}>{item.product.name}</Text>
                  <Text style={styles.prodPrice}>{formatVND(item.product.price_amount)}</Text>
                </View>
              </View>
              <Text style={styles.meta}>
                {item.cat} · {item.shop} · Thương hiệu: {item.brand}
              </Text>
              <Text style={styles.meta}>
                Kho: {item.product.in_stock ? 'Còn hàng' : 'Hết hàng'}
                {item.withinBudget !== null
                  ? ` · ${item.withinBudget ? 'Phù hợp ngân sách' : 'Vượt ngân sách'}`
                  : ''}
              </Text>

              {/* Visual bars */}
              <View style={{ gap: 5, marginTop: 4 }}>
                <View style={styles.rowBetween}>
                  <Text style={styles.barLabel}>Hợp ngân sách</Text>
                  <Text style={styles.barLabel}>{budgetPct}%</Text>
                </View>
                <View style={styles.barBg}>
                  <View style={[styles.barFg, { width: `${budgetPct}%`, backgroundColor: Palette.success }]} />
                </View>
                <View style={styles.rowBetween}>
                  <Text style={styles.barLabel}>Bằng chứng TrustLens</Text>
                  <Text style={styles.barLabel}>{evPct}%</Text>
                </View>
                <View style={styles.barBg}>
                  <View style={[styles.barFg, { width: `${evPct}%`, backgroundColor: Palette.primary }]} />
                </View>
              </View>

            {item.missing.length > 0 && (
              <Text style={styles.missing}>Thiếu: {item.missing.join(', ')}</Text>
            )}

            {item.claims.length > 0 && (
              <View style={{ gap: 6, marginTop: 6 }}>
                {item.claims.slice(0, 2).map((c) => (
                  <TouchableOpacity
                    key={c.id}
                    onPress={() => router.push(`/(tabs)/video?v=${c.videoId}&t=${c.timestampSeconds}`)}
                    style={styles.evLink}
                  >
                    <Text style={styles.evLinkText}>
                      ▶ {formatTimestampMmSs(c.timestampSeconds)} · {c.claimText}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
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
    padding: Spacing.lg,
    backgroundColor: Palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
  },
  topTitle: { ...Typography.h2, color: Palette.text },
  content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: 32 },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: Spacing.lg,
    gap: 6,
  },
  cardTitle: { ...Typography.h3, color: Palette.text },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.md,
    backgroundColor: Palette.surfaceMuted,
  },
  chipActive: { backgroundColor: Palette.primary },
  chipText: { fontSize: 11, fontWeight: '600', color: Palette.textSecondary },
  decisionCard: {
    backgroundColor: Palette.primaryLight,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: '#C7D2FE',
    padding: Spacing.lg,
    gap: 4,
  },
  decisionBadge: { fontSize: 11, fontWeight: '800', color: Palette.primaryDark, textTransform: 'uppercase' },
  decisionNote: { fontSize: 13, fontWeight: '700', color: Palette.text, marginTop: 2 },
  decisionLine: { fontSize: 12, color: Palette.textSecondary },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  prodName: { fontSize: 14, fontWeight: '800', color: Palette.text, flex: 1 },
  prodPrice: { fontSize: 14, fontWeight: '900', color: Palette.primary },
  meta: { fontSize: 12, color: Palette.textSecondary },
  missing: { fontSize: 11, color: Palette.warning, fontWeight: '600' },
  evLink: { backgroundColor: Palette.primaryLight, padding: 8, borderRadius: Radius.sm },
  evLinkText: { fontSize: 11, fontWeight: '600', color: Palette.primaryDark },
  barLabel: { fontSize: 10, color: Palette.muted, fontWeight: '600' },
  barBg: { height: 5, borderRadius: 99, backgroundColor: Palette.surfaceMuted, overflow: 'hidden' },
  barFg: { height: '100%', borderRadius: 99 },
});
