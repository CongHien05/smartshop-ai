'use client';

import { useRef, useState } from 'react';
import { requestBusiness } from '@/lib/api/commerce';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import { uploadSignedVideo } from '../../../../../shared/signed-tus';
import { formatDuration } from '@/lib/utils';
import { Button, Badge, Dialog } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import type { Page, SellerProduct, SellerVideo, VideoUploadSession } from '@/lib/types';

function uploadStatusBadge(status: string) {
  if (status === 'ready') return <Badge variant="success">Sẵn sàng</Badge>;
  if (status === 'pending') return <Badge variant="warning">Đang xử lý</Badge>;
  if (status === 'rejected') return <Badge variant="error">Bị từ chối</Badge>;
  return <Badge>{status}</Badge>;
}

export default function SellerVideoPage() {
  const initial = useBusinessQuery<Page<SellerVideo>>('/seller/videos');
  const products = useBusinessQuery<Page<SellerProduct>>('/seller/products?status=active');
  const [changed, setVideos] = useState<SellerVideo[]>();
  const videos = changed ?? initial.data?.items ?? [];
  const [productId, setProductId] = useState('');
  const [uploading, setUploading] = useState(false);
  const uploadLock = useRef(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deleteDialog, setDeleteDialog] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { addToast: showToast } = useToast();

  async function handleUpload(file: File) {
    if (uploadLock.current || !productId) return;
    if (file.type !== 'video/mp4' || !file.size || file.size > 50_000_000) {
      showToast('Chọn MP4 đạt giới hạn 50 MB.', 'error');
      return;
    }
    const origin = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!origin || !publishableKey) {
      showToast('Chưa cấu hình Storage cho trình duyệt.', 'error');
      return;
    }
    uploadLock.current = true;
    setUploading(true);
    try {
      const session = await requestBusiness<VideoUploadSession>('/seller/videos/upload-session', {
        method: 'POST', body: { content_type: file.type, size_bytes: file.size },
      });
      await uploadSignedVideo(session.video_id, file, session.upload, { origin, publishableKey });
      const ready = await requestBusiness<SellerVideo>('/seller/videos', {
        method: 'POST', body: { video_id: session.video_id },
      });
      if (ready.upload_status !== 'ready') throw new Error('Video chưa được xác minh.');
      setVideos([ready, ...videos]);
      const linked = await requestBusiness<SellerVideo>('/seller/videos/' + encodeURIComponent(ready.id), {
        method: 'PATCH', body: { product_ids: [productId] },
      });
      setVideos([linked, ...videos]);
      showToast('Đã tải và liên kết video. Video đang ở chế độ riêng tư.', 'success');
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : 'Tải video thất bại.', 'error');
    } finally {
      uploadLock.current = false;
      setUploading(false);
    }
  }

  async function handleTogglePublic(videoId: string) {
    const video = videos.find(v => v.id === videoId);
    if (!video) return;
    setTogglingId(videoId);
    try {
      const saved = await requestBusiness<SellerVideo>('/seller/videos/' + encodeURIComponent(videoId), {
        method: 'PATCH', body: { is_public: !video.is_public },
      });
      setVideos(videos.map(v => v.id === saved.id ? saved : v));
      showToast(saved.is_public ? 'Đã công khai video.' : 'Đã ẩn video.', 'success');
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : 'Không thể cập nhật video.', 'error');
    } finally { setTogglingId(null); }
  }

  async function handleDelete() {
    if (!deleteDialog) return;
    setDeleting(true);
    try {
      await requestBusiness('/seller/videos/' + encodeURIComponent(deleteDialog), { method: 'DELETE' });
      setVideos(videos.filter(v => v.id !== deleteDialog));
      setDeleteDialog(null);
      showToast('Đã xóa video.', 'success');
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : 'Không thể xóa video.', 'error');
    } finally { setDeleting(false); }
  }

  return (
    <div className="max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text)]">Video</h1>
          <p className="text-sm text-[var(--color-muted)] mt-1">{videos.length} video</p>
        </div>
      </div>

      <div className="rounded-2xl border p-4 mb-6 space-y-3">
        {initial.error && <p role="alert">{initial.error}</p>}
        {products.error && <p role="alert">{products.error}</p>}
        <label className="block">Sản phẩm liên kết
          <select className="block w-full border p-2 rounded" value={productId} onChange={e => setProductId(e.target.value)} disabled={uploading}>
            <option value="">Chọn sản phẩm đang bán</option>
            {(products.data?.items ?? []).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="block">Video MP4
          <input type="file" accept="video/mp4" disabled={!productId || uploading || initial.loading}
            onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void handleUpload(file); }} />
        </label>
        {uploading && <p role="status">Đang tải và xác minh video…</p>}
      </div>

      {/* Video cards */}
      {videos.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center">
          <div className="w-16 h-16 bg-gray-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 10l4.553-2.069A1 1 0 0121 8.867v6.266a1 1 0 01-1.447.902L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
          </div>
          <p className="text-[var(--color-muted)]">Chưa có video nào.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {videos.map((video) => (
            <div
              key={video.id}
              className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden"
            >
              {/* Thumbnail */}
              <div className="aspect-[9/14] bg-gradient-to-br from-indigo-100 to-purple-100 relative flex items-center justify-center">
                <div className="text-center px-4">
                  <div className="w-12 h-12 rounded-full bg-white/60 flex items-center justify-center mx-auto mb-2">
                    <svg className="w-6 h-6 text-indigo-600" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  </div>
                  {video.duration_ms && (
                    <span className="text-xs text-indigo-700 font-medium">
                      {formatDuration((video.duration_ms ?? 0) / 1000)}
                    </span>
                  )}
                </div>
                {/* Status badge */}
                <div className="absolute top-2 right-2">
                  {uploadStatusBadge(video.upload_status)}
                </div>
                {/* Public indicator */}
                <div className="absolute top-2 left-2">
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                    video.is_public
                      ? 'bg-green-500/90 text-white'
                      : 'bg-gray-500/70 text-white'
                  }`}>
                    {video.is_public ? 'Công khai' : 'Riêng tư'}
                  </span>
                </div>
              </div>

              {/* Info */}
              <div className="p-4">
                <p className="font-medium text-sm text-[var(--color-text)] line-clamp-2 mb-1">
                  {video.caption}
                </p>

                {video.product_ids && video.product_ids.length > 0 && (
                  <p className="text-xs text-indigo-600 mb-3">
                    {video.product_ids.length} sản phẩm liên kết
                  </p>
                )}

                {/* Actions */}
                <div className="flex gap-2">
                  <button
                    onClick={() => handleTogglePublic(video.id)}
                    disabled={togglingId === video.id || video.upload_status !== 'ready'}
                    className={`flex-1 py-1.5 text-xs font-medium rounded-lg transition-colors disabled:opacity-50 ${
                      video.is_public
                        ? 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                        : 'bg-green-100 text-green-700 hover:bg-green-200'
                    }`}
                  >
                    {togglingId === video.id
                      ? '...'
                      : video.is_public
                      ? 'Ẩn video'
                      : 'Công khai'}
                  </button>
                  <button
                    onClick={() => setDeleteDialog(video.id)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg bg-red-50 text-red-600 hover:bg-red-100 transition-colors"
                  >
                    Xóa
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Delete confirmation */}
      <Dialog
        open={!!deleteDialog}
        onClose={() => setDeleteDialog(null)}
        title="Xóa video"
      >
        <p className="text-sm text-[var(--color-muted)] mb-6">
          Bạn có chắc muốn xóa video này? Hành động này không thể hoàn tác.
        </p>
        <div className="flex gap-3 justify-end">
          <Button variant="outline" onClick={() => setDeleteDialog(null)} disabled={deleting}>
            Hủy
          </Button>
          <Button variant="danger" onClick={handleDelete} loading={deleting}>
            Xóa video
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
