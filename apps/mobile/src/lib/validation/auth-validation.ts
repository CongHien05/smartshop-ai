const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email.trim());
}

export function validateRegistration(input: {
  name: string;
  email: string;
  password: string;
  confirm: string;
}): string | null {
  if (input.name.trim().length < 2) return 'Tên hiển thị cần ít nhất 2 ký tự.';
  if (!isValidEmail(input.email)) return 'Email không hợp lệ.';
  if (input.password.length < 8) return 'Mật khẩu cần ít nhất 8 ký tự.';
  if (input.password !== input.confirm) return 'Mật khẩu xác nhận không khớp.';
  return null;
}
