import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Palette, Radius } from '@/theme/tokens';
import { useAppStore } from '@/features/store/app-store';

function TabIconPill({
  name,
  color,
  focused,
  darkMode = false,
  size = 21,
}: {
  name: keyof typeof Ionicons.glyphMap;
  color: string;
  focused: boolean;
  darkMode?: boolean;
  size?: number;
}) {
  return (
    <View
      style={[
        styles.iconPill,
        focused && (darkMode ? styles.iconPillDarkActive : styles.iconPillActive),
      ]}
    >
      <Ionicons name={name} size={size} color={color} />
    </View>
  );
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const { cartItems } = useAppStore();
  const totalCartQty = cartItems.reduce((s, i) => s + i.quantity, 0);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: Palette.primary,
        tabBarInactiveTintColor: Palette.muted,
        tabBarStyle: {
          backgroundColor: Palette.surface,
          borderTopColor: Palette.borderSubtle,
          borderTopWidth: 1,
          height: 62 + insets.bottom,
          paddingBottom: Math.max(insets.bottom, 6),
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
          marginTop: 2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Trang chủ',
          tabBarIcon: ({ color, focused }) => (
            <TabIconPill
              name={focused ? 'home' : 'home-outline'}
              color={typeof color === 'string' ? color : Palette.primary}
              focused={focused}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="video"
        options={{
          title: 'Khám phá',
          tabBarStyle: {
            backgroundColor: Palette.videoBg,
            borderTopColor: Palette.videoBorder,
            borderTopWidth: 1,
            height: 62 + insets.bottom,
            paddingBottom: Math.max(insets.bottom, 6),
            paddingTop: 6,
          },
          tabBarActiveTintColor: Palette.white,
          tabBarInactiveTintColor: '#94A3B8',
          tabBarIcon: ({ color, focused }) => (
            <TabIconPill
              name={focused ? 'play-circle' : 'play-circle-outline'}
              color={typeof color === 'string' ? color : Palette.white}
              focused={focused}
              darkMode
              size={23}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="ai"
        options={{
          title: 'AI Shopping',
          tabBarIcon: ({ color, focused }) => (
            <TabIconPill
              name={focused ? 'sparkles' : 'sparkles-outline'}
              color={typeof color === 'string' ? color : Palette.primary}
              focused={focused}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="cart"
        options={{
          title: 'Giỏ hàng',
          tabBarBadge: totalCartQty > 0 ? (totalCartQty > 9 ? '9+' : totalCartQty) : undefined,
          tabBarBadgeStyle: {
            backgroundColor: Palette.rose,
            color: Palette.white,
            fontSize: 10,
            fontWeight: '800',
          },
          tabBarIcon: ({ color, focused }) => (
            <TabIconPill
              name={focused ? 'cart' : 'cart-outline'}
              color={typeof color === 'string' ? color : Palette.primary}
              focused={focused}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: 'Tài khoản',
          tabBarIcon: ({ color, focused }) => (
            <TabIconPill
              name={focused ? 'person' : 'person-outline'}
              color={typeof color === 'string' ? color : Palette.primary}
              focused={focused}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconPill: {
    paddingHorizontal: 14,
    paddingVertical: 3,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconPillActive: {
    backgroundColor: Palette.primaryLight,
  },
  iconPillDarkActive: {
    backgroundColor: 'rgba(99,102,241,0.34)',
  },
});
