import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { apiRequest, isRealModeConfigured } from '@/lib/api/client';
import type { ProductDetail, Shop } from '@/lib/types';
import { publicSpecs, sameProductType } from '../../../../shared/shopping-tools';
import { displayCatalogLabel } from '../../../../shared/defense-catalog';
import { analyzeMobileComparison } from '@/lib/recommendation-engine';
import { useAppStore } from '@/features/store/app-store';
import { formatVND, formatTimestampMmSs } from '@/lib/utils';
import { AppButton, ProductVisual, StatusBadge, HeaderCartButton } from '@/components/ui/MobileUI';

export default function MobileCompareScreen() {
  const { savedCompareIds, toggleCompareProduct, budgetLimitVnd, addToCart, catalogProducts, catalogCategories, cartItems } =
    useAppStore();
  const cartCount = cartItems.reduce((s, i) => s + i.quantity, 0);

  const configured = isRealModeConfigured();
  const selectionKey = savedCompareIds.join(',');
  const [details, setDetails] = useState<ProductDetail[]>([]);
  const [shopNames, setShopNames] = useState(new Map<string, string>());
  const [loadedSelection, setLoadedSelection] = useState('');
  useFocusEffect(useCallback(() => {
    if (!configured || !selectionKey) return;
    const controller = new AbortController();
    const signal = controller.signal;
    async function loadSelection() {
      const results = await Promise.all(selectionKey.split(',').map(id =>
        apiRequest<ProductDetail>(`/products/${encodeURIComponent(id)}`, { signal })
      ));
      if (signal.aborted) return;
      const available = results.flatMap(result => result.ok ? [result.data] : []);
      setDetails(available);
      setLoadedSelection(selectionKey);
      const shopIds = [...new Set(available.map(product => product.shop_id))];
      const shops = await Promise.all(shopIds.map(id =>
        apiRequest<{ shop: Shop }>(`/shops/${encodeURIComponent(id)}?limit=1`, { signal })
      ));
      if (!signal.aborted) {
        setShopNames(new Map(shops.flatMap(result => result.ok
          ? [[result.data.shop.id, displayCatalogLabel(result.data.shop.name)] as const] : [])));
      }
    }
    void loadSelection();
    return () => controller.abort();
  }, [configured, selectionKey]));

  const visibleProducts = useMemo(() => {
    const products = new Map(catalogProducts.map(product => [product.id, product]));
    for (const product of details) if (savedCompareIds.includes(product.id)) products.set(product.id, product);
    return [...products.values()].sort((a, b) => Number(savedCompareIds.includes(b.id)) - Number(savedCompareIds.includes(a.id)));
  }, [catalogProducts, details, savedCompareIds]);
  const analysis = useMemo(
    () => analyzeMobileComparison(savedCompareIds, budgetLimitVnd, configured ? details : catalogProducts,
      configured ? {
        categoryNames: new Map(catalogCategories.map(category => [category.id, displayCatalogLabel(category.name)])),
        shopNames,
      } : undefined),
    [savedCompareIds, budgetLimitVnd, configured, details, catalogProducts, catalogCategories, shopNames]
  );

  const sameType = analysis.items.length === 1 || (analysis.items.length > 1 && analysis.items.every(item => sameProductType(analysis.items[0].product,item.product)));
  const specKeys = [...new Set(analysis.items.flatMap(item => publicSpecs(item.product.attributes).map(spec => spec.key)))];

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>So sánh sản phẩm ({savedCompareIds.length}/4)</Text>
        <HeaderCartButton count={cartCount} onPress={() => router.push('/(tabs)/cart')} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Product Selector Chips */}
        <View style={[styles.card, Shadows.card]}>
          <Text style={styles.cardTitle}>Chọn sản phẩm đối chiếu (2–4 món)</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingTop: 4 }}>
            {visibleProducts.map((p) => {
              const active = savedCompareIds.includes(p.id);
              return (
                <TouchableOpacity
                  key={p.id}
                  activeOpacity={0.86}
                  onPress={() => toggleCompareProduct(p.id)}
                  style={[
                    {
                      width: 112,
                      borderRadius: Radius.lg,
                      borderWidth: 1.5,
                      borderColor: active ? Palette.primary : Palette.border,
                      backgroundColor: active ? Palette.primaryLight : Palette.surface,
                      padding: 8,
                      gap: 6,
                      alignItems: 'center',
                    },
                  ]}
                >
                  <ProductVisual
                    productId={p.id}
                    categoryId={p.category_id}
                    thumbnailUrl={p.thumbnail_url}
                    size={54}
                    iconSize={24}
                    borderRadius={Radius.md}
                  />
                  <Text
                    numberOfLines={2}
                    style={{
                      fontSize: 11,
                      fontWeight: active ? '800' : '600',
                      color: active ? Palette.primaryDark : Palette.text,
                      textAlign: 'center',
                    }}
                  >
                    {p.name}
                  </Text>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: Palette.primary }}>
                    {formatVND(p.price_amount)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Obsidian Decision Summary */}
        <View style={[styles.decisionBanner, Shadows.floating]}>
          <View style={styles.decisionOrb} />
          <StatusBadge label={configured ? "PHÂN TÍCH THEO TIÊU CHÍ" : "PHÂN TÍCH DỮ LIỆU MẪU"} tone="indigo" icon="git-compare" />
          <Text style={styles.decisionNote}>
            {configured && selectionKey && loadedSelection !== selectionKey
              ? 'Đang tải sản phẩm đã chọn…'
              : analysis.note}
          </Text>
          {configured && loadedSelection === selectionKey && analysis.items.length < savedCompareIds.length && (
            <Text style={styles.decisionNote}>Một số sản phẩm đã chọn chưa tải được hoặc đã ngừng bán.</Text>
          )}
          {(analysis.bestBudget || analysis.bestEvidence) && (
            <View style={styles.winnersRow}>
              {analysis.bestBudget && (
                <View style={styles.winnerBox}>
                  <Text style={styles.winnerLabel}>Giá thấp nhất</Text>
                  <Text style={styles.winnerName} numberOfLines={1}>
                    {analysis.bestBudget.name}
                  </Text>
                  <Text style={styles.winnerMeta}>{formatVND(analysis.bestBudget.price_amount)}</Text>
                </View>
              )}
              {analysis.bestEvidence && (
                <View style={styles.winnerBox}>
                  <Text style={styles.winnerLabel}>Nhiều bằng chứng nhất</Text>
                  <Text style={styles.winnerName} numberOfLines={1}>
                    {analysis.bestEvidence.name}
                  </Text>
                  <Text style={styles.winnerMeta}>
                    {analysis.items.find((i) => i.product.id === analysis.bestEvidence?.id)?.breakdown
                      .visualSupportedCount
                      ? 'Video Xác Thực'
                      : 'Thông số sản phẩm'}
                  </Text>
                </View>
              )}
            </View>
          )}
        </View>

        {/* Horizontal Side-by-Side Comparison Matrix */}
        {analysis.items.length >= 2 && (
          <View style={[styles.card, Shadows.card]}>
            <Text style={styles.cardTitle}>Bảng so sánh sản phẩm</Text>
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
                  <View style={styles.matrixCell}>
                    <Text style={styles.matrixRowLabel}>Kiểm chứng thông tin</Text>
                  </View>
                  <View style={styles.matrixCell}>
                    <Text style={styles.matrixRowLabel}>Tồn kho</Text>
                  </View>
                </View>

                {analysis.items.map((item) => {
                  const isBestPrice = analysis.bestBudget?.id === item.product.id;
                  const isBestEv = analysis.bestEvidence?.id === item.product.id;
                  const supCount = item.claims.filter((c) => c.verificationStatus === 'supported').length;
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
                          {item.shop}
                        </Text>
                      </View>
                      <View style={[styles.matrixCell, isBestEv && styles.matrixHighlight]}>
                        <Text
                          style={[
                            styles.matrixVal,
                            isBestEv && { color: Palette.evidenceText },
                          ]}
                        >
                          {item.claims.length > 0
                            ? `${supCount}/${item.claims.length} ${item.breakdown.visualSupportedCount > 0 ? 'video' : 'catalogue'}`
                            : 'Chưa có dữ liệu'}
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
                    </View>
                  );
                })}
              </View>
            </ScrollView>
          </View>
        )}

        {/* Detailed Product Cards */}
        {analysis.items.map((item) => {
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
                {item.cat} · {item.shop} · Thương hiệu: {item.brand}
              </Text>
              <Text style={styles.meta}>
                Kho: {item.product.in_stock ? 'Còn hàng' : 'Hết hàng'}
                {item.withinBudget !== null
                  ? ` · ${item.withinBudget ? 'Phù hợp ngân sách' : 'Vượt ngân sách'}`
                  : ''}
              </Text>

              <View style={{ gap: 6, marginTop: 4 }}>
                <Text style={styles.meta}>{sameType ? 'Thông số công bố' : 'Khác loại sản phẩm; đối chiếu giá, kho và ngân sách.'}</Text>
                {sameType && (specKeys.length ? specKeys.map(key => (
                  <Text key={key} style={styles.meta}>{key}: {publicSpecs(item.product.attributes).find(spec => spec.key === key)?.value ?? 'Chưa có thông tin'}</Text>
                )) : <Text style={styles.meta}>Chưa có thông tin</Text>)}
                {configured && <Text style={styles.meta}>Chưa có bằng chứng kiểm chứng</Text>}
              </View>

              {item.missing.length > 0 && (
                <Text style={styles.missing}>Thiếu dữ liệu: {item.missing.join(', ')}</Text>
              )}

              {item.claims.length > 0 && (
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
