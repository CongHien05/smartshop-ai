import React, { useEffect, useState, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { getClaimsForVideo } from '@/lib/recommendation-engine';
import { getProductEvidenceBreakdown } from '@/lib/evidence/evidence-repository';
import { useAppStore } from '@/features/store/app-store';
import {
  DemoBanner,
  SectionHeader,
  ProductCardView,
  ProductVisual,
  EmptyStateView,
  ErrorStateView,
  AppButton,
  getProductVisualSpec,
} from '@/components/ui/MobileUI';
import { formatVND, formatDurationMs } from '@/lib/utils';
import { isRealModeConfigured, mobileApi } from '@/lib/api/client';
import { useResponsiveGrid } from '@/lib/hooks/use-responsive-grid';
import {
  describeRecommendationStrategyVi,
  formatMobileShopFallback,
  isLikelyExpoWebCorsError,
  matchesVietnameseMobile,
} from '@/lib/commerce/v8-helpers';
import type { ProductCard, ProductDetail } from '@/lib/types';

export default function HomeScreen() {
  const { cardWidth, isNarrow, maxContainerStyle } = useResponsiveGrid();
  const {
    isRealMode,
    addToCart,
    recommendations,
    recommendationMeta,
    orders,
    catalogProducts,
    catalogVideos,
    catalogCategories,
    catalogError,
    catalogNextCursor,
    loadingMoreCatalog,
    loadMoreCatalog,
    reloadCatalog,
    shopNamesById,
    wishlistIds,
    toggleWishlist,
    recentlyViewedIds,
  } = useAppStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'popular' | 'price_asc' | 'price_desc'>('popular');
  const [refreshing, setRefreshing] = useState(false);
  const [catalogFilterResult, setCatalogFilterResult] = useState<{
    key: string;
    items: ProductCard[];
    error?: string;
  } | null>(null);
  const query = searchQuery.trim();
  const category = selectedCat === 'all' ? undefined : selectedCat;
  const filterKey = JSON.stringify([category, query]);
  const fetchFilteredCatalog = isRealModeConfigured() && Boolean(category || query);
  const currentResult = catalogFilterResult?.key === filterKey ? catalogFilterResult : null;

  useEffect(() => {
    if (!fetchFilteredCatalog || refreshing) return;
    let active = true;
    const timer = setTimeout(() => {
      void mobileApi.getProducts({ category_id: category, q: query || undefined }).then((result) => {
        if (!active) return;
        setCatalogFilterResult(result.ok
          ? { key: filterKey, items: result.data.items }
          : { key: filterKey, items: [], error: result.error.message });
      });
    }, query ? 250 : 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [category, fetchFilteredCatalog, filterKey, query, refreshing]);

  const filteredProducts = useMemo(() => {
    let list = fetchFilteredCatalog
      ? currentResult?.items ?? []
      : catalogProducts.filter((p) => {
          if (selectedCat !== 'all' && p.category_id !== selectedCat) return false;
          if (query && !matchesVietnameseMobile(p.name, query)) return false;
          return true;
        });

    if (
      fetchFilteredCatalog &&
      currentResult &&
      !currentResult.error &&
      list.length === 0 &&
      query &&
      catalogProducts.length > 0
    ) {
      // Fallback không dấu trên phạm vi danh mục đang có trong bộ nhớ
      list = catalogProducts.filter((p) => {
        if (selectedCat !== 'all' && p.category_id !== selectedCat) return false;
        return matchesVietnameseMobile(p.name, query);
      });
    }

    if (sortBy === 'price_asc') {
      list = [...list].sort((a, b) => Number(a.price_amount) - Number(b.price_amount));
    } else if (sortBy === 'price_desc') {
      list = [...list].sort((a, b) => Number(b.price_amount) - Number(a.price_amount));
    }
    return list;
  }, [catalogProducts, currentResult, fetchFilteredCatalog, query, selectedCat, sortBy]);

  const recentlyViewedProducts = useMemo(
    () =>
      recentlyViewedIds
        .map((pid) => catalogProducts.find((p) => p.id === pid))
        .filter((p): p is ProductDetail => Boolean(p)),
    [recentlyViewedIds, catalogProducts]
  );

  const strategyInfo = describeRecommendationStrategyVi(recommendationMeta);
  const webCorsBlocked = isLikelyExpoWebCorsError(catalogError, Platform.OS);

  const onRefresh = () => {
    setRefreshing(true);
    void reloadCatalog().finally(() => setRefreshing(false));
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <DemoBanner />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, maxContainerStyle]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Palette.primary} />}
      >
        {catalogError && (
          <ErrorStateView
            title={webCorsBlocked ? 'Trình duyệt Web bị giới hạn CORS' : 'Không thể tải dữ liệu cửa hàng'}
            description={
              webCorsBlocked
                ? 'Ứng dụng Mobile gọi trực tiếp máy chủ thử nghiệm nên trình duyệt Web (Expo Web) bị chính sách CORS chặn. Vui lòng dùng Web Next.js (localhost:3000) trên trình duyệt hoặc quét mã QR bằng Expo Go trên điện thoại.'
                : catalogError
            }
            onRetry={onRefresh}
            retryLabel="Thử tải lại"
          />
        )}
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
            onChangeText={setSearchQuery}
            placeholder="Tìm sản phẩm bạn cần..."
            placeholderTextColor={Palette.muted}
            style={styles.searchInput}
            returnKeyType="search"
          />
          {searchQuery.length > 0 ? (
            <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={8}>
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
            onPress={() => setSelectedCat('all')}
            style={[styles.catPill, selectedCat === 'all' && styles.catPillActive]}
          >
            <Text style={[styles.catText, selectedCat === 'all' && styles.catTextActive]}>Tất cả</Text>
          </TouchableOpacity>
          {catalogCategories.map((c) => {
            const active = selectedCat === c.id;
            return (
              <TouchableOpacity
                key={c.id}
                onPress={() => setSelectedCat(c.id)}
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
          style={[styles.slimBanner, Shadows.card]}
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
            const shopName = shopNamesById[vid.shop_id] ?? formatMobileShopFallback(vid.shop_id);
            const claimCount = isRealMode ? 0 : getClaimsForVideo(vid.id).length;
            const visualSpec = firstProd
              ? getProductVisualSpec(firstProd.id, firstProd.category_id)
              : null;

            return (
              <TouchableOpacity
                key={vid.id}
                activeOpacity={0.88}
                onPress={() => router.push(`/(tabs)/video?v=${vid.id}`)}
                style={[styles.videoPreviewCard, Shadows.card]}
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
                    @{shopName}
                  </Text>
                  <Text style={styles.videoPreviewCaption} numberOfLines={2}>
                    {vid.caption ?? 'Video sản phẩm'}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Product Grid Header & Sort */}
        <SectionHeader
          title="Sản phẩm nổi bật"
          subtitle={fetchFilteredCatalog && !currentResult ? 'Đang tải sản phẩm…' : `${filteredProducts.length} sản phẩm`}
          actionLabel="Mở AI"
          onAction={() => router.push('/(tabs)/ai')}
        />
        <View style={styles.sortRow}>
          {[
            { id: 'popular' as const, label: 'Phổ biến', icon: 'flame-outline' as const },
            { id: 'price_asc' as const, label: 'Giá tăng dần', icon: 'trending-up-outline' as const },
            { id: 'price_desc' as const, label: 'Giá giảm dần', icon: 'trending-down-outline' as const },
          ].map((s) => (
            <TouchableOpacity
              key={s.id}
              onPress={() => setSortBy(s.id)}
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
        </View>

        {/* Two-column Studio Product Grid */}
        {fetchFilteredCatalog && !currentResult ? null : filteredProducts.length === 0 ? (
          <EmptyStateView
            icon="search-outline"
            title={currentResult?.error ? 'Không tải được sản phẩm' : 'Không tìm thấy sản phẩm'}
            description={currentResult?.error ?? 'Hãy thử từ khóa khác hoặc đặt lại bộ lọc danh mục.'}
            actionLabel="Xem tất cả"
            onAction={() => {
              setSearchQuery('');
              setSelectedCat('all');
            }}
          />
        ) : (
          <>
            <View style={styles.grid}>
              {filteredProducts.map((p) => {
                const cat = catalogCategories.find((c) => c.id === p.category_id);
                const ev = isRealMode ? null : getProductEvidenceBreakdown(p.id);
                return (
                  <ProductCardView
                    key={p.id}
                    product={p}
                    categoryName={cat?.name}
                    hasVideoEvidence={Boolean(ev && ev.visualSupportedCount > 0)}
                    catalogVerified={Boolean(ev && ev.catalogSupportedCount > 0)}
                    wishlisted={wishlistIds.includes(p.id)}
                    onToggleWishlist={() => toggleWishlist(p.id)}
                    widthStyle={{ width: cardWidth }}
                    onPress={() => router.push(`/product/${p.id}`)}
                    onQuickAdd={() => addToCart(p, 1)}
                  />
                );
              })}
            </View>
            {!fetchFilteredCatalog && catalogNextCursor && (
              <AppButton
                title={loadingMoreCatalog ? 'Đang tải thêm...' : 'Xem thêm sản phẩm'}
                variant="outline"
                size="sm"
                loading={loadingMoreCatalog}
                onPress={() => void loadMoreCatalog()}
              />
            )}
          </>
        )}

        {/* Recently Viewed Strip (Account-Scoped Local Storage) */}
        {recentlyViewedProducts.length > 0 && (
          <>
            <SectionHeader
              title="Sản phẩm vừa xem"
              subtitle="Lưu riêng theo tài khoản trên thiết bị"
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recStrip}>
              {recentlyViewedProducts.map((p) => (
                <TouchableOpacity
                  key={p.id}
                  activeOpacity={0.88}
                  onPress={() => router.push(`/product/${p.id}`)}
                  style={[styles.recCard, Shadows.card]}
                >
                  <View style={styles.recTopRow}>
                    <ProductVisual
                      productId={p.id}
                      categoryId={p.category_id}
                      thumbnailUrl={p.thumbnail_url}
                      size={44}
                      iconSize={21}
                      borderRadius={Radius.md}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.recName} numberOfLines={1}>
                        {p.name}
                      </Text>
                      <Text style={styles.recPrice}>
                        {formatVND(p.price_amount)}
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </>
        )}

        {/* Explainable Personalized Strip below grid */}
        {recommendations.length > 0 && (
          <>
            <SectionHeader
              title="Gợi ý dành cho bạn"
              subtitle={isRealMode ? strategyInfo.badge : 'Tính từ AI Engine minh bạch'}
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
                      thumbnailUrl={rec.product.thumbnail_url}
                      size={44}
                      iconSize={21}
                      borderRadius={Radius.md}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.recName} numberOfLines={1}>
                        #{index + 1} · {rec.product.name}
                      </Text>
                      <Text style={styles.recPrice}>
                        {formatVND(rec.product.price_amount)}
                      </Text>
                    </View>
                  </View>
                  {!rec.isRealApi && rec.reason ? (
                    <Text style={styles.recReason} numberOfLines={2}>
                      {rec.reason}
                    </Text>
                  ) : null}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </>
        )}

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
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Palette.background },
  scroll: { flex: 1 },
  content: { padding: Spacing.lg, paddingBottom: 32, gap: Spacing.md },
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
