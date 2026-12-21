import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as Linking from 'expo-linking';
import { AppButton } from '@/components/ui/MobileUI';
import { MOBILE_AUTH_EMAIL_PATH, parseAuthEmailCallback } from '@/lib/auth/auth-core';
import { Palette, Spacing, Typography } from '@/theme/tokens';

export default function ConfirmEmailScreen() {
  const callback = parseAuthEmailCallback(
    Linking.useLinkingURL(),
    Linking.createURL(MOBILE_AUTH_EMAIL_PATH.confirmation)
  );
  const invalid = Boolean(callback?.error);

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.content}>
        <Text style={styles.title}>Xác nhận email</Text>
        <Text style={styles.description}>
          {invalid
            ? 'Liên kết xác nhận không hợp lệ hoặc đã hết hạn. Hãy kiểm tra email mới nhất.'
            : 'Sau khi xác nhận email, hãy đăng nhập bằng mật khẩu bạn đã tạo.'}
        </Text>
        <AppButton title="Đi tới Đăng nhập" onPress={() => router.replace('/auth/login')} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Palette.background },
  content: { flex: 1, justifyContent: 'center', padding: Spacing.xl, gap: Spacing.md },
  title: { ...Typography.h2, color: Palette.text },
  description: { ...Typography.body, color: Palette.textSecondary },
});
