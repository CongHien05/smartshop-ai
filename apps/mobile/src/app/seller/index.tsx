import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography } from '@/theme/tokens';
import { MOCK_CATEGORIES } from '@/lib/mocks/catalog';
import { useAppStore } from '@/features/store/app-store';
import { formatVND, orderStatusLabel } from '@/lib/utils';
import { StatusBadge, AppButton, ProductVisual } from '@/components/ui/MobileUI';

type SellerTab = 'orders' | 'products' | 'videos';

const NEXT_ORDER_LABEL: Record<string, string> = {
  pending: 'Xác nhận đơn',
  confirmed: 'Chuyển Đang giao',
  shipping: 'Hoàn tất Đã giao',
};

export default function SellerMobilePortalScreen() {
  const {
    orders,
    advanceSellerOrderStatus,
    sellerProducts,
    toggleSellerProductStatus,
    updateSellerProductStock,
    updateSellerProductDetails,
    createSellerDraftProduct,
    sellerVideos,
    toggleSellerVideoPublic,
    toggleSellerVideoProduct,
    showToast,
  } = useAppStore();

  const [tab, setTab] = useState<SellerTab>('orders');
  const [draftOpen, setDraftOpen] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftPrice, setDraftPrice] = useState('');
  const [draftCat, setDraftCat] = useState(MOCK_CATEGORIES[0].id);

  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editDesc, setEditDesc] = useState('');

  const shopOrders = orders.filter((o) => o.shop_id === 'shop-01');
  const activeCount = sellerProducts.filter((p) => p.status === 'active').length;
  const estRevenue = shopOrders
    .filter((o) => o.status !== 'cancelled')
    .reduce((s, o) => s + Number(o.total_amount), 0);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Kênh Người bán (Seller)</Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* KPI Overview */}
        <View style={styles.kpiRow}>
          <View style={styles.kpiBox}>
            <Text style={styles.kpiLabel}>Doanh thu Demo</Text>
            <Text style={styles.kpiVal}>{formatVND(estRevenue)}</Text>
          </View>
          <View style={styles.kpiBox}>
            <Text style={styles.kpiLabel}>Đơn Shop</Text>
            <Text style={styles.kpiVal}>{shopOrders.length}</Text>
          </View>
          <View style={styles.kpiBox}>
            <Text style={styles.kpiLabel}>Đang bán</Text>
            <Text style={styles.kpiVal}>
              {activeCount}/{sellerProducts.length}
            </Text>
          </View>
        </View>

        <View style={styles.warnBox}>
          <Text style={styles.warnText}>
            Chế độ Demo (TechPro Official Store): Thao tác quản lý tồn kho, đơn hàng và gắn sản phẩm vào video chạy trong phiên. Tải video thực cần POST /seller/videos/upload-session từ Backend.
          </Text>
        </View>

        {/* Sub Tabs */}
        <View style={styles.tabBar}>
          {[
            { id: 'orders' as const, label: `Đơn hàng (${shopOrders.length})` },
            { id: 'products' as const, label: `Sản phẩm (${sellerProducts.length})` },
            { id: 'videos' as const, label: `Video (${sellerVideos.length})` },
          ].map((t) => {
            const active = tab === t.id;
            return (
              <TouchableOpacity
                key={t.id}
                onPress={() => setTab(t.id)}
                style={[styles.tabPill, active && styles.tabPillActive]}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{t.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Tab 1: Orders */}
        {tab === 'orders' &&
          shopOrders.map((order) => {
            const nextLabel = NEXT_ORDER_LABEL[order.status];
            return (
              <View key={order.id} style={styles.card}>
                <TouchableOpacity onPress={() => router.push(`/orders/${order.id}`)} style={styles.rowBetween}>
                  <Text style={styles.prodName}>Đơn #{order.id} (Xem chi tiết →)</Text>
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
                </TouchableOpacity>
                <Text style={styles.meta}>
                  {order.items.map((i) => `${i.quantity}x ${i.product_name}`).join(', ')}
                </Text>
                <Text style={styles.price}>{formatVND(order.total_amount)}</Text>
                {nextLabel && (
                  <AppButton
                    title={nextLabel}
                    size="sm"
                    onPress={() => advanceSellerOrderStatus(order.id)}
                    style={{ marginTop: 6 }}
                  />
                )}
              </View>
            );
          })}

        {/* Tab 2: Products & Inventory */}
        {tab === 'products' && (
          <>
            <AppButton
              title={draftOpen ? 'Đóng form tạo nháp' : '+ Tạo bản nháp sản phẩm (Demo)'}
              variant="secondary"
              size="sm"
              onPress={() => setDraftOpen((o) => !o)}
            />

            {draftOpen && (
              <View style={styles.card}>
                <Text style={styles.prodName}>Tạo sản phẩm nháp</Text>
                <TextInput
                  placeholder="Tên sản phẩm..."
                  value={draftName}
                  onChangeText={setDraftName}
                  style={styles.input}
                />
                <TextInput
                  placeholder="Giá (VND), ví dụ: 350000"
                  keyboardType="numeric"
                  value={draftPrice}
                  onChangeText={setDraftPrice}
                  style={styles.input}
                />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {MOCK_CATEGORIES.map((c) => (
                    <TouchableOpacity
                      key={c.id}
                      onPress={() => setDraftCat(c.id)}
                      style={[styles.catChip, draftCat === c.id && styles.catChipActive]}
                    >
                      <Text style={[styles.catChipText, draftCat === c.id && { color: Palette.white }]}>
                        {c.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <AppButton
                  title="Lưu bản nháp"
                  size="sm"
                  onPress={() => {
                    createSellerDraftProduct({
                      name: draftName,
                      priceAmount: draftPrice,
                      categoryId: draftCat,
                    });
                    setDraftName('');
                    setDraftPrice('');
                    setDraftOpen(false);
                  }}
                />
              </View>
            )}

            {sellerProducts.map((p) => (
              <View key={p.id} style={styles.card}>
                <View style={styles.rowGap}>
                  <ProductVisual productId={p.id} categoryId={p.category_id} size={46} iconSize={22} />
                  <View style={{ flex: 1 }}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.prodName} numberOfLines={1}>
                        {p.name}
                      </Text>
                      <StatusBadge
                        label={
                          p.status === 'active'
                            ? 'Đang bán'
                            : p.status === 'draft'
                            ? 'Nháp'
                            : 'Đã ẩn'
                        }
                        tone={
                          p.status === 'active'
                            ? 'success'
                            : p.status === 'draft'
                            ? 'warning'
                            : 'neutral'
                        }
                      />
                    </View>
                    <Text style={styles.meta}>{formatVND(p.price_amount)}</Text>
                  </View>
                </View>

                <View style={[styles.rowBetween, { marginTop: 6 }]}>
                  <Text style={styles.meta}>Tồn kho Demo: {p.stock_quantity}</Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TouchableOpacity
                      onPress={() => updateSellerProductStock(p.id, -1)}
                      style={styles.stockBtn}
                    >
                      <Ionicons name="remove" size={14} color={Palette.text} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => updateSellerProductStock(p.id, 1)}
                      style={styles.stockBtn}
                    >
                      <Ionicons name="add" size={14} color={Palette.text} />
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                  <AppButton
                    title={p.status === 'active' ? 'Ẩn sản phẩm' : 'Mở bán'}
                    variant="outline"
                    size="sm"
                    onPress={() => toggleSellerProductStatus(p.id)}
                    style={{ flex: 1 }}
                  />
                  <AppButton
                    title={editingProdId === p.id ? 'Đóng sửa' : 'Sửa thông tin'}
                    variant="secondary"
                    size="sm"
                    onPress={() => {
                      if (editingProdId === p.id) {
                        setEditingProdId(null);
                      } else {
                        setEditingProdId(p.id);
                        setEditName(p.name);
                        setEditPrice(p.price_amount);
                        setEditDesc(p.description ?? '');
                      }
                    }}
                  />
                </View>

                {editingProdId === p.id && (
                  <View style={{ gap: 6, marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: Palette.border }}>
                    <TextInput
                      placeholder="Tên sản phẩm"
                      value={editName}
                      onChangeText={setEditName}
                      style={styles.input}
                    />
                    <TextInput
                      placeholder="Giá (VND)"
                      keyboardType="numeric"
                      value={editPrice}
                      onChangeText={setEditPrice}
                      style={styles.input}
                    />
                    <TextInput
                      placeholder="Mô tả sản phẩm"
                      value={editDesc}
                      onChangeText={setEditDesc}
                      multiline
                      style={styles.input}
                    />
                    <AppButton
                      title="Lưu thay đổi"
                      size="sm"
                      onPress={() => {
                        updateSellerProductDetails(p.id, {
                          name: editName,
                          priceAmount: editPrice,
                          description: editDesc,
                        });
                        setEditingProdId(null);
                      }}
                    />
                  </View>
                )}
              </View>
            ))}
          </>
        )}

        {/* Tab 3: Videos & Product Linking */}
        {tab === 'videos' && (
          <>
            {sellerVideos.map((v) => (
              <View key={v.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.prodName} numberOfLines={2}>
                    {v.caption ?? v.id}
                  </Text>
                  <StatusBadge
                    label={v.is_public ? 'Công khai' : 'Đang ẩn'}
                    tone={v.is_public ? 'indigo' : 'neutral'}
                  />
                </View>

                <Text style={styles.subLabel}>Sản phẩm gắn trong video:</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {sellerProducts.map((p) => {
                    const linked = v.product_ids.includes(p.id);
                    return (
                      <TouchableOpacity
                        key={p.id}
                        onPress={() => toggleSellerVideoProduct(v.id, p.id)}
                        style={[styles.catChip, linked && styles.catChipActive]}
                      >
                        <Text style={[styles.catChipText, linked && { color: Palette.white }]}>
                          {linked ? '✓ ' : '+ '}
                          {p.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <AppButton
                  title={v.is_public ? 'Chuyển sang ẩn' : 'Công khai video'}
                  variant="secondary"
                  size="sm"
                  onPress={() => toggleSellerVideoPublic(v.id)}
                  style={{ marginTop: 6 }}
                />
              </View>
            ))}

            <AppButton
              title="Tải video mới (Cần Storage Upload Grant)"
              variant="outline"
              icon="cloud-upload-outline"
              onPress={() =>
                showToast('Upload thực sẽ kích hoạt khi nối POST /seller/videos/upload-session', 'info')
              }
            />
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
  content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: 32 },
  kpiRow: { flexDirection: 'row', gap: Spacing.sm },
  kpiBox: {
    flex: 1,
    backgroundColor: Palette.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: Spacing.md,
  },
  kpiLabel: { fontSize: 11, color: Palette.muted, fontWeight: '600' },
  kpiVal: { fontSize: 15, fontWeight: '900', color: Palette.primaryDark, marginTop: 3 },
  warnBox: {
    backgroundColor: Palette.warningBg,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#FCD34D',
  },
  warnText: { fontSize: 12, color: '#92400E', lineHeight: 17 },
  tabBar: { flexDirection: 'row', gap: 6 },
  tabPill: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: Radius.md,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    alignItems: 'center',
  },
  tabPillActive: { backgroundColor: Palette.primary, borderColor: Palette.primary },
  tabText: { fontSize: 12, fontWeight: '700', color: Palette.textSecondary },
  tabTextActive: { color: Palette.white },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: Spacing.md,
    gap: 8,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  prodName: { fontSize: 13, fontWeight: '700', color: Palette.text, flex: 1 },
  meta: { fontSize: 12, color: Palette.muted },
  price: { fontSize: 14, fontWeight: '800', color: Palette.primary },
  input: {
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: Palette.text,
  },
  catChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radius.sm,
    backgroundColor: Palette.surfaceMuted,
  },
  catChipActive: { backgroundColor: Palette.primary },
  catChipText: { fontSize: 11, fontWeight: '600', color: Palette.textSecondary },
  stockBtn: {
    width: 28,
    height: 28,
    borderRadius: Radius.sm,
    backgroundColor: Palette.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subLabel: { fontSize: 11, fontWeight: '700', color: Palette.textSecondary },
});
