import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Switch,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { useAppStore } from '@/features/store/app-store';
import { formatVND } from '@/lib/utils';
import { AppButton, ProductVisual, StatusBadge, EmptyStateView, HeaderCartButton } from '@/components/ui/MobileUI';

const PRESETS = [300000, 500000, 1000000, 2000000];

export default function BudgetGuardianScreen() {
  const { isRealMode, budgetLimitVnd, setBudgetLimitVnd, cartItems, addToCart, showToast, catalogProducts } =
    useAppStore();
  const cartCount = cartItems.reduce((s, i) => s + i.quantity, 0);
  const [input, setInput] = useState(budgetLimitVnd ? String(budgetLimitVnd) : '500000');
  const [filterByRemaining, setFilterByRemaining] = useState(false);

  const parsedBudget = useMemo(() => {
    const n = Number(input.replace(/[^\d]/g, ''));
    return n > 0 ? n : null;
  }, [input]);

  const cartTotal = useMemo(
    () =>
      cartItems.reduce(
        (s, i) => s + (i.product ? Number(i.product.price_amount) * i.quantity : 0),
        0
      ),
    [cartItems]
  );

  const remainingBudget = parsedBudget !== null ? Math.max(0, parsedBudget - cartTotal) : null;
  const effectiveCap = filterByRemaining ? remainingBudget : parsedBudget;
  const usagePct =
    parsedBudget && parsedBudget > 0 ? Math.min(100, Math.round((cartTotal / parsedBudget) * 100)) : 0;
  const overBudget = parsedBudget !== null && cartTotal > parsedBudget;

  const underBudget = useMemo(
    () =>
      catalogProducts.filter(
        (p) => p.in_stock && (effectiveCap === null || Number(p.price_amount) <= effectiveCap)
      ).sort((a, b) => Number(a.price_amount) - Number(b.price_amount)),
    [catalogProducts, effectiveCap]
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Budget Guardian — Ngân sách</Text>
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
        {/* Obsidian Budget Wallet Banner */}
        <View style={[styles.walletBanner, Shadows.floating]}>
          <View style={styles.walletOrb} />
          <View style={styles.rowBetween}>
            <StatusBadge
              label={isRealMode ? 'KIỂM SOÁT NGÂN SÁCH' : 'VÍ KIỂM SOÁT CHI TIÊU (DEMO)'}
              tone="indigo"
              icon="wallet"
            />
            {parsedBudget !== null && (
              <StatusBadge
                label={overBudget ? 'Vượt ngân sách' : `Đã dùng ${usagePct}%`}
                tone={overBudget ? 'error' : 'success'}
              />
            )}
          </View>

          <View style={styles.walletNumbers}>
            <View style={{ flex: 1 }}>
              <Text style={styles.walletLabel}>Giỏ hàng hiện tại</Text>
              <Text style={styles.walletCartAmt}>{formatVND(cartTotal)}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.walletLabel}>Dư địa còn lại</Text>
              <Text
                style={[
                  styles.walletRemainAmt,
                  { color: overBudget ? '#FB7185' : '#34D399' },
                ]}
              >
                {remainingBudget !== null ? formatVND(remainingBudget) : 'Chưa giới hạn'}
              </Text>
            </View>
          </View>

          {parsedBudget !== null && (
            <View style={styles.walletBarTrack}>
              <View
                style={[
                  styles.walletBarFill,
                  {
                    width: `${usagePct}%`,
                    backgroundColor: overBudget ? '#FB7185' : '#34D399',
                  },
                ]}
              />
            </View>
          )}

          <Text style={styles.walletNote}>
            Giá cuối cùng, giảm giá và phí vận chuyển luôn do Backend xác nhận tại Checkout.
          </Text>
        </View>

        {/* Budget Input Card */}
        <View style={[styles.card, Shadows.card]}>
          <Text style={styles.cardTitle}>Thiết lập hạn mức chi tiêu (VND)</Text>
          <TextInput
            value={input}
            onChangeText={setInput}
            keyboardType="numeric"
            placeholder="Ví dụ: 500000"
            placeholderTextColor={Palette.muted}
            style={styles.input}
          />
          <View style={styles.presetRow}>
            {PRESETS.map((v) => (
              <TouchableOpacity
                key={v}
                onPress={() => setInput(String(v))}
                style={[styles.presetBtn, parsedBudget === v && styles.presetBtnActive]}
              >
                <Text style={[styles.presetText, parsedBudget === v && { color: Palette.white }]}>
                  {(v / 1000).toLocaleString('vi-VN')}K
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switchTitle}>Lọc theo ngân sách còn lại sau giỏ hàng</Text>
              <Text style={styles.switchSub}>
                Chỉ hiện món có thể mua thêm mà không vượt mức giới hạn
              </Text>
            </View>
            <Switch
              value={filterByRemaining}
              onValueChange={setFilterByRemaining}
              trackColor={{ false: '#CBD5E1', true: Palette.primary }}
            />
          </View>

          <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
            <AppButton
              title={isRealMode ? 'Lưu hạn mức lọc' : 'Áp dụng vào AI Gợi ý'}
              size="sm"
              icon="checkmark-outline"
              onPress={() => {
                setBudgetLimitVnd(parsedBudget);
                showToast(
                  isRealMode
                    ? 'Đã lưu hạn mức lọc ngân sách trên thiết bị'
                    : 'Đã đồng bộ ngân sách cho AI Gợi ý',
                  'success'
                );
              }}
              style={{ flex: 1 }}
            />
            <AppButton
              title="Xóa hạn mức"
              variant="outline"
              size="sm"
              onPress={() => {
                setInput('');
                setBudgetLimitVnd(null);
                setFilterByRemaining(false);
              }}
            />
          </View>
        </View>

        {/* Eligible Products */}
        <Text style={styles.sectionTitle}>
          Sản phẩm phù hợp hạn mức ({underBudget.length})
        </Text>
        {underBudget.length === 0 ? (
          <EmptyStateView
            icon="wallet-outline"
            title="Không còn dư địa ngân sách cho sản phẩm mới"
            description="Tăng hạn mức chi tiêu hoặc tắt lọc theo dư địa còn lại để xem thêm sản phẩm."
            actionLabel="Xem theo hạn mức gốc"
            onAction={() => setFilterByRemaining(false)}
          />
        ) : (
          underBudget.map((p) => {
            const sharePct =
              parsedBudget && parsedBudget > 0
                ? Math.round((Number(p.price_amount) / parsedBudget) * 100)
                : null;
            return (
              <View key={p.id} style={[styles.prodRow, Shadows.card]}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => router.push(`/product/${p.id}`)}
                  accessibilityRole="button"
                  accessibilityLabel={`Xem chi tiết ${p.name}`}
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}
                >
                  <ProductVisual
                    productId={p.id}
                    categoryId={p.category_id}
                    thumbnailUrl={p.thumbnail_url}
                    size={48}
                    iconSize={23}
                    borderRadius={Radius.md}
                  />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.prodName} numberOfLines={1}>
                      {p.name}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={styles.prodPrice}>{formatVND(p.price_amount)}</Text>
                      {sharePct !== null && (
                        <Text style={styles.shareText}>{sharePct}% ngân sách</Text>
                      )}
                    </View>
                  </View>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => addToCart(p, 1)}
                  accessibilityRole="button"
                  accessibilityLabel={`Thêm ${p.name} vào giỏ`}
                  style={styles.addBtn}
                >
                  <Ionicons name="add" size={20} color={Palette.white} />
                </TouchableOpacity>
              </View>
            );
          })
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
  walletBanner: {
    backgroundColor: Palette.obsidian,
    borderRadius: Radius.xxl,
    padding: Spacing.xl,
    gap: 12,
    overflow: 'hidden',
  },
  walletOrb: {
    position: 'absolute',
    top: -35,
    right: -30,
    width: 140,
    height: 140,
    borderRadius: 999,
    backgroundColor: 'rgba(16,185,129,0.22)',
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  walletNumbers: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  walletLabel: { fontSize: 11, color: '#94A3B8', fontWeight: '600' },
  walletCartAmt: { fontSize: 22, fontWeight: '900', color: Palette.white, marginTop: 2 },
  walletRemainAmt: { fontSize: 18, fontWeight: '900', marginTop: 2 },
  walletBarTrack: {
    height: 7,
    borderRadius: 99,
    backgroundColor: 'rgba(255,255,255,0.14)',
    overflow: 'hidden',
  },
  walletBarFill: { height: '100%', borderRadius: 99 },
  walletNote: { fontSize: 11, color: '#94A3B8', lineHeight: 16 },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.lg,
    gap: 10,
  },
  cardTitle: { ...Typography.h3, color: Palette.text },
  input: {
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.background,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    fontWeight: '800',
    color: Palette.text,
  },
  presetRow: { flexDirection: 'row', gap: 8 },
  presetBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: Radius.md,
    backgroundColor: Palette.surfaceMuted,
    alignItems: 'center',
  },
  presetBtnActive: { backgroundColor: Palette.obsidian },
  presetText: { fontSize: 12, fontWeight: '700', color: Palette.text },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 4,
  },
  switchTitle: { fontSize: 13, fontWeight: '700', color: Palette.text },
  switchSub: { fontSize: 11, color: Palette.muted, marginTop: 1 },
  sectionTitle: { ...Typography.h2, color: Palette.text },
  prodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.md,
  },
  prodName: { fontSize: 13, fontWeight: '700', color: Palette.text },
  prodPrice: { fontSize: 14, fontWeight: '900', color: Palette.primaryDark },
  shareText: { fontSize: 11, color: Palette.muted, fontWeight: '600' },
  addBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    backgroundColor: Palette.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
