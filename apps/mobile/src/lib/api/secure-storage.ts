import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

// In-memory fallback for Web or test environments where SecureStore is unavailable
const memoryFallback = new Map<string, string>();

export async function saveSecureValue(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    memoryFallback.set(key, value);
    return;
  }
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    memoryFallback.set(key, value);
  }
}

export async function getSecureValue(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return memoryFallback.get(key) ?? null;
  }
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return memoryFallback.get(key) ?? null;
  }
}

export async function deleteSecureValue(key: string): Promise<void> {
  memoryFallback.delete(key);
  if (Platform.OS === 'web') return;
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    // ignore
  }
}
