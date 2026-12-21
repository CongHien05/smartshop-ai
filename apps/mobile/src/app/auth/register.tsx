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
import { validateRegistration } from '@/lib/validation/auth-validation';
import { AppButton, StatusBadge } from '@/components/ui/MobileUI';

export default function RegisterScreen() {
  const { signUp, showToast } = useAppStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRegister = async () => {
    const err = validateRegistration({ name, email, password, confirm });
    setError(err);
    if (err) return;

    setLoading(true);
    const res = await signUp({
      displayName: name.trim(),
      email: email.trim(),
      password,
    });
    setLoading(false);

    if (!res.ok) {
      setError(res.message);
      showToast(res.message, 'error');
      return;
    }

    if (res.requiresEmailConfirmation) {
      setConfirmationSent(true);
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
        <Text style={styles.topTitle}>Đăng ký tài khoản</Text>
        <View style={{ width: 48 }} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <View style={[styles.brandBanner, Shadows.floating]}>
            <View style={styles.bannerOrb} />
            <StatusBadge label="SUPABASE AUTH · CUSTOMER PROFILE" tone="indigo" icon="person-add" />
            <Text style={styles.brandTitle}>Tham gia SmartShop AI</Text>
            <Text style={styles.brandSub}>
              Tạo tài khoản qua Supabase Auth SDK và tự động khởi tạo hồ sơ mua sắm qua GET/PATCH /me.
            </Text>
          </View>

          {confirmationSent ? (
            <View style={[styles.formCard, Shadows.card]}>
              <View style={styles.confirmBox}>
                <Ionicons name="checkmark-circle" size={20} color={Palette.emerald} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.confirmTitle}>Đã tiếp nhận yêu cầu đăng ký</Text>
                  <Text style={styles.confirmText}>
                    Nếu email {email.trim()} chưa được sử dụng, hệ thống đã gửi liên kết xác nhận.
                    Mở liên kết xác nhận trong trình duyệt, sau đó quay lại Expo Go hoặc ứng dụng để đăng nhập.
                  </Text>
                </View>
              </View>
              <AppButton
                title="Đi tới Đăng nhập"
                variant="dark"
                icon="log-in-outline"
                onPress={() => router.replace('/auth/login')}
              />
            </View>
          ) : (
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
                autoCorrect={false}
                placeholder="email@example.com"
                placeholderTextColor={Palette.muted}
                style={styles.input}
              />
              <Text style={styles.label}>Mật khẩu (tối thiểu 8 ký tự)</Text>
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                placeholder="Ít nhất 8 ký tự"
                placeholderTextColor={Palette.muted}
                style={styles.input}
              />
              <Text style={styles.label}>Xác nhận mật khẩu</Text>
              <TextInput
                value={confirm}
                onChangeText={setConfirm}
                secureTextEntry
                placeholder="Nhập lại mật khẩu"
                placeholderTextColor={Palette.muted}
                style={styles.input}
              />

              {error ? <Text style={styles.error}>{error}</Text> : null}

              <AppButton
                title="Tạo tài khoản"
                variant="dark"
                icon="checkmark-circle-outline"
                loading={loading}
                onPress={handleRegister}
                style={{ marginTop: 6 }}
              />
              <TouchableOpacity onPress={() => router.replace('/auth/login')}>
                <Text style={styles.link}>Đã có tài khoản? Đăng nhập</Text>
              </TouchableOpacity>
            </View>
          )}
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
  confirmBox: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: Palette.emeraldBg,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  confirmTitle: { fontSize: 14, fontWeight: '800', color: Palette.emerald },
  confirmText: { fontSize: 12, color: Palette.emerald, lineHeight: 18, marginTop: 4 },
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
