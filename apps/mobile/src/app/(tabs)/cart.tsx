import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { useAppStore } from '@/features/store/app-store';
import { calculateCartSummary, groupCartItemsBySeller } from '@/lib/commerce/cart-logic';
import { formatMobileShopFallback } from '@/lib/commerce/v8-helpers';
import { formatVND } from '@/lib/utils';
import { DemoBanner, AppButton, EmptyStateView, StatusBadge, ProductVisual } from '@/components/ui/MobileUI';
import { MobileRoleGuard } from '@/components/auth/MobileRoleGuard';

export default function CartScreen() {
  const { cartItems, updateCartQty, removeCartItem, budgetLimitVnd, shopNamesById } = useAppStore();
  const [unselectedIds, setUnselectedIds] = useState<string[]>([]);

  const isSelected = (itemId: string) => !unselectedIds.includes(itemId);
  const toggleItemSelection = (itemId: string) => {
    setUnselectedIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  const sellerGroups = useMemo(
    () =>
      groupCartItemsBySeller(cartItems).map((g) => ({
        shopId: g.shopId,
        shopName: shopNamesById[g.shopId] ?? formatMobileShopFallback(g.shopId),
        items: g.items,
        subtotal: g.subtotalVnd,
        itemQtyCount: g.totalQuantity,
      })),
    [cartItems, shopNamesById]
  );

  const summary = useMemo(
    () => calculateCartSummary(cartItems, budgetLimitVnd),
    [cartItems, budgetLimitVnd]
  );
  const totalAll = summary.totalAmountVnd;
  const totalQty = summary.totalQuantity;
  const overBudget = summary.overBudget;
  const budgetRatioPct =
    budgetLimitVnd && budgetLimitVnd > 0
      ? Math.min(100, Math.round((totalAll / budgetLimitVnd) * 100))
      : 0;

  return (
    <MobileRoleGuard access="C" title="Giỏ hàng">
    <SafeAreaView style={styles.safe} edges={['top']}>
      <DemoBanner />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Cart Overview Header */}
        <View style={[styles.summaryHeader, Shadows.card]}>
          <View style={styles.summaryTop}>
            <View>
              <Text style={styles.h1}>Giỏ hàng</Text>
              <Text style={styles.sub}>
                {totalQty} sản phẩm từ {sellerGroups.length} cửa hàng
              </Text>
            </View>
            <View style={styles.totalPill}>
              <Text style={styles.totalPillLabel}>Tổng ước tính</Text>
              <Text style={styles.totalPillVal}>{formatVND(totalAll)}</Text>
            </View>
          </View>
          <View style={styles.ruleStrip}>
            <Ionicons name="shield-checkmark-outline" size={14} color={Palette.primary} />
            <Text style={styles.ruleText}>
              Quy tắc MVP: Mỗi đơn Checkout chỉ thanh toán cho 1 Seller để bảo toàn tồn kho.
            </Text>
          </View>
        </View>

        {budgetLimitVnd !== null && (
          <View style={[styles.budgetBanner, Shadows.card, overBudget ? styles.budgetWarn : styles.budgetOk]}>
            <View style={styles.budgetTopRow}>
              <Ionicons
                name={overBudget ? 'warning' : 'wallet'}
                size={17}
                color={overBudget ? Palette.warning : Palette.emerald}
              />
              <Text style={styles.budgetText}>
                {overBudget
                  ? `Vượt ngân sách ${formatVND(totalAll - budgetLimitVnd)} (Giới hạn ${formatVND(budgetLimitVnd)})`
                  : `Trong ngân sách: ${formatVND(totalAll)} / ${formatVND(budgetLimitVnd)}`}
              </Text>
            </View>
            <View style={styles.budgetBarTrack}>
              <View
                style={[
                  styles.budgetBarFill,
                  {
                    width: `${budgetRatioPct}%`,
                    backgroundColor: overBudget ? Palette.warning : Palette.emerald,
                  },
                ]}
              />
            </View>
            <TouchableOpacity onPress={() => router.push('/research/budget')}>
              <Text style={styles.budgetLink}>Quản lý trong Budget Guardian →</Text>
            </TouchableOpacity>
          </View>
        )}

        {sellerGroups.length === 0 ? (
          <EmptyStateView
            icon="cart-outline"
            title="Giỏ hàng đang trống"
            description="Khám phá sản phẩm qua Trang chủ hoặc Video Shopping để thêm vào giỏ."
            actionLabel="Mua sắm ngay"
            onAction={() => router.push('/(tabs)')}
          />
        ) : (
          sellerGroups.map((group) => (
            <View key={group.shopId} style={[styles.shopCard, Shadows.card]}>
              <View style={styles.shopHeader}>
                <TouchableOpacity
                  onPress={() => router.push(`/shop/${group.shopId}`)}
                  style={styles.shopTitleWrap}
                >
                  <View style={styles.shopMiniAvatar}>
                    <Text style={styles.shopMiniAvatarText}>{group.shopName.charAt(0)}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.shopTitle} numberOfLines={1}>
                      {group.shopName}
                    </Text>
                    <Text style={styles.shopSubCount}>{group.itemQtyCount} sản phẩm</Text>
                  </View>
                </TouchableOpacity>
                <StatusBadge label="1 Seller / 1 Đơn" tone="indigo" />
              </View>

              <View style={{ gap: 12 }}>
                {group.items.map((item) => {
                  const available = item.availability === 'available' && Boolean(item.product?.in_stock);
                  const checked = available && isSelected(item.id);
                  return (
                  <View key={item.id} style={styles.itemRow}>
                    <TouchableOpacity
                      disabled={!available}
                      onPress={() => toggleItemSelection(item.id)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked, disabled: !available }}
                      accessibilityLabel={`Chọn ${item.product?.name ?? 'sản phẩm'} để thanh toán`}
                      style={{ padding: 4, opacity: available ? 1 : 0.4 }}
                    >
                      <Ionicons
                        name={checked ? 'checkbox' : 'square-outline'}
                        size={22}
                        color={checked ? Palette.primary : Palette.muted}
                      />
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => item.product && router.push(`/product/${item.product.id}`)}
                    >
                      <ProductVisual
                        productId={item.product_id}
                        categoryId={item.product?.category_id ?? 'cat-01'}
                        thumbnailUrl={item.product?.thumbnail_url}
                        size={64}
                        iconSize={28}
                        borderRadius={Radius.lg}
                      />
                    </TouchableOpacity>

                    <View style={{ flex: 1 }}>
                      <TouchableOpacity
                        onPress={() => item.product && router.push(`/product/${item.product.id}`)}
                      >
                        <Text style={styles.itemName} numberOfLines={2}>
                          {item.product?.name ?? 'Sản phẩm không còn khả dụng'}
                        </Text>
                      </TouchableOpacity>
                      <Text style={styles.itemPrice}>
                        {item.product ? formatVND(item.product.price_amount) : '—'}
                      </Text>
                      {item.availability !== 'available' && (
                        <View style={{ marginTop: 4 }}>
                          <StatusBadge
                            label={item.availability === 'out_of_stock' ? 'Hết hàng' : 'Ngừng bán'}
                            tone="error"
                            icon="alert-circle"
                          />
                        </View>
                      )}

                      <View style={styles.qtyActions}>
                        <View style={styles.qtyBox}>
                          <TouchableOpacity
                            onPress={() => updateCartQty(item.id, item.quantity - 1)}
                            hitSlop={4}
                            accessibilityRole="button"
                            accessibilityLabel={`Giảm số lượng ${item.product?.name ?? 'sản phẩm'}`}
                            style={styles.qtyBtn}
                          >
                            <Ionicons name="remove" size={16} color={Palette.text} />
                          </TouchableOpacity>
                          <Text style={styles.qtyText}>{item.quantity}</Text>
                          <TouchableOpacity
                            onPress={() => updateCartQty(item.id, item.quantity + 1)}
                            hitSlop={4}
                            accessibilityRole="button"
                            accessibilityLabel={`Tăng số lượng ${item.product?.name ?? 'sản phẩm'}`}
                            style={styles.qtyBtn}
                          >
                            <Ionicons name="add" size={16} color={Palette.text} />
                          </TouchableOpacity>
                        </View>

                        <TouchableOpacity
                          onPress={() => removeCartItem(item.id)}
                          hitSlop={4}
                          accessibilityRole="button"
                          accessibilityLabel={`Xóa ${item.product?.name ?? 'sản phẩm'} khỏi giỏ`}
                          style={styles.deleteBtn}
                        >
                          <Ionicons name="trash-outline" size={18} color={Palette.rose} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                  );
                })}
              </View>

              {(() => {
                const selectedGroupItems = group.items.filter(
                  (i) => i.availability === 'available' && i.product?.in_stock && isSelected(i.id)
                );
                const selectedSubtotal = selectedGroupItems.reduce(
                  (s, i) => s + Number(i.product!.price_amount) * i.quantity,
                  0
                );
                return (
                  <View style={styles.groupFooter}>
                    <View>
                      <Text style={styles.subtotalLabel}>
                        Đã chọn {selectedGroupItems.length}/{group.items.length} món
                      </Text>
                      <Text style={styles.subtotalValue}>{formatVND(selectedSubtotal)}</Text>
                    </View>
                    <AppButton
                      title="Thanh toán đã chọn"
                      variant="dark"
                      size="sm"
                      icon="card-outline"
                      disabled={selectedGroupItems.length === 0}
                      onPress={() => {
                        const idsParam = encodeURIComponent(selectedGroupItems.map((i) => i.id).join(','));
                        router.push(`/checkout?shopId=${group.shopId}&cartItemIds=${idsParam}`);
                      }}
                    />
                  </View>
                );
              })()}
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
    </MobileRoleGuard>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Palette.background },
  content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: 32 },
  summaryHeader: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.lg,
    gap: 10,
  },
  summaryTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  h1: { ...Typography.hero, color: Palette.text },
  sub: { ...Typography.caption, color: Palette.muted, marginTop: 2 },
  totalPill: {
    alignItems: 'flex-end',
    backgroundColor: Palette.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.lg,
  },
  totalPillLabel: { fontSize: 10, fontWeight: '700', color: Palette.primary },
  totalPillVal: { fontSize: 15, fontWeight: '900', color: Palette.primaryDark },
  ruleStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Palette.background,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radius.md,
  },
  ruleText: { fontSize: 11, color: Palette.textSecondary, flex: 1, fontWeight: '600' },
  budgetBanner: { borderRadius: Radius.xl, padding: Spacing.md, borderWidth: 1, gap: 8 },
  budgetWarn: { backgroundColor: Palette.warningBg, borderColor: '#FCD34D' },
  budgetOk: { backgroundColor: Palette.emeraldBg, borderColor: '#A7F3D0' },
  budgetTopRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  budgetText: { fontSize: 12, fontWeight: '700', color: Palette.text, flex: 1 },
  budgetBarTrack: {
    height: 6,
    borderRadius: 99,
    backgroundColor: 'rgba(255,255,255,0.75)',
    overflow: 'hidden',
  },
  budgetBarFill: { height: '100%', borderRadius: 99 },
  budgetLink: { fontSize: 12, fontWeight: '800', color: Palette.primaryDark },
  shopCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.lg,
    gap: 14,
  },
  shopHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: Palette.surfaceMuted,
    gap: 8,
  },
  shopTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  shopMiniAvatar: {
    width: 34,
    height: 34,
    borderRadius: Radius.md,
    backgroundColor: Palette.obsidian,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shopMiniAvatarText: { color: Palette.white, fontSize: 14, fontWeight: '900' },
  shopTitle: { ...Typography.h3, color: Palette.text },
  shopSubCount: { fontSize: 11, color: Palette.muted },
  itemRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  itemName: { fontSize: 13, fontWeight: '700', color: Palette.text },
  itemPrice: { fontSize: 14, fontWeight: '900', color: Palette.primaryDark, marginTop: 2 },
  qtyActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  qtyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.sm,
    overflow: 'hidden',
  },
  qtyBtn: {
    minWidth: 38,
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Palette.surfaceMuted,
  },
  qtyText: { width: 32, textAlign: 'center', fontSize: 13, fontWeight: '800', color: Palette.text },
  deleteBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    backgroundColor: Palette.roseBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Palette.borderSubtle,
  },
  subtotalLabel: { fontSize: 11, color: Palette.muted, fontWeight: '600' },
  subtotalValue: { fontSize: 17, fontWeight: '900', color: Palette.obsidian },
});
