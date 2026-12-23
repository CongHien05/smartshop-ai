import React, { useCallback, useState } from 'react';
import { isRealModeConfigured, mobileApi } from '@/lib/api/client';
import { OrderReviewForm } from '@/components/ui/ProductReviews';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { useAppStore } from '@/features/store/app-store';
import { MOCK_SHOPS } from '@/lib/mocks/catalog';
import { formatVND, orderStatusLabel } from '@/lib/utils';
import type { OrderStatus, SellerOrderDetail } from '@/lib/types';
import { useFocusedOrder, hasActiveStatus } from '@/lib/commerce/use-focused-order';
import { AppButton, StatusBadge, EmptyStateView, ProductVisual, HeaderCartButton } from '@/components/ui/MobileUI';
import { MobileRoleGuard } from '@/components/auth/MobileRoleGuard';

const ORDER_STEPS: { key: Exclude<OrderStatus, 'cancelled'>; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'pending', label: 'Đặt đơn', icon: 'receipt-outline' },
  { key: 'confirmed', label: 'Xác nhận', icon: 'checkmark-circle-outline' },
  { key: 'shipping', label: 'Đang giao', icon: 'bicycle-outline' },
  { key: 'delivered', label: 'Hoàn tất', icon: 'cube-outline' },
];

const SELLER_ACTION: Partial<Record<OrderStatus, string>> = {
  pending: 'Xác nhận đơn',
  confirmed: 'Bắt đầu giao',
  shipping: 'Xác nhận đã giao',
};

export default function OrderDetailScreen() {
  const { id, seller } = useLocalSearchParams<{ id: string; seller?: string }>();
  return (
    <MobileRoleGuard access={seller === '1' ? 'S' : 'C'} showBackButton title="Chi tiết đơn hàng">
      <OrderDetailContent key={id + ':' + (seller ?? '')} id={id} seller={seller === '1'} />
    </MobileRoleGuard>
  );
}

function OrderDetailContent({ id, seller }: { id: string; seller: boolean }) {
  const { profile, rememberBuyerOrder, cancelOrder, advanceSellerOrderStatus, addToCart, showToast, allCatalogProducts, cartItems } =
    useAppStore();
  const [changingStatus, setChangingStatus] = useState(false);
  const readOrder = useCallback((signal: AbortSignal) => (
    seller ? mobileApi.getSellerOrderDetail(id, signal) : mobileApi.getOrderDetail(id, signal)
  ), [id, seller]);
  const saveDetail = useCallback((detail: SellerOrderDetail) => {
    if (!seller && detail.shipping) rememberBuyerOrder({ ...detail, shipping: detail.shipping });
  }, [seller, rememberBuyerOrder]);
  const { data: order, error: loadError, refresh } = useFocusedOrder(
    [profile?.id, seller, id].join('/'), readOrder, hasActiveStatus, saveDetail,
  );
  const sellerAction = seller && order ? SELLER_ACTION[order.status] : undefined;
  const cartCount = cartItems.reduce((s, i) => s + i.quantity, 0);

  const activeStepIndex = order
    ? ORDER_STEPS.findIndex((s) => s.key === order.status)
    : -1;

  const updateStatus = async () => {
    if (!order || changingStatus || loadError) return;
    setChangingStatus(true);
    try {
      if (seller) await advanceSellerOrderStatus(order.id, order.status);
      else await cancelOrder(order.id);
      refresh();
    } finally {
      setChangingStatus(false);
    }
  };

  const handleReorder = async () => {
    if (!order) return;
    let added = 0;
    for (const item of order.items) {
      const prod = allCatalogProducts.find((p) => p.id === item.product_id);
      if (prod && prod.in_stock) {
        if (await addToCart(prod, item.quantity)) added += 1;
      }
    }
    if (added > 0) {
      showToast(`Đã thêm ${added} sản phẩm vào giỏ hàng`, 'success');
      router.push('/(tabs)/cart');
    } else {
      showToast('Sản phẩm trong đơn không thể thêm vào giỏ', 'warning');
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Chi tiết đơn #{id.slice(-8).toUpperCase()}</Text>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Làm mới đơn hàng" onPress={refresh}><Ionicons name="refresh" size={20} color={Palette.primary} /></TouchableOpacity>
        {seller
          ? <View style={{ width: 36 }} />
          : <HeaderCartButton count={cartCount} onPress={() => router.push('/(tabs)/cart')} />}
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {!order ? (
          <EmptyStateView
            title={loadError ?? "Đang tải đơn hàng…"}
            actionLabel={loadError ? 'Thử lại' : 'Quay lại'}
            onAction={loadError ? refresh : () => router.back()}
          />
        ) : (
          <>
            {loadError && (
              <EmptyStateView title="Chưa cập nhật được trạng thái đơn"
                description={loadError} actionLabel="Thử lại" onAction={refresh} />
            )}
            {/* Status Timeline Hero */}
            <View style={[styles.statusBanner, Shadows.floating]}>
              <View style={styles.bannerOrb} />
              <StatusBadge
                label={orderStatusLabel(order.status)}
                tone={
                  order.status === 'delivered'
                    ? 'success'
                    : order.status === 'cancelled'
                    ? 'error'
                    : 'indigo'
                }
              />
              <Text style={styles.shopHero}>
                {MOCK_SHOPS.find((s) => s.id === order.shop_id)?.name ?? order.shop_id}
              </Text>
              <Text style={styles.heroMeta}>
                Thanh toán: {order.payment_method === 'demo_cod' ? 'Thanh toán khi nhận (COD Demo)' : 'Đã thanh toán (Demo)'}
              </Text>

              {order.status === 'cancelled' ? (
                <View style={styles.cancelledStrip}>
                  <Ionicons name="close-circle" size={16} color="#FB7185" />
                  <Text style={styles.cancelledText}>Đơn hàng đã bị hủy</Text>
                </View>
              ) : (
                <View style={styles.timelineRow}>
                  {ORDER_STEPS.map((st, idx) => {
                    const reached = idx <= activeStepIndex;
                    return (
                      <View key={st.key} style={styles.timelineStep}>
                        <View style={[styles.stepCircle, reached && styles.stepCircleActive]}>
                          <Ionicons
                            name={st.icon}
                            size={15}
                            color={reached ? Palette.white : '#94A3B8'}
                          />
                        </View>
                        <Text style={[styles.stepLabel, reached && { color: Palette.white }]}>
                          {st.label}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>

            <View style={[styles.card, Shadows.card]}>
              <View style={styles.cardHeaderRow}>
                <Ionicons name="location-outline" size={17} color={Palette.primary} />
                <Text style={styles.cardTitle}>Thông tin giao hàng</Text>
              </View>
              {order.shipping ? (
                <>
                  <Text style={styles.shipName}>
                    {order.shipping.recipient_name} · {order.shipping.recipient_phone}
                  </Text>
                  <Text style={styles.meta}>{order.shipping.address_text}</Text>
                </>
              ) : (
                <Text style={styles.meta}>
                  {order.status === 'pending'
                    ? 'Thông tin người nhận sẽ hiển thị sau khi xác nhận đơn.'
                    : 'Thông tin người nhận hiện không khả dụng.'}
                </Text>
              )}
            </View>

            <View style={[styles.card, Shadows.card]}>
              <View style={styles.cardHeaderRow}>
                <Ionicons name="bag-handle-outline" size={17} color={Palette.primary} />
                <Text style={styles.cardTitle}>Sản phẩm ({order.items.length})</Text>
              </View>
              {order.items.map((item) => {
                const prod = allCatalogProducts.find((p) => p.id === item.product_id);
                return (
                  <View key={item.product_id}>
                    <TouchableOpacity
                      onPress={() => router.push(`/product/${item.product_id}`)}
                      style={styles.itemRow}
                    >
                      <ProductVisual
                        productId={item.product_id}
                        categoryId={prod?.category_id ?? 'cat-01'}
                        thumbnailUrl={prod?.thumbnail_url}
                        size={44}
                        iconSize={20}
                        borderRadius={Radius.md}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemName}>{item.product_name}</Text>
                        <Text style={styles.itemQty}>SL: {item.quantity}</Text>
                      </View>
                      <Text style={styles.itemPrice}>
                        {formatVND(Number(item.unit_price) * item.quantity)}
                      </Text>
                    </TouchableOpacity>
                    {!seller && isRealModeConfigured() && order.status === 'delivered' && (
                      <OrderReviewForm orderId={order.id} productId={item.product_id} productName={item.product_name} />
                    )}
                  </View>
                );
              })}
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Tổng thanh toán (Demo)</Text>
                <Text style={styles.totalValue}>{formatVND(order.total_amount)}</Text>
              </View>
            </View>

            {sellerAction && (
              <AppButton title={sellerAction} variant="dark" loading={changingStatus}
                disabled={Boolean(loadError)} onPress={updateStatus} />
            )}
            {!seller && (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <AppButton
                  title="Mua lại đơn này"
                  variant="dark"
                  icon="refresh-outline"
                  onPress={handleReorder}
                  style={{ flex: 1 }}
                />
                {order.status === 'pending' && (
                  <AppButton title="Hủy đơn (Demo)" variant="danger" loading={changingStatus}
                    disabled={Boolean(loadError)} onPress={updateStatus} style={{ flex: 1 }} />
                )}
              </View>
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
  statusBanner: {
    backgroundColor: Palette.obsidian,
    borderRadius: Radius.xxl,
    padding: Spacing.xl,
    gap: 8,
    overflow: 'hidden',
  },
  bannerOrb: {
    position: 'absolute',
    top: -35,
    right: -25,
    width: 130,
    height: 130,
    borderRadius: 999,
    backgroundColor: 'rgba(99,102,241,0.3)',
  },
  shopHero: { ...Typography.h1, color: Palette.white, marginTop: 4 },
  heroMeta: { fontSize: 12, color: '#CBD5E1' },
  cancelledStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    backgroundColor: 'rgba(225,29,72,0.18)',
    padding: 10,
    borderRadius: Radius.md,
  },
  cancelledText: { color: '#FDA4AF', fontSize: 12, fontWeight: '700' },
  timelineRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.12)',
  },
  timelineStep: { alignItems: 'center', gap: 5, flex: 1 },
  stepCircle: {
    width: 32,
    height: 32,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCircleActive: {
    backgroundColor: Palette.emerald,
  },
  stepLabel: { fontSize: 10, fontWeight: '700', color: '#94A3B8' },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.lg,
    gap: 8,
  },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardTitle: { ...Typography.h3, color: Palette.text },
  shipName: { fontSize: 14, fontWeight: '700', color: Palette.text },
  meta: { fontSize: 13, color: Palette.textSecondary, lineHeight: 19 },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  itemName: { fontSize: 13, fontWeight: '700', color: Palette.text },
  itemQty: { fontSize: 11, color: Palette.muted, marginTop: 1 },
  itemPrice: { fontSize: 13, fontWeight: '800', color: Palette.primaryDark },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Palette.borderSubtle,
  },
  totalLabel: { ...Typography.h3, color: Palette.text },
  totalValue: { fontSize: 19, fontWeight: '900', color: Palette.obsidian },
});
