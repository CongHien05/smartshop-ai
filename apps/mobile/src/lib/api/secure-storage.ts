import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import {
  createChunkedSecureStorage,
  type RawKeyValueBackend,
  type SafeSessionStorage,
} from './secure-chunk-store';

// In-memory fallback chỉ dùng cho Expo Web preview (không lưu token vào localStorage)
const webMemoryStore = new Map<string, string>();

const nativeOrWebBackend: RawKeyValueBackend = {
  async getItem(key: string): Promise<string | null> {
    if (Platform.OS === 'web') {
      return webMemoryStore.get(key) ?? null;
    }
    return SecureStore.getItemAsync(key);
  },
  async setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') {
      webMemoryStore.set(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value);
  },
  async deleteItem(key: string): Promise<void> {
    webMemoryStore.delete(key);
    if (Platform.OS === 'web') return;
    await SecureStore.deleteItemAsync(key);
  },
};

export const chunkedSecureStorage: SafeSessionStorage =
  createChunkedSecureStorage(nativeOrWebBackend);

export async function saveSecureValue(key: string, value: string): Promise<void> {
  await chunkedSecureStorage.setItem(key, value);
}

export async function getSecureValue(key: string): Promise<string | null> {
  try {
    return await chunkedSecureStorage.getItem(key);
  } catch {
    return null;
  }
}

export async function deleteSecureValue(key: string): Promise<void> {
  await chunkedSecureStorage.removeItem(key);
}
