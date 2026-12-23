import React, { useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import { AppButton } from '@/components/ui/MobileUI';
import { displayCatalogLabel } from '../../../../shared/defense-catalog';
import { useAppStore } from '@/features/store/app-store';
import { uploadProductImage, prepareProductImage, type NewProductImage } from '@/lib/commerce/product-images';
import type { SellerProduct } from '@/lib/types';
import { Palette, Radius, Spacing, Typography } from '@/theme/tokens';

type Photo = { id: string; uri: string } | NewProductImage;
type Props = {
  product?: SellerProduct;
  onClose: () => void;
  onSaved: (saved: SellerProduct) => void;
};

export function SellerProductEditor({ product, onClose, onSaved }: Props) {
  const { catalogCategories, createSellerDraftProduct, saveSellerProduct } = useAppStore();
  const [saved, setSaved] = useState(product);
  const [name, setName] = useState(product?.name ?? '');
  const [price, setPrice] = useState(product?.price_amount ?? '');
  const [stock, setStock] = useState(String(product?.stock_quantity ?? 0));
  const [category, setCategory] = useState(product?.category_id ?? '');
  const [description, setDescription] = useState(product?.description ?? '');
  const [photos, setPhotos] = useState<Photo[]>(() =>
    product?.images.map(image => ({ id: image.id, uri: image.url })) ?? []
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);

  async function choosePhoto() {
    if (locked.current) return;
    locked.current = true;
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/jpeg', 'image/png'],
        // Expo Go on Android scopes file access to each experience, while the picker
        // copies to the host app's cache. Use the original Android document URI.
        copyToCacheDirectory: Platform.OS !== 'android',
        base64: false,
      });
      if (result.canceled) return;
      const image = await prepareProductImage(result.assets[0]);
      setPhotos(current => [...current, image]);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không thể chọn ảnh.');
    } finally {
      locked.current = false;
    }
  }

  async function save(publish: boolean) {
    if (locked.current) return;
    if (!name.trim() || !/^\d+$/.test(price) || !/^\d+$/.test(stock) || Number(stock) > 2147483647) {
      setError('Nhập tên, giá bằng đồng và số lượng tồn kho hợp lệ.');
      return;
    }
    if (!category || !catalogCategories.some(item => item.id === category)) {
      setError('Chọn một danh mục đang hoạt động.');
      return;
    }
    if ((publish || saved?.status === 'active') && photos.length === 0) {
      setError('Cần ít nhất một ảnh để mở bán. Hãy chọn ảnh JPEG hoặc PNG.');
      return;
    }
    locked.current = true;
    setBusy(true);
    setError('');
    const fields = {
      name: name.trim(), price_amount: price, category_id: category, description: description.trim() || null,
    };
    let target = saved;
    try {
      if (!target) {
        target = await createSellerDraftProduct(fields);
        // The upload grant requires a product ID. Keep it when a later step fails.
        setSaved(target);
      }
      const patch: Record<string, unknown> = saved ? { ...fields } : {};
      if (Number(stock) !== target.stock_quantity) {
        patch.stock_quantity = Number(stock);
        patch.expected_stock_quantity = target.stock_quantity;
      }
      if (publish) patch.status = 'active';
      const originalImages = target.images;
      const changed = photos.length !== originalImages.length ||
        photos.some((photo, index) => !('id' in photo) || photo.id !== originalImages[index]?.id);
      if (changed) {
        const images = [];
        for (const [position, photo] of photos.entries()) {
          images.push('id' in photo
            ? { position, image_id: photo.id }
            : { position, image_token: await uploadProductImage(target, photo) });
        }
        patch.images = images;
      }
      const result = Object.keys(patch).length ? await saveSellerProduct(target.id, patch) : target;
      onSaved(result);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Không thể lưu sản phẩm.';
      setError(!product && target ? 'Đã giữ bản nháp. ' + message : message);
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  return (
    <Modal animationType="slide" onRequestClose={() => { if (!busy) onClose(); }}>
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <Text style={Typography.h3}>{saved ? 'Sửa sản phẩm' : 'Thêm sản phẩm'}</Text>
          <AppButton title="Đóng" variant="ghost" size="sm" disabled={busy} onPress={onClose} />
        </View>
        <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <View pointerEvents={busy ? 'none' : 'auto'} style={styles.fields}>
              <Text style={styles.label}>Ảnh sản phẩm · JPEG hoặc PNG, tối đa 5 MB mỗi ảnh</Text>
              <ScrollView horizontal contentContainerStyle={styles.photos}>
                {photos.map((photo, index) => (
                  <View key={'id' in photo ? photo.id : photo.uri + index}>
                    <Image source={{ uri: photo.uri }} style={styles.image} accessibilityLabel={'Ảnh ' + (index + 1)} />
                    <AppButton title="Bỏ ảnh" variant="ghost" size="sm" accessibilityLabel={'Bỏ ảnh ' + (index + 1)}
                      onPress={() => setPhotos(current => current.filter((_, i) => i !== index))} />
                  </View>
                ))}
                <AppButton title="Thêm ảnh" variant="outline" icon="image-outline" onPress={choosePhoto} style={styles.addPhoto} />
              </ScrollView>
              {!photos.length && <Text style={styles.hint}>Cần ít nhất một ảnh để mở bán.</Text>}
              <Text style={styles.label}>Tên sản phẩm</Text>
              <TextInput style={styles.input} accessibilityLabel="Tên sản phẩm" value={name} onChangeText={setName} />
              <Text style={styles.label}>Danh mục</Text>
              <View style={styles.categories}>
                {catalogCategories.map(item => (
                  <TouchableOpacity key={item.id} accessibilityRole="button" accessibilityState={{ selected: category === item.id }}
                    style={[styles.chip, category === item.id && styles.selected]} onPress={() => setCategory(item.id)}>
                    <Text style={{ color: category === item.id ? Palette.white : Palette.text }}>{displayCatalogLabel(item.name)}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={styles.label}>Giá (VND)</Text>
              <TextInput accessibilityLabel="Giá (VND)" style={styles.input} keyboardType="number-pad" value={price} onChangeText={setPrice} />
              <Text style={styles.label}>Tồn kho</Text>
              <TextInput accessibilityLabel="Tồn kho" style={styles.input} keyboardType="number-pad" value={stock} onChangeText={setStock} />
              <Text style={styles.label}>Mô tả</Text>
              <TextInput accessibilityLabel="Mô tả" style={[styles.input, styles.description]} multiline value={description} onChangeText={setDescription} />
            </View>
            {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
            {saved?.status !== 'active' && !saved?.moderation_hidden && (
              <AppButton title="Lưu và mở bán" disabled={busy} onPress={() => save(true)} />
            )}
            <AppButton title={saved ? 'Lưu thay đổi' : 'Lưu bản nháp'} variant="dark" loading={busy} onPress={() => save(false)} />
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Palette.surface },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.lg },
  content: { padding: Spacing.lg, gap: 12 },
  fields: { gap: 10 },
  photos: { gap: 12, alignItems: 'flex-start' },
  image: { width: 108, height: 108, borderRadius: Radius.md, backgroundColor: Palette.background },
  addPhoto: { height: 108 },
  label: { fontSize: 13, color: Palette.text, fontWeight: '700' },
  hint: { fontSize: 13, color: Palette.textSecondary },
  error: { fontSize: 14, color: Palette.error },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { backgroundColor: Palette.surfaceMuted, borderRadius: Radius.pill, paddingHorizontal: 13, paddingVertical: 10 },
  selected: { backgroundColor: Palette.obsidian },
  input: { borderWidth: 1, borderColor: Palette.border, borderRadius: Radius.md, padding: 12, color: Palette.text },
  description: { minHeight: 80, textAlignVertical: 'top' },
});
