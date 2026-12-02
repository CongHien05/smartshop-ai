import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Switch,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { MOCK_CATEGORIES, MOCK_PRODUCTS } from '@/lib/mocks/catalog';
import { buildDemoAiAnswer } from '@/lib/recommendation-engine';
import type { AiAnswer, FairFeedControls } from '@/lib/types';
import { useAppStore } from '@/features/store/app-store';
import { formatVND } from '@/lib/utils';
import { DemoBanner, AppButton, StatusBadge, ProductVisual } from '@/components/ui/MobileUI';

const QUICK_QUERIES = [
  'Tai nghe dưới 500k',
  'Đèn bàn học dưới 300k',
  'Giày chạy bộ hoặc quần jogger',
];

const FAIRFEED_PRESETS: { label: string; values: Partial<FairFeedControls> }[] = [
  {
    label: 'Cân bằng 1.0x',
    values: {
      personalRelevance: 1.0,
      priceSuitability: 1.0,
      discoveryDiversity: 1.0,
      evidenceQuality: 1.0,
      repetitionAvoidance: 1.0,
    },
  },
  {
    label: 'Ưu tiên TrustLens',
    values: {
      evidenceQuality: 2.0,
      personalRelevance: 1.0,
      priceSuitability: 0.8,
      discoveryDiversity: 1.0,
      repetitionAvoidance: 1.0,
    },
  },
  {
    label: 'Tiết kiệm ngân sách',
    values: {
      priceSuitability: 2.0,
      evidenceQuality: 1.2,
      personalRelevance: 0.8,
      discoveryDiversity: 1.0,
      repetitionAvoidance: 1.0,
    },
  },
];

export default function AiShoppingScreen() {
  const {
    consentGranted,
    setConsentGranted,
    signals,
    clearSignals,
    preferredCategoryIds,
    togglePreferredCategory,
    budgetLimitVnd,
    fairFeed,
    updateFairFeed,
    resetFairFeed,
    recommendations,
    toggleCompareProduct,
  } = useAppStore();

  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<AiAnswer | null>(null);
  const [expandedProdId, setExpandedProdId] = useState<string | null>(null);
  const [fairFeedOpen, setFairFeedOpen] = useState(true);
  const [fairFeedChangeNote, setFairFeedChangeNote] = useState<string | null>(null);

  const handleAsk = (q?: string) => {
    const query = (q ?? question).trim();
    if (!query) return;
    setQuestion(query);
    const res = buildDemoAiAnswer(query, budgetLimitVnd);
    setAnswer(res);
  };

  const adjustFairFeed = (key: keyof typeof fairFeed, label: string, delta: number) => {
    const nextVal = Math.max(0, Math.min(2, Math.round((fairFeed[key] + delta) * 10) / 10));
    updateFairFeed({ [key]: nextVal });
    setFairFeedChangeNote(`Đã cập nhật "${label}" thành ${nextVal.toFixed(1)}x`);
  };

  const applyPreset = (label: string, values: Partial<FairFeedControls>) => {
    updateFairFeed(values);
    setFairFeedChangeNote(`Đang áp dụng chế độ "${label}"`);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <DemoBanner />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* AI Concierge Header Banner */}
        <View style={[styles.aiBanner, Shadows.card]}>
          <View style={styles.aiBannerOrb} />
          <StatusBadge label="Heuristic Minh Bạch · Không Hộp Đen" tone="indigo" icon="sparkles" />
          <Text style={styles.h1}>AI Shopping &amp; FairFeed</Text>
          <Text style={styles.subtitle}>
            Tư vấn sản phẩm có trích dẫn thông số, tự điều khiển trọng số xếp hạng và xem giải thích từng điểm số.
          </Text>

          <View style={styles.navGrid}>
            {[
              { label: 'TrustLens Hub', route: '/research/trustlens' as const, icon: 'shield-checkmark-outline' as const },
              { label: 'IntentPilot', route: '/research/intent-pilot' as const, icon: 'compass-outline' as const },
              { label: 'So sánh', route: '/research/compare' as const, icon: 'git-compare-outline' as const },
              { label: 'Ngân sách', route: '/research/budget' as const, icon: 'wallet-outline' as const },
              { label: 'AI Lab', route: '/research/ai-lab' as const, icon: 'flask-outline' as const },
            ].map((btn) => (
              <TouchableOpacity
                key={btn.route}
                onPress={() => router.push(btn.route)}
                style={styles.navChip}
              >
                <Ionicons name={btn.icon} size={14} color="#C7D2FE" />
                <Text style={styles.navChipText}>{btn.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* AI Chat Box */}
        <View style={[styles.card, Shadows.card]}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.iconCircle}>
              <Ionicons name="chatbubbles-outline" size={16} color={Palette.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>Tư vấn tìm sản phẩm (Demo)</Text>
              <Text style={styles.caption}>Lọc theo ngân sách &amp; từ khóa trên catalog hiện có</Text>
            </View>
          </View>

          <View style={styles.chatInputRow}>
            <TextInput
              value={question}
              onChangeText={setQuestion}
              placeholder="Ví dụ: Tai nghe dưới 500k..."
              placeholderTextColor={Palette.muted}
              style={styles.chatInput}
              returnKeyType="send"
              onSubmitEditing={() => handleAsk()}
            />
            <AppButton title="Hỏi AI" size="sm" icon="send" onPress={() => handleAsk()} />
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 10 }}>
            {QUICK_QUERIES.map((q) => (
              <TouchableOpacity key={q} onPress={() => handleAsk(q)} style={styles.queryPill}>
                <Text style={styles.queryPillText}>{q}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {answer && (
            <View style={styles.answerBox}>
              <View style={styles.answerBubble}>
                <Ionicons name="sparkles" size={14} color={Palette.primary} style={{ marginTop: 2 }} />
                <Text style={styles.answerMsg}>{answer.message}</Text>
              </View>
              {answer.products.map((p) => {
                const full = MOCK_PRODUCTS.find((x) => x.id === p.id);
                return (
                  <View key={p.id} style={styles.answerProdRow}>
                    <ProductVisual
                      productId={p.id}
                      categoryId={full?.category_id ?? 'cat-01'}
                      size={44}
                      iconSize={21}
                      borderRadius={Radius.md}
                    />
                    <TouchableOpacity
                      onPress={() => router.push(`/product/${p.id}`)}
                      style={{ flex: 1 }}
                    >
                      <Text style={styles.answerProdName} numberOfLines={1}>
                        {p.name}
                      </Text>
                      <Text style={styles.answerProdPrice}>{formatVND(p.price_amount)}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => toggleCompareProduct(p.id)}
                      style={styles.compareSmallBtn}
                    >
                      <Text style={styles.compareSmallText}>+ So sánh</Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* FairFeed Algorithm Control Center */}
        <View style={[styles.card, Shadows.card]}>
          <TouchableOpacity
            onPress={() => setFairFeedOpen((o) => !o)}
            style={styles.fairFeedHeader}
          >
            <View style={styles.cardHeaderRow}>
              <View style={[styles.iconCircle, { backgroundColor: '#F5F3FF' }]}>
                <Ionicons name="options" size={16} color={Palette.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>FairFeed — Kiểm soát thuật toán</Text>
                <Text style={styles.caption}>Chạm + / - hoặc chọn nhanh cấu hình xếp hạng</Text>
              </View>
            </View>
            <Ionicons
              name={fairFeedOpen ? 'chevron-up' : 'chevron-down'}
              size={20}
              color={Palette.primary}
            />
          </TouchableOpacity>

          {fairFeedOpen && (
            <View style={{ marginTop: 12, gap: 12 }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {FAIRFEED_PRESETS.map((preset) => (
                  <TouchableOpacity
                    key={preset.label}
                    onPress={() => applyPreset(preset.label, preset.values)}
                    style={styles.presetChip}
                  >
                    <Text style={styles.presetChipText}>{preset.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {(
                [
                  { key: 'personalRelevance', label: 'Độ liên quan cá nhân', color: '#4F46E5' },
                  { key: 'priceSuitability', label: 'Phù hợp ngân sách / giá', color: '#059669' },
                  { key: 'discoveryDiversity', label: 'Khám phá đa dạng', color: '#8B5CF6' },
                  { key: 'evidenceQuality', label: 'Chất lượng bằng chứng TrustLens', color: '#0284C7' },
                  { key: 'repetitionAvoidance', label: 'Tránh lặp danh mục', color: '#D97706' },
                ] as const
              ).map((ctrl) => {
                const ratioPct = Math.round((fairFeed[ctrl.key] / 2) * 100);
                return (
                  <View key={ctrl.key} style={styles.stepperItem}>
                    <View style={styles.stepperRow}>
                      <Text style={styles.stepperLabel}>{ctrl.label}</Text>
                      <View style={styles.stepperControls}>
                        <TouchableOpacity
                          onPress={() => adjustFairFeed(ctrl.key, ctrl.label, -0.4)}
                          style={styles.stepBtn}
                        >
                          <Ionicons name="remove" size={14} color={Palette.text} />
                        </TouchableOpacity>
                        <Text style={styles.stepValue}>{fairFeed[ctrl.key].toFixed(1)}x</Text>
                        <TouchableOpacity
                          onPress={() => adjustFairFeed(ctrl.key, ctrl.label, 0.4)}
                          style={styles.stepBtn}
                        >
                          <Ionicons name="add" size={14} color={Palette.text} />
                        </TouchableOpacity>
                      </View>
                    </View>
                    <View style={styles.ffBarTrack}>
                      <View
                        style={[
                          styles.ffBarFill,
                          { width: `${ratioPct}%`, backgroundColor: ctrl.color },
                        ]}
                      />
                    </View>
                  </View>
                );
              })}

              <View style={styles.fairFeedFooter}>
                {fairFeedChangeNote ? (
                  <Text style={styles.changeNote}>{fairFeedChangeNote}</Text>
                ) : (
                  <Text style={styles.caption}>Thứ hạng bên dưới tự động cập nhật</Text>
                )}
                <TouchableOpacity
                  onPress={() => {
                    resetFairFeed();
                    setFairFeedChangeNote('Đã đặt lại mặc định 1.0x');
                  }}
                >
                  <Text style={styles.resetText}>Đặt lại</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>

        {/* Privacy Opt-in & Preferences */}
        <View style={[styles.card, Shadows.card]}>
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>Cá nhân hóa theo Video (Opt-in)</Text>
              <Text style={styles.caption}>
                {consentGranted
                  ? `Đang bật · ${signals.length} tín hiệu video trong phiên`
                  : 'Đang tắt mặc định — không theo dõi khi chưa có sự đồng ý'}
              </Text>
            </View>
            <Switch
              value={consentGranted}
              onValueChange={setConsentGranted}
              trackColor={{ false: '#CBD5E1', true: Palette.primary }}
            />
          </View>

          {consentGranted && signals.length > 0 && (
            <TouchableOpacity onPress={clearSignals} style={styles.clearLinkWrap}>
              <Text style={styles.clearLink}>Xóa toàn bộ tín hiệu xem video</Text>
            </TouchableOpacity>
          )}

          <Text style={[styles.subLabel, { marginTop: 12 }]}>Danh mục bạn quan tâm:</Text>
          <View style={styles.catWrap}>
            {MOCK_CATEGORIES.map((cat) => {
              const active = preferredCategoryIds.includes(cat.id);
              return (
                <TouchableOpacity
                  key={cat.id}
                  onPress={() => togglePreferredCategory(cat.id)}
                  style={[styles.catChip, active && styles.catChipActive]}
                >
                  <Text style={[styles.catChipText, active && { color: Palette.white }]}>
                    {active ? '✓ ' : '+ '}
                    {cat.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Explainable Recommendations List */}
        <View style={{ gap: 10 }}>
          <View style={styles.recSectionHead}>
            <Text style={styles.sectionTitle}>
              Xếp hạng Gợi ý ({recommendations.length} SP)
            </Text>
            <StatusBadge label="Heuristic minh bạch" tone="neutral" />
          </View>

          {recommendations.map((rec, idx) => {
            const expanded = expandedProdId === rec.product.id;
            const maxContrib = Math.max(
              1,
              ...rec.contributions.map((c) => Math.abs(c.points))
            );
            return (
              <View key={rec.product.id} style={[styles.recCard, Shadows.card]}>
                <TouchableOpacity
                  onPress={() => router.push(`/product/${rec.product.id}`)}
                  style={styles.recTop}
                >
                  <View style={[styles.rankBadge, idx === 0 && styles.rankBadgeTop]}>
                    <Text style={[styles.rankText, idx === 0 && { color: Palette.white }]}>
                      #{idx + 1}
                    </Text>
                  </View>
                  <ProductVisual
                    productId={rec.product.id}
                    categoryId={rec.product.category_id}
                    size={44}
                    iconSize={21}
                    borderRadius={Radius.md}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.recName} numberOfLines={1}>
                      {rec.product.name}
                    </Text>
                    <Text style={styles.recPrice}>
                      {formatVND(rec.product.price_amount)} · {rec.matchedCategory}
                    </Text>
                  </View>
                  <StatusBadge label={`${Math.round(rec.score * 100)}%`} tone="indigo" />
                </TouchableOpacity>

                <Text style={styles.recReason}>{rec.reason}</Text>

                <TouchableOpacity
                  onPress={() => setExpandedProdId(expanded ? null : rec.product.id)}
                  style={styles.explainTrigger}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Ionicons
                      name={expanded ? 'chevron-up-circle' : 'analytics-outline'}
                      size={15}
                      color={Palette.primary}
                    />
                    <Text style={styles.explainTriggerText}>
                      {expanded ? 'Ẩn chi tiết phân rã điểm' : 'Tại sao tôi thấy sản phẩm này?'}
                    </Text>
                  </View>
                  <Text style={styles.rawScoreText}>Tổng thô: {rec.rawScore}</Text>
                </TouchableOpacity>

                {expanded && (
                  <View style={styles.breakdownBox}>
                    {rec.contributions.map((c) => {
                      const barPct = Math.min(
                        100,
                        Math.round((Math.abs(c.points) / maxContrib) * 100)
                      );
                      const isPos = c.points >= 0;
                      return (
                        <View key={c.key} style={{ gap: 3 }}>
                          <View style={styles.contribRow}>
                            <Text style={styles.contribLabel}>{c.label}</Text>
                            <Text
                              style={[
                                styles.contribPoints,
                                { color: isPos ? Palette.emerald : Palette.rose },
                              ]}
                            >
                              {isPos ? `+${c.points}` : c.points}
                            </Text>
                          </View>
                          <View style={styles.contribBarTrack}>
                            <View
                              style={[
                                styles.contribBarFill,
                                {
                                  width: `${barPct}%`,
                                  backgroundColor: isPos ? Palette.emerald : Palette.rose,
                                },
                              ]}
                            />
                          </View>
                        </View>
                      );
                    })}
                    {rec.missingInfo.length > 0 && (
                      <Text style={styles.missingText}>
                        Thông tin còn thiếu: {rec.missingInfo.join(', ')}
                      </Text>
                    )}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Palette.background },
  content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: 32 },
  aiBanner: {
    backgroundColor: Palette.obsidian,
    borderRadius: Radius.xxl,
    padding: Spacing.xl,
    gap: 8,
    overflow: 'hidden',
  },
  aiBannerOrb: {
    position: 'absolute',
    top: -40,
    right: -30,
    width: 140,
    height: 140,
    borderRadius: 999,
    backgroundColor: 'rgba(139,92,246,0.28)',
  },
  h1: { ...Typography.hero, color: Palette.white, marginTop: 4 },
  subtitle: { ...Typography.caption, color: '#CBD5E1', lineHeight: 18 },
  navGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  navChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radius.pill,
  },
  navChipText: { fontSize: 12, fontWeight: '700', color: Palette.white },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.lg,
  },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: Radius.md,
    backgroundColor: Palette.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { ...Typography.h3, color: Palette.text },
  caption: { fontSize: 12, color: Palette.muted, marginTop: 1 },
  chatInputRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  chatInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.background,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: Palette.text,
  },
  queryPill: {
    backgroundColor: Palette.primaryLight,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  queryPillText: { fontSize: 11, fontWeight: '700', color: Palette.primaryDark },
  answerBox: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Palette.borderSubtle,
    gap: 8,
  },
  answerBubble: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: Palette.primaryLight,
    borderRadius: Radius.md,
    padding: 10,
  },
  answerMsg: { fontSize: 13, color: Palette.primaryDark, lineHeight: 18, flex: 1, fontWeight: '500' },
  answerProdRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: Radius.lg,
    backgroundColor: Palette.background,
    borderWidth: 1,
    borderColor: Palette.border,
  },
  answerProdName: { fontSize: 13, fontWeight: '700', color: Palette.text },
  answerProdPrice: { fontSize: 13, fontWeight: '800', color: Palette.primaryDark, marginTop: 2 },
  compareSmallBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.sm,
    backgroundColor: Palette.primaryLight,
  },
  compareSmallText: { fontSize: 11, fontWeight: '700', color: Palette.primaryDark },
  presetChip: {
    backgroundColor: Palette.surfaceMuted,
    borderWidth: 1,
    borderColor: Palette.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  presetChipText: { fontSize: 11, fontWeight: '700', color: Palette.text },
  stepperItem: { gap: 6 },
  stepperRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepperLabel: { fontSize: 12, fontWeight: '700', color: Palette.text, flex: 1 },
  stepperControls: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepBtn: {
    width: 28,
    height: 28,
    borderRadius: Radius.sm,
    backgroundColor: Palette.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValue: { width: 38, textAlign: 'center', fontSize: 12, fontWeight: '800', color: Palette.primary },
  ffBarTrack: {
    height: 6,
    borderRadius: 99,
    backgroundColor: Palette.surfaceMuted,
    overflow: 'hidden',
  },
  ffBarFill: {
    height: '100%',
    borderRadius: 99,
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  clearLinkWrap: { marginTop: 8 },
  clearLink: { fontSize: 12, color: Palette.rose, fontWeight: '700' },
  subLabel: { fontSize: 12, fontWeight: '700', color: Palette.textSecondary },
  catWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  catChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surfaceMuted,
  },
  catChipActive: { backgroundColor: Palette.obsidian },
  catChipText: { fontSize: 11, fontWeight: '700', color: Palette.textSecondary },
  fairFeedHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  fairFeedFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Palette.surfaceMuted,
  },
  changeNote: { fontSize: 11, color: Palette.emerald, fontWeight: '700', flex: 1 },
  resetText: { fontSize: 12, color: Palette.primary, fontWeight: '800' },
  recSectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: { ...Typography.h2, color: Palette.text },
  recCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.md,
    gap: 8,
  },
  recTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rankBadge: {
    width: 28,
    height: 28,
    borderRadius: Radius.sm,
    backgroundColor: Palette.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankBadgeTop: {
    backgroundColor: Palette.obsidian,
  },
  rankText: { fontSize: 12, fontWeight: '900', color: Palette.primary },
  recName: { fontSize: 14, fontWeight: '700', color: Palette.text },
  recPrice: { fontSize: 12, fontWeight: '700', color: Palette.primaryDark, marginTop: 2 },
  recReason: { fontSize: 12, color: Palette.textSecondary, lineHeight: 17 },
  explainTrigger: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: Palette.surfaceMuted,
  },
  explainTriggerText: { fontSize: 12, fontWeight: '700', color: Palette.primary },
  rawScoreText: { fontSize: 11, color: Palette.muted, fontWeight: '600' },
  breakdownBox: {
    backgroundColor: Palette.background,
    borderRadius: Radius.lg,
    padding: 12,
    gap: 8,
    marginTop: 2,
  },
  contribRow: { flexDirection: 'row', justifyContent: 'space-between' },
  contribLabel: { fontSize: 11, color: Palette.textSecondary, fontWeight: '600' },
  contribPoints: { fontSize: 11, fontWeight: '800' },
  contribBarTrack: {
    height: 4,
    borderRadius: 99,
    backgroundColor: Palette.border,
    overflow: 'hidden',
  },
  contribBarFill: {
    height: '100%',
    borderRadius: 99,
  },
  missingText: { fontSize: 11, color: Palette.warning, marginTop: 2, fontWeight: '600' },
});
