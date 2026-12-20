import React, { useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAppStore } from '@/features/store/app-store';
import { useNoel } from '@/lib/noel/noel-store';
import {
  evaluateGiftBoxMetrics,
  validateBudgetVndInput,
} from '@/lib/noel/gift-engine';
import {
  groupGiftBoxItemsBySeller,
  type GiftBoxBatchAddResult,
} from '@/lib/noel/gift-batch-add';
import { MOCK_SHOPS } from '@/lib/mocks/catalog';
import { ProductVisual } from '@/components/ui/MobileUI';
import { LAYOUT_MAX_WIDTH } from '@/lib/ui/responsive';
import { formatVND } from '@/lib/utils';
import { Radius, Shadows, Spacing } from '@/theme/tokens';

export default function GiftBoxBuilderScreen() {
  const { cartItems, showToast } = useAppStore();
  const {
    isDemoMode,
    activeGiftCatalog,
    palette,
    isNoel,
    giftBox,
    canUndoGiftBox,
    setGiftBoxBudget,
    removeFromGiftBox,
    swapGiftBoxItem,
    undoGiftBox,
    acknowledgeGiftBoxPriceSync,
    addGiftBoxItemsToCart,
    toggleWishlist,
    isWishlisted,
  } = useNoel();

  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetInput, setBudgetInput] = useState(giftBox.budgetVnd ? String(giftBox.budgetVnd) : '');
  const [budgetErr, setBudgetErr] = useState<string | null>(null);
  const [confirmOverBudget, setConfirmOverBudget] = useState(false);
  const [confirmPriceChange, setConfirmPriceChange] = useState(false);
  const [batchResult, setBatchResult] = useState<GiftBoxBatchAddResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);

  const metrics = useMemo(
    () =>
      evaluateGiftBoxMetrics({
        productIds: giftBox.productIds,
        products: activeGiftCatalog,
        budgetVnd: giftBox.budgetVnd,
        priceSnapshot: giftBox.priceSnapshot,
      }),
    [giftBox.productIds, activeGiftCatalog, giftBox.budgetVnd, giftBox.priceSnapshot]
  );

  const sellerGroups = useMemo(
    () =>
      groupGiftBoxItemsBySeller({
        items: metrics.items,
        resolveShopName: (shopId) =>
          MOCK_SHOPS.find((s) => s.id === shopId)?.name ?? shopId,
      }),
    [metrics.items]
  );

  const shopLabel = useMemo(() => {
    if (sellerGroups.length === 0) return 'Chưa có sản phẩm trong hộp';
    if (sellerGroups.length === 1) {
      return `${metrics.items.length} món từ ${sellerGroups[0].shopName}`;
    }
    return `${metrics.items.length} món từ ${sellerGroups.length} cửa hàng (nhóm riêng theo cửa hàng khi thanh toán)`;
  }, [metrics.items.length, sellerGroups]);

  const progressRatio =
    giftBox.budgetVnd && giftBox.budgetVnd > 0
      ? Math.min(1, metrics.totalVnd / giftBox.budgetVnd)
      : 0;

  const handleSaveBudget = () => {
    const check = validateBudgetVndInput(budgetInput);
    if (!check.valid) {
      setBudgetErr(check.error);
      return;
    }
    setBudgetErr(null);
    setGiftBoxBudget(check.value);
    setEditingBudget(false);
    setConfirmOverBudget(false);
  };

  const handleSwapProduct = (targetId: string) => {
    swapGiftBoxItem(targetId);
    setConfirmOverBudget(false);
    setBatchResult(null);
  };

  const handleSwapLast = () => {
    const targetId = metrics.items[metrics.items.length - 1]?.id ?? giftBox.productIds[0];
    if (!targetId) return;
    handleSwapProduct(targetId);
  };

  const handleAddBoxToCart = (onlyIds?: string[]) => {
    if (submitLockRef.current || submitting) return;

    if (!isDemoMode && activeGiftCatalog.length === 0) {
      showToast('Chế độ Real API chưa có danh mục thật để thêm hộp quà.', 'warning');
      return;
    }

    const targets = onlyIds
      ? metrics.items.filter((p) => onlyIds.includes(p.id))
      : metrics.items;

    if (targets.length === 0) {
      showToast('Không có sản phẩm còn hàng nào trong hộp để thêm vào giỏ.', 'warning');
      return;
    }

    if (!onlyIds && metrics.priceChangedIds.length > 0 && !confirmPriceChange) {
      setConfirmPriceChange(true);
      return;
    }

    if (!onlyIds && metrics.isOverBudget && !confirmOverBudget) {
      setConfirmOverBudget(true);
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    setConfirmOverBudget(false);
    setConfirmPriceChange(false);

    if (!onlyIds && metrics.priceChangedIds.length > 0) {
      acknowledgeGiftBoxPriceSync();
    }

    const res = addGiftBoxItemsToCart(onlyIds);
    setBatchResult(res);

    setTimeout(() => {
      submitLockRef.current = false;
      setSubmitting(false);
    }, 350);
  };

  const allInWishlist =
    metrics.items.length > 0 && metrics.items.every((p) => isWishlisted(p.id));

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.page }]} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Top bar */}
        <View style={[styles.topBar, { backgroundColor: palette.page, borderBottomColor: palette.line }]}>
          <TouchableOpacity
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Quay lại"
            style={[styles.iconBtn, { backgroundColor: palette.surface, borderColor: palette.line }]}
          >
            <Ionicons name="arrow-back" size={20} color={palette.ink} />
          </TouchableOpacity>
          <Text style={[styles.topTitle, { color: palette.ink }]}>Hộp quà</Text>
          {canUndoGiftBox ? (
            <TouchableOpacity
              onPress={() => {
                undoGiftBox();
                setBatchResult(null);
              }}
              accessibilityRole="button"
              accessibilityLabel="Hoàn tác thay đổi hộp quà"
              style={[styles.undoPill, { backgroundColor: palette.surface, borderColor: palette.line }]}
            >
              <Ionicons name="arrow-undo-outline" size={15} color={palette.primary} />
              <Text style={[styles.undoText, { color: palette.primary }]}>Hoàn tác</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={() => router.push('/gifts' as Href)}
              accessibilityRole="button"
              accessibilityLabel="Chọn lại tiêu chí quà"
              style={[styles.iconBtn, { backgroundColor: palette.surface, borderColor: palette.line }]}
            >
              <Ionicons name="options-outline" size={19} color={palette.ink} />
            </TouchableOpacity>
          )}
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          {/* Real Mode Honest Notice */}
          {!isDemoMode && activeGiftCatalog.length === 0 && (
            <View style={[styles.alertCard, { backgroundColor: palette.warmBannerBg, borderColor: palette.warmBannerBorder }]}>
              <Ionicons name="cloud-offline-outline" size={18} color={palette.ink} />
              <Text style={[styles.alertText, { color: palette.ink }]}>
                Chế độ Real API chưa có danh mục sản phẩm thật cho Hộp quà. Hệ thống không dùng dữ liệu Demo để mua hàng.
              </Text>
            </View>
          )}

          {/* Editorial Title & Shop Scope */}
          <View style={{ gap: 4 }}>
            <Text style={[styles.editorialTitle, { color: palette.ink }]}>{giftBox.title}</Text>
            <Text style={[styles.subCaption, { color: palette.muted }]}>{shopLabel}</Text>
          </View>

          {/* Smart Gift Preview + Deep Pine Budget Card */}
          <View style={[styles.budgetCard, { backgroundColor: palette.heroSurface }, Shadows.card]}>
            <View style={styles.rowBetween}>
              <Text style={[styles.budgetLabel, { color: palette.heroGold }]}>
                Xem nhanh hộp quà ({metrics.items.length} món)
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setBudgetInput(giftBox.budgetVnd ? String(giftBox.budgetVnd) : '');
                  setBudgetErr(null);
                  setEditingBudget((v) => !v);
                }}
                accessibilityRole="button"
                accessibilityLabel="Chỉnh ngân sách hộp quà"
                style={styles.pencilBtn}
              >
                <Ionicons name={editingBudget ? 'close' : 'pencil'} size={16} color={palette.heroGold} />
              </TouchableOpacity>
            </View>

            {/* Layered stacked product studio preview */}
            {metrics.items.length > 0 && (
              <View style={styles.previewStackRow}>
                <View style={styles.layeredThumbs}>
                  {metrics.items.slice(0, 3).map((prod, idx) => (
                    <View
                      key={prod.id}
                      style={[
                        styles.layeredThumbFrame,
                        idx > 0 && { marginLeft: -14 },
                        { zIndex: 3 - idx },
                      ]}
                    >
                      <ProductVisual
                        productId={prod.id}
                        categoryId={prod.category_id}
                        imageUrl={prod.thumbnail_url}
                        isDemoMode={isDemoMode}
                        size={52}
                        borderRadius={Radius.md}
                      />
                    </View>
                  ))}
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.budgetNumbersRow}>
                    <Text style={[styles.budgetSpent, { color: palette.heroInk }]}>
                      {formatVND(metrics.totalVnd)}
                    </Text>
                    {giftBox.budgetVnd !== null && (
                      <Text style={[styles.budgetCap, { color: 'rgba(255,251,242,0.72)' }]}>
                        {' '}/ {formatVND(giftBox.budgetVnd)}
                      </Text>
                    )}
                  </View>
                  <Text style={styles.previewShopMini}>
                    {sellerGroups.length} cửa hàng · {metrics.items.length} sản phẩm còn hàng
                  </Text>
                </View>
              </View>
            )}

            {metrics.items.length === 0 && (
              <View style={styles.budgetNumbersRow}>
                <Text style={[styles.budgetSpent, { color: palette.heroInk }]}>
                  {formatVND(0)}
                </Text>
                {giftBox.budgetVnd !== null && (
                  <Text style={[styles.budgetCap, { color: 'rgba(255,251,242,0.72)' }]}>
                    {' '}/ {formatVND(giftBox.budgetVnd)}
                  </Text>
                )}
              </View>
            )}

            {giftBox.budgetVnd !== null && (
              <>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        width: `${Math.round(progressRatio * 100)}%`,
                        backgroundColor: metrics.isOverBudget ? '#F87171' : palette.heroGold,
                      },
                    ]}
                  />
                </View>
                <Text
                  style={[
                    styles.balanceText,
                    { color: metrics.isOverBudget ? '#FECACA' : 'rgba(255,251,242,0.88)' },
                  ]}
                >
                  {metrics.balanceVnd !== null && metrics.balanceVnd > 0
                    ? `Bạn còn ${formatVND(metrics.balanceVnd)} trong ngân sách`
                    : metrics.balanceVnd === 0
                      ? 'Vừa khít ngân sách dự tính (0 ₫ dư)'
                      : `Vượt ngân sách ${formatVND(Math.abs(metrics.balanceVnd ?? 0))} — bạn có thể đổi món hoặc điều chỉnh mức`}
                </Text>
              </>
            )}

            {editingBudget && (
              <View style={styles.inlineBudgetEdit}>
                <TextInput
                  value={budgetInput}
                  onChangeText={setBudgetInput}
                  placeholder="Nhập VND (để trống = không giới hạn)"
                  placeholderTextColor="rgba(255,251,242,0.55)"
                  keyboardType="numeric"
                  style={styles.inlineBudgetInput}
                />
                <TouchableOpacity
                  onPress={handleSaveBudget}
                  accessibilityRole="button"
                  style={[styles.inlineSaveBtn, { backgroundColor: palette.heroAction }]}
                >
                  <Text style={[styles.inlineSaveText, { color: palette.onHeroAction }]}>Lưu</Text>
                </TouchableOpacity>
              </View>
            )}
            {budgetErr ? <Text style={styles.inlineErr}>{budgetErr}</Text> : null}
          </View>

          {/* Unavailable or Seller price-change notices */}
          {metrics.unavailableIds.length > 0 && (
            <View style={[styles.alertCard, { backgroundColor: palette.savedBg, borderColor: palette.saved }]}>
              <Ionicons name="alert-circle-outline" size={18} color={palette.saved} />
              <Text style={[styles.alertText, { color: palette.saved }]}>
                Có {metrics.unavailableIds.length} sản phẩm trong hộp vừa bị ẩn hoặc hết hàng. Hệ thống không tự ý thay món.
              </Text>
            </View>
          )}
          {metrics.priceChangedIds.length > 0 && (
            <View style={[styles.alertCard, { backgroundColor: palette.warmBannerBg, borderColor: palette.warmBannerBorder }]}>
              <Ionicons name="pricetag-outline" size={18} color={palette.ink} />
              <Text style={[styles.alertText, { color: palette.ink }]}>
                Giá sản phẩm vừa được người bán cập nhật. Đổi món khác không tự xác nhận giá mới — vui lòng bấm xác nhận khi thêm vào giỏ.
              </Text>
            </View>
          )}

          {/* Structured Partial / Full Batch Add Result Panel (shown immediately above item list) */}
          {batchResult && batchResult.status !== 'empty' && (
            <View
              style={[
                styles.feedbackCard,
                {
                  backgroundColor:
                    batchResult.status === 'all_succeeded' ? palette.primaryLight : palette.warmBannerBg,
                  borderColor:
                    batchResult.status === 'all_succeeded' ? palette.primary : palette.saved,
                },
              ]}
            >
              <Text style={[styles.feedbackHeading, { color: palette.ink }]}>
                {batchResult.status === 'all_succeeded'
                  ? `Đã thêm thành công ${batchResult.succeeded.length} món vào giỏ hàng`
                  : batchResult.status === 'partial'
                    ? `Thành công một phần (${batchResult.succeeded.length} thành công · ${batchResult.failed.length} chưa thêm được)`
                    : `Không thể thêm ${batchResult.failed.length} món vào giỏ hàng`}
              </Text>

              {batchResult.succeeded.length > 0 && (
                <View style={{ gap: 2, marginTop: 6 }}>
                  <Text style={[styles.feedbackSubLabel, { color: palette.primary }]}>
                    Đã thêm thành công:
                  </Text>
                  {batchResult.succeeded.map((s) => (
                    <Text key={s.productId} style={[styles.feedbackLine, { color: palette.ink }]}>
                      • {s.name} (+{s.addedQty}, hiện có {s.nextQty} trong giỏ)
                    </Text>
                  ))}
                </View>
              )}

              {batchResult.failed.length > 0 && (
                <View style={{ gap: 2, marginTop: 6 }}>
                  <Text style={[styles.feedbackSubLabel, { color: palette.saved }]}>
                    Chưa thể thêm:
                  </Text>
                  {batchResult.failed.map((f) => (
                    <Text key={f.productId} style={[styles.feedbackLine, { color: palette.saved }]}>
                      • {f.name}: {f.reasonMessage}
                    </Text>
                  ))}
                </View>
              )}

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 }}>
                {batchResult.failed.length > 0 && (
                  <TouchableOpacity
                    onPress={() =>
                      handleAddBoxToCart(batchResult.failed.map((f) => f.productId))
                    }
                    style={[styles.confirmSmallBtn, { backgroundColor: palette.primary }]}
                  >
                    <Text style={{ color: palette.onPrimary, fontWeight: '800', fontSize: 12 }}>
                      Thử lại {batchResult.failed.length} món chưa thêm
                    </Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  onPress={() => router.push('/(tabs)/cart')}
                  style={[styles.cancelSmallBtn, { borderColor: palette.primary, backgroundColor: palette.surface }]}
                >
                  <Text style={{ color: palette.primary, fontWeight: '700', fontSize: 12 }}>
                    Mở Giỏ hàng →
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Seller-grouped box items list */}
          {metrics.items.length === 0 ? (
            <View style={[styles.itemsCard, { backgroundColor: palette.surface, borderColor: palette.line }, Shadows.card]}>
              <View style={styles.emptyBox}>
                <Text style={[styles.emptyBoxTitle, { color: palette.ink }]}>Hộp quà đang trống</Text>
                <Text style={[styles.emptyBoxSub, { color: palette.muted }]}>
                  Dùng Tìm quà ngay hoặc thêm sản phẩm từ Trang chủ / Video để ghép hộp 1–3 món.
                </Text>
                <TouchableOpacity
                  onPress={() => router.push('/gifts' as Href)}
                  style={[styles.emptyCta, { backgroundColor: palette.primary }]}
                >
                  <Text style={{ color: palette.onPrimary, fontWeight: '800', fontSize: 13 }}>
                    Tìm quà ngay →
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              {sellerGroups.map((group) => (
                <View
                  key={group.shopId}
                  style={[styles.itemsCard, { backgroundColor: palette.surface, borderColor: palette.line }, Shadows.card]}
                >
                  <View style={[styles.shopGroupHeader, { backgroundColor: palette.surfaceTint, borderBottomColor: palette.line }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                      <Ionicons name="storefront-outline" size={15} color={palette.primary} />
                      <Text style={[styles.shopGroupTitle, { color: palette.ink }]} numberOfLines={1}>
                        {group.shopName} ({group.items.length} món)
                      </Text>
                    </View>
                    <Text style={[styles.shopGroupSub, { color: palette.primary }]}>
                      {formatVND(group.subtotalVnd)}
                    </Text>
                  </View>

                  {group.items.map((prod, idx) => {
                    const inCartQty = cartItems.find((ci) => ci.product_id === prod.id)?.quantity ?? 0;
                    const priceChanged = metrics.priceChangedIds.includes(prod.id);
                    return (
                      <View
                        key={prod.id}
                        style={[
                          styles.itemRow,
                          idx > 0 && { borderTopWidth: 1, borderTopColor: palette.line },
                        ]}
                      >
                        <TouchableOpacity
                          onPress={() => router.push(`/product/${prod.id}`)}
                          style={styles.itemMainTap}
                          accessibilityRole="button"
                          accessibilityLabel={`Xem chi tiết ${prod.name}`}
                        >
                          <ProductVisual
                            productId={prod.id}
                            categoryId={prod.category_id}
                            imageUrl={prod.thumbnail_url}
                            isDemoMode={isDemoMode}
                            size={60}
                            borderRadius={Radius.md}
                          />
                          <View style={{ flex: 1, gap: 3 }}>
                            <Text style={[styles.itemName, { color: palette.ink }]} numberOfLines={2}>
                              {prod.name}
                            </Text>
                            <Text style={[styles.itemPrice, { color: palette.primary }]}>
                              {formatVND(prod.price_amount)}
                              {priceChanged ? ' · Giá mới' : ''}
                            </Text>
                            {inCartQty > 0 ? (
                              <Text style={[styles.inCartHint, { color: inCartQty >= 10 ? palette.saved : palette.muted }]}>
                                {inCartQty >= 10
                                  ? 'Đã đạt trần 10/10 trong giỏ'
                                  : `Đang có ${inCartQty}/10 trong giỏ`}
                              </Text>
                            ) : null}
                          </View>
                        </TouchableOpacity>
                        <View style={styles.itemRightActions}>
                          <TouchableOpacity
                            onPress={() => handleSwapProduct(prod.id)}
                            accessibilityRole="button"
                            accessibilityLabel={`Đổi ${prod.name}`}
                            style={[styles.miniActionBtn, { borderColor: palette.line }]}
                          >
                            <Ionicons name="swap-horizontal" size={16} color={palette.primary} />
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => {
                              removeFromGiftBox(prod.id);
                              setBatchResult(null);
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={`Bỏ ${prod.name} khỏi hộp quà`}
                            style={styles.removeCircleBtn}
                          >
                            <Ionicons name="remove-circle-outline" size={22} color={palette.muted} />
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })}
                </View>
              ))}
            </View>
          )}

          {/* Swap one item button */}
          {metrics.items.length > 0 && (
            <TouchableOpacity
              onPress={handleSwapLast}
              accessibilityRole="button"
              style={styles.swapRowBtn}
            >
              <Ionicons name="swap-horizontal" size={17} color={palette.primary} />
              <Text style={[styles.swapRowText, { color: palette.primary }]}>Đổi một món</Text>
            </TouchableOpacity>
          )}

          {/* Warm Gift Card Entry */}
          <TouchableOpacity
            onPress={() => router.push('/gifts/card')}
            accessibilityRole="button"
            style={[
              styles.cardLinkBanner,
              {
                backgroundColor: isNoel ? palette.warmBannerBg : palette.surface,
                borderColor: isNoel ? palette.warmBannerBorder : palette.line,
              },
            ]}
          >
            <View style={[styles.cardLinkIcon, { backgroundColor: palette.surface }]}>
              <Ionicons name="mail-open-outline" size={18} color={palette.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.cardLinkTitle, { color: palette.ink }]}>Viết vài lời gửi tặng</Text>
              <Text style={[styles.cardLinkSub, { color: palette.muted }]}>
                Thiệp điện tử lưu riêng trên máy
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={palette.muted} />
          </TouchableOpacity>

          <Text style={[styles.honestNote, { color: palette.muted }]}>
            Hộp quà là công cụ chọn nhanh 1–3 món cùng ngân sách (tiền hàng tạm tính), không cam kết cửa hàng sẽ gói quà hay phát sinh phí ẩn.
          </Text>

          {/* Explicit Confirmation prompts if over budget or price changed */}
          {(confirmOverBudget || confirmPriceChange) && (
            <View style={[styles.confirmBox, { backgroundColor: palette.surface, borderColor: palette.saved }]}>
              <Text style={[styles.confirmTitle, { color: palette.ink }]}>
                {confirmPriceChange
                  ? 'Giá sản phẩm vừa thay đổi — xác nhận thêm vào giỏ?'
                  : `Tổng hộp quà đang vượt ngân sách ${formatVND(Math.abs(metrics.balanceVnd ?? 0))}. Bạn vẫn muốn thêm vào giỏ?`}
              </Text>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <TouchableOpacity
                  onPress={() => {
                    setConfirmOverBudget(false);
                    setConfirmPriceChange(false);
                  }}
                  style={[styles.cancelSmallBtn, { borderColor: palette.line }]}
                >
                  <Text style={{ color: palette.ink, fontWeight: '700', fontSize: 13 }}>Xem lại</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => handleAddBoxToCart()}
                  style={[styles.confirmSmallBtn, { backgroundColor: palette.primary }]}
                >
                  <Text style={{ color: palette.onPrimary, fontWeight: '800', fontSize: 13 }}>
                    Xác nhận thêm
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </ScrollView>

        {/* Bottom Sticky Bar */}
        <View style={[styles.bottomBar, { backgroundColor: palette.surface, borderTopColor: palette.line }]}>
          <TouchableOpacity
            onPress={() => {
              metrics.items.forEach((p) => {
                if (!isWishlisted(p.id)) toggleWishlist(p.id, p.name);
              });
            }}
            accessibilityRole="button"
            accessibilityLabel="Lưu các món trong hộp vào Đã lưu"
            style={[styles.bottomHeartBtn, { borderColor: palette.line, backgroundColor: palette.page }]}
          >
            <Ionicons
              name={allInWishlist ? 'heart' : 'heart-outline'}
              size={20}
              color={allInWishlist ? palette.saved : palette.primary}
            />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => handleAddBoxToCart()}
            disabled={metrics.items.length === 0 || submitting}
            accessibilityRole="button"
            style={[
              styles.bottomCta,
              {
                backgroundColor:
                  metrics.items.length > 0 && !submitting ? palette.primary : palette.surfaceMuted,
              },
            ]}
          >
            <Ionicons
              name="cart-outline"
              size={19}
              color={metrics.items.length > 0 ? palette.onPrimary : palette.muted}
            />
            <Text
              style={[
                styles.bottomCtaText,
                { color: metrics.items.length > 0 ? palette.onPrimary : palette.muted },
              ]}
            >
              {submitting ? 'Đang thêm...' : `Thêm ${metrics.items.length} món vào giỏ`}
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { fontSize: 16, fontWeight: '800' },
  undoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  undoText: { fontSize: 12, fontWeight: '700' },
  content: {
    padding: Spacing.lg,
    gap: 16,
    paddingBottom: 36,
    width: '100%',
    maxWidth: LAYOUT_MAX_WIDTH.form,
    alignSelf: 'center',
  },
  editorialTitle: { fontFamily: 'Lora_400Regular', fontSize: 30, lineHeight: 37 },
  subCaption: { fontSize: 14 },
  budgetCard: { borderRadius: Radius.xl, padding: 18, gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  budgetLabel: { fontSize: 13, fontWeight: '700' },
  pencilBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
  previewStackRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  layeredThumbs: { flexDirection: 'row', alignItems: 'center' },
  layeredThumbFrame: {
    borderRadius: Radius.md,
    borderWidth: 2,
    borderColor: '#FFFBF2',
    overflow: 'hidden',
  },
  previewShopMini: { fontSize: 12, color: 'rgba(255,251,242,0.75)', marginTop: 2 },
  budgetNumbersRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap' },
  budgetSpent: { fontSize: 24, fontWeight: '900' },
  budgetCap: { fontSize: 14, fontWeight: '600' },
  barTrack: {
    height: 6,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(255,255,255,0.18)',
    overflow: 'hidden',
  },
  barFill: { height: '100%', borderRadius: Radius.pill },
  balanceText: { fontSize: 13, lineHeight: 18 },
  inlineBudgetEdit: { flexDirection: 'row', gap: 8, marginTop: 6 },
  inlineBudgetInput: {
    flex: 1,
    minHeight: 44,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: 'rgba(255,251,242,0.28)',
    paddingHorizontal: 12,
    color: '#FFFBF2',
    fontSize: 14,
  },
  inlineSaveBtn: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineSaveText: { fontSize: 13, fontWeight: '800' },
  inlineErr: { color: '#FECACA', fontSize: 12, fontWeight: '700' },
  alertCard: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    borderRadius: Radius.lg,
    borderWidth: 1,
    alignItems: 'center',
  },
  alertText: { flex: 1, fontSize: 12, fontWeight: '600', lineHeight: 17 },
  itemsCard: { borderRadius: Radius.xl, borderWidth: 1, overflow: 'hidden' },
  shopGroupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  shopGroupTitle: { fontSize: 12, fontWeight: '800' },
  shopGroupSub: { fontSize: 12, fontWeight: '800' },
  emptyBox: { padding: 24, alignItems: 'center', gap: 8 },
  emptyBoxTitle: { fontSize: 16, fontWeight: '800' },
  emptyBoxSub: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  emptyCta: {
    marginTop: 6,
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 10,
  },
  itemMainTap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  itemName: { fontSize: 14, fontWeight: '700', lineHeight: 19 },
  itemPrice: { fontSize: 15, fontWeight: '900' },
  inCartHint: { fontSize: 11, fontWeight: '600' },
  itemRightActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  miniActionBtn: {
    width: 40,
    height: 40,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeCircleBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  swapRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
  },
  swapRowText: { fontSize: 14, fontWeight: '800' },
  cardLinkBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: Radius.xl,
    borderWidth: 1,
  },
  cardLinkIcon: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardLinkTitle: { fontSize: 14, fontWeight: '800' },
  cardLinkSub: { fontSize: 12, marginTop: 2 },
  honestNote: { fontSize: 12, lineHeight: 17, textAlign: 'center' },
  confirmBox: { borderRadius: Radius.xl, borderWidth: 1.5, padding: 14, gap: 10 },
  confirmTitle: { fontSize: 13, fontWeight: '700', lineHeight: 19 },
  cancelSmallBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmSmallBtn: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedbackCard: { borderRadius: Radius.xl, borderWidth: 1.5, padding: 14 },
  feedbackHeading: { fontSize: 13, fontWeight: '800', lineHeight: 19 },
  feedbackSubLabel: { fontSize: 12, fontWeight: '800' },
  feedbackLine: { fontSize: 12, lineHeight: 18 },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 12,
    borderTopWidth: 1,
    width: '100%',
    maxWidth: LAYOUT_MAX_WIDTH.form,
    alignSelf: 'center',
  },
  bottomHeartBtn: {
    width: 48,
    height: 48,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomCta: {
    flex: 1,
    minHeight: 48,
    borderRadius: Radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  bottomCtaText: { fontSize: 15, fontWeight: '800' },
});
