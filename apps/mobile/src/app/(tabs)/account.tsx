import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { useAppStore } from '@/features/store/app-store';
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
    authStatus,
    authError,
    sessionExpired,
    profile,
    reloadSession,
    signOut,
    updateProfileName,
    orders,
    addresses,
    sellerApplicationStatus,
    refreshSellerApplication,
    consentGranted,
    setConsentGranted,
    clearSignals,
  } = useAppStore();

  useFocusEffect(useCallback(() => { void refreshSellerApplication(); }, [refreshSellerApplication]));

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [refreshingMe, setRefreshingMe] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);

  const isBuyer = Boolean(
    profile && (profile.roles.includes('customer') || profile.roles.includes('seller'))
  );
  const isSeller = Boolean(profile?.roles.includes('seller'));
  const isAdminOnly = Boolean(
    profile && profile.roles.includes('admin') && !isBuyer
  );

  const orderMenus: MenuEntry[] = [
    {
      label: 'Đơn hàng của tôi',
      hint: profile ? `${orders.length} đơn đang quản lý` : 'Yêu cầu đăng nhập',
      icon: 'receipt-outline',
      iconBg: '#EEF2FF',
      iconColor: '#4F46E5',
      route: '/orders',
    },
    {
      label: 'Sổ địa chỉ nhận hàng',
      hint: profile ? `${addresses.length} địa chỉ đã lưu` : 'Yêu cầu đăng nhập',
      icon: 'location-outline',
      iconBg: '#ECFEFF',
      iconColor: '#0E7490',
      route: '/account/addresses',
    },
  ];

  const sellerMenus: MenuEntry[] = [];
  if (isSeller) {
    sellerMenus.push({
      label: 'Kênh Người bán (Seller Mobile)',
      hint: 'Quản lý đơn, sản phẩm, gắn video',
      icon: 'storefront-outline',
      iconBg: '#ECFDF5',
      iconColor: '#059669',
      route: '/seller',
    });
  }
  if (!isSeller && !isAdminOnly) {
    sellerMenus.push({
      label: 'Đăng ký mở Shop Seller',
      hint:
        sellerApplicationStatus === 'pending'
          ? 'Hồ sơ đang chờ Admin xét duyệt'
          : sellerApplicationStatus === 'rejected' ? 'Hồ sơ bị từ chối' : sellerApplicationStatus === 'approved' ? 'Hồ sơ đã duyệt' : sellerApplicationStatus === 'loading' ? 'Đang cập nhật hồ sơ' : sellerApplicationStatus === 'error' ? 'Không thể cập nhật trạng thái hồ sơ' : 'Gửi hồ sơ mở gian hàng',
      icon: 'ribbon-outline',
      iconBg: '#FFFBEB',
      iconColor: '#D97706',
      route: '/seller/apply',
    });
  }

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

  const handleSaveName = async () => {
    setSavingName(true);
    setNameError(null);
    const res = await updateProfileName(nameDraft);
    setSavingName(false);
    if (!res.ok) {
      setNameError(res.message);
      return;
    }
    setEditingName(false);
  };

  const handleRefreshMe = async () => {
    setRefreshingMe(true);
    await reloadSession();
    await refreshSellerApplication();
    setRefreshingMe(false);
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    await signOut();
    setSigningOut(false);
  };

  const renderGroup = (title: string, items: MenuEntry[]) => {
    if (items.length === 0) return null;
    return (
      <View style={styles.groupBlock}>
        <Text style={styles.groupTitle}>{title}</Text>
        <View style={[styles.menuCard, Shadows.card]}>
          {items.map((item, idx) => (
            <TouchableOpacity
              key={item.route}
              onPress={() => router.push(item.route)}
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
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <DemoBanner />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <Text style={styles.h1}>Tài khoản</Text>
          {profile ? (
            <AppButton
              title="Đồng bộ /me"
              variant="outline"
              size="sm"
              loading={refreshingMe}
              onPress={handleRefreshMe}
            />
          ) : null}
        </View>

        {authStatus === 'loading' ? (
          <View style={[styles.guestCard, Shadows.card, { alignItems: 'center', gap: 10 }]}>
            <ActivityIndicator size="small" color={Palette.primary} />
            <Text style={styles.sub}>Đang kiểm tra phiên đăng nhập từ SecureStore...</Text>
          </View>
        ) : authStatus === 'error' ? (
          <View style={[styles.guestCard, Shadows.card]}>
            <StatusBadge label="LỖI KẾT NỐI HỒ SƠ /ME" tone="error" icon="cloud-offline-outline" />
            <Text style={[styles.title, { marginTop: 8 }]}>Không tải được thông tin quyền</Text>
            <Text style={styles.sub}>
              {authError ?? 'Máy chủ tạm thời không phản hồi. Vui lòng thử lại.'}
            </Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <AppButton
                title="Thử lại"
                icon="refresh-outline"
                onPress={handleRefreshMe}
                style={{ flex: 1 }}
              />
              <AppButton
                title="Đăng xuất cục bộ"
                variant="outline"
                onPress={handleSignOut}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        ) : !profile ? (
          <View style={[styles.guestCard, Shadows.card]}>
            {sessionExpired ? (
              <View style={{ marginBottom: 8 }}>
                <StatusBadge label="PHIÊN ĐÃ HẾT HẠN" tone="warning" icon="time-outline" />
              </View>
            ) : null}
            <Text style={styles.title}>Bạn đang xem với tư cách Khách</Text>
            <Text style={styles.sub}>
              Đăng nhập bằng tài khoản SmartShop AI (bảo vệ qua expo-secure-store) để quản lý đơn hàng, địa chỉ và Kênh Người bán.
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
                  {profile.display_name?.charAt(0)?.toUpperCase() ?? 'U'}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={[styles.profileName, { flex: 1 }]} numberOfLines={1}>
                    {profile.display_name ?? 'Chưa đặt tên'}
                  </Text>
                  <TouchableOpacity
                    onPress={() => {
                      setNameDraft(profile.display_name ?? '');
                      setNameError(null);
                      setEditingName((v) => !v);
                    }}
                    style={styles.editIconBtn}
                    accessibilityLabel="Chỉnh sửa tên hiển thị"
                  >
                    <Ionicons name="create-outline" size={16} color={Palette.white} />
                  </TouchableOpacity>
                </View>
                <Text style={styles.profileMeta} numberOfLines={1}>
                  ID: {profile.id} · expo-secure-store
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                  {profile.roles.map((r) => (
                    <StatusBadge key={r} label={r.toUpperCase()} tone="indigo" />
                  ))}
                  {sellerApplicationStatus === 'rejected' && !isSeller && <StatusBadge label="HỒ SƠ SELLER BỊ TỪ CHỐI" tone="error" />}
                  {sellerApplicationStatus === 'pending' && !isSeller && (
                    <StatusBadge label="CHỜ DUYỆT SELLER" tone="warning" />
                  )}
                </View>
              </View>
            </View>

            {editingName ? (
              <View style={styles.editBox}>
                <TextInput
                  value={nameDraft}
                  onChangeText={setNameDraft}
                  placeholder="Nhập tên hiển thị mới"
                  placeholderTextColor="#94A3B8"
                  style={styles.editInput}
                />
                {nameError ? <Text style={styles.editError}>{nameError}</Text> : null}
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <AppButton
                    title="Lưu (PATCH /me)"
                    size="sm"
                    loading={savingName}
                    onPress={handleSaveName}
                    style={{ flex: 1 }}
                  />
                  <AppButton
                    title="Hủy"
                    variant="outline"
                    size="sm"
                    onPress={() => {
                      setEditingName(false);
                      setNameError(null);
                    }}
                    style={{ flex: 1 }}
                  />
                </View>
              </View>
            ) : null}
          </View>
        )}

        {isAdminOnly ? (
          <View style={[styles.privacyCard, Shadows.card]}>
            <StatusBadge label="TÀI KHOẢN QUẢN TRỊ VIÊN (ADMIN)" tone="warning" icon="shield-checkmark" />
            <Text style={styles.sub}>
              Theo kiến trúc đã phê duyệt, cổng Quản trị viên (duyệt Seller, kiểm duyệt sản phẩm/video, giám sát đơn hàng) được vận hành trên ứng dụng Web.
            </Text>
          </View>
        ) : (
          renderGroup('Mua sắm & Giao nhận', orderMenus)
        )}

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
            title="Đăng xuất"
            variant="danger"
            icon="log-out-outline"
            loading={signingOut}
            onPress={handleSignOut}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Palette.background },
  content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: 32 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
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
    gap: 12,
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
  editIconBtn: {
    width: 30,
    height: 30,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  editBox: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: Radius.lg,
    padding: Spacing.md,
    gap: 8,
  },
  editInput: {
    backgroundColor: 'rgba(15,23,42,0.85)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: Palette.white,
  },
  editError: { fontSize: 12, color: '#FDA4AF', fontWeight: '700' },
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
