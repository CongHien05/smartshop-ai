import * as DocumentPicker from 'expo-document-picker';
import { File, FileMode, Paths } from 'expo-file-system';
import { fetch as expoFetch } from 'expo/fetch';
import { uploadSignedVideo } from '../../../../shared/signed-tus';
import { mobileApi, readMobilePublishableKey, readMobileSupabaseUrl } from '@/lib/api/client';
import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';

import { useAppStore } from '@/features/store/app-store';
import { formatVND, orderStatusLabel } from '@/lib/utils';
import { StatusBadge, AppButton, ProductVisual, EmptyStateView } from '@/components/ui/MobileUI';
import { SellerProductEditor } from '@/components/ui/SellerProductEditor';
import type { SellerProduct, SellerVideo } from '@/lib/types';
import { MobileRoleGuard } from '@/components/auth/MobileRoleGuard';

type SellerTab = 'orders' | 'products' | 'videos';

const NEXT_ORDER_LABEL: Record<string, string> = {
  pending: 'Xác nhận đơn',
  confirmed: 'Chuyển Đang giao',
  shipping: 'Hoàn tất Đã giao',
};

export default function SellerMobilePortalScreen() {
  const {
    sellerOrders,
    catalogCategories,
    advanceSellerOrderStatus,
    sellerProducts,
    saveSellerProduct,
    profile,
    sellerVideos,
    toggleSellerVideoPublic,
    toggleSellerVideoProduct,
    showToast,
    reloadSeller,
  } = useAppStore();

  const [uploadProduct, setUploadProduct] = useState('');
  const [uploading, setUploading] = useState(false);
  const uploadLock = useRef(false);
  const [uploadStage, setUploadStage] = useState('');
  const [videoError, setVideoError] = useState('');
  const [removeVideoId, setRemoveVideoId] = useState<string | null>(null);

  const linkableProducts = sellerProducts.filter(product =>
    product.status === 'active' && !product.moderation_hidden && product.images.length > 0
  );
  const selectedProduct = linkableProducts.find(product => product.id === uploadProduct)
    ?? (linkableProducts.length === 1 ? linkableProducts[0] : undefined);

  async function runVideoAction(action: () => Promise<void>) {
    if (uploadLock.current) return;
    uploadLock.current = true;
    setUploading(true);
    setVideoError('');
    try {
      await action();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Không thể xử lý video.';
      setVideoError(message);
      showToast(message, 'error');
    } finally {
      try {
        await reloadSeller();
      } finally {
        setUploadStage('');
        uploadLock.current = false;
        setUploading(false);
      }
    }
  }

  async function verifyVideo(videoId: string) {
    const ready = await mobileApi.completeSellerVideo(videoId);
    if (!ready.ok) {
      const messages: Record<string, string> = {
        UPLOAD_INCOMPLETE: 'Tệp chưa được tải đầy đủ. Hãy chọn và tải MP4 lại.',
        UPLOAD_EXPIRED: 'Phiên tải video đã hết hạn. Hãy chọn và tải MP4 lại.',
        MEDIA_INVALID: 'Backend từ chối định dạng hoặc thời lượng video. Hãy chọn MP4 hợp lệ.',
      };
      throw new Error(messages[ready.error.code] ?? ready.error.message);
    }
    if (ready.data.upload_status !== 'ready') throw new Error('Video chưa được xác minh.');
    return ready.data;
  }

  async function pickAndUpload() {
    if (!selectedProduct) return;
    const productId = selectedProduct.id;
    await runVideoAction(async () => {
      const selection = await DocumentPicker.getDocumentAsync({
        type: 'video/mp4',
        // Android Expo Go can read the original document URI granted by the picker.
        // Its host application's DocumentPicker cache may be outside this experience.
        copyToCacheDirectory: Platform.OS !== 'android',
        base64: false,
      });
      if (selection.canceled) return;
      const asset = selection.assets[0];
      const source = asset.file ? undefined : new File(asset.uri);
      const size = asset.file?.size ?? asset.size ?? source?.size;
      if (asset.mimeType !== 'video/mp4' || !size || size > 50_000_000) {
        throw new Error('Chọn tệp MP4 tối đa 50 MB.');
      }
      const origin = readMobileSupabaseUrl();
      const publishableKey = readMobilePublishableKey();
      if (!origin || !publishableKey) throw new Error('Chưa cấu hình Storage.');

      let staged: File | undefined;
      let handle: ReturnType<File['open']> | undefined;
      try {
        setUploadStage('Đang chuẩn bị tệp MP4…');
        if (source) {
          try {
            // Keep random-access TUS reads in our own cache, even for cloud document providers.
            if (Platform.OS === 'android') {
              staged = new File(Paths.cache, 'seller-video-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '.mp4');
              await source.copy(staged);
            }
            const file = staged ?? source;
            if (file.size !== size) throw new Error('Kích thước tệp đã thay đổi.');
            handle = file.open(FileMode.ReadOnly);
            if ((await handle.readBytes(1)).byteLength !== 1) throw new Error('Không đọc được tệp.');
            handle.offset = 0;
          } catch {
            throw new Error('Không đọc được MP4 đã chọn. Hãy chọn lại video từ bộ nhớ điện thoại.');
          }
        }
        // Create a pending video only after the selected file can be read.
        setUploadStage('Đang tạo phiên tải video…');
        const session = await mobileApi.createSellerVideoUploadSession({ content_type: 'video/mp4', size_bytes: size });
        if (!session.ok) throw new Error(session.error.message);
        setUploadStage('Đang tải video lên Storage…');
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
        setUploadStage('Đang xác minh video…');
        const ready = await verifyVideo(session.data.video_id);
        setUploadStage('Đang liên kết sản phẩm…');
        const linked = await mobileApi.patchSellerVideo(ready.id, { product_ids: [productId] });
        if (!linked.ok) throw new Error(linked.error.message);
        showToast('Đã tải video riêng tư và liên kết sản phẩm.', 'success');
      } finally {
        try {
          handle?.close();
        } finally {
          if (staged) {
            try { if (staged.exists) staged.delete(); } catch { /* OS can reclaim the cache. */ }
          }
        }
      }
    });
  }

  function retryVerification(video: SellerVideo) {
    void runVideoAction(async () => {
      setUploadStage('Đang xác minh video…');
      await verifyVideo(video.id);
      showToast('Video sẵn sàng. Hãy liên kết sản phẩm và công khai.', 'success');
    });
  }

  function removeFailedVideo(video: SellerVideo) {
    void runVideoAction(async () => {
      const result = await mobileApi.deleteSellerVideo(video.id);
      if (!result.ok) throw new Error(result.error.message);
      setRemoveVideoId(null);
      showToast('Đã gỡ video chưa hoàn tất.', 'success');
    });
  }

  const [tab, setTab] = useState<SellerTab>('orders');
  const ownShopId = sellerProducts[0]?.shop_id ?? sellerOrders[0]?.shop_id;
  const [editor, setEditor] = useState<{ owner: string; product?: SellerProduct } | null>(null);
  const [hidden, setHidden] = useState(false);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const saving = useRef(false);
  const hiddenCount = sellerProducts.filter(product => product.status === 'hidden').length;
  const visibleProducts = sellerProducts.filter(product => (product.status === 'hidden') === hidden);

  function openEditor(product?: SellerProduct) {
    if (profile && !saving.current) {
      setRemoveId(null);
      setEditor({ owner: profile.id, product });
    }
  }

  async function changeProduct(product: SellerProduct, patch: Record<string, unknown>, success?: string) {
    if (saving.current) return;
    saving.current = true;
    setSavingId(product.id);
    try {
      const result = await saveSellerProduct(product.id, patch);
      if (product.status === 'hidden' && result.status === 'draft') setHidden(false);
      setRemoveId(null);
      if (success) showToast(success, 'success');
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : 'Không thể cập nhật sản phẩm.', 'error');
    } finally {
      saving.current = false;
      setSavingId(null);
    }
  }

  function activate(product: SellerProduct) {
    if (product.moderation_hidden) {
      showToast('Sản phẩm đang bị quản trị viên ẩn.', 'warning');
      return;
    }
    if (!product.images.length || !catalogCategories.some(category => category.id === product.category_id)) {
      openEditor(product);
      return;
    }
    void changeProduct(product, { status: 'active' }, 'Đã mở bán sản phẩm.');
  }

  function adjustStock(product: SellerProduct, delta: number) {
    void changeProduct(product, {
      stock_quantity: product.stock_quantity + delta,
      expected_stock_quantity: product.stock_quantity,
    });
  }

  const shopOrders = sellerOrders;
  const activeCount = sellerProducts.filter(p => p.status === 'active' && !p.moderation_hidden).length;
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
          <StatusBadge label="TECHPRO OFFICIAL STORE (DEMO)" tone="indigo" icon="storefront" />
          <Text style={styles.studioTitle}>Trung tâm Quản lý Gian hàng</Text>
          <Text style={styles.studioSub}>
            Quản lý tồn kho, xử lý đơn hàng và gắn sản phẩm vào video của cửa hàng.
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
              description="Khi khách đặt hàng từ TechPro Official Store, đơn sẽ xuất hiện tại đây."
            />
          ) : (
            shopOrders.map((order) => {
              const nextLabel = NEXT_ORDER_LABEL[order.status];
              return (
                <View key={order.id} style={[styles.card, Shadows.card]}>
                  <TouchableOpacity
                    onPress={() => router.push({ pathname: '/orders/[id]', params: { id: order.id, seller: '1' } })}
                    style={styles.rowBetween}
                    accessibilityRole="button"
                  >
                    <Text style={styles.prodName}>Xem chi tiết · #{order.id.slice(-8).toUpperCase()}</Text>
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
            <AppButton title="Thêm sản phẩm" variant="secondary" icon="add-circle-outline"
              disabled={!!savingId} onPress={() => openEditor()} />
            <View style={styles.rowGap}>
              {[false, true].map(showHidden => (
                <AppButton key={String(showHidden)} size="sm" style={{ flex: 1 }}
                  title={showHidden ? 'Đã ẩn (' + hiddenCount + ')' : 'Đang bán & nháp (' + (sellerProducts.length - hiddenCount) + ')'}
                  variant={hidden === showHidden ? 'dark' : 'outline'}
                  onPress={() => { setRemoveId(null); setHidden(showHidden); }} />
              ))}
            </View>
            {visibleProducts.length === 0 && (
              <Text style={styles.meta}>{hidden ? 'Chưa có sản phẩm đã ẩn.' : 'Chưa có sản phẩm đang bán hoặc bản nháp.'}</Text>
            )}
            {visibleProducts.map((p) => (
              <View key={p.id} style={[styles.card, Shadows.card]}>
                <View style={styles.rowGap}>
                  {p.images.length ? (
                    <Image source={{ uri: p.images[0].url }} style={styles.thumbnail} accessibilityLabel={p.name} />
                  ) : (
                    <ProductVisual productId={p.id} categoryId={p.category_id} size={48} iconSize={23} borderRadius={Radius.md} />
                  )}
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
                      accessibilityRole="button" accessibilityLabel="Giảm tồn kho" disabled={!!savingId || p.stock_quantity === 0}
                      onPress={() => adjustStock(p, -1)}
                      style={styles.stockBtn}
                    >
                      <Ionicons name="remove" size={14} color={Palette.text} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      accessibilityRole="button" accessibilityLabel="Tăng tồn kho" disabled={!!savingId}
                      onPress={() => adjustStock(p, 1)}
                      style={styles.stockBtn}
                    >
                      <Ionicons name="add" size={14} color={Palette.text} />
                    </TouchableOpacity>
                  </View>
                </View>

                {p.moderation_hidden ? (
                  <Text style={styles.meta}>Quản trị viên đã ẩn sản phẩm này.</Text>
                ) : !p.images.length && (
                  <Text style={styles.meta}>Thêm ít nhất một ảnh để mở bán.</Text>
                )}
                <View style={styles.rowGap}>
                  <AppButton title="Sửa thông tin" variant="secondary" size="sm" style={{ flex: 1 }}
                    disabled={!!savingId} onPress={() => openEditor(p)} />
                  {hidden ? (
                    <AppButton title="Khôi phục" variant="outline" size="sm" style={{ flex: 1 }}
                      loading={savingId === p.id} disabled={!!savingId}
                      onPress={() => void changeProduct(p, { status: 'draft' }, 'Đã khôi phục vào bản nháp.')} />
                  ) : p.status !== 'active' && !p.moderation_hidden ? (
                    <AppButton title={p.images.length ? 'Mở bán' : 'Thêm ảnh'} variant="outline" size="sm"
                      style={{ flex: 1 }} disabled={!!savingId} onPress={() => activate(p)} />
                  ) : null}
                </View>
                {hidden ? (
                  <Text style={styles.meta}>Khôi phục để đưa về bản nháp và kiểm tra trước khi mở bán.</Text>
                ) : removeId === p.id ? (
                  <View style={styles.editBox}>
                    <Text style={styles.meta}>Gỡ “{p.name}” khỏi gian hàng? Bạn có thể khôi phục từ mục Đã ẩn.</Text>
                    <View style={styles.rowGap}>
                      <AppButton title="Hủy" size="sm" variant="outline" style={{ flex: 1 }}
                        disabled={!!savingId} onPress={() => setRemoveId(null)} />
                      <AppButton title="Xác nhận gỡ" size="sm" variant="danger" style={{ flex: 1 }}
                        loading={savingId === p.id} disabled={!!savingId}
                        onPress={() => void changeProduct(p, { status: 'hidden' }, 'Đã chuyển sản phẩm vào mục Đã ẩn.')} />
                    </View>
                  </View>
                ) : (
                  <AppButton title="Gỡ khỏi gian hàng" variant="ghost" size="sm" icon="trash-outline"
                    disabled={!!savingId} onPress={() => setRemoveId(p.id)} />
                )}
              </View>
            ))}
            {editor && editor.owner === profile?.id && (
              <SellerProductEditor
                product={editor.product}
                onClose={() => setEditor(null)}
                onSaved={saved => {
                  setEditor(null);
                  setHidden(saved.status === 'hidden');
                  showToast(saved.status === 'active' ? 'Đã lưu sản phẩm đang bán.' : 'Đã lưu sản phẩm.', 'success');
                }}
              />
            )}
          </>
        )}

        {/* Tab 3: Videos & Product Linking */}
        {tab === 'videos' && (
          <>
            {linkableProducts.length === 0 ? (
              <EmptyStateView
                icon="videocam-outline"
                title="Chưa có sản phẩm để gắn vào video"
                description="Hãy mở bán một sản phẩm có ảnh trong danh mục đang hoạt động để tải video."
                actionLabel="Quản lý sản phẩm"
                onAction={() => setTab('products')}
              />
            ) : (
              <View>
                <Text style={styles.subLabel}>Chọn sản phẩm để gắn vào video MP4 (tối đa 50 MB)</Text>
                {linkableProducts.map(product => (
                  <TouchableOpacity key={product.id} disabled={uploading} onPress={() => setUploadProduct(product.id)}
                    style={{ minHeight: 44, justifyContent: 'center' }}
                    accessibilityRole="button" accessibilityState={{ selected: selectedProduct?.id === product.id }}>
                    <Text>{selectedProduct?.id === product.id ? '✓ ' : ''}{product.name}</Text>
                  </TouchableOpacity>
                ))}
                <AppButton title="Chọn và tải MP4" icon="cloud-upload-outline" loading={uploading}
                  disabled={uploading || !selectedProduct} onPress={() => void pickAndUpload()} />
              </View>
            )}
            {!!uploadStage && <Text accessibilityLiveRegion="polite" style={styles.meta}>{uploadStage}</Text>}
            {!!videoError && <Text accessibilityRole="alert" style={{ color: Palette.error }}>{videoError}</Text>}
            {sellerVideos.map(v => (
              <View key={v.id} style={[styles.card, Shadows.card]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.prodName} numberOfLines={2}>{v.caption ?? v.id}</Text>
                  <StatusBadge
                    label={v.upload_status === 'pending' ? 'Chưa hoàn tất' : v.upload_status === 'rejected' ? 'Tệp không hợp lệ' : v.is_public ? 'Công khai' : 'Đang ẩn'}
                    tone={v.upload_status === 'ready' && v.is_public ? 'indigo' : 'neutral'}
                  />
                </View>

                {v.upload_status === 'ready' ? (
                  <>
                    <Text style={styles.subLabel}>Gắn sản phẩm xuất hiện trong video:</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {sellerProducts.filter(p => v.product_ids.includes(p.id) || linkableProducts.includes(p)).map(p => {
                        const linked = v.product_ids.includes(p.id);
                        return (
                          <TouchableOpacity key={p.id} disabled={uploading}
                            onPress={() => void runVideoAction(() => toggleSellerVideoProduct(v.id, p.id))}
                            style={[styles.catChip, linked && styles.catChipActive]}>
                            <Text style={[styles.catChipText, linked && { color: Palette.white }]}>{linked ? '✓ ' : '+ '}{p.name}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                    {!v.is_public && (v.moderation_hidden || !linkableProducts.some(p => v.product_ids.includes(p.id))) && (
                      <Text style={styles.meta}>{v.moderation_hidden ? 'Quản trị viên đã ẩn video.' : 'Gắn ít nhất một sản phẩm đang bán để công khai video.'}</Text>
                    )}
                    <AppButton title={v.is_public ? 'Chuyển sang ẩn' : 'Công khai video'} variant="secondary" size="sm"
                      disabled={uploading || (!v.is_public && (v.moderation_hidden || !linkableProducts.some(p => v.product_ids.includes(p.id))))}
                      onPress={() => void runVideoAction(async () => {
                        await toggleSellerVideoPublic(v.id);
                        showToast(v.is_public ? 'Đã ẩn video.' : 'Đã công khai video.', 'success');
                      })} />
                  </>
                ) : (
                  <>
                    <Text style={styles.meta}>{v.upload_status === 'pending'
                      ? 'Video chưa được xác minh. Nếu đã tải xong, bạn có thể kiểm tra lại. Nếu tải bị gián đoạn, hãy chọn MP4 mới.'
                      : 'Tệp bị backend từ chối. Hãy chọn video MP4 khác.'}</Text>
                    {v.upload_status === 'pending' && (
                      <AppButton title="Kiểm tra lại video" size="sm" variant="outline"
                        disabled={uploading} onPress={() => retryVerification(v)} />
                    )}
                    {removeVideoId === v.id ? (
                      <View style={styles.rowGap}>
                        <AppButton title="Hủy" size="sm" variant="outline" style={{ flex: 1 }}
                          disabled={uploading} onPress={() => setRemoveVideoId(null)} />
                        <AppButton title="Xác nhận gỡ video" size="sm" variant="danger" style={{ flex: 1 }}
                          disabled={uploading} onPress={() => removeFailedVideo(v)} />
                      </View>
                    ) : (
                      <AppButton title="Gỡ video chưa hoàn tất" size="sm" variant="ghost" icon="trash-outline"
                        disabled={uploading} onPress={() => setRemoveVideoId(v.id)} />
                    )}
                  </>
                )}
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
  thumbnail: { width: 52, height: 52, borderRadius: Radius.md, backgroundColor: Palette.background },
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
