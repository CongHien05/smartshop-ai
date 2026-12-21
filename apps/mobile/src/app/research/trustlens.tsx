import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { MOCK_SHOPS } from '@/lib/mocks/catalog';
import { getNormalizedTrustLensClaims } from '@/lib/evidence/evidence-repository';
import { useAppStore } from '@/features/store/app-store';
import type { TrustLensClaim } from '@/lib/types';
import { formatTimestampMmSs } from '@/lib/utils';
import { EmptyStateView, ProductVisual, StatusBadge } from '@/components/ui/MobileUI';

type StatusFilter = 'all' | TrustLensClaim['verificationStatus'];
type SourceFilter = 'all' | TrustLensClaim['sourceType'];

const STATUS_CFG: Record<
  TrustLensClaim['verificationStatus'],
  {
    label: string;
    tone: 'evidence' | 'error' | 'warning' | 'neutral';
    icon: keyof typeof Ionicons.glyphMap;
    color: string;
  }
> = {
  supported: { label: 'Được chứng minh', tone: 'evidence', icon: 'checkmark-circle', color: Palette.evidenceText },
  contradicted: { label: 'Mâu thuẫn', tone: 'error', icon: 'close-circle', color: Palette.rose },
  insufficient: { label: 'Chưa đủ bằng chứng', tone: 'warning', icon: 'alert-circle', color: Palette.warning },
  not_evaluated: { label: 'Chưa đánh giá', tone: 'neutral', icon: 'ellipse-outline', color: Palette.muted },
};

const SOURCE_LABELS: Record<TrustLensClaim['sourceType'], string> = {
  visual_demo: 'Trình diễn video',
  catalog_spec: 'Thông số Catalog',
  seller_claim: 'Tuyên bố Seller',
  ai_interpretation: 'Diễn giải AI',
};

export default function TrustLensHubScreen() {
  const { isRealMode, allCatalogProducts, catalogVideos } = useAppStore();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [shopFilter, setShopFilter] = useState<string>('all');

  const resolvedClaims = useMemo(
    () => (isRealMode ? [] : getNormalizedTrustLensClaims({ videos: catalogVideos })),
    [isRealMode, catalogVideos]
  );

  const summary = useMemo(() => {
    const total = resolvedClaims.length;
    const supported = resolvedClaims.filter((c) => c.verificationStatus === 'supported').length;
    const contradicted = resolvedClaims.filter((c) => c.verificationStatus === 'contradicted').length;
    const pending = total - supported - contradicted;

    const shopScores = MOCK_SHOPS.map((shop) => {
      const shopProdIds = new Set(allCatalogProducts.filter((p) => p.shop_id === shop.id).map((p) => p.id));
      const shopClaims = resolvedClaims.filter((c) => shopProdIds.has(c.productId));
      const sup = shopClaims.filter((c) => c.verificationStatus === 'supported').length;
      const con = shopClaims.filter((c) => c.verificationStatus === 'contradicted').length;
      const ratio = shopClaims.length > 0 ? Math.round((sup / shopClaims.length) * 100) : 0;
      return { shop, total: shopClaims.length, supported: sup, contradicted: con, ratio };
    });

    return { total, supported, contradicted, pending, shopScores };
  }, [allCatalogProducts, resolvedClaims]);

  const filteredClaims = useMemo(() => {
    return resolvedClaims.filter((c) => {
      if (statusFilter !== 'all' && c.verificationStatus !== statusFilter) return false;
      if (sourceFilter !== 'all' && c.sourceType !== sourceFilter) return false;
      if (shopFilter !== 'all') {
        const prod = allCatalogProducts.find((p) => p.id === c.productId);
        if (!prod || prod.shop_id !== shopFilter) return false;
      }
      return true;
    });
  }, [resolvedClaims, statusFilter, sourceFilter, shopFilter, allCatalogProducts]);

  const supPct = summary.total > 0 ? Math.round((summary.supported / summary.total) * 100) : 0;
  const conPct = summary.total > 0 ? Math.round((summary.contradicted / summary.total) * 100) : 0;
  const penPct = Math.max(0, 100 - supPct - conPct);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>TrustLens Evidence Hub</Text>
        <TouchableOpacity onPress={() => router.push('/(tabs)/video')} style={styles.iconBtn}>
          <Ionicons name="play" size={18} color={Palette.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {isRealMode ? (
          <>
            <View style={[styles.heroBanner, Shadows.floating]}>
              <View style={styles.heroOrb} />
              <StatusBadge label="TRUSTLENS · CHƯA MỞ TRÊN REAL API" tone="warning" icon="shield-outline" />
              <Text style={styles.heroTitle}>Radar Minh Bạch Bằng Chứng Video</Text>
              <Text style={styles.heroSub}>
                Dữ liệu đối chiếu mốc thời gian TrustLens cho danh mục thật chưa được Backend cung cấp trong giai đoạn hiện tại. Ứng dụng không hiển thị số liệu mô phỏng thay cho dữ liệu thật.
              </Text>
            </View>
            <EmptyStateView
              icon="shield-checkmark-outline"
              title="Chưa có dữ liệu bằng chứng TrustLens từ máy chủ"
              description="Bạn vẫn có thể xem video thực tế từ các gian hàng và đối chiếu mô tả, thông số kỹ thuật cùng đánh giá thực trên trang chi tiết sản phẩm."
              actionLabel="Mở Video Shopping"
              onAction={() => router.push('/(tabs)/video')}
            />
          </>
        ) : (
        <>
        {/* Obsidian Overview Banner */}
        <View style={[styles.heroBanner, Shadows.floating]}>
          <View style={styles.heroOrb} />
          <StatusBadge label="TRUY XUẤT BẰNG CHỨNG · DEMO" tone="evidence" icon="shield-checkmark" />
          <Text style={styles.heroTitle}>Radar Minh Bạch Tuyên Bố Sản Phẩm</Text>
          <Text style={styles.heroSub}>
            Tuyên bố hình ảnh trên clip mẫu kỹ thuật (CC0/CC-BY) được tự động gắn &quot;Chưa đủ bằng chứng&quot;; chỉ thông số Catalog đối chiếu mới tính là Được chứng minh.
          </Text>

          <View style={styles.stackBar}>
            {supPct > 0 && <View style={{ flex: supPct, backgroundColor: '#10B981' }} />}
            {penPct > 0 && <View style={{ flex: penPct, backgroundColor: '#F59E0B' }} />}
            {conPct > 0 && <View style={{ flex: conPct, backgroundColor: '#FB7185' }} />}
          </View>

          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={[styles.statVal, { color: '#34D399' }]}>{summary.supported}</Text>
              <Text style={styles.statLabel}>Chứng minh</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statBox}>
              <Text style={[styles.statVal, { color: '#FBBF24' }]}>{summary.pending}</Text>
              <Text style={styles.statLabel}>Chưa đủ / Chờ</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statBox}>
              <Text style={[styles.statVal, { color: '#FB7185' }]}>{summary.contradicted}</Text>
              <Text style={styles.statLabel}>Mâu thuẫn</Text>
            </View>
          </View>
        </View>

        {/* Shop Transparency Radar */}
        <View style={[styles.card, Shadows.card]}>
          <Text style={styles.cardTitle}>Minh bạch theo Gian hàng (Chạm để lọc)</Text>
          <View style={{ gap: 10, marginTop: 6 }}>
            {summary.shopScores.map((item) => {
              const selected = shopFilter === item.shop.id;
              return (
                <TouchableOpacity
                  key={item.shop.id}
                  onPress={() => setShopFilter(selected ? 'all' : item.shop.id)}
                  style={[styles.shopScoreRow, selected && styles.shopScoreRowActive]}
                >
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.shopName}>{item.shop.name}</Text>
                      <Text style={styles.shopRatio}>
                        {item.supported}/{item.total} mốc ({item.ratio}%)
                      </Text>
                    </View>
                    <View style={styles.shopBarTrack}>
                      <View style={[styles.shopBarFill, { width: `${item.ratio}%` }]} />
                    </View>
                  </View>
                  {item.contradicted > 0 && (
                    <StatusBadge label={`${item.contradicted} mâu thuẫn`} tone="error" />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Status & Source Filter Pills */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {(
            [
              { id: 'all', label: `Tất cả (${summary.total})` },
              { id: 'supported', label: 'Được chứng minh' },
              { id: 'insufficient', label: 'Chưa đủ bằng chứng' },
              { id: 'contradicted', label: 'Mâu thuẫn' },
              { id: 'not_evaluated', label: 'Chưa đánh giá' },
            ] as const
          ).map((f) => (
            <TouchableOpacity
              key={f.id}
              onPress={() => setStatusFilter(f.id)}
              style={[styles.filterPill, statusFilter === f.id && styles.filterPillActive]}
            >
              <Text style={[styles.filterText, statusFilter === f.id && { color: Palette.white }]}>
                {f.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {(
            [
              { id: 'all', label: 'Mọi nguồn' },
              { id: 'visual_demo', label: 'Trình diễn video' },
              { id: 'catalog_spec', label: 'Catalog' },
              { id: 'seller_claim', label: 'Tuyên bố Seller' },
            ] as const
          ).map((s) => (
            <TouchableOpacity
              key={s.id}
              onPress={() => setSourceFilter(s.id)}
              style={[styles.subPill, sourceFilter === s.id && styles.subPillActive]}
            >
              <Text style={[styles.subPillText, sourceFilter === s.id && { color: Palette.primaryDark }]}>
                {s.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Claims Feed */}
        {filteredClaims.length === 0 ? (
          <EmptyStateView
            icon="shield-outline"
            title="Không có mốc nào khớp bộ lọc"
            description="Thử chọn lại trạng thái hoặc bỏ lọc cửa hàng để xem toàn bộ bằng chứng."
            actionLabel="Đặt lại bộ lọc"
            onAction={() => {
              setStatusFilter('all');
              setSourceFilter('all');
              setShopFilter('all');
            }}
          />
        ) : (
          filteredClaims.map((claim) => {
            const product = allCatalogProducts.find((p) => p.id === claim.productId);
            const shop = MOCK_SHOPS.find((s) => s.id === product?.shop_id);
            const cfg = STATUS_CFG[claim.verificationStatus];

            return (
              <View key={claim.id} style={[styles.claimCard, Shadows.card]}>
                <StatusBadge label={cfg.label} tone={cfg.tone} icon={cfg.icon} />
                <View style={styles.claimTopRow}>
                  <ProductVisual
                    productId={claim.productId}
                    categoryId={product?.category_id ?? 'cat-01'}
                    thumbnailUrl={product?.thumbnail_url}
                    size={42}
                    iconSize={20}
                    borderRadius={Radius.md}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.prodName} numberOfLines={2}>
                      {product?.name ?? claim.productId}
                    </Text>
                    <Text style={styles.shopMeta} numberOfLines={1}>
                      {shop?.name ?? 'Shop'} · {SOURCE_LABELS[claim.sourceType]}
                    </Text>
                  </View>
                </View>

                <Text style={styles.claimQuote}>“{claim.claimText}”</Text>
                <Text style={styles.claimSummary}>{claim.evidenceSummary}</Text>

                <View style={styles.claimActions}>
                  <TouchableOpacity
                    onPress={() =>
                      router.push(`/(tabs)/video?v=${claim.videoId}&t=${claim.timestampSeconds}&req=${claim.id}`)
                    }
                    style={styles.jumpBtn}
                  >
                    <Ionicons name="play-circle" size={16} color={Palette.white} />
                    <Text style={styles.jumpBtnText}>
                      Xem giây {formatTimestampMmSs(claim.timestampSeconds)}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => router.push(`/product/${claim.productId}`)}
                    style={styles.prodBtn}
                  >
                    <Text style={styles.prodBtnText}>Xem sản phẩm</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}
        </>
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
    gap: 10,
    overflow: 'hidden',
  },
  heroOrb: {
    position: 'absolute',
    top: -35,
    right: -25,
    width: 140,
    height: 140,
    borderRadius: 999,
    backgroundColor: 'rgba(16,185,129,0.22)',
  },
  heroTitle: { ...Typography.h1, color: Palette.white, marginTop: 2 },
  heroSub: { fontSize: 12, color: '#CBD5E1', lineHeight: 18 },
  stackBar: {
    flexDirection: 'row',
    height: 8,
    borderRadius: 99,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.1)',
    marginTop: 2,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.12)',
  },
  statBox: { flex: 1, alignItems: 'center' },
  statVal: { fontSize: 18, fontWeight: '900' },
  statLabel: { fontSize: 10, color: '#94A3B8', fontWeight: '600', marginTop: 1 },
  statDivider: { width: 1, height: 24, backgroundColor: 'rgba(255,255,255,0.14)' },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.lg,
  },
  cardTitle: { ...Typography.h3, color: Palette.text },
  shopScoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: Radius.lg,
    backgroundColor: Palette.background,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
  },
  shopScoreRowActive: {
    backgroundColor: Palette.primaryLight,
    borderColor: Palette.primary,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  shopName: { fontSize: 13, fontWeight: '700', color: Palette.text },
  shopRatio: { fontSize: 11, fontWeight: '700', color: Palette.primaryDark },
  shopBarTrack: { height: 5, borderRadius: 99, backgroundColor: Palette.border, overflow: 'hidden' },
  shopBarFill: { height: '100%', backgroundColor: Palette.emerald, borderRadius: 99 },
  filterPill: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
  },
  filterPillActive: { backgroundColor: Palette.obsidian, borderColor: Palette.obsidian },
  filterText: { fontSize: 12, fontWeight: '700', color: Palette.textSecondary },
  subPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.md,
    backgroundColor: Palette.surfaceMuted,
  },
  subPillActive: { backgroundColor: Palette.primaryLight },
  subPillText: { fontSize: 11, fontWeight: '700', color: Palette.muted },
  claimCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.lg,
    gap: 10,
  },
  claimTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  prodName: { fontSize: 13, fontWeight: '800', color: Palette.text },
  shopMeta: { fontSize: 11, color: Palette.muted, marginTop: 1 },
  claimQuote: { fontSize: 14, fontWeight: '700', color: Palette.text, lineHeight: 20 },
  claimSummary: { fontSize: 12, color: Palette.textSecondary, lineHeight: 18 },
  claimActions: { flexDirection: 'row', gap: 8, marginTop: 2 },
  jumpBtn: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Palette.obsidian,
    paddingVertical: 10,
    borderRadius: Radius.md,
  },
  jumpBtnText: { color: Palette.white, fontSize: 12, fontWeight: '700' },
  prodBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radius.md,
    backgroundColor: Palette.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prodBtnText: { color: Palette.text, fontSize: 12, fontWeight: '700' },
});
