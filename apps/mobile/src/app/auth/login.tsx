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
import { isValidEmail } from '@/lib/validation/auth-validation';
import { AppButton, StatusBadge } from '@/components/ui/MobileUI';

export default function LoginScreen() {
  const { signIn, sessionExpired, showToast } = useAppStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    if (!isValidEmail(email)) {
      setError('Vui lòng nhập địa chỉ email hợp lệ.');
      return;
    }
    if (!password) {
      setError('Vui lòng nhập mật khẩu.');
      return;
    }

    setLoading(true);
    setError(null);

    const res = await signIn(email.trim(), password);
    setLoading(false);

    if (!res.ok) {
      setError(res.message);
      showToast(res.message, 'error');
      return;
    }

    router.replace('/(tabs)/account');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Đăng nhập</Text>
        <View style={{ width: 48 }} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <View style={[styles.brandBanner, Shadows.floating]}>
            <View style={styles.bannerOrb} />
            <StatusBadge label="EXPO SECURE STORE · SUPABASE AUTH" tone="indigo" icon="lock-closed" />
            <Text style={styles.brandTitle}>Chào mừng quay lại SmartShop AI</Text>
            <Text style={styles.brandSub}>
              Phiên đăng nhập được bảo vệ qua Expo SecureStore và đồng bộ vai trò nghiệp vụ trực tiếp từ GET /me.
            </Text>
          </View>

          {sessionExpired && !error ? (
            <View style={styles.expiredBox}>
              <Ionicons name="time-outline" size={16} color={Palette.warning} />
              <Text style={styles.expiredText}>
                Phiên đăng nhập trước đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.
              </Text>
            </View>
          ) : null}

          <View style={[styles.formCard, Shadows.card]}>
            {error ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={16} color={Palette.rose} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <Text style={styles.label}>Email đăng nhập</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="ban@example.com"
              placeholderTextColor={Palette.muted}
              style={styles.input}
            />

            <Text style={styles.label}>Mật khẩu</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="Nhập mật khẩu"
              placeholderTextColor={Palette.muted}
              style={styles.input}
            />

            <AppButton
              title="Đăng nhập"
              variant="dark"
              icon="log-in-outline"
              loading={loading}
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
    width: 48,
    height: 48,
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
  expiredBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Palette.warningBg,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  expiredText: { fontSize: 12, color: Palette.warning, fontWeight: '600', flex: 1, lineHeight: 17 },
  formCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.lg,
    gap: 10,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Palette.roseBg,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  errorText: { fontSize: 12, color: Palette.rose, fontWeight: '700', flex: 1, lineHeight: 17 },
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
