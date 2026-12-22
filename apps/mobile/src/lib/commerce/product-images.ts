import { createClient } from '@supabase/supabase-js';
import type { DocumentPickerAsset } from 'expo-document-picker';
import { File } from 'expo-file-system';
import { mobileApi, readMobilePublishableKey, readMobileSupabaseUrl } from '@/lib/api/client';
import type { SellerProduct } from '@/lib/types';

export type NewProductImage = {
  uri: string;
  mime: string;
  bytes: ArrayBuffer;
  grant?: { productId: string; token: string; expires: number };
};

const MAX_IMAGE_BYTES = 5_000_000;

export async function prepareProductImage(asset: DocumentPickerAsset): Promise<NewProductImage> {
  const source = asset.file ?? new File(asset.uri);
  const mime = asset.mimeType ?? source.type;
  const size = asset.size ?? source.size;
  if ((mime !== 'image/jpeg' && mime !== 'image/png') || !size || size > MAX_IMAGE_BYTES) {
    throw new Error('Chọn ảnh JPEG hoặc PNG có dung lượng tối đa 5 MB.');
  }

  let bytes: ArrayBuffer;
  try {
    // Read while the Android system picker still grants access to the selected URI.
    bytes = await source.arrayBuffer();
  } catch {
    throw new Error('Không thể đọc ảnh đã chọn. Hãy chọn lại một ảnh từ thư viện hoặc bộ nhớ điện thoại.');
  }
  if (bytes.byteLength !== size || bytes.byteLength > MAX_IMAGE_BYTES) {
    throw new Error('Không đọc đủ dữ liệu ảnh hoặc ảnh vượt quá 5 MB. Hãy chọn lại ảnh.');
  }
  return { uri: asset.uri, mime, bytes };
}

export async function uploadProductImage(product: SellerProduct, image: NewProductImage) {
  if (image.grant?.productId === product.id && image.grant.expires > Date.now() + 5000) {
    return image.grant.token;
  }
  const origin = readMobileSupabaseUrl();
  const key = readMobilePublishableKey();
  if (!origin || !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(origin) || !key?.startsWith('sb_publishable_')) {
    throw new Error('Chưa cấu hình nơi lưu ảnh.');
  }
  const { mime, bytes } = image;
  const session = await mobileApi.createProductImageUploadSession(product.id, {
    content_type: mime, size_bytes: bytes.byteLength,
  });
  if (!session.ok) throw new Error(session.error.message);
  const grant = session.data;
  const url = new URL(grant.upload_url);
  const prefix = '/storage/v1/object/upload/sign/smartshop-media/';
  const path = decodeURIComponent(url.pathname.slice(prefix.length));
  const directory = 'shops/' + product.shop_id + '/products/' + product.id + '/';
  const expires = Date.parse(grant.expires_at);
  if (grant.transport !== 'signed_upload' || url.origin !== origin || url.username || url.password ||
      !url.pathname.startsWith(prefix) || !path.startsWith(directory) ||
      !/^[a-f0-9-]{36}\.(jpg|png)$/.test(path.slice(directory.length)) ||
      !grant.image_token || !grant.upload_token || !(expires > Date.now())) {
    throw new Error('Phiên tải ảnh không hợp lệ hoặc đã hết hạn.');
  }
  const storage = createClient(origin, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).storage;
  const result = await storage.from('smartshop-media').uploadToSignedUrl(
    path, grant.upload_token, bytes, { contentType: mime, upsert: false },
  );
  if (result.error) throw new Error('Tải ảnh thất bại. Hãy kiểm tra kết nối rồi lưu lại.');
  // Reuse this upload when the final product update has to be retried.
  image.grant = { productId: product.id, token: grant.image_token, expires };
  return grant.image_token;
}
