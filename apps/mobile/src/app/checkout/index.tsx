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
import { MOCK_SHOPS } from '@/lib/mocks/catalog';
import { useAppStore } from '@/features/store/app-store';
import type { PaymentMethod } from '@/lib/types';
import { formatVND, generateIdempotencyKey } from '@/lib/utils';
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

type DemoOutcomeMode =
  | 'succeeded'
  | 'processing_202'
  | 'timeout_503'
  | 'price_changed'
  | 'quote_expired'
  | 'stock_conflict'
  | 'key_expired_410';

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
  const { shopId } = useLocalSearchParams<{ shopId?: string }>();
  const {
    cartItems,
    addresses,
    addAddress,
    checkoutOwnerScope,
    placeSellerCheckout,
    showToast,
  } = useAppStore();

  const targetShopId = shopId ?? cartItems[0]?.shop_id ?? '';
  const shop = MOCK_SHOPS.find((s) => s.id === targetShopId);
  const items = useMemo(
    () => cartItems.filter((i) => i.shop_id === targetShopId && i.product),
    [cartItems, targetShopId]
  );

  const [selectedAddrId, setSelectedAddrId] = useState(addresses[0]?.id ?? '');
  const effectiveAddrId = addresses.some((a) => a.id === selectedAddrId)
    ? selectedAddrId
    : (addresses[0]?.id ?? '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('demo_cod');
  const [quoteVersion, setQuoteVersion] = useState(1);
  const [demoOutcome, setDemoOutcome] = useState<DemoOutcomeMode>('succeeded');
  const [attempt, setAttempt] = useState<PendingCheckoutAttempt | null>(null);
  const submittingLockRef = useRef(false);
  const activeRef = useRef(false);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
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

  const handleSaveAddress = () => {
    if (payloadLocked) {
      showToast('Hãy hoàn tất hoặc làm mới giao dịch đang chờ trước khi đổi địa chỉ.', 'warning');
      return;
    }
    if (newName.trim().length < 2 || newPhone.trim().length < 9 || newText.trim().length < 6) {
      showToast('Vui lòng nhập đầy đủ tên, SĐT (≥ 9 số) và địa chỉ chi tiết', 'warning');
      return;
    }
    addAddress({
      recipient_name: newName.trim(),
      recipient_phone: newPhone.trim(),
      address_text: newText.trim(),
    });
    setShowAddAddr(false);
    setNewName('');
    setNewPhone('');
    setNewText('');
  };

  const handleRefreshQuote = async () => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    submittingLockRef.current = false;
    setQuoteVersion((v) => v + 1);
    setDemoOutcome('succeeded');
    if (targetShopId) {
      await clearPendingCheckoutAttempt(SECURE_STORAGE_ADAPTER, checkoutOwnerScope, targetShopId);
    }
    setAttempt(null);
    showToast('Đã làm mới báo giá và mã giao dịch (Demo)', 'info');
  };

  const handleConfirm = async () => {
    if (submittingLockRef.current) {
      showToast('Đang xử lý đơn hàng, vui lòng chờ...', 'warning');
      return;
    }

    const start = beginCheckoutAttempt({
      currentAttempt: attempt,
      ownerScope: checkoutOwnerScope,
      shopId: targetShopId,
      payloadDigest,
      quoteVersion,
      idempotencyFactory: generateIdempotencyKey,
    });

    if (!start.allowed) {
      showToast(start.message, 'warning');
      return;
    }

    submittingLockRef.current = true;
    setAttempt(start.attempt);
    try {
      await persistPendingCheckoutAttempt(SECURE_STORAGE_ADAPTER, start.attempt);
    } catch {
      setAttempt(null);
      submittingLockRef.current = false;
      showToast('Không thể lưu trạng thái đặt hàng trên thiết bị.', 'error');
      return;
    }
    if (!activeRef.current) return;

    if (demoOutcome === 'quote_expired' || demoOutcome === 'price_changed' || demoOutcome === 'stock_conflict' || demoOutcome === 'key_expired_410') {
      const outcomeMap = {
        quote_expired: { ok: false, status: 409, errorCode: 'QUOTE_EXPIRED' },
        price_changed: { ok: false, status: 409, errorCode: 'PRICE_CHANGED' },
        stock_conflict: { ok: false, status: 409, errorCode: 'INSUFFICIENT_STOCK' },
        key_expired_410: { ok: false, status: 410, errorCode: 'IDEMPOTENCY_KEY_EXPIRED' },
      }[demoOutcome];
      const next = resolveCheckoutOutcome(start.attempt, outcomeMap);
      setAttempt(next);
      await persistPendingCheckoutAttempt(SECURE_STORAGE_ADAPTER, next);
      submittingLockRef.current = false;
      return;
    }

    if (demoOutcome === 'timeout_503') {
      const next = resolveCheckoutOutcome(start.attempt, {
        ok: false,
        status: 503,
        errorCode: 'CHECKOUT_OUTCOME_UNKNOWN',
        retryAfterSeconds: 3,
      });
      setAttempt(next);
      await persistPendingCheckoutAttempt(SECURE_STORAGE_ADAPTER, next);
      submittingLockRef.current = false;
      showToast('Chuyển trạng thái Chưa rõ kết quả (503) — giữ nguyên mã khi thử lại', 'warning');
      return;
    }

    if (demoOutcome === 'processing_202') {
      const waiting = resolveCheckoutOutcome(start.attempt, {
        ok: false,
        status: 202,
        errorCode: 'PROCESSING',
        retryAfterSeconds: 2,
      });
      setAttempt(waiting);
      await persistPendingCheckoutAttempt(SECURE_STORAGE_ADAPTER, waiting);
      submittingLockRef.current = false;

      retryTimerRef.current = setTimeout(async () => {
        if (!activeRef.current) return;
        const res = placeSellerCheckout({
          shopId: targetShopId,
          addressId: effectiveAddrId,
          paymentMethod,
          idempotencyKey: waiting.idempotencyKey,
        });
        if (res.ok && res.orderId) {
          const done = resolveCheckoutOutcome(waiting, {
            ok: true,
            status: 201,
            orderId: res.orderId,
          });
          setAttempt(done);
          await clearPendingCheckoutAttempt(SECURE_STORAGE_ADAPTER, checkoutOwnerScope, targetShopId);
          showToast('Giao dịch 202 hoàn tất sau retry giữ nguyên Idempotency-Key!', 'success');
          router.replace(`/orders/${res.orderId}`);
        } else {
          const fail = resolveCheckoutOutcome(waiting, {
            ok: false,
            status: 409,
            errorCode: 'INSUFFICIENT_STOCK',
            errorMessage: res.error,
          });
          setAttempt(fail);
        }
      }, 1500);
      return;
    }

    const res = placeSellerCheckout({
      shopId: targetShopId,
      addressId: effectiveAddrId,
      paymentMethod,
      idempotencyKey: start.attempt.idempotencyKey,
    });
    if (!res.ok || !res.orderId) {
      const fail = resolveCheckoutOutcome(start.attempt, {
        ok: false,
        status: 409,
        errorCode: 'INSUFFICIENT_STOCK',
        errorMessage: res.error,
      });
      setAttempt(fail);
      await persistPendingCheckoutAttempt(SECURE_STORAGE_ADAPTER, fail);
      submittingLockRef.current = false;
      showToast(res.error ?? 'Không thể đặt hàng', 'error');
      return;
    }

    const done = resolveCheckoutOutcome(start.attempt, {
      ok: true,
      status: 201,
      orderId: res.orderId,
    });
    setAttempt(done);
    await clearPendingCheckoutAttempt(SECURE_STORAGE_ADAPTER, checkoutOwnerScope, targetShopId);
    submittingLockRef.current = false;
    showToast('Đã tạo đơn hàng Demo thành công!', 'success');
    router.replace(`/orders/${res.orderId}`);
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
          {items.length === 0 ? (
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
                <Text style={styles.heroShop}>{shop?.name ?? targetShopId}</Text>
                <Text style={styles.heroSub}>
                  Chế độ Demo (mô phỏng API v1.0) — không phát sinh giao dịch tiền thật.
                </Text>
                <View style={styles.keyChip}>
                  <Ionicons name="shield-outline" size={12} color="#A5B4FC" />
                  <Text style={styles.keyChipText} numberOfLines={1}>
                    Phiên bảo vệ: {attempt ? maskIdempotencyKey(attempt.idempotencyKey) : 'Khởi tạo khi bấm đặt đơn'}
                  </Text>
                </View>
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
                          setDemoOutcome('succeeded');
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
                <View style={styles.rowTitle}>
                  <Ionicons name="bag-handle-outline" size={17} color={Palette.primary} />
                  <Text style={styles.cardTitle}>Sản phẩm thanh toán ({items.length})</Text>
                </View>
                <View style={{ gap: 10, marginTop: 10 }}>
                  {items.map((i) => (
                    <View key={i.id} style={styles.prodItemRow}>
                      <ProductVisual
                        productId={i.product_id}
                        categoryId={i.product?.category_id ?? 'cat-01'}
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
                    </View>
                  ))}
                </View>
              </View>

              {/* Payment Method */}
              <View style={[styles.card, Shadows.card]}>
                <View style={styles.rowTitle}>
                  <Ionicons name="card-outline" size={17} color={Palette.primary} />
                  <Text style={styles.cardTitle}>Phương thức thanh toán (Demo)</Text>
                </View>
                <View style={{ gap: 8, marginTop: 10 }}>
                  {[
                    { id: 'demo_cod' as const, label: 'Thanh toán khi nhận hàng (Demo COD)', sub: 'Không cần thẻ' },
                    { id: 'demo_paid' as const, label: 'Thanh toán trước giả lập (Demo Paid)', sub: 'Trạng thái đã thanh toán' },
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

              {/* Demo API Contract Simulator */}
              <View style={[styles.card, Shadows.card]}>
                <View style={styles.rowTitle}>
                  <Ionicons name="flask-outline" size={17} color={Palette.primary} />
                  <Text style={styles.cardTitle}>Mô phỏng phản hồi API v1.0 (QA)</Text>
                </View>
                <View style={styles.outcomeRow}>
                  {(
                    [
                      { id: 'succeeded', label: '201 Thành công' },
                      { id: 'processing_202', label: '202 Retry-After' },
                      { id: 'timeout_503', label: '503 Outcome Unknown' },
                      { id: 'price_changed', label: '409 PRICE_CHANGED' },
                      { id: 'quote_expired', label: '409 QUOTE_EXPIRED' },
                      { id: 'stock_conflict', label: '409 STOCK' },
                      { id: 'key_expired_410', label: '410 KEY_EXPIRED' },
                    ] as const
                  ).map((opt) => (
                    <TouchableOpacity
                      key={opt.id}
                      onPress={() => setDemoOutcome(opt.id)}
                      style={[
                        styles.outcomeChip,
                        demoOutcome === opt.id && styles.outcomeChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.outcomeText,
                          demoOutcome === opt.id && { color: Palette.white },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </>
          )}
        </ScrollView>

        {items.length > 0 && (
          <View style={[styles.bottomBar, Shadows.floating]}>
            <View style={{ flexShrink: 0 }}>
              <Text style={styles.totalLabel}>Tổng ước tính (Demo)</Text>
              <Text style={styles.totalVal}>{formatVND(totalAmount)}</Text>
            </View>
            <AppButton
              title={
                isSubmitting
                  ? 'Đang gửi...'
                  : isProcessingUnknown
                  ? 'Thử lại giữ mã cũ'
                  : 'Xác nhận đặt đơn'
              }
              variant="dark"
              loading={isSubmitting}
              disabled={isSubmitting}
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
