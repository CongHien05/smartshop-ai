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
import { AppButton } from '@/components/ui/MobileUI';

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Email không hợp lệ.');
      return;
    }
    setError(null);
    // Phản hồi trung tính theo API Design: không tiết lộ email có tồn tại hay không.
    setSent(true);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Khôi phục mật khẩu</Text>
        <View style={{ width: 36 }} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <View style={[styles.formCard, Shadows.card]}>
          <View style={styles.iconCircle}>
            <Ionicons name="mail-open-outline" size={24} color={Palette.primary} />
          </View>
          <Text style={styles.cardTitle}>Đặt lại mật khẩu qua Email</Text>
          <Text style={styles.desc}>
            Nhập email đã đăng ký. Hệ thống luôn phản hồi trung tính để bảo vệ quyền riêng tư tài khoản.
          </Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            placeholder="email@example.com"
            placeholderTextColor={Palette.muted}
            style={styles.input}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {sent ? (
            <View style={styles.sentBox}>
              <Ionicons name="checkmark-circle" size={16} color={Palette.emerald} />
              <Text style={styles.sentText}>
                Nếu email tồn tại trong hệ thống, bạn sẽ nhận được hướng dẫn trong ít phút. (Demo: chưa gửi email thật.)
              </Text>
            </View>
          ) : null}
          <AppButton title="Gửi hướng dẫn (Demo)" variant="dark" onPress={handleSubmit} />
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
  cardTitle: { ...Typography.h2, color: Palette.text },
  desc: { fontSize: 13, color: Palette.textSecondary, lineHeight: 19 },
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
  sentBox: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: Palette.emeraldBg,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  sentText: { fontSize: 12, color: Palette.emerald, lineHeight: 17, fontWeight: '600', flex: 1 },
});
