import React, { useState, useMemo, useEffect, useRef } from 'react';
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
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { mobileApi } from '@/lib/api/client';
import type { CheckoutConfirmRequest } from '@/lib/api/endpoints';
import { useAppStore } from '@/features/store/app-store';
import type { PaymentMethod } from '@/lib/types';
import { formatVND, generateIdempotencyKey } from '@/lib/utils';
import {
  formatMobileShopFallback,
  resolveMobileCheckoutSelection,
} from '@/lib/commerce/v8-helpers';
import { AppButton, EmptyStateView, StatusBadge, ProductVisual } from '@/components/ui/MobileUI';
import { MobileRoleGuard } from '@/components/auth/MobileRoleGuard';
import {
  beginCheckoutAttempt,
  clearPendingCheckoutAttempt,
  createCanonicalCheckoutDigest,
  loadPendingCheckoutAttempt,
  maskIdempotencyKey,
  persistPendingCheckoutAttempt,
  resolveCheckoutOutcome,
  type KeyValueStorageAdapter,
  type PendingCheckoutAttempt,
} from '@/lib/commerce/checkout-machine';
import { deleteSecureValue, getSecureValue, saveSecureValue } from '@/lib/api/secure-storage';

const SECURE_STORAGE_ADAPTER: KeyValueStorageAdapter = {
  save: saveSecureValue,
  get: getSecureValue,
  remove: deleteSecureValue,
};

export default function CheckoutScreen() {
  const { checkoutOwnerScope } = useAppStore();
  return (
    <MobileRoleGuard access="C" showBackButton title="Xác nhận đơn hàng">
      <CheckoutContent key={checkoutOwnerScope} />
    </MobileRoleGuard>
  );
}

function CheckoutContent() {
  const { shopId, productId, cartItemIds } = useLocalSearchParams<{
    shopId?: string;
    productId?: string;
    cartItemIds?: string;
  }>();
  const {
    cartItems,
    addresses,
    addAddress,
    checkoutOwnerScope,
    reloadCommerce,
    shopNamesById,
    ensureShopName,
    showToast,
  } = useAppStore();

  const targetShopId = shopId ?? cartItems[0]?.shop_id ?? '';

  useEffect(() => {
    if (targetShopId) {
      void ensureShopName(targetShopId);
    }
  }, [targetShopId, ensureShopName]);

  const availableItems = useMemo(
    () => cartItems.filter((i) => i.shop_id === targetShopId && i.availability === 'available' && i.product),
    [cartItems, targetShopId]
  );

  const requestedIds = useMemo(
    () =>
      cartItemIds
        ? cartItemIds
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : null,
    [cartItemIds]
  );

  const [selectedItemIds, setSelectedItemIds] = useState<string[] | null>(null);

  const effectiveSelectedIds = useMemo(() => {
    if (selectedItemIds !== null) {
      const availSet = new Set(availableItems.map((i) => i.id));
      return selectedItemIds.filter((id) => availSet.has(id));
    }
    return resolveMobileCheckoutSelection(availableItems, {
      productId: productId ?? null,
      cartItemIds: requestedIds,
    });
  }, [availableItems, productId, requestedIds, selectedItemIds]);

  const items = useMemo(
    () => availableItems.filter((i) => effectiveSelectedIds.includes(i.id)),
    [availableItems, effectiveSelectedIds]
  );

  const toggleCheckoutItem = (itemId: string) => {
    if (payloadLocked) return;
    setSelectedItemIds((prev) => {
      const current = prev ?? effectiveSelectedIds;
      return current.includes(itemId)
        ? current.filter((id) => id !== itemId)
        : [...current, itemId];
    });
  };

  const shopDisplayName =
    shopNamesById[targetShopId] ?? formatMobileShopFallback(targetShopId);

  const [selectedAddrId, setSelectedAddrId] = useState(addresses[0]?.id ?? '');
  const effectiveAddrId = addresses.some((a) => a.id === selectedAddrId)
    ? selectedAddrId
    : (addresses[0]?.id ?? '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('demo_cod');
  const [quoteVersion, setQuoteVersion] = useState(1);
  const [quote, setQuote] = useState<{ digest: string; request: CheckoutConfirmRequest; total: string; expiry: number } | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [attempt, setAttempt] = useState<PendingCheckoutAttempt | null>(null);
  const submittingLockRef = useRef(false);
  const activeRef = useRef(false);


  const [showAddAddr, setShowAddAddr] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newText, setNewText] = useState('');

  useEffect(() => {
    let active = true;
    if (!targetShopId) return undefined;
    loadPendingCheckoutAttempt(SECURE_STORAGE_ADAPTER, checkoutOwnerScope, targetShopId).then(
      (restored) => {
        if (!active) return;
        setAttempt(restored);
      }
    );
    return () => {
      active = false;
    };
  }, [checkoutOwnerScope, targetShopId]);

  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;

    };
  }, []);

  const payloadDigest = useMemo(
    () =>
      createCanonicalCheckoutDigest({
        shopId: targetShopId,
        items,
        addressId: effectiveAddrId,
        paymentMethod,
        quoteVersion,
      }),
    [targetShopId, items, effectiveAddrId, paymentMethod, quoteVersion]
  );

  const totalAmount = items.reduce((s, i) => s + Number(i.product!.price_amount) * i.quantity, 0);
  const isSubmitting = attempt?.state === 'submitting';
  const isProcessingUnknown = attempt?.state === 'processing_unknown';
  const payloadLocked = isSubmitting || isProcessingUnknown;

  const handleSaveAddress = async () => {
    if (payloadLocked) {
      showToast('Hãy hoàn tất hoặc làm mới giao dịch đang chờ trước khi đổi địa chỉ.', 'warning');
      return;
    }
    if (newName.trim().length < 2 || newPhone.trim().length < 9 || newText.trim().length < 6) {
      showToast('Vui lòng nhập đầy đủ tên, SĐT (≥ 9 số) và địa chỉ chi tiết', 'warning');
      return;
    }
    const saved = await addAddress({
      recipient_name: newName.trim(),
      recipient_phone: newPhone.trim(),
      address_text: newText.trim(),
    });
    if (!saved) return;
    setShowAddAddr(false);
    setNewName('');
    setNewPhone('');
    setNewText('');
  };

  const handleRefreshQuote = async () => {
    if (submittingLockRef.current || attempt?.state === 'processing_unknown') return;
    setQuoteVersion(v => v + 1);
    setQuote(null);
    if (targetShopId) await clearPendingCheckoutAttempt(SECURE_STORAGE_ADAPTER, checkoutOwnerScope, targetShopId);
    setAttempt(null);
  };

  useEffect(() => {
    if (!quote) return;
    const timer = setTimeout(() => setQuote(current => current === quote ? null : current), Math.max(0, quote.expiry - Date.now()));
    return () => clearTimeout(timer);
  }, [quote]);

  const liveQuote = quote?.digest === payloadDigest ? quote : null;
  const handleConfirm = async () => {
    if (submittingLockRef.current) return;
    const retry = attempt?.state === 'processing_unknown' ? attempt : null;
    if (retry && !retry.request) {
      showToast('Không tìm thấy nội dung giao dịch cũ. Kiểm tra Đơn hàng trước khi tiếp tục.', 'error');
      return;
    }
    if (!retry && (!targetShopId || !effectiveAddrId || !items.length)) return;
    submittingLockRef.current = true;
    try {
      if (!retry && (!liveQuote || liveQuote.expiry <= Date.now())) {
        setQuoting(true);
        const input = { cart_item_ids: items.map(i => i.id), address_id: effectiveAddrId, payment_method: paymentMethod };
        const result = await mobileApi.quoteCheckout(input);
        if (!activeRef.current) return;
        if (!result.ok) { showToast(result.error.message, 'error'); return; }
        if (result.data.shop_id !== targetShopId) { showToast('Báo giá không khớp cửa hàng.', 'error'); return; }
        setQuote({ request: { ...input, quote_token: result.data.quote_token }, digest: payloadDigest, total: result.data.total_amount, expiry: Date.parse(result.data.expires_at) });
        return;
      }
      const start = beginCheckoutAttempt({
        currentAttempt: attempt, ownerScope: checkoutOwnerScope, shopId: targetShopId,
        payloadDigest: retry?.payloadDigest ?? payloadDigest, quoteVersion, idempotencyFactory: generateIdempotencyKey,
      });
      if (!start.allowed) { showToast(start.message, 'warning'); return; }
      const request = retry?.request ?? liveQuote?.request;
      if (!request) return;
      const submission = { ...start.attempt, request };
      await persistPendingCheckoutAttempt(SECURE_STORAGE_ADAPTER, submission);
      if (!activeRef.current) return;
      setAttempt(submission);
      const result = await mobileApi.confirmCheckout(submission.idempotencyKey, request);
      const next = resolveCheckoutOutcome(submission, result.ok
        ? result.data.state === 'succeeded' && result.data.order_id
          ? { ok: true, status: result.status, orderId: result.data.order_id }
          : { ok: false, status: 202, retryAfterSeconds: result.retryAfterSec }
        : { ok: false, status: result.status, errorCode: result.error.code, errorMessage: result.error.message, retryAfterSeconds: result.retryAfterSec });
      await persistPendingCheckoutAttempt(SECURE_STORAGE_ADAPTER, next);
      if (!activeRef.current) return;
      setAttempt(next);
      if (next.state === 'succeeded' && next.orderId) {
        await reloadCommerce();
        if (!activeRef.current) return;
        await clearPendingCheckoutAttempt(SECURE_STORAGE_ADAPTER, checkoutOwnerScope, targetShopId);
        showToast('Đã tạo đơn hàng.', 'success');
        router.replace({ pathname: '/orders/[id]', params: { id: next.orderId } });
      } else if (next.state === 'failed') {
        setQuote(null);
      }
    } catch {
      if (activeRef.current) showToast('Không thể lưu trạng thái đặt hàng trên thiết bị.', 'error');
    } finally {
      submittingLockRef.current = false;
      if (activeRef.current) setQuoting(false);
    }
  };

  const stateBadgeLabel =
    attempt?.state === 'submitting'
      ? 'Đang gửi'
      : attempt?.state === 'processing_unknown'
      ? 'Chưa rõ / 202'
      : attempt?.state === 'failed'
      ? 'Cần kiểm tra'
      : `Quote #${quoteVersion}`;

  const stateBadgeTone =
    attempt?.state === 'processing_unknown'
      ? 'warning'
      : attempt?.state === 'failed'
      ? 'error'
      : 'success';

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.iconBtn}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Xác nhận đơn hàng</Text>
        <View style={{ width: 44 }} />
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
          {availableItems.length === 0 ? (
            <EmptyStateView
              title="Không có sản phẩm để thanh toán"
              actionLabel="Về Giỏ hàng"
              onAction={() => router.replace('/(tabs)/cart')}
            />
          ) : (
            <>
              <View style={[styles.heroBanner, Shadows.floating]}>
                <View style={styles.heroOrb} />
                <View style={styles.rowBetween}>
                  <StatusBadge label="1 SELLER / 1 ĐƠN" tone="indigo" icon="shield-checkmark" />
                  <StatusBadge label={stateBadgeLabel} tone={stateBadgeTone} />
                </View>
                <Text style={styles.heroShop}>{shopDisplayName}</Text>
                <Text style={styles.heroSub}>
                  Đơn được tạo trên môi trường thử nghiệm (không thu tiền thật). Chỉ các sản phẩm được tick mới được thanh toán.
                </Text>
                {attempt && (
                  <View style={styles.keyChip}>
                    <Ionicons name="shield-outline" size={12} color="#A5B4FC" />
                    <Text style={styles.keyChipText} numberOfLines={1}>
                      Mã bảo vệ chống trùng đơn: {maskIdempotencyKey(attempt.idempotencyKey)}
                    </Text>
                  </View>
                )}
              </View>

              {attempt && (attempt.errorTitle || attempt.state === 'processing_unknown') && (
                <View
                  style={[
                    styles.txBanner,
                    Shadows.card,
                    attempt.state === 'failed' ? styles.txError : styles.txIndigo,
                  ]}
                >
                  <Text style={styles.txTitle}>
                    {attempt.errorTitle ?? 'Giao dịch đang xử lý'}
                  </Text>
                  <Text style={styles.txDetail}>{attempt.errorDetail}</Text>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                    {attempt.failureAction === 'retry_same_key' && (
                      <AppButton
                        title="Thử lại đúng mã cũ"
                        size="sm"
                        variant="dark"
                        onPress={() => {
                          void handleConfirm();
                        }}
                        style={{ flex: 1 }}
                      />
                    )}
                    <AppButton
                      title={attempt.failureAction === 'adjust_cart' ? 'Về giỏ hàng' : 'Làm mới báo giá'}
                      size="sm"
                      variant="outline"
                      onPress={() => {
                        if (attempt.failureAction === 'adjust_cart') {
                          router.replace('/(tabs)/cart');
                        } else {
                          void handleRefreshQuote();
                        }
                      }}
                      style={{ flex: 1 }}
                    />
                  </View>
                </View>
              )}

              {/* Address selection */}
              <View style={[styles.card, Shadows.card]}>
                <View style={styles.rowBetween}>
                  <View style={styles.rowTitle}>
                    <Ionicons name="location-outline" size={17} color={Palette.primary} />
                    <Text style={styles.cardTitle}>Địa chỉ nhận hàng</Text>
                  </View>
                  <TouchableOpacity
                    disabled={payloadLocked}
                    onPress={() => setShowAddAddr((s) => !s)}
                    hitSlop={6}
                    style={{ opacity: payloadLocked ? 0.5 : 1 }}
                  >
                    <Text style={styles.linkText}>{showAddAddr ? 'Đóng' : '+ Thêm mới'}</Text>
                  </TouchableOpacity>
                </View>

                {showAddAddr && (
                  <View style={styles.addAddrBox}>
                    <TextInput
                      placeholder="Tên người nhận"
                      placeholderTextColor={Palette.muted}
                      value={newName}
                      onChangeText={setNewName}
                      style={styles.input}
                    />
                    <TextInput
                      placeholder="Số điện thoại"
                      placeholderTextColor={Palette.muted}
                      value={newPhone}
                      onChangeText={setNewPhone}
                      keyboardType="phone-pad"
                      style={styles.input}
                    />
                    <TextInput
                      placeholder="Địa chỉ chi tiết"
                      placeholderTextColor={Palette.muted}
                      value={newText}
                      onChangeText={setNewText}
                      style={styles.input}
                    />
                    <AppButton title="Lưu địa chỉ" size="sm" onPress={handleSaveAddress} />
                  </View>
                )}

                <View style={{ gap: 8, marginTop: 10 }}>
                  {addresses.map((addr) => {
                    const active = addr.id === effectiveAddrId;
                    return (
                      <TouchableOpacity
                        key={addr.id}
                        disabled={payloadLocked}
                        onPress={() => setSelectedAddrId(addr.id)}
                        style={[styles.addrItem, active && styles.addrItemActive, payloadLocked && { opacity: 0.65 }]}
                      >
                        <Ionicons
                          name={active ? 'checkmark-circle' : 'ellipse-outline'}
                          size={20}
                          color={active ? Palette.primary : Palette.muted}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.addrName}>
                            {addr.recipient_name} · {addr.recipient_phone}
                          </Text>
                          <Text style={styles.addrText}>{addr.address_text}</Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Shop Items */}
              <View style={[styles.card, Shadows.card]}>
                <View style={styles.rowBetween}>
                  <View style={styles.rowTitle}>
                    <Ionicons name="bag-handle-outline" size={17} color={Palette.primary} />
                    <Text style={styles.cardTitle}>
                      Sản phẩm thanh toán ({items.length}/{availableItems.length})
                    </Text>
                  </View>
                  {availableItems.length > items.length && (
                    <Text style={styles.itemQty}>Món chưa chọn giữ lại giỏ</Text>
                  )}
                </View>
                <View style={{ gap: 10, marginTop: 10 }}>
                  {availableItems.map((i) => {
                    const checked = effectiveSelectedIds.includes(i.id);
                    return (
                    <TouchableOpacity
                      key={i.id}
                      disabled={payloadLocked}
                      onPress={() => toggleCheckoutItem(i.id)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked, disabled: payloadLocked }}
                      style={[styles.prodItemRow, !checked && { opacity: 0.52 }]}
                    >
                      <Ionicons
                        name={checked ? 'checkbox' : 'square-outline'}
                        size={21}
                        color={checked ? Palette.primary : Palette.muted}
                      />
                      <ProductVisual
                        productId={i.product_id}
                        categoryId={i.product?.category_id ?? 'cat-01'}
                        thumbnailUrl={i.product?.thumbnail_url}
                        size={44}
                        iconSize={20}
                        borderRadius={Radius.md}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemLine} numberOfLines={1}>
                          {i.product!.name}
                        </Text>
                        <Text style={styles.itemQty}>Số lượng: {i.quantity}</Text>
                      </View>
                      <Text style={styles.itemAmt}>
                        {formatVND(Number(i.product!.price_amount) * i.quantity)}
                      </Text>
                    </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Payment Method */}
              <View style={[styles.card, Shadows.card]}>
                <View style={styles.rowTitle}>
                  <Ionicons name="card-outline" size={17} color={Palette.primary} />
                  <Text style={styles.cardTitle}>Phương thức thanh toán (mô phỏng)</Text>
                </View>
                <View style={{ gap: 8, marginTop: 10 }}>
                  {[
                    { id: 'demo_cod' as const, label: 'Thanh toán khi nhận hàng (COD — mô phỏng)', sub: 'Không thu tiền thật trong môi trường thử nghiệm' },
                    { id: 'demo_paid' as const, label: 'Đánh dấu đã thanh toán (mô phỏng)', sub: 'Không kết nối cổng thanh toán thật' },
                  ].map((pm) => {
                    const active = paymentMethod === pm.id;
                    return (
                      <TouchableOpacity
                        key={pm.id}
                        disabled={payloadLocked}
                        onPress={() => setPaymentMethod(pm.id)}
                        style={[styles.addrItem, active && styles.addrItemActive, payloadLocked && { opacity: 0.65 }]}
                      >
                        <Ionicons
                          name={active ? 'checkmark-circle' : 'ellipse-outline'}
                          size={20}
                          color={active ? Palette.primary : Palette.muted}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.addrName}>{pm.label}</Text>
                          <Text style={styles.addrText}>{pm.sub}</Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>


            </>
          )}
        </ScrollView>

        {(items.length > 0 || isProcessingUnknown) && (
          <View style={[styles.bottomBar, Shadows.floating]}>
            <View style={{ flexShrink: 0 }}>
              <Text style={styles.totalLabel}>{liveQuote ? 'Tổng báo giá' : 'Tổng ước tính'}</Text>
              <Text style={styles.totalVal}>{formatVND(liveQuote?.total ?? totalAmount)}</Text>
            </View>
            <AppButton
              title={
                isSubmitting
                  ? 'Đang gửi...'
                  : isProcessingUnknown
                  ? 'Thử lại giữ mã cũ'
                  : liveQuote ? 'Xác nhận đặt đơn' : 'Lấy báo giá'
              }
              variant="dark"
              loading={isSubmitting || quoting}
              disabled={isSubmitting || quoting || (!isProcessingUnknown && !effectiveAddrId)}
              icon="checkmark-circle-outline"
              onPress={() => void handleConfirm()}
              style={{ flex: 1 }}
            />
          </View>
        )}
      </KeyboardAvoidingView>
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
  heroBanner: {
    backgroundColor: Palette.obsidian,
    borderRadius: Radius.xxl,
    padding: Spacing.xl,
    gap: 8,
    overflow: 'hidden',
  },
  heroOrb: {
    position: 'absolute',
    top: -35,
    right: -25,
    width: 130,
    height: 130,
    borderRadius: 999,
    backgroundColor: 'rgba(99,102,241,0.3)',
  },
  heroShop: { ...Typography.h1, color: Palette.white, marginTop: 2 },
  heroSub: { fontSize: 12, color: '#CBD5E1', lineHeight: 17 },
  keyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: Radius.md,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 2,
  },
  keyChipText: { fontSize: 11, color: '#C7D2FE', fontWeight: '600', flex: 1 },
  txBanner: { borderRadius: Radius.xl, padding: Spacing.lg, borderWidth: 1, gap: 4 },
  txError: { backgroundColor: Palette.roseBg, borderColor: '#FDA4AF' },
  txIndigo: { backgroundColor: Palette.primaryLight, borderColor: '#A5B4FC' },
  txTitle: { fontSize: 13, fontWeight: '800', color: Palette.text },
  txDetail: { fontSize: 12, color: Palette.textSecondary, lineHeight: 17 },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.lg,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  rowTitle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardTitle: { ...Typography.h3, color: Palette.text },
  linkText: { fontSize: 12, fontWeight: '700', color: Palette.primary },
  addAddrBox: { gap: 8, marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: Palette.borderSubtle },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.background,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: Palette.text,
  },
  addrItem: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.background,
  },
  addrItemActive: { borderColor: Palette.primary, backgroundColor: Palette.primaryLight },
  addrName: { fontSize: 13, fontWeight: '700', color: Palette.text },
  addrText: { fontSize: 12, color: Palette.textSecondary, marginTop: 2 },
  prodItemRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemLine: { fontSize: 13, fontWeight: '700', color: Palette.text },
  itemQty: { fontSize: 11, color: Palette.muted, marginTop: 1 },
  itemAmt: { fontSize: 13, fontWeight: '800', color: Palette.primaryDark },
  outcomeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  outcomeChip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surfaceMuted,
  },
  outcomeChipActive: { backgroundColor: Palette.obsidian },
  outcomeText: { fontSize: 11, fontWeight: '700', color: Palette.textSecondary },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Palette.surface,
    borderTopWidth: 1,
    borderTopColor: Palette.borderSubtle,
  },
  totalLabel: { fontSize: 11, color: Palette.muted, fontWeight: '600' },
  totalVal: { fontSize: 19, fontWeight: '900', color: Palette.obsidian },
});
