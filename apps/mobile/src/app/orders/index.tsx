import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { useAppStore } from '@/features/store/app-store';
import { MOCK_SHOPS } from '@/lib/mocks/catalog';
import { formatVND, orderStatusLabel } from '@/lib/utils';
import type { OrderStatus } from '@/lib/types';
import { StatusBadge, EmptyStateView, ProductVisual, HeaderCartButton } from '@/components/ui/MobileUI';
import { MobileRoleGuard } from '@/components/auth/MobileRoleGuard';
import { mobileApi } from '@/lib/api/client';
import { useFocusedOrder, hasActiveOrders } from '@/lib/commerce/use-focused-order';

type OrderFilter = 'all' | OrderStatus;

export default function OrdersListScreen() {
  return (
    <MobileRoleGuard access="C" showBackButton title="Đơn hàng của tôi">
      <OrdersListContent />
    </MobileRoleGuard>
  );
}

function OrdersListContent() {
  const { profile, rememberBuyerSummaries, orders: savedDetails, allCatalogProducts, cartItems } = useAppStore();
  const [filter, setFilter] = useState<OrderFilter>('all');
  const readOrders = useCallback((signal: AbortSignal) => mobileApi.getOrders(
    filter === 'all' ? undefined : { status: filter }, signal,
  ), [filter]);
  const { data, error, loading, refresh } = useFocusedOrder(
    [profile?.id, filter].join('/'), readOrders, hasActiveOrders, rememberBuyerSummaries,
  );
  const orders = data?.items ?? [];
  const cartCount = cartItems.reduce((s, i) => s + i.quantity, 0);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Đơn hàng của tôi ({orders.length})</Text>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Làm mới đơn hàng" onPress={refresh}><Ionicons name="refresh" size={20} color={Palette.primary} /></TouchableOpacity>
        <HeaderCartButton count={cartCount} onPress={() => router.push('/(tabs)/cart')} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {(
            [
              { id: 'all', label: 'Tất cả' },
              { id: 'pending', label: 'Chờ xác nhận' },
              { id: 'confirmed', label: 'Đã xác nhận' },
              { id: 'shipping', label: 'Đang giao' },
              { id: 'delivered', label: 'Hoàn tất' },
              { id: 'cancelled', label: 'Đã hủy' },
            ] as const
          ).map((f) => (
            <TouchableOpacity
              key={f.id}
              onPress={() => setFilter(f.id)}
              style={[styles.filterPill, filter === f.id && styles.filterPillActive]}
            >
              <Text style={[styles.filterText, filter === f.id && { color: Palette.white }]}>
                {f.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {error && <EmptyStateView icon="refresh-outline" title="Chưa cập nhật được danh sách đơn"
          description={error} actionLabel="Thử lại" onAction={refresh} />}
        {loading ? (
          <Text style={styles.items}>Đang tải đơn hàng…</Text>
        ) : !data ? null : orders.length === 0 ? (
          <EmptyStateView
            icon="receipt-outline"
            title={filter === 'all' ? 'Chưa có đơn hàng nào' : 'Không có đơn ở trạng thái này'}
            description="Khám phá sản phẩm hoặc điều chỉnh bộ lọc trạng thái đơn hàng."
            actionLabel={filter === 'all' ? 'Mua sắm ngay' : 'Xem tất cả đơn'}
            onAction={() => (filter === 'all' ? router.replace('/(tabs)') : setFilter('all'))}
          />
        ) : (
          orders.map((order) => {
            const shop = MOCK_SHOPS.find((s) => s.id === order.shop_id);
            const items = savedDetails.find(detail => detail.id === order.id)?.items ?? [];
            const firstItem = items[0];
            const firstProd = firstItem
              ? allCatalogProducts.find((p) => p.id === firstItem.product_id)
              : undefined;
            const tone =
              order.status === 'delivered'
                ? 'success'
                : order.status === 'cancelled'
                ? 'error'
                : order.status === 'shipping'
                ? 'warning'
                : 'indigo';
            return (
              <TouchableOpacity
                key={order.id}
                onPress={() => router.push(`/orders/${order.id}`)}
                style={[styles.card, Shadows.card]}
              >
                <View style={styles.row}>
                  <View style={styles.shopRow}>
                    <Ionicons name="storefront-outline" size={14} color={Palette.primary} />
                    <Text style={styles.shop} numberOfLines={1}>
                      {shop?.name ?? order.shop_id}
                    </Text>
                  </View>
                  <StatusBadge label={orderStatusLabel(order.status)} tone={tone} />
                </View>

                <View style={styles.midRow}>
                  <ProductVisual
                    productId={firstItem?.product_id ?? 'prod-01'}
                    categoryId={firstProd?.category_id ?? 'cat-01'}
                    thumbnailUrl={firstProd?.thumbnail_url}
                    size={52}
                    iconSize={24}
                    borderRadius={Radius.md}
                  />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.orderId}>Mã đơn #{order.id}</Text>
                    <Text style={styles.items} numberOfLines={2}>
                      {items.length ? items.map(i => `${i.quantity}x ${i.product_name}`).join(', ') : 'Mở chi tiết để xem sản phẩm'}
                    </Text>
                  </View>
                </View>

                <View style={styles.footer}>
                  <View>
                    <Text style={styles.totalLabel}>Tổng thanh toán (Demo)</Text>
                    <Text style={styles.total}>{formatVND(order.total_amount)}</Text>
                  </View>
                  <View style={styles.detailPill}>
                    <Text style={styles.detailLink}>Theo dõi đơn</Text>
                    <Ionicons name="chevron-forward" size={13} color={Palette.primary} />
                  </View>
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
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.lg,
    gap: 12,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  shopRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  shop: { fontSize: 13, fontWeight: '800', color: Palette.text },
  midRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  orderId: { fontSize: 12, fontWeight: '800', color: Palette.primary },
  items: { fontSize: 13, fontWeight: '600', color: Palette.text, lineHeight: 18 },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Palette.surfaceMuted,
  },
  totalLabel: { fontSize: 10, color: Palette.muted, fontWeight: '600' },
  total: { fontSize: 16, fontWeight: '900', color: Palette.obsidian },
  detailPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: Palette.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  detailLink: { fontSize: 12, fontWeight: '700', color: Palette.primaryDark },
});
