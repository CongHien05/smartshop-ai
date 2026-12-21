import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatPulseClock } from '@/lib/pulse/pulse-store';

export const PULSE_LIME = '#D1FF51';
export const PULSE_HEART = '#FF375E';

interface VideoActionRailProps {
  liked: boolean;
  pinnedLatestSec: number | null;
  pinCount?: number;
  bottomOffset?: number;
  onToggleLike: () => void;
  onTogglePin: () => void;
  onOpenTrustLens: () => void;
}

/**
 * SmartShop Pulse Right Action Rail — max 3 focused controls:
 * 1) Thích / Đã thích (#FF375E coral fill on active, zero fake social counters)
 * 2) Ghim / 00:02 (#D1FF51 lime fill + timestamp on active)
 * 3) TrustLens (shield-check outline opening truthful provenance & catalog claims)
 */
export default function VideoActionRail({
  liked,
  pinnedLatestSec,
  pinCount = 0,
  bottomOffset = 136,
  onToggleLike,
  onTogglePin,
  onOpenTrustLens,
}: VideoActionRailProps) {
  const isPinned = pinnedLatestSec !== null;
  const pinLabel = isPinned
    ? pinCount > 1
      ? `${formatPulseClock(pinnedLatestSec)} (${pinCount})`
      : formatPulseClock(pinnedLatestSec)
    : 'Ghim';

  return (
    <View style={[styles.actionRail, { bottom: bottomOffset }]}>
      <TouchableOpacity
        onPress={onToggleLike}
        style={styles.railBtn}
        activeOpacity={0.78}
        accessibilityRole="button"
        accessibilityLabel={liked ? 'Bỏ thích video' : 'Thích video'}
        accessibilityState={{ selected: liked }}
        testID="video-rail-like"
      >
        <View style={styles.iconStage}>
          <Ionicons
            name="heart"
            size={30}
            color={liked ? PULSE_HEART : '#FFFFFF'}
            style={styles.iconShadow}
          />
        </View>
        <Text style={styles.railLabel}>{liked ? 'Đã thích' : 'Thích'}</Text>
      </TouchableOpacity>

      <TouchableOpacity
        onPress={onTogglePin}
        style={styles.railBtn}
        activeOpacity={0.78}
        accessibilityRole="button"
        accessibilityLabel={
          isPinned
            ? `Đã ghim mốc ${formatPulseClock(pinnedLatestSec)} · Chạm để ghim mốc hiện tại`
            : 'Ghim khoảnh khắc hiện tại'
        }
        accessibilityState={{ selected: isPinned }}
        testID="video-rail-pin"
      >
        <View style={styles.iconStage}>
          <Ionicons
            name={isPinned ? 'bookmark' : 'bookmark-outline'}
            size={28}
            color={isPinned ? PULSE_LIME : '#FFFFFF'}
            style={styles.iconShadow}
          />
        </View>
        <Text style={[styles.railLabel, isPinned && { color: PULSE_LIME }]}>
          {pinLabel}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        onPress={onOpenTrustLens}
        style={styles.railBtn}
        activeOpacity={0.78}
        accessibilityRole="button"
        accessibilityLabel="Mở TrustLens xem nguồn thông tin"
        testID="video-rail-trustlens"
      >
        <View style={styles.iconStage}>
          <Ionicons
            name="shield-checkmark-outline"
            size={27}
            color="#FFFFFF"
            style={styles.iconShadow}
          />
        </View>
        <Text style={styles.railLabel}>TrustLens</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  actionRail: {
    position: 'absolute',
    right: 12,
    alignItems: 'center',
    gap: 14,
    zIndex: 12,
  },
  railBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    minWidth: 52,
    minHeight: 54,
  },
  iconStage: {
    width: 44,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconShadow: {
    textShadowColor: 'rgba(0,0,0,0.72)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 6,
  },
  railLabel: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: -0.1,
    textShadowColor: 'rgba(0,0,0,0.78)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 5,
  },
});
