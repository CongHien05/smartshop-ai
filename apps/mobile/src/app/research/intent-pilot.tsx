import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography } from '@/theme/tokens';
import { planMobileShoppingMission, REQUIREMENT_OPTIONS } from '@/lib/recommendation-engine';
import { useAppStore } from '@/features/store/app-store';
import { formatVND } from '@/lib/utils';
import { AppButton } from '@/components/ui/MobileUI';

const SAMPLE_MISSIONS = [
  'Tôi có 2 triệu đồng và muốn mua tai nghe, webcam và đèn bàn để học online.',
  'Ngân sách 900k cho set chạy bộ: giày thể thao và quần jogger.',
];

export default function IntentPilotMobileScreen() {
  const { setCompareIds, mustHaveRequirements, toggleMustHaveReq } = useAppStore();
  const [missionText, setMissionText] = useState(SAMPLE_MISSIONS[0]);
  const [budgetText, setBudgetText] = useState('');

  const plan = useMemo(() => {
    const b = Number(budgetText.replace(/[^\d]/g, ''));
    return planMobileShoppingMission({
      missionText,
      budgetVnd: b > 0 ? b : null,
      mustHaveRequirements,
    });
  }, [missionText, budgetText, mustHaveRequirements]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>IntentPilot — Kế hoạch mua sắm</Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Mô tả mục tiêu mua sắm</Text>
          <TextInput
            value={missionText}
            onChangeText={setMissionText}
            multiline
            numberOfLines={3}
            style={styles.textarea}
          />
          <View style={{ gap: 6, marginTop: 8 }}>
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
          </View>

          <Text style={[styles.subLabel, { marginTop: 12 }]}>Ngân sách tối đa (để trống nếu lấy từ câu trên):</Text>
          <TextInput
            value={budgetText}
            onChangeText={setBudgetText}
            keyboardType="numeric"
            placeholder={
              plan.budgetVnd ? `Đang nhận diện: ${formatVND(plan.budgetVnd)}` : 'Ví dụ: 2000000'
            }
            style={styles.input}
          />

          <Text style={[styles.subLabel, { marginTop: 10 }]}>Yêu cầu kỹ thuật:</Text>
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
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {plan.unfulfilledNeeds.length > 0 && (
          <View style={styles.warnBox}>
            <Text style={styles.warnTitle}>Mặt hàng chưa có trong Catalog Demo</Text>
            {plan.unfulfilledNeeds.map((w, i) => (
              <Text key={i} style={styles.warnLine}>
                • {w}
              </Text>
            ))}
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Tổng quan &amp; Đánh đổi</Text>
          <Text style={styles.total}>Tổng ước tính: {formatVND(plan.totalVnd)}</Text>
          {plan.budgetVnd !== null && (
            <Text
              style={[
                styles.budgetState,
                { color: plan.withinBudget ? Palette.success : Palette.error },
              ]}
            >
              {plan.withinBudget
                ? `Còn dư ngân sách: ${formatVND(plan.budgetVnd - plan.totalVnd)}`
                : `Vượt ngân sách: ${formatVND(plan.totalVnd - plan.budgetVnd)}`}
            </Text>
          )}
          {plan.tradeOffs.map((t, i) => (
            <Text key={i} style={styles.tradeOff}>
              • {t}
            </Text>
          ))}
          {plan.selected.length >= 2 && (
            <AppButton
              title="Đưa các sản phẩm này vào So sánh"
              variant="secondary"
              size="sm"
              onPress={() => {
                setCompareIds(plan.selected.map((p) => p.id).slice(0, 4));
                router.push('/research/compare');
              }}
              style={{ marginTop: 8 }}
            />
          )}
        </View>

        {plan.selected.map((p) => (
          <TouchableOpacity
            key={p.id}
            onPress={() => router.push(`/product/${p.id}`)}
            style={styles.card}
          >
            <Text style={styles.prodName}>{p.name}</Text>
            <Text style={styles.prodPrice}>{formatVND(p.price_amount)}</Text>
            <Text style={styles.meta}>Xem chi tiết &amp; bằng chứng TrustLens →</Text>
          </TouchableOpacity>
        ))}

        {plan.sellerGroups.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Nhóm đơn theo Seller ({plan.sellerGroups.length})</Text>
            {plan.sellerGroups.map((g) => (
              <View key={g.shopId} style={styles.sellerRow}>
                <Text style={styles.sellerName}>{g.shopName}</Text>
                <Text style={styles.sellerAmt}>{formatVND(g.subtotalVnd)}</Text>
              </View>
            ))}
          </View>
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
  textarea: {
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.md,
    padding: 10,
    fontSize: 13,
    color: Palette.text,
    minHeight: 70,
    textAlignVertical: 'top',
  },
  samplePill: { backgroundColor: Palette.surfaceMuted, padding: 8, borderRadius: Radius.sm },
  sampleText: { fontSize: 11, color: Palette.textSecondary, fontWeight: '600' },
  subLabel: { fontSize: 12, fontWeight: '700', color: Palette.textSecondary },
  input: {
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: Palette.text,
  },
  reqWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  reqChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.md,
    backgroundColor: Palette.surfaceMuted,
  },
  reqChipActive: { backgroundColor: Palette.primary },
  reqText: { fontSize: 11, fontWeight: '600', color: Palette.textSecondary },
  warnBox: {
    backgroundColor: Palette.warningBg,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#FCD34D',
    gap: 3,
  },
  warnTitle: { fontSize: 12, fontWeight: '800', color: '#92400E' },
  warnLine: { fontSize: 12, color: '#92400E' },
  total: { fontSize: 18, fontWeight: '900', color: Palette.primaryDark },
  budgetState: { fontSize: 12, fontWeight: '700' },
  tradeOff: { fontSize: 12, color: Palette.textSecondary, lineHeight: 17 },
  prodName: { fontSize: 14, fontWeight: '700', color: Palette.text },
  prodPrice: { fontSize: 14, fontWeight: '800', color: Palette.primary },
  meta: { fontSize: 11, color: Palette.primary, fontWeight: '600' },
  sellerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: Palette.surfaceMuted,
  },
  sellerName: { fontSize: 13, fontWeight: '600', color: Palette.text },
  sellerAmt: { fontSize: 13, fontWeight: '800', color: Palette.primaryDark },
});
