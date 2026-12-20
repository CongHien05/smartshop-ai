import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAppStore } from '@/features/store/app-store';
import { useNoel } from '@/lib/noel/noel-store';
import { EmptyStateView, ProductVisual } from '@/components/ui/MobileUI';
import { LAYOUT_MAX_WIDTH } from '@/lib/ui/responsive';
import { formatVND } from '@/lib/utils';
import { Radius, Shadows, Spacing } from '@/theme/tokens';

export default function WishlistScreen() {
  const { addToCart } = useAppStore();
  const {
    isDemoMode,
    activeGiftCatalog,
    palette,
    wishlistIds,
    toggleWishlist,
    lastRemovedWishlistId,
    undoLastWishlistRemoval,
    addProductToGiftBox,
    storageNotice,
  } = useNoel();

  const savedProducts = wishlistIds
    .map((id) => activeGiftCatalog.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.page }]} edges={['top', 'bottom']}>
      <View style={[styles.topBar, { backgroundColor: palette.page, borderBottomColor: palette.line }]}>
        <TouchableOpacity
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          style={[styles.iconBtn, { backgroundColor: palette.surface, borderColor: palette.line }]}
        >
          <Ionicons name="arrow-back" size={20} color={palette.ink} />
        </TouchableOpacity>
        <Text style={[styles.topTitle, { color: palette.ink }]}>Đã lưu ({savedProducts.length})</Text>
        <TouchableOpacity
          onPress={() => router.push('/gifts/box')}
          accessibilityRole="button"
          accessibilityLabel="Mở hộp quà"
          style={[styles.iconBtn, { backgroundColor: palette.surface, borderColor: palette.line }]}
        >
          <Ionicons name="gift-outline" size={20} color={palette.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {!isDemoMode && activeGiftCatalog.length === 0 ? (
          <Text style={[styles.noteText, { color: palette.saved }]}>
            Chế độ Real API: Chưa có dữ liệu sản phẩm thật từ Backend cho danh sách đã lưu (không dùng danh mục Demo).
          </Text>
        ) : null}

        {lastRemovedWishlistId && (
          <View style={[styles.undoBar, { backgroundColor: palette.heroSurface }]}>
            <Text style={{ color: palette.heroInk, fontSize: 13, flex: 1 }}>
              Vừa bỏ lưu 1 sản phẩm khỏi danh sách.
            </Text>
            <TouchableOpacity
              onPress={undoLastWishlistRemoval}
              accessibilityRole="button"
              style={[styles.undoBtn, { backgroundColor: palette.heroAction }]}
            >
              <Text style={{ color: palette.onHeroAction, fontWeight: '800', fontSize: 12 }}>
                Hoàn tác
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {storageNotice ? (
          <Text style={[styles.noteText, { color: palette.muted }]}>{storageNotice}</Text>
        ) : (
          <Text style={[styles.noteText, { color: palette.muted }]}>
            Danh sách Đã lưu được lưu cục bộ trên thiết bị theo phiên tài khoản hiện tại (tách biệt với So sánh).
          </Text>
        )}

        {savedProducts.length === 0 ? (
          <EmptyStateView
            icon="heart-outline"
            title="Chưa có món quà nào được lưu"
            description="Chạm biểu tượng trái tim trên bất kỳ sản phẩm nào để lưu lại xem sau hoặc ghép hộp quà."
            actionLabel="Tìm quà ngay"
            onAction={() => router.push('/gifts' as Href)}
          />
        ) : (
          <View style={{ gap: 12 }}>
            {savedProducts.map((prod) => (
              <View
                key={prod.id}
                style={[
                  styles.card,
                  { backgroundColor: palette.surface, borderColor: palette.line },
                  Shadows.card,
                ]}
              >
                <TouchableOpacity
                  onPress={() => router.push(`/product/${prod.id}`)}
                  style={{ flexDirection: 'row', gap: 12, alignItems: 'center', flex: 1 }}
                  accessibilityRole="button"
                  accessibilityLabel={`Xem chi tiết ${prod.name}`}
                >
                  <ProductVisual
                    productId={prod.id}
                    categoryId={prod.category_id}
                    imageUrl={prod.thumbnail_url}
                    size={68}
                    borderRadius={Radius.md}
                  />
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={[styles.prodName, { color: palette.ink }]} numberOfLines={2}>
                      {prod.name}
                    </Text>
                    <Text style={[styles.prodPrice, { color: palette.primary }]}>
                      {formatVND(prod.price_amount)}
                    </Text>
                    {!prod.in_stock && (
                      <Text style={{ color: palette.saved, fontSize: 11, fontWeight: '700' }}>
                        Tạm hết hàng
                      </Text>
                    )}
                  </View>
                </TouchableOpacity>

                <View style={styles.cardActions}>
                  <TouchableOpacity
                    onPress={() => addProductToGiftBox(prod.id)}
                    disabled={!prod.in_stock}
                    style={[
                      styles.actionPill,
                      {
                        backgroundColor: prod.in_stock ? palette.primaryLight : palette.surfaceMuted,
                      },
                    ]}
                  >
                    <Ionicons name="gift-outline" size={14} color={palette.primary} />
                    <Text style={[styles.actionText, { color: palette.primary }]}>Hộp quà</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => addToCart(prod, 1)}
                    disabled={!prod.in_stock}
                    style={[
                      styles.actionPill,
                      {
                        backgroundColor: prod.in_stock ? palette.primary : palette.surfaceMuted,
                      },
                    ]}
                  >
                    <Ionicons name="cart-outline" size={14} color={palette.onPrimary} />
                    <Text style={[styles.actionText, { color: palette.onPrimary }]}>+ Giỏ</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => toggleWishlist(prod.id, prod.name)}
                    accessibilityRole="button"
                    accessibilityLabel={`Bỏ lưu ${prod.name}`}
                    style={[styles.removeHeart, { borderColor: palette.line }]}
                  >
                    <Ionicons name="heart" size={17} color={palette.saved} />
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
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
  content: {
    padding: Spacing.lg,
    gap: 14,
    paddingBottom: 40,
    width: '100%',
    maxWidth: LAYOUT_MAX_WIDTH.form,
    alignSelf: 'center',
  },
  undoBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: Radius.lg,
  },
  undoBtn: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteText: { fontSize: 12, lineHeight: 17 },
  card: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 12,
    gap: 12,
  },
  prodName: { fontSize: 14, fontWeight: '700', lineHeight: 19 },
  prodPrice: { fontSize: 15, fontWeight: '900' },
  cardActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  actionPill: {
    flex: 1,
    minHeight: 40,
    borderRadius: Radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  actionText: { fontSize: 12, fontWeight: '800' },
  removeHeart: {
    width: 40,
    height: 40,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
