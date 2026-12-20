import React from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { useAppStore } from '@/features/store/app-store';
import { AppButton, DemoBanner, StatusBadge } from '@/components/ui/MobileUI';
import {
  describeMobileAccess,
  hasMobileRole,
  type MobileAccessLevel,
} from '@/lib/auth/auth-core';

interface MobileRoleGuardProps {
  access: MobileAccessLevel;
  title?: string;
  showBackButton?: boolean;
  children: React.ReactNode;
}

export function MobileRoleGuard({
  access,
  title = 'Bảo vệ quyền truy cập',
  showBackButton = false,
  children,
}: MobileRoleGuardProps) {
  const { authStatus, authError, sessionExpired, profile, reloadSession, signOut } = useAppStore();

  if (authStatus === 'authenticated' && hasMobileRole(profile, access)) {
    return <>{children}</>;
  }

  const renderHeader = () =>
    showBackButton ? (
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>{title}</Text>
        <View style={{ width: 36 }} />
      </View>
    ) : null;

  if (authStatus === 'loading') {
    return (
      <SafeAreaView style={styles.safe} edges={showBackButton ? ['top', 'bottom'] : ['top']}>
        <DemoBanner />
        {renderHeader()}
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Palette.primary} />
          <Text style={styles.loadingText}>
            Đang kiểm tra phiên đăng nhập và quyền truy cập...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (authStatus === 'error') {
    return (
      <SafeAreaView style={styles.safe} edges={showBackButton ? ['top', 'bottom'] : ['top']}>
        <DemoBanner />
        {renderHeader()}
        <View style={styles.center}>
          <View style={[styles.card, Shadows.card]}>
            <StatusBadge label="LỖI KẾT NỐI XÁC THỰC" tone="error" icon="cloud-offline-outline" />
            <Text style={styles.cardTitle}>Không thể xác minh quyền truy cập</Text>
            <Text style={styles.cardSub}>
              {authError ?? 'Không thể tải hồ sơ quyền (/me) từ máy chủ. Vui lòng thử lại.'}
            </Text>
            <View style={{ gap: 10, marginTop: 8 }}>
              <AppButton title="Thử lại" icon="refresh-outline" onPress={reloadSession} />
              <AppButton
                title="Đăng xuất phiên cục bộ"
                variant="outline"
                onPress={signOut}
              />
            </View>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (authStatus === 'guest' || !profile) {
    return (
      <SafeAreaView style={styles.safe} edges={showBackButton ? ['top', 'bottom'] : ['top']}>
        <DemoBanner />
        {renderHeader()}
        <View style={styles.center}>
          <View style={[styles.card, Shadows.card]}>
            <StatusBadge
              label={sessionExpired ? 'PHIÊN ĐÃ HẾT HẠN' : 'YÊU CẦU ĐĂNG NHẬP'}
              tone={sessionExpired ? 'warning' : 'indigo'}
              icon="lock-closed-outline"
            />
            <Text style={styles.cardTitle}>
              {sessionExpired
                ? 'Phiên đăng nhập đã hết hạn'
                : `Đăng nhập để mở ${title}`}
            </Text>
            <Text style={styles.cardSub}>
              Chức năng này yêu cầu quyền {describeMobileAccess(access)} được xác thực qua Supabase Auth và hồ sơ /me.
            </Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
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
        </View>
      </SafeAreaView>
    );
  }

  // Đã đăng nhập nhưng thiếu vai trò nghiệp vụ (403 FORBIDDEN)
  const isAdminOnly =
    profile.roles.includes('admin') &&
    !profile.roles.includes('customer') &&
    !profile.roles.includes('seller');
  const canApplySeller =
    access === 'S' && profile.roles.includes('customer') && !profile.roles.includes('seller');

  return (
    <SafeAreaView style={styles.safe} edges={showBackButton ? ['top', 'bottom'] : ['top']}>
      <DemoBanner />
      {renderHeader()}
      <View style={styles.center}>
        <View style={[styles.card, Shadows.card]}>
          <StatusBadge label="403 · KHÔNG ĐỦ QUYỀN" tone="error" icon="shield-outline" />
          <Text style={styles.cardTitle}>Truy cập bị từ chối</Text>
          <Text style={styles.cardSub}>
            Màn hình này yêu cầu vai trò {describeMobileAccess(access)}.
            {isAdminOnly
              ? ' Tài khoản Quản trị viên (Admin) thao tác quản trị trên ứng dụng Web theo thiết kế hệ thống.'
              : ''}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
            {profile.roles.map((r) => (
              <StatusBadge key={r} label={r.toUpperCase()} tone="neutral" />
            ))}
          </View>
          <View style={{ gap: 10, marginTop: 10 }}>
            {canApplySeller && (
              <AppButton
                title="Đăng ký mở Shop Seller"
                icon="ribbon-outline"
                onPress={() => router.push('/seller/apply')}
              />
            )}
            <AppButton
              title="Về Trang chủ"
              variant="outline"
              onPress={() => router.replace('/(tabs)')}
            />
          </View>
        </View>
      </View>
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
    width: 36,
    height: 36,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { ...Typography.h3, color: Palette.text },
  center: {
    flex: 1,
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  loadingText: {
    ...Typography.caption,
    color: Palette.muted,
    textAlign: 'center',
    marginTop: 12,
  },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.xl,
    gap: 10,
  },
  cardTitle: { ...Typography.h2, color: Palette.text },
  cardSub: { fontSize: 13, color: Palette.textSecondary, lineHeight: 19 },
});
