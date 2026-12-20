import React, { useState } from 'react';
import {
  Animated,
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { LAYOUT_MAX_WIDTH, type LayoutContainerKind } from '@/lib/ui/responsive';
import { isRealModeConfigured } from '@/lib/api/routing';
import { resolveProductImageSource } from '@/lib/noel/demo-media';
import { useNoel } from '@/lib/noel/noel-store';
import { formatVND } from '@/lib/utils';
import type { ProductCard } from '@/lib/types';

/**
 * Centers content cleanly on tablet/desktop viewports while staying full-width on phones.
 */
export function ResponsiveContainer({
  children,
  kind = 'browse',
  maxWidth,
  style,
}: {
  children: React.ReactNode;
  kind?: LayoutContainerKind;
  maxWidth?: number;
  style?: ViewStyle;
}) {
  const limit = maxWidth ?? LAYOUT_MAX_WIDTH[kind];
  return (
    <View style={[{ width: '100%', maxWidth: limit, alignSelf: 'center' }, style]}>
      {children}
    </View>
  );
}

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
  imageUrl,
  isDemoMode,
  size = 54,
  iconSize = 26,
  borderRadius = Radius.md,
}: {
  productId: string;
  categoryId: string;
  imageUrl?: string | null;
  isDemoMode?: boolean;
  size?: number;
  iconSize?: number;
  borderRadius?: number;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const spec = getProductVisualSpec(productId, categoryId);
  const effectiveIsDemo = isDemoMode ?? !isRealModeConfigured();
  const resolved = resolveProductImageSource({
    productId,
    imageUrl,
    isDemoMode: effectiveIsDemo,
  });

  if (resolved.source && !imgFailed) {
    return (
      <View
        style={{
          width: size,
          height: size,
          borderRadius,
          backgroundColor: '#F3F1EC',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          borderWidth: 1,
          borderColor: '#E8E4DA',
        }}
      >
        <Image
          source={resolved.source}
          resizeMode="contain"
          onError={() => setImgFailed(true)}
          style={{ width: size - 4, height: size - 4 }}
          accessibilityIgnoresInvertColors
        />
      </View>
    );
  }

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
  testID,
  accessibilityLabel,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost' | 'dark';
  size?: 'sm' | 'md';
  disabled?: boolean;
  loading?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  style?: ViewStyle;
  testID?: string;
  accessibilityLabel?: string;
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
      testID={testID}
      activeOpacity={0.84}
      disabled={disabled || loading}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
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
          {icon && <Ionicons name={icon} size={size === 'sm' ? 16 : 18} color={textColor} />}
          <Text style={[styles.buttonText, size === 'sm' && { fontSize: 13 }, { color: textColor }]}>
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
  tone?: 'indigo' | 'evidence' | 'success' | 'warning' | 'error' | 'neutral' | 'dark';
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const colors = {
    indigo: { bg: Palette.primaryLight, text: Palette.primaryDark },
    evidence: { bg: Palette.evidenceBg, text: Palette.evidenceText },
    success: { bg: Palette.successBg, text: Palette.success },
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

export function ScreenHeader({
  title,
  subtitle,
  onBack,
  rightSlot,
  dark = false,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  rightSlot?: React.ReactNode;
  dark?: boolean;
}) {
  const fg = dark ? Palette.white : Palette.text;
  const subFg = dark ? '#94A3B8' : Palette.muted;
  return (
    <View style={[styles.screenHeader, dark && styles.screenHeaderDark]}>
      <View style={styles.screenHeaderLeft}>
        {onBack ? (
          <TouchableOpacity
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Quay lại"
            style={[styles.screenHeaderBackBtn, dark && styles.screenHeaderBackBtnDark]}
          >
            <Ionicons name="arrow-back" size={20} color={fg} />
          </TouchableOpacity>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={[styles.screenHeaderTitle, { color: fg }]} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={[styles.screenHeaderSub, { color: subFg }]} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>
      {rightSlot ? <View style={styles.screenHeaderRight}>{rightSlot}</View> : null}
    </View>
  );
}

export function FilterChip({
  label,
  selected,
  onPress,
  icon,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[
        styles.filterChip,
        selected ? styles.filterChipActive : styles.filterChipInactive,
      ]}
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={14}
          color={selected ? Palette.white : Palette.textSecondary}
        />
      ) : null}
      <Text style={[styles.filterChipText, selected && styles.filterChipTextActive]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

export function PriceText({
  amount,
  size = 'md',
  color = Palette.primaryDark,
}: {
  amount: number;
  size?: 'sm' | 'md' | 'lg';
  color?: string;
}) {
  const fontSize = size === 'sm' ? 13 : size === 'lg' ? 19 : 15;
  return (
    <Text style={{ fontSize, fontWeight: '900', color }} numberOfLines={1}>
      {formatVND(amount)}
    </Text>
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
  catalogVerified,
  onPress,
  onQuickAdd,
  widthStyle,
  thumbHeight,
  isDemoMode,
}: {
  product: ProductCard;
  categoryName?: string;
  hasVideoEvidence?: boolean;
  catalogVerified?: boolean;
  onPress: () => void;
  onQuickAdd?: () => void;
  widthStyle?: ViewStyle;
  thumbHeight?: number;
  isDemoMode?: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const [heartScale] = useState(() => new Animated.Value(1));
  const {
    isDemoMode: storeIsDemoMode,
    palette,
    isNoel,
    effectiveReducedMotion,
    isWishlisted,
    toggleWishlist,
  } = useNoel();
  const effectiveIsDemo = isDemoMode ?? storeIsDemoMode;
  const spec = getProductVisualSpec(product.id, product.category_id);
  const resolvedImg = resolveProductImageSource({
    productId: product.id,
    imageUrl: product.thumbnail_url,
    isDemoMode: effectiveIsDemo,
  });
  const saved = isWishlisted(product.id);
  const thumbSizeStyle: ViewStyle =
    typeof thumbHeight === 'number' && thumbHeight > 0
      ? { height: thumbHeight, maxHeight: 196 }
      : { height: 156, maxHeight: 196 };

  const handleHeartPress = () => {
    toggleWishlist(product.id, product.name);
    if (!effectiveReducedMotion) {
      Animated.sequence([
        Animated.timing(heartScale, { toValue: 1.24, duration: 95, useNativeDriver: false }),
        Animated.timing(heartScale, { toValue: 1, duration: 110, useNativeDriver: false }),
      ]).start();
    }
  };

  return (
    <View
      style={[
        styles.productCard,
        Shadows.card,
        {
          backgroundColor: palette.surface,
          borderColor: palette.line,
        },
        widthStyle,
      ]}
    >
      {/* Sibling touch targets prevent nested interactive <button> elements on Web */}
      <View style={styles.thumbFrameWrap}>
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={`Xem chi tiết ${product.name}`}
        >
          <View
            style={[
              styles.productThumb,
              thumbSizeStyle,
              { backgroundColor: resolvedImg.source && !imgFailed ? palette.cardStageBg : spec.bg },
            ]}
          >
            {resolvedImg.source && !imgFailed ? (
              <Image
                source={resolvedImg.source}
                resizeMode="contain"
                onError={() => setImgFailed(true)}
                style={styles.productPhoto}
                accessibilityIgnoresInvertColors
              />
            ) : (
              <>
                <View style={[styles.thumbGlowCorner, { backgroundColor: spec.glowSoft }]} />
                <View style={[styles.thumbOuterRing, { borderColor: spec.glowSoft }]} />
                <View style={[styles.thumbHalo, { backgroundColor: spec.accentCircle }]} />
                <Ionicons name={spec.icon} size={44} color={spec.tint} />
              </>
            )}

            {hasVideoEvidence && !isNoel ? (
              <View
                style={[
                  styles.evidenceCornerBadge,
                  { borderColor: Palette.evidenceBorder, backgroundColor: Palette.evidenceBg },
                ]}
              >
                <Ionicons name="shield-checkmark" size={11} color={Palette.evidence} />
                <Text style={[styles.evidenceCornerText, { color: Palette.evidenceText }]}>
                  Video xác thực
                </Text>
              </View>
            ) : catalogVerified && !isNoel ? (
              <View
                style={[
                  styles.evidenceCornerBadge,
                  { borderColor: Palette.primaryLight, backgroundColor: 'rgba(238,242,255,0.95)' },
                ]}
              >
                <Ionicons name="document-text-outline" size={11} color={Palette.primaryDark} />
                <Text style={[styles.evidenceCornerText, { color: Palette.primaryDark }]}>
                  Thông số Catalog
                </Text>
              </View>
            ) : null}

            {!product.in_stock && (
              <View style={styles.outOfStockOverlay}>
                <View style={styles.outOfStockTag}>
                  <Text style={styles.outOfStockText}>Tạm hết hàng</Text>
                </View>
              </View>
            )}
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleHeartPress}
          activeOpacity={0.85}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityState={{ selected: saved }}
          accessibilityLabel={
            saved ? `Bỏ lưu ${product.name}` : `Lưu ${product.name} vào Đã lưu`
          }
          style={[
            styles.wishlistHeartBtn,
            {
              backgroundColor: 'rgba(255,255,255,0.94)',
              borderColor: saved ? palette.savedBg : palette.line,
            },
          ]}
        >
          <Animated.View style={{ transform: [{ scale: heartScale }] }}>
            <Ionicons
              name={saved ? 'heart' : 'heart-outline'}
              size={18}
              color={saved ? palette.saved : palette.primary}
            />
          </Animated.View>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        activeOpacity={0.9}
        onPress={onPress}
        style={styles.productInfoArea}
        accessibilityRole="button"
        accessibilityLabel={`Mở sản phẩm ${product.name}`}
      >
        {!isNoel && categoryName ? (
          <Text style={[styles.productCategory, { color: palette.muted }]} numberOfLines={1}>
            {categoryName}
          </Text>
        ) : null}
        <Text style={[styles.productName, { color: palette.ink }]} numberOfLines={2}>
          {product.name}
        </Text>
      </TouchableOpacity>

      <View style={styles.productFooter}>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={onPress}
          style={{ flex: 1, paddingRight: 8, minHeight: 44, justifyContent: 'center' }}
          accessibilityRole="button"
          accessibilityLabel={`Xem giá và chi tiết ${product.name}`}
        >
          <Text style={[styles.productPrice, { color: palette.primary }]}>
            {formatVND(product.price_amount)}
          </Text>
        </TouchableOpacity>
        {onQuickAdd ? (
          <TouchableOpacity
            onPress={onQuickAdd}
            disabled={!product.in_stock}
            accessibilityRole="button"
            style={[
              styles.quickAddBtn,
              {
                backgroundColor: product.in_stock ? palette.primary : palette.surfaceMuted,
                borderRadius: isNoel ? Radius.pill : Radius.md,
              },
            ]}
            accessibilityLabel={`Thêm ${product.name} vào giỏ`}
          >
            <Ionicons
              name="add"
              size={20}
              color={product.in_stock ? palette.onPrimary : palette.muted}
            />
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

export function ErrorStateView({
  title = 'Đã xảy ra lỗi',
  description,
  onRetry,
  retryLabel = 'Thử lại',
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  return (
    <View style={[styles.emptyBox, Shadows.card]}>
      <View style={[styles.emptyIconWrap, { backgroundColor: Palette.errorBg }]}>
        <Ionicons name="alert-circle-outline" size={28} color={Palette.error} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {description ? <Text style={styles.emptyDesc}>{description}</Text> : null}
      {onRetry ? (
        <AppButton title={retryLabel} onPress={onRetry} size="sm" variant="primary" style={{ marginTop: 14 }} />
      ) : null}
    </View>
  );
}

export function SkeletonBlock({
  width = '100%',
  height = 16,
  borderRadius = Radius.sm,
}: {
  width?: number | `${number}%`;
  height?: number;
  borderRadius?: number;
}) {
  return (
    <View
      style={{
        width,
        height,
        borderRadius,
        backgroundColor: Palette.surfaceMuted,
      }}
    />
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
      <Text style={styles.demoBannerText}>Chế độ Demo · Dữ liệu mô phỏng cục bộ</Text>
      <View style={styles.demoTagMini}>
        <Text style={styles.demoTagMiniText}>V7.1</Text>
      </View>
    </View>
  );
}

/** Content-sized skeleton placeholder matching ProductCardView geometry cleanly. */
export function ProductCardSkeleton({
  widthStyle,
  thumbHeight = 156,
}: {
  widthStyle?: ViewStyle;
  thumbHeight?: number;
}) {
  return (
    <View
      style={[
        styles.productCard,
        { backgroundColor: '#FFFFFF', borderColor: '#E2DED4' },
        widthStyle,
      ]}
    >
      <View style={{ height: thumbHeight, backgroundColor: '#EFECE5', width: '100%' }} />
      <View style={{ padding: 12, gap: 8 }}>
        <View style={{ height: 14, width: '88%', borderRadius: 6, backgroundColor: '#EFECE5' }} />
        <View style={{ height: 14, width: '62%', borderRadius: 6, backgroundColor: '#EFECE5' }} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
          <View style={{ height: 16, width: 78, borderRadius: 6, backgroundColor: '#E5E1D8' }} />
          <View style={{ height: 34, width: 34, borderRadius: 99, backgroundColor: '#E5E1D8' }} />
        </View>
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
      hitSlop={4}
      accessibilityRole="button"
      style={styles.headerCartBtn}
      accessibilityLabel={`Mở giỏ hàng (${count} sản phẩm)`}
    >
      <Ionicons name="cart-outline" size={21} color={Palette.text} />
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
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  buttonMd: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  screenHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    backgroundColor: Palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSubtle,
  },
  screenHeaderDark: {
    backgroundColor: Palette.obsidian,
    borderBottomColor: Palette.videoBorder,
  },
  screenHeaderLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  screenHeaderBackBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  screenHeaderBackBtnDark: {
    backgroundColor: Palette.obsidianSurface,
  },
  screenHeaderTitle: {
    ...Typography.h2,
  },
  screenHeaderSub: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 1,
  },
  screenHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  filterChip: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  filterChipActive: {
    backgroundColor: Palette.primary,
    borderColor: Palette.primary,
  },
  filterChipInactive: {
    backgroundColor: Palette.surface,
    borderColor: Palette.border,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: Palette.textSecondary,
  },
  filterChipTextActive: {
    color: Palette.white,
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
    width: '100%',
    maxHeight: 196,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbFrameWrap: {
    position: 'relative',
  },
  productPhoto: {
    width: '86%',
    height: '86%',
  },
  wishlistHeartBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 36,
    height: 36,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
  productInfoArea: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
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
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
    paddingTop: Spacing.xs,
  },
  productPrice: {
    fontSize: 15,
    fontWeight: '900',
    color: Palette.primaryDark,
  },
  quickAddBtn: {
    width: 44,
    height: 44,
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
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCartBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 18,
    height: 18,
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
