import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Switch,
  Modal,
  Pressable,
  StyleSheet,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { mobileApi } from '@/lib/api/client';
import { getProductEvidenceBreakdown } from '@/lib/evidence/evidence-repository';
import { describeRecommendationStrategyVi } from '@/lib/commerce/v8-helpers';
import type { AiAnswer, FairFeedControls } from '@/lib/types';
import { useAppStore } from '@/features/store/app-store';
import { formatVND } from '@/lib/utils';
import { DemoBanner, AppButton, StatusBadge, ProductVisual } from '@/components/ui/MobileUI';
import { MobileRoleGuard } from '@/components/auth/MobileRoleGuard';

const QUICK_QUERIES = [
  'Gợi ý sản phẩm dưới 500k',
  'Phụ kiện công nghệ nổi bật',
  'Sản phẩm còn hàng giá tốt',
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
    label: 'Tiết kiệm giá',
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
  const insets = useSafeAreaInsets();
  const {
    isRealMode,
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
    recommendationMeta,
    toggleCompareProduct,
    addToCart,
    catalogProducts,
    catalogCategories,
    showToast,
  } = useAppStore();

  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<AiAnswer | null>(null);
  const [expandedProdId, setExpandedProdId] = useState<string | null>(null);
  const [controlsSheetOpen, setControlsSheetOpen] = useState(false);
  const [fairFeedChangeNote, setFairFeedChangeNote] = useState<string | null>(null);
  const [localSort, setLocalSort] = useState<'server' | 'price_asc' | 'price_desc'>('server');
  const [localInStockOnly, setLocalInStockOnly] = useState(false);

  const strategyInfo = describeRecommendationStrategyVi(recommendationMeta);

  const displayedRecommendations = React.useMemo(() => {
    let list = [...recommendations];
    if (isRealMode) {
      if (localInStockOnly) {
        list = list.filter((r) => r.product.in_stock);
      }
      if (budgetLimitVnd !== null) {
        list = list.filter((r) => Number(r.product.price_amount) <= budgetLimitVnd);
      }
      if (localSort === 'price_asc') {
        list.sort((a, b) => Number(a.product.price_amount) - Number(b.product.price_amount));
      } else if (localSort === 'price_desc') {
        list.sort((a, b) => Number(b.product.price_amount) - Number(a.product.price_amount));
      }
    }
    return list;
  }, [recommendations, isRealMode, localInStockOnly, budgetLimitVnd, localSort]);

  const [asking, setAsking] = useState(false);
  const handleAsk = async (q?: string) => {
    const query = (q ?? question).trim();
    if (!query || asking) return;
    setQuestion(query);
    setAsking(true);
    setAnswer(null);
    try {
      const result = await mobileApi.postAiChat(query);
      if (result.ok) setAnswer(result.data);
      else showToast(result.error.message, 'error');
    } finally { setAsking(false); }
  };

  const adjustFairFeed = (key: keyof typeof fairFeed, label: string, delta: number) => {
    const nextVal = Math.max(0, Math.min(2, Math.round((fairFeed[key] + delta) * 10) / 10));
    updateFairFeed({ [key]: nextVal });
    setFairFeedChangeNote(`Đã chỉnh "${label}" → ${nextVal.toFixed(1)}x`);
  };

  const applyPreset = (label: string, values: Partial<FairFeedControls>) => {
    updateFairFeed(values);
    setFairFeedChangeNote(`Đang áp dụng "${label}"`);
  };

  const activeWeightCount = Object.values(fairFeed).filter((v) => Math.abs(v - 1.0) > 0.05).length;

  return (
    <MobileRoleGuard access="C" title="Trợ lý AI">
    <SafeAreaView style={styles.safe} edges={['top']}>
      <DemoBanner />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Compact Mobile-First AI Header */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.h1}>Trợ lý AI</Text>
            <Text style={styles.subtitle}>
              {isRealMode
                ? `${strategyInfo.badge} · Gợi ý từ danh mục thực`
                : consentGranted
                ? `Cá nhân hóa đang bật · ${signals.length} tín hiệu`
                : 'Gemini và gợi ý từ danh mục thực'}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => setControlsSheetOpen(true)}
            style={styles.tuneBtn}
            accessibilityLabel={isRealMode ? 'Mở bộ lọc hiển thị gợi ý' : 'Mở tùy chỉnh FairFeed và quyền riêng tư'}
          >
            <Ionicons name="options-outline" size={16} color={Palette.primaryDark} />
            <Text style={styles.tuneBtnText}>
              {isRealMode
                ? `Lọc${localInStockOnly || localSort !== 'server' ? ' •' : ''}`
                : `FairFeed${activeWeightCount > 0 ? ` (${activeWeightCount})` : ''}`}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Primary Conversational Query Card */}
        <View style={[styles.queryCard, Shadows.card]}>
          <View style={styles.chatInputRow}>
            <TextInput
              value={question}
              onChangeText={setQuestion}
              placeholder="Hỏi sản phẩm theo nhu cầu hoặc giá..."
              placeholderTextColor={Palette.muted}
              style={styles.chatInput}
              returnKeyType="send"
              onSubmitEditing={() => handleAsk()}
            />
            <TouchableOpacity
              onPress={() => handleAsk()}
              style={styles.askIconBtn}
              accessibilityLabel="Gửi câu hỏi AI"
            >
              <Ionicons name="arrow-up" size={18} color={Palette.white} />
            </TouchableOpacity>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 6, marginTop: 10 }}
          >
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
                const full = catalogProducts.find((x) => x.id === p.id);
                return (
                  <View key={p.id} style={styles.answerProdRow}>
                    <ProductVisual
                      productId={p.id}
                      categoryId={full?.category_id ?? 'cat-01'}
                      thumbnailUrl={full?.thumbnail_url}
                      size={42}
                      iconSize={20}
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
                    {full?.in_stock && (
                      <TouchableOpacity
                        onPress={() => addToCart(full, 1)}
                        hitSlop={4}
                        accessibilityRole="button"
                        accessibilityLabel={`Thêm ${p.name} vào giỏ`}
                        style={styles.quickAddSmall}
                      >
                        <Text style={styles.quickAddSmallText}>+ Giỏ</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      onPress={() => toggleCompareProduct(p.id)}
                      hitSlop={4}
                      accessibilityRole="button"
                      accessibilityLabel={`So sánh ${p.name}`}
                      style={styles.compareSmallBtn}
                    >
                      <Ionicons name="git-compare-outline" size={16} color={Palette.primaryDark} />
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* Active Weight / Budget Status Pill Strip */}
        {(fairFeedChangeNote || budgetLimitVnd !== null) && (
          <View style={styles.statusStrip}>
            <Ionicons name="information-circle-outline" size={15} color={Palette.primary} />
            <Text style={styles.statusStripText} numberOfLines={1}>
              {fairFeedChangeNote ?? `Ngân sách đang lọc: ≤ ${formatVND(budgetLimitVnd!)}`}
            </Text>
            <TouchableOpacity onPress={() => setControlsSheetOpen(true)}>
              <Text style={styles.statusStripAction}>Sửa</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Recommended Products ABOVE THE FOLD */}
        <View style={styles.recSectionHead}>
          <Text style={styles.sectionTitle}>Đề xuất cho bạn ({displayedRecommendations.length})</Text>
          <TouchableOpacity onPress={() => setControlsSheetOpen(true)}>
            <Text style={styles.explainLink}>{isRealMode ? 'Lọc & sắp xếp →' : 'Chỉnh trọng số →'}</Text>
          </TouchableOpacity>
        </View>

        {isRealMode && (
          <View style={styles.statusStrip}>
            <Ionicons name="sparkles-outline" size={15} color={Palette.primary} />
            <Text style={styles.statusStripText}>
              {strategyInfo.badge}: {strategyInfo.description}
            </Text>
          </View>
        )}

        {displayedRecommendations.map((rec, idx) => {
          const isRealItem = Boolean(rec.isRealApi || isRealMode);
          const expanded = !isRealItem && expandedProdId === rec.product.id;
          const ev = isRealItem ? null : getProductEvidenceBreakdown(rec.product.id);
          const hasVisualEvidence = Boolean(ev && ev.visualSupportedCount > 0);
          const hasCatalogSpec = Boolean(ev && ev.catalogSupportedCount > 0);
          const maxContrib = Math.max(1, ...rec.contributions.map((c) => Math.abs(c.points)));
          const catName = catalogCategories.find((c) => c.id === rec.product.category_id)?.name;

          return (
            <View key={rec.product.id} style={[styles.recCard, Shadows.card]}>
              <View style={styles.recTop}>
                <TouchableOpacity
                  activeOpacity={0.86}
                  onPress={() => router.push(`/product/${rec.product.id}`)}
                  style={styles.recMainTap}
                  accessibilityRole="button"
                  accessibilityLabel={`Xem chi tiết ${rec.product.name}`}
                >
                  <View style={[styles.rankBadge, idx === 0 && styles.rankBadgeTop]}>
                    <Text style={[styles.rankText, idx === 0 && { color: Palette.white }]}>
                      #{idx + 1}
                    </Text>
                  </View>
                  <ProductVisual
                    productId={rec.product.id}
                    categoryId={rec.product.category_id}
                    thumbnailUrl={rec.product.thumbnail_url}
                    size={48}
                    iconSize={22}
                    borderRadius={Radius.md}
                  />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.recName} numberOfLines={1}>
                      {rec.product.name}
                    </Text>
                    <View style={styles.recMetaRow}>
                      <Text style={styles.recPrice}>{formatVND(rec.product.price_amount)}</Text>
                      {!isRealItem && rec.contributions.length > 0 && (
                        <StatusBadge label={Math.round(rec.score * 100) + '% hợp'} tone="indigo" />
                      )}
                      {isRealItem && catName ? (
                        <StatusBadge label={catName} tone="neutral" />
                      ) : null}
                      {hasVisualEvidence ? (
                        <Ionicons name="shield-checkmark" size={14} color={Palette.evidence} />
                      ) : hasCatalogSpec ? (
                        <Ionicons name="document-text-outline" size={14} color={Palette.primary} />
                      ) : null}
                    </View>
                  </View>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => addToCart(rec.product, 1)}
                  disabled={!rec.product.in_stock}
                  accessibilityRole="button"
                  style={[styles.recCartBtn, !rec.product.in_stock && { opacity: 0.45 }]}
                  accessibilityLabel={`Thêm ${rec.product.name} vào giỏ`}
                >
                  <Ionicons name="add" size={20} color={Palette.white} />
                </TouchableOpacity>
              </View>

              {!isRealItem && rec.reason ? (
                <Text style={styles.recReason} numberOfLines={2}>
                  {rec.reason}
                </Text>
              ) : null}

              {!isRealItem && rec.contributions.length > 0 ? (
                <>
                  <TouchableOpacity
                    onPress={() => setExpandedProdId(expanded ? null : rec.product.id)}
                    style={styles.explainTrigger}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <Ionicons
                        name={expanded ? 'chevron-up-circle' : 'analytics-outline'}
                        size={14}
                        color={Palette.primary}
                      />
                      <Text style={styles.explainTriggerText}>
                        {expanded ? 'Ẩn lý do chi tiết' : 'Vì sao thấy sản phẩm này?'}
                      </Text>
                    </View>
                    <Text style={styles.rawScoreText}>Điểm thô: {rec.rawScore}</Text>
                  </TouchableOpacity>

                  {expanded && (
                    <View style={styles.breakdownBox}>
                      {rec.contributions.map((c) => {
                        const barPct = Math.min(100, Math.round((Math.abs(c.points) / maxContrib) * 100));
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
                </>
              ) : null}
            </View>
          );
        })}

        {/* Compact Secondary Tools Strip */}
        <Text style={[styles.sectionTitle, { marginTop: 6 }]}>Công cụ quyết định</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {[
            { label: 'IntentPilot', sub: 'Lập kế hoạch', route: '/research/intent-pilot' as const, icon: 'compass-outline' as const, bg: '#F5F3FF', color: '#7C3AED' },
            { label: 'So sánh', sub: '2–4 sản phẩm', route: '/research/compare' as const, icon: 'git-compare-outline' as const, bg: '#EEF2FF', color: '#4F46E5' },
            { label: 'Ngân sách', sub: 'Budget Guardian', route: '/research/budget' as const, icon: 'wallet-outline' as const, bg: '#ECFDF5', color: '#059669' },
            { label: 'TrustLens', sub: 'Soi bằng chứng', route: '/research/trustlens' as const, icon: 'shield-checkmark-outline' as const, bg: '#ECFEFF', color: '#0891B2' },
          ].map((tool) => (
            <TouchableOpacity
              key={tool.route}
              onPress={() => router.push(tool.route)}
              style={[styles.toolCard, Shadows.card]}
            >
              <View style={[styles.toolIconBox, { backgroundColor: tool.bg }]}>
                <Ionicons name={tool.icon} size={18} color={tool.color} />
              </View>
              <Text style={styles.toolLabel}>{tool.label}</Text>
              <Text style={styles.toolSub}>{tool.sub}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </ScrollView>

      {/* Collapsible FairFeed + Opt-in Controls Bottom Sheet Modal */}
      <Modal
        visible={controlsSheetOpen}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setControlsSheetOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={{ flex: 1 }} onPress={() => setControlsSheetOpen(false)} />
          <View style={[styles.sheetBox, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>
                  {isRealMode ? 'Bộ lọc hiển thị trên thiết bị' : 'FairFeed & Quyền riêng tư'}
                </Text>
                <Text style={styles.sheetSub}>
                  {isRealMode
                    ? 'Lọc và sắp xếp cục bộ các đề xuất mà máy chủ trả về (không thay đổi thuật toán xếp hạng máy chủ)'
                    : 'Thay đổi trọng số cập nhật xếp hạng heuristic theo thời gian thực'}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setControlsSheetOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={Palette.text} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 12 }}>
              {isRealMode ? (
                <>
                  <View>
                    <Text style={styles.subLabel}>Sắp xếp danh sách gợi ý hiện tại</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                      {(
                        [
                          { id: 'server', label: 'Thứ tự máy chủ' },
                          { id: 'price_asc', label: 'Giá thấp → cao' },
                          { id: 'price_desc', label: 'Giá cao → thấp' },
                        ] as const
                      ).map((opt) => (
                        <TouchableOpacity
                          key={opt.id}
                          onPress={() => setLocalSort(opt.id)}
                          style={[
                            styles.catChip,
                            localSort === opt.id && styles.catChipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.catChipText,
                              localSort === opt.id && { color: Palette.white },
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>

                  <View style={styles.privacySheetCard}>
                    <View style={styles.switchRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.switchTitle}>Chỉ hiển thị sản phẩm còn hàng</Text>
                        <Text style={styles.switchSub}>
                          Áp dụng ngay trên danh sách gợi ý đang tải
                        </Text>
                      </View>
                      <Switch
                        value={localInStockOnly}
                        onValueChange={setLocalInStockOnly}
                        trackColor={{ false: '#CBD5E1', true: Palette.primary }}
                      />
                    </View>
                  </View>

                  <View style={styles.statusStrip}>
                    <Ionicons name="information-circle-outline" size={16} color={Palette.primary} />
                    <Text style={styles.statusStripText}>
                      Chiến lược máy chủ: {strategyInfo.badge}. Tinh chỉnh trọng số FairFeed 5 tham số hiện chỉ áp dụng trong phòng thí nghiệm Demo.
                    </Text>
                  </View>

                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <AppButton
                      title="Đặt lại lọc"
                      variant="outline"
                      size="sm"
                      onPress={() => {
                        setLocalSort('server');
                        setLocalInStockOnly(false);
                      }}
                      style={{ flex: 1 }}
                    />
                    <AppButton
                      title="Áp dụng"
                      variant="dark"
                      size="sm"
                      onPress={() => setControlsSheetOpen(false)}
                      style={{ flex: 1 }}
                    />
                  </View>
                </>
              ) : (
                <>
                  {/* Presets */}
                  <View>
                    <Text style={styles.subLabel}>Cấu hình nhanh</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                      {FAIRFEED_PRESETS.map((preset) => (
                        <TouchableOpacity
                          key={preset.label}
                          onPress={() => applyPreset(preset.label, preset.values)}
                          style={styles.presetChip}
                        >
                          <Text style={styles.presetChipText}>{preset.label}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>

                  {/* 5 FairFeed Steppers */}
                  <View style={{ gap: 11 }}>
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
                        <View key={ctrl.key} style={{ gap: 5 }}>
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
                  </View>

                  {/* Consent Opt-in Toggle */}
                  <View style={styles.privacySheetCard}>
                    <View style={styles.switchRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.switchTitle}>Cá nhân hóa theo Video (Opt-in)</Text>
                        <Text style={styles.switchSub}>
                          {consentGranted
                            ? `Đang bật · ${signals.length} tín hiệu video`
                            : 'Đang tắt mặc định — chỉ dùng khi được bật'}
                        </Text>
                      </View>
                      <Switch
                        value={consentGranted}
                        onValueChange={setConsentGranted}
                        trackColor={{ false: '#CBD5E1', true: Palette.primary }}
                      />
                    </View>

                    {consentGranted && signals.length > 0 && (
                      <TouchableOpacity onPress={clearSignals} style={{ marginTop: 8 }}>
                        <Text style={styles.clearLink}>Xóa toàn bộ tín hiệu xem video</Text>
                      </TouchableOpacity>
                    )}

                    <Text style={[styles.subLabel, { marginTop: 12 }]}>Danh mục quan tâm:</Text>
                    <View style={styles.catWrap}>
                      {catalogCategories.map((cat) => {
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

                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <AppButton
                      title="Đặt lại 1.0x"
                      variant="outline"
                      size="sm"
                      onPress={() => {
                        resetFairFeed();
                        setFairFeedChangeNote('Đã đặt lại mặc định 1.0x');
                      }}
                      style={{ flex: 1 }}
                    />
                    <AppButton
                      title="Xem kết quả"
                      variant="dark"
                      size="sm"
                      onPress={() => setControlsSheetOpen(false)}
                      style={{ flex: 1 }}
                    />
                  </View>
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
    </MobileRoleGuard>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Palette.background },
  content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: 32 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  h1: { ...Typography.hero, color: Palette.text },
  subtitle: { fontSize: 12, color: Palette.muted, marginTop: 2 },
  tuneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Palette.primaryLight,
    borderWidth: 1,
    borderColor: '#C7D2FE',
    paddingHorizontal: 14,
    minHeight: 44,
    borderRadius: Radius.pill,
  },
  tuneBtnText: { fontSize: 12, fontWeight: '800', color: Palette.primaryDark },
  queryCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.md,
  },
  chatInputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  chatInput: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.background,
    borderRadius: Radius.lg,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: Palette.text,
  },
  askIconBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.lg,
    backgroundColor: Palette.obsidian,
    alignItems: 'center',
    justifyContent: 'center',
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
    gap: 8,
    padding: 9,
    borderRadius: Radius.lg,
    backgroundColor: Palette.background,
    borderWidth: 1,
    borderColor: Palette.border,
  },
  answerProdName: { fontSize: 13, fontWeight: '700', color: Palette.text },
  answerProdPrice: { fontSize: 13, fontWeight: '800', color: Palette.primaryDark, marginTop: 1 },
  quickAddSmall: {
    minHeight: 36,
    justifyContent: 'center',
    backgroundColor: Palette.primary,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radius.sm,
  },
  quickAddSmallText: { color: Palette.white, fontSize: 11, fontWeight: '700' },
  compareSmallBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.sm,
    backgroundColor: Palette.primaryLight,
  },
  statusStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Palette.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.lg,
  },
  statusStripText: { flex: 1, fontSize: 12, fontWeight: '600', color: Palette.primaryDark },
  statusStripAction: { fontSize: 12, fontWeight: '800', color: Palette.primary },
  recSectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: { ...Typography.h2, color: Palette.text },
  explainLink: { fontSize: 12, fontWeight: '700', color: Palette.primary },
  recCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.md,
    gap: 8,
  },
  recTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  recMainTap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  rankBadge: {
    width: 26,
    height: 26,
    borderRadius: Radius.sm,
    backgroundColor: Palette.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankBadgeTop: { backgroundColor: Palette.obsidian },
  rankText: { fontSize: 11, fontWeight: '900', color: Palette.primary },
  recName: { fontSize: 14, fontWeight: '700', color: Palette.text },
  recMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  recPrice: { fontSize: 13, fontWeight: '900', color: Palette.primaryDark },
  recCartBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    backgroundColor: Palette.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
  contribBarTrack: { height: 4, borderRadius: 99, backgroundColor: Palette.border, overflow: 'hidden' },
  contribBarFill: { height: '100%', borderRadius: 99 },
  missingText: { fontSize: 11, color: Palette.warning, marginTop: 2, fontWeight: '600' },
  toolCard: {
    width: 118,
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.md,
    gap: 4,
  },
  toolIconBox: {
    width: 34,
    height: 34,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  toolLabel: { fontSize: 12, fontWeight: '800', color: Palette.text },
  toolSub: { fontSize: 10, color: Palette.muted, fontWeight: '600' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.52)',
    justifyContent: 'flex-end',
  },
  sheetBox: {
    backgroundColor: Palette.surface,
    borderTopLeftRadius: Radius.xxl,
    borderTopRightRadius: Radius.xxl,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    maxHeight: '84%',
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 99,
    backgroundColor: Palette.border,
    alignSelf: 'center',
    marginBottom: 10,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: Spacing.md,
    marginBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSubtle,
    gap: 8,
  },
  sheetTitle: { ...Typography.h2, color: Palette.text },
  sheetSub: { fontSize: 11, color: Palette.muted, marginTop: 2 },
  subLabel: { fontSize: 12, fontWeight: '700', color: Palette.textSecondary },
  presetChip: {
    backgroundColor: Palette.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  presetChipText: { fontSize: 11, fontWeight: '700', color: Palette.primaryDark },
  stepperRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepperLabel: { fontSize: 12, fontWeight: '700', color: Palette.text, flex: 1 },
  stepperControls: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepBtn: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    backgroundColor: Palette.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValue: { width: 38, textAlign: 'center', fontSize: 12, fontWeight: '800', color: Palette.primary },
  ffBarTrack: { height: 6, borderRadius: 99, backgroundColor: Palette.surfaceMuted, overflow: 'hidden' },
  ffBarFill: { height: '100%', borderRadius: 99 },
  privacySheetCard: {
    backgroundColor: Palette.background,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: Spacing.md,
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  switchTitle: { fontSize: 13, fontWeight: '700', color: Palette.text },
  switchSub: { fontSize: 11, color: Palette.muted, marginTop: 1 },
  clearLink: { fontSize: 12, color: Palette.rose, fontWeight: '700' },
  catWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  catChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
  },
  catChipActive: { backgroundColor: Palette.obsidian, borderColor: Palette.obsidian },
  catChipText: { fontSize: 11, fontWeight: '700', color: Palette.textSecondary },
});
