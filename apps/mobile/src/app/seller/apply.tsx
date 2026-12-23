import React, { useCallback } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { useAppStore } from '@/features/store/app-store';
import { AppButton, StatusBadge } from '@/components/ui/MobileUI';
import { MobileRoleGuard } from '@/components/auth/MobileRoleGuard';

const STEPS = [
  { num: '1', title: 'Gửi đơn kích hoạt', desc: 'Khởi tạo hồ sơ POST /seller-applications ở trạng thái pending.' },
  { num: '2', title: 'Admin xét duyệt', desc: 'Kiểm tra thông tin cửa hàng trên cổng Web Admin.' },
  { num: '3', title: 'Mở bán & Video TrustLens', desc: 'Đăng sản phẩm, video 9:16 và gắn mốc chứng minh.' },
];

export default function SellerApplyScreen() {
  const { profile, sellerApplicationStatus, sellerApplicationBusy, refreshSellerApplication, applyForSeller } = useAppStore();
  const isSeller = Boolean(profile?.roles.includes('seller'));
  useFocusEffect(useCallback(() => { void refreshSellerApplication(); }, [refreshSellerApplication]));

  return (
    <MobileRoleGuard access="C" showBackButton title="Đăng ký mở Shop Seller">
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Đăng ký mở Shop Seller</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.heroCard, Shadows.floating]}>
          <View style={styles.heroOrb} />
          <StatusBadge label="ĐỐI TÁC BÁN HÀNG SMARTSHOP" tone="indigo" icon="storefront" />
          <Text style={styles.heroTitle}>Mở Gian hàng Video &amp; TrustLens</Text>
          <Text style={styles.heroSub}>
            Kích hoạt quyền Seller để đăng sản phẩm, quay video review dọc và minh bạch hóa thông số bằng chứng cho khách hàng.
          </Text>
        </View>

        <View style={[styles.card, Shadows.card]}>
          <Text style={styles.cardTitle}>Quy trình 3 bước minh bạch</Text>
          <View style={{ gap: 10, marginTop: 4 }}>
            {STEPS.map((st) => (
              <View key={st.num} style={styles.stepRow}>
                <View style={styles.stepNumCircle}>
                  <Text style={styles.stepNumText}>{st.num}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.stepTitle}>{st.title}</Text>
                  <Text style={styles.stepDesc}>{st.desc}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        <View style={[styles.card, Shadows.card]}>
          <Text style={styles.cardTitle}>Trạng thái hồ sơ hiện tại</Text>
          <View style={{ marginTop: 4 }}>
            {isSeller || sellerApplicationStatus === 'approved' ? (
              <StatusBadge label="Đã duyệt hồ sơ Người bán" tone="success" icon="checkmark-circle" />
            ) : sellerApplicationStatus === 'rejected' ? (
              <StatusBadge label="Hồ sơ bị từ chối" tone="error" />
            ) : sellerApplicationStatus === 'pending' ? (
              <StatusBadge label="Đang chờ Admin xét duyệt (pending)" tone="warning" icon="time-outline" />
            ) : sellerApplicationStatus === 'loading' ? (
              <Text>Đang tải hồ sơ…</Text>
            ) : sellerApplicationStatus === 'error' ? (
              <Text>Không thể cập nhật hồ sơ. Hãy thử lại.</Text>
            ) : (
              <StatusBadge label="Chưa gửi đơn đăng ký" tone="neutral" />
            )}
          </View>
          <Text style={styles.note}>
            Hồ sơ được đồng bộ từ máy chủ khi mở màn hình hoặc quay lại ứng dụng.
          </Text>

          <AppButton
            title={
              sellerApplicationStatus === 'pending'
                ? 'Đã gửi yêu cầu (Chờ duyệt)'
                : sellerApplicationStatus === 'rejected' ? 'Gửi lại đơn đăng ký' : 'Gửi đơn đăng ký Người bán'
            }
            variant="dark"
            loading={sellerApplicationBusy}
            disabled={isSeller || !['none', 'rejected'].includes(sellerApplicationStatus)}
            icon="paper-plane-outline"
            onPress={() => applyForSeller()}
            style={{ marginTop: 6 }}
          />

          <AppButton title="Làm mới trạng thái" variant="outline" disabled={sellerApplicationBusy} onPress={() => void refreshSellerApplication()} />

          {isSeller && (
            <AppButton
              title="Mở Kênh Người bán hiện có"
              variant="secondary"
              icon="storefront-outline"
              onPress={() => router.push('/seller')}
            />
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
    </MobileRoleGuard>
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
  content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: 32 },
  heroCard: {
    backgroundColor: Palette.obsidian,
    borderRadius: Radius.xxl,
    padding: Spacing.xl,
    gap: 8,
    overflow: 'hidden',
  },
  heroOrb: {
    position: 'absolute',
    top: -35,
    right: -25,
    width: 130,
    height: 130,
    borderRadius: 999,
    backgroundColor: 'rgba(99,102,241,0.32)',
  },
  heroTitle: { ...Typography.h1, color: Palette.white, marginTop: 2 },
  heroSub: { fontSize: 12, color: '#CBD5E1', lineHeight: 18 },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.lg,
    gap: 10,
  },
  cardTitle: { ...Typography.h3, color: Palette.text },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepNumCircle: {
    width: 28,
    height: 28,
    borderRadius: 99,
    backgroundColor: Palette.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: { fontSize: 12, fontWeight: '900', color: Palette.primaryDark },
  stepTitle: { fontSize: 13, fontWeight: '700', color: Palette.text },
  stepDesc: { fontSize: 11, color: Palette.muted, marginTop: 1, lineHeight: 16 },
  note: { fontSize: 12, color: Palette.textSecondary, lineHeight: 17 },
});
