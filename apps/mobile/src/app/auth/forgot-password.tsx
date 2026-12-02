import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography } from '@/theme/tokens';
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
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Quên mật khẩu</Text>
        <View style={{ width: 22 }} />
      </View>

      <View style={styles.body}>
        <Text style={styles.desc}>
          Nhập email đã đăng ký. Nếu email hợp lệ, hệ thống sẽ gửi hướng dẫn đặt lại mật khẩu.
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
            <Text style={styles.sentText}>
              Nếu email tồn tại trong hệ thống, bạn sẽ nhận được hướng dẫn trong ít phút. (Demo: chưa gửi email thật.)
            </Text>
          </View>
        ) : null}
        <AppButton title="Gửi hướng dẫn (Demo)" onPress={handleSubmit} />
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
  body: { padding: Spacing.xl, gap: 10 },
  desc: { fontSize: 13, color: Palette.textSecondary, lineHeight: 18 },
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
  sentBox: { backgroundColor: Palette.successBg, borderRadius: Radius.md, padding: Spacing.md },
  sentText: { fontSize: 12, color: Palette.success, lineHeight: 17, fontWeight: '600' },
});
