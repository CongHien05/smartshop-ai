import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography } from '@/theme/tokens';
import { useAppStore } from '@/features/store/app-store';
import { AppButton } from '@/components/ui/MobileUI';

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
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Đăng nhập</Text>
        <View style={{ width: 22 }} />
      </View>

      <View style={styles.body}>
        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            Chế độ Demo: Sử dụng expo-secure-store cho trạng thái phiên cục bộ. Khi cấu hình Supabase Auth, đăng nhập sẽ xác thực trực tiếp qua Supabase SDK.
          </Text>
        </View>

        <Text style={styles.label}>Email</Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          style={styles.input}
        />

        <Text style={styles.label}>Mật khẩu</Text>
        <TextInput
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          style={styles.input}
        />

        <AppButton title="Đăng nhập (Demo)" onPress={handleLogin} style={{ marginTop: 12 }} />

        <View style={styles.linksRow}>
          <TouchableOpacity onPress={() => router.push('/auth/register')}>
            <Text style={styles.link}>Tạo tài khoản mới</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.push('/auth/forgot-password')}>
            <Text style={styles.link}>Quên mật khẩu?</Text>
          </TouchableOpacity>
        </View>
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
  notice: {
    backgroundColor: Palette.primaryLight,
    padding: Spacing.md,
    borderRadius: Radius.md,
    marginBottom: 8,
  },
  noticeText: { fontSize: 12, color: Palette.primaryDark, lineHeight: 17 },
  label: { fontSize: 13, fontWeight: '700', color: Palette.text },
  linksRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 },
  link: { fontSize: 13, fontWeight: '700', color: Palette.primary },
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
});
