/** The demo browser must be able to reach the destination on its own device. */
export function signupConfirmationRedirect(supabaseOrigin: string, appRedirect: string): string {
  const origin = new URL(supabaseOrigin);
  if (origin.protocol !== 'https:' || !/^[a-z0-9]{20}\.supabase\.co$/.test(origin.hostname)) {
    return appRedirect;
  }
  const app = new URL(appRedirect);
  if (app.protocol === 'https:') return appRedirect;
  return `${origin.origin}/functions/v1/auth-confirmation`;
}
