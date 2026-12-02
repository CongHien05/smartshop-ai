import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { useAppStore } from '@/features/store/app-store';
import { AppButton, StatusBadge } from '@/components/ui/MobileUI';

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
    router.replace('/(tabs)/account');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Đăng ký tài khoản</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={[styles.brandBanner, Shadows.floating]}>
          <View style={styles.bannerOrb} />
          <StatusBadge label="DEMO SIGN UP · SUPABASE READY" tone="indigo" icon="person-add" />
          <Text style={styles.brandTitle}>Tham gia SmartShop AI</Text>
          <Text style={styles.brandSub}>
            Chế độ Demo không tạo tài khoản thật. Khi nối Backend sẽ gọi signUp qua Supabase Auth SDK.
          </Text>
        </View>

        <View style={[styles.formCard, Shadows.card]}>
          <Text style={styles.label}>Tên hiển thị</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Ví dụ: Nguyễn Minh Anh"
            placeholderTextColor={Palette.muted}
            style={styles.input}
          />
          <Text style={styles.label}>Email</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            placeholder="email@example.com"
            placeholderTextColor={Palette.muted}
            style={styles.input}
          />
          <Text style={styles.label}>Mật khẩu (tối thiểu 8 ký tự)</Text>
          <TextInput value={password} onChangeText={setPassword} secureTextEntry style={styles.input} />
          <Text style={styles.label}>Xác nhận mật khẩu</Text>
          <TextInput value={confirm} onChangeText={setConfirm} secureTextEntry style={styles.input} />

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <AppButton
            title="Tạo tài khoản (Demo)"
            variant="dark"
            icon="checkmark-circle-outline"
            onPress={handleRegister}
            style={{ marginTop: 6 }}
          />
          <TouchableOpacity onPress={() => router.replace('/auth/login')}>
            <Text style={styles.link}>Đã có tài khoản? Đăng nhập</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Palette.background },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    backgroundColor: Palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSubtle,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { ...Typography.h3, color: Palette.text },
  body: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: 32 },
  brandBanner: {
    backgroundColor: Palette.obsidian,
    borderRadius: Radius.xxl,
    padding: Spacing.xl,
    gap: 8,
    overflow: 'hidden',
  },
  bannerOrb: {
    position: 'absolute',
    top: -35,
    right: -25,
    width: 130,
    height: 130,
    borderRadius: 999,
    backgroundColor: 'rgba(139,92,246,0.28)',
  },
  brandTitle: { ...Typography.h1, color: Palette.white, marginTop: 2 },
  brandSub: { fontSize: 12, color: '#CBD5E1', lineHeight: 17 },
  formCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.lg,
    gap: 9,
  },
  label: { fontSize: 12, fontWeight: '700', color: Palette.textSecondary },
  input: {
    backgroundColor: Palette.background,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: Palette.text,
  },
  error: { fontSize: 12, color: Palette.rose, fontWeight: '700' },
  link: { textAlign: 'center', marginTop: 8, fontSize: 13, fontWeight: '700', color: Palette.primary },
});
