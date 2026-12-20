import React, { useMemo, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAppStore } from '@/features/store/app-store';
import { useNoel } from '@/lib/noel/noel-store';
import {
  GIFT_BUDGET_PRESETS,
  GIFT_INTERESTS,
  GIFT_RECIPIENTS,
  drawSurpriseGift,
  findGiftRecommendations,
  suggestGiftBox,
  validateBudgetVndInput,
  type GiftInterestId,
  type GiftRecipientId,
  type GiftRecommendationItem,
} from '@/lib/noel/gift-engine';
import { buildGiftComparisonEntries } from '@/lib/noel/gift-batch-add';
import { NOEL_MOTION_MS } from '@/lib/noel/theme-season';
import { ProductVisual } from '@/components/ui/MobileUI';
import { LAYOUT_MAX_WIDTH } from '@/lib/ui/responsive';
import { formatVND } from '@/lib/utils';
import { Radius, Shadows, Spacing } from '@/theme/tokens';

export default function GiftFinderScreen() {
  const { savedCompareIds, toggleCompareProduct, setCompareIds, showToast } = useAppStore();
  const {
    isDemoMode,
    activeGiftCatalog,
    palette,
    isNoel,
    effectiveReducedMotion,
    isWishlisted,
    toggleWishlist,
    applyGiftFinderSelection,
    addProductToGiftBox,
  } = useNoel();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [recipient, setRecipient] = useState<GiftRecipientId>('friends');
  const [interests, setInterests] = useState<GiftInterestId[]>(['music']);
  const [budgetPreset, setBudgetPreset] = useState<number | null>(800_000);
  const [customBudgetRaw, setCustomBudgetRaw] = useState('');
  const [budgetError, setBudgetError] = useState<string | null>(null);

  // Surprise Gift state (strictly post-click, never runs during SSR/render)
  const [surpriseSeenIds, setSurpriseSeenIds] = useState<string[]>([]);
  const [surpriseItem, setSurpriseItem] = useState<GiftRecommendationItem | null>(null);
  const [surpriseExhausted, setSurpriseExhausted] = useState(false);
  const [revealAnim] = useState(() => new Animated.Value(1));

  // Editable AI follow-up prompt (never sends private recipient/card/cart automatically)
  const [showAiComposer, setShowAiComposer] = useState(false);
  const [aiPromptText, setAiPromptText] = useState('');

  const effectiveBudget = useMemo(() => {
    if (customBudgetRaw.trim() !== '') {
      const check = validateBudgetVndInput(customBudgetRaw);
      return check.valid ? check.value : budgetPreset;
    }
    return budgetPreset;
  }, [customBudgetRaw, budgetPreset]);

  const finderResult = useMemo(
    () =>
      findGiftRecommendations({
        products: activeGiftCatalog,
        interests,
        budgetVnd: effectiveBudget,
        limit: 3,
      }),
    [activeGiftCatalog, interests, effectiveBudget]
  );

  const boxSuggestion = useMemo(
    () =>
      suggestGiftBox({
        products: activeGiftCatalog,
        interests,
        budgetVnd: effectiveBudget,
      }),
    [activeGiftCatalog, interests, effectiveBudget]
  );

  const giftCompareEntries = useMemo(() => {
    const selectedFromCatalog = savedCompareIds
      .map((id) => activeGiftCatalog.find((p) => p.id === id))
      .filter((p): p is (typeof activeGiftCatalog)[number] => Boolean(p))
      .slice(0, 3);
    if (selectedFromCatalog.length >= 2) {
      return buildGiftComparisonEntries({
        products: selectedFromCatalog,
        interests,
        budgetVnd: effectiveBudget,
      });
    }
    return buildGiftComparisonEntries({
      products: finderResult.items.map((i) => i.product),
      interests,
      budgetVnd: effectiveBudget,
    });
  }, [activeGiftCatalog, effectiveBudget, finderResult.items, interests, savedCompareIds]);

  const handleToggleGiftCompare = (productId: string, name: string) => {
    const res = toggleCompareProduct(productId);
    if (res.limitReached) {
      showToast('Tối đa 4 sản phẩm trong danh sách So sánh.', 'warning');
    } else {
      showToast(
        res.added ? `Đã chọn "${name}" để so sánh` : `Đã bỏ "${name}" khỏi so sánh`,
        'info'
      );
    }
  };

  const handleOpenFullCompare = () => {
    const ids = giftCompareEntries.map((e) => e.product.id).slice(0, 3);
    if (ids.length >= 2) {
      setCompareIds(ids);
    }
    router.push('/research/compare');
  };

  const toggleInterest = (id: GiftInterestId) => {
    setInterests((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((x) => x !== id) : prev) : [...prev, id]
    );
  };

  const handleBudgetInput = (val: string) => {
    setCustomBudgetRaw(val);
    const check = validateBudgetVndInput(val);
    setBudgetError(check.valid ? null : check.error);
  };

  const handleGoResults = () => {
    if (customBudgetRaw.trim() !== '') {
      const check = validateBudgetVndInput(customBudgetRaw);
      if (!check.valid) {
        setBudgetError(check.error);
        return;
      }
    }
    setBudgetError(null);
    setSurpriseItem(null);
    setSurpriseSeenIds([]);
    setSurpriseExhausted(false);
    const interestLabels = interests
      .map((id) => GIFT_INTERESTS.find((x) => x.id === id)?.label)
      .filter(Boolean)
      .join(', ');
    setAiPromptText(
      effectiveBudget
        ? `Gợi ý quà ${interestLabels || 'nổi bật'} trong ngân sách ${formatVND(effectiveBudget)}`
        : `Gợi ý quà ${interestLabels || 'nổi bật'} đang có sẵn`
    );
    setStep(4);
  };

  const handleOpenSurprise = () => {
    const draw = drawSurpriseGift({
      candidates: finderResult.eligiblePool,
      seenIds: surpriseSeenIds,
      randomFloat: Math.random(),
    });
    if (!draw.item) {
      setSurpriseExhausted(true);
      return;
    }
    setSurpriseItem(draw.item);
    setSurpriseSeenIds(draw.nextSeenIds);
    setSurpriseExhausted(draw.exhausted);
    if (!effectiveReducedMotion) {
      revealAnim.setValue(0.86);
      Animated.timing(revealAnim, {
        toValue: 1,
        duration: NOEL_MOTION_MS.giftOpen,
        useNativeDriver: Platform.OS !== 'web',
      }).start();
    }
  };

  const handleResetSurprise = () => {
    setSurpriseSeenIds([]);
    setSurpriseItem(null);
    setSurpriseExhausted(false);
  };

  const handleOpenSuggestedBox = () => {
    applyGiftFinderSelection({
      recipient,
      interests,
      budgetVnd: effectiveBudget,
      productIds: boxSuggestion.productIds,
    });
    router.push('/gifts/box');
  };

  const stepLabel = step <= 3 ? `Bước ${step}/3` : 'Kết quả gợi ý';

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.page }]} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Top bar */}
        <View style={[styles.topBar, { backgroundColor: palette.page, borderBottomColor: palette.line }]}>
          <TouchableOpacity
            onPress={() => (step > 1 ? setStep((s) => (s - 1) as 1 | 2 | 3) : router.back())}
            accessibilityRole="button"
            accessibilityLabel="Quay lại"
            style={[styles.iconBtn, { backgroundColor: palette.surface, borderColor: palette.line }]}
          >
            <Ionicons name="arrow-back" size={20} color={palette.ink} />
          </TouchableOpacity>
          <View style={{ alignItems: 'center', flex: 1 }}>
            <Text style={[styles.topTitle, { color: palette.ink }]}>Tìm quà ngay</Text>
            <Text style={[styles.topSub, { color: palette.muted }]}>{stepLabel}</Text>
          </View>
          <TouchableOpacity
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Đóng tìm quà"
            style={[styles.iconBtn, { backgroundColor: palette.surface, borderColor: palette.line }]}
          >
            <Ionicons name="close" size={20} color={palette.ink} />
          </TouchableOpacity>
        </View>

        {/* Step progress bar */}
        <View style={styles.progressTrackWrap}>
          <View style={[styles.progressTrack, { backgroundColor: palette.line }]}>
            <View
              style={[
                styles.progressFill,
                {
                  backgroundColor: palette.primary,
                  width: `${step === 1 ? 33 : step === 2 ? 66 : 100}%`,
                },
              ]}
            />
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {step === 1 && (
            <View style={styles.stepBlock}>
              <Text style={[styles.editorialTitle, { color: palette.ink }]}>Bạn tặng món quà này cho ai?</Text>
              <Text style={[styles.stepLead, { color: palette.muted }]}>
                Dùng để cá nhân hóa lời dẫn và gợi ý mẫu thiệp. Không hỏi tài khoản hay tên thật.
              </Text>
              <View style={styles.optionGrid}>
                {GIFT_RECIPIENTS.map((opt) => {
                  const active = recipient === opt.id;
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      onPress={() => setRecipient(opt.id)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={[
                        styles.choiceCard,
                        {
                          backgroundColor: active ? palette.primary : palette.surface,
                          borderColor: active ? palette.primary : palette.line,
                        },
                      ]}
                    >
                      <Text style={[styles.choiceTitle, { color: active ? palette.onPrimary : palette.ink }]}>
                        {opt.label}
                      </Text>
                      <Text style={[styles.choiceSub, { color: active ? palette.heroGold : palette.muted }]}>
                        {opt.shortTag}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <View style={styles.navActions}>
                <TouchableOpacity
                  onPress={() => setStep(2)}
                  accessibilityRole="button"
                  style={[styles.ghostBtn, { borderColor: palette.line, backgroundColor: palette.surface }]}
                >
                  <Text style={[styles.ghostBtnText, { color: palette.muted }]}>Bỏ qua</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setStep(2)}
                  accessibilityRole="button"
                  style={[styles.primaryBtn, { backgroundColor: palette.primary }]}
                >
                  <Text style={[styles.primaryBtnText, { color: palette.onPrimary }]}>Tiếp tục →</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {step === 2 && (
            <View style={styles.stepBlock}>
              <Text style={[styles.editorialTitle, { color: palette.ink }]}>Người ấy thích điều gì?</Text>
              <Text style={[styles.stepLead, { color: palette.muted }]}>
                Chọn một hoặc nhiều sở thích. Hệ thống khớp theo tên, mô tả và thuộc tính thực của sản phẩm.
              </Text>
              <View style={styles.chipWrap}>
                {GIFT_INTERESTS.map((item) => {
                  const active = interests.includes(item.id);
                  return (
                    <TouchableOpacity
                      key={item.id}
                      onPress={() => toggleInterest(item.id)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={[
                        styles.interestChip,
                        {
                          backgroundColor: active ? palette.primary : palette.surface,
                          borderColor: active ? palette.primary : palette.line,
                        },
                      ]}
                    >
                      <Text style={[styles.interestChipText, { color: active ? palette.onPrimary : palette.ink }]}>
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <View style={styles.navActions}>
                <TouchableOpacity
                  onPress={() => {
                    setInterests(['explore']);
                    setStep(3);
                  }}
                  accessibilityRole="button"
                  style={[styles.ghostBtn, { borderColor: palette.line, backgroundColor: palette.surface }]}
                >
                  <Text style={[styles.ghostBtnText, { color: palette.muted }]}>Bỏ qua</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setStep(3)}
                  accessibilityRole="button"
                  style={[styles.primaryBtn, { backgroundColor: palette.primary }]}
                >
                  <Text style={[styles.primaryBtnText, { color: palette.onPrimary }]}>Chọn ngân sách →</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {step === 3 && (
            <View style={styles.stepBlock}>
              <Text style={[styles.editorialTitle, { color: palette.ink }]}>Bạn dự tính bao nhiêu?</Text>
              <Text style={[styles.stepLead, { color: palette.muted }]}>
                Chọn mức nhanh hoặc nhập số nguyên VND cụ thể. Gợi ý không bao giờ tự tăng ngân sách.
              </Text>
              <View style={styles.chipWrap}>
                {GIFT_BUDGET_PRESETS.map((p) => {
                  const active = customBudgetRaw.trim() === '' && budgetPreset === p.value;
                  return (
                    <TouchableOpacity
                      key={p.label}
                      onPress={() => {
                        setBudgetPreset(p.value);
                        setCustomBudgetRaw('');
                        setBudgetError(null);
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={[
                        styles.interestChip,
                        {
                          backgroundColor: active ? palette.primary : palette.surface,
                          borderColor: active ? palette.primary : palette.line,
                        },
                      ]}
                    >
                      <Text style={[styles.interestChipText, { color: active ? palette.onPrimary : palette.ink }]}>
                        {p.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: palette.ink }]}>Hoặc nhập ngân sách riêng (VND)</Text>
                <TextInput
                  value={customBudgetRaw}
                  onChangeText={handleBudgetInput}
                  placeholder="Ví dụ: 800000"
                  placeholderTextColor={palette.muted}
                  keyboardType="numeric"
                  style={[
                    styles.input,
                    {
                      backgroundColor: palette.surface,
                      borderColor: budgetError ? palette.saved : palette.line,
                      color: palette.ink,
                    },
                  ]}
                />
                {budgetError ? (
                  <Text style={[styles.errorText, { color: palette.saved }]}>{budgetError}</Text>
                ) : null}
              </View>

              <View style={styles.navActions}>
                <TouchableOpacity
                  onPress={() => setStep(2)}
                  accessibilityRole="button"
                  style={[styles.ghostBtn, { borderColor: palette.line, backgroundColor: palette.surface }]}
                >
                  <Text style={[styles.ghostBtnText, { color: palette.muted }]}>Quay lại</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleGoResults}
                  accessibilityRole="button"
                  style={[styles.primaryBtn, { backgroundColor: palette.primary }]}
                >
                  <Text style={[styles.primaryBtnText, { color: palette.onPrimary }]}>Xem gợi ý quà →</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {step === 4 && (
            <View style={styles.stepBlock}>
              <Text style={[styles.editorialTitle, { color: palette.ink }]}>{boxSuggestion.title}</Text>
              <Text style={[styles.stepLead, { color: palette.muted }]}>
                {finderResult.scopeNote}{' '}
                {effectiveBudget ? `Ngân sách tối đa: ${formatVND(effectiveBudget)}.` : 'Không giới hạn ngân sách.'}
              </Text>

              {/* Auto-suggested Gift Box Highlight */}
              {boxSuggestion.productIds.length > 0 && (
                <View
                  style={[
                    styles.boxBanner,
                    { backgroundColor: palette.heroSurface },
                    Shadows.card,
                  ]}
                >
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={[styles.boxBannerEyebrow, { color: palette.heroGold }]}>
                      ✦ GỢI Ý GHÉP HỘP ({boxSuggestion.productIds.length} MÓN)
                    </Text>
                    <Text style={[styles.boxBannerTotal, { color: palette.heroInk }]}>
                      {formatVND(boxSuggestion.totalVnd)}
                      {effectiveBudget ? ` / ${formatVND(effectiveBudget)}` : ''}
                    </Text>
                    <Text style={[styles.boxBannerNote, { color: 'rgba(255,251,242,0.82)' }]}>
                      {boxSuggestion.note}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={handleOpenSuggestedBox}
                    accessibilityRole="button"
                    style={[styles.heroCta, { backgroundColor: palette.heroAction }]}
                  >
                    <Text style={[styles.heroCtaText, { color: palette.onHeroAction }]}>Mở Hộp quà →</Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Top 3 Matching Products */}
              {finderResult.items.length === 0 ? (
                <View style={[styles.emptyCard, { backgroundColor: palette.surface, borderColor: palette.line }]}>
                  <Ionicons name="gift-outline" size={32} color={palette.muted} />
                  <Text style={[styles.emptyTitle, { color: palette.ink }]}>
                    Chưa có món quà khớp mức ngân sách này
                  </Text>
                  <Text style={[styles.emptyDesc, { color: palette.muted }]}>
                    {finderResult.nearestPriceRange
                      ? `Các món khớp sở thích hiện có giá từ ${formatVND(finderResult.nearestPriceRange.minVnd)} đến ${formatVND(finderResult.nearestPriceRange.maxVnd)}.`
                      : 'Hãy thử mở rộng thêm sở thích để khám phá các món quà còn hàng.'}
                  </Text>
                  <View style={styles.emptyActions}>
                    {finderResult.nearestPriceRange ? (
                      <TouchableOpacity
                        onPress={() => {
                          setBudgetPreset(finderResult.nearestPriceRange!.minVnd);
                          setCustomBudgetRaw('');
                        }}
                        style={[styles.primaryBtn, { backgroundColor: palette.primary }]}
                      >
                        <Text style={[styles.primaryBtnText, { color: palette.onPrimary }]}>
                          Tăng mức lên {formatVND(finderResult.nearestPriceRange.minVnd)}
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                    <TouchableOpacity
                      onPress={() => setStep(2)}
                      style={[styles.ghostBtn, { borderColor: palette.line, backgroundColor: palette.surface }]}
                    >
                      <Text style={[styles.ghostBtnText, { color: palette.ink }]}>Đổi sở thích</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <View style={{ gap: 12 }}>
                  {finderResult.items.map((item) => {
                    const saved = isWishlisted(item.product.id);
                    const inCompare = savedCompareIds.includes(item.product.id);
                    return (
                      <View
                        key={item.product.id}
                        style={[
                          styles.resultCard,
                          { backgroundColor: palette.surface, borderColor: palette.line },
                          Shadows.card,
                        ]}
                      >
                        <ProductVisual
                          productId={item.product.id}
                          categoryId={item.product.category_id}
                          imageUrl={item.product.thumbnail_url}
                          isDemoMode={isDemoMode}
                          size={72}
                          borderRadius={Radius.md}
                        />
                        <View style={{ flex: 1, gap: 4 }}>
                          <Text style={[styles.resultName, { color: palette.ink }]} numberOfLines={2}>
                            {item.product.name}
                          </Text>
                          <Text style={[styles.resultPrice, { color: palette.primary }]}>
                            {formatVND(item.product.price_amount)}
                          </Text>
                          <Text style={[styles.resultReason, { color: palette.muted }]} numberOfLines={2}>
                            {item.reason}
                          </Text>
                          <View style={styles.resultBtns}>
                            <TouchableOpacity
                              onPress={() => addProductToGiftBox(item.product.id)}
                              accessibilityRole="button"
                              style={[styles.smallPrimaryBtn, { backgroundColor: palette.primary }]}
                            >
                              <Ionicons name="gift-outline" size={14} color={palette.onPrimary} />
                              <Text style={[styles.smallPrimaryText, { color: palette.onPrimary }]}>
                                Ghép hộp
                              </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              onPress={() => handleToggleGiftCompare(item.product.id, item.product.name)}
                              accessibilityRole="button"
                              accessibilityState={{ selected: inCompare }}
                              style={[
                                styles.smallOutlineBtn,
                                {
                                  borderColor: inCompare ? palette.ai : palette.line,
                                  backgroundColor: inCompare ? palette.aiBg : palette.surface,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.smallOutlineText,
                                  { color: inCompare ? palette.ai : palette.ink },
                                ]}
                              >
                                {inCompare ? '✓ So sánh' : 'So sánh'}
                              </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              onPress={() => router.push(`/product/${item.product.id}`)}
                              accessibilityRole="button"
                              style={[styles.smallOutlineBtn, { borderColor: palette.line }]}
                            >
                              <Text style={[styles.smallOutlineText, { color: palette.ink }]}>Xem</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              onPress={() => toggleWishlist(item.product.id, item.product.name)}
                              accessibilityRole="button"
                              accessibilityLabel={saved ? `Bỏ lưu ${item.product.name}` : `Lưu ${item.product.name}`}
                              style={[styles.heartPill, { borderColor: palette.line }]}
                            >
                              <Ionicons
                                name={saved ? 'heart' : 'heart-outline'}
                                size={16}
                                color={saved ? palette.saved : palette.primary}
                              />
                            </TouchableOpacity>
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}

              {/* Gift Comparison Card (up to 3 items, real catalog attributes only, reuses Compare system) */}
              {giftCompareEntries.length >= 2 && (
                <View
                  style={[
                    styles.compareCard,
                    { backgroundColor: palette.surface, borderColor: palette.line },
                    Shadows.card,
                  ]}
                >
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.surpriseTitle, { color: palette.ink }]}>
                        So sánh nhanh ({giftCompareEntries.length} món)
                      </Text>
                      <Text style={[styles.surpriseSub, { color: palette.muted }]}>
                        Đối chiếu giá, thông số catalog thật và độ phù hợp ngân sách — không dùng chỉ số giả.
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={handleOpenFullCompare}
                      accessibilityRole="button"
                      style={[styles.smallOutlineBtn, { borderColor: palette.primary }]}
                    >
                      <Text style={[styles.smallOutlineText, { color: palette.primary }]}>
                        Bảng đầy đủ →
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                    {giftCompareEntries.map((entry) => (
                      <View
                        key={entry.product.id}
                        style={[styles.compareCol, { backgroundColor: palette.page, borderColor: palette.line }]}
                      >
                        <ProductVisual
                          productId={entry.product.id}
                          categoryId={entry.product.category_id}
                          imageUrl={entry.product.thumbnail_url}
                          isDemoMode={isDemoMode}
                          size={56}
                          borderRadius={Radius.md}
                        />
                        <Text style={[styles.compareColTitle, { color: palette.ink }]} numberOfLines={2}>
                          {entry.product.name}
                        </Text>
                        <Text style={[styles.compareColPrice, { color: palette.primary }]}>
                          {formatVND(entry.product.price_amount)}
                        </Text>
                        <Text
                          style={[
                            styles.compareBadgeText,
                            {
                              color:
                                entry.budgetFitStatus === 'over' ? palette.saved : palette.primary,
                            },
                          ]}
                        >
                          {entry.budgetFitLabel}
                        </Text>
                        <Text style={[styles.compareSpecLine, { color: palette.muted }]}>
                          Tình trạng: {entry.product.in_stock ? 'Còn hàng' : 'Hết hàng'}
                        </Text>
                        {entry.specEntries.slice(0, 3).map((sp) => (
                          <Text
                            key={sp.key}
                            style={[styles.compareSpecLine, { color: palette.muted }]}
                            numberOfLines={1}
                          >
                            • {sp.key}: {sp.value}
                          </Text>
                        ))}
                        <Text style={[styles.compareReasonLine, { color: palette.ink }]} numberOfLines={2}>
                          {entry.reason}
                        </Text>
                      </View>
                    ))}
                  </ScrollView>
                </View>
              )}

              {/* Surprise Gift Feature (Mở quà bất ngờ) */}
              <View
                style={[
                  styles.surpriseBox,
                  {
                    backgroundColor: isNoel ? palette.warmBannerBg : palette.surface,
                    borderColor: isNoel ? palette.warmBannerBorder : palette.line,
                  },
                ]}
              >
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.surpriseTitle, { color: palette.ink }]}>Mở quà bất ngờ</Text>
                    <Text style={[styles.surpriseSub, { color: palette.muted }]}>
                      Rút ngẫu nhiên 1 món trong các sản phẩm đủ điều kiện, không lặp lại đến khi xem hết.
                    </Text>
                  </View>
                  {surpriseExhausted && surpriseSeenIds.length > 0 ? (
                    <TouchableOpacity
                      onPress={handleResetSurprise}
                      accessibilityRole="button"
                      style={[styles.smallOutlineBtn, { borderColor: palette.primary, backgroundColor: palette.surface }]}
                    >
                      <Text style={[styles.smallOutlineText, { color: palette.primary }]}>Mở lại danh sách</Text>
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      onPress={handleOpenSurprise}
                      disabled={finderResult.eligiblePool.length === 0}
                      accessibilityRole="button"
                      style={[
                        styles.smallPrimaryBtn,
                        {
                          backgroundColor:
                            finderResult.eligiblePool.length > 0 ? palette.saved : palette.surfaceMuted,
                        },
                      ]}
                    >
                      <Ionicons name="sparkles" size={14} color="#FFFFFF" />
                      <Text style={[styles.smallPrimaryText, { color: '#FFFFFF' }]}>Mở quà</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {surpriseItem && (
                  <Animated.View
                    style={[
                      styles.surpriseRevealCard,
                      {
                        backgroundColor: palette.surface,
                        borderColor: palette.line,
                        transform: [{ scale: effectiveReducedMotion ? 1 : revealAnim }],
                      },
                    ]}
                  >
                    <ProductVisual
                      productId={surpriseItem.product.id}
                      categoryId={surpriseItem.product.category_id}
                      imageUrl={surpriseItem.product.thumbnail_url}
                      size={60}
                      borderRadius={Radius.md}
                    />
                    <View style={{ flex: 1, gap: 3 }}>
                      <Text style={[styles.resultName, { color: palette.ink }]} numberOfLines={2}>
                        {surpriseItem.product.name}
                      </Text>
                      <Text style={[styles.resultPrice, { color: palette.primary }]}>
                        {formatVND(surpriseItem.product.price_amount)}
                      </Text>
                      <Text style={[styles.resultReason, { color: palette.muted }]} numberOfLines={2}>
                        {surpriseItem.reason}
                      </Text>
                      <View style={styles.resultBtns}>
                        <TouchableOpacity
                          onPress={() => router.push(`/product/${surpriseItem.product.id}`)}
                          style={[styles.smallOutlineBtn, { borderColor: palette.line }]}
                        >
                          <Text style={[styles.smallOutlineText, { color: palette.ink }]}>Xem chi tiết</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => toggleWishlist(surpriseItem.product.id, surpriseItem.product.name)}
                          style={[styles.smallOutlineBtn, { borderColor: palette.line }]}
                        >
                          <Text style={[styles.smallOutlineText, { color: palette.saved }]}>
                            {isWishlisted(surpriseItem.product.id) ? 'Đã lưu ♥' : 'Lưu yêu thích'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </Animated.View>
                )}
              </View>

              {/* Editable "Hỏi AI thêm" composer (only sends on explicit user tap) */}
              <View style={[styles.aiFollowBox, { backgroundColor: palette.surface, borderColor: palette.line }]}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.surpriseTitle, { color: palette.ink }]}>Hỏi AI thêm</Text>
                    <Text style={[styles.surpriseSub, { color: palette.muted }]}>
                      Gợi ý từ danh mục · Bạn có thể sửa câu hỏi trước khi gửi (không gửi nội dung thiệp hay giỏ hàng).
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => setShowAiComposer((v) => !v)}
                    accessibilityRole="button"
                    style={[styles.smallOutlineBtn, { borderColor: palette.ai }]}
                  >
                    <Text style={[styles.smallOutlineText, { color: palette.ai }]}>
                      {showAiComposer ? 'Ẩn' : 'Mở câu hỏi'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {showAiComposer && (
                  <View style={{ gap: 8, marginTop: 8 }}>
                    <TextInput
                      value={aiPromptText}
                      onChangeText={setAiPromptText}
                      style={[
                        styles.input,
                        { backgroundColor: palette.page, borderColor: palette.line, color: palette.ink },
                      ]}
                      placeholder="Nhập câu hỏi mua quà..."
                      placeholderTextColor={palette.muted}
                    />
                    <TouchableOpacity
                      onPress={() =>
                        router.push({
                          pathname: '/(tabs)/ai',
                          params: { q: aiPromptText.trim() },
                        })
                      }
                      accessibilityRole="button"
                      style={[styles.primaryBtn, { backgroundColor: palette.ai }]}
                    >
                      <Text style={[styles.primaryBtnText, { color: '#FFFFFF' }]}>
                        Chuyển sang Trợ lý AI →
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { fontSize: 16, fontWeight: '800' },
  topSub: { fontSize: 12, fontWeight: '600', marginTop: 1 },
  progressTrackWrap: { paddingHorizontal: Spacing.lg, paddingTop: 10 },
  progressTrack: { height: 4, borderRadius: Radius.pill, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: Radius.pill },
  content: {
    padding: Spacing.lg,
    paddingBottom: 40,
    width: '100%',
    maxWidth: LAYOUT_MAX_WIDTH.form,
    alignSelf: 'center',
  },
  stepBlock: { gap: 16 },
  editorialTitle: {
    fontFamily: 'Lora_400Regular',
    fontSize: 28,
    lineHeight: 35,
  },
  stepLead: { fontSize: 14, lineHeight: 20 },
  optionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  choiceCard: {
    width: '48%',
    minHeight: 84,
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 16,
    justifyContent: 'center',
    gap: 4,
  },
  choiceTitle: { fontSize: 16, fontWeight: '800' },
  choiceSub: { fontSize: 12, fontWeight: '600' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  interestChip: {
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: Radius.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
  interestChipText: { fontSize: 14, fontWeight: '700' },
  inputGroup: { gap: 6 },
  inputLabel: { fontSize: 13, fontWeight: '700' },
  input: {
    minHeight: 46,
    borderRadius: Radius.lg,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  errorText: { fontSize: 12, fontWeight: '700' },
  navActions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  ghostBtn: {
    minHeight: 48,
    paddingHorizontal: 18,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostBtnText: { fontSize: 14, fontWeight: '700' },
  primaryBtn: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: 20,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { fontSize: 14, fontWeight: '800' },
  boxBanner: {
    borderRadius: Radius.xl,
    padding: 18,
    gap: 12,
  },
  boxBannerEyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  boxBannerTotal: { fontSize: 22, fontWeight: '900' },
  boxBannerNote: { fontSize: 13, lineHeight: 18 },
  heroCta: {
    alignSelf: 'flex-start',
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCtaText: { fontSize: 14, fontWeight: '800' },
  emptyCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', textAlign: 'center' },
  emptyDesc: { fontSize: 13, lineHeight: 19, textAlign: 'center' },
  emptyActions: { flexDirection: 'row', gap: 10, marginTop: 4, width: '100%' },
  resultCard: {
    flexDirection: 'row',
    gap: 12,
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 12,
    alignItems: 'center',
  },
  resultName: { fontSize: 14, fontWeight: '700', lineHeight: 19 },
  resultPrice: { fontSize: 15, fontWeight: '900' },
  resultReason: { fontSize: 12, lineHeight: 17 },
  resultBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4, alignItems: 'center' },
  smallPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: Radius.pill,
  },
  smallPrimaryText: { fontSize: 12, fontWeight: '800' },
  smallOutlineBtn: {
    minHeight: 44,
    paddingHorizontal: 13,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallOutlineText: { fontSize: 12, fontWeight: '700' },
  heartPill: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compareCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  compareCol: {
    width: 190,
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 12,
    gap: 5,
  },
  compareColTitle: { fontSize: 13, fontWeight: '700', lineHeight: 17 },
  compareColPrice: { fontSize: 14, fontWeight: '900' },
  compareBadgeText: { fontSize: 11, fontWeight: '700' },
  compareSpecLine: { fontSize: 11, lineHeight: 16 },
  compareReasonLine: { fontSize: 11, fontWeight: '600', lineHeight: 16, marginTop: 2 },
  surpriseBox: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  surpriseTitle: { fontSize: 15, fontWeight: '800' },
  surpriseSub: { fontSize: 12, lineHeight: 17, marginTop: 2 },
  surpriseRevealCard: {
    flexDirection: 'row',
    gap: 12,
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 12,
    alignItems: 'center',
  },
  aiFollowBox: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 16,
  },
});
