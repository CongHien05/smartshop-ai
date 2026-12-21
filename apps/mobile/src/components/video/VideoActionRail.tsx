import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Spacing } from '@/theme/tokens';

interface VideoActionRailProps {
  shopName: string;
  liked: boolean;
  linkedProductCount: number;
  askAvailable: boolean;
  pinCount?: number;
  bottomOffset?: number;
  onOpenShop: () => void;
  onToggleLike: () => void;
  onOpenProducts: () => void;
  onOpenAsk: () => void;
  onPinMoment?: () => void;
}

export default function VideoActionRail({
  shopName,
  liked,
  linkedProductCount,
  askAvailable,
  pinCount = 0,
  bottomOffset = 132,
  onOpenShop,
  onToggleLike,
  onOpenProducts,
  onOpenAsk,
  onPinMoment,
}: VideoActionRailProps) {
  return (
    <View style={[styles.actionRail, { bottom: bottomOffset }]}>
      <TouchableOpacity
        onPress={onOpenShop}
        style={styles.railBtn}
        accessibilityRole="button"
        accessibilityLabel={`Xem cửa hàng ${shopName}`}
        testID="video-rail-shop"
      >
        <View style={styles.shopAvatar}>
          <Text style={styles.shopAvatarText}>{shopName.charAt(0).toUpperCase() || 'S'}</Text>
          <View style={styles.shopPlusBadge}>
            <Ionicons name="storefront" size={9} color={Palette.white} />
          </View>
        </View>
        <Text style={styles.railLabel}>Shop</Text>
      </TouchableOpacity>

      <TouchableOpacity
        onPress={onToggleLike}
        style={styles.railBtn}
        accessibilityRole="button"
        accessibilityLabel={liked ? 'Bỏ thích video' : 'Thích video'}
        accessibilityState={{ selected: liked }}
        testID="video-rail-like"
      >
        <View
          style={[
            styles.railCircle,
            liked && { backgroundColor: 'rgba(225,29,72,0.42)', borderColor: '#FB7185' },
          ]}
        >
          <Ionicons
            name={liked ? 'heart' : 'heart-outline'}
            size={24}
            color={liked ? '#FB7185' : Palette.white}
          />
        </View>
        <Text style={styles.railLabel}>{liked ? 'Đã thích' : 'Thích'}</Text>
      </TouchableOpacity>

      {linkedProductCount > 0 && (
        <TouchableOpacity
          onPress={onOpenProducts}
          style={styles.railBtn}
          accessibilityRole="button"
          accessibilityLabel={`Mở danh sách ${linkedProductCount} sản phẩm trong video`}
          testID="video-rail-products"
        >
          <View style={styles.railCircle}>
            <Ionicons name="bag-handle-outline" size={22} color={Palette.white} />
            <View style={styles.countDot}>
              <Text style={styles.countDotText}>{linkedProductCount}</Text>
            </View>
          </View>
          <Text style={styles.railLabel}>Sản phẩm</Text>
        </TouchableOpacity>
      )}

      {onPinMoment && (
        <TouchableOpacity
          onPress={onPinMoment}
          style={styles.railBtn}
          accessibilityRole="button"
          accessibilityLabel="Ghim khoảnh khắc hiện tại của video"
          testID="video-rail-pin"
        >
          <View style={styles.railCircle}>
            <Ionicons name="bookmark-outline" size={21} color={Palette.white} />
            {pinCount > 0 && (
              <View style={styles.countDot}>
                <Text style={styles.countDotText}>{pinCount}</Text>
              </View>
            )}
          </View>
          <Text style={styles.railLabel}>Ghim</Text>
        </TouchableOpacity>
      )}

      {askAvailable && (
        <TouchableOpacity
          onPress={onOpenAsk}
          style={styles.railBtn}
          accessibilityRole="button"
          accessibilityLabel="Hỏi về khoảnh khắc đang xem"
          testID="video-rail-ask"
        >
          <View style={styles.railCircle}>
            <Ionicons name="chatbubble-ellipses-outline" size={21} color={Palette.white} />
          </View>
          <Text style={styles.railLabel}>Hỏi video</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  actionRail: {
    position: 'absolute',
    right: Spacing.md,
    alignItems: 'center',
    gap: 14,
    zIndex: 10,
  },
  railBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minWidth: 48,
    minHeight: 48,
  },
  shopAvatar: {
    width: 46,
    height: 46,
    borderRadius: 999,
    backgroundColor: Palette.primary,
    borderWidth: 2,
    borderColor: Palette.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shopPlusBadge: {
    position: 'absolute',
    bottom: -4,
    width: 18,
    height: 18,
    borderRadius: 99,
    backgroundColor: Palette.rose,
    borderWidth: 1.5,
    borderColor: Palette.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shopAvatarText: { color: Palette.white, fontWeight: '800', fontSize: 16 },
  railCircle: {
    width: 46,
    height: 46,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.68)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countDot: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 99,
    backgroundColor: Palette.primary,
    borderWidth: 1.5,
    borderColor: Palette.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countDotText: { color: Palette.white, fontSize: 10, fontWeight: '800' },
  railLabel: {
    color: Palette.white,
    fontSize: 10,
    fontWeight: '700',
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
});
