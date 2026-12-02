import React, { useState, useMemo } from 'react';
import { View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography } from '@/theme/tokens';
import { MOCK_PRODUCTS } from '@/lib/mocks/catalog';
import { useAppStore } from '@/features/store/app-store';
import { formatVND } from '@/lib/utils';
import { AppButton } from '@/components/ui/MobileUI';

const PRESETS = [300000, 500000, 1000000, 2000000];

export default function BudgetGuardianScreen() {
  const { budgetLimitVnd, setBudgetLimitVnd, cartItems, showToast } = useAppStore();
  const [input, setInput] = useState(budgetLimitVnd ? String(budgetLimitVnd) : '500000');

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

  const underBudget = useMemo(
    () =>
      MOCK_PRODUCTS.filter(
        (p) => p.in_stock && (parsedBudget === null || Number(p.price_amount) <= parsedBudget)
      ).sort((a, b) => Number(a.price_amount) - Number(b.price_amount)),
    [parsedBudget]
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Budget Guardian — Ngân sách</Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Đặt giới hạn chi tiêu (VND)</Text>
          <TextInput
            value={input}
            onChangeText={setInput}
            keyboardType="numeric"
            placeholder="Ví dụ: 500000"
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
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            <AppButton
              title="Áp dụng vào AI Gợi ý"
              size="sm"
              onPress={() => {
                setBudgetLimitVnd(parsedBudget);
                showToast('Đã đồng bộ ngân sách cho AI Gợi ý', 'success');
              }}
              style={{ flex: 1 }}
            />
            <AppButton
              title="Xóa"
              variant="outline"
              size="sm"
              onPress={() => {
                setInput('');
                setBudgetLimitVnd(null);
              }}
            />
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Ước tính Giỏ hàng Demo</Text>
          <Text style={styles.cartAmt}>{formatVND(cartTotal)}</Text>
          {parsedBudget !== null && (
            <Text
              style={[
                styles.status,
                { color: cartTotal > parsedBudget ? Palette.error : Palette.success },
              ]}
            >
              {cartTotal > parsedBudget
                ? `Vượt ngân sách ${formatVND(cartTotal - parsedBudget)}`
                : `Nằm trong ngân sách ${formatVND(parsedBudget)}`}
            </Text>
          )}
          <Text style={styles.note}>
            Giá cuối cùng và phí vận chuyển luôn do Backend xác nhận tại Checkout.
          </Text>
        </View>

        <Text style={styles.sectionTitle}>
          Sản phẩm phù hợp ngân sách ({underBudget.length})
        </Text>
        {underBudget.map((p) => (
          <TouchableOpacity
            key={p.id}
            onPress={() => router.push(`/product/${p.id}`)}
            style={styles.prodRow}
          >
            <Text style={styles.prodName}>{p.name}</Text>
            <Text style={styles.prodPrice}>{formatVND(p.price_amount)}</Text>
          </TouchableOpacity>
        ))}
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
    gap: 8,
  },
  cardTitle: { ...Typography.h3, color: Palette.text },
  input: {
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    fontWeight: '700',
    color: Palette.text,
  },
  presetRow: { flexDirection: 'row', gap: 8 },
  presetBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.md,
    backgroundColor: Palette.surfaceMuted,
  },
  presetBtnActive: { backgroundColor: Palette.primary },
  presetText: { fontSize: 12, fontWeight: '700', color: Palette.textSecondary },
  cartAmt: { fontSize: 20, fontWeight: '900', color: Palette.primaryDark },
  status: { fontSize: 12, fontWeight: '700' },
  note: { fontSize: 11, color: Palette.muted },
  sectionTitle: { ...Typography.h2, color: Palette.text },
  prodRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Palette.surface,
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Palette.border,
  },
  prodName: { fontSize: 13, fontWeight: '700', color: Palette.text, flex: 1, marginRight: 8 },
  prodPrice: { fontSize: 13, fontWeight: '900', color: Palette.primary },
});
