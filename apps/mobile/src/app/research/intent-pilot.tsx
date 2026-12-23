import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { REQUIREMENT_OPTIONS } from '@/lib/recommendation-engine';
import { planShopping, SHOPPING_MISSIONS } from '../../../../shared/shopping-tools';
import { mobileApi } from '@/lib/api/client';
import { displayCatalogLabel } from '../../../../shared/defense-catalog';
import { useAppStore } from '@/features/store/app-store';
import { formatVND } from '@/lib/utils';
import { AppButton, ProductVisual, StatusBadge, HeaderCartButton } from '@/components/ui/MobileUI';
import type { ProductDetail } from '@/lib/types';

const SAMPLE_MISSIONS = SHOPPING_MISSIONS;

export default function IntentPilotMobileScreen() {
  const {
    setCompareIds,
    mustHaveRequirements,
    toggleMustHaveReq,
    addToCart,
    showToast,
    catalogProducts,
    catalogError,
    cartItems,
  } = useAppStore();
  const cartCount = cartItems.reduce((s, i) => s + i.quantity, 0);
  const [missionText, setMissionText] = useState(SAMPLE_MISSIONS[0]);
  const [budgetText, setBudgetText] = useState('');

  const [shops, setShops] = useState(new Map<string,string>());
  const shopKey = [...new Set(catalogProducts.map(p => p.shop_id))].sort().join(',');
  useEffect(() => {
    let active = true;
    if (shopKey) void Promise.all(shopKey.split(',').map(async id => {
      const r = await mobileApi.getShop(id, undefined, 1);
      return r.ok ? [[id, displayCatalogLabel(r.data.shop.name)] as const] : [];
    })).then(entries => { if (active) setShops(new Map(entries.flat())); });
    return () => { active = false; };
  }, [shopKey]);
  const plan = useMemo(() => {
    const b = Number(budgetText.replace(/[^\d]/g, ''));
    return planShopping({ text: missionText, budget: b > 0 ? b : null,
      products: catalogProducts, shops, requirements: mustHaveRequirements });
  }, [missionText, budgetText, mustHaveRequirements, catalogProducts, shops]);

  const budgetUsagePct =
    plan.budgetVnd && plan.budgetVnd > 0
      ? Math.min(100, Math.round((plan.totalVnd / plan.budgetVnd) * 100))
      : 0;

  const adding = useRef(false);
  const [addingProducts, setAddingProducts] = useState(false);
  const handleAddProductsToCart = async (products: ProductDetail[], label: string) => {
    if (adding.current) return false;
    adding.current = true;
    setAddingProducts(true);
    try {
      let added = 0;
      for (const prod of products) if (await addToCart(prod, 1)) added++;
      showToast(`Đã thêm ${added}/${products.length} sản phẩm từ ${label} vào giỏ`, added === products.length ? 'success' : 'warning');
      return added === products.length;
    } finally { adding.current = false; setAddingProducts(false); }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Lập kế hoạch mua sắm</Text>
        <HeaderCartButton count={cartCount} onPress={() => router.push('/(tabs)/cart')} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Hero Intent Composer */}
        <View style={[styles.heroBox, Shadows.floating]}>
          <View style={styles.heroOrb} />
          <StatusBadge label="LẬP KẾ HOẠCH THEO MỤC TIÊU" tone="indigo" icon="compass" />
          <Text style={styles.heroTitle}>Lập kế hoạch theo ngân sách</Text>
          <Text style={styles.heroSub}>
            Nhóm theo cửa hàng, tính tổng tiền và thông báo mặt hàng chưa tìm thấy.
          </Text>
        </View>

        {/* Mission Input Card */}
        <View style={[styles.card, Shadows.card]}>
          <Text style={styles.cardTitle}>Mô tả mục tiêu mua sắm</Text>
          <TextInput
            value={missionText}
            onChangeText={setMissionText}
            multiline
            numberOfLines={3}
            style={styles.textarea}
            placeholder="Nhập ngân sách và các món bạn cần..."
            placeholderTextColor={Palette.muted}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 4 }}>
            {SAMPLE_MISSIONS.map((m, idx) => (
              <TouchableOpacity
                key={idx}
                onPress={() => setMissionText(m)}
                style={styles.samplePill}
              >
                <Text style={styles.sampleText} numberOfLines={1}>
                  Mẫu {idx + 1}: {m}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <Text style={[styles.subLabel, { marginTop: 10 }]}>Ngân sách tối đa (tùy chọn):</Text>
          <TextInput
            value={budgetText}
            onChangeText={setBudgetText}
            keyboardType="numeric"
            placeholder={
              plan.budgetVnd ? `Đang nhận diện: ${formatVND(plan.budgetVnd)}` : 'Ví dụ: 2000000'
            }
            placeholderTextColor={Palette.muted}
            style={styles.input}
          />

          <Text style={[styles.subLabel, { marginTop: 10 }]}>Tiêu chí ưu tiên:</Text>
          <View style={styles.reqWrap}>
            {REQUIREMENT_OPTIONS.map((opt) => {
              const active = mustHaveRequirements.includes(opt.id);
              return (
                <TouchableOpacity
                  key={opt.id}
                  onPress={() => toggleMustHaveReq(opt.id)}
                  style={[styles.reqChip, active && styles.reqChipActive]}
                >
                  <Text style={[styles.reqText, active && { color: Palette.white }]}>
                    {active ? '✓ ' : '+ '}
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {catalogError && <Text accessibilityRole="alert">{catalogError}</Text>}
        {catalogProducts.length > 0 && plan.unfulfilledNeeds.length > 0 && (
          <View style={styles.warnBox}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="alert-circle" size={16} color="#92400E" />
              <Text style={styles.warnTitle}>Mặt hàng chưa tìm được</Text>
            </View>
            {plan.unfulfilledNeeds.map((w, i) => (
              <Text key={i} style={styles.warnLine}>
                • {w}
              </Text>
            ))}
          </View>
        )}

        {/* Budget Allocation Summary + One-Click Plan Actions */}
        <View style={[styles.card, Shadows.card]}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>Tổng quan kế hoạch</Text>
            {plan.withinBudget !== null && (
              <StatusBadge
                label={plan.withinBudget ? 'Đạt ngân sách' : 'Vượt ngân sách'}
                tone={plan.withinBudget ? 'success' : 'error'}
              />
            )}
          </View>

          <Text style={styles.total}>{formatVND(plan.totalVnd)}</Text>

          {plan.budgetVnd !== null && plan.withinBudget !== null && (
            <View style={{ gap: 5 }}>
              <View style={styles.budgetBarTrack}>
                <View
                  style={[
                    styles.budgetBarFill,
                    {
                      width: `${budgetUsagePct}%`,
                      backgroundColor: plan.withinBudget ? Palette.emerald : Palette.rose,
                    },
                  ]}
                />
              </View>
              <Text
                style={[
                  styles.budgetState,
                  { color: plan.withinBudget ? Palette.emerald : Palette.rose },
                ]}
              >
                {plan.withinBudget
                  ? `Còn dư ${formatVND(plan.budgetVnd - plan.totalVnd)} trong ngân sách ${formatVND(plan.budgetVnd)}`
                  : `Vượt ${formatVND(plan.totalVnd - plan.budgetVnd)} so với ${formatVND(plan.budgetVnd)}`}
              </Text>
            </View>
          )}

          {plan.tradeOffs.map((t, i) => (
            <Text key={i} style={styles.tradeOff}>
              • {t}
            </Text>
          ))}

          {plan.selected.length > 0 && (
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
              <AppButton
                title={`Thêm ${plan.selected.length} món vào giỏ`}
                disabled={addingProducts}
                size="sm"
                variant="dark"
                icon="cart-outline"
                onPress={() => handleAddProductsToCart(plan.selected, 'kế hoạch')}
                style={{ flex: 1 }}
              />
              {plan.selected.length >= 2 && (
                <AppButton
                  title="So sánh"
                  variant="secondary"
                  size="sm"
                  icon="git-compare-outline"
                  onPress={() => {
                    setCompareIds(plan.selected.map((p) => p.id).slice(0, 4));
                    router.push('/research/compare');
                  }}
                />
              )}
            </View>
          )}
        </View>

        {/* Recommended Items */}
        {plan.selected.map((p) => {
          return (
            <View key={p.id} style={[styles.itemCard, Shadows.card]}>
              <TouchableOpacity
                onPress={() => router.push(`/product/${p.id}`)}
                style={styles.itemRow}
                accessibilityRole="button"
              >
                <ProductVisual
                  productId={p.id}
                  categoryId={p.category_id}
                  thumbnailUrl={p.thumbnail_url}
                  size={52}
                  iconSize={24}
                  borderRadius={Radius.lg}
                />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.prodName}>{p.name}</Text>
                  <Text style={styles.prodPrice}>{formatVND(p.price_amount)}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.meta}>Chi tiết →</Text>
                  </View>
                </View>
              </TouchableOpacity>
            </View>
          );
        })}

        {/* Seller Scoped Combo Groups */}
        {plan.sellerGroups.length > 0 && (
          <View style={[styles.card, Shadows.card]}>
            <Text style={styles.cardTitle}>
              Tách đơn theo cửa hàng ({plan.sellerGroups.length} cửa hàng)
            </Text>
            <View style={{ gap: 10, marginTop: 4 }}>
              {plan.sellerGroups.map((g) => (
                <View key={g.shopId} style={styles.sellerBox}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sellerName}>{g.shopName}</Text>
                      <Text style={styles.sellerCount}>{g.products.length} sản phẩm trong nhóm</Text>
                    </View>
                    <Text style={styles.sellerAmt}>{formatVND(g.subtotalVnd)}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <AppButton
                      title="Thêm nhóm này vào giỏ"
                      disabled={addingProducts}
                      variant="secondary"
                      size="sm"
                      onPress={() => handleAddProductsToCart(g.products, g.shopName)}
                      style={{ flex: 1 }}
                    />
                    <AppButton
                      title="Thanh toán cửa hàng"
                      disabled={addingProducts}
                      size="sm"
                      onPress={async () => {
                        if (await handleAddProductsToCart(g.products, g.shopName)) router.push(`/checkout?shopId=${g.shopId}`);
                      }}
                    />
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}
      </ScrollView>
      </KeyboardAvoidingView>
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
  heroBox: {
    backgroundColor: Palette.obsidian,
    borderRadius: Radius.xxl,
    padding: Spacing.xl,
    gap: 8,
    overflow: 'hidden',
  },
  heroOrb: {
    position: 'absolute',
    top: -35,
    right: -25,
    width: 130,
    height: 130,
    borderRadius: 999,
    backgroundColor: 'rgba(139,92,246,0.28)',
  },
  heroTitle: { ...Typography.h1, color: Palette.white, marginTop: 2 },
  heroSub: { fontSize: 12, color: '#CBD5E1', lineHeight: 18 },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.lg,
    gap: 8,
  },
  cardTitle: { ...Typography.h3, color: Palette.text },
  textarea: {
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.background,
    borderRadius: Radius.lg,
    padding: 12,
    fontSize: 13,
    color: Palette.text,
    minHeight: 74,
    textAlignVertical: 'top',
  },
  samplePill: {
    backgroundColor: Palette.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    maxWidth: 260,
  },
  sampleText: { fontSize: 11, color: Palette.primaryDark, fontWeight: '700' },
  subLabel: { fontSize: 12, fontWeight: '700', color: Palette.textSecondary },
  input: {
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.background,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: Palette.text,
  },
  reqWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  reqChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surfaceMuted,
  },
  reqChipActive: { backgroundColor: Palette.obsidian },
  reqText: { fontSize: 11, fontWeight: '700', color: Palette.textSecondary },
  warnBox: {
    backgroundColor: Palette.warningBg,
    borderRadius: Radius.xl,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#FCD34D',
    gap: 4,
  },
  warnTitle: { fontSize: 12, fontWeight: '800', color: '#92400E' },
  warnLine: { fontSize: 12, color: '#92400E' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  total: { fontSize: 22, fontWeight: '900', color: Palette.primaryDark },
  budgetBarTrack: { height: 7, borderRadius: 99, backgroundColor: Palette.surfaceMuted, overflow: 'hidden' },
  budgetBarFill: { height: '100%', borderRadius: 99 },
  budgetState: { fontSize: 12, fontWeight: '700' },
  tradeOff: { fontSize: 12, color: Palette.textSecondary, lineHeight: 17 },
  itemCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.md,
  },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  prodName: { fontSize: 14, fontWeight: '700', color: Palette.text },
  prodPrice: { fontSize: 14, fontWeight: '900', color: Palette.primaryDark },
  meta: { fontSize: 11, color: Palette.primary, fontWeight: '700' },
  sellerBox: {
    backgroundColor: Palette.background,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.md,
    gap: 10,
  },
  sellerName: { fontSize: 13, fontWeight: '800', color: Palette.text },
  sellerCount: { fontSize: 11, color: Palette.muted },
  sellerAmt: { fontSize: 15, fontWeight: '900', color: Palette.primaryDark },
});
