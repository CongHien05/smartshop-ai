import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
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
import {
  DemoBanner,
  SectionHeader,
  ProductCardView,
  ProductVisual,
  EmptyStateView,
  getProductVisualSpec,
} from '@/components/ui/MobileUI';
import { formatVND, formatDurationMs } from '@/lib/utils';

export default function HomeScreen() {
  const { width, fontScale } = useHydratedDimensions();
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

  const [refreshing, setRefreshing] = useState(false);
  const [measuredWidth, setMeasuredWidth] = useState<number>(0);
  const [priceFilterOpen, setPriceFilterOpen] = useState(
    Boolean(homeFilterState.minPrice || homeFilterState.maxPrice)
  );
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const restoredScrollRef = useRef(false);

  const searchQuery = homeFilterState.query;
  const selectedCat = homeFilterState.categoryId;
  const sortBy = homeFilterState.sortBy;
  const inStockOnly = homeFilterState.inStockOnly;
  const minPrice = homeFilterState.minPrice;
  const maxPrice = homeFilterState.maxPrice;

  const effectiveContainerWidth =
    measuredWidth > 0 ? measuredWidth : Math.min(width, LAYOUT_MAX_WIDTH.home);
  const isNarrow = effectiveContainerWidth < 360;
  const gridMetrics = useMemo(
    () =>
      computeProductGridMetrics({
        containerWidth: effectiveContainerWidth,
        fontScale,
        horizontalPadding: Spacing.lg,
        gap: Spacing.md,
        maxContainerWidth: LAYOUT_MAX_WIDTH.home,
      }),
    [effectiveContainerWidth, fontScale]
  );

  const handleContainerLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && Math.abs(w - measuredWidth) > 2) {
      setMeasuredWidth(w);
    }
  };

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

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <DemoBanner />
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        onScrollEndDrag={handleScrollEnd}
        onMomentumScrollEnd={handleScrollEnd}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Palette.primary} />}
      >
        <View style={styles.desktopShell} onLayout={handleContainerLayout}>
        {/* Clean Responsive Brand Header (safe on 320px width & large fonts) */}
        <View style={styles.headerRow}>
          <View style={styles.brandRow}>
            <View style={styles.logoBox}>
              <Ionicons name="sparkles" size={17} color={Palette.white} />
            </View>
            <View style={styles.brandTextWrap}>
              <Text
                style={[styles.brandTitle, isNarrow && { fontSize: 15.5 }]}
                numberOfLines={1}
              >
                SmartShop AI
              </Text>
              <Text style={styles.brandSub} numberOfLines={1}>
                Video &amp; AI Shopping
              </Text>
            </View>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity
              onPress={() => router.push('/orders')}
              style={styles.headerIconBtn}
              accessibilityRole="button"
              accessibilityLabel="Đơn hàng của tôi"
              testID="home-orders-btn"
            >
              <Ionicons name="receipt-outline" size={18} color={Palette.text} />
              {orders.length > 0 && <View style={styles.headerBadgeDot} />}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => router.push('/research/trustlens')}
              style={[styles.trustChip, isNarrow && { paddingHorizontal: 8, paddingVertical: 8 }]}
              accessibilityRole="button"
              accessibilityLabel="Mở TrustLens Hub"
              testID="home-trustlens-btn"
            >
              <Ionicons name="shield-checkmark" size={14} color={Palette.emerald} />
              <Text style={[styles.trustChipText, isNarrow && { fontSize: 11 }]} numberOfLines={1}>
                TrustLens
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Search Input + Quick AI Action */}
        <View style={[styles.searchWrap, Shadows.card]}>
          <Ionicons name="search-outline" size={18} color={Palette.muted} />
          <TextInput
            value={searchQuery}
            onChangeText={(text) => updateHomeFilterState({ query: text })}
            placeholder="Tìm ao thun, dong ho, tai nghe..."
            placeholderTextColor={Palette.muted}
            style={styles.searchInput}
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
              <Ionicons name="close-circle" size={18} color={Palette.muted} />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity onPress={() => router.push('/(tabs)/ai')} style={styles.searchAiPill}>
              <Ionicons name="sparkles" size={12} color={Palette.primary} />
              <Text style={styles.searchAiText}>Hỏi AI</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Compact Category Navigation Near Top */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catRow}>
          <TouchableOpacity
            onPress={() => updateHomeFilterState({ categoryId: 'all' })}
            style={[styles.catPill, selectedCat === 'all' && styles.catPillActive]}
          >
            <Text style={[styles.catText, selectedCat === 'all' && styles.catTextActive]}>Tất cả</Text>
          </TouchableOpacity>
          {MOCK_CATEGORIES.map((c) => {
            const active = selectedCat === c.id;
            return (
              <TouchableOpacity
                key={c.id}
                onPress={() => updateHomeFilterState({ categoryId: c.id })}
                style={[styles.catPill, active && styles.catPillActive]}
              >
                <Text style={[styles.catText, active && styles.catTextActive]}>{c.name}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Slim Editorial Video Shopping Banner */}
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => router.push('/(tabs)/video')}
          style={[
            styles.slimBanner,
            gridMetrics.columns >= 4 && styles.slimBannerDesktop,
            Shadows.card,
          ]}
        >
          <View style={styles.slimBannerLeft}>
            <View style={styles.slimPill}>
              <Ionicons name="videocam" size={11} color="#A7F3D0" />
              <Text style={styles.slimPillText}>VIDEO SHOPPING 9:16</Text>
            </View>
            <Text style={styles.slimTitle}>Lướt video thực tế &amp; soi bằng chứng TrustLens</Text>
          </View>
          <View style={styles.slimPlayCircle}>
            <Ionicons name="play" size={18} color={Palette.white} style={{ marginLeft: 2 }} />
          </View>
        </TouchableOpacity>

        {/* Video Discovery Strip */}
        <SectionHeader
          title="Video nổi bật"
          subtitle="Chạm poster để mở toàn màn hình"
          actionLabel="Xem tất cả"
          onAction={() => router.push('/(tabs)/video')}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.videoStrip}>
          {catalogVideos.slice(0, 5).map((vid) => {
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
                  gridMetrics.columns >= 4 && {
                    width: gridMetrics.cardWidth,
                    height: 118,
                  },
                  Shadows.card,
                ]}
              >
                {visualSpec ? (
                  <View style={styles.videoPosterBgIcon}>
                    <Ionicons
                      name={visualSpec.icon}
                      size={62}
                      color="rgba(255,255,255,0.12)"
                    />
                  </View>
                ) : null}

                <View style={styles.videoTopRow}>
                  <View style={styles.videoDurationPill}>
                    <Text style={styles.videoDurationText}>
                      {formatDurationMs(vid.duration_ms)}
                    </Text>
                  </View>
                  {claimCount > 0 ? (
                    <View style={styles.videoTrustPill}>
                      <Ionicons name="shield-checkmark" size={10} color="#34D399" />
                      <Text style={styles.videoTrustText}>{claimCount}</Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.videoCenterPlay}>
                  <View style={styles.videoPlayBadge}>
                    <Ionicons name="play" size={15} color={Palette.white} style={{ marginLeft: 2 }} />
                  </View>
                </View>

                <View style={styles.videoBottomMeta}>
                  <Text style={styles.videoShopText} numberOfLines={1}>
                    @{shop?.name ?? vid.shop_id}
                  </Text>
                  <Text style={styles.videoPreviewCaption} numberOfLines={2}>
                    {vid.caption}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Product Grid Header & Sort + Filters */}
        <SectionHeader
          title="Sản phẩm nổi bật"
          subtitle={`${filteredProducts.length} sản phẩm`}
          actionLabel="Mở AI"
          onAction={() => router.push('/(tabs)/ai')}
        />
        <View style={styles.sortRow}>
          {[
            { id: 'default' as const, label: 'Mặc định', icon: 'apps-outline' as const },
            { id: 'price_asc' as const, label: 'Giá tăng dần', icon: 'trending-up-outline' as const },
            { id: 'price_desc' as const, label: 'Giá giảm dần', icon: 'trending-down-outline' as const },
          ].map((s) => (
            <TouchableOpacity
              key={s.id}
              onPress={() => updateHomeFilterState({ sortBy: s.id })}
              style={[styles.sortPill, sortBy === s.id && styles.sortPillActive]}
            >
              <Ionicons
                name={s.icon}
                size={12}
                color={sortBy === s.id ? Palette.primaryDark : Palette.muted}
              />
              <Text style={[styles.sortText, sortBy === s.id && styles.sortTextActive]}>{s.label}</Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            onPress={() => updateHomeFilterState({ inStockOnly: !inStockOnly })}
            style={[styles.sortPill, inStockOnly && styles.sortPillActive]}
          >
            <Ionicons
              name={inStockOnly ? 'checkmark-circle' : 'cube-outline'}
              size={12}
              color={inStockOnly ? Palette.primaryDark : Palette.muted}
            />
            <Text style={[styles.sortText, inStockOnly && styles.sortTextActive]}>Còn hàng</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setPriceFilterOpen((v) => !v)}
            style={[styles.sortPill, (priceFilterOpen || Boolean(minPrice || maxPrice)) && styles.sortPillActive]}
          >
            <Ionicons
              name="pricetag-outline"
              size={12}
              color={priceFilterOpen || Boolean(minPrice || maxPrice) ? Palette.primaryDark : Palette.muted}
            />
            <Text
              style={[
                styles.sortText,
                (priceFilterOpen || Boolean(minPrice || maxPrice)) && styles.sortTextActive,
              ]}
            >
              Khoảng giá
            </Text>
          </TouchableOpacity>
        </View>

        {priceFilterOpen && (
          <View style={[styles.priceFilterBox, Shadows.card]}>
            <View style={styles.priceInputRow}>
              <TextInput
                value={minPrice}
                onChangeText={(t) => updateHomeFilterState({ minPrice: t.replace(/[^\d]/g, '') })}
                placeholder="Giá từ (VND)"
                placeholderTextColor={Palette.muted}
                keyboardType="numeric"
                style={styles.priceInput}
              />
              <Text style={{ color: Palette.muted, fontWeight: '700' }}>–</Text>
              <TextInput
                value={maxPrice}
                onChangeText={(t) => updateHomeFilterState({ maxPrice: t.replace(/[^\d]/g, '') })}
                placeholder="Đến (VND)"
                placeholderTextColor={Palette.muted}
                keyboardType="numeric"
                style={styles.priceInput}
              />
            </View>
            {priceError ? <Text style={styles.priceErrorText}>{priceError}</Text> : null}
          </View>
        )}

        {activeFilterChips.length > 0 && (
          <View style={styles.activeChipsWrap}>
            {activeFilterChips.map((chip) => (
              <TouchableOpacity
                key={chip.id}
                onPress={chip.onRemove}
                style={styles.activeChip}
                accessibilityRole="button"
                accessibilityLabel={`Xóa bộ lọc ${chip.label}`}
              >
                <Text style={styles.activeChipText}>{chip.label}</Text>
                <Ionicons name="close" size={12} color={Palette.primaryDark} />
              </TouchableOpacity>
            ))}
            <TouchableOpacity onPress={resetHomeFilterState} style={styles.clearAllChip}>
              <Text style={styles.clearAllText}>Xóa hết</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Responsive Product Grid (1-5 columns based on actual container width) */}
        {filteredProducts.length === 0 ? (
          <View style={{ gap: 10 }}>
            <EmptyStateView
              icon="search-outline"
              title="Không tìm thấy sản phẩm"
              description={
                priceError
                  ? priceError
                  : 'Thử điều chỉnh từ khóa, khoảng giá hoặc chuyển sang hỏi Trợ lý AI.'
              }
              actionLabel="Xóa bộ lọc"
              onAction={resetHomeFilterState}
            />
            <TouchableOpacity
              onPress={() => router.push('/(tabs)/ai')}
              style={styles.zeroAiFallback}
            >
              <Ionicons name="sparkles-outline" size={15} color={Palette.primaryDark} />
              <Text style={styles.zeroAiFallbackText}>Hỏi Trợ lý AI tìm giúp sản phẩm →</Text>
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

        {/* Explainable Personalized Strip below grid */}
        <SectionHeader
          title="Gợi ý có giải thích"
          subtitle="Tính từ AI Engine minh bạch"
          actionLabel="Xem thêm"
          onAction={() => router.push('/(tabs)/ai')}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recStrip}>
          {recommendations.slice(0, 4).map((rec, index) => (
            <TouchableOpacity
              key={rec.product.id}
              activeOpacity={0.88}
              onPress={() => router.push(`/product/${rec.product.id}`)}
              style={[styles.recCard, Shadows.card]}
            >
              <View style={styles.recTopRow}>
                <ProductVisual
                  productId={rec.product.id}
                  categoryId={rec.product.category_id}
                  size={44}
                  iconSize={21}
                  borderRadius={Radius.md}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.recName} numberOfLines={1}>
                    #{index + 1} · {rec.product.name}
                  </Text>
                  <Text style={styles.recPrice}>
                    {formatVND(rec.product.price_amount)} · {Math.round(rec.score * 100)}%
                  </Text>
                </View>
              </View>
              <Text style={styles.recReason} numberOfLines={2}>
                {rec.reason}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Compact Decision Quick Links */}
        <View style={[styles.quickDock, Shadows.card]}>
          {[
            { label: 'IntentPilot', icon: 'compass-outline' as const, bg: '#F5F3FF', tint: '#7C3AED', route: '/research/intent-pilot' as const },
            { label: 'So sánh', icon: 'git-compare-outline' as const, bg: '#EEF2FF', tint: '#4F46E5', route: '/research/compare' as const },
            { label: 'Ngân sách', icon: 'wallet-outline' as const, bg: '#ECFDF5', tint: '#059669', route: '/research/budget' as const },
            { label: 'TrustLens', icon: 'shield-checkmark-outline' as const, bg: '#ECFEFF', tint: '#0891B2', route: '/research/trustlens' as const },
          ].map((tool) => (
            <TouchableOpacity
              key={tool.route}
              activeOpacity={0.82}
              onPress={() => router.push(tool.route)}
              style={styles.dockItem}
            >
              <View style={[styles.dockIconWrap, { backgroundColor: tool.bg }]}>
                <Ionicons name={tool.icon} size={19} color={tool.tint} />
              </View>
              <Text style={styles.dockLabel}>{tool.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Palette.background },
  scroll: { flex: 1 },
  content: { paddingBottom: 32, alignItems: 'center' },
  desktopShell: {
    width: '100%',
    maxWidth: LAYOUT_MAX_WIDTH.home,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    gap: Spacing.md,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 },
  brandTextWrap: { flex: 1, minWidth: 0 },
  logoBox: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    backgroundColor: Palette.obsidian,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  brandTitle: { ...Typography.h1, color: Palette.text, fontSize: 17 },
  brandSub: { fontSize: 11, color: Palette.muted, fontWeight: '600' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 },
  headerIconBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBadgeDot: {
    position: 'absolute',
    top: 9,
    right: 9,
    width: 7,
    height: 7,
    borderRadius: 99,
    backgroundColor: Palette.rose,
  },
  trustChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    backgroundColor: Palette.emeraldBg,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  trustChipText: { fontSize: 12, fontWeight: '700', color: Palette.emerald },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    borderRadius: Radius.xl,
    paddingLeft: 14,
    paddingRight: 8,
    height: 46,
  },
  searchInput: { flex: 1, fontSize: 14, color: Palette.text },
  searchAiPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Palette.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  searchAiText: { fontSize: 11, fontWeight: '800', color: Palette.primaryDark },
  catRow: { gap: Spacing.sm },
  catPill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
  },
  catPillActive: { backgroundColor: Palette.obsidian, borderColor: Palette.obsidian },
  catText: { fontSize: 12, fontWeight: '600', color: Palette.textSecondary },
  catTextActive: { color: Palette.white },
  slimBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Palette.obsidian,
    borderRadius: Radius.xl,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  slimBannerDesktop: {
    paddingVertical: 10,
  },
  slimBannerLeft: { flex: 1, gap: 4 },
  slimPill: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  slimPillText: { fontSize: 10, fontWeight: '800', color: '#A7F3D0', letterSpacing: 0.6 },
  slimTitle: { fontSize: 14, fontWeight: '700', color: Palette.white, lineHeight: 19 },
  slimPlayCircle: {
    width: 40,
    height: 40,
    borderRadius: Radius.pill,
    backgroundColor: Palette.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoStrip: { gap: Spacing.md, paddingRight: 4 },
  videoPreviewCard: {
    width: 128,
    height: 178,
    borderRadius: Radius.xl,
    backgroundColor: '#111827',
    padding: Spacing.md,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  videoPosterBgIcon: {
    position: 'absolute',
    right: -10,
    top: 38,
    transform: [{ rotate: '-10deg' }],
  },
  videoTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  videoDurationPill: {
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radius.sm,
  },
  videoDurationText: { color: Palette.white, fontSize: 10, fontWeight: '700' },
  videoTrustPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(5,150,105,0.28)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radius.pill,
  },
  videoTrustText: { color: '#A7F3D0', fontSize: 10, fontWeight: '800' },
  videoCenterPlay: { alignItems: 'center', justifyContent: 'center' },
  videoPlayBadge: {
    width: 34,
    height: 34,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(79,70,229,0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoBottomMeta: { gap: 2 },
  videoShopText: { fontSize: 10, fontWeight: '700', color: '#A5B4FC' },
  videoPreviewCaption: { color: Palette.white, fontSize: 11, fontWeight: '700', lineHeight: 15 },
  sortRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  sortPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.md,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
  },
  sortPillActive: { backgroundColor: Palette.primaryLight, borderColor: '#C7D2FE' },
  sortText: { fontSize: 11, fontWeight: '600', color: Palette.muted },
  sortTextActive: { color: Palette.primaryDark, fontWeight: '700' },
  priceFilterBox: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: 10,
    gap: 6,
  },
  priceInputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  priceInput: {
    flex: 1,
    minHeight: 40,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.md,
    paddingHorizontal: 10,
    fontSize: 12,
    color: Palette.text,
    backgroundColor: Palette.background,
  },
  priceErrorText: { fontSize: 11, fontWeight: '700', color: Palette.rose },
  activeChipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  activeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    backgroundColor: Palette.primaryLight,
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  activeChipText: { fontSize: 11, fontWeight: '700', color: Palette.primaryDark },
  clearAllChip: { paddingHorizontal: 8, paddingVertical: 5 },
  clearAllText: { fontSize: 11, fontWeight: '800', color: Palette.rose },
  zeroAiFallback: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: Radius.lg,
    backgroundColor: Palette.primaryLight,
  },
  zeroAiFallbackText: { fontSize: 12, fontWeight: '800', color: Palette.primaryDark },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md },
  recStrip: { gap: Spacing.md, paddingRight: 4 },
  recCard: {
    width: 240,
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.md,
    gap: 7,
  },
  recTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  recName: { fontSize: 13, fontWeight: '700', color: Palette.text },
  recPrice: { fontSize: 12, fontWeight: '800', color: Palette.primaryDark, marginTop: 2 },
  recReason: { fontSize: 11, color: Palette.textSecondary, lineHeight: 15 },
  quickDock: {
    flexDirection: 'row',
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
    justifyContent: 'space-around',
  },
  dockItem: { alignItems: 'center', gap: 4, flex: 1 },
  dockIconWrap: {
    width: 40,
    height: 40,
    borderRadius: Radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dockLabel: { fontSize: 11, fontWeight: '700', color: Palette.text },
});
