import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography } from '@/theme/tokens';
import { MOCK_SHOPS } from '@/lib/mocks/catalog';
import { useAppStore } from '@/features/store/app-store';
import type { PaymentMethod } from '@/lib/types';
import { formatVND, generateIdempotencyKey } from '@/lib/utils';
import { AppButton, EmptyStateView, StatusBadge } from '@/components/ui/MobileUI';

type DemoOutcomeMode =
  | 'succeeded'
  | 'processing_202'
  | 'quote_expired'
  | 'stock_conflict';

export default function CheckoutScreen() {
  const { shopId } = useLocalSearchParams<{ shopId?: string }>();
  const { cartItems, addresses, addAddress, placeSellerCheckout, showToast } = useAppStore();

  const targetShopId = shopId ?? cartItems[0]?.shop_id ?? '';
  const shop = MOCK_SHOPS.find((s) => s.id === targetShopId);
  const items = useMemo(
    () => cartItems.filter((i) => i.shop_id === targetShopId && i.product),
    [cartItems, targetShopId]
  );

  const [selectedAddrId, setSelectedAddrId] = useState(addresses[0]?.id ?? '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('demo_cod');
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateIdempotencyKey());
  const [quoteVersion, setQuoteVersion] = useState(1);

  const [demoOutcome, setDemoOutcome] = useState<DemoOutcomeMode>('succeeded');
  const [txBanner, setTxBanner] = useState<{
    tone: 'warning' | 'error' | 'indigo';
    title: string;
    detail: string;
  } | null>(null);
  const [retrying, setRetrying] = useState(false);

  const [showAddAddr, setShowAddAddr] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newText, setNewText] = useState('');

  const totalAmount = items.reduce((s, i) => s + Number(i.product!.price_amount) * i.quantity, 0);

  const handleSaveAddress = () => {
    if (!newName.trim() || !newPhone.trim() || !newText.trim()) {
      showToast('Vui lòng nhập đầy đủ thông tin địa chỉ', 'warning');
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

  const handleConfirm = () => {
    setTxBanner(null);

    if (demoOutcome === 'quote_expired') {
      setTxBanner({
        tone: 'error',
        title: 'QUOTE_EXPIRED — Báo giá đã hết hạn',
        detail: 'Báo giá checkout hết hạn (5 phút). Hãy bấm "Lấy báo giá mới" trước khi xác nhận lại.',
      });
      return;
    }

    if (demoOutcome === 'stock_conflict') {
      setTxBanner({
        tone: 'error',
        title: 'INSUFFICIENT_STOCK — Thay đổi tồn kho',
        detail: 'Số lượng tồn kho trên Backend không còn đủ. Vui lòng kiểm tra lại giỏ hàng.',
      });
      return;
    }

    if (demoOutcome === 'processing_202') {
      setRetrying(true);
      setTxBanner({
        tone: 'indigo',
        title: '202 Processing — Đang xử lý giao dịch',
        detail: `Giữ nguyên Idempotency-Key (${idempotencyKey.slice(0, 12)}…) và thử lại sau Retry-After = 2s để tránh tạo trùng đơn.`,
      });
      setTimeout(() => {
        setRetrying(false);
        const res = placeSellerCheckout({
          shopId: targetShopId,
          addressId: selectedAddrId,
          paymentMethod,
          idempotencyKey,
        });
        if (res.ok && res.orderId) {
          showToast('Giao dịch 202 hoàn tất sau retry cùng Idempotency-Key!', 'success');
          router.replace(`/orders/${res.orderId}`);
        }
      }, 1500);
      return;
    }

    const res = placeSellerCheckout({
      shopId: targetShopId,
      addressId: selectedAddrId,
      paymentMethod,
      idempotencyKey,
    });
    if (!res.ok || !res.orderId) {
      showToast(res.error ?? 'Không thể đặt hàng', 'error');
      return;
    }
    showToast('Đã tạo đơn hàng Demo thành công!', 'success');
    router.replace(`/orders/${res.orderId}`);
  };

  const handleRefreshQuote = () => {
    setQuoteVersion((v) => v + 1);
    setIdempotencyKey(generateIdempotencyKey());
    setDemoOutcome('succeeded');
    setTxBanner(null);
    showToast('Đã làm mới báo giá và Idempotency-Key (Demo)', 'info');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Thanh toán (1 Seller)</Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {items.length === 0 ? (
          <EmptyStateView
            title="Không có sản phẩm để thanh toán"
            actionLabel="Về Giỏ hàng"
            onAction={() => router.replace('/(tabs)/cart')}
          />
        ) : (
          <>
            <View style={styles.noticeBox}>
              <Text style={styles.noticeTitle}>Chế độ Demo — Không giao dịch tiền thật</Text>
              <Text style={styles.noticeSub}>
                Trong Real Mode, giá cuối cùng, tồn kho và phí giao hàng do Backend xác nhận qua POST /checkout/quote (Quote #{quoteVersion}) với Idempotency-Key.
              </Text>
            </View>

            {txBanner && (
              <View
                style={[
                  styles.txBanner,
                  txBanner.tone === 'error' ? styles.txError : styles.txIndigo,
                ]}
              >
                <Text style={styles.txTitle}>{txBanner.title}</Text>
                <Text style={styles.txDetail}>{txBanner.detail}</Text>
                {demoOutcome === 'quote_expired' && (
                  <AppButton
                    title="Lấy báo giá mới (Quote Refresh)"
                    size="sm"
                    onPress={handleRefreshQuote}
                    style={{ marginTop: 6 }}
                  />
                )}
              </View>
            )}

            {/* Address selection */}
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>Địa chỉ nhận hàng</Text>
                <TouchableOpacity onPress={() => setShowAddAddr((s) => !s)}>
                  <Text style={styles.linkText}>{showAddAddr ? 'Đóng' : '+ Thêm địa chỉ'}</Text>
                </TouchableOpacity>
              </View>

              {showAddAddr && (
                <View style={styles.addAddrBox}>
                  <TextInput
                    placeholder="Tên người nhận"
                    value={newName}
                    onChangeText={setNewName}
                    style={styles.input}
                  />
                  <TextInput
                    placeholder="Số điện thoại"
                    value={newPhone}
                    onChangeText={setNewPhone}
                    keyboardType="phone-pad"
                    style={styles.input}
                  />
                  <TextInput
                    placeholder="Địa chỉ chi tiết"
                    value={newText}
                    onChangeText={setNewText}
                    style={styles.input}
                  />
                  <AppButton title="Lưu địa chỉ" size="sm" onPress={handleSaveAddress} />
                </View>
              )}

              <View style={{ gap: 8, marginTop: 10 }}>
                {addresses.map((addr) => {
                  const active = addr.id === selectedAddrId;
                  return (
                    <TouchableOpacity
                      key={addr.id}
                      onPress={() => setSelectedAddrId(addr.id)}
                      style={[styles.addrItem, active && styles.addrItemActive]}
                    >
                      <Text style={styles.addrName}>
                        {addr.recipient_name} · {addr.recipient_phone}
                      </Text>
                      <Text style={styles.addrText}>{addr.address_text}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Shop Items */}
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>Cửa hàng: {shop?.name ?? targetShopId}</Text>
                <StatusBadge label={`Quote #${quoteVersion}`} tone="indigo" />
              </View>
              <View style={{ gap: 8, marginTop: 10 }}>
                {items.map((i) => (
                  <View key={i.id} style={styles.rowBetween}>
                    <Text style={styles.itemLine} numberOfLines={1}>
                      {i.quantity}x {i.product!.name}
                    </Text>
                    <Text style={styles.itemAmt}>
                      {formatVND(Number(i.product!.price_amount) * i.quantity)}
                    </Text>
                  </View>
                ))}
              </View>
            </View>

            {/* Payment Method */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Phương thức thanh toán (Demo)</Text>
              <View style={{ gap: 8, marginTop: 10 }}>
                {[
                  { id: 'demo_cod' as const, label: 'Thanh toán khi nhận hàng (Demo COD)' },
                  { id: 'demo_paid' as const, label: 'Thanh toán trước giả lập (Demo Paid)' },
                ].map((pm) => {
                  const active = paymentMethod === pm.id;
                  return (
                    <TouchableOpacity
                      key={pm.id}
                      onPress={() => setPaymentMethod(pm.id)}
                      style={[styles.addrItem, active && styles.addrItemActive]}
                    >
                      <Text style={styles.addrName}>{pm.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Demo Resilience Tester */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Kiểm thử trạng thái Checkout (Demo QA)</Text>
              <View style={styles.outcomeRow}>
                {(
                  [
                    { id: 'succeeded', label: 'Thành công (200)' },
                    { id: 'processing_202', label: '202 + Retry' },
                    { id: 'quote_expired', label: 'QUOTE_EXPIRED' },
                    { id: 'stock_conflict', label: 'INSUFFICIENT_STOCK' },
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

            {/* Summary */}
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.totalLabel}>Tổng ước tính (Demo)</Text>
                <Text style={styles.totalVal}>{formatVND(totalAmount)}</Text>
              </View>
              <Text style={styles.idempText}>Idempotency-Key: {idempotencyKey}</Text>
            </View>

            <AppButton
              title={retrying ? 'Đang thử lại (202 Retry-After)...' : 'Xác nhận đặt đơn (Demo)'}
              loading={retrying}
              onPress={handleConfirm}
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
  noticeBox: {
    backgroundColor: Palette.warningBg,
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: Radius.lg,
    padding: Spacing.md,
  },
  noticeTitle: { fontSize: 12, fontWeight: '800', color: '#92400E' },
  noticeSub: { fontSize: 11, color: '#92400E', marginTop: 3, lineHeight: 16 },
  txBanner: { borderRadius: Radius.lg, padding: Spacing.md, borderWidth: 1, gap: 4 },
  txError: { backgroundColor: Palette.errorBg, borderColor: '#FCA5A5' },
  txIndigo: { backgroundColor: Palette.primaryLight, borderColor: '#A5B4FC' },
  txTitle: { fontSize: 13, fontWeight: '800', color: Palette.text },
  txDetail: { fontSize: 12, color: Palette.textSecondary, lineHeight: 17 },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: Spacing.lg,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { ...Typography.h3, color: Palette.text },
  linkText: { fontSize: 12, fontWeight: '700', color: Palette.primary },
  addAddrBox: { gap: 8, marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: Palette.border },
  input: {
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: Palette.text,
  },
  addrItem: {
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.background,
  },
  addrItemActive: { borderColor: Palette.primary, backgroundColor: Palette.primaryLight },
  addrName: { fontSize: 13, fontWeight: '700', color: Palette.text },
  addrText: { fontSize: 12, color: Palette.textSecondary, marginTop: 2 },
  itemLine: { flex: 1, fontSize: 13, color: Palette.text },
  itemAmt: { fontSize: 13, fontWeight: '700', color: Palette.text },
  outcomeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  outcomeChip: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: Radius.sm,
    backgroundColor: Palette.surfaceMuted,
  },
  outcomeChipActive: { backgroundColor: Palette.primary },
  outcomeText: { fontSize: 11, fontWeight: '700', color: Palette.textSecondary },
  totalLabel: { ...Typography.h3, color: Palette.text },
  totalVal: { fontSize: 20, fontWeight: '900', color: Palette.primaryDark },
  idempText: { fontSize: 10, color: Palette.muted, marginTop: 6 },
});
