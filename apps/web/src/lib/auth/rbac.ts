// ============================================================
// SMARTSHOP AI WEB — AUTHORITATIVE RBAC HELPERS
// Phân quyền từ GET /me theo SRS §2.1, BR-001, BR-011 & API §3
// ============================================================

import type { Profile } from '../types';

/**
 * U: Đã đăng nhập (Customer, Seller, Admin)
 * C: Quyền mua hàng (Customer hoặc Seller kế thừa quyền Customer theo BR-011)
 * S: Seller (quản lý cửa hàng)
 * A: Admin (quản trị hệ thống trên Web)
 */
export type RequiredAccessLevel = 'U' | 'C' | 'S' | 'A';

export function hasRequiredRole(
  profile: Profile | null | undefined,
  access: RequiredAccessLevel
): boolean {
  if (!profile || !Array.isArray(profile.roles)) return false;
  switch (access) {
    case 'U':
      return profile.roles.length > 0;
    case 'C':
      return profile.roles.includes('customer') || profile.roles.includes('seller');
    case 'S':
      return profile.roles.includes('seller');
    case 'A':
      return profile.roles.includes('admin');
    default:
      return false;
  }
}

export function describeRequiredAccess(access: RequiredAccessLevel): string {
  switch (access) {
    case 'U':
      return 'Tài khoản đã đăng nhập';
    case 'C':
      return 'Khách hàng (Customer / Seller)';
    case 'S':
      return 'Người bán đã được duyệt (Seller)';
    case 'A':
      return 'Quản trị viên (Admin)';
  }
}

const DISALLOWED_REDIRECT_PREFIXES = ['/dang-nhap', '/dang-ky', '/dang-xuat'];

export function resolvePostLoginRedirect(
  nextParam: string | null | undefined,
  profile?: Profile | null
): string {
  if (nextParam && typeof nextParam === 'string') {
    const trimmed = nextParam.trim();
    if (
      trimmed.startsWith('/') &&
      !trimmed.startsWith('//') &&
      !trimmed.includes('\\') &&
      !DISALLOWED_REDIRECT_PREFIXES.some((p) => trimmed === p || trimmed.startsWith(`${p}?`))
    ) {
      return trimmed;
    }
  }
  if (
    profile &&
    profile.roles.includes('admin') &&
    !profile.roles.includes('customer') &&
    !profile.roles.includes('seller')
  ) {
    return '/admin';
  }
  return '/';
}
