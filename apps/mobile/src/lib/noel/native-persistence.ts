// ============================================================
// NATIVE PERSISTENCE ADAPTER (SecureStore on iOS/Android, localStorage on Web)
// + ACCESSIBLE HAPTIC FEEDBACK HELPER (respects Reduced Motion)
// ============================================================

import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as Haptics from 'expo-haptics';
import { sanitizeStorageKey, type KeyValuePersistenceAdapter } from './noel-storage';

export const crossPlatformPersistence: KeyValuePersistenceAdapter = {
  async getItem(key: string): Promise<{ ok: boolean; value: string | null }> {
    const safeKey = sanitizeStorageKey(key);
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined') return { ok: true, value: null };
      try {
        return { ok: true, value: window.localStorage.getItem(safeKey) };
      } catch {
        return { ok: false, value: null };
      }
    }
    try {
      const val = await SecureStore.getItemAsync(safeKey);
      return { ok: true, value: val };
    } catch {
      return { ok: false, value: null };
    }
  },

  async setItem(key: string, value: string): Promise<boolean> {
    const safeKey = sanitizeStorageKey(key);
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined') return true;
      try {
        window.localStorage.setItem(safeKey, value);
        return true;
      } catch {
        return false;
      }
    }
    try {
      await SecureStore.setItemAsync(safeKey, value);
      return true;
    } catch {
      return false;
    }
  },

  async removeItem(key: string): Promise<boolean> {
    const safeKey = sanitizeStorageKey(key);
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined') return true;
      try {
        window.localStorage.removeItem(safeKey);
        return true;
      } catch {
        return false;
      }
    }
    try {
      await SecureStore.deleteItemAsync(safeKey);
      return true;
    } catch {
      return false;
    }
  },
};

export function triggerLightHaptic(reducedMotion: boolean): void {
  if (reducedMotion || Platform.OS === 'web') return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function triggerWarningHaptic(reducedMotion: boolean): void {
  if (reducedMotion || Platform.OS === 'web') return;
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
}
