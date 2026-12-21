import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Shadows, Spacing } from '@/theme/tokens';
import { MOCK_CATEGORIES, MOCK_SHOPS } from '@/lib/mocks/catalog';
import { getClaimsForVideo } from '@/lib/recommendation-engine';
import { getProductEvidenceBreakdown } from '@/lib/evidence/evidence-repository';
import { filterAndRankProducts } from '@/lib/commerce/search-filter';
import {
  LAYOUT_MAX_WIDTH,
  computeProductGridMetrics,
  useHydratedDimensions,
} from '@/lib/ui/responsive';
import { useAppStore } from '@/features/store/app-store';
import { useNoel } from '@/lib/noel/noel-store';
import { NOEL_HERO_ASSET } from '@/lib/noel/demo-media';
import { NOEL_MOTION_MS } from '@/lib/noel/theme-season';
import { PULSE_DEMO_CLIPS, getPulseClipByVideoId } from '@/lib/pulse/pulse-media';
import {
  EmptyStateView,
  ProductCardView,
  ProductVisual,
  SectionHeader,
  getProductVisualSpec,
} from '@/components/ui/MobileUI';
import { formatDurationMs, formatVND } from '@/lib/utils';

const BUDGET_QUICK_FILTERS = [
  { label: 'Tất cả', maxPrice: '' },
  { label: 'Đến 300k', maxPrice: '300000' },
  { label: 'Đến 500k', maxPrice: '500000' },
  { label: 'Đến 1 triệu', maxPrice: '1000000' },
] as const;

export default function HomeScreen() {
  const { width, fontScale, hydrated } = useHydratedDimensions();
  const {
    addToCart,
    recommendations,
    showToast,
    orders,
    catalogProducts,
    catalogVideos,
    homeFilterState,
    updateHomeFilterState,
    resetHomeFilterState,
  } = useAppStore();
  const {
    isDemoMode,
    palette,
    isNoel,
    effectiveReducedMotion,
    wishlistIds,
    lastRemovedWishlistId,
    undoLastWishlistRemoval,
    recentlyViewedIds,
    clearRecentlyViewed,
    giftBox,
  } = useNoel();

  const [refreshing, setRefreshing] = useState(false);
  const [measuredWidth, setMeasuredWidth] = useState<number>(0);
  const [priceFilterOpen, setPriceFilterOpen] = useState(
    Boolean(homeFilterState.minPrice || homeFilterState.maxPrice)
  );
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [heroImgError, setHeroImgError] = useState(false);

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const restoredScrollRef = useRef(false);
  const [sparkleOpacity] = useState(() => new Animated.Value(1));

  const searchQuery = homeFilterState.query;
  const selectedCat = homeFilterState.categoryId;
  const sortBy = homeFilterState.sortBy;
  const inStockOnly = homeFilterState.inStockOnly;
  const minPrice = homeFilterState.minPrice;
  const maxPrice = homeFilterState.maxPrice;

  const effectiveContainerWidth =
    measuredWidth > 0 ? measuredWidth : Math.min(width, LAYOUT_MAX_WIDTH.home);
  const isNarrow = effectiveContainerWidth < 360;
  const isDesktop = effectiveContainerWidth >= 760;
  const isSearching = searchQuery.trim().length > 0;

  const gridMetrics = useMemo(
    () =>
      computeProductGridMetrics({
        containerWidth: effectiveContainerWidth,
        fontScale,
        horizontalPadding: Spacing.lg,
        gap: isDesktop ? 16 : Spacing.md,
        maxContainerWidth: LAYOUT_MAX_WIDTH.home,
      }),
    [effectiveContainerWidth, fontScale, isDesktop]
  );

  const handleContainerLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && Math.abs(w - measuredWidth) > 2) {
      setMeasuredWidth(w);
    }
  };

  // One-shot gentle hero sparkle (max 2.4s, disabled under Reduced Motion or Classic theme)
  useEffect(() => {
    if (!isNoel || effectiveReducedMotion) {
      sparkleOpacity.setValue(1);
      return;
    }
    const anim = Animated.sequence([
      Animated.timing(sparkleOpacity, {
        toValue: 0.45,
        duration: Math.round(NOEL_MOTION_MS.heroSparkle / 2),
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(sparkleOpacity, {
        toValue: 1,
        duration: Math.round(NOEL_MOTION_MS.heroSparkle / 2),
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [isNoel, effectiveReducedMotion, sparkleOpacity]);

  useEffect(() => {
    if (!restoredScrollRef.current && homeFilterState.scrollY > 0) {
      restoredScrollRef.current = true;
      const y = homeFilterState.scrollY;
      setTimeout(() => {
        scrollRef.current?.scrollTo({ y, animated: false });
      }, 40);
    }
  }, [homeFilterState.scrollY]);

  const searchResult = useMemo(
    () =>
      filterAndRankProducts(catalogProducts, {
        query: searchQuery,
        categoryId: selectedCat,
        minPriceRaw: minPrice,
        maxPriceRaw: maxPrice,
        inStockOnly,
        sortBy,
      }),
    [catalogProducts, searchQuery, selectedCat, minPrice, maxPrice, inStockOnly, sortBy]
  );

  const filteredProducts = searchResult.items;
  const priceError = searchResult.priceValidation.errorMessage;

  const activeFilterChips = useMemo(() => {
    const chips: { id: string; label: string; onRemove: () => void }[] = [];
    if (searchQuery.trim()) {
      chips.push({
        id: 'q',
        label: `Từ khóa: "${searchQuery.trim()}"`,
        onRemove: () => updateHomeFilterState({ query: '' }),
      });
    }
    if (selectedCat !== 'all') {
      const catName = MOCK_CATEGORIES.find((c) => c.id === selectedCat)?.name ?? selectedCat;
      chips.push({
        id: 'cat',
        label: `Danh mục: ${catName}`,
        onRemove: () => updateHomeFilterState({ categoryId: 'all' }),
      });
    }
    if (inStockOnly) {
      chips.push({
        id: 'stock',
        label: 'Chỉ còn hàng',
        onRemove: () => updateHomeFilterState({ inStockOnly: false }),
      });
    }
    if (minPrice.trim() || maxPrice.trim()) {
      chips.push({
        id: 'price',
        label: `Giá: ${minPrice ? formatVND(minPrice) : '0 ₫'} – ${maxPrice ? formatVND(maxPrice) : '∞'}`,
        onRemove: () => updateHomeFilterState({ minPrice: '', maxPrice: '' }),
      });
    }
    return chips;
  }, [searchQuery, selectedCat, inStockOnly, minPrice, maxPrice, updateHomeFilterState]);

  const handleScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = Math.max(0, Math.round(e.nativeEvent.contentOffset.y));
    if (Math.abs(y - homeFilterState.scrollY) > 12) {
      updateHomeFilterState({ scrollY: y });
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    setRefreshing(false);
    showToast('Đã đồng bộ lại danh mục Demo', 'info');
  };

  const shortcutItems: {
    id: string;
    mobileLabel: string;
    desktopLabel: string;
    icon: keyof typeof Ionicons.glyphMap;
    tintBg: string;
    iconColor: string;
    route: '/(tabs)/video' | '/gifts/box' | '/gifts/card' | '/research/compare';
  }[] = [
    {
      id: 'video',
      mobileLabel: 'Khám phá',
      desktopLabel: 'Mua qua video →',
      icon: 'play-circle-outline',
      tintBg: isNoel ? '#E6EFEA' : '#EEF2FF',
      iconColor: palette.primary,
      route: '/(tabs)/video',
    },
    {
      id: 'box',
      mobileLabel: 'Hộp quà',
      desktopLabel: 'Ghép hộp quà →',
      icon: 'gift-outline',
      tintBg: isNoel ? '#F8E7EA' : '#FFF1F2',
      iconColor: palette.saved,
      route: '/gifts/box',
    },
    {
      id: 'card',
      mobileLabel: 'Viết thiệp',
      desktopLabel: 'Viết thiệp →',
      icon: 'mail-open-outline',
      tintBg: isNoel ? '#F6EDD9' : '#FEF3C7',
      iconColor: '#9A6B22',
      route: '/gifts/card',
    },
    {
      id: 'compare',
      mobileLabel: 'So sánh',
      desktopLabel: 'So sánh quà →',
      icon: 'swap-horizontal',
      tintBg: palette.aiBg,
      iconColor: palette.ai,
      route: '/research/compare',
    },
  ];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.page }]} edges={['top']}>
      <ScrollView
        ref={scrollRef}
        style={[styles.scroll, { backgroundColor: palette.page }]}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        onScrollEndDrag={handleScrollEnd}
        onMomentumScrollEnd={handleScrollEnd}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={palette.primary} />
        }
      >
        <View style={styles.desktopShell} onLayout={handleContainerLayout}>
          {/* Editorial Brand Header (mirrors mobile.webp & web.webp) */}
          <View style={styles.headerRow}>
            <View style={styles.brandRow}>
              <View style={[styles.logoBox, { backgroundColor: palette.primary }]}>
                <Ionicons name="sparkles" size={17} color={isNoel ? palette.heroGold : Palette.white} />
              </View>
              <View style={styles.brandTextWrap}>
                <View style={styles.brandTitleLine}>
                  <Text
                    style={[
                      styles.brandTitle,
                      { color: palette.ink },
                      isNarrow && { fontSize: 16 },
                    ]}
                    numberOfLines={1}
                  >
                    SmartShop AI
                  </Text>
                  {effectiveContainerWidth >= 430 && (
                    <>
                      <View style={[styles.demoDot, { backgroundColor: isNoel ? '#C7A266' : palette.primary }]} />
                      <Text style={[styles.demoTagText, { color: palette.muted }]}>Demo</Text>
                    </>
                  )}
                </View>
              </View>
            </View>

            <View style={styles.headerActions}>
              <TouchableOpacity
                onPress={() => router.push('/gifts/wishlist')}
                style={[styles.headerIconBtn, { backgroundColor: palette.surface, borderColor: palette.line }]}
                accessibilityRole="button"
                accessibilityLabel={`Danh sách Đã lưu (${wishlistIds.length} sản phẩm)`}
              >
                <Ionicons
                  name={wishlistIds.length > 0 ? 'heart' : 'heart-outline'}
                  size={18}
                  color={wishlistIds.length > 0 ? palette.saved : palette.ink}
                />
                {wishlistIds.length > 0 && (
                  <View style={[styles.countPillDot, { backgroundColor: palette.saved }]}>
                    <Text style={styles.countPillText}>{wishlistIds.length}</Text>
                  </View>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => router.push('/gifts/box')}
                style={[styles.headerIconBtn, { backgroundColor: palette.surface, borderColor: palette.line }]}
                accessibilityRole="button"
                accessibilityLabel={`Hộp quà (${giftBox.productIds.length} món)`}
              >
                <Ionicons name="gift-outline" size={18} color={palette.primary} />
                {giftBox.productIds.length > 0 && (
                  <View style={[styles.countPillDot, { backgroundColor: palette.primary }]}>
                    <Text style={styles.countPillText}>{giftBox.productIds.length}</Text>
                  </View>
                )}
              </TouchableOpacity>

              {effectiveContainerWidth >= 480 && (
                <TouchableOpacity
                  onPress={() => router.push('/orders')}
                  style={[styles.headerIconBtn, { backgroundColor: palette.surface, borderColor: palette.line }]}
                  accessibilityRole="button"
                  accessibilityLabel="Đơn hàng của tôi"
                  testID="home-orders-btn"
                >
                  <Ionicons name="receipt-outline" size={18} color={palette.ink} />
                  {orders.length > 0 && (
                    <View style={[styles.headerBadgeDot, { backgroundColor: palette.saved }]} />
                  )}
                </TouchableOpacity>
              )}

              {isDesktop && (
                <TouchableOpacity
                  onPress={() => router.push('/research/trustlens')}
                  style={[
                    styles.trustChip,
                    { backgroundColor: palette.surface, borderColor: palette.line },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Mở TrustLens Hub"
                  testID="home-trustlens-btn"
                >
                  <Ionicons name="shield-checkmark" size={14} color={palette.primary} />
                  <Text style={[styles.trustChipText, { color: palette.primary }]} numberOfLines={1}>
                    TrustLens
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* Wishlist Undo toast strip if user just unsaved */}
          {lastRemovedWishlistId && (
            <View style={[styles.undoStrip, { backgroundColor: palette.heroSurface }]}>
              <Text style={{ color: palette.heroInk, fontSize: 12, flex: 1 }}>
                Đã bỏ lưu 1 món khỏi Đã lưu.
              </Text>
              <TouchableOpacity
                onPress={undoLastWishlistRemoval}
                accessibilityRole="button"
                style={[styles.undoStripBtn, { backgroundColor: palette.heroAction }]}
              >
                <Text style={{ color: palette.onHeroAction, fontSize: 12, fontWeight: '800' }}>
                  Hoàn tác
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Real Search Input + Quick AI Action */}
          <View
            style={[
              styles.searchWrap,
              { backgroundColor: palette.surface, borderColor: palette.line },
              Shadows.card,
            ]}
          >
            <Ionicons name="search-outline" size={18} color={palette.muted} />
            <TextInput
              value={searchQuery}
              onChangeText={(text) => updateHomeFilterState({ query: text })}
              placeholder={isNoel ? 'Tìm món quà bạn thích' : 'Tìm ao thun, dong ho, tai nghe...'}
              placeholderTextColor={palette.muted}
              style={[styles.searchInput, { color: palette.ink }]}
              returnKeyType="search"
              accessibilityLabel="Tìm kiếm sản phẩm tiếng Việt có hoặc không dấu"
            />
            {searchQuery.length > 0 ? (
              <TouchableOpacity
                onPress={() => updateHomeFilterState({ query: '' })}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Xóa từ khóa tìm kiếm"
              >
                <Ionicons name="close-circle" size={18} color={palette.muted} />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                onPress={() => router.push('/(tabs)/ai')}
                style={[styles.searchAiPill, { backgroundColor: palette.aiBg }]}
                accessibilityRole="button"
                accessibilityLabel="Mở Trợ lý AI"
              >
                <Ionicons name="sparkles" size={12} color={palette.ai} />
                <Text style={[styles.searchAiText, { color: palette.ai }]}>Hỏi AI</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Single Editorial Hero Banner (collapses cleanly while actively typing search) */}
          {!isSearching && (
            <View
              style={[
                styles.heroCard,
                {
                  backgroundColor: palette.heroSurface,
                  borderRadius: isDesktop ? 24 : 19,
                  minHeight: isDesktop ? 280 : 204,
                },
                Shadows.floating,
              ]}
            >
              {isNoel && !heroImgError && hydrated && (
                <>
                  <Image
                    source={NOEL_HERO_ASSET}
                    resizeMode="cover"
                    onError={() => setHeroImgError(true)}
                    style={[
                      styles.heroBgImage,
                      isDesktop ? styles.heroBgImageDesktop : styles.heroBgImageMobile,
                    ]}
                    accessibilityIgnoresInvertColors
                  />
                  {/* Left soft pine fade so text remains >= 7:1 contrast over artwork */}
                  <View
                    style={[
                      styles.heroLeftScrim,
                      {
                        backgroundColor: palette.heroSurface,
                        width: isDesktop ? '48%' : '62%',
                      },
                    ]}
                  />
                </>
              )}

              <View style={[styles.heroContent, isDesktop && styles.heroContentDesktop]}>
                <View style={styles.heroEyebrowRow}>
                  <Animated.Text
                    style={[styles.heroEyebrowStar, { color: palette.heroGold, opacity: sparkleOpacity }]}
                  >
                    ✦
                  </Animated.Text>
                  <Text style={[styles.heroEyebrow, { color: palette.heroGold }]}>
                    {isNoel ? 'GIÁNG SINH' : 'SMARTSHOP AI · CHỌN QUÀ THÔNG MINH'}
                  </Text>
                </View>

                <Text
                  style={[
                    styles.heroHeadline,
                    {
                      color: palette.heroInk,
                      fontSize: isDesktop ? 46 : isNarrow ? 25 : 29,
                      lineHeight: isDesktop ? 54 : isNarrow ? 31 : 36,
                    },
                  ]}
                >
                  Quà đúng gu,{'\n'}
                  <Text style={[styles.heroHeadlineItalic, { color: palette.heroGold }]}>
                    trao đúng ý.
                  </Text>
                </Text>

                <TouchableOpacity
                  onPress={() => router.push('/gifts' as Href)}
                  activeOpacity={0.9}
                  accessibilityRole="button"
                  accessibilityLabel="Tìm quà ngay theo 3 bước"
                  style={[styles.heroCtaBtn, { backgroundColor: palette.heroAction }]}
                >
                  <Text style={[styles.heroCtaText, { color: palette.onHeroAction }]}>
                    Tìm quà ngay →
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* 4 Editorial Shortcuts (Circular icons on mobile like mobile.webp, sleek horizontal pills on desktop like web.webp) */}
          {!isSearching && (
            <View style={isDesktop ? styles.desktopShortcutsRow : styles.mobileShortcutsRow}>
              {shortcutItems.map((sc) =>
                isDesktop ? (
                  <TouchableOpacity
                    key={sc.id}
                    onPress={() => router.push(sc.route)}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    style={[
                      styles.desktopShortcutPill,
                      { backgroundColor: palette.surface, borderColor: palette.line },
                    ]}
                  >
                    <View style={[styles.desktopShortcutIcon, { backgroundColor: sc.tintBg }]}>
                      <Ionicons name={sc.icon} size={16} color={sc.iconColor} />
                    </View>
                    <Text style={[styles.desktopShortcutLabel, { color: palette.ink }]}>
                      {sc.desktopLabel}
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    key={sc.id}
                    onPress={() => router.push(sc.route)}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    style={styles.mobileShortcutItem}
                  >
                    <View style={[styles.mobileShortcutCircle, { backgroundColor: sc.tintBg }]}>
                      <Ionicons name={sc.icon} size={20} color={sc.iconColor} />
                    </View>
                    <Text style={[styles.mobileShortcutLabel, { color: palette.ink }]} numberOfLines={1}>
                      {sc.mobileLabel}
                    </Text>
                  </TouchableOpacity>
                )
              )}
            </View>
          )}

          {/* "Gợi ý quà tặng" Section Header + Real Budget Threshold Chips (Tất cả / Đến 300k / 500k / 1 triệu) */}
          <View style={styles.giftSectionHead}>
            <Text
              style={[
                styles.giftSectionTitle,
                { color: palette.ink, fontSize: isDesktop ? 32 : 24, lineHeight: isDesktop ? 40 : 30 },
              ]}
            >
              {isSearching ? `Kết quả (${filteredProducts.length})` : 'Gợi ý quà tặng'}
            </Text>

            <View style={styles.giftHeadRight}>
              <TouchableOpacity
                onPress={() => setShowAdvancedFilters((v) => !v)}
                accessibilityRole="button"
                style={[
                  styles.filterTogglePill,
                  {
                    backgroundColor: showAdvancedFilters ? palette.primaryLight : palette.surface,
                    borderColor: showAdvancedFilters ? palette.primary : palette.line,
                  },
                ]}
              >
                <Ionicons name="options-outline" size={14} color={palette.primary} />
                <Text style={[styles.filterToggleText, { color: palette.primary }]}>Bộ lọc</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  resetHomeFilterState();
                  setShowAdvancedFilters(true);
                }}
                accessibilityRole="button"
                style={styles.seeAllLink}
              >
                <Text style={[styles.seeAllText, { color: palette.primary }]}>Xem tất cả →</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Real Budget Threshold Pills */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.budgetRow}>
            {BUDGET_QUICK_FILTERS.map((b) => {
              const active = minPrice === '' && maxPrice === b.maxPrice;
              return (
                <TouchableOpacity
                  key={b.label}
                  onPress={() =>
                    updateHomeFilterState({ minPrice: '', maxPrice: b.maxPrice })
                  }
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.budgetChip,
                    {
                      backgroundColor: active ? palette.chipActive : palette.chipInactive,
                      borderColor: active ? palette.chipActive : palette.line,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.budgetChipText,
                      { color: active ? palette.onPrimary : palette.ink },
                    ]}
                  >
                    {b.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Full Category / Sort / Stock / Custom Price Filter Drawer (always accessible & open when searching or toggled) */}
          {(showAdvancedFilters || isSearching || activeFilterChips.length > 0) && (
            <View style={[styles.advancedFilterCard, { backgroundColor: palette.surface, borderColor: palette.line }]}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catRow}>
                <TouchableOpacity
                  onPress={() => updateHomeFilterState({ categoryId: 'all' })}
                  style={[
                    styles.catPill,
                    {
                      backgroundColor: selectedCat === 'all' ? palette.primary : palette.page,
                      borderColor: selectedCat === 'all' ? palette.primary : palette.line,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.catText,
                      { color: selectedCat === 'all' ? palette.onPrimary : palette.ink },
                    ]}
                  >
                    Tất cả
                  </Text>
                </TouchableOpacity>
                {MOCK_CATEGORIES.map((c) => {
                  const active = selectedCat === c.id;
                  return (
                    <TouchableOpacity
                      key={c.id}
                      onPress={() => updateHomeFilterState({ categoryId: c.id })}
                      style={[
                        styles.catPill,
                        {
                          backgroundColor: active ? palette.primary : palette.page,
                          borderColor: active ? palette.primary : palette.line,
                        },
                      ]}
                    >
                      <Text style={[styles.catText, { color: active ? palette.onPrimary : palette.ink }]}>
                        {c.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <View style={styles.sortRow}>
                {(
                  [
                    { id: 'default' as const, label: 'Mặc định', icon: 'apps-outline' as const },
                    { id: 'price_asc' as const, label: 'Giá tăng dần', icon: 'trending-up-outline' as const },
                    { id: 'price_desc' as const, label: 'Giá giảm dần', icon: 'trending-down-outline' as const },
                  ] as const
                ).map((s) => {
                  const active = sortBy === s.id;
                  return (
                    <TouchableOpacity
                      key={s.id}
                      onPress={() => updateHomeFilterState({ sortBy: s.id })}
                      style={[
                        styles.sortPill,
                        {
                          backgroundColor: active ? palette.primaryLight : palette.page,
                          borderColor: active ? palette.primary : palette.line,
                        },
                      ]}
                    >
                      <Ionicons name={s.icon} size={13} color={active ? palette.primary : palette.muted} />
                      <Text
                        style={[
                          styles.sortText,
                          { color: active ? palette.primary : palette.muted },
                        ]}
                      >
                        {s.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
                <TouchableOpacity
                  onPress={() => updateHomeFilterState({ inStockOnly: !inStockOnly })}
                  style={[
                    styles.sortPill,
                    {
                      backgroundColor: inStockOnly ? palette.primaryLight : palette.page,
                      borderColor: inStockOnly ? palette.primary : palette.line,
                    },
                  ]}
                >
                  <Ionicons
                    name={inStockOnly ? 'checkmark-circle' : 'cube-outline'}
                    size={13}
                    color={inStockOnly ? palette.primary : palette.muted}
                  />
                  <Text style={[styles.sortText, { color: inStockOnly ? palette.primary : palette.muted }]}>
                    Còn hàng
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setPriceFilterOpen((v) => !v)}
                  style={[
                    styles.sortPill,
                    {
                      backgroundColor:
                        priceFilterOpen || minPrice || maxPrice ? palette.primaryLight : palette.page,
                      borderColor:
                        priceFilterOpen || minPrice || maxPrice ? palette.primary : palette.line,
                    },
                  ]}
                >
                  <Ionicons
                    name="pricetag-outline"
                    size={13}
                    color={priceFilterOpen || minPrice || maxPrice ? palette.primary : palette.muted}
                  />
                  <Text
                    style={[
                      styles.sortText,
                      {
                        color:
                          priceFilterOpen || minPrice || maxPrice ? palette.primary : palette.muted,
                      },
                    ]}
                  >
                    Khoảng giá
                  </Text>
                </TouchableOpacity>
              </View>

              {priceFilterOpen && (
                <View style={styles.priceBox}>
                  <View style={styles.priceInputsRow}>
                    <TextInput
                      value={minPrice}
                      onChangeText={(text) => updateHomeFilterState({ minPrice: text })}
                      placeholder="Giá tối thiểu (VND)"
                      placeholderTextColor={palette.muted}
                      keyboardType="numeric"
                      style={[
                        styles.priceInput,
                        { backgroundColor: palette.page, borderColor: palette.line, color: palette.ink },
                      ]}
                    />
                    <Text style={{ color: palette.muted, fontWeight: '700' }}>–</Text>
                    <TextInput
                      value={maxPrice}
                      onChangeText={(text) => updateHomeFilterState({ maxPrice: text })}
                      placeholder="Giá tối đa (VND)"
                      placeholderTextColor={palette.muted}
                      keyboardType="numeric"
                      style={[
                        styles.priceInput,
                        { backgroundColor: palette.page, borderColor: palette.line, color: palette.ink },
                      ]}
                    />
                  </View>
                  {priceError ? (
                    <Text style={[styles.priceErrorText, { color: palette.saved }]}>{priceError}</Text>
                  ) : null}
                </View>
              )}

              {activeFilterChips.length > 0 && (
                <View style={styles.activeChipsWrap}>
                  {activeFilterChips.map((chip) => (
                    <TouchableOpacity
                      key={chip.id}
                      onPress={chip.onRemove}
                      style={[
                        styles.activeChip,
                        { backgroundColor: palette.primaryLight, borderColor: palette.line },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`Xóa bộ lọc ${chip.label}`}
                    >
                      <Text style={[styles.activeChipText, { color: palette.primary }]}>
                        {chip.label}
                      </Text>
                      <Ionicons name="close" size={12} color={palette.primary} />
                    </TouchableOpacity>
                  ))}
                  <TouchableOpacity onPress={resetHomeFilterState} style={styles.clearAllChip}>
                    <Text style={[styles.clearAllText, { color: palette.saved }]}>Xóa hết</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}

          {/* Responsive Product Grid (1-5 columns, real studio photos + Wishlist + Quick Add) */}
          {filteredProducts.length === 0 ? (
            <View style={{ gap: 10 }}>
              <EmptyStateView
                icon="search-outline"
                title="Không tìm thấy sản phẩm"
                description={
                  priceError
                    ? priceError
                    : 'Thử điều chỉnh từ khóa, ngưỡng giá hoặc dùng Tìm quà ngay.'
                }
                actionLabel="Xóa bộ lọc"
                onAction={resetHomeFilterState}
              />
              <TouchableOpacity
                onPress={() => router.push('/(tabs)/ai')}
                style={[styles.zeroAiFallback, { backgroundColor: palette.aiBg, borderColor: palette.line }]}
              >
                <Ionicons name="sparkles-outline" size={15} color={palette.ai} />
                <Text style={[styles.zeroAiFallbackText, { color: palette.ai }]}>
                  Hỏi Trợ lý AI tìm giúp sản phẩm →
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={[styles.grid, { gap: gridMetrics.gap }]}>
              {filteredProducts.map((p) => {
                const cat = MOCK_CATEGORIES.find((c) => c.id === p.category_id);
                const ev = getProductEvidenceBreakdown(p.id);
                return (
                  <ProductCardView
                    key={p.id}
                    product={p}
                    categoryName={cat?.name}
                    hasVideoEvidence={ev.visualSupportedCount > 0}
                    catalogVerified={ev.catalogSupportedCount > 0}
                    widthStyle={{ width: gridMetrics.cardWidth }}
                    thumbHeight={gridMetrics.thumbHeight}
                    onPress={() => router.push(`/product/${p.id}`)}
                    onQuickAdd={() => addToCart(p, 1)}
                  />
                );
              })}
            </View>
          )}

          {/* Honest subtle Demo illustration disclosure (mirrors web.webp bottom caption) */}
          <Text style={[styles.demoFootNote, { color: palette.muted }]}>
            Sản phẩm Demo · Ảnh minh họa
          </Text>

          {/* Video Discovery Strip below first gift suggestions (Pulse 9:16 3D Demo in Demo Mode) */}
          <SectionHeader
            title="Video Shopping nổi bật"
            subtitle="Minh họa 3D toàn màn hình · Vuốt dọc & xem sản phẩm ngay"
            actionLabel="Mở Khám phá"
            onAction={() => router.push('/(tabs)/video')}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.videoStrip}>
            {(isDemoMode
              ? [
                  ...PULSE_DEMO_CLIPS.map((clip) => ({
                    id: clip.id,
                    caption: clip.hook,
                    duration_ms: clip.durationMs,
                    shop_id: clip.shopId,
                    product_ids: [clip.productId],
                  })),
                  ...catalogVideos.slice(0, 2),
                ]
              : catalogVideos.slice(0, 5)
            ).map((vid) => {
              const pulseClip = getPulseClipByVideoId(vid.id);
              const firstProd = catalogProducts.find((p) => vid.product_ids.includes(p.id));
              const shop = MOCK_SHOPS.find((s) => s.id === vid.shop_id);
              const claimCount = getClaimsForVideo(vid.id).length;
              const visualSpec = firstProd
                ? getProductVisualSpec(firstProd.id, firstProd.category_id)
                : null;

              return (
                <TouchableOpacity
                  key={vid.id}
                  activeOpacity={0.88}
                  onPress={() => router.push(`/(tabs)/video?v=${vid.id}`)}
                  style={[
                    styles.videoPreviewCard,
                    { backgroundColor: pulseClip ? '#08090D' : palette.heroSurface },
                    pulseClip && {
                      width: gridMetrics.columns >= 4 ? 176 : 152,
                      height: gridMetrics.columns >= 4 ? 268 : 236,
                    },
                    !pulseClip &&
                      gridMetrics.columns >= 4 && {
                        width: gridMetrics.cardWidth,
                        height: 268,
                      },
                    Shadows.card,
                  ]}
                >
                  {pulseClip ? (
                    <>
                      {hydrated && (
                        <Image
                          source={pulseClip.posterSource}
                          style={StyleSheet.absoluteFill}
                          resizeMode="cover"
                          accessibilityLabel={pulseClip.alt}
                        />
                      )}
                      <View
                        style={[
                          StyleSheet.absoluteFill,
                          { backgroundColor: 'rgba(8,9,13,0.34)' },
                        ]}
                      />
                    </>
                  ) : visualSpec ? (
                    <View style={styles.videoPosterBgIcon}>
                      <Ionicons name={visualSpec.icon} size={58} color="rgba(255,255,255,0.1)" />
                    </View>
                  ) : null}

                  <View style={styles.videoTopRow}>
                    <View style={styles.videoDurationPill}>
                      <Text style={styles.videoDurationText}>
                        {formatDurationMs(vid.duration_ms)} · {pulseClip ? '3D Demo' : 'Minh họa'}
                      </Text>
                    </View>
                    {claimCount > 0 ? (
                      <View style={styles.videoTrustPill}>
                        <Ionicons name="shield-checkmark" size={10} color={palette.heroGold} />
                        <Text style={[styles.videoTrustText, { color: palette.heroGold }]}>
                          {claimCount}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={styles.videoCenterPlay}>
                    <View
                      style={[
                        styles.videoPlayBadge,
                        { backgroundColor: pulseClip ? '#D1FF51' : palette.primary },
                      ]}
                    >
                      <Ionicons
                        name="play"
                        size={14}
                        color={pulseClip ? '#101409' : Palette.white}
                        style={{ marginLeft: 2 }}
                      />
                    </View>
                  </View>

                  <View style={styles.videoBottomMeta}>
                    <Text
                      style={[
                        styles.videoShopText,
                        { color: pulseClip ? '#D1FF51' : palette.heroGold },
                      ]}
                      numberOfLines={1}
                    >
                      {pulseClip ? pulseClip.shortTitle : `@${shop?.name ?? vid.shop_id}`}
                    </Text>
                    <Text style={styles.videoPreviewCaption} numberOfLines={2}>
                      {vid.caption}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Recently Viewed Strip (max 10, unique, clearable, scoped by mode + account) */}
          {recentlyViewedIds.length > 0 && (() => {
            const recentProducts = recentlyViewedIds
              .map((rid) => catalogProducts.find((p) => p.id === rid))
              .filter((p): p is (typeof catalogProducts)[number] => Boolean(p));
            if (recentProducts.length === 0) return null;
            return (
              <>
                <SectionHeader
                  title={`Sản phẩm vừa xem (${recentProducts.length})`}
                  subtitle="Lưu cục bộ theo tài khoản hiện tại"
                  actionLabel="Xóa lịch sử"
                  onAction={clearRecentlyViewed}
                />
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.recStrip}
                >
                  {recentProducts.map((item) => (
                    <TouchableOpacity
                      key={item.id}
                      activeOpacity={0.88}
                      onPress={() => router.push(`/product/${item.id}`)}
                      style={[
                        styles.recCard,
                        { backgroundColor: palette.surface, borderColor: palette.line },
                        Shadows.card,
                      ]}
                    >
                      <View style={styles.recTopRow}>
                        <ProductVisual
                          productId={item.id}
                          categoryId={item.category_id}
                          imageUrl={item.thumbnail_url}
                          isDemoMode={isDemoMode}
                          size={46}
                          borderRadius={Radius.md}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.recName, { color: palette.ink }]} numberOfLines={2}>
                            {item.name}
                          </Text>
                          <Text style={[styles.recPrice, { color: palette.primary }]}>
                            {formatVND(item.price_amount)}
                          </Text>
                        </View>
                      </View>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </>
            );
          })()}

          {/* Explainable Personalized Strip */}
          <SectionHeader
            title="Gợi ý có giải thích"
            subtitle="Tính từ danh mục Demo minh bạch"
            actionLabel="Mở AI"
            onAction={() => router.push('/(tabs)/ai')}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recStrip}>
            {recommendations.slice(0, 4).map((rec, index) => (
              <TouchableOpacity
                key={rec.product.id}
                activeOpacity={0.88}
                onPress={() => router.push(`/product/${rec.product.id}`)}
                style={[
                  styles.recCard,
                  { backgroundColor: palette.surface, borderColor: palette.line },
                  Shadows.card,
                ]}
              >
                <View style={styles.recTopRow}>
                  <ProductVisual
                    productId={rec.product.id}
                    categoryId={rec.product.category_id}
                    imageUrl={rec.product.thumbnail_url}
                    size={46}
                    borderRadius={Radius.md}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.recName, { color: palette.ink }]} numberOfLines={1}>
                      #{index + 1} · {rec.product.name}
                    </Text>
                    <Text style={[styles.recPrice, { color: palette.primary }]}>
                      {formatVND(rec.product.price_amount)} · {Math.round(rec.score * 100)}%
                    </Text>
                  </View>
                </View>
                <Text style={[styles.recReason, { color: palette.muted }]} numberOfLines={2}>
                  {rec.reason}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Compact Decision Tools Dock */}
          <View
            style={[
              styles.quickDock,
              { backgroundColor: palette.surface, borderColor: palette.line },
              Shadows.card,
            ]}
          >
            {[
              { label: 'Ngân sách', icon: 'wallet-outline' as const, route: '/research/budget' as const },
              { label: 'TrustLens', icon: 'shield-checkmark-outline' as const, route: '/research/trustlens' as const },
              { label: 'IntentPilot', icon: 'compass-outline' as const, route: '/research/intent-pilot' as const },
              { label: 'Cửa hàng', icon: 'storefront-outline' as const, route: '/seller' as const },
            ].map((item) => (
              <TouchableOpacity
                key={item.route}
                onPress={() => router.push(item.route)}
                style={styles.dockItem}
                accessibilityRole="button"
              >
                <View style={[styles.dockIconWrap, { backgroundColor: palette.primaryLight }]}>
                  <Ionicons name={item.icon} size={17} color={palette.primary} />
                </View>
                <Text style={[styles.dockLabel, { color: palette.ink }]} numberOfLines={1}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { flex: 1 },
  content: { paddingBottom: 36 },
  desktopShell: {
    width: '100%',
    maxWidth: LAYOUT_MAX_WIDTH.home,
    alignSelf: 'center',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 },
  logoBox: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  brandTextWrap: { flex: 1, minWidth: 0 },
  brandTitleLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  brandTitle: { fontSize: 18, fontWeight: '800', letterSpacing: -0.2 },
  demoDot: { width: 5, height: 5, borderRadius: 999 },
  demoTagText: { fontSize: 12, fontWeight: '600' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
  headerIconBtn: {
    width: 42,
    height: 42,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  headerBadgeDot: {
    position: 'absolute',
    top: 9,
    right: 9,
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  countPillDot: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 17,
    height: 17,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  countPillText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  trustChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    minHeight: 42,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  trustChipText: { fontSize: 12, fontWeight: '700' },
  undoStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radius.lg,
  },
  undoStripBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingLeft: 14,
    paddingRight: 8,
    height: 46,
  },
  searchInput: { flex: 1, fontSize: 14 },
  searchAiPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radius.pill,
  },
  searchAiText: { fontSize: 12, fontWeight: '800' },
  heroCard: {
    position: 'relative',
    overflow: 'hidden',
    justifyContent: 'center',
  },
  heroBgImage: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    height: '100%',
  },
  heroBgImageDesktop: {
    width: '78%',
  },
  heroBgImageMobile: {
    width: '86%',
    right: -24,
  },
  heroLeftScrim: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    opacity: 0.9,
  },
  heroContent: {
    padding: 20,
    gap: 12,
    maxWidth: '72%',
    zIndex: 2,
  },
  heroContentDesktop: {
    paddingHorizontal: 40,
    paddingVertical: 32,
    gap: 16,
    maxWidth: '52%',
  },
  heroEyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heroEyebrowStar: { fontSize: 13 },
  heroEyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 1.4 },
  heroHeadline: {
    fontFamily: 'Lora_400Regular',
    letterSpacing: -0.3,
  },
  heroHeadlineItalic: {
    fontFamily: 'Lora_400Regular_Italic',
  },
  heroCtaBtn: {
    alignSelf: 'flex-start',
    minHeight: 44,
    paddingHorizontal: 20,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  heroCtaText: { fontSize: 14, fontWeight: '800' },
  mobileShortcutsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  mobileShortcutItem: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  mobileShortcutCircle: {
    width: 48,
    height: 48,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobileShortcutLabel: { fontSize: 12, fontWeight: '700' },
  desktopShortcutsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 14,
    paddingVertical: 4,
  },
  desktopShortcutPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 8,
    paddingRight: 18,
    minHeight: 46,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  desktopShortcutIcon: {
    width: 32,
    height: 32,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  desktopShortcutLabel: { fontSize: 14, fontWeight: '700' },
  giftSectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 4,
  },
  giftSectionTitle: {
    fontFamily: 'Lora_400Regular',
  },
  giftHeadRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  filterTogglePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    minHeight: 36,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  filterToggleText: { fontSize: 12, fontWeight: '700' },
  seeAllLink: { minHeight: 36, justifyContent: 'center' },
  seeAllText: { fontSize: 13, fontWeight: '700' },
  budgetRow: { gap: 8, paddingRight: 4 },
  budgetChip: {
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  budgetChipText: { fontSize: 13, fontWeight: '700' },
  advancedFilterCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  catRow: { gap: 8 },
  catPill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  catText: { fontSize: 12, fontWeight: '600' },
  sortRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sortPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  sortText: { fontSize: 12, fontWeight: '700' },
  priceBox: { gap: 6 },
  priceInputsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  priceInput: {
    flex: 1,
    height: 40,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 13,
  },
  priceErrorText: { fontSize: 12, fontWeight: '700' },
  activeChipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  activeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  activeChipText: { fontSize: 11.5, fontWeight: '700' },
  clearAllChip: { paddingHorizontal: 8, paddingVertical: 6 },
  clearAllText: { fontSize: 12, fontWeight: '800' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  zeroAiFallback: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: Radius.xl,
    borderWidth: 1,
  },
  zeroAiFallbackText: { fontSize: 13, fontWeight: '800' },
  demoFootNote: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 2,
  },
  videoStrip: { gap: 12, paddingRight: 4 },
  videoPreviewCard: {
    width: 132,
    height: 176,
    borderRadius: Radius.xl,
    padding: 12,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  videoPosterBgIcon: {
    position: 'absolute',
    right: -10,
    top: 34,
    transform: [{ rotate: '-10deg' }],
  },
  videoTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 4 },
  videoDurationPill: {
    backgroundColor: 'rgba(0,0,0,0.52)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radius.sm,
  },
  videoDurationText: { color: Palette.white, fontSize: 9.5, fontWeight: '700' },
  videoTrustPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(237,206,147,0.18)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radius.pill,
  },
  videoTrustText: { fontSize: 10, fontWeight: '800' },
  videoCenterPlay: { alignItems: 'center', justifyContent: 'center' },
  videoPlayBadge: {
    width: 34,
    height: 34,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoBottomMeta: { gap: 2 },
  videoShopText: { fontSize: 10, fontWeight: '700' },
  videoPreviewCaption: { color: Palette.white, fontSize: 11, fontWeight: '700', lineHeight: 15 },
  recStrip: { gap: 12, paddingRight: 4 },
  recCard: {
    width: 244,
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  recTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  recName: { fontSize: 13, fontWeight: '700' },
  recPrice: { fontSize: 12, fontWeight: '800', marginTop: 2 },
  recReason: { fontSize: 11.5, lineHeight: 16 },
  quickDock: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderRadius: Radius.xl,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  dockItem: { flex: 1, alignItems: 'center', gap: 6 },
  dockIconWrap: {
    width: 38,
    height: 38,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dockLabel: { fontSize: 11.5, fontWeight: '700' },
});
