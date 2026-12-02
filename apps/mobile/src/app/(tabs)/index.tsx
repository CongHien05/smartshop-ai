import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { MOCK_CATEGORIES, MOCK_PRODUCTS, MOCK_SHOPS, MOCK_VIDEOS, MOCK_TRUSTLENS_CLAIMS } from '@/lib/mocks/catalog';
import { getClaimsForProduct, getClaimsForVideo } from '@/lib/recommendation-engine';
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
  const { width } = useWindowDimensions();
  const { addToCart, recommendations, showToast, orders } = useAppStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'popular' | 'price_asc' | 'price_desc'>('popular');
  const [refreshing, setRefreshing] = useState(false);

  const cardWidth = (width - Spacing.lg * 2 - Spacing.md) / 2;

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = MOCK_PRODUCTS.filter((p) => {
      if (selectedCat !== 'all' && p.category_id !== selectedCat) return false;
      if (q && !p.name.toLowerCase().includes(q)) return false;
      return true;
    });

    if (sortBy === 'price_asc') {
      list = [...list].sort((a, b) => Number(a.price_amount) - Number(b.price_amount));
    } else if (sortBy === 'price_desc') {
      list = [...list].sort((a, b) => Number(b.price_amount) - Number(a.price_amount));
    }
    return list;
  }, [searchQuery, selectedCat, sortBy]);

  const onRefresh = () => {
    setRefreshing(true);
    setTimeout(() => {
      setRefreshing(false);
      showToast('Đã làm mới danh mục Demo', 'info');
    }, 450);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <DemoBanner />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Palette.primary} />}
      >
        {/* Luxury Brand Header */}
        <View style={styles.headerRow}>
          <View style={styles.brandRow}>
            <View style={[styles.logoBox, Shadows.primaryGlow]}>
              <Ionicons name="sparkles" size={18} color={Palette.white} />
              <View style={styles.logoAccentDot} />
            </View>
            <View>
              <Text style={styles.brandTitle}>SmartShop AI</Text>
              <Text style={styles.brandSub}>Thương mại Video Minh bạch · V5</Text>
            </View>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity
              onPress={() => router.push('/orders')}
              style={styles.headerIconBtn}
              accessibilityLabel="Đơn hàng của tôi"
            >
              <Ionicons name="receipt-outline" size={18} color={Palette.text} />
              {orders.length > 0 && <View style={styles.headerBadgeDot} />}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => router.push('/research/intent-pilot')}
              style={styles.missionChip}
            >
              <Ionicons name="compass" size={14} color={Palette.primaryDark} />
              <Text style={styles.missionChipText}>IntentPilot</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Elevated Search + AI Shortcut */}
        <View style={[styles.searchWrap, Shadows.card]}>
          <Ionicons name="search-outline" size={18} color={Palette.muted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Tìm tai nghe, đồng hồ, đèn học..."
            placeholderTextColor={Palette.muted}
            style={styles.searchInput}
            returnKeyType="search"
          />
          {searchQuery.length > 0 ? (
            <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={Palette.muted} />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={() => router.push('/(tabs)/ai')}
              style={styles.searchAiPill}
            >
              <Ionicons name="sparkles" size={12} color={Palette.primary} />
              <Text style={styles.searchAiText}>Hỏi AI</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Flagship Hero Showcase Banner */}
        <View style={[styles.heroShowcase, Shadows.floating]}>
          <View style={styles.heroOrbTop} />
          <View style={styles.heroOrbBottom} />

          <TouchableOpacity
            onPress={() => router.push('/research/trustlens')}
            style={styles.heroTopPill}
          >
            <Ionicons name="shield-checkmark" size={12} color="#34D399" />
            <Text style={styles.heroTopPillText}>TRUSTLENS LIVE COMMERCE</Text>
            <Ionicons name="chevron-forward" size={11} color="#A7F3D0" />
          </TouchableOpacity>

          <Text style={styles.heroShowcaseTitle}>
            Xem video thực tế,{'\n'}kiểm chứng bằng chứng trước khi mua.
          </Text>
          <Text style={styles.heroShowcaseSub}>
            Soi từng tuyên bố Seller trên timeline video và tối ưu giỏ hàng theo ngân sách.
          </Text>

          <View style={styles.heroActionRow}>
            <TouchableOpacity
              activeOpacity={0.88}
              onPress={() => router.push('/(tabs)/video')}
              style={styles.heroPrimaryBtn}
            >
              <Ionicons name="play" size={15} color={Palette.white} />
              <Text style={styles.heroPrimaryText}>Xem Video 9:16</Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.86}
              onPress={() => router.push('/(tabs)/ai')}
              style={styles.heroGhostBtn}
            >
              <Ionicons name="options-outline" size={15} color="#E2E8F0" />
              <Text style={styles.heroGhostText}>Trợ lý AI &amp; FairFeed</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.heroStatsStrip}>
            <View style={styles.heroStatItem}>
              <Text style={styles.heroStatVal}>{MOCK_VIDEOS.length}</Text>
              <Text style={styles.heroStatLabel}>Video MP4</Text>
            </View>
            <View style={styles.heroStatDivider} />
            <TouchableOpacity
              onPress={() => router.push('/research/trustlens')}
              style={styles.heroStatItem}
            >
              <Text style={[styles.heroStatVal, { color: '#34D399' }]}>{MOCK_TRUSTLENS_CLAIMS.length}</Text>
              <Text style={styles.heroStatLabel}>Mốc TrustLens →</Text>
            </TouchableOpacity>
            <View style={styles.heroStatDivider} />
            <View style={styles.heroStatItem}>
              <Text style={styles.heroStatVal}>{MOCK_PRODUCTS.length}</Text>
              <Text style={styles.heroStatLabel}>SP Chính hãng</Text>
            </View>
          </View>
        </View>

        {/* Quick Decision Research Dock */}
        <View style={[styles.quickDock, Shadows.card]}>
          {[
            { label: 'So sánh', hint: '2–4 SP', icon: 'git-compare-outline' as const, bg: '#EEF2FF', tint: '#4F46E5', route: '/research/compare' as const },
            { label: 'IntentPilot', hint: 'Nhiệm vụ', icon: 'compass-outline' as const, bg: '#F5F3FF', tint: '#7C3AED', route: '/research/intent-pilot' as const },
            { label: 'Ngân sách', hint: 'Giới hạn', icon: 'wallet-outline' as const, bg: '#ECFDF5', tint: '#059669', route: '/research/budget' as const },
            { label: 'AI Lab', hint: '4 Mô hình', icon: 'flask-outline' as const, bg: '#FFFBEB', tint: '#D97706', route: '/research/ai-lab' as const },
          ].map((tool) => (
            <TouchableOpacity
              key={tool.route}
              activeOpacity={0.82}
              onPress={() => router.push(tool.route)}
              style={styles.dockItem}
            >
              <View style={[styles.dockIconWrap, { backgroundColor: tool.bg }]}>
                <Ionicons name={tool.icon} size={20} color={tool.tint} />
              </View>
              <Text style={styles.dockLabel}>{tool.label}</Text>
              <Text style={styles.dockHint}>{tool.hint}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Studio Video Discovery Strip */}
        <SectionHeader
          title="Video khám phá"
          subtitle="Chạm vào poster để mở feed toàn màn hình"
          actionLabel="Xem tất cả"
          icon="videocam-outline"
          onAction={() => router.push('/(tabs)/video')}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.videoStrip}>
          {MOCK_VIDEOS.slice(0, 5).map((vid) => {
            const firstProd = MOCK_PRODUCTS.find((p) => vid.product_ids.includes(p.id));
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
                  Shadows.card,
                  { backgroundColor: '#111827' },
                ]}
              >
                {/* Background Studio Art */}
                <View
                  style={[
                    styles.videoPosterGlow,
                    { backgroundColor: visualSpec ? visualSpec.tint : Palette.primary },
                  ]}
                />
                {visualSpec ? (
                  <View style={styles.videoPosterBgIcon}>
                    <Ionicons
                      name={visualSpec.icon}
                      size={74}
                      color="rgba(255,255,255,0.12)"
                    />
                  </View>
                ) : null}

                {/* Top Meta Row */}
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

                {/* Center Glass Play Button */}
                <View style={styles.videoCenterPlay}>
                  <View style={styles.videoPlayBadge}>
                    <Ionicons name="play" size={16} color={Palette.white} style={{ marginLeft: 2 }} />
                  </View>
                </View>

                {/* Bottom Caption & Linked Product */}
                <View style={styles.videoBottomMeta}>
                  <Text style={styles.videoShopText} numberOfLines={1}>
                    @{shop?.name ?? vid.shop_id}
                  </Text>
                  <Text style={styles.videoPreviewCaption} numberOfLines={2}>
                    {vid.caption}
                  </Text>
                  {firstProd ? (
                    <View style={styles.videoProdMiniTag}>
                      <Text style={styles.videoProdMiniPrice}>
                        {formatVND(firstProd.price_amount)}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Explainable Personalized Recommendations */}
        <SectionHeader
          title="Gợi ý dành cho bạn"
          subtitle="Xếp hạng heuristic minh bạch, giải thích từng tiêu chí"
          actionLabel="Mở AI"
          icon="sparkles-outline"
          onAction={() => router.push('/(tabs)/ai')}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recStrip}>
          {recommendations.slice(0, 5).map((rec, index) => {
            const hasVerified = getClaimsForProduct(rec.product.id).some(
              (c) => c.verificationStatus === 'supported'
            );
            return (
              <TouchableOpacity
                key={rec.product.id}
                activeOpacity={0.88}
                onPress={() => router.push(`/product/${rec.product.id}`)}
                style={[styles.recCard, Shadows.card]}
              >
                <View style={styles.recHeaderBadges}>
                  <View style={styles.recRankBadge}>
                    <Text style={styles.recRankText}>Top #{index + 1}</Text>
                  </View>
                  <View style={styles.recScoreBadge}>
                    <Text style={styles.recScoreText}>{Math.round(rec.score * 100)}% phù hợp</Text>
                  </View>
                  {hasVerified && (
                    <Ionicons name="shield-checkmark" size={14} color={Palette.emerald} />
                  )}
                </View>

                <View style={styles.recTopRow}>
                  <ProductVisual
                    productId={rec.product.id}
                    categoryId={rec.product.category_id}
                    size={50}
                    iconSize={24}
                    borderRadius={Radius.md}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.recName} numberOfLines={1}>
                      {rec.product.name}
                    </Text>
                    <Text style={styles.recPrice}>{formatVND(rec.product.price_amount)}</Text>
                  </View>
                  <TouchableOpacity
                    onPress={(e) => {
                      e.stopPropagation();
                      addToCart(rec.product, 1);
                    }}
                    style={styles.recQuickAdd}
                    accessibilityLabel={`Thêm ${rec.product.name}`}
                  >
                    <Ionicons name="add" size={16} color={Palette.white} />
                  </TouchableOpacity>
                </View>

                <Text style={styles.recReason} numberOfLines={2}>
                  {rec.reason}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Category Filter Pills & Sort */}
        <SectionHeader
          title="Danh mục & Sản phẩm"
          subtitle={`${filteredProducts.length} sản phẩm trong catalog Demo`}
          icon="grid-outline"
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catRow}>
          <TouchableOpacity
            onPress={() => setSelectedCat('all')}
            style={[styles.catPill, selectedCat === 'all' && styles.catPillActive]}
          >
            <Text style={[styles.catText, selectedCat === 'all' && styles.catTextActive]}>Tất cả</Text>
          </TouchableOpacity>
          {MOCK_CATEGORIES.map((c) => {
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

        <View style={styles.sortRow}>
          {[
            { id: 'popular' as const, label: 'Phổ biến', icon: 'flame-outline' as const },
            { id: 'price_asc' as const, label: 'Giá thấp → cao', icon: 'trending-up-outline' as const },
            { id: 'price_desc' as const, label: 'Giá cao → thấp', icon: 'trending-down-outline' as const },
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
        {filteredProducts.length === 0 ? (
          <EmptyStateView
            icon="search-outline"
            title="Không tìm thấy sản phẩm"
            description="Hãy thử từ khóa khác hoặc đặt lại bộ lọc danh mục."
            actionLabel="Xem tất cả"
            onAction={() => {
              setSearchQuery('');
              setSelectedCat('all');
            }}
          />
        ) : (
          <View style={styles.grid}>
            {filteredProducts.map((p) => {
              const cat = MOCK_CATEGORIES.find((c) => c.id === p.category_id);
              return (
                <ProductCardView
                  key={p.id}
                  product={p}
                  categoryName={cat?.name}
                  hasVideoEvidence={getClaimsForProduct(p.id).some((c) => c.verificationStatus === 'supported')}
                  widthStyle={{ width: cardWidth }}
                  onPress={() => router.push(`/product/${p.id}`)}
                  onQuickAdd={() => addToCart(p, 1)}
                />
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Palette.background },
  scroll: { flex: 1 },
  content: { padding: Spacing.lg, paddingBottom: 32, gap: Spacing.md },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoBox: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    backgroundColor: Palette.obsidian,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoAccentDot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 6,
    height: 6,
    borderRadius: 99,
    backgroundColor: '#34D399',
  },
  brandTitle: { ...Typography.h1, color: Palette.text, fontSize: 18 },
  brandSub: { fontSize: 11, color: Palette.muted, fontWeight: '600' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBadgeDot: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 7,
    height: 7,
    borderRadius: 99,
    backgroundColor: Palette.rose,
  },
  missionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    backgroundColor: Palette.primaryLight,
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  missionChipText: { fontSize: 12, fontWeight: '700', color: Palette.primaryDark },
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
  heroShowcase: {
    backgroundColor: Palette.obsidian,
    borderRadius: Radius.xxl,
    padding: Spacing.xl,
    overflow: 'hidden',
    gap: 10,
  },
  heroOrbTop: {
    position: 'absolute',
    top: -45,
    right: -35,
    width: 165,
    height: 165,
    borderRadius: 999,
    backgroundColor: 'rgba(99,102,241,0.32)',
  },
  heroOrbBottom: {
    position: 'absolute',
    bottom: -55,
    left: -30,
    width: 140,
    height: 140,
    borderRadius: 999,
    backgroundColor: 'rgba(139,92,246,0.22)',
  },
  heroTopPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  heroTopPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#A7F3D0',
    letterSpacing: 0.7,
  },
  heroShowcaseTitle: {
    fontSize: 21,
    fontWeight: '800',
    lineHeight: 28,
    color: Palette.white,
    letterSpacing: -0.3,
  },
  heroShowcaseSub: {
    fontSize: 12,
    lineHeight: 18,
    color: '#CBD5E1',
  },
  heroActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  heroPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Palette.primary,
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: Radius.md,
  },
  heroPrimaryText: { color: Palette.white, fontSize: 13, fontWeight: '800' },
  heroGhostBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.md,
  },
  heroGhostText: { color: '#F1F5F9', fontSize: 12, fontWeight: '700' },
  heroStatsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.12)',
  },
  heroStatItem: { flex: 1, alignItems: 'center' },
  heroStatVal: { fontSize: 15, fontWeight: '900', color: Palette.white },
  heroStatLabel: { fontSize: 10, color: '#94A3B8', fontWeight: '600', marginTop: 1 },
  heroStatDivider: { width: 1, height: 22, backgroundColor: 'rgba(255,255,255,0.14)' },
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
    width: 46,
    height: 46,
    borderRadius: Radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dockLabel: { fontSize: 12, fontWeight: '700', color: Palette.text, marginTop: 2 },
  dockHint: { fontSize: 10, fontWeight: '600', color: Palette.muted },
  videoStrip: { gap: Spacing.md, paddingRight: 4 },
  videoPreviewCard: {
    width: 146,
    height: 214,
    borderRadius: Radius.xl,
    padding: Spacing.md,
    justifyContent: 'space-between',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  videoPosterGlow: {
    position: 'absolute',
    top: -30,
    left: -20,
    width: 120,
    height: 120,
    borderRadius: 999,
    opacity: 0.35,
  },
  videoPosterBgIcon: {
    position: 'absolute',
    right: -12,
    top: 42,
    transform: [{ rotate: '-10deg' }],
  },
  videoTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  videoDurationPill: {
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: Radius.sm,
  },
  videoDurationText: { color: Palette.white, fontSize: 10, fontWeight: '700' },
  videoTrustPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(5,150,105,0.28)',
    borderWidth: 1,
    borderColor: 'rgba(52,211,153,0.45)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radius.pill,
  },
  videoTrustText: { color: '#A7F3D0', fontSize: 10, fontWeight: '800' },
  videoCenterPlay: { alignItems: 'center', justifyContent: 'center' },
  videoPlayBadge: {
    width: 40,
    height: 40,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(79,70,229,0.88)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoBottomMeta: { gap: 4 },
  videoShopText: { fontSize: 10, fontWeight: '700', color: '#A5B4FC' },
  videoPreviewCaption: { color: Palette.white, fontSize: 12, fontWeight: '700', lineHeight: 16 },
  videoProdMiniTag: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.sm,
    marginTop: 2,
  },
  videoProdMiniPrice: { color: '#FDE68A', fontSize: 10, fontWeight: '800' },
  recStrip: { gap: Spacing.md, paddingRight: 4 },
  recCard: {
    width: 256,
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.md,
    gap: 9,
  },
  recHeaderBadges: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  recRankBadge: {
    backgroundColor: Palette.obsidian,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.sm,
  },
  recRankText: { color: Palette.white, fontSize: 10, fontWeight: '800' },
  recScoreBadge: {
    backgroundColor: Palette.primaryLight,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.sm,
  },
  recScoreText: { color: Palette.primaryDark, fontSize: 10, fontWeight: '800' },
  recTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  recName: { fontSize: 13, fontWeight: '700', color: Palette.text },
  recPrice: { fontSize: 14, fontWeight: '900', color: Palette.primaryDark, marginTop: 2 },
  recQuickAdd: {
    width: 30,
    height: 30,
    borderRadius: Radius.md,
    backgroundColor: Palette.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recReason: { fontSize: 11, color: Palette.textSecondary, lineHeight: 16 },
  catRow: { gap: Spacing.sm },
  catPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
  },
  catPillActive: { backgroundColor: Palette.obsidian, borderColor: Palette.obsidian },
  catText: { fontSize: 12, fontWeight: '600', color: Palette.textSecondary },
  catTextActive: { color: Palette.white },
  sortRow: { flexDirection: 'row', gap: Spacing.sm },
  sortPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radius.md,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
  },
  sortPillActive: { backgroundColor: Palette.primaryLight, borderColor: '#C7D2FE' },
  sortText: { fontSize: 11, fontWeight: '600', color: Palette.muted },
  sortTextActive: { color: Palette.primaryDark, fontWeight: '700' },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
  },
});
