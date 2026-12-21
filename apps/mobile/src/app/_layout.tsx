import React, { useEffect } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppStoreProvider, useAppStore } from '@/features/store/app-store';
import { GlobalToast } from '@/components/ui/MobileUI';
import { Palette } from '@/theme/tokens';

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootShell({ fontsReady }: { fontsReady: boolean }) {
  const { toast } = useAppStore();

  useEffect(() => {
    if (fontsReady) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsReady]);

  if (!fontsReady) {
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
    const timer = setTimeout(() => setSplashTimedOut(true), 2500);
    return () => clearTimeout(timer);
  }, []);

  const fontsReady = fontsLoaded || Boolean(fontError) || splashTimedOut;

  return (
    <SafeAreaProvider>
      <AppStoreProvider>
        <RootShell fontsReady={fontsReady} />
      </AppStoreProvider>
    </SafeAreaProvider>
  );
}
