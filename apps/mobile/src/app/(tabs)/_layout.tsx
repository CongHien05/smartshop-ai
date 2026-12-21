import React from 'react';
import { Platform, StyleSheet, Text } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Palette } from '@/theme/tokens';
import { useAppStore } from '@/features/store/app-store';
import { useHydratedDimensions } from '@/lib/ui/responsive';
import { useNoel } from '@/lib/noel/noel-store';

export function buildTabBarStyle(
  dark: boolean,
  bottomInset: number,
  viewportWidth = 390,
  surfaceBg: string = Palette.surface,
  borderColor: string = Palette.border
) {
  const safeBottom = Math.max(bottomInset, Platform.OS === 'android' ? 10 : 8);
  // Center the 5 tabs cleanly inside a desktop-friendly max span without stretching icons 1920px apart
  const desktopSidePad =
    Platform.OS === 'web' && viewportWidth > 760
      ? Math.floor((viewportWidth - 720) / 2)
      : 4;
  return {
    backgroundColor: dark ? '#08090D' : surfaceBg,
    borderTopColor: dark ? '#24252C' : borderColor,
    borderTopWidth: StyleSheet.hairlineWidth,
    height: 58 + safeBottom,
    paddingTop: 4,
    paddingBottom: safeBottom,
    paddingHorizontal: desktopSidePad,
    elevation: dark ? 0 : 8,
  } as const;
}

export function getAdaptiveTabLabel(
  fullLabel: string,
  shortLabel: string,
  screenWidth: number,
  fontScale: number
): string {
  if (screenWidth > 0 && screenWidth <= 340) return shortLabel;
  if (screenWidth > 0 && screenWidth < 365 && fontScale >= 1.2) return shortLabel;
  if (fontScale >= 1.45) return shortLabel;
  return fullLabel;
}

function renderTabLabel(
  label: string,
  color: string,
  focused: boolean,
  compactWidth = false
) {
  return (
    <Text
      numberOfLines={1}
      maxFontSizeMultiplier={1.2}
      style={{
        fontSize: compactWidth ? 10 : 10.5,
        fontWeight: focused ? '800' : '700',
        lineHeight: 14,
        marginTop: 1,
        color,
        textAlign: 'center',
      }}
    >
      {label}
    </Text>
  );
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const { hydrated, width: layoutWidth, fontScale: layoutFontScale } = useHydratedDimensions();
  const safeBottomInset = hydrated ? insets.bottom : 0;
  const { cartItems } = useAppStore();
  const { palette, isNoel } = useNoel();
  const totalCartQty = cartItems.reduce((s, i) => s + i.quantity, 0);
  const badgeValue = totalCartQty > 0 ? (totalCartQty > 99 ? '99+' : totalCartQty) : undefined;

  const lHome = getAdaptiveTabLabel('Trang chủ', 'Chính', layoutWidth, layoutFontScale);
  const lVideo = getAdaptiveTabLabel('Khám phá', 'Video', layoutWidth, layoutFontScale);
  const lAi = getAdaptiveTabLabel('Trợ lý AI', 'AI', layoutWidth, layoutFontScale);
  const lCart = getAdaptiveTabLabel('Giỏ hàng', 'Giỏ', layoutWidth, layoutFontScale);
  const lAccount = getAdaptiveTabLabel('Tài khoản', 'Tôi', layoutWidth, layoutFontScale);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: palette.primary,
        tabBarInactiveTintColor: palette.muted,
        tabBarActiveBackgroundColor: isNoel ? palette.primaryLight : Palette.primaryLight,
        tabBarInactiveBackgroundColor: 'transparent',
        tabBarStyle: buildTabBarStyle(false, safeBottomInset, layoutWidth, palette.surface, palette.line),
        tabBarItemStyle: {
          borderRadius: 12,
          marginHorizontal: 1,
          paddingVertical: 2,
          minHeight: 48,
        },
        tabBarIconStyle: {
          width: 30,
          height: 26,
          alignItems: 'center',
          justifyContent: 'center',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: lHome,
          tabBarAccessibilityLabel: 'Tab Trang chủ',
          tabBarLabel: ({ color, focused }) =>
            renderTabLabel(lHome, typeof color === 'string' ? color : Palette.primary, focused),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'home' : 'home-outline'}
              size={22}
              color={typeof color === 'string' ? color : Palette.primary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="video"
        options={{
          title: lVideo,
          tabBarAccessibilityLabel: 'Tab Video Khám phá',
          tabBarStyle:
            Platform.OS === 'web' && layoutWidth >= 900
              ? { display: 'none' }
              : buildTabBarStyle(true, safeBottomInset, layoutWidth),
          tabBarActiveTintColor: '#D1FF51',
          tabBarInactiveTintColor: '#B8B9C1',
          tabBarActiveBackgroundColor: 'transparent',
          tabBarLabel: ({ color, focused }) =>
            renderTabLabel(lVideo, typeof color === 'string' ? color : '#D1FF51', focused),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'play-circle' : 'play-circle-outline'}
              size={24}
              color={typeof color === 'string' ? color : '#D1FF51'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="ai"
        options={{
          title: lAi,
          tabBarAccessibilityLabel: 'Tab Trợ lý AI',
          tabBarLabel: ({ color, focused }) =>
            renderTabLabel(lAi, typeof color === 'string' ? color : Palette.primary, focused),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'sparkles' : 'sparkles-outline'}
              size={22}
              color={typeof color === 'string' ? color : Palette.primary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="cart"
        options={{
          title: lCart,
          tabBarAccessibilityLabel: `Tab Giỏ hàng (${totalCartQty} sản phẩm)`,
          tabBarBadge: badgeValue,
          tabBarBadgeStyle: {
            backgroundColor: palette.saved,
            color: Palette.white,
            fontSize: 10,
            fontWeight: '800',
            minWidth: 18,
            height: 18,
            lineHeight: 16,
          },
          tabBarLabel: ({ color, focused }) =>
            renderTabLabel(lCart, typeof color === 'string' ? color : Palette.primary, focused),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'cart' : 'cart-outline'}
              size={22}
              color={typeof color === 'string' ? color : Palette.primary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: lAccount,
          tabBarAccessibilityLabel: 'Tab Tài khoản',
          tabBarLabel: ({ color, focused }) =>
            renderTabLabel(lAccount, typeof color === 'string' ? color : Palette.primary, focused),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'person' : 'person-outline'}
              size={22}
              color={typeof color === 'string' ? color : Palette.primary}
            />
          ),
        }}
      />
    </Tabs>
  );
}
