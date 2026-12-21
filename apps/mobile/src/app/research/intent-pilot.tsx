import React, { useState, useMemo } from 'react';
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
import { planMobileShoppingMission, REQUIREMENT_OPTIONS } from '@/lib/recommendation-engine';
import { getProductEvidenceBreakdown } from '@/lib/evidence/evidence-repository';
import { useAppStore } from '@/features/store/app-store';
import { formatMobileShopFallback } from '@/lib/commerce/v8-helpers';
import { formatVND } from '@/lib/utils';
import { AppButton, ProductVisual, StatusBadge, HeaderCartButton } from '@/components/ui/MobileUI';
import type { ProductDetail } from '@/lib/types';

const SAMPLE_MISSIONS = [
  'Ngân sách 1 triệu đồng cho phụ kiện làm việc và học tập.',
  'Ngân sách 500k cho các sản phẩm tiện ích hằng ngày.',
  'Chọn combo sản phẩm còn hàng dưới 2 triệu đồng.',
];

export default function IntentPilotMobileScreen() {
  const {
    isRealMode,
    setCompareIds,
    mustHaveRequirements,
    toggleMustHaveReq,
    addToCart,
    showToast,
    catalogProducts,
    shopNamesById,
    cartItems,
  } = useAppStore();
  const cartCount = cartItems.reduce((s, i) => s + i.quantity, 0);
  const [missionText, setMissionText] = useState(SAMPLE_MISSIONS[0]);
  const [budgetText, setBudgetText] = useState('');
  const [addingCombo, setAddingCombo] = useState(false);

  const plan = useMemo(() => {
    const b = Number(budgetText.replace(/[^\d]/g, ''));
    return planMobileShoppingMission({
      missionText,
      budgetVnd: b > 0 ? b : null,
      mustHaveRequirements,
      catalog: catalogProducts,
    });
  }, [missionText, budgetText, mustHaveRequirements, catalogProducts]);

  const budgetUsagePct =
    plan.budgetVnd && plan.budgetVnd > 0
      ? Math.min(100, Math.round((plan.totalVnd / plan.budgetVnd) * 100))
      : 0;

  const handleAddProductsToCart = async (
    products: ProductDetail[],
    label: string,
    checkoutShopId?: string
  ) => {
    if (addingCombo || products.length === 0) return;
    setAddingCombo(true);
    let succeeded = 0;
    let failed = 0;
    try {
      for (const prod of products) {
        const ok = await addToCart(prod, 1);
        if (ok) succeeded += 1;
        else failed += 1;
      }
      if (succeeded === 0) {
        return;
      }
      if (failed > 0) {
        showToast(
          `Đã thêm ${succeeded}/${products.length} sản phẩm từ ${label} (${failed} món không thêm được).`,
          'warning'
        );
      } else {
        showToast(`Đã thêm ${succeeded} sản phẩm từ ${label} vào giỏ`, 'success');
      }
      if (checkoutShopId && succeeded > 0) {
        router.push(`/checkout?shopId=${checkoutShopId}`);
      }
    } finally {
      setAddingCombo(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>IntentPilot — Kế hoạch mua sắm</Text>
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
          <StatusBadge
            label={isRealMode ? 'LẬP KẾ HOẠCH MUA SẮM' : 'LẬP KẾ HOẠCH THEO MỤC TIÊU (DEMO)'}
            tone="indigo"
            icon="compass"
          />
          <Text style={styles.heroTitle}>Biến nhu cầu thành giỏ hàng chuẩn ngân sách</Text>
          <Text style={styles.heroSub}>
            Tự động tách nhóm theo Seller (1 Seller / 1 đơn), phát hiện mặt hàng thiếu dữ liệu và cho phép thêm combo chỉ với 1 chạm.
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

        {plan.unfulfilledNeeds.length > 0 && (
          <View style={styles.warnBox}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="alert-circle" size={16} color="#92400E" />
              <Text style={styles.warnTitle}>
                {isRealMode ? 'Mặt hàng chưa tìm thấy trong danh mục hiện có' : 'Mặt hàng chưa có trong Catalog Demo'}
              </Text>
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

          {plan.budgetVnd !== null && (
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
                size="sm"
                variant="dark"
                icon="cart-outline"
                loading={addingCombo}
                disabled={addingCombo}
                onPress={() => void handleAddProductsToCart(plan.selected, 'kế hoạch')}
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
          const ev = isRealMode ? null : getProductEvidenceBreakdown(p.id);
          const hasVisual = Boolean(ev && ev.visualSupportedCount > 0);
          const hasCatalog = Boolean(ev && ev.catalogSupportedCount > 0);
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
                    {hasVisual ? (
                      <StatusBadge label="Video xác thực" tone="evidence" />
                    ) : hasCatalog ? (
                      <StatusBadge label="Thông số Catalog" tone="indigo" />
                    ) : null}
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
              Tách đơn theo Seller ({plan.sellerGroups.length} cửa hàng)
            </Text>
            <View style={{ gap: 10, marginTop: 4 }}>
              {plan.sellerGroups.map((g) => {
                const resolvedShopName =
                  shopNamesById[g.shopId] ??
                  (isRealMode ? formatMobileShopFallback(g.shopId) : g.shopName);
                return (
                <View key={g.shopId} style={styles.sellerBox}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sellerName}>{resolvedShopName}</Text>
                      <Text style={styles.sellerCount}>{g.products.length} sản phẩm trong nhóm</Text>
                    </View>
                    <Text style={styles.sellerAmt}>{formatVND(g.subtotalVnd)}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <AppButton
                      title="Thêm nhóm này vào giỏ"
                      variant="secondary"
                      size="sm"
                      loading={addingCombo}
                      disabled={addingCombo}
                      onPress={() => void handleAddProductsToCart(g.products, resolvedShopName)}
                      style={{ flex: 1 }}
                    />
                    <AppButton
                      title="Checkout shop"
                      size="sm"
                      loading={addingCombo}
                      disabled={addingCombo}
                      onPress={() => void handleAddProductsToCart(g.products, resolvedShopName, g.shopId)}
                    />
                  </View>
                </View>
                );
              })}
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
