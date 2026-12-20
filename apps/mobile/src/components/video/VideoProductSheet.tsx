import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { CartItem, ProductDetail } from '@/lib/types';
import { formatVND } from '@/lib/utils';
import { Palette, Radius, Spacing } from '@/theme/tokens';
import { ProductVisual } from '@/components/ui/MobileUI';
import { useNoel } from '@/lib/noel/noel-store';
import {
  getVideoProductDraftQty,
  type VideoProductDraftMap,
} from '@/lib/video/video-session-store';

export interface AddToCartOutcome {
  ok: boolean;
  cartItemId?: string;
  addedQty: number;
  nextQty: number;
  reason?: 'OUT_OF_STOCK' | 'LIMIT_REACHED';
  message?: string;
}

interface VideoProductSheetProps {
  visible: boolean;
  videoId: string;
  products: ProductDetail[];
  cartItems: CartItem[];
  savedCompareIds: string[];
  draftQuantities: VideoProductDraftMap;
  sheetBottomPad: number;
  onClose: () => void;
  onChangeDraftQty: (videoId: string, productId: string, nextQty: number) => void;
  onResetDraftQty: (videoId: string, productId: string) => void;
  onAddToCart: (product: ProductDetail, qty: number) => AddToCartOutcome;
  onOpenProduct: (product: ProductDetail) => void;
  onToggleCompare: (productId: string) => void;
  onAskSimilarAi: (product: ProductDetail) => void;
}

export default function VideoProductSheet({
  visible,
  videoId,
  products,
  cartItems,
  savedCompareIds,
  draftQuantities,
  sheetBottomPad,
  onClose,
  onChangeDraftQty,
  onResetDraftQty,
  onAddToCart,
  onOpenProduct,
  onToggleCompare,
  onAskSimilarAi,
}: VideoProductSheetProps) {
  const [rowFeedback, setRowFeedback] = useState<
    Record<string, { tone: 'success' | 'warning' | 'error'; text: string }>
  >({});
  const [selectedForAiId, setSelectedForAiId] = useState<string | null>(null);
  const { palette, isWishlisted, toggleWishlist, addProductToGiftBox } = useNoel();

  const handleRowAdd = (prod: ProductDetail) => {
    const qty = getVideoProductDraftQty(draftQuantities, videoId, prod.id);
    const outcome = onAddToCart(prod, qty);
    if (outcome.ok && outcome.addedQty > 0) {
      onResetDraftQty(videoId, prod.id);
      setRowFeedback((prev) => ({
        ...prev,
        [prod.id]: {
          tone: 'success',
          text: `Đã thêm ${outcome.addedQty} sản phẩm (hiện có ${outcome.nextQty} trong giỏ).`,
        },
      }));
    } else {
      setRowFeedback((prev) => ({
        ...prev,
        [prod.id]: {
          tone: outcome.reason === 'LIMIT_REACHED' ? 'warning' : 'error',
          text:
            outcome.message ??
            (outcome.reason === 'LIMIT_REACHED'
              ? `Đã đạt tối đa 10 sản phẩm trong giỏ (giữ nguyên số đang chọn).`
              : 'Sản phẩm hiện không thể thêm vào giỏ.'),
        },
      }));
    }
  };

  const handleHeaderAiShortcut = () => {
    if (products.length === 1) {
      onClose();
      onAskSimilarAi(products[0]);
      return;
    }
    const chosen = products.find((p) => p.id === selectedForAiId);
    if (chosen) {
      onClose();
      onAskSimilarAi(chosen);
      return;
    }
    setRowFeedback((prev) => ({
      ...prev,
      __ai_pick__: {
        tone: 'warning',
        text: 'Video có nhiều sản phẩm — hãy bấm nút "Tương tự AI" trên đúng món bạn muốn hỏi.',
      },
    }));
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.modalBackdrop}>
        <Pressable
          style={{ flex: 1 }}
          onPress={onClose}
          accessibilityLabel="Đóng danh sách sản phẩm"
        />
        <View style={[styles.sheetBox, { paddingBottom: sheetBottomPad }]}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sheetTitle}>
                Sản phẩm trong video ({products.length})
              </Text>
              <Text style={styles.sheetSub}>
                Chọn số lượng riêng từng món · Giữ bản nháp trong phiên
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TouchableOpacity
                onPress={handleHeaderAiShortcut}
                style={styles.sheetAiShortcut}
                accessibilityRole="button"
                accessibilityLabel="Mở Trợ lý AI tìm món tương tự"
              >
                <Ionicons name="sparkles" size={13} color={Palette.primaryDark} />
                <Text style={styles.sheetAiShortcutText}>AI Gợi ý</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={onClose}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Đóng"
                style={styles.closeBtn}
              >
                <Ionicons name="close" size={22} color={Palette.text} />
              </TouchableOpacity>
            </View>
          </View>

          {rowFeedback.__ai_pick__ && (
            <View style={styles.bannerWarn}>
              <Ionicons name="information-circle" size={15} color={Palette.warning} />
              <Text style={styles.bannerWarnText}>{rowFeedback.__ai_pick__.text}</Text>
            </View>
          )}

          <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: 12 }}>
            {products.map((prod) => {
              const rowQty = getVideoProductDraftQty(draftQuantities, videoId, prod.id);
              const existingInCart = cartItems.find((c) => c.product_id === prod.id)?.quantity ?? 0;
              const lineTotal = Math.round(Number(prod.price_amount)) * rowQty;
              const compared = savedCompareIds.includes(prod.id);
              const fb = rowFeedback[prod.id];

              return (
                <View key={`${videoId}::${prod.id}`} style={styles.sheetProductCard}>
                  <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                    <ProductVisual
                      productId={prod.id}
                      categoryId={prod.category_id}
                      size={56}
                      iconSize={26}
                      borderRadius={Radius.md}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sheetProdName}>{prod.name}</Text>
                      <View style={styles.priceLine}>
                        <Text style={styles.sheetProdPrice}>{formatVND(prod.price_amount)}</Text>
                        <Text style={styles.lineSubtotal}>
                          Tạm tính: {formatVND(lineTotal)}
                        </Text>
                      </View>
                      <View style={styles.stockMetaRow}>
                        <Text
                          style={[
                            styles.sheetProdStock,
                            !prod.in_stock && { color: Palette.error },
                          ]}
                        >
                          {prod.in_stock ? 'Còn hàng (Demo)' : 'Tạm hết hàng'}
                        </Text>
                        {existingInCart > 0 && (
                          <Text style={styles.inCartBadge}>
                            Đã có {existingInCart} trong giỏ
                          </Text>
                        )}
                      </View>
                    </View>
                  </View>

                  <View style={styles.sheetActions}>
                    <View style={styles.qtyControl}>
                      <TouchableOpacity
                        onPress={() => onChangeDraftQty(videoId, prod.id, Math.max(1, rowQty - 1))}
                        disabled={rowQty <= 1}
                        style={[styles.qtyBtn, rowQty <= 1 && { opacity: 0.4 }]}
                        accessibilityRole="button"
                        accessibilityLabel={`Giảm số lượng ${prod.name}`}
                      >
                        <Ionicons name="remove" size={16} color={Palette.text} />
                      </TouchableOpacity>
                      <Text
                        style={styles.qtyVal}
                        accessibilityLabel={`Số lượng ${prod.name}: ${rowQty}`}
                      >
                        {rowQty}
                      </Text>
                      <TouchableOpacity
                        onPress={() => onChangeDraftQty(videoId, prod.id, Math.min(10, rowQty + 1))}
                        disabled={rowQty >= 10}
                        style={[styles.qtyBtn, rowQty >= 10 && { opacity: 0.4 }]}
                        accessibilityRole="button"
                        accessibilityLabel={`Tăng số lượng ${prod.name}`}
                      >
                        <Ionicons name="add" size={16} color={Palette.text} />
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                      disabled={!prod.in_stock}
                      onPress={() => handleRowAdd(prod)}
                      style={[styles.addCartBtn, !prod.in_stock && { opacity: 0.45 }]}
                      accessibilityRole="button"
                      accessibilityLabel={`Thêm ${rowQty} ${prod.name} vào giỏ`}
                    >
                      <Text style={styles.addCartBtnText}>
                        {prod.in_stock ? `Thêm giỏ (${rowQty})` : 'Hết hàng'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => addProductToGiftBox(prod.id)}
                      disabled={!prod.in_stock}
                      style={[styles.compareIconBtn, !prod.in_stock && { opacity: 0.45 }]}
                      accessibilityRole="button"
                      accessibilityLabel={`Thêm ${prod.name} vào Hộp quà`}
                    >
                      <Ionicons name="gift-outline" size={18} color={palette.primary} />
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => toggleWishlist(prod.id, prod.name)}
                      style={styles.compareIconBtn}
                      accessibilityRole="button"
                      accessibilityLabel={
                        isWishlisted(prod.id) ? `Bỏ lưu ${prod.name}` : `Lưu ${prod.name} vào Đã lưu`
                      }
                    >
                      <Ionicons
                        name={isWishlisted(prod.id) ? 'heart' : 'heart-outline'}
                        size={18}
                        color={isWishlisted(prod.id) ? palette.saved : palette.ink}
                      />
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => onToggleCompare(prod.id)}
                      style={[
                        styles.compareIconBtn,
                        compared && {
                          backgroundColor: Palette.primaryLight,
                          borderColor: Palette.primary,
                        },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={compared ? `Bỏ so sánh ${prod.name}` : `So sánh ${prod.name}`}
                      accessibilityState={{ selected: compared }}
                    >
                      <Ionicons
                        name={compared ? 'checkmark-circle' : 'git-compare-outline'}
                        size={18}
                        color={compared ? Palette.primary : Palette.text}
                      />
                    </TouchableOpacity>
                  </View>

                  <View style={styles.secondaryRow}>
                    <TouchableOpacity
                      onPress={() => {
                        setSelectedForAiId(prod.id);
                        onClose();
                        onAskSimilarAi(prod);
                      }}
                      style={styles.similarAiBtn}
                      accessibilityRole="button"
                      accessibilityLabel={`Tìm món tương tự ${prod.name} trong ngân sách`}
                    >
                      <Ionicons name="sparkles-outline" size={14} color={Palette.primaryDark} />
                      <Text style={styles.similarAiText}>Tìm tương tự trong ngân sách</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => onOpenProduct(prod)}
                      style={styles.detailOutlineBtn}
                      accessibilityRole="button"
                      accessibilityLabel={`Xem chi tiết ${prod.name}`}
                    >
                      <Text style={styles.detailOutlineText}>Chi tiết</Text>
                    </TouchableOpacity>
                  </View>

                  {fb && (
                    <View
                      style={[
                        styles.rowFeedbackBox,
                        fb.tone === 'success'
                          ? styles.fbSuccess
                          : fb.tone === 'warning'
                            ? styles.fbWarn
                            : styles.fbError,
                      ]}
                    >
                      <Text style={styles.rowFeedbackText}>{fb.text}</Text>
                      {fb.tone === 'success' && (
                        <View style={styles.fbActions}>
                          <TouchableOpacity
                            onPress={() => {
                              onClose();
                              router.push('/(tabs)/cart');
                            }}
                            style={styles.fbCartLink}
                            accessibilityRole="button"
                          >
                            <Text style={styles.fbCartLinkText}>Xem giỏ →</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() =>
                              setRowFeedback((prev) => {
                                const next = { ...prev };
                                delete next[prod.id];
                                return next;
                              })
                            }
                            style={styles.fbContinueLink}
                            accessibilityRole="button"
                          >
                            <Text style={styles.fbContinueText}>Tiếp tục xem</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  )}
                </View>
              );
            })}
          </ScrollView>

          {savedCompareIds.length >= 2 && (
            <TouchableOpacity
              onPress={() => {
                onClose();
                router.push('/research/compare');
              }}
              style={styles.compareFooterBar}
              accessibilityRole="button"
            >
              <Ionicons name="git-compare" size={16} color={Palette.white} />
              <Text style={styles.compareFooterText}>
                Mở bảng So sánh ({savedCompareIds.length} sản phẩm) →
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.58)',
    justifyContent: 'flex-end',
  },
  sheetBox: {
    backgroundColor: Palette.surface,
    borderTopLeftRadius: Radius.xxl,
    borderTopRightRadius: Radius.xxl,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    maxHeight: '84%',
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 99,
    backgroundColor: Palette.border,
    alignSelf: 'center',
    marginBottom: 10,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: Spacing.md,
    marginBottom: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
    gap: 8,
  },
  sheetTitle: { fontSize: 16, fontWeight: '800', color: Palette.text },
  sheetSub: { fontSize: 11, color: Palette.muted, marginTop: 2 },
  closeBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  sheetAiShortcut: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Palette.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radius.pill,
  },
  sheetAiShortcutText: { fontSize: 11, fontWeight: '700', color: Palette.primaryDark },
  bannerWarn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Palette.warningBg,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
  },
  bannerWarnText: { flex: 1, fontSize: 12, fontWeight: '600', color: Palette.warning },
  sheetProductCard: {
    backgroundColor: Palette.background,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: Spacing.md,
    gap: 10,
  },
  sheetProdName: { fontSize: 14, fontWeight: '700', color: Palette.text },
  priceLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 2,
    flexWrap: 'wrap',
  },
  sheetProdPrice: { fontSize: 14, fontWeight: '800', color: Palette.primaryDark },
  lineSubtotal: { fontSize: 12, fontWeight: '700', color: Palette.textSecondary },
  stockMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 3,
    flexWrap: 'wrap',
  },
  sheetProdStock: { fontSize: 11, color: Palette.success, fontWeight: '600' },
  inCartBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: Palette.primaryDark,
    backgroundColor: Palette.primaryLight,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.pill,
  },
  sheetActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qtyControl: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.sm,
  },
  qtyBtn: {
    minWidth: 40,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyVal: { width: 24, textAlign: 'center', fontWeight: '800', color: Palette.text, fontSize: 13 },
  addCartBtn: {
    flex: 1,
    minHeight: 44,
    backgroundColor: Palette.obsidian,
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addCartBtnText: { color: Palette.white, fontSize: 12, fontWeight: '700' },
  compareIconBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  similarAiBtn: {
    flex: 1,
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: Radius.sm,
    backgroundColor: Palette.primaryLight,
    paddingHorizontal: 10,
  },
  similarAiText: { fontSize: 11, fontWeight: '700', color: Palette.primaryDark },
  detailOutlineBtn: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailOutlineText: { fontSize: 12, fontWeight: '700', color: Palette.text },
  rowFeedbackBox: {
    borderRadius: Radius.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
  },
  fbSuccess: { backgroundColor: Palette.successBg },
  fbWarn: { backgroundColor: Palette.warningBg },
  fbError: { backgroundColor: Palette.errorBg },
  rowFeedbackText: { fontSize: 12, fontWeight: '600', color: Palette.text },
  fbActions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  fbCartLink: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.sm,
    backgroundColor: Palette.primary,
  },
  fbCartLinkText: { color: Palette.white, fontSize: 11, fontWeight: '700' },
  fbContinueLink: { paddingVertical: 5 },
  fbContinueText: { color: Palette.textSecondary, fontSize: 11, fontWeight: '700' },
  compareFooterBar: {
    marginTop: 6,
    minHeight: 44,
    borderRadius: Radius.md,
    backgroundColor: Palette.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  compareFooterText: { color: Palette.white, fontSize: 13, fontWeight: '700' },
});
