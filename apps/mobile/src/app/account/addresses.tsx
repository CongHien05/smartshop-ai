import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography, Shadows } from '@/theme/tokens';
import { useAppStore } from '@/features/store/app-store';
import { AppButton, EmptyStateView, StatusBadge } from '@/components/ui/MobileUI';
import { MobileRoleGuard } from '@/components/auth/MobileRoleGuard';

export default function AddressesScreen() {
  const { addresses, addAddress, updateAddress, removeAddress, showToast } = useAppStore();
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [addressText, setAddressText] = useState('');

  const handleStartEdit = (addrId: string) => {
    const found = addresses.find((a) => a.id === addrId);
    if (!found) return;
    setEditingId(found.id);
    setName(found.recipient_name);
    setPhone(found.recipient_phone);
    setAddressText(found.address_text);
    setFormOpen(true);
  };

  const handleToggleForm = () => {
    if (formOpen) {
      setFormOpen(false);
      setEditingId(null);
      setName('');
      setPhone('');
      setAddressText('');
      return;
    }
    setEditingId(null);
    setFormOpen(true);
  };

  const handleSave = async () => {
    if (name.trim().length < 2 || phone.trim().length < 9 || addressText.trim().length < 6) {
      showToast('Vui lòng nhập đầy đủ tên, số điện thoại (≥ 9 số) và địa chỉ.', 'warning');
      return;
    }
    const payload = {
      recipient_name: name.trim(),
      recipient_phone: phone.trim(),
      address_text: addressText.trim(),
    };
    if (editingId) {
      if (!(await updateAddress(editingId, payload))) return;
    } else {
      if (!(await addAddress(payload))) return;
    }
    setName('');
    setPhone('');
    setAddressText('');
    setEditingId(null);
    setFormOpen(false);
  };

  return (
    <MobileRoleGuard access="C" showBackButton title="Sổ địa chỉ">
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          style={styles.iconBtn}
        >
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Sổ địa chỉ ({addresses.length})</Text>
        <TouchableOpacity
          onPress={handleToggleForm}
          accessibilityRole="button"
          accessibilityLabel={formOpen ? 'Đóng biểu mẫu địa chỉ' : 'Thêm địa chỉ mới'}
          style={styles.iconBtn}
        >
          <Ionicons name={formOpen ? 'close' : 'add'} size={22} color={Palette.primary} />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {formOpen && (
          <View style={[styles.card, Shadows.card]}>
            <Text style={styles.cardTitle}>
              {editingId ? 'Chỉnh sửa địa chỉ nhận hàng (Demo)' : 'Thêm địa chỉ nhận hàng (Demo)'}
            </Text>
            <TextInput
              placeholder="Tên người nhận"
              placeholderTextColor={Palette.muted}
              value={name}
              onChangeText={setName}
              style={styles.input}
            />
            <TextInput
              placeholder="Số điện thoại"
              placeholderTextColor={Palette.muted}
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              style={styles.input}
            />
            <TextInput
              placeholder="Địa chỉ chi tiết (số nhà, đường, quận/huyện...)"
              placeholderTextColor={Palette.muted}
              value={addressText}
              onChangeText={setAddressText}
              multiline
              style={[styles.input, { minHeight: 66, textAlignVertical: 'top' }]}
            />
            <AppButton title="Lưu địa chỉ" variant="dark" onPress={handleSave} />
          </View>
        )}

        {addresses.length === 0 ? (
          <EmptyStateView
            icon="location-outline"
            title="Chưa có địa chỉ nào"
            actionLabel="Thêm địa chỉ"
            onAction={() => setFormOpen(true)}
          />
        ) : (
          addresses.map((addr, idx) => (
            <View key={addr.id} style={[styles.card, Shadows.card]}>
              <View style={styles.rowBetween}>
                <View style={styles.addrTitleRow}>
                  <View style={styles.pinBox}>
                    <Ionicons name="location" size={16} color={Palette.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.addrName}>
                      {addr.recipient_name} · {addr.recipient_phone}
                    </Text>
                    {idx === 0 && (
                      <View style={{ marginTop: 4 }}>
                        <StatusBadge label="Địa chỉ chính" tone="indigo" />
                      </View>
                    )}
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <TouchableOpacity
                    onPress={() => handleStartEdit(addr.id)}
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityLabel={`Sửa địa chỉ ${addr.recipient_name}`}
                    style={styles.editBtn}
                  >
                    <Ionicons name="create-outline" size={17} color={Palette.primaryDark} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => removeAddress(addr.id)}
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityLabel={`Xóa địa chỉ ${addr.recipient_name}`}
                    style={styles.delBtn}
                  >
                    <Ionicons name="trash-outline" size={17} color={Palette.rose} />
                  </TouchableOpacity>
                </View>
              </View>
              <Text style={styles.addrText}>{addr.address_text}</Text>
            </View>
          ))
        )}
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
    </MobileRoleGuard>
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
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { ...Typography.h3, color: Palette.text },
  content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: 32 },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.lg,
    gap: 10,
  },
  cardTitle: { ...Typography.h3, color: Palette.text },
  input: {
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.background,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: Palette.text,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  addrTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  pinBox: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    backgroundColor: Palette.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addrName: { fontSize: 14, fontWeight: '700', color: Palette.text },
  addrText: { fontSize: 13, color: Palette.textSecondary, lineHeight: 19 },
  editBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.sm,
    backgroundColor: Palette.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  delBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.sm,
    backgroundColor: Palette.roseBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
