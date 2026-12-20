// ============================================================
// SMARTSHOP AI — UTILITY FUNCTIONS
// ============================================================

/**
 * Format a VND integer string for display.
 * e.g. "449000" → "449.000 ₫"
 */
export function formatVND(amount: string | number): string {
  try {
    return `${Number(amount).toLocaleString('vi-VN')} ₫`;
  } catch {
    return `${amount} ₫`;
  }
}

/**
 * Format a date string in Vietnamese locale.
 */
export function formatDate(iso: string, options?: Intl.DateTimeFormatOptions): string {
  try {
    return new Date(iso).toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      ...options,
    });
  } catch {
    return iso;
  }
}

/**
 * Format a date with time in Vietnamese locale.
 */
export function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

/**
 * Generate a UUID v4 for idempotency keys.
 */
export function generateUUID(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  // Fallback
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Clamp a number between min and max.
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Truncate a string to max length with ellipsis.
 */
export function truncate(str: string, maxLength: number): string {
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength) + '…';
}

/**
 * Returns initials from a display name (up to 2 chars).
 */
export function getInitials(name: string | null): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

/**
 * Calculate discount percentage.
 */
export function discountPercent(original: string, current: string): number {
  const orig = Number(original);
  const curr = Number(current);
  if (!orig || orig <= curr) return 0;
  return Math.round(((orig - curr) / orig) * 100);
}

/**
 * Format video duration from milliseconds.
 */
export function formatDuration(ms: number | null): string {
  if (!ms) return '';
  const totalSec = Math.floor(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec.toString().padStart(2, '0')}`;
}

/**
 * Format relative time (e.g. "3 ngày trước").
 */
export function formatRelativeTime(iso: string, now?: number): string {
  if (now === undefined) return formatDate(iso);
  try {
    const diff = now - new Date(iso).getTime();
    const seconds = Math.floor(diff / 1000);
    if (seconds < 60) return 'vừa xong';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} phút trước`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} giờ trước`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days} ngày trước`;
    const months = Math.floor(days / 30);
    if (months < 12) return `${months} tháng trước`;
    return `${Math.floor(months / 12)} năm trước`;
  } catch {
    return iso;
  }
}

/**
 * Map order status to Vietnamese label.
 */
export function orderStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    pending: 'Chờ xác nhận',
    confirmed: 'Đã xác nhận',
    shipping: 'Đang giao hàng',
    delivered: 'Đã giao hàng',
    cancelled: 'Đã hủy',
  };
  return labels[status] ?? status;
}

/**
 * Map order status to color class.
 */
export function orderStatusColor(status: string): string {
  const colors: Record<string, string> = {
    pending: 'text-amber-700 bg-amber-50 border-amber-200',
    confirmed: 'text-blue-700 bg-blue-50 border-blue-200',
    shipping: 'text-indigo-700 bg-indigo-50 border-indigo-200',
    delivered: 'text-green-700 bg-green-50 border-green-200',
    cancelled: 'text-slate-600 bg-slate-100 border-slate-200',
  };
  return colors[status] ?? 'text-slate-600 bg-slate-50 border-slate-200';
}

/**
 * Map product status to Vietnamese label.
 */
export function productStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    draft: 'Nháp',
    active: 'Đang bán',
    hidden: 'Đã ẩn',
  };
  return labels[status] ?? status;
}

/**
 * Map payment method to Vietnamese label.
 */
export function paymentMethodLabel(method: string): string {
  const labels: Record<string, string> = {
    demo_cod: 'Thanh toán khi nhận hàng (Demo)',
    demo_paid: 'Đã thanh toán (Demo)',
  };
  return labels[method] ?? method;
}

/**
 * Calculate cart total for a given shop_id (for checkout selection).
 */
export function calculateSelectionTotal(items: Array<{ quantity: number; product: { price_amount: string } | null }>): number {
  return items.reduce((sum, item) => {
    if (!item.product) return sum;
    return sum + Number(item.product.price_amount) * item.quantity;
  }, 0);
}
