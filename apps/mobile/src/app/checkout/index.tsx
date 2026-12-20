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
import {
  parseVndInteger,
  resolveCheckoutSelection,
} from '@/lib/commerce/cart-logic';
import {
  beginCheckoutAttempt,
  clearPendingCheckoutAttempt,
  createCanonicalCheckoutDigest,
  isQuoteValidForPayload,
  loadPendingCheckoutAttempt,
  maskIdempotencyKey,
  persistPendingCheckoutAttempt,
  runCheckoutConfirmationLoop,
  type CheckoutConfirmCallResult,
  type CheckoutQuoteSnapshot,
  type KeyValueStorageAdapter,
  type PendingCheckoutAttempt,
} from '@/lib/commerce/checkout-machine';
import { deleteSecureValue, getSecureValue, saveSecureValue } from '@/lib/api/secure-storage';
import { useNoel } from '@/lib/noel/noel-store';

type DemoOutcomeMode =
  | 'succeeded'
  | 'processing_202'
  | 'rate_limited_429'
  | 'timeout_503'
  | 'price_changed'
  | 'cart_changed'
  | 'quote_expired'
  | 'stock_conflict'
  | 'idempotency_conflict'
  | 'key_expired_410';

const SECURE_STORAGE_ADAPTER: KeyValueStorageAdapter = {
  save: saveSecureValue,
  get: getSecureValue,
  remove: deleteSecureValue,
};

const QUOTE_TTL_MS = 5 * 60 * 1000;

export default function CheckoutScreen() {
  const { palette } = useNoel();
  const { items: itemsParam } = useLocalSearchParams<{ items?: string }>();
  const {
    cartItems,
    selectedCartItemIds,
    addresses,
    addAddress,
    checkoutOwnerScope,
    placeSellerCheckout,
    showToast,
  } = useAppStore();

  const requestedItemIds = useMemo(() => {
    if (typeof itemsParam === 'string' && itemsParam.trim().length > 0) {
      return itemsParam
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
    return selectedCartItemIds;
  }, [itemsParam, selectedCartItemIds]);

  const selection = useMemo(
    () =>
      resolveCheckoutSelection({
        cartItems,
        selectedCartItemIds: requestedItemIds,
      }),
    [cartItems, requestedItemIds]
  );

  const targetShopId = selection.ok && selection.shopId ? selection.shopId : '';
  const shop = MOCK_SHOPS.find((s) => s.id === targetShopId);
  const items = useMemo(
    () => (selection.ok ? selection.validItems : []),
    [selection]
  );
  const selectedIds = useMemo(
    () => (selection.ok ? selection.validItems.map((i) => i.id) : []),
    [selection]
  );

  const [selectedAddrId, setSelectedAddrId] = useState(addresses[0]?.id ?? '');
  const effectiveAddrId = addresses.some((a) => a.id === selectedAddrId)
    ? selectedAddrId
    : (addresses[0]?.id ?? '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('demo_cod');
  const [quoteVersion, setQuoteVersion] = useState(1);
  const [quoteSnapshot, setQuoteSnapshot] = useState<CheckoutQuoteSnapshot | null>(null);
  const [demoOutcome, setDemoOutcome] = useState<DemoOutcomeMode>('succeeded');
  const [attempt, setAttempt] = useState<PendingCheckoutAttempt | null>(null);
  const [retryingCountdownSec, setRetryingCountdownSec] = useState<number | null>(null);

  const submittingLockRef = useRef(false);
  const cancelledRef = useRef(false);
  const ownerScopeRef = useRef(checkoutOwnerScope);
  const activeTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  const [showAddAddr, setShowAddAddr] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newText, setNewText] = useState('');

  useEffect(() => {
    ownerScopeRef.current = checkoutOwnerScope;
  }, [checkoutOwnerScope]);

  useEffect(() => {
    cancelledRef.current = false;
    const timers = activeTimersRef.current;
    return () => {
      cancelledRef.current = true;
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  }, []);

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

  const totalAmount = useMemo(
    () => items.reduce((s, i) => s + parseVndInteger(i.product?.price_amount) * i.quantity, 0),
    [items]
  );

  const quoteValid =
    quoteSnapshot !== null && quoteSnapshot.payloadDigest === payloadDigest;

  const isSubmitting = attempt?.state === 'submitting';
  const isProcessingUnknown = attempt?.state === 'processing_unknown';
  const payloadLocked = isSubmitting || isProcessingUnknown;

  const cancellableSleep = (ms: number) =>
    new Promise<void>((resolve) => {
      setRetryingCountdownSec(Math.ceil(ms / 1000));
      const timer = setTimeout(() => {
        activeTimersRef.current.delete(timer);
        setRetryingCountdownSec(null);
        resolve();
      }, ms);
      activeTimersRef.current.add(timer);
    });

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

  const handleGenerateQuote = () => {
    if (!selection.ok || items.length === 0) {
      showToast('Không có sản phẩm hợp lệ để lấy báo giá', 'warning');
      return;
    }
    if (!effectiveAddrId) {
      showToast('Vui lòng chọn hoặc thêm địa chỉ giao hàng trước khi lấy báo giá', 'warning');
      return;
    }
    const nextQuote: CheckoutQuoteSnapshot = {
      shopId: targetShopId,
      cartItemIds: selectedIds,
      addressId: effectiveAddrId,
      paymentMethod,
      items: items.map((i) => ({
        cart_item_id: i.id,
        product_name: i.product!.name,
        quantity: i.quantity,
        unit_price: i.product!.price_amount,
      })),
      totalAmount: String(totalAmount),
      currency: 'VND',
      quoteToken: `qt_demo_${Date.now()}_${quoteVersion}`,
      expiresAtIso: new Date(Date.now() + QUOTE_TTL_MS).toISOString(),
      payloadDigest,
    };
    setQuoteSnapshot(nextQuote);
    showToast(`Đã chốt báo giá #${quoteVersion} (${items.length} sản phẩm, hiệu lực 5 phút)`, 'success');
  };

  const handleRefreshQuote = async () => {
    activeTimersRef.current.forEach((t) => clearTimeout(t));
    activeTimersRef.current.clear();
    submittingLockRef.current = false;
    setRetryingCountdownSec(null);
    setQuoteVersion((v) => v + 1);
    setQuoteSnapshot(null);
    setDemoOutcome('succeeded');
    if (targetShopId) {
      await clearPendingCheckoutAttempt(SECURE_STORAGE_ADAPTER, checkoutOwnerScope, targetShopId);
    }
    setAttempt(null);
    showToast('Đã làm mới phiên báo giá — bấm "Lấy báo giá" để chốt giá mới', 'info');
  };

  const handleConfirm = async () => {
    if (!selection.ok || items.length === 0) {
      showToast('Không có sản phẩm hợp lệ để đặt đơn', 'warning');
      return;
    }
    if (!effectiveAddrId) {
      showToast('Vui lòng chọn địa chỉ nhận hàng', 'warning');
      return;
    }
    if (!isQuoteValidForPayload(quoteSnapshot, payloadDigest, Date.now())) {
      showToast('Báo giá chưa tạo hoặc đã hết hạn/thay đổi — vui lòng bấm Lấy báo giá trước.', 'warning');
      return;
    }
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
    const expectedScope = checkoutOwnerScope;
    setAttempt(start.attempt);
    await persistPendingCheckoutAttempt(SECURE_STORAGE_ADAPTER, start.attempt);

    const activeMode = demoOutcome;

    const confirmCall = async (
      idempotencyKey: string,
      retryIndex: number
    ): Promise<CheckoutConfirmCallResult> => {
      if (activeMode === 'quote_expired') {
        return { ok: false, status: 409, errorCode: 'QUOTE_EXPIRED' };
      }
      if (activeMode === 'price_changed') {
        return { ok: false, status: 409, errorCode: 'PRICE_CHANGED' };
      }
      if (activeMode === 'cart_changed') {
        return { ok: false, status: 409, errorCode: 'CART_CHANGED' };
      }
      if (activeMode === 'stock_conflict') {
        return { ok: false, status: 409, errorCode: 'INSUFFICIENT_STOCK' };
      }
      if (activeMode === 'idempotency_conflict') {
        return { ok: false, status: 409, errorCode: 'IDEMPOTENCY_CONFLICT' };
      }
      if (activeMode === 'key_expired_410') {
        return { ok: false, status: 410, errorCode: 'IDEMPOTENCY_KEY_EXPIRED' };
      }
      if (activeMode === 'timeout_503') {
        return {
          ok: false,
          status: 503,
          errorCode: 'CHECKOUT_OUTCOME_UNKNOWN',
          retryAfterSec: 2,
        };
      }
      if (activeMode === 'rate_limited_429' && retryIndex === 0) {
        return {
          ok: false,
          status: 429,
          errorCode: 'RATE_LIMITED',
          retryAfterSec: 2,
        };
      }
      if (activeMode === 'processing_202' && retryIndex === 0) {
        return {
          ok: true,
          status: 202,
          state: 'processing',
          errorCode: 'PROCESSING',
          retryAfterSec: 2,
        };
      }

      const res = placeSellerCheckout({
        shopId: targetShopId,
        selectedCartItemIds: selectedIds,
        addressId: effectiveAddrId,
        paymentMethod,
        idempotencyKey,
      });
      if (!res.ok || !res.orderId) {
        return {
          ok: false,
          status: 409,
          errorCode: 'INSUFFICIENT_STOCK',
          errorMessage: res.error,
        };
      }
      return {
        ok: true,
        status: 200,
        state: 'succeeded',
        orderId: res.orderId,
      };
    };

    // For timeout_503 QA simulation, cap automatic retries to 0 so user can inspect 503 state & manually tap retry_same_key
    const maxAutoRetries = activeMode === 'timeout_503' ? 0 : 3;

    const loopResult = await runCheckoutConfirmationLoop({
      attempt: start.attempt,
      expectedOwnerScope: expectedScope,
      getCurrentOwnerScope: () => ownerScopeRef.current,
      confirmCall,
      sleep: cancellableSleep,
      maxAutoRetries,
      isCancelled: () => cancelledRef.current,
      onAttemptUpdate: (next) => {
        if (!cancelledRef.current && ownerScopeRef.current === expectedScope) {
          setAttempt(next);
          void persistPendingCheckoutAttempt(SECURE_STORAGE_ADAPTER, next);
        }
      },
    });

    submittingLockRef.current = false;

    if (loopResult.abortedOrAccountChanged) {
      return;
    }

    const finalAttempt = loopResult.finalAttempt;
    setAttempt(finalAttempt);

    if (finalAttempt.state === 'succeeded' && finalAttempt.orderId) {
      await clearPendingCheckoutAttempt(SECURE_STORAGE_ADAPTER, expectedScope, targetShopId);
      showToast(
        loopResult.waitedDelaysMs.length > 0
          ? `Đã hoàn tất đối soát đúng Retry-After (${loopResult.waitedDelaysMs.join('ms, ')}ms) · giữ nguyên khóa!`
          : 'Đã tạo đơn hàng Demo thành công!',
        'success'
      );
      router.replace(`/orders/${finalAttempt.orderId}`);
      return;
    }

    await persistPendingCheckoutAttempt(SECURE_STORAGE_ADAPTER, finalAttempt);
    if (finalAttempt.errorTitle) {
      showToast(finalAttempt.errorTitle, finalAttempt.state === 'failed' ? 'error' : 'warning');
    }
  };

  const stateBadgeLabel =
    attempt?.state === 'submitting'
      ? 'Đang gửi'
      : attempt?.state === 'processing_unknown'
      ? retryingCountdownSec
        ? `Chờ ${retryingCountdownSec}s`
        : 'Chưa rõ / 202'
      : attempt?.state === 'failed'
      ? 'Cần kiểm tra'
      : quoteValid
      ? `Đã chốt Quote #${quoteVersion}`
      : `Chưa chốt Quote #${quoteVersion}`;

  const stateBadgeTone =
    attempt?.state === 'processing_unknown'
      ? 'warning'
      : attempt?.state === 'failed'
      ? 'error'
      : quoteValid
      ? 'success'
      : 'indigo';

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.page }]} edges={['top', 'bottom']}>
      <View style={[styles.topBar, { backgroundColor: palette.page, borderBottomColor: palette.line }]}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.iconBtn}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <Ionicons name="arrow-back" size={20} color={palette.ink} />
        </TouchableOpacity>
        <Text style={[styles.topTitle, { color: palette.ink }]}>Xác nhận đơn hàng</Text>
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
          {!selection.ok ? (
            <EmptyStateView
              icon="cart-outline"
              title="Chưa có sản phẩm hợp lệ để thanh toán"
              description={selection.errorMessage ?? 'Vui lòng chọn sản phẩm hợp lệ trong giỏ hàng.'}
              actionLabel="Về Giỏ hàng chọn sản phẩm"
              onAction={() => router.replace('/(tabs)/cart')}
            />
          ) : (
            <>
              <View style={[styles.heroBanner, Shadows.floating, { backgroundColor: palette.heroSurface }]}>
                <View style={styles.heroOrb} />
                <View style={styles.rowBetween}>
                  <StatusBadge label="1 SELLER / ĐÚNG MÓN ĐÃ CHỌN" tone="indigo" icon="shield-checkmark" />
                  <StatusBadge label={stateBadgeLabel} tone={stateBadgeTone} />
                </View>
                <Text style={styles.heroShop}>{shop?.name ?? targetShopId}</Text>
                <Text style={styles.heroSub}>
                  Chỉ thanh toán {items.length} sản phẩm đã chọn — các món khác trong giỏ (kể cả cùng cửa hàng) vẫn được giữ nguyên.
                </Text>
                <View style={styles.keyChip}>
                  <Ionicons name="shield-outline" size={12} color="#A5B4FC" />
                  <Text style={styles.keyChipText} numberOfLines={1}>
                    Phiên bảo vệ: {attempt ? maskIdempotencyKey(attempt.idempotencyKey) : 'Khởi tạo khi xác nhận đặt đơn'}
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
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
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
                    {attempt.failureAction === 'check_orders' && (
                      <AppButton
                        title="Mở lịch sử đơn"
                        size="sm"
                        variant="dark"
                        icon="receipt-outline"
                        onPress={() => router.push('/orders')}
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

              {/* Step 1: Address selection */}
              <View style={[styles.card, Shadows.card]}>
                <View style={styles.rowBetween}>
                  <View style={styles.rowTitle}>
                    <Ionicons name="location-outline" size={17} color={Palette.primary} />
                    <Text style={styles.cardTitle}>1. Địa chỉ nhận hàng</Text>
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

              {/* Step 2: Selected Items */}
              <View style={[styles.card, Shadows.card]}>
                <View style={styles.rowTitle}>
                  <Ionicons name="bag-handle-outline" size={17} color={Palette.primary} />
                  <Text style={styles.cardTitle}>2. Sản phẩm đã chọn ({items.length})</Text>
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
                        <Text style={styles.itemQty}>
                          Đơn giá: {formatVND(i.product!.price_amount)} · SL: {i.quantity}
                        </Text>
                      </View>
                      <Text style={styles.itemAmt}>
                        {formatVND(parseVndInteger(i.product!.price_amount) * i.quantity)}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>

              {/* Step 3: Payment & Quote Snapshot */}
              <View style={[styles.card, Shadows.card]}>
                <View style={styles.rowTitle}>
                  <Ionicons name="card-outline" size={17} color={Palette.primary} />
                  <Text style={styles.cardTitle}>3. Thanh toán &amp; Báo giá (Quote)</Text>
                </View>
                <View style={{ gap: 8, marginTop: 10 }}>
                  {[
                    { id: 'demo_cod' as const, label: 'Thanh toán khi nhận hàng (Demo COD)', sub: 'Không phát sinh giao dịch thật' },
                    { id: 'demo_paid' as const, label: 'Thanh toán trước giả lập (Demo Paid)', sub: 'Trạng thái đã thanh toán (Demo)' },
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

                <View style={[styles.quoteBox, quoteValid ? styles.quoteBoxReady : styles.quoteBoxStale]}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.quoteTitle}>
                      {quoteValid
                        ? `Báo giá #${quoteVersion} đã sẵn sàng`
                        : 'Cần chốt báo giá trước khi đặt đơn'}
                    </Text>
                    <StatusBadge
                      label={quoteValid ? 'Hiệu lực 5 phút' : 'Chưa chốt'}
                      tone={quoteValid ? 'success' : 'warning'}
                    />
                  </View>
                  <Text style={styles.quoteSub}>
                    {quoteValid
                      ? `Tổng chốt (Demo): ${formatVND(quoteSnapshot.totalAmount)} cho ${quoteSnapshot.items.length} sản phẩm. Đổi địa chỉ hoặc phương thức thanh toán sẽ tự hủy báo giá cũ.`
                      : 'Hệ thống chốt giá từng dòng sản phẩm (POST /checkout/quote) trước khi mở nút Xác nhận đặt đơn.'}
                  </Text>
                  <AppButton
                    title={quoteValid ? 'Cập nhật lại báo giá' : 'Lấy báo giá (Quote)'}
                    size="sm"
                    variant={quoteValid ? 'outline' : 'primary'}
                    disabled={payloadLocked}
                    icon="document-text-outline"
                    onPress={handleGenerateQuote}
                    style={{ marginTop: 8 }}
                  />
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
                      { id: 'succeeded', label: '200 Thành công' },
                      { id: 'processing_202', label: '202 Retry-After (2s)' },
                      { id: 'rate_limited_429', label: '429 Rate Limit' },
                      { id: 'timeout_503', label: '503 Unknown' },
                      { id: 'price_changed', label: '409 PRICE_CHANGED' },
                      { id: 'cart_changed', label: '409 CART_CHANGED' },
                      { id: 'quote_expired', label: '409 QUOTE_EXPIRED' },
                      { id: 'stock_conflict', label: '409 STOCK' },
                      { id: 'idempotency_conflict', label: '409 KEY_CONFLICT' },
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

        {selection.ok && items.length > 0 && (
          <View style={[styles.bottomBar, Shadows.floating]}>
            <View style={{ flexShrink: 0 }}>
              <Text style={styles.totalLabel}>
                {quoteValid ? 'Tổng đã chốt (Demo)' : 'Tổng tạm tính (Demo)'}
              </Text>
              <Text style={styles.totalVal}>{formatVND(totalAmount)}</Text>
            </View>
            {!quoteValid ? (
              <AppButton
                title="Lấy báo giá"
                variant="primary"
                icon="document-text-outline"
                disabled={payloadLocked}
                onPress={handleGenerateQuote}
                style={{ flex: 1 }}
              />
            ) : (
              <AppButton
                title={
                  isSubmitting
                    ? 'Đang gửi...'
                    : retryingCountdownSec
                    ? `Đang đối soát (${retryingCountdownSec}s)...`
                    : isProcessingUnknown
                    ? 'Thử lại giữ mã cũ'
                    : 'Xác nhận đặt đơn'
                }
                variant="dark"
                loading={isSubmitting || retryingCountdownSec !== null}
                disabled={isSubmitting || retryingCountdownSec !== null}
                icon="checkmark-circle-outline"
                onPress={() => void handleConfirm()}
                style={{ flex: 1 }}
              />
            )}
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
  content: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: 32,
    width: '100%',
    maxWidth: 880,
    alignSelf: 'center',
  },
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
  quoteBox: {
    marginTop: 12,
    borderRadius: Radius.lg,
    padding: 12,
    borderWidth: 1,
    gap: 4,
  },
  quoteBoxReady: {
    backgroundColor: Palette.emeraldBg,
    borderColor: '#A7F3D0',
  },
  quoteBoxStale: {
    backgroundColor: Palette.warningBg,
    borderColor: '#FCD34D',
  },
  quoteTitle: { fontSize: 12, fontWeight: '800', color: Palette.text, flex: 1 },
  quoteSub: { fontSize: 11, color: Palette.textSecondary, lineHeight: 16 },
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
    width: '100%',
    maxWidth: 880,
    alignSelf: 'center',
  },
  totalLabel: { fontSize: 11, color: Palette.muted, fontWeight: '600' },
  totalVal: { fontSize: 19, fontWeight: '900', color: Palette.obsidian },
});
