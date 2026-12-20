import React, { useMemo, useState } from 'react';
import { View, Text, Modal, Pressable, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { useAppStore } from '@/features/store/app-store';
import { MOCK_SHOPS } from '@/lib/mocks/catalog';
import { formatVND, orderStatusLabel } from '@/lib/utils';
import { parseVndInteger } from '@/lib/commerce/cart-logic';
import type { OrderStatus } from '@/lib/types';
import { AppButton, StatusBadge, EmptyStateView, ProductVisual, HeaderCartButton } from '@/components/ui/MobileUI';

const ORDER_STEPS: { key: Exclude<OrderStatus, 'cancelled'>; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'pending', label: 'Đặt đơn', icon: 'receipt-outline' },
  { key: 'confirmed', label: 'Xác nhận', icon: 'checkmark-circle-outline' },
  { key: 'shipping', label: 'Đang giao', icon: 'bicycle-outline' },
  { key: 'delivered', label: 'Hoàn tất', icon: 'cube-outline' },
];

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { orders, cancelOrder, addToCart, showToast, allCatalogProducts, catalogProducts, cartItems } =
    useAppStore();
  const [reorderPreviewOpen, setReorderPreviewOpen] = useState(false);
  const order = orders.find((o) => o.id === id);
  const cartCount = cartItems.reduce((s, i) => s + i.quantity, 0);

  const activeStepIndex = order
    ? ORDER_STEPS.findIndex((s) => s.key === order.status)
    : -1;

  const reorderReviewRows = useMemo(() => {
    if (!order) return [];
    return order.items.map((item) => {
      const visibleProd = catalogProducts.find((p) => p.id === item.product_id);
      const oldPrice = parseVndInteger(item.unit_price);
      const currentPrice = visibleProd ? parseVndInteger(visibleProd.price_amount) : null;
      const available = Boolean(visibleProd && visibleProd.in_stock);
      const priceDelta = currentPrice !== null ? currentPrice - oldPrice : 0;
      return {
        item,
        visibleProd,
        available,
        oldPrice,
        currentPrice,
        priceDelta,
      };
    });
  }, [order, catalogProducts]);

  const validReorderRows = reorderReviewRows.filter((r) => r.available && r.visibleProd);

  const handleConfirmReorder = () => {
    if (!order) return;
    let added = 0;
    for (const row of validReorderRows) {
      if (row.visibleProd) {
        const res = addToCart(row.visibleProd, row.item.quantity);
        if (res.ok) added += 1;
      }
    }
    setReorderPreviewOpen(false);
    if (added > 0) {
      showToast(`Đã thêm ${added} sản phẩm còn hàng vào giỏ theo giá hiện tại`, 'success');
      router.push('/(tabs)/cart');
    } else {
      showToast('Không thể thêm sản phẩm nào vào giỏ hàng', 'warning');
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Chi tiết đơn #{id}</Text>
        <HeaderCartButton count={cartCount} onPress={() => router.push('/(tabs)/cart')} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {!order ? (
          <EmptyStateView
            title="Không tìm thấy đơn hàng"
            actionLabel="Quay lại"
            onAction={() => router.back()}
          />
        ) : (
          <>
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
              <Text style={styles.shipName}>
                {order.shipping.recipient_name} · {order.shipping.recipient_phone}
              </Text>
              <Text style={styles.meta}>{order.shipping.address_text}</Text>
            </View>

            <View style={[styles.card, Shadows.card]}>
              <View style={styles.cardHeaderRow}>
                <Ionicons name="bag-handle-outline" size={17} color={Palette.primary} />
                <Text style={styles.cardTitle}>Sản phẩm ({order.items.length})</Text>
              </View>
              {order.items.map((item) => {
                const prod = allCatalogProducts.find((p) => p.id === item.product_id);
                return (
                  <TouchableOpacity
                    key={item.product_id}
                    onPress={() => router.push(`/product/${item.product_id}`)}
                    style={styles.itemRow}
                  >
                    <ProductVisual
                      productId={item.product_id}
                      categoryId={prod?.category_id ?? 'cat-01'}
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
                );
              })}
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Tổng thanh toán (Demo)</Text>
                <Text style={styles.totalValue}>{formatVND(order.total_amount)}</Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <AppButton
                title="Mua lại đơn này"
                variant="dark"
                icon="refresh-outline"
                onPress={() => setReorderPreviewOpen(true)}
                style={{ flex: 1 }}
              />
              {order.status === 'pending' && (
                <AppButton
                  title="Hủy đơn (Demo)"
                  variant="danger"
                  onPress={() => cancelOrder(order.id)}
                  style={{ flex: 1 }}
                />
              )}
            </View>
          </>
        )}
      </ScrollView>

      {/* Reorder Review Modal (checks current availability & price changes before adding to cart) */}
      <Modal
        visible={reorderPreviewOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setReorderPreviewOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setReorderPreviewOpen(false)} />
          <View style={[styles.modalCard, Shadows.floating]}>
            <Text style={styles.modalTitle}>Kiểm tra giá &amp; tồn kho trước khi mua lại</Text>
            <Text style={styles.modalSub}>
              Đơn cũ không tự biến thành đơn mới — chỉ các sản phẩm còn bán mới được thêm vào giỏ theo giá hiện tại.
            </Text>
            <View style={{ gap: 10, marginVertical: 14 }}>
              {reorderReviewRows.map((row) => (
                <View key={row.item.product_id} style={styles.reorderRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemName} numberOfLines={1}>
                      {row.item.product_name} (SL: {row.item.quantity})
                    </Text>
                    {row.available && row.currentPrice !== null ? (
                      <Text style={styles.reorderPriceText}>
                        Giá hiện tại: {formatVND(row.currentPrice)}
                        {row.priceDelta !== 0
                          ? ` (${row.priceDelta > 0 ? `+${formatVND(row.priceDelta)}` : `-${formatVND(Math.abs(row.priceDelta))}`} so với đơn cũ)`
                          : ' · Không đổi'}
                      </Text>
                    ) : (
                      <Text style={styles.reorderUnavailText}>
                        Sản phẩm đã hết hàng hoặc ngừng bán — sẽ bỏ qua
                      </Text>
                    )}
                  </View>
                  <StatusBadge
                    label={row.available ? 'Hợp lệ' : 'Bỏ qua'}
                    tone={row.available ? 'success' : 'error'}
                  />
                </View>
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <AppButton
                title="Đóng"
                variant="outline"
                onPress={() => setReorderPreviewOpen(false)}
                style={{ flex: 1 }}
              />
              <AppButton
                title={
                  validReorderRows.length > 0
                    ? `Thêm ${validReorderRows.length} món vào giỏ`
                    : 'Không có món hợp lệ'
                }
                variant="dark"
                disabled={validReorderRows.length === 0}
                onPress={handleConfirmReorder}
                style={{ flex: 1.4 }}
              />
            </View>
          </View>
        </View>
      </Modal>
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
  content: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: 32,
    width: '100%',
    maxWidth: 880,
    alignSelf: 'center',
  },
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.52)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: Palette.surface,
    borderTopLeftRadius: Radius.xxl,
    borderTopRightRadius: Radius.xxl,
    padding: Spacing.xl,
  },
  modalTitle: { ...Typography.h2, color: Palette.text },
  modalSub: { fontSize: 12, color: Palette.textSecondary, marginTop: 4, lineHeight: 17 },
  reorderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: Radius.md,
    backgroundColor: Palette.background,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
  },
  reorderPriceText: { fontSize: 11, color: Palette.primaryDark, fontWeight: '700', marginTop: 2 },
  reorderUnavailText: { fontSize: 11, color: Palette.rose, fontWeight: '700', marginTop: 2 },
});
