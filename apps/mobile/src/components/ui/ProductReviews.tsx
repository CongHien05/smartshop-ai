import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { AppButton } from './MobileUI';
import { mobileApi } from '@/lib/api/client';
import type { ProductReviewPage } from '@/lib/api/endpoints';
import { Palette, Radius, Spacing } from '@/theme/tokens';

export function ProductReviews({ productId }: { productId: string }) {
  const [revision, setRevision] = useState(0);
  return <ProductReviewList key={productId + ':' + revision} productId={productId}
    onRetry={() => setRevision((value) => value + 1)} />;
}

function ProductReviewList({ productId, onRetry }: { productId: string; onRetry: () => void }) {
  const [page, setPage] = useState<ProductReviewPage>();
  const [error, setError] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    void mobileApi.getProductReviews(productId).then((result) => {
      if (!active) return;
      if (result.ok) {
        setPage(result.data);
        setError('');
      } else {
        setPage(undefined);
        setError(result.error.message);
      }
    });
    return () => { active = false; };
  }, [productId]));

  async function loadMore() {
    if (!page?.next_cursor || loadingMore) return;
    const previous = page;
    setLoadingMore(true);
    setError('');
    try {
      const result = await mobileApi.getProductReviews(productId, previous.next_cursor ?? undefined);
      if (result.ok) {
        setPage((current) => current === previous
          ? { ...result.data, items: [...previous.items, ...result.data.items] }
          : current);
      } else {
        setError(result.error.message);
      }
    } finally { setLoadingMore(false); }
  }

  const average = page?.summary.average_rating;
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.title}>Đánh giá sản phẩm</Text>
      {error && <Text accessibilityRole="alert" style={styles.message}>{error}</Text>}
      {!page && !error && <Text style={styles.message}>Đang tải đánh giá…</Text>}
      {page && (average == null
        ? <Text style={styles.message}>Chưa có đánh giá.</Text>
        : <Text style={styles.message}>{average.toLocaleString('vi-VN')}/5 · {page.summary.count} đánh giá</Text>)}
      {page?.items.map((review) => (
        <View key={review.id} style={styles.review}>
          <Text style={styles.title}>{review.stars}/5 sao · {new Date(review.created_at).toLocaleDateString('vi-VN')}</Text>
          <Text style={styles.message}>{review.body}</Text>
        </View>
      ))}
      {page?.next_cursor && <AppButton title="Xem thêm" onPress={loadMore} variant="outline" loading={loadingMore} style={styles.touch} />}
      {error && <AppButton title="Thử lại" onPress={onRetry} variant="ghost" style={styles.touch} />}
    </View>
  );
}

export function OrderReviewForm({ orderId, productId, productName }: {
  orderId: string; productId: string; productName: string;
}) {
  const [open, setOpen] = useState(false);
  const [stars, setStars] = useState(5);
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);
  async function submit() {
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      const result = await mobileApi.createProductReview(productId, { order_id: orderId, stars, body });
      if (result.ok) {
        setSaved(true);
        setOpen(false);
      } else {
        setError(result.error.message);
      }
    } finally { setLoading(false); }
  }
  if (saved) return <Text accessibilityLiveRegion="polite" style={styles.message}>Đã gửi đánh giá.</Text>;
  if (!open) return <AppButton title="Viết đánh giá" accessibilityLabel={`Viết đánh giá cho ${productName}`}
    onPress={() => setOpen(true)} variant="outline" style={styles.touch} />;
  return (
    <View style={styles.form}>
      <Text accessibilityRole="header" style={styles.title}>Đánh giá {productName}</Text>
      <View style={styles.stars}>
        {[1, 2, 3, 4, 5].map((value) => (
          <AppButton key={value} title={String(value)} accessibilityLabel={`${value} sao`}
            onPress={() => setStars(value)} variant={stars === value ? 'primary' : 'outline'} style={styles.star} />
        ))}
      </View>
      <Text style={styles.message}>Đã chọn {stars} sao · Nội dung 1–1.000 ký tự</Text>
      <TextInput accessibilityLabel="Nội dung đánh giá" multiline placeholder="Chia sẻ trải nghiệm của bạn"
        placeholderTextColor={Palette.muted} value={body} onChangeText={setBody} style={styles.input} />
      {error && <Text accessibilityRole="alert" style={styles.message}>{error}</Text>}
      <AppButton title="Gửi đánh giá" onPress={submit} disabled={!body.trim()} loading={loading} style={styles.touch} />
      <AppButton title="Đóng" onPress={() => setOpen(false)} variant="ghost" disabled={loading} style={styles.touch} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { backgroundColor: Palette.white, borderRadius: Radius.lg, padding: Spacing.lg, gap: 10 },
  form: { paddingVertical: Spacing.sm, gap: 8 },
  title: { color: Palette.text, fontWeight: '700' },
  message: { color: Palette.text },
  review: { borderTopWidth: 1, borderColor: Palette.borderSubtle, paddingVertical: Spacing.sm, gap: 4 },
  stars: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  input: { minHeight: 88, borderWidth: 1, borderColor: Palette.borderSubtle, borderRadius: Radius.md,
    padding: Spacing.sm, color: Palette.text, textAlignVertical: 'top' },
  touch: { minHeight: 44, minWidth: 44 },
  star: { minHeight: 44, minWidth: 44, paddingHorizontal: 8 },
});
