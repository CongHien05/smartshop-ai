import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import * as Linking from 'expo-linking';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { useAppStore } from '@/features/store/app-store';
import { parseRecoveryDeepLink, type RecoveryDeepLinkPayload } from '@/lib/auth/auth-core';
import { AppButton, StatusBadge } from '@/components/ui/MobileUI';

type ResetPhase = 'awaiting_token' | 'verifying' | 'ready' | 'invalid' | 'done';

export default function ResetPasswordScreen() {
  const params = useLocalSearchParams<{
    recoveryUrl?: string;
    token_hash?: string;
    token?: string;
    code?: string;
    access_token?: string;
    refresh_token?: string;
    type?: string;
    error?: string;
    error_description?: string;
  }>();
  const liveUrl = Linking.useURL();
  const { establishRecoverySession, completePasswordReset, showToast } = useAppStore();

  const [phase, setPhase] = useState<ResetPhase>('awaiting_token');
  const [manualInput, setManualInput] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const handledKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const candidatePayload: RecoveryDeepLinkPayload | null =
      parseRecoveryDeepLink(params.recoveryUrl) ??
      parseRecoveryDeepLink(liveUrl) ??
      (params.error ||
      params.error_description ||
      params.token_hash ||
      params.token ||
      params.code ||
      (params.access_token && params.refresh_token)
        ? {
            error: params.error_description ?? params.error,
            tokenHash: params.token_hash ?? params.token,
            code: params.code,
            accessToken: params.access_token,
            refreshToken: params.refresh_token,
            type: params.type,
          }
        : null);

    if (!candidatePayload) return;

    const dedupeKey = JSON.stringify(candidatePayload);
    if (handledKeyRef.current === dedupeKey) return;
    handledKeyRef.current = dedupeKey;

    setPhase('verifying');
    setError(null);
    establishRecoverySession(candidatePayload).then((res) => {
      if (!res.ok) {
        setError(res.message);
        setPhase('invalid');
        return;
      }
      setPhase('ready');
    });
  }, [params, liveUrl, establishRecoverySession]);

  const handleManualVerify = async () => {
    const raw = manualInput.trim();
    if (!raw) {
      setError('Vui lòng dán liên kết khôi phục hoặc mã token từ email.');
      return;
    }

    const parsedUrl = parseRecoveryDeepLink(raw);
    const payload: RecoveryDeepLinkPayload = parsedUrl ?? {
      tokenHash: raw,
      type: 'recovery',
    };

    setLoading(true);
    setError(null);
    const res = await establishRecoverySession(payload);
    setLoading(false);

    if (!res.ok) {
      setError(res.message);
      setPhase('invalid');
      return;
    }
    setPhase('ready');
  };

  const handleSaveNewPassword = async () => {
    if (password.length < 8) {
      setError('Mật khẩu mới cần ít nhất 8 ký tự.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setLoading(true);
    setError(null);
    const res = await completePasswordReset(password);
    setLoading(false);

    if (!res.ok) {
      setError(res.message);
      showToast(res.message, 'error');
      return;
    }

    setPhase('done');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Đặt lại mật khẩu</Text>
        <View style={{ width: 36 }} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <View style={[styles.formCard, Shadows.card]}>
            <View style={styles.iconCircle}>
              <Ionicons name="key-outline" size={24} color={Palette.primary} />
            </View>

            {phase === 'verifying' ? (
              <View style={styles.centerBlock}>
                <ActivityIndicator size="large" color={Palette.primary} />
                <Text style={styles.desc}>Đang xác minh liên kết khôi phục mật khẩu...</Text>
              </View>
            ) : phase === 'done' ? (
              <>
                <StatusBadge label="HOÀN TẤT ĐẶT LẠI MẬT KHẨU" tone="success" icon="checkmark-circle" />
                <Text style={styles.cardTitle}>Mật khẩu mới đã được lưu</Text>
                <Text style={styles.desc}>
                  Phiên khôi phục tạm thời đã được đóng an toàn. Bạn có thể đăng nhập ngay bằng mật khẩu mới.
                </Text>
                <AppButton
                  title="Đăng nhập ngay"
                  variant="dark"
                  icon="log-in-outline"
                  onPress={() => router.replace('/auth/login')}
                />
              </>
            ) : phase === 'ready' ? (
              <>
                <StatusBadge label="PHIÊN KHÔI PHỤC HỢP LỆ" tone="indigo" icon="shield-checkmark" />
                <Text style={styles.cardTitle}>Tạo mật khẩu mới</Text>
                <Text style={styles.desc}>
                  Nhập mật khẩu mới tối thiểu 8 ký tự cho tài khoản SmartShop AI của bạn.
                </Text>

                <Text style={styles.label}>Mật khẩu mới</Text>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  placeholder="Ít nhất 8 ký tự"
                  placeholderTextColor={Palette.muted}
                  style={styles.input}
                />

                <Text style={styles.label}>Xác nhận mật khẩu mới</Text>
                <TextInput
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry
                  placeholder="Nhập lại mật khẩu mới"
                  placeholderTextColor={Palette.muted}
                  style={styles.input}
                />

                {error ? <Text style={styles.error}>{error}</Text> : null}

                <AppButton
                  title="Lưu mật khẩu mới"
                  variant="dark"
                  icon="checkmark-circle-outline"
                  loading={loading}
                  onPress={handleSaveNewPassword}
                />
              </>
            ) : (
              <>
                {phase === 'invalid' ? (
                  <StatusBadge
                    label="AUTH_RECOVERY_INVALID"
                    tone="error"
                    icon="alert-circle-outline"
                  />
                ) : null}
                <Text style={styles.cardTitle}>Xác minh khôi phục mật khẩu</Text>
                <Text style={styles.desc}>
                  Mở trực tiếp liên kết từ email trên thiết bị này, hoặc dán liên kết / mã token_hash khôi phục bên dưới để tiếp tục.
                </Text>

                {error ? (
                  <View style={styles.errorBox}>
                    <Ionicons name="alert-circle" size={16} color={Palette.rose} />
                    <Text style={styles.errorBoxText}>{error}</Text>
                  </View>
                ) : null}

                <Text style={styles.label}>Liên kết hoặc mã khôi phục (token_hash)</Text>
                <TextInput
                  value={manualInput}
                  onChangeText={setManualInput}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="mobile://auth/reset-password?token_hash=..."
                  placeholderTextColor={Palette.muted}
                  style={styles.input}
                />

                <AppButton
                  title="Xác minh mã khôi phục"
                  variant="dark"
                  loading={loading}
                  onPress={handleManualVerify}
                />
                <AppButton
                  title="Yêu cầu gửi lại email khôi phục"
                  variant="outline"
                  onPress={() => router.replace('/auth/forgot-password')}
                />
              </>
            )}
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
  body: { padding: Spacing.lg },
  formCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.xl,
    gap: 12,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: Radius.lg,
    backgroundColor: Palette.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerBlock: { alignItems: 'center', gap: 10, paddingVertical: 16 },
  cardTitle: { ...Typography.h2, color: Palette.text },
  desc: { fontSize: 13, color: Palette.textSecondary, lineHeight: 19 },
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
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Palette.roseBg,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  errorBoxText: { fontSize: 12, color: Palette.rose, fontWeight: '700', flex: 1, lineHeight: 17 },
});
