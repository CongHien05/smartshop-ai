import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { runMobileEvaluationSummary } from '@/lib/recommendation-engine';
import { ENABLE_EXPERIMENTAL_FRAME2SHOP } from '@/lib/evidence/frame2shop-adapter';
import { formatVND } from '@/lib/utils';
import { StatusBadge, ProductVisual } from '@/components/ui/MobileUI';

export default function AiLabMobileScreen() {
  const metrics = useMemo(() => runMobileEvaluationSummary(), []);
  const [selectedScId, setSelectedScId] = useState(metrics.scenarioRuns[0]?.id ?? 'sc-1');

  const activeScenario =
    metrics.scenarioRuns.find((s) => s.id === selectedScId) ?? metrics.scenarioRuns[0];

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>AI Evaluation Lab</Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.heroBanner, Shadows.floating]}>
          <View style={styles.heroOrb} />
          <StatusBadge label="ĐÁNH GIÁ TRỰC TIẾP TRÊN DỮ LIỆU DEMO" tone="indigo" icon="flask" />
          <Text style={styles.heroTitle}>Kiểm chứng 4 mô hình xếp hạng trên thiết bị</Text>
          <Text style={styles.heroSub}>
            Toàn bộ chỉ số Precision@4, NDCG@4, Vi phạm ngân sách và Thiếu bằng chứng được tính thực tế theo thời gian chạy, không hardcode số đẹp.
          </Text>
        </View>

        <View style={styles.grid}>
          <View style={[styles.metricBox, Shadows.card]}>
            <Text style={styles.metricLabel}>Model D Precision@4</Text>
            <Text style={styles.metricVal}>{metrics.avgPrecisionAt4.toFixed(3)}</Text>
          </View>
          <View style={[styles.metricBox, Shadows.card]}>
            <Text style={styles.metricLabel}>Vi phạm ngân sách</Text>
            <Text style={[styles.metricVal, { color: Palette.emerald }]}>
              {(metrics.budgetViolationRate * 100).toFixed(1)}%
            </Text>
          </View>
          <View style={[styles.metricBox, Shadows.card]}>
            <Text style={styles.metricLabel}>Sản phẩm / Video</Text>
            <Text style={styles.metricVal}>
              {metrics.catalogSize} / {metrics.videoCount}
            </Text>
          </View>
          <View style={[styles.metricBox, Shadows.card]}>
            <Text style={styles.metricLabel}>Tuyên bố TrustLens</Text>
            <Text style={styles.metricVal}>{metrics.claimCount}</Text>
          </View>
        </View>

        {/* 4 Models Bar Comparison */}
        <View style={[styles.card, Shadows.card]}>
          <Text style={styles.cardTitle}>So sánh Baseline A/B vs Model C/D (V3–V4)</Text>
          <View style={{ gap: 12, marginTop: 6 }}>
            {metrics.models.map((m) => {
              const pPct = Math.round(m.precisionAt4 * 100);
              const isV4 = m.id === 'model_d_v4';
              return (
                <View key={m.id} style={[styles.modelRow, isV4 && styles.modelRowHighlight]}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.modelName}>{m.name}</Text>
                    <Text style={styles.modelScore}>P@4: {m.precisionAt4.toFixed(3)}</Text>
                  </View>
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          width: `${pPct}%`,
                          backgroundColor: isV4 ? Palette.primary : '#818CF8',
                        },
                      ]}
                    />
                  </View>
                  <Text style={styles.modelMeta}>
                    NDCG@4: {m.ndcgAt4.toFixed(3)} · Vi phạm ngân sách:{' '}
                    {(m.budgetViolationRate * 100).toFixed(0)}% · Thiếu bằng chứng:{' '}
                    {(m.unsupportedRate * 100).toFixed(0)}%
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* Interactive Scenario Inspector */}
        <View style={[styles.card, Shadows.card]}>
          <Text style={styles.cardTitle}>Kiểm chứng theo kịch bản (1-Chạm)</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 6 }}>
            {metrics.scenarioRuns.map((sc) => {
              const active = sc.id === activeScenario?.id;
              return (
                <TouchableOpacity
                  key={sc.id}
                  onPress={() => setSelectedScId(sc.id)}
                  style={[styles.scChip, active && styles.scChipActive]}
                >
                  <Text style={[styles.scText, active && { color: Palette.white }]}>{sc.name}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {activeScenario && (
            <View style={{ gap: 8, marginTop: 10 }}>
              {activeScenario.topResults.map((res, idx) => (
                <TouchableOpacity
                  key={res.product.id}
                  onPress={() => router.push(`/product/${res.product.id}`)}
                  style={styles.resBox}
                >
                  <View style={styles.resTop}>
                    <ProductVisual
                      productId={res.product.id}
                      categoryId={res.product.category_id}
                      size={40}
                      iconSize={19}
                      borderRadius={Radius.md}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.resTitle} numberOfLines={1}>
                        #{idx + 1} {res.product.name}
                      </Text>
                      <Text style={styles.resPrice}>{formatVND(res.product.price_amount)}</Text>
                    </View>
                    <StatusBadge label={`Điểm ${res.rawScore}`} tone="indigo" />
                  </View>
                  <Text style={styles.resReason}>{res.reason}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        <View style={[styles.card, Shadows.card]}>
          <Text style={styles.cardTitle}>Minh bạch học thuật</Text>
          <Text style={styles.sub}>
            • Đây là thuật toán xếp hạng heuristic có trọng số cấu hình được, không phải mạng nơ-ron huấn luyện trên log thật.{'\n'}
            • Tập dữ liệu Demo nhỏ ({metrics.catalogSize} sản phẩm) nên chỉ phản ánh độ chính xác trên các kịch bản tổng hợp đã gán nhãn.{'\n'}
            • Frame2Shop (truy xuất vùng khung hình):{' '}
            {ENABLE_EXPERIMENTAL_FRAME2SHOP ? 'EXPERIMENTAL ON' : 'Đang tắt mặc định (Gated OFF — chờ clip sản phẩm thật)'}.
          </Text>
        </View>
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
  heroBanner: {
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
    backgroundColor: 'rgba(139,92,246,0.3)',
  },
  heroTitle: { ...Typography.h1, color: Palette.white, marginTop: 2 },
  heroSub: { fontSize: 12, color: '#CBD5E1', lineHeight: 17 },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.lg,
    gap: 6,
  },
  cardTitle: { ...Typography.h3, color: Palette.text },
  sub: { fontSize: 12, color: Palette.textSecondary, lineHeight: 18 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md },
  metricBox: {
    width: '47%',
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.lg,
  },
  metricLabel: { fontSize: 11, color: Palette.muted, fontWeight: '600' },
  metricVal: { fontSize: 22, fontWeight: '900', color: Palette.primaryDark, marginTop: 4 },
  modelRow: {
    padding: Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: Palette.background,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    gap: 6,
  },
  modelRowHighlight: {
    backgroundColor: Palette.primaryLight,
    borderColor: '#C7D2FE',
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modelName: { fontSize: 13, fontWeight: '800', color: Palette.text },
  modelScore: { fontSize: 12, fontWeight: '800', color: Palette.primaryDark },
  barTrack: {
    height: 7,
    borderRadius: 99,
    backgroundColor: 'rgba(15,23,42,0.08)',
    overflow: 'hidden',
  },
  barFill: { height: '100%', borderRadius: 99 },
  modelMeta: { fontSize: 11, color: Palette.textSecondary },
  scChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surfaceMuted,
  },
  scChipActive: { backgroundColor: Palette.obsidian },
  scText: { fontSize: 11, fontWeight: '700', color: Palette.textSecondary },
  resBox: {
    padding: Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: Palette.background,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    gap: 6,
  },
  resTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  resTitle: { fontSize: 13, fontWeight: '700', color: Palette.text },
  resPrice: { fontSize: 12, fontWeight: '800', color: Palette.primaryDark },
  resReason: { fontSize: 11, color: Palette.textSecondary, lineHeight: 16 },
});
