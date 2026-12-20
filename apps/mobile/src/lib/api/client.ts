import { chunkedSecureStorage } from './secure-storage';
import { createHttpClient } from './http-core';
import { getSupabasePublishableKey, readMobileApiOrigin } from './routing';
import { createApiEndpoints } from './endpoints';
import { createMobileAuthService } from '../auth/auth-core';

export {
  buildEdgeUrl,
  isPublicRoute,
  getEdgeFunctionName,
  describeApiError,
  isPlaybackUrlExpired,
  normalizeMobileRelayError,
  getSupabasePublishableKey,
  type ApiErrorBody,
} from './routing';
export type { ApiResult, ApiRequestOptions } from './http-core';

export function readMobileSupabaseUrl(): string | undefined {
  return readMobileApiOrigin(process.env.EXPO_PUBLIC_SUPABASE_URL);
}

export function readMobilePublishableKey(): string | undefined {
  const key = getSupabasePublishableKey();
  return key && !/^(PLACEHOLDER_|sb_secret_)/i.test(key) ? key : undefined;
}

export function isRealModeConfigured(): boolean {
  const url = readMobileSupabaseUrl();
  const key = readMobilePublishableKey();
  return Boolean(url && key && !key.startsWith('PLACEHOLDER_'));
}

let sessionInvalidatedListeners: (() => void)[] = [];

export function onMobileSessionInvalidated(listener: () => void): () => void {
  sessionInvalidatedListeners.push(listener);
  return () => {
    sessionInvalidatedListeners = sessionInvalidatedListeners.filter((fn) => fn !== listener);
  };
}

export const mobileAuth = createMobileAuthService({
  getBaseUrl: readMobileSupabaseUrl,
  getPublishableKey: readMobilePublishableKey,
  storage: chunkedSecureStorage,
  autoRefreshToken: false,
});

export const apiRequest = createHttpClient({
  getBaseUrl: readMobileSupabaseUrl,
  getAnonKey: readMobilePublishableKey,
  getAccessToken: () => mobileAuth.getAccessToken(),
  refreshAccessToken: () => mobileAuth.refreshAccessToken(),
  onSessionInvalidated: async () => {
    await mobileAuth.clearLocalSessionOnly();
    for (const listener of sessionInvalidatedListeners) {
      listener();
    }
  },
});

export const mobileApi = createApiEndpoints(apiRequest);
