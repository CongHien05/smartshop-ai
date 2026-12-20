import React, { useEffect } from 'react';
import { Platform, View } from 'react-native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import {
  SafeAreaProvider,
  initialWindowMetrics,
  type Metrics,
} from 'react-native-safe-area-context';
import { AppStoreProvider, useAppStore } from '@/features/store/app-store';
import { GlobalToast } from '@/components/ui/MobileUI';
import { Palette } from '@/theme/tokens';
import { SSR_BASELINE_HEIGHT, SSR_BASELINE_WIDTH } from '@/lib/ui/responsive';

if (Platform.OS !== 'web') {
  SplashScreen.preventAutoHideAsync().catch(() => {});
}

// Deterministic initial safe-area metrics on Web so SSR HTML and Client hydration match 100%
const WEB_SSR_SAFE_AREA_METRICS: Metrics = {
  frame: { x: 0, y: 0, width: SSR_BASELINE_WIDTH, height: SSR_BASELINE_HEIGHT },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function RootShell({ fontsReady }: { fontsReady: boolean }) {
  const { toast } = useAppStore();

  useEffect(() => {
    if (Platform.OS !== 'web' && fontsReady) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsReady]);

  // On Web SSR, Expo Router preloads Ionicons.ttf via <link rel="preload">.
  // Never return null on Web while fonts load, otherwise Server renders the full tree
  // while Client initial hydration renders null -> React hydration mismatch!
  if (Platform.OS !== 'web' && !fontsReady) {
    return null;
  }

  return (
    <View style={{ flex: 1, backgroundColor: Palette.background }}>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
        <Stack.Screen name="(tabs)" />
      </Stack>
      <GlobalToast toast={toast} />
    </View>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    ...Ionicons.font,
  });
  const [splashTimedOut, setSplashTimedOut] = React.useState(false);

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    const timer = setTimeout(() => setSplashTimedOut(true), 2500);
    return () => clearTimeout(timer);
  }, []);

  const fontsReady = fontsLoaded || Boolean(fontError) || splashTimedOut;

  return (
    <SafeAreaProvider
      initialMetrics={
        Platform.OS === 'web' ? WEB_SSR_SAFE_AREA_METRICS : (initialWindowMetrics ?? undefined)
      }
    >
      <AppStoreProvider>
        <RootShell fontsReady={fontsReady} />
      </AppStoreProvider>
    </SafeAreaProvider>
  );
}
