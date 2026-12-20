import { getSecureValue } from './secure-storage';
import { createHttpClient } from './http-core';
import { createApiEndpoints } from './endpoints';
import { getSupabasePublishableKey } from './routing';

export {
  buildEdgeUrl,
  isPublicRoute,
  getEdgeFunctionName,
  describeApiError,
  isPlaybackUrlExpired,
  getSupabasePublishableKey,
  isRealModeConfigured,
  type ApiErrorBody,
} from './routing';
export type { ApiResult, ApiRequestOptions } from './http-core';

export const ACCESS_TOKEN_KEY = 'smartshop_access_token';

export const apiRequest = createHttpClient({
  getBaseUrl: () => process.env.EXPO_PUBLIC_SUPABASE_URL,
  getAnonKey: getSupabasePublishableKey,
  getAccessToken: () => getSecureValue(ACCESS_TOKEN_KEY),
});

export const mobileApi = createApiEndpoints(apiRequest);
