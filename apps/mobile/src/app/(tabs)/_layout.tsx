import React from 'react';
import { Platform, StyleSheet } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Palette } from '@/theme/tokens';
import { useAppStore } from '@/features/store/app-store';

function buildTabBarStyle(dark: boolean, bottomInset: number) {
  const safeBottom = Math.max(bottomInset, Platform.OS === 'android' ? 10 : 8);
  return {
    backgroundColor: dark ? Palette.videoBg : Palette.surface,
    borderTopColor: dark ? Palette.videoBorder : Palette.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    height: 58 + safeBottom,
    paddingTop: 4,
    paddingBottom: safeBottom,
    paddingHorizontal: 4,
    elevation: dark ? 0 : 8,
  } as const;
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const { cartItems } = useAppStore();
  const totalCartQty = cartItems.reduce((s, i) => s + i.quantity, 0);
  const badgeValue = totalCartQty > 0 ? (totalCartQty > 99 ? '99+' : totalCartQty) : undefined;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: Palette.primary,
        tabBarInactiveTintColor: Palette.muted,
        tabBarActiveBackgroundColor: Palette.primaryLight,
        tabBarInactiveBackgroundColor: 'transparent',
        tabBarStyle: buildTabBarStyle(false, insets.bottom),
        tabBarItemStyle: {
          borderRadius: 12,
          marginHorizontal: 1,
          paddingVertical: 2,
          minHeight: 46,
        },
        tabBarIconStyle: {
          width: 30,
          height: 26,
          alignItems: 'center',
          justifyContent: 'center',
        },
        tabBarLabelStyle: {
          fontSize: 10.5,
          fontWeight: '700',
          lineHeight: 14,
          marginTop: 1,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Trang chủ',
          tabBarAccessibilityLabel: 'Tab Trang chủ',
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
          title: 'Khám phá',
          tabBarAccessibilityLabel: 'Tab Video Khám phá',
          tabBarStyle: buildTabBarStyle(true, insets.bottom),
          tabBarActiveTintColor: Palette.white,
          tabBarInactiveTintColor: '#94A3B8',
          tabBarActiveBackgroundColor: 'rgba(99,102,241,0.28)',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'play-circle' : 'play-circle-outline'}
              size={23}
              color={typeof color === 'string' ? color : Palette.white}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="ai"
        options={{
          title: 'Trợ lý AI',
          tabBarAccessibilityLabel: 'Tab Trợ lý AI',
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
          title: 'Giỏ hàng',
          tabBarAccessibilityLabel: 'Tab Giỏ hàng',
          tabBarBadge: badgeValue,
          tabBarBadgeStyle: {
            backgroundColor: Palette.rose,
            color: Palette.white,
            fontSize: 10,
            fontWeight: '800',
            minWidth: 18,
            height: 18,
            lineHeight: 16,
          },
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
          title: 'Tài khoản',
          tabBarAccessibilityLabel: 'Tab Tài khoản',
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
