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
import type { ProductDetail } from '@/lib/types';
import { isRealModeConfigured } from '@/lib/api/client';
import { getMobileItemQty, setMobileItemQty } from '@/lib/commerce/v8-helpers';
import { formatVND } from '@/lib/utils';
import { Palette, Radius, Spacing } from '@/theme/tokens';
import { ProductVisual } from '@/components/ui/MobileUI';

interface VideoProductSheetProps {
  visible: boolean;
  products: ProductDetail[];
  savedCompareIds: string[];
  sheetBottomPad: number;
  onClose: () => void;
  onAddToCart: (product: ProductDetail, qty: number) => void;
  onBuyNow?: (product: ProductDetail, qty: number) => void;
  onOpenProduct: (product: ProductDetail) => void;
  onToggleCompare: (productId: string) => void;
}

export default function VideoProductSheet({
  visible,
  products,
  savedCompareIds,
  sheetBottomPad,
  onClose,
  onAddToCart,
  onBuyNow,
  onOpenProduct,
  onToggleCompare,
}: VideoProductSheetProps) {
  const [qtyByProductId, setQtyByProductId] = useState<Record<string, number>>({});
  const real = isRealModeConfigured();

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
            <Text style={styles.sheetTitle}>
              Sản phẩm trong video ({products.length})
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <TouchableOpacity
                onPress={() => {
                  onClose();
                  router.push('/(tabs)/ai');
                }}
                style={styles.sheetAiShortcut}
                accessibilityRole="button"
                accessibilityLabel="Mở Trợ lý AI"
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

          <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: 12 }}>
            {products.map((prod) => {
              const compared = savedCompareIds.includes(prod.id);
              const qty = getMobileItemQty(qtyByProductId, prod.id);
              return (
                <View key={prod.id} style={styles.sheetProductCard}>
                  <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                    <ProductVisual
                      productId={prod.id}
                      categoryId={prod.category_id}
                      thumbnailUrl={prod.thumbnail_url}
                      size={56}
                      iconSize={26}
                      borderRadius={Radius.md}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sheetProdName}>{prod.name}</Text>
                      <Text style={styles.sheetProdPrice}>{formatVND(prod.price_amount)}</Text>
                      <Text
                        style={[
                          styles.sheetProdStock,
                          !prod.in_stock && { color: Palette.error },
                        ]}
                      >
                        {prod.in_stock ? (real ? 'Còn hàng' : 'Còn hàng (Demo)') : 'Tạm hết hàng'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.sheetActions}>
                    <View style={styles.qtyControl}>
                      <TouchableOpacity
                        onPress={() =>
                          setQtyByProductId((prev) => setMobileItemQty(prev, prod.id, qty - 1))
                        }
                        style={styles.qtyBtn}
                        accessibilityRole="button"
                        accessibilityLabel={`Giảm số lượng ${prod.name}`}
                      >
                        <Ionicons name="remove" size={15} color={Palette.text} />
                      </TouchableOpacity>
                      <Text style={styles.qtyVal}>{qty}</Text>
                      <TouchableOpacity
                        onPress={() =>
                          setQtyByProductId((prev) => setMobileItemQty(prev, prod.id, qty + 1))
                        }
                        style={styles.qtyBtn}
                        accessibilityRole="button"
                        accessibilityLabel={`Tăng số lượng ${prod.name}`}
                      >
                        <Ionicons name="add" size={15} color={Palette.text} />
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                      disabled={!prod.in_stock}
                      onPress={() => onAddToCart(prod, qty)}
                      style={[styles.addCartBtn, !prod.in_stock && { opacity: 0.45 }]}
                      accessibilityRole="button"
                      accessibilityLabel={`Thêm ${prod.name} vào giỏ`}
                    >
                      <Text style={styles.addCartBtnText}>
                        {prod.in_stock ? '+ Giỏ' : 'Hết hàng'}
                      </Text>
                    </TouchableOpacity>

                    {onBuyNow && prod.in_stock && (
                      <TouchableOpacity
                        onPress={() => onBuyNow(prod, qty)}
                        style={styles.buyNowBtn}
                        accessibilityRole="button"
                        accessibilityLabel={`Mua ngay ${prod.name}`}
                      >
                        <Text style={styles.addCartBtnText}>Mua ngay</Text>
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity
                      onPress={() => onToggleCompare(prod.id)}
                      style={[
                        styles.compareIconBtn,
                        compared && { backgroundColor: Palette.primaryLight, borderColor: Palette.primary },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={compared ? 'Bỏ so sánh' : 'Thêm vào so sánh'}
                      accessibilityState={{ selected: compared }}
                    >
                      <Ionicons
                        name={compared ? 'checkmark-circle' : 'git-compare-outline'}
                        size={17}
                        color={compared ? Palette.primary : Palette.text}
                      />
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
    backgroundColor: 'rgba(0,0,0,0.58)',
    justifyContent: 'flex-end',
  },
  sheetBox: {
    backgroundColor: Palette.surface,
    borderTopLeftRadius: Radius.xxl,
    borderTopRightRadius: Radius.xxl,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    maxHeight: '78%',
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
    marginBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
    gap: 8,
  },
  sheetTitle: { fontSize: 16, fontWeight: '800', color: Palette.text, flex: 1 },
  closeBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  sheetAiShortcut: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Palette.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: Radius.pill,
  },
  sheetAiShortcutText: { fontSize: 11, fontWeight: '700', color: Palette.primaryDark },
  sheetProductCard: {
    backgroundColor: Palette.background,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: Spacing.md,
    gap: 10,
  },
  sheetProdName: { fontSize: 14, fontWeight: '700', color: Palette.text },
  sheetProdPrice: { fontSize: 14, fontWeight: '800', color: Palette.primaryDark, marginTop: 2 },
  sheetProdStock: { fontSize: 11, color: '#0D9488', fontWeight: '600', marginTop: 2 },
  sheetActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qtyControl: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.sm,
  },
  qtyBtn: { paddingHorizontal: 10, paddingVertical: 10 },
  qtyVal: { width: 22, textAlign: 'center', fontWeight: '700', color: Palette.text, fontSize: 13 },
  addCartBtn: {
    flex: 1,
    backgroundColor: Palette.obsidian,
    paddingVertical: 11,
    borderRadius: Radius.sm,
    alignItems: 'center',
  },
  buyNowBtn: {
    backgroundColor: Palette.primary,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: Radius.sm,
    alignItems: 'center',
  },
  addCartBtnText: { color: Palette.white, fontSize: 12, fontWeight: '700' },
  compareIconBtn: {
    width: 40,
    height: 40,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailOutlineBtn: {
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.surface,
    paddingHorizontal: 11,
    paddingVertical: 10,
    borderRadius: Radius.sm,
  },
  detailOutlineText: { color: Palette.text, fontSize: 12, fontWeight: '700' },
});
