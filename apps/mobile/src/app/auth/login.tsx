import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { useAppStore } from '@/features/store/app-store';
import { AppButton, StatusBadge } from '@/components/ui/MobileUI';

export default function LoginScreen() {
  const { signInDemo, showToast } = useAppStore();
  const [email, setEmail] = useState('minhanh@smartshop.demo');
  const [password, setPassword] = useState('123456');

  const handleLogin = async () => {
    if (!email.includes('@') || password.length < 6) {
      showToast('Email không hợp lệ hoặc mật khẩu dưới 6 ký tự', 'error');
      return;
    }
    await signInDemo('Nguyễn Minh Anh');
    router.replace('/(tabs)/account');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Đăng nhập</Text>
        <View style={{ width: 36 }} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={[styles.brandBanner, Shadows.floating]}>
          <View style={styles.bannerOrb} />
          <StatusBadge label="EXPO SECURE STORE · DEMO SESSION" tone="indigo" icon="lock-closed" />
          <Text style={styles.brandTitle}>Chào mừng quay lại SmartShop AI</Text>
          <Text style={styles.brandSub}>
            Phiên Demo lưu an toàn cục bộ. Khi cấu hình Supabase Auth, màn hình này kết nối trực tiếp Supabase SDK.
          </Text>
        </View>

        <View style={[styles.formCard, Shadows.card]}>
          <Text style={styles.label}>Email đăng nhập</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            placeholder="email@smartshop.demo"
            placeholderTextColor={Palette.muted}
            style={styles.input}
          />

          <Text style={styles.label}>Mật khẩu</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="Tối thiểu 6 ký tự"
            placeholderTextColor={Palette.muted}
            style={styles.input}
          />

          <AppButton
            title="Đăng nhập (Demo)"
            variant="dark"
            icon="log-in-outline"
            onPress={handleLogin}
            style={{ marginTop: 8 }}
          />

          <View style={styles.linksRow}>
            <TouchableOpacity onPress={() => router.push('/auth/register')}>
              <Text style={styles.link}>Tạo tài khoản mới</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => router.push('/auth/forgot-password')}>
              <Text style={styles.link}>Quên mật khẩu?</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
      </KeyboardAvoidingView>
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
    backgroundColor: 'rgba(99,102,241,0.32)',
  },
  brandTitle: { ...Typography.h1, color: Palette.white, marginTop: 2 },
  brandSub: { fontSize: 12, color: '#CBD5E1', lineHeight: 17 },
  formCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.lg,
    gap: 10,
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
  linksRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  link: { fontSize: 13, fontWeight: '700', color: Palette.primary },
});
