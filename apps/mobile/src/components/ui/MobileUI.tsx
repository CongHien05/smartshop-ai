import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { formatVND } from '@/lib/utils';
import { isRealModeConfigured } from '@/lib/api/client';
import type { ProductCard } from '@/lib/types';

export interface ProductVisualSpec {
  icon: keyof typeof Ionicons.glyphMap;
  bg: string;
  tint: string;
  accentCircle: string;
  glowSoft: string;
  accentTag: string;
}

export function getProductVisualSpec(productId: string, categoryId: string): ProductVisualSpec {
  if (productId === 'prod-01') {
    return {
      icon: 'headset',
      bg: '#ECEFFE',
      tint: '#4338CA',
      accentCircle: '#DDE3FD',
      glowSoft: '#C7D2FE',
      accentTag: 'ANC • 30H',
    };
  }
  if (productId === 'prod-02') {
    return {
      icon: 'shirt',
      bg: '#FDF2F8',
      tint: '#BE185D',
      accentCircle: '#FCE7F3',
      glowSoft: '#FBCFE8',
      accentTag: '100% Cotton',
    };
  }
  if (productId === 'prod-03') {
    return {
      icon: 'watch',
      bg: '#F3EFFE',
      tint: '#6D28D9',
      accentCircle: '#E9DFFE',
      glowSoft: '#DDD6FE',
      accentTag: 'AMOLED • 5ATM',
    };
  }
  if (productId === 'prod-04') {
    return {
      icon: 'footsteps',
      bg: '#ECFEFF',
      tint: '#0E7490',
      accentCircle: '#CFFAFE',
      glowSoft: '#A5F3FC',
      accentTag: 'EVA • 280g',
    };
  }
  if (productId === 'prod-05') {
    return {
      icon: 'briefcase',
      bg: '#FFFBEB',
      tint: '#B45309',
      accentCircle: '#FEF3C7',
      glowSoft: '#FDE68A',
      accentTag: '35L • Oxford',
    };
  }
  if (productId === 'prod-06') {
    return {
      icon: 'bulb',
      bg: '#FEFCE8',
      tint: '#A16207',
      accentCircle: '#FEF08A',
      glowSoft: '#FDE047',
      accentTag: '10W • 3 chế độ',
    };
  }
  if (productId === 'prod-07') {
    return {
      icon: 'camera',
      bg: '#F1F5F9',
      tint: '#1E293B',
      accentCircle: '#E2E8F0',
      glowSoft: '#CBD5E1',
      accentTag: '24MP • 4K',
    };
  }
  if (productId === 'prod-09') {
    return {
      icon: 'volume-high',
      bg: '#EFF6FF',
      tint: '#1D4ED8',
      accentCircle: '#DBEAFE',
      glowSoft: '#BFDBFE',
      accentTag: 'IPX7 • 12H',
    };
  }
  if (productId === 'prod-10') {
    return {
      icon: 'barbell',
      bg: '#ECFDF5',
      tint: '#047857',
      accentCircle: '#D1FAE5',
      glowSoft: '#A7F3D0',
      accentTag: 'HIIT • 150g',
    };
  }
  if (productId === 'prod-11') {
    return {
      icon: 'accessibility',
      bg: '#F0FDFA',
      tint: '#0F766E',
      accentCircle: '#CCFBF1',
      glowSoft: '#99F6E4',
      accentTag: 'Co giãn 4D',
    };
  }
  if (categoryId === 'cat-02') {
    return {
      icon: 'shirt',
      bg: '#FDF2F8',
      tint: '#DB2777',
      accentCircle: '#FCE7F3',
      glowSoft: '#FBCFE8',
      accentTag: 'Thời trang',
    };
  }
  return {
    icon: 'cube',
    bg: Palette.primaryLight,
    tint: Palette.primary,
    accentCircle: '#E0E7FF',
    glowSoft: '#C7D2FE',
    accentTag: 'Chính hãng Demo',
  };
}

export function ProductVisual({
  productId,
  categoryId,
  size = 54,
  iconSize = 26,
  borderRadius = Radius.md,
}: {
  productId: string;
  categoryId: string;
  size?: number;
  iconSize?: number;
  borderRadius?: number;
}) {
  const spec = getProductVisualSpec(productId, categoryId);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius,
        backgroundColor: spec.bg,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.75)',
      }}
    >
      <View
        style={{
          position: 'absolute',
          top: -size * 0.25,
          right: -size * 0.25,
          width: size * 0.68,
          height: size * 0.68,
          borderRadius: 999,
          backgroundColor: spec.glowSoft,
          opacity: 0.45,
        }}
      />
      <View
        style={{
          position: 'absolute',
          width: size * 0.72,
          height: size * 0.72,
          borderRadius: 999,
          backgroundColor: spec.accentCircle,
        }}
      />
      <Ionicons name={spec.icon} size={iconSize} color={spec.tint} />
    </View>
  );
}

export function AppButton({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  icon,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost' | 'dark';
  size?: 'sm' | 'md';
  disabled?: boolean;
  loading?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  style?: ViewStyle;
}) {
  const bg =
    variant === 'primary'
      ? Palette.primary
      : variant === 'dark'
      ? Palette.obsidian
      : variant === 'secondary'
      ? Palette.primaryLight
      : variant === 'danger'
      ? Palette.error
      : variant === 'outline'
      ? Palette.surface
      : 'transparent';

  const textColor =
    variant === 'primary' || variant === 'danger' || variant === 'dark'
      ? Palette.white
      : variant === 'secondary'
      ? Palette.primaryDark
      : Palette.text;

  return (
    <TouchableOpacity
      activeOpacity={0.84}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.button,
        size === 'sm' ? styles.buttonSm : styles.buttonMd,
        { backgroundColor: bg },
        variant === 'outline' && { borderWidth: 1, borderColor: Palette.border },
        (variant === 'primary' || variant === 'dark') && Shadows.primaryGlow,
        (disabled || loading) && { opacity: 0.55 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={size === 'sm' ? 15 : 17} color={textColor} />}
          <Text style={[styles.buttonText, size === 'sm' && { fontSize: 12 }, { color: textColor }]}>
            {title}
          </Text>
        </>
      )}
    </TouchableOpacity>
  );
}

export function StatusBadge({
  label,
  tone = 'neutral',
  icon,
}: {
  label: string;
  tone?: 'indigo' | 'success' | 'warning' | 'error' | 'neutral' | 'dark';
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const colors = {
    indigo: { bg: Palette.primaryLight, text: Palette.primaryDark },
    success: { bg: Palette.emeraldBg, text: Palette.emerald },
    warning: { bg: Palette.warningBg, text: Palette.warning },
    error: { bg: Palette.roseBg, text: Palette.rose },
    neutral: { bg: Palette.surfaceMuted, text: Palette.textSecondary },
    dark: { bg: Palette.obsidian, text: Palette.white },
  }[tone];

  return (
    <View style={[styles.badge, { backgroundColor: colors.bg }]}>
      {icon ? <Ionicons name={icon} size={11} color={colors.text} /> : null}
      <Text style={[styles.badgeText, { color: colors.text }]}>{label}</Text>
    </View>
  );
}

export function SectionHeader({
  title,
  subtitle,
  actionLabel,
  onAction,
  icon,
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.sectionTitleBlock}>
        <View style={styles.sectionTitleRow}>
          {icon ? (
            <View style={styles.sectionIconPill}>
              <Ionicons name={icon} size={14} color={Palette.primary} />
            </View>
          ) : null}
          <Text style={styles.sectionTitle}>{title}</Text>
        </View>
        {subtitle ? <Text style={styles.sectionSub}>{subtitle}</Text> : null}
      </View>
      {actionLabel && onAction ? (
        <TouchableOpacity onPress={onAction} hitSlop={8} style={styles.sectionActionBtn}>
          <Text style={styles.sectionAction}>{actionLabel}</Text>
          <Ionicons name="chevron-forward" size={14} color={Palette.primary} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export function ProductCardView({
  product,
  categoryName,
  hasVideoEvidence,
  onPress,
  onQuickAdd,
  widthStyle,
}: {
  product: ProductCard;
  categoryName?: string;
  hasVideoEvidence?: boolean;
  onPress: () => void;
  onQuickAdd?: () => void;
  widthStyle?: ViewStyle;
}) {
  const spec = getProductVisualSpec(product.id, product.category_id);

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={onPress}
      style={[styles.productCard, Shadows.card, widthStyle]}
    >
      <View style={[styles.productThumb, { backgroundColor: spec.bg }]}>
        <View style={[styles.thumbGlowCorner, { backgroundColor: spec.glowSoft }]} />
        <View style={[styles.thumbOuterRing, { borderColor: spec.glowSoft }]} />
        <View style={[styles.thumbHalo, { backgroundColor: spec.accentCircle }]} />
        <Ionicons name={spec.icon} size={44} color={spec.tint} />

        {hasVideoEvidence && (
          <View style={styles.evidenceCornerBadge}>
            <Ionicons name="shield-checkmark" size={11} color={Palette.emerald} />
            <Text style={styles.evidenceCornerText}>TrustLens</Text>
          </View>
        )}

        <View style={styles.specCornerPill}>
          <Text style={[styles.specCornerText, { color: spec.tint }]}>{spec.accentTag}</Text>
        </View>

        {!product.in_stock && (
          <View style={styles.outOfStockOverlay}>
            <View style={styles.outOfStockTag}>
              <Text style={styles.outOfStockText}>Tạm hết hàng</Text>
            </View>
          </View>
        )}
      </View>

      <View style={styles.productBody}>
        {categoryName ? (
          <Text style={styles.productCategory} numberOfLines={1}>
            {categoryName}
          </Text>
        ) : null}
        <Text style={styles.productName} numberOfLines={2}>
          {product.name}
        </Text>
        <View style={styles.productFooter}>
          <View>
            <Text style={styles.productPrice}>{formatVND(product.price_amount)}</Text>
          </View>
          {onQuickAdd && product.in_stock ? (
            <TouchableOpacity
              onPress={(e) => {
                e.stopPropagation();
                onQuickAdd();
              }}
              style={[styles.quickAddBtn, Shadows.primaryGlow]}
              accessibilityLabel={`Thêm ${product.name} vào giỏ`}
            >
              <Ionicons name="add" size={17} color={Palette.white} />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    </TouchableOpacity>
  );
}

export function EmptyStateView({
  icon = 'cube-outline',
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={[styles.emptyBox, Shadows.card]}>
      <View style={styles.emptyIconWrap}>
        <Ionicons name={icon} size={28} color={Palette.primary} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {description ? <Text style={styles.emptyDesc}>{description}</Text> : null}
      {actionLabel && onAction ? (
        <AppButton title={actionLabel} onPress={onAction} size="sm" style={{ marginTop: 14 }} />
      ) : null}
    </View>
  );
}

export function DemoBanner() {
  if (isRealModeConfigured()) return null;
  return (
    <View style={styles.demoBanner}>
      <View style={styles.demoDot} />
      <Text style={styles.demoBannerText}>Chưa cấu hình Backend · Dữ liệu danh mục mẫu</Text>
      <View style={styles.demoTagMini}>
        <Text style={styles.demoTagMiniText}>V6</Text>
      </View>
    </View>
  );
}

export function GlobalToast({
  toast,
}: {
  toast: { message: string; type: 'info' | 'success' | 'warning' | 'error' } | null;
}) {
  const insets = useSafeAreaInsets();
  if (!toast) return null;
  const cfg =
    toast.type === 'success'
      ? { bg: '#065F46', icon: 'checkmark-circle' as const }
      : toast.type === 'warning'
      ? { bg: '#92400E', icon: 'warning' as const }
      : toast.type === 'error'
      ? { bg: '#9F1239', icon: 'alert-circle' as const }
      : { bg: Palette.obsidian, icon: 'information-circle' as const };

  return (
    <View
      pointerEvents="none"
      style={[styles.toastWrapper, { bottom: Math.max(insets.bottom, 12) + 74 }]}
    >
      <View style={[styles.toastPill, { backgroundColor: cfg.bg }, Shadows.floating]}>
        <Ionicons name={cfg.icon} size={17} color={Palette.white} />
        <Text style={styles.toastText}>{toast.message}</Text>
      </View>
    </View>
  );
}

/** Shared top-bar cart shortcut with live item count badge across detail & research screens. */
export function HeaderCartButton({
  count,
  onPress,
}: {
  count: number;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={styles.headerCartBtn}
      accessibilityLabel={`Mở giỏ hàng (${count} sản phẩm)`}
    >
      <Ionicons name="cart-outline" size={20} color={Palette.text} />
      {count > 0 && (
        <View style={styles.headerCartBadge}>
          <Text style={styles.headerCartBadgeText}>{count > 99 ? '99+' : count}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: Radius.md,
  },
  buttonSm: {
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  buttonMd: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  buttonText: {
    fontSize: 14,
    fontWeight: '700',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
    marginTop: 2,
  },
  sectionTitleBlock: { flex: 1 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  sectionIconPill: {
    width: 24,
    height: 24,
    borderRadius: Radius.sm,
    backgroundColor: Palette.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    ...Typography.h2,
    color: Palette.text,
  },
  sectionSub: {
    ...Typography.caption,
    color: Palette.muted,
    marginTop: 2,
  },
  sectionActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    backgroundColor: Palette.primaryLight,
  },
  sectionAction: {
    fontSize: 12,
    fontWeight: '700',
    color: Palette.primary,
  },
  productCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    overflow: 'hidden',
  },
  productThumb: {
    aspectRatio: 1.04,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbGlowCorner: {
    position: 'absolute',
    top: -28,
    right: -28,
    width: 96,
    height: 96,
    borderRadius: 999,
    opacity: 0.45,
  },
  thumbOuterRing: {
    position: 'absolute',
    width: 108,
    height: 108,
    borderRadius: 999,
    borderWidth: 1.5,
    opacity: 0.45,
  },
  thumbHalo: {
    position: 'absolute',
    width: 82,
    height: 82,
    borderRadius: 999,
  },
  evidenceCornerBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderWidth: 1,
    borderColor: '#D1FAE5',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: Radius.pill,
  },
  evidenceCornerText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#047857',
  },
  specCornerPill: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    backgroundColor: 'rgba(255,255,255,0.9)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.sm,
  },
  specCornerText: {
    fontSize: 10,
    fontWeight: '800',
  },
  outOfStockOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(255,255,255,0.62)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  outOfStockTag: {
    backgroundColor: Palette.surface,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Palette.border,
  },
  outOfStockText: {
    fontSize: 11,
    fontWeight: '700',
    color: Palette.muted,
  },
  productBody: {
    padding: Spacing.md,
  },
  productCategory: {
    fontSize: 10,
    color: Palette.muted,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  productName: {
    ...Typography.bodyMedium,
    color: Palette.text,
    marginTop: 3,
    minHeight: 38,
  },
  productFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.sm,
  },
  productPrice: {
    fontSize: 15,
    fontWeight: '900',
    color: Palette.primaryDark,
  },
  quickAddBtn: {
    width: 32,
    height: 32,
    borderRadius: Radius.md,
    backgroundColor: Palette.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: Spacing.xxl,
    alignItems: 'center',
  },
  emptyIconWrap: {
    width: 56,
    height: 56,
    borderRadius: Radius.pill,
    backgroundColor: Palette.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  emptyTitle: {
    ...Typography.h3,
    color: Palette.text,
    textAlign: 'center',
  },
  emptyDesc: {
    ...Typography.caption,
    color: Palette.muted,
    textAlign: 'center',
    marginTop: 4,
  },
  demoBanner: {
    backgroundColor: Palette.obsidian,
    paddingVertical: 5,
    paddingHorizontal: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  demoDot: {
    width: 6,
    height: 6,
    borderRadius: 99,
    backgroundColor: '#34D399',
  },
  demoBannerText: {
    color: '#E2E8F0',
    fontSize: 11,
    fontWeight: '600',
  },
  demoTagMini: {
    backgroundColor: 'rgba(99,102,241,0.32)',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: Radius.sm,
  },
  demoTagMiniText: {
    color: '#C7D2FE',
    fontSize: 9,
    fontWeight: '800',
  },
  toastWrapper: {
    position: 'absolute',
    bottom: 92,
    left: 20,
    right: 20,
    alignItems: 'center',
    zIndex: 999,
  },
  toastPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: Radius.pill,
  },
  toastText: {
    color: Palette.white,
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
  headerCartBtn: {
    width: 36,
    height: 36,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCartBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    borderRadius: 99,
    backgroundColor: Palette.primary,
    borderWidth: 1.5,
    borderColor: Palette.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCartBadgeText: {
    color: Palette.white,
    fontSize: 9,
    fontWeight: '800',
  },
});
