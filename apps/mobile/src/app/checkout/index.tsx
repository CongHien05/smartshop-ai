import React, { useState, useMemo } from 'react';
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
  const effectiveAddrId = addresses.some((a) => a.id === selectedAddrId)
    ? selectedAddrId
    : (addresses[0]?.id ?? '');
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
          addressId: effectiveAddrId,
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
      addressId: effectiveAddrId,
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
    <MobileRoleGuard access="C" showBackButton title="Xác nhận đơn hàng">
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Xác nhận đơn hàng</Text>
        <View style={{ width: 36 }} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {items.length === 0 ? (
          <EmptyStateView
            title="Không có sản phẩm để thanh toán"
            actionLabel="Về Giỏ hàng"
            onAction={() => router.replace('/(tabs)/cart')}
          />
        ) : (
          <>
            {/* Obsidian Checkout Summary Header */}
            <View style={[styles.heroBanner, Shadows.floating]}>
              <View style={styles.heroOrb} />
              <View style={styles.rowBetween}>
                <StatusBadge label="1 SELLER / 1 ĐƠN" tone="indigo" icon="shield-checkmark" />
                <StatusBadge label={`Quote #${quoteVersion}`} tone="success" />
              </View>
              <Text style={styles.heroShop}>{shop?.name ?? targetShopId}</Text>
              <Text style={styles.heroSub}>
                Chế độ Demo — không phát sinh giao dịch tiền thật. Khi bật Real Mode, Backend xác nhận giá cuối và tồn kho qua Idempotency-Key.
              </Text>
              <View style={styles.keyChip}>
                <Ionicons name="key-outline" size={12} color="#A5B4FC" />
                <Text style={styles.keyChipText} numberOfLines={1}>
                  Idempotency-Key: {idempotencyKey}
                </Text>
              </View>
            </View>

            {txBanner && (
              <View
                style={[
                  styles.txBanner,
                  Shadows.card,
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
                    style={{ marginTop: 8 }}
                  />
                )}
              </View>
            )}

            {/* Address selection */}
            <View style={[styles.card, Shadows.card]}>
              <View style={styles.rowBetween}>
                <View style={styles.rowTitle}>
                  <Ionicons name="location-outline" size={17} color={Palette.primary} />
                  <Text style={styles.cardTitle}>Địa chỉ nhận hàng</Text>
                </View>
                <TouchableOpacity onPress={() => setShowAddAddr((s) => !s)}>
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
                      onPress={() => setSelectedAddrId(addr.id)}
                      style={[styles.addrItem, active && styles.addrItemActive]}
                    >
                      <Ionicons
                        name={active ? 'checkmark-circle' : 'ellipse-outline'}
                        size={19}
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
                      onPress={() => setPaymentMethod(pm.id)}
                      style={[styles.addrItem, active && styles.addrItemActive]}
                    >
                      <Ionicons
                        name={active ? 'checkmark-circle' : 'ellipse-outline'}
                        size={19}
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

            {/* Demo Resilience Tester */}
            <View style={[styles.card, Shadows.card]}>
              <View style={styles.rowTitle}>
                <Ionicons name="flask-outline" size={17} color={Palette.primary} />
                <Text style={styles.cardTitle}>Kiểm thử trạng thái Backend (Demo QA)</Text>
              </View>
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
          </>
        )}
      </ScrollView>

      {/* Sticky Bottom Checkout CTA */}
      {items.length > 0 && (
        <View style={[styles.bottomBar, Shadows.floating]}>
          <View style={{ flexShrink: 0 }}>
            <Text style={styles.totalLabel}>Tổng ước tính (Demo)</Text>
            <Text style={styles.totalVal}>{formatVND(totalAmount)}</Text>
          </View>
          <AppButton
            title={retrying ? 'Đang thử lại...' : 'Xác nhận đặt đơn'}
            variant="dark"
            loading={retrying}
            icon="checkmark-circle-outline"
            onPress={handleConfirm}
            style={{ flex: 1 }}
          />
        </View>
      )}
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
    width: 36,
    height: 36,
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
  keyChipText: { fontSize: 10, color: '#C7D2FE', fontWeight: '600', flex: 1 },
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
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.background,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: Palette.text,
  },
  addrItem: {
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
    paddingHorizontal: 10,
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
