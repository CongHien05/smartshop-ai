import { getSecureValue } from './secure-storage';
import { createHttpClient } from './http-core';
import { createApiEndpoints } from './endpoints';

export {
  buildEdgeUrl,
  isPublicRoute,
  getEdgeFunctionName,
  describeApiError,
  isPlaybackUrlExpired,
  type ApiErrorBody,
} from './routing';
export type { ApiResult, ApiRequestOptions } from './http-core';

export const ACCESS_TOKEN_KEY = 'smartshop_access_token';

export function isRealModeConfigured(): boolean {
  return Boolean(
    process.env.EXPO_PUBLIC_SUPABASE_URL && process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY
  );
}

export const apiRequest = createHttpClient({
  getBaseUrl: () => process.env.EXPO_PUBLIC_SUPABASE_URL,
  getAnonKey: () => process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  getAccessToken: () => getSecureValue(ACCESS_TOKEN_KEY),
});

export const mobileApi = createApiEndpoints(apiRequest);
