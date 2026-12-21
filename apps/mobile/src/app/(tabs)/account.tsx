import React from 'react';
import { View, Text, ScrollView, Switch, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { useAppStore } from '@/features/store/app-store';
import { useNoel } from '@/lib/noel/noel-store';
import { usePulse } from '@/lib/pulse/pulse-context';
import { formatPulseClock } from '@/lib/pulse/pulse-store';
import type { SeasonThemeMode } from '@/lib/noel/theme-season';
import { DemoBanner, AppButton, StatusBadge } from '@/components/ui/MobileUI';

interface MenuEntry {
  label: string;
  hint?: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconBg: string;
  iconColor: string;
  route:
    | '/orders'
    | '/account/addresses'
    | '/gifts'
    | '/gifts/box'
    | '/gifts/card'
    | '/gifts/wishlist'
    | '/seller'
    | '/seller/apply'
    | '/research/trustlens'
    | '/research/compare'
    | '/research/intent-pilot'
    | '/research/budget'
    | '/research/ai-lab';
}

export default function AccountScreen() {
  const {
    profile,
    signOutDemo,
    orders,
    addresses,
    sellerApplicationStatus,
    consentGranted,
    setConsentGranted,
    clearSignals,
  } = useAppStore();
  const {
    themeMode,
    activeTheme,
    palette,
    festiveEffects,
    osReducedMotion,
    storageNotice,
    setThemeMode,
    setFestiveEffects,
    wishlistIds,
    giftBox,
  } = useNoel();
  const {
    likedVideoIds,
    pinnedMoments,
    removePinnedMoment,
    undoRemovePinnedMoment,
    lastRemovedPin,
  } = usePulse();

  const giftMenus: MenuEntry[] = [
    {
      label: 'Đã lưu (Wishlist)',
      hint: `${wishlistIds.length} sản phẩm đã lưu cục bộ`,
      icon: 'heart-outline',
      iconBg: palette.savedBg,
      iconColor: palette.saved,
      route: '/gifts/wishlist',
    },
    {
      label: 'Hộp quà & Ghép ngân sách',
      hint: `${giftBox.productIds.length} món đang trong hộp`,
      icon: 'gift-outline',
      iconBg: palette.primaryLight,
      iconColor: palette.primary,
      route: '/gifts/box',
    },
    {
      label: 'Viết thiệp riêng tư',
      hint: 'Tạo & tải thiệp PNG ngay trên thiết bị',
      icon: 'mail-open-outline',
      iconBg: '#F6EDD9',
      iconColor: '#9A6B22',
      route: '/gifts/card',
    },
  ];

  const orderMenus: MenuEntry[] = [
    {
      label: 'Đơn hàng của tôi',
      hint: `${orders.length} đơn đang quản lý`,
      icon: 'receipt-outline',
      iconBg: '#EEF2FF',
      iconColor: '#4F46E5',
      route: '/orders',
    },
    {
      label: 'Sổ địa chỉ nhận hàng',
      hint: `${addresses.length} địa chỉ đã lưu`,
      icon: 'location-outline',
      iconBg: '#ECFEFF',
      iconColor: '#0E7490',
      route: '/account/addresses',
    },
  ];

  const sellerMenus: MenuEntry[] = [
    {
      label: 'Kênh Người bán (Seller Mobile)',
      hint: 'Quản lý đơn, sản phẩm, gắn video',
      icon: 'storefront-outline',
      iconBg: '#ECFDF5',
      iconColor: '#059669',
      route: '/seller',
    },
    {
      label: 'Đăng ký mở Shop Seller',
      hint: sellerApplicationStatus === 'pending' ? 'Hồ sơ đang chờ duyệt (Demo)' : 'Gửi hồ sơ mở gian hàng',
      icon: 'ribbon-outline',
      iconBg: '#FFFBEB',
      iconColor: '#D97706',
      route: '/seller/apply',
    },
  ];

  const researchMenus: MenuEntry[] = [
    {
      label: 'TrustLens Hub — Radar bằng chứng',
      hint: 'Soi toàn bộ mốc kiểm chứng & xếp hạng Shop',
      icon: 'shield-checkmark-outline',
      iconBg: '#ECFDF5',
      iconColor: '#059669',
      route: '/research/trustlens',
    },
    {
      label: 'So sánh sản phẩm (2–4 SP)',
      icon: 'git-compare-outline',
      iconBg: '#EEF2FF',
      iconColor: '#4F46E5',
      route: '/research/compare',
    },
    {
      label: 'IntentPilot — Lập kế hoạch mua',
      icon: 'compass-outline',
      iconBg: '#F5F3FF',
      iconColor: '#7C3AED',
      route: '/research/intent-pilot',
    },
    {
      label: 'Budget Guardian — Ngân sách',
      icon: 'wallet-outline',
      iconBg: '#ECFDF5',
      iconColor: '#059669',
      route: '/research/budget',
    },
    {
      label: 'AI Evaluation Lab',
      icon: 'flask-outline',
      iconBg: '#FFFBEB',
      iconColor: '#D97706',
      route: '/research/ai-lab',
    },
  ];

  const renderGroup = (title: string, items: MenuEntry[]) => (
    <View style={styles.groupBlock}>
      <Text style={styles.groupTitle}>{title}</Text>
      <View style={[styles.menuCard, Shadows.card]}>
        {items.map((item, idx) => (
          <TouchableOpacity
            key={item.route}
            onPress={() => router.push(item.route as Href)}
            style={[styles.menuRow, idx === items.length - 1 && { borderBottomWidth: 0 }]}
          >
            <View style={[styles.menuIconWrap, { backgroundColor: item.iconBg }]}>
              <Ionicons name={item.icon} size={18} color={item.iconColor} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.menuLabel}>{item.label}</Text>
              {item.hint ? <Text style={styles.menuHint}>{item.hint}</Text> : null}
            </View>
            <Ionicons name="chevron-forward" size={17} color={Palette.muted} />
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.page }]} edges={['top']}>
      <DemoBanner />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={[styles.h1, { color: palette.ink }]}>Tài khoản</Text>

        {!profile ? (
          <View style={[styles.guestCard, Shadows.card]}>
            <Text style={styles.title}>Bạn đang xem với tư cách Khách</Text>
            <Text style={styles.sub}>
              Đăng nhập tài khoản Demo (lưu bằng expo-secure-store) để quản lý đơn hàng và sử dụng Seller Mobile.
            </Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <AppButton
                title="Đăng nhập"
                icon="log-in-outline"
                onPress={() => router.push('/auth/login')}
                style={{ flex: 1 }}
              />
              <AppButton
                title="Đăng ký"
                variant="outline"
                onPress={() => router.push('/auth/register')}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        ) : (
          <View style={[styles.profileHero, Shadows.floating]}>
            <View style={styles.heroOrb} />
            <View style={styles.profileRow}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {profile.display_name?.charAt(0) ?? 'U'}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.profileName}>{profile.display_name}</Text>
                <Text style={styles.profileMeta}>Phiên lưu an toàn · expo-secure-store</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                  {profile.roles.map((r) => (
                    <StatusBadge key={r} label={r.toUpperCase()} tone="indigo" />
                  ))}
                  {sellerApplicationStatus === 'pending' && (
                    <StatusBadge label="CHỜ DUYỆT SELLER" tone="warning" />
                  )}
                </View>
              </View>
            </View>
          </View>
        )}

        {/* Seasonal Theme Controls (Tài khoản -> Giao diện) */}
        <View style={[styles.privacyCard, { backgroundColor: palette.surface, borderColor: palette.line }, Shadows.card]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="color-palette-outline" size={18} color={palette.primary} />
              <Text style={[styles.title, { color: palette.ink }]}>Giao diện theo mùa</Text>
            </View>
            <StatusBadge
              label={activeTheme === 'noel' ? 'Đang bật Giáng sinh' : 'Giao diện thường'}
              tone={activeTheme === 'noel' ? 'success' : 'neutral'}
            />
          </View>
          <Text style={[styles.sub, { color: palette.muted }]}>
            Chế độ Tự động kích hoạt Giáng sinh từ 01/12 đến hết 26/12 (giờ Việt Nam). Chọn thủ công luôn ưu tiên hơn lịch.
          </Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            {(
              [
                { id: 'auto' as SeasonThemeMode, label: 'Tự động' },
                { id: 'classic' as SeasonThemeMode, label: 'Giao diện thường' },
                { id: 'noel' as SeasonThemeMode, label: 'Giáng sinh' },
              ] as const
            ).map((opt) => {
              const active = themeMode === opt.id;
              return (
                <TouchableOpacity
                  key={opt.id}
                  onPress={() => setThemeMode(opt.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={{
                    flex: 1,
                    minHeight: 42,
                    borderRadius: Radius.pill,
                    borderWidth: 1,
                    borderColor: active ? palette.primary : palette.line,
                    backgroundColor: active ? palette.primary : palette.page,
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingHorizontal: 8,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: active ? palette.onPrimary : palette.ink,
                      textAlign: 'center',
                    }}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginTop: 12,
              paddingTop: 10,
              borderTopWidth: 1,
              borderTopColor: palette.line,
            }}
          >
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={{ fontSize: 13, fontWeight: '700', color: palette.ink }}>
                Hiệu ứng lễ hội
              </Text>
              <Text style={{ fontSize: 11.5, color: palette.muted, marginTop: 2 }}>
                {osReducedMotion
                  ? 'Hệ điều hành đang bật Giảm chuyển động (ưu tiên tĩnh).'
                  : 'Bật/tắt hiệu ứng sáng nhẹ trên banner & mở quà.'}
              </Text>
            </View>
            <Switch
              value={festiveEffects && !osReducedMotion}
              disabled={osReducedMotion}
              onValueChange={setFestiveEffects}
              trackColor={{ false: palette.line, true: palette.primary }}
              accessibilityLabel="Bật tắt hiệu ứng lễ hội"
            />
          </View>
          {storageNotice ? (
            <Text style={{ fontSize: 11, color: palette.muted, marginTop: 6 }}>{storageNotice}</Text>
          ) : null}
        </View>

        {renderGroup('Quà tặng & Đã lưu', giftMenus)}

        {/* Pulse Video Pinned Moments & Liked Videos */}
        <View
          style={[
            styles.privacyCard,
            { backgroundColor: palette.surface, borderColor: palette.line },
            Shadows.card,
          ]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="bookmark" size={17} color={palette.primary} />
              <Text style={[styles.title, { color: palette.ink }]}>
                Mốc video đã ghim ({pinnedMoments.length})
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => router.push('/(tabs)/video?tab=liked' as Href)}
              accessibilityRole="button"
              style={{
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: Radius.pill,
                backgroundColor: palette.primaryLight,
              }}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', color: palette.primary }}>
                Đã thích ({likedVideoIds.length}) →
              </Text>
            </TouchableOpacity>
          </View>

          {lastRemovedPin ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: '#17181F',
                borderRadius: Radius.md,
                paddingHorizontal: 12,
                paddingVertical: 8,
                marginTop: 8,
              }}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 12, flex: 1 }}>
                Đã bỏ ghim mốc {formatPulseClock(lastRemovedPin.timestampSec)}.
              </Text>
              <TouchableOpacity
                onPress={undoRemovePinnedMoment}
                accessibilityRole="button"
                style={{
                  backgroundColor: '#D1FF51',
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: Radius.pill,
                }}
              >
                <Text style={{ color: '#101409', fontSize: 11, fontWeight: '800' }}>
                  Hoàn tác
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {pinnedMoments.length === 0 ? (
            <Text style={[styles.sub, { color: palette.muted, marginTop: 6 }]}>
              Chưa có mốc video nào. Chạm nút Ghim trong màn hình Khám phá để lưu đúng giây cần xem lại.
            </Text>
          ) : (
            <View style={{ gap: 8, marginTop: 10 }}>
              {pinnedMoments.map((pin) => (
                <View
                  key={pin.id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                    backgroundColor: palette.page,
                    borderWidth: 1,
                    borderColor: palette.line,
                    borderRadius: Radius.md,
                    padding: 8,
                  }}
                >
                  <TouchableOpacity
                    onPress={() =>
                      router.push(
                        `/(tabs)/video?v=${encodeURIComponent(pin.videoId)}&t=${pin.timestampSec}&req=acc-${pin.id}-${Date.now()}` as Href
                      )
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`Mở mốc ${formatPulseClock(pin.timestampSec)}: ${pin.hook}`}
                    style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}
                  >
                    <View
                      style={{
                        backgroundColor: '#17181F',
                        paddingHorizontal: 8,
                        paddingVertical: 4,
                        borderRadius: Radius.sm,
                      }}
                    >
                      <Text style={{ color: '#D1FF51', fontSize: 11, fontWeight: '800' }}>
                        {formatPulseClock(pin.timestampSec)}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 13, fontWeight: '700', color: palette.ink }} numberOfLines={1}>
                        {pin.hook || pin.videoId}
                      </Text>
                      <Text style={{ fontSize: 11, color: palette.muted }} numberOfLines={1}>
                        Nhấn để tua đúng khoảnh khắc
                      </Text>
                    </View>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => removePinnedMoment(pin.id)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Xóa mốc ${formatPulseClock(pin.timestampSec)}`}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 17,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="trash-outline" size={16} color={palette.muted} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}
        </View>

        {renderGroup('Mua sắm & Giao nhận', orderMenus)}
        {renderGroup('Kênh Người bán', sellerMenus)}
        {renderGroup('Công cụ Quyết định & AI', researchMenus)}

        {/* Privacy Controls */}
        <View style={[styles.privacyCard, Shadows.card]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="lock-closed-outline" size={18} color={Palette.primary} />
            <Text style={styles.title}>Quyền riêng tư &amp; Cá nhân hóa</Text>
          </View>
          <Text style={styles.sub}>
            Trạng thái hiện tại:{' '}
            <Text style={{ fontWeight: '700', color: Palette.text }}>
              {consentGranted ? 'Đang bật theo dõi phiên' : 'Đang tắt mặc định'}
            </Text>
            . Bạn có toàn quyền tắt hoặc xóa lịch sử bất kỳ lúc nào.
          </Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            <AppButton
              title={consentGranted ? 'Tắt cá nhân hóa' : 'Bật cá nhân hóa'}
              variant="outline"
              size="sm"
              onPress={() => setConsentGranted(!consentGranted)}
              style={{ flex: 1 }}
            />
            <AppButton
              title="Xóa lịch sử"
              variant="secondary"
              size="sm"
              onPress={clearSignals}
              style={{ flex: 1 }}
            />
          </View>
        </View>

        {profile && (
          <AppButton
            title="Đăng xuất phiên Demo"
            variant="danger"
            icon="log-out-outline"
            onPress={signOutDemo}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Palette.background },
  content: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: 32,
    width: '100%',
    maxWidth: 860,
    alignSelf: 'center',
  },
  h1: { ...Typography.hero, color: Palette.text },
  guestCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.lg,
  },
  profileHero: {
    backgroundColor: Palette.obsidian,
    borderRadius: Radius.xxl,
    padding: Spacing.xl,
    overflow: 'hidden',
  },
  heroOrb: {
    position: 'absolute',
    top: -40,
    right: -30,
    width: 135,
    height: 135,
    borderRadius: 999,
    backgroundColor: 'rgba(99,102,241,0.3)',
  },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: Radius.pill,
    backgroundColor: Palette.primary,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: Palette.white, fontSize: 22, fontWeight: '900' },
  profileName: { ...Typography.h2, color: Palette.white },
  profileMeta: { fontSize: 11, color: '#94A3B8', marginTop: 2 },
  groupBlock: { gap: 6 },
  groupTitle: {
    ...Typography.kicker,
    color: Palette.muted,
    marginLeft: 4,
  },
  menuCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Palette.surfaceMuted,
  },
  menuIconWrap: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuLabel: { fontSize: 14, fontWeight: '700', color: Palette.text },
  menuHint: { fontSize: 11, color: Palette.muted, marginTop: 1 },
  privacyCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.lg,
  },
  title: { ...Typography.h3, color: Palette.text },
  sub: { ...Typography.caption, color: Palette.muted, marginTop: 6, lineHeight: 18 },
});
