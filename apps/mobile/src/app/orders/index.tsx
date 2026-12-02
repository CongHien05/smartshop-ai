import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography } from '@/theme/tokens';
import { useAppStore } from '@/features/store/app-store';
import { MOCK_SHOPS } from '@/lib/mocks/catalog';
import { formatVND, orderStatusLabel } from '@/lib/utils';
import { StatusBadge, EmptyStateView } from '@/components/ui/MobileUI';

export default function OrdersListScreen() {
  const { orders } = useAppStore();

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Đơn hàng của tôi</Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {orders.length === 0 ? (
          <EmptyStateView
            icon="receipt-outline"
            title="Chưa có đơn hàng nào"
            actionLabel="Mua sắm ngay"
            onAction={() => router.replace('/(tabs)')}
          />
        ) : (
          orders.map((order) => {
            const shop = MOCK_SHOPS.find((s) => s.id === order.shop_id);
            const tone =
              order.status === 'delivered'
                ? 'success'
                : order.status === 'cancelled'
                ? 'error'
                : 'indigo';
            return (
              <TouchableOpacity
                key={order.id}
                onPress={() => router.push(`/orders/${order.id}`)}
                style={styles.card}
              >
                <View style={styles.row}>
                  <Text style={styles.orderId}>#{order.id}</Text>
                  <StatusBadge label={orderStatusLabel(order.status)} tone={tone} />
                </View>
                <Text style={styles.shop}>{shop?.name ?? order.shop_id}</Text>
                <Text style={styles.items}>
                  {order.items.map((i) => `${i.quantity}x ${i.product_name}`).join(', ')}
                </Text>
                <View style={styles.footer}>
                  <Text style={styles.total}>{formatVND(order.total_amount)}</Text>
                  <Text style={styles.detailLink}>Xem chi tiết →</Text>
                </View>
              </TouchableOpacity>
            );
          })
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
    padding: Spacing.lg,
    backgroundColor: Palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
  },
  topTitle: { ...Typography.h2, color: Palette.text },
  content: { padding: Spacing.lg, gap: Spacing.md },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: Spacing.lg,
    gap: 6,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderId: { fontSize: 13, fontWeight: '800', color: Palette.primaryDark },
  shop: { fontSize: 13, fontWeight: '700', color: Palette.text },
  items: { fontSize: 12, color: Palette.textSecondary },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Palette.surfaceMuted,
  },
  total: { fontSize: 15, fontWeight: '900', color: Palette.primary },
  detailLink: { fontSize: 12, fontWeight: '700', color: Palette.primary },
});
