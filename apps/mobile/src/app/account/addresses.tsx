import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette, Radius, Spacing, Typography } from '@/theme/tokens';
import { useAppStore } from '@/features/store/app-store';
import { AppButton, EmptyStateView } from '@/components/ui/MobileUI';

export default function AddressesScreen() {
  const { addresses, addAddress, removeAddress, showToast } = useAppStore();
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [addressText, setAddressText] = useState('');

  const handleSave = () => {
    if (name.trim().length < 2 || phone.trim().length < 9 || addressText.trim().length < 6) {
      showToast('Vui lòng nhập đầy đủ tên, số điện thoại (≥ 9 số) và địa chỉ.', 'warning');
      return;
    }
    addAddress({
      recipient_name: name.trim(),
      recipient_phone: phone.trim(),
      address_text: addressText.trim(),
    });
    setName('');
    setPhone('');
    setAddressText('');
    setFormOpen(false);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Sổ địa chỉ ({addresses.length})</Text>
        <TouchableOpacity onPress={() => setFormOpen((o) => !o)}>
          <Ionicons name={formOpen ? 'close' : 'add'} size={24} color={Palette.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {formOpen && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Thêm địa chỉ nhận hàng (Demo)</Text>
            <TextInput
              placeholder="Tên người nhận"
              value={name}
              onChangeText={setName}
              style={styles.input}
            />
            <TextInput
              placeholder="Số điện thoại"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              style={styles.input}
            />
            <TextInput
              placeholder="Địa chỉ chi tiết (số nhà, đường, quận/huyện...)"
              value={addressText}
              onChangeText={setAddressText}
              multiline
              style={[styles.input, { minHeight: 62, textAlignVertical: 'top' }]}
            />
            <AppButton title="Lưu địa chỉ" onPress={handleSave} />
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
          addresses.map((addr) => (
            <View key={addr.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.addrName}>
                  {addr.recipient_name} · {addr.recipient_phone}
                </Text>
                <TouchableOpacity onPress={() => removeAddress(addr.id)} hitSlop={8}>
                  <Ionicons name="trash-outline" size={18} color={Palette.error} />
                </TouchableOpacity>
              </View>
              <Text style={styles.addrText}>{addr.address_text}</Text>
            </View>
          ))
        )}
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
    padding: Spacing.lg,
    backgroundColor: Palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
  },
  topTitle: { ...Typography.h2, color: Palette.text },
  content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: 32 },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: Spacing.lg,
    gap: 8,
  },
  cardTitle: { ...Typography.h3, color: Palette.text },
  input: {
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: Palette.text,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  addrName: { fontSize: 14, fontWeight: '700', color: Palette.text },
  addrText: { fontSize: 13, color: Palette.textSecondary, lineHeight: 18 },
});
