import * as DocumentPicker from 'expo-document-picker';
import { File, FileMode } from 'expo-file-system';
import { fetch as expoFetch } from 'expo/fetch';
import { uploadSignedVideo } from '../../../../shared/signed-tus';
import { mobileApi, readMobilePublishableKey, readMobileSupabaseUrl } from '@/lib/api/client';
import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';

import { useAppStore } from '@/features/store/app-store';
import { formatMobileShopFallback } from '@/lib/commerce/v8-helpers';
import { formatVND, orderStatusLabel } from '@/lib/utils';
import { StatusBadge, AppButton, ProductVisual, EmptyStateView } from '@/components/ui/MobileUI';
import { MobileRoleGuard } from '@/components/auth/MobileRoleGuard';

type SellerTab = 'orders' | 'products' | 'videos';

const NEXT_ORDER_LABEL: Record<string, string> = {
  pending: 'Xác nhận đơn',
  confirmed: 'Chuyển Đang giao',
  shipping: 'Hoàn tất Đã giao',
};

export default function SellerMobilePortalScreen() {
  const {
    isRealMode,
    sellerOrders,
    catalogCategories,
    advanceSellerOrderStatus,
    sellerProducts,
    toggleSellerProductStatus,
    updateSellerProductStock,
    updateSellerProductDetails,
    createSellerDraftProduct,
    sellerVideos,
    toggleSellerVideoPublic,
    toggleSellerVideoProduct,
    shopNamesById,
    ensureShopName,
    showToast,
    reloadSeller,
  } = useAppStore();

  const [uploadProduct, setUploadProduct] = useState('');
  const [uploading, setUploading] = useState(false);
  const uploadLock = useRef(false);

  async function pickAndUpload() {
    if (uploadLock.current || !uploadProduct) return;
    uploadLock.current = true;
    setUploading(true);
    try {
      const selection = await DocumentPicker.getDocumentAsync({ type: 'video/mp4', copyToCacheDirectory: true });
      if (selection.canceled) return;
      const asset = selection.assets[0];
      const file = new File(asset.uri);
      const size = asset.file?.size ?? file.size;
      if (asset.mimeType !== 'video/mp4' || !size || size > 50_000_000) throw new Error('Chọn tệp MP4 tối đa 50 MB.');
      const origin = readMobileSupabaseUrl();
      const publishableKey = readMobilePublishableKey();
      if (!origin || !publishableKey) throw new Error('Chưa cấu hình Storage.');
      const session = await mobileApi.createSellerVideoUploadSession({ content_type: 'video/mp4', size_bytes: size });
      if (!session.ok) throw new Error(session.error.message);
      const handle = asset.file ? null : file.open(FileMode.ReadOnly);
      try {
        await uploadSignedVideo(session.data.video_id, {
          size, type: 'video/mp4',
          async slice(start, end) {
            if (asset.file) return asset.file.slice(start, end);
            if (!handle) throw new Error('Không đọc được video.');
            handle.offset = start;
            const bytes = await handle.readBytes(end - start);
            if (bytes.byteLength !== end - start) throw new Error('Không đọc đủ dữ liệu MP4.');
            return bytes.buffer;
          },
        }, session.data.upload, { origin, publishableKey },
        (input, options) => expoFetch(String(input), options) as unknown as Promise<Response>);
      } finally { handle?.close(); }
      const ready = await mobileApi.completeSellerVideo(session.data.video_id);
      if (!ready.ok) throw new Error(ready.error.message);
      if (ready.data.upload_status !== 'ready') throw new Error('Video chưa được xác minh.');
      const linked = await mobileApi.patchSellerVideo(ready.data.id, { product_ids: [uploadProduct] });
      if (!linked.ok) throw new Error(linked.error.message);
      showToast('Đã tải video riêng tư và liên kết sản phẩm.', 'success');
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : 'Tải video thất bại.', 'error');
    } finally {
      uploadLock.current = false;
      setUploading(false);
      void reloadSeller();
    }
  }

  const [tab, setTab] = useState<SellerTab>('orders');
  const [draftOpen, setDraftOpen] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftPrice, setDraftPrice] = useState('');
  const [draftCat, setDraftCat] = useState('');
  const ownShopId = sellerProducts[0]?.shop_id ?? sellerOrders[0]?.shop_id;
  React.useEffect(() => {
    if (ownShopId) void ensureShopName(ownShopId);
  }, [ownShopId, ensureShopName]);
  const ownShopName = ownShopId
    ? shopNamesById[ownShopId] ?? formatMobileShopFallback(ownShopId)
    : isRealMode
    ? 'Gian hàng của bạn'
    : 'TechPro Official Store (Demo)';

  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editDesc, setEditDesc] = useState('');

  const shopOrders = sellerOrders;
  const activeCount = sellerProducts.filter((p) => p.status === 'active').length;
  const estRevenue = shopOrders
    .filter((o) => o.status !== 'cancelled')
    .reduce((s, o) => s + Number(o.total_amount), 0);

  return (
    <MobileRoleGuard access="S" showBackButton title="Kênh Người bán (Seller)">
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Kênh Người bán (Seller)</Text>
        <TouchableOpacity disabled={!ownShopId} onPress={() => ownShopId && router.push({ pathname: '/shop/[id]', params: { id: ownShopId } })} style={styles.iconBtn}>
          <Ionicons name="storefront-outline" size={18} color={Palette.primary} />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Obsidian Seller Studio Banner */}
        <View style={[styles.studioBanner, Shadows.floating]}>
          <View style={styles.studioOrb} />
          <StatusBadge label={ownShopName.toUpperCase()} tone="indigo" icon="storefront" />
          <Text style={styles.studioTitle}>Trung tâm Quản lý Gian hàng</Text>
          <Text style={styles.studioSub}>
            Quản lý tồn kho, xử lý đơn hàng, tải video MP4 và gắn sản phẩm vào video của gian hàng.
          </Text>

          <View style={styles.kpiRow}>
            <View style={styles.kpiBox}>
              <Text style={styles.kpiLabel}>Tổng đơn đang hiển thị</Text>
              <Text style={styles.kpiVal}>{formatVND(estRevenue)}</Text>
            </View>
            <View style={styles.kpiDivider} />
            <View style={styles.kpiBox}>
              <Text style={styles.kpiLabel}>Đơn Shop</Text>
              <Text style={styles.kpiVal}>{shopOrders.length}</Text>
            </View>
            <View style={styles.kpiDivider} />
            <View style={styles.kpiBox}>
              <Text style={styles.kpiLabel}>Đang bán</Text>
              <Text style={styles.kpiVal}>
                {activeCount}/{sellerProducts.length}
              </Text>
            </View>
          </View>
        </View>

        {/* Segmented Tab Bar */}
        <View style={[styles.tabBar, Shadows.card]}>
          {[
            { id: 'orders' as const, label: `Đơn (${shopOrders.length})`, icon: 'receipt-outline' as const },
            { id: 'products' as const, label: `Sản phẩm (${sellerProducts.length})`, icon: 'cube-outline' as const },
            { id: 'videos' as const, label: `Video (${sellerVideos.length})`, icon: 'videocam-outline' as const },
          ].map((t) => {
            const active = tab === t.id;
            return (
              <TouchableOpacity
                key={t.id}
                onPress={() => setTab(t.id)}
                style={[styles.tabPill, active && styles.tabPillActive]}
              >
                <Ionicons
                  name={t.icon}
                  size={14}
                  color={active ? Palette.white : Palette.textSecondary}
                />
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{t.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Tab 1: Orders */}
        {tab === 'orders' &&
          (shopOrders.length === 0 ? (
            <EmptyStateView
              icon="receipt-outline"
              title="Shop chưa có đơn hàng nào"
              description={`Khi khách đặt hàng từ ${ownShopName}, đơn sẽ xuất hiện tại đây.`}
            />
          ) : (
            shopOrders.map((order) => {
              const nextLabel = NEXT_ORDER_LABEL[order.status];
              return (
                <View key={order.id} style={[styles.card, Shadows.card]}>
                  <TouchableOpacity
                    onPress={() => router.push({ pathname: '/orders/[id]', params: { id: order.id, seller: '1' } })}
                    style={styles.rowBetween}
                  >
                    <Text style={styles.prodName}>Đơn #{order.id} · Chi tiết →</Text>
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
                    {order.id.slice(-8).toUpperCase()}
                  </Text>
                  <Text style={styles.price}>{formatVND(order.total_amount)}</Text>
                  {nextLabel && (
                    <AppButton
                      title={nextLabel}
                      variant="dark"
                      size="sm"
                      onPress={() => advanceSellerOrderStatus(order.id)}
                      style={{ marginTop: 4 }}
                    />
                  )}
                </View>
              );
            })
          ))}

        {/* Tab 2: Products & Inventory */}
        {tab === 'products' && (
          <>
            <AppButton
              title={draftOpen ? 'Đóng form tạo nháp' : '+ Tạo bản nháp sản phẩm'}
              variant="secondary"
              size="sm"
              icon={draftOpen ? 'close-outline' : 'add-circle-outline'}
              onPress={() => setDraftOpen((o) => !o)}
            />

            {draftOpen && (
              <View style={[styles.card, Shadows.card]}>
                <Text style={styles.prodName}>Tạo sản phẩm nháp mới</Text>
                <TextInput
                  placeholder="Tên sản phẩm..."
                  placeholderTextColor={Palette.muted}
                  value={draftName}
                  onChangeText={setDraftName}
                  style={styles.input}
                />
                <TextInput
                  placeholder="Giá (VND), ví dụ: 350000"
                  placeholderTextColor={Palette.muted}
                  keyboardType="numeric"
                  value={draftPrice}
                  onChangeText={setDraftPrice}
                  style={styles.input}
                />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {catalogCategories.map((c) => (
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
              <View key={p.id} style={[styles.card, Shadows.card]}>
                <View style={styles.rowGap}>
                  <ProductVisual
                    productId={p.id}
                    categoryId={p.category_id}
                    thumbnailUrl={p.thumbnail_url}
                    size={48}
                    iconSize={23}
                    borderRadius={Radius.md}
                  />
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
                    <Text style={styles.price}>{formatVND(p.price_amount)}</Text>
                  </View>
                </View>

                <View style={[styles.rowBetween, styles.stockStrip]}>
                  <Text style={styles.stockLabel}>Tồn kho: {p.stock_quantity} sản phẩm</Text>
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

                <View style={{ flexDirection: 'row', gap: 8 }}>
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
                  <View style={styles.editBox}>
                    <TextInput
                      placeholder="Tên sản phẩm"
                      placeholderTextColor={Palette.muted}
                      value={editName}
                      onChangeText={setEditName}
                      style={styles.input}
                    />
                    <TextInput
                      placeholder="Giá (VND)"
                      placeholderTextColor={Palette.muted}
                      keyboardType="numeric"
                      value={editPrice}
                      onChangeText={setEditPrice}
                      style={styles.input}
                    />
                    <TextInput
                      placeholder="Mô tả sản phẩm"
                      placeholderTextColor={Palette.muted}
                      value={editDesc}
                      onChangeText={setEditDesc}
                      multiline
                      style={styles.input}
                    />
                    <AppButton
                      title="Lưu thay đổi"
                      variant="dark"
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
          <View>
            <Text style={styles.subLabel}>Sản phẩm liên kết với video MP4</Text>
            {sellerProducts.filter(product => product.status === 'active' && product.in_stock).map(product => (
              <TouchableOpacity key={product.id} disabled={uploading} onPress={() => setUploadProduct(product.id)}
                style={{ minHeight: 44, justifyContent: 'center' }}
                accessibilityRole="button" accessibilityState={{ selected: uploadProduct === product.id }}>
                <Text>{uploadProduct === product.id ? '✓ ' : ''}{product.name}</Text>
              </TouchableOpacity>
            ))}
            <AppButton title="Chọn và tải MP4" loading={uploading} disabled={uploading || !uploadProduct} onPress={() => void pickAndUpload()} />
          </View>
        )}
        {tab === 'videos' && (
          <>
            {sellerVideos.map((v) => (
              <View key={v.id} style={[styles.card, Shadows.card]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.prodName} numberOfLines={2}>
                    {v.caption ?? v.id}
                  </Text>
                  <StatusBadge
                    label={v.is_public ? 'Công khai' : 'Đang ẩn'}
                    tone={v.is_public ? 'indigo' : 'neutral'}
                  />
                </View>

                <Text style={styles.subLabel}>Gắn sản phẩm xuất hiện trong video:</Text>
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
                  style={{ marginTop: 4 }}
                />
              </View>
            ))}
          </>
        )}
      </ScrollView>
      </KeyboardAvoidingView>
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
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { ...Typography.h3, color: Palette.text },
  content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: 32 },
  studioBanner: {
    backgroundColor: Palette.obsidian,
    borderRadius: Radius.xxl,
    padding: Spacing.xl,
    gap: 8,
    overflow: 'hidden',
  },
  studioOrb: {
    position: 'absolute',
    top: -35,
    right: -25,
    width: 140,
    height: 140,
    borderRadius: 999,
    backgroundColor: 'rgba(16,185,129,0.22)',
  },
  studioTitle: { ...Typography.h1, color: Palette.white, marginTop: 2 },
  studioSub: { fontSize: 11, color: '#CBD5E1', lineHeight: 16 },
  kpiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.12)',
  },
  kpiBox: { flex: 1, alignItems: 'center' },
  kpiLabel: { fontSize: 10, color: '#94A3B8', fontWeight: '600' },
  kpiVal: { fontSize: 15, fontWeight: '900', color: Palette.white, marginTop: 2 },
  kpiDivider: { width: 1, height: 22, backgroundColor: 'rgba(255,255,255,0.14)' },
  tabBar: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: 6,
  },
  tabPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    borderRadius: Radius.lg,
  },
  tabPillActive: { backgroundColor: Palette.obsidian },
  tabText: { fontSize: 12, fontWeight: '700', color: Palette.textSecondary },
  tabTextActive: { color: Palette.white },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.lg,
    gap: 10,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  prodName: { fontSize: 13, fontWeight: '800', color: Palette.text, flex: 1 },
  meta: { fontSize: 12, color: Palette.textSecondary },
  price: { fontSize: 15, fontWeight: '900', color: Palette.primaryDark, marginTop: 1 },
  stockStrip: {
    backgroundColor: Palette.background,
    borderRadius: Radius.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  stockLabel: { fontSize: 12, fontWeight: '700', color: Palette.textSecondary },
  editBox: {
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Palette.borderSubtle,
  },
  input: {
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.background,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: Palette.text,
  },
  catChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surfaceMuted,
  },
  catChipActive: { backgroundColor: Palette.obsidian },
  catChipText: { fontSize: 11, fontWeight: '700', color: Palette.textSecondary },
  stockBtn: {
    width: 38,
    height: 38,
    borderRadius: Radius.sm,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subLabel: { fontSize: 12, fontWeight: '700', color: Palette.textSecondary },
});
