import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography } from '@/theme/tokens';
import { useAppStore } from '@/features/store/app-store';
import { AppButton } from '@/components/ui/MobileUI';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateRegistration(input: {
  name: string;
  email: string;
  password: string;
  confirm: string;
}): string | null {
  if (input.name.trim().length < 2) return 'Tên hiển thị cần ít nhất 2 ký tự.';
  if (!EMAIL_RE.test(input.email.trim())) return 'Email không hợp lệ.';
  if (input.password.length < 8) return 'Mật khẩu cần ít nhất 8 ký tự.';
  if (input.password !== input.confirm) return 'Mật khẩu xác nhận không khớp.';
  return null;
}

export default function RegisterScreen() {
  const { signInDemo, showToast } = useAppStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleRegister = async () => {
    const err = validateRegistration({ name, email, password, confirm });
    setError(err);
    if (err) return;
    showToast('Đăng ký Demo: chưa tạo tài khoản Supabase thật', 'info');
    await signInDemo(name.trim());
    router.replace('/account');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Đăng ký</Text>
        <View style={{ width: 22 }} />
      </View>

      <View style={styles.body}>
        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            Chế độ Demo: không tạo tài khoản thật. Khi cấu hình Supabase Auth, form này sẽ gọi signUp qua Supabase SDK.
          </Text>
        </View>

        <Text style={styles.label}>Tên hiển thị</Text>
        <TextInput value={name} onChangeText={setName} style={styles.input} />
        <Text style={styles.label}>Email</Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          style={styles.input}
        />
        <Text style={styles.label}>Mật khẩu (tối thiểu 8 ký tự)</Text>
        <TextInput value={password} onChangeText={setPassword} secureTextEntry style={styles.input} />
        <Text style={styles.label}>Xác nhận mật khẩu</Text>
        <TextInput value={confirm} onChangeText={setConfirm} secureTextEntry style={styles.input} />

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <AppButton title="Tạo tài khoản (Demo)" onPress={handleRegister} style={{ marginTop: 8 }} />
        <TouchableOpacity onPress={() => router.replace('/auth/login')}>
          <Text style={styles.link}>Đã có tài khoản? Đăng nhập</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Palette.background },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.lg,
    backgroundColor: Palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
  },
  topTitle: { ...Typography.h2, color: Palette.text },
  body: { padding: Spacing.xl, gap: 8 },
  notice: { backgroundColor: Palette.primaryLight, padding: Spacing.md, borderRadius: Radius.md, marginBottom: 6 },
  noticeText: { fontSize: 12, color: Palette.primaryDark, lineHeight: 17 },
  label: { fontSize: 13, fontWeight: '700', color: Palette.text },
  input: {
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: Palette.text,
  },
  error: { fontSize: 12, color: Palette.error, fontWeight: '600' },
  link: { textAlign: 'center', marginTop: 12, fontSize: 13, fontWeight: '700', color: Palette.primary },
});
