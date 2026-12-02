import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography } from '@/theme/tokens';
import { useAppStore } from '@/features/store/app-store';
import { AppButton, StatusBadge } from '@/components/ui/MobileUI';

export default function SellerApplyScreen() {
  const { profile, sellerApplicationStatus, applyForSeller } = useAppStore();
  const isSeller = Boolean(profile?.roles.includes('seller'));

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Đăng ký bán hàng (Seller)</Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.heroCard}>
          <Ionicons name="storefront-outline" size={32} color={Palette.primary} />
          <Text style={styles.heroTitle}>Mở cửa hàng trên SmartShop AI</Text>
          <Text style={styles.heroSub}>
            Gửi yêu cầu kích hoạt quyền Seller để đăng sản phẩm, quay video mua sắm và gắn bằng chứng TrustLens.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Trạng thái hiện tại</Text>
          <View style={{ marginTop: 6 }}>
            {sellerApplicationStatus === 'pending' ? (
              <StatusBadge label="Đang chờ Admin xét duyệt (pending)" tone="warning" />
            ) : isSeller ? (
              <StatusBadge label="Tài khoản Demo đã có quyền Seller" tone="success" />
            ) : (
              <StatusBadge label="Chưa gửi đơn đăng ký" tone="neutral" />
            )}
          </View>
          <Text style={styles.note}>
            Theo thiết kế API P0 (POST /seller-applications), đơn đăng ký luôn khởi tạo ở trạng thái pending và được Admin xét duyệt trên cổng Web Admin.
          </Text>

          <AppButton
            title={
              sellerApplicationStatus === 'pending'
                ? 'Đã gửi yêu cầu (Chờ duyệt)'
                : 'Gửi yêu cầu đăng ký Seller (Demo)'
            }
            disabled={sellerApplicationStatus === 'pending'}
            onPress={() => applyForSeller()}
            style={{ marginTop: 10 }}
          />

          {isSeller && (
            <AppButton
              title="Mở Kênh Người bán hiện có"
              variant="secondary"
              onPress={() => router.push('/seller')}
              style={{ marginTop: 4 }}
            />
          )}
        </View>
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
    padding: Spacing.lg,
    backgroundColor: Palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
  },
  topTitle: { ...Typography.h2, color: Palette.text },
  content: { padding: Spacing.lg, gap: Spacing.md },
  heroCard: {
    backgroundColor: Palette.primaryLight,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: '#C7D2FE',
    padding: Spacing.xl,
    gap: 6,
  },
  heroTitle: { ...Typography.h1, color: Palette.primaryDark },
  heroSub: { fontSize: 13, color: Palette.textSecondary, lineHeight: 18 },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: Spacing.lg,
    gap: 8,
  },
  cardTitle: { ...Typography.h3, color: Palette.text },
  note: { fontSize: 12, color: Palette.muted, lineHeight: 17 },
});
