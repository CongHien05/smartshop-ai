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
} from 'react-native-safe-area-context';
import { AppStoreProvider, useAppStore } from '@/features/store/app-store';
import { GlobalToast } from '@/components/ui/MobileUI';
import { NoelProvider, useNoel } from '@/lib/noel/noel-store';
import { PulseProvider } from '@/lib/pulse/pulse-context';
import { NOEL_FONT_ASSETS } from '@/lib/noel/demo-media';

if (Platform.OS !== 'web') {
  SplashScreen.preventAutoHideAsync().catch(() => {});
}

function RootShell({ fontsReady }: { fontsReady: boolean }) {
  const { toast } = useAppStore();
  const { palette } = useNoel();

  useEffect(() => {
    if (Platform.OS !== 'web' && fontsReady) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsReady]);

  // On Web SSR, Expo Router preloads fonts via <link rel="preload">.
  // Never return null on Web while fonts load, otherwise Server renders the full tree
  // while Client initial hydration renders null -> React hydration mismatch!
  if (Platform.OS !== 'web' && !fontsReady) {
    return null;
  }

  return (
    <View style={{ flex: 1, backgroundColor: palette.page }}>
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
    ...NOEL_FONT_ASSETS,
  });
  const [splashTimedOut, setSplashTimedOut] = React.useState(false);

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    const timer = setTimeout(() => setSplashTimedOut(true), 2500);
    return () => clearTimeout(timer);
  }, []);

  const fontsReady = fontsLoaded || Boolean(fontError) || splashTimedOut;

  const content = (
    <AppStoreProvider>
      <NoelProvider>
        <PulseProvider>
          <RootShell fontsReady={fontsReady} />
        </PulseProvider>
      </NoelProvider>
    </AppStoreProvider>
  );

  // On Web, Expo Router's ExpoRoot already wraps the tree in WebSafeAreaProvider
  // (static zero insets/frame specifically to avoid NativeSafeAreaProvider.web.js
  // DOM measurement & context updates during streamed hydration).
  if (Platform.OS === 'web') {
    return content;
  }

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics ?? undefined}>
      {content}
    </SafeAreaProvider>
  );
}
