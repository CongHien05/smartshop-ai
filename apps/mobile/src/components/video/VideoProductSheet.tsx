import React, { useRef, useState } from 'react';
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
import { MOCK_SHOPS } from '@/lib/mocks/catalog';
import { formatVND } from '@/lib/utils';
import { Radius, Spacing } from '@/theme/tokens';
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
  onOpenTrustLens?: () => void;
}

const ATTRIBUTE_LABELS: Record<string, string> = {
  anc: 'Chống ồn ANC',
  bluetooth: 'Bluetooth',
  battery: 'Pin',
  display: 'Màn hình',
  waterproof: 'Kháng nước',
  power: 'Công suất',
  material: 'Chất liệu',
  capacity: 'Dung tích',
  weight: 'Trọng lượng',
};

function extractCatalogSpecChips(prod: ProductDetail): string[] {
  const attrs = prod.attributes ?? {};
  const chips: string[] = [];
  for (const [k, rawVal] of Object.entries(attrs)) {
    if (k === 'brand' || k === 'sizes' || k === 'colors') continue;
    const val = Array.isArray(rawVal) ? rawVal.join(', ') : String(rawVal ?? '').trim();
    if (!val) continue;
    if (k === 'anc' && val.toLowerCase() === 'có') {
      chips.push('Chống ồn ANC');
    } else if (k === 'battery') {
      chips.push(`Pin ${val}`);
    } else if (k === 'bluetooth') {
      chips.push(`Bluetooth ${val}`);
    } else if (k === 'waterproof') {
      chips.push(val);
    } else if (k === 'display') {
      chips.push(val);
    } else if (k === 'power') {
      chips.push(`Công suất ${val}`);
    } else {
      const label = ATTRIBUTE_LABELS[k];
      chips.push(label ? `${label} ${val}` : val);
    }
    if (chips.length >= 4) break;
  }
  return chips;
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
  onOpenTrustLens,
}: VideoProductSheetProps) {
  const [rowFeedback, setRowFeedback] = useState<
    Record<string, { tone: 'success' | 'warning' | 'error'; text: string }>
  >({});
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  const addLockRef = useRef<Record<string, number>>({});
  const { isDemoMode, isWishlisted, toggleWishlist, addProductToGiftBox } = useNoel();

  const handleRowAdd = (prod: ProductDetail) => {
    const now = Date.now();
    if (now - (addLockRef.current[prod.id] ?? 0) < 350) return;
    addLockRef.current[prod.id] = now;

    const qty = getVideoProductDraftQty(draftQuantities, videoId, prod.id);
    const outcome = onAddToCart(prod, qty);
    if (outcome.ok && outcome.addedQty > 0) {
      onResetDraftQty(videoId, prod.id);
      setJustAddedId(prod.id);
      setTimeout(() => {
        setJustAddedId((curr) => (curr === prod.id ? null : curr));
      }, 1400);
      setRowFeedback((prev) => ({
        ...prev,
        [prod.id]: {
          tone: 'success',
          text: `Đã thêm ${outcome.addedQty} sản phẩm (hiện có ${outcome.nextQty}/10 trong giỏ).`,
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
              ? 'Đã đạt tối đa 10 sản phẩm/SKU trong giỏ (giữ nguyên số đang chọn).'
              : 'Sản phẩm hiện hết hàng hoặc không thể thêm vào giỏ.'),
        },
      }));
    }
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
          accessibilityLabel="Đóng ngăn sản phẩm"
        />
        <View style={[styles.sheetBox, { paddingBottom: Math.max(sheetBottomPad, 18) }]}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>
              {products.length > 1 ? `Trong video (${products.length})` : 'Trong video'}
            </Text>
            <TouchableOpacity
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Đóng sản phẩm"
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 8 }}>
            {products.map((prod) => {
              const rowQty = getVideoProductDraftQty(draftQuantities, videoId, prod.id);
              const existingInCart =
                cartItems.find((c) => c.product_id === prod.id)?.quantity ?? 0;
              const lineTotal = Math.round(Number(prod.price_amount)) * rowQty;
              const compared = savedCompareIds.includes(prod.id);
              const wishlisted = isWishlisted(prod.id);
              const fb = rowFeedback[prod.id];
              const isJustAdded = justAddedId === prod.id;
              const shop = MOCK_SHOPS.find((s) => s.id === prod.shop_id);
              const specChips = extractCatalogSpecChips(prod);

              return (
                <View key={prod.id} style={styles.productBlock}>
                  {/* Top Hero Row: Studio Photo + Name + Lime Price + Shop */}
                  <TouchableOpacity
                    activeOpacity={0.86}
                    onPress={() => {
                      onClose();
                      onOpenProduct(prod);
                    }}
                    style={styles.heroRow}
                    accessibilityRole="button"
                    accessibilityLabel={`Xem chi tiết ${prod.name}`}
                  >
                    <ProductVisual
                      productId={prod.id}
                      categoryId={prod.category_id}
                      imageUrl={prod.thumbnail_url}
                      isDemoMode={isDemoMode}
                      size={84}
                      borderRadius={16}
                    />
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={styles.prodName} numberOfLines={2}>
                        {prod.name}
                      </Text>
                      <Text style={styles.prodPrice}>{formatVND(prod.price_amount)}</Text>
                      <Text style={styles.prodShop} numberOfLines={1}>
                        {shop?.name ?? prod.shop_id}
                        {existingInCart > 0 ? ` · Đang có ${existingInCart}/10` : ''}
                      </Text>
                    </View>
                  </TouchableOpacity>

                  {/* Real Catalog Spec Chips */}
                  {specChips.length > 0 && (
                    <View style={styles.specRow}>
                      {specChips.map((chip) => (
                        <View key={chip} style={styles.specChip}>
                          <Text style={styles.specChipText}>{chip}</Text>
                        </View>
                      ))}
                      {!prod.in_stock && (
                        <View style={styles.oosChip}>
                          <Text style={styles.oosChipText}>Tạm hết hàng</Text>
                        </View>
                      )}
                    </View>
                  )}

                  {/* TrustLens Catalog Provenance Row */}
                  <TouchableOpacity
                    onPress={() => {
                      if (onOpenTrustLens) {
                        onClose();
                        onOpenTrustLens();
                      }
                    }}
                    style={styles.trustRow}
                    accessibilityRole="button"
                    accessibilityLabel="Xem nguồn thông tin sản phẩm trên TrustLens"
                  >
                    <Ionicons name="shield-checkmark-outline" size={18} color="#BCBCC5" />
                    <Text style={styles.trustRowText}>
                      {isDemoMode
                        ? 'Thông số từ danh mục Demo'
                        : 'Thông số từ danh mục cửa hàng'}
                    </Text>
                    <Ionicons name="chevron-forward" size={16} color="#8E8F99" />
                  </TouchableOpacity>

                  {/* Quantity & Secondary Actions Row (Detail, Wishlist, Compare, Gift Box) */}
                  <View style={styles.utilityRow}>
                    <View style={styles.qtyControl}>
                      <TouchableOpacity
                        onPress={() =>
                          onChangeDraftQty(videoId, prod.id, Math.max(1, rowQty - 1))
                        }
                        disabled={!prod.in_stock || rowQty <= 1}
                        accessibilityRole="button"
                        accessibilityLabel={`Giảm số lượng ${prod.name}`}
                        style={[styles.qtyBtn, (!prod.in_stock || rowQty <= 1) && { opacity: 0.35 }]}
                      >
                        <Ionicons name="remove" size={16} color="#FFFFFF" />
                      </TouchableOpacity>
                      <Text style={styles.qtyNum}>{rowQty}</Text>
                      <TouchableOpacity
                        onPress={() =>
                          onChangeDraftQty(videoId, prod.id, Math.min(10, rowQty + 1))
                        }
                        disabled={!prod.in_stock || rowQty >= 10}
                        accessibilityRole="button"
                        accessibilityLabel={`Tăng số lượng ${prod.name}`}
                        style={[styles.qtyBtn, (!prod.in_stock || rowQty >= 10) && { opacity: 0.35 }]}
                      >
                        <Ionicons name="add" size={16} color="#FFFFFF" />
                      </TouchableOpacity>
                    </View>

                    <View style={styles.quickPillRow}>
                      <TouchableOpacity
                        onPress={() => {
                          onClose();
                          onOpenProduct(prod);
                        }}
                        style={styles.quickPill}
                        accessibilityRole="button"
                        accessibilityLabel={`Xem chi tiết ${prod.name}`}
                      >
                        <Text style={styles.quickPillText}>Chi tiết</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => toggleWishlist(prod.id, prod.name)}
                        style={[
                          styles.quickPill,
                          wishlisted && { borderColor: '#FF375E', backgroundColor: 'rgba(255,55,94,0.16)' },
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={wishlisted ? `Bỏ lưu ${prod.name}` : `Lưu ${prod.name}`}
                      >
                        <Ionicons
                          name={wishlisted ? 'heart' : 'heart-outline'}
                          size={14}
                          color={wishlisted ? '#FF375E' : '#BCBCC5'}
                        />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => onToggleCompare(prod.id)}
                        style={[
                          styles.quickPill,
                          compared && { borderColor: '#D1FF51', backgroundColor: 'rgba(209,255,81,0.12)' },
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={compared ? `Đã so sánh ${prod.name}` : `So sánh ${prod.name}`}
                      >
                        <Ionicons
                          name="git-compare-outline"
                          size={14}
                          color={compared ? '#D1FF51' : '#BCBCC5'}
                        />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => addProductToGiftBox(prod.id)}
                        style={styles.quickPill}
                        accessibilityRole="button"
                        accessibilityLabel={`Thêm ${prod.name} vào Hộp quà`}
                      >
                        <Ionicons name="gift-outline" size={14} color="#D1FF51" />
                        <Text style={styles.quickPillText}>+ Hộp quà</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {fb && (
                    <View
                      style={[
                        styles.feedbackRow,
                        fb.tone === 'success'
                          ? styles.feedbackOk
                          : fb.tone === 'warning'
                            ? styles.feedbackWarn
                            : styles.feedbackErr,
                      ]}
                    >
                      <Ionicons
                        name={fb.tone === 'success' ? 'checkmark-circle' : 'alert-circle'}
                        size={15}
                        color={
                          fb.tone === 'success'
                            ? '#D1FF51'
                            : fb.tone === 'warning'
                              ? '#FBBF24'
                              : '#FB7185'
                        }
                      />
                      <Text style={styles.feedbackText}>{fb.text}</Text>
                      {fb.tone === 'success' && (
                        <TouchableOpacity
                          onPress={() => {
                            onClose();
                            router.push('/(tabs)/cart');
                          }}
                          style={styles.viewCartMini}
                        >
                          <Text style={styles.viewCartMiniText}>Xem giỏ</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  )}

                  {/* Signature Pulse Bottom Action Row: Sparkle AI Square + Acid Lime Add to Cart */}
                  <View style={styles.primaryActionRow}>
                    <TouchableOpacity
                      onPress={() => {
                        onClose();
                        onAskSimilarAi(prod);
                      }}
                      style={styles.aiSquareBtn}
                      accessibilityRole="button"
                      accessibilityLabel={`Hỏi AI về ${prod.name}`}
                      testID={`video-sheet-ai-${prod.id}`}
                    >
                      <Ionicons name="sparkles-outline" size={22} color="#FFFFFF" />
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => handleRowAdd(prod)}
                      disabled={!prod.in_stock}
                      activeOpacity={0.86}
                      style={[
                        styles.addLimeBtn,
                        !prod.in_stock && styles.addDisabledBtn,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`Thêm ${rowQty} ${prod.name} vào giỏ hàng`}
                      testID={`video-sheet-add-${prod.id}`}
                    >
                      <Ionicons
                        name={isJustAdded ? 'checkmark-circle' : 'bag-handle-outline'}
                        size={20}
                        color={prod.in_stock ? '#101409' : '#94A3B8'}
                      />
                      <Text
                        style={[
                          styles.addLimeText,
                          !prod.in_stock && { color: '#94A3B8' },
                        ]}
                      >
                        {!prod.in_stock
                          ? 'Hết hàng'
                          : isJustAdded
                            ? 'Đã thêm vào giỏ'
                            : rowQty > 1
                              ? `Thêm vào giỏ · ${formatVND(String(lineTotal))}`
                              : 'Thêm vào giỏ'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.52)',
    justifyContent: 'flex-end',
  },
  sheetBox: {
    backgroundColor: '#17181F',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 20,
    paddingTop: 10,
    maxHeight: '84%',
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  sheetHandle: {
    width: 42,
    height: 4,
    borderRadius: 99,
    backgroundColor: '#60616B',
    alignSelf: 'center',
    marginBottom: 12,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  sheetTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 99,
    backgroundColor: '#31323A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  productBlock: {
    gap: 12,
    paddingBottom: 6,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  prodName: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
    lineHeight: 22,
  },
  prodPrice: {
    color: '#D1FF51',
    fontSize: 21,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  prodShop: {
    color: '#BCBCC5',
    fontSize: 12.5,
    fontWeight: '500',
  },
  specRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  specChip: {
    backgroundColor: '#292B33',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  specChipText: {
    color: '#E3E3E9',
    fontSize: 12,
    fontWeight: '600',
  },
  oosChip: {
    backgroundColor: 'rgba(255,55,94,0.18)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  oosChipText: {
    color: '#FF7591',
    fontSize: 12,
    fontWeight: '700',
  },
  trustRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 2,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  trustRowText: {
    flex: 1,
    color: '#BCBCC5',
    fontSize: 13,
    fontWeight: '500',
  },
  utilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  qtyControl: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#23242D',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    overflow: 'hidden',
  },
  qtyBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyNum: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    minWidth: 28,
    textAlign: 'center',
  },
  quickPillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  quickPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 36,
    paddingHorizontal: 10,
    borderRadius: Radius.md,
    backgroundColor: '#23242D',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  quickPillText: {
    color: '#E3E3E9',
    fontSize: 11.5,
    fontWeight: '700',
  },
  feedbackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  feedbackOk: {
    backgroundColor: 'rgba(209,255,81,0.1)',
    borderColor: 'rgba(209,255,81,0.35)',
  },
  feedbackWarn: {
    backgroundColor: 'rgba(251,191,36,0.12)',
    borderColor: 'rgba(251,191,36,0.35)',
  },
  feedbackErr: {
    backgroundColor: 'rgba(251,113,133,0.12)',
    borderColor: 'rgba(251,113,133,0.35)',
  },
  feedbackText: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
  },
  viewCartMini: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    backgroundColor: '#D1FF51',
  },
  viewCartMiniText: {
    color: '#101409',
    fontSize: 11,
    fontWeight: '800',
  },
  primaryActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  aiSquareBtn: {
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor: '#303138',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addLimeBtn: {
    flex: 1,
    height: 54,
    borderRadius: 16,
    backgroundColor: '#D1FF51',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: Spacing.md,
  },
  addDisabledBtn: {
    backgroundColor: '#2B2D36',
  },
  addLimeText: {
    color: '#101409',
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
});
