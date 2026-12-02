import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography } from '@/theme/tokens';
import { useAppStore } from '@/features/store/app-store';
import { MOCK_SHOPS } from '@/lib/mocks/catalog';
import { formatVND, orderStatusLabel } from '@/lib/utils';
import { AppButton, StatusBadge, EmptyStateView } from '@/components/ui/MobileUI';

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { orders, cancelOrder } = useAppStore();
  const order = orders.find((o) => o.id === id);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Chi tiết đơn #{id}</Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {!order ? (
          <EmptyStateView
            title="Không tìm thấy đơn hàng"
            actionLabel="Quay lại"
            onAction={() => router.back()}
          />
        ) : (
          <>
            <View style={styles.card}>
              <StatusBadge label={orderStatusLabel(order.status)} tone="indigo" />
              <Text style={styles.shop}>
                Cửa hàng: {MOCK_SHOPS.find((s) => s.id === order.shop_id)?.name ?? order.shop_id}
              </Text>
              <Text style={styles.meta}>Thanh toán: {order.payment_method}</Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Thông tin giao hàng</Text>
              <Text style={styles.meta}>
                {order.shipping.recipient_name} · {order.shipping.recipient_phone}
              </Text>
              <Text style={styles.meta}>{order.shipping.address_text}</Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Sản phẩm</Text>
              {order.items.map((item) => (
                <View key={item.product_id} style={styles.itemRow}>
                  <Text style={styles.itemName}>
                    {item.quantity}x {item.product_name}
                  </Text>
                  <Text style={styles.itemPrice}>
                    {formatVND(Number(item.unit_price) * item.quantity)}
                  </Text>
                </View>
              ))}
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Tổng tiền (Demo)</Text>
                <Text style={styles.totalValue}>{formatVND(order.total_amount)}</Text>
              </View>
            </View>

            {order.status === 'pending' && (
              <AppButton
                title="Hủy đơn hàng (Demo)"
                variant="danger"
                onPress={() => cancelOrder(order.id)}
              />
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
  cardTitle: { ...Typography.h3, color: Palette.text },
  shop: { fontSize: 14, fontWeight: '700', color: Palette.text, marginTop: 4 },
  meta: { fontSize: 13, color: Palette.textSecondary },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  itemName: { fontSize: 13, color: Palette.text, flex: 1 },
  itemPrice: { fontSize: 13, fontWeight: '700', color: Palette.text },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Palette.border,
  },
  totalLabel: { ...Typography.h3, color: Palette.text },
  totalValue: { fontSize: 18, fontWeight: '900', color: Palette.primaryDark },
});
