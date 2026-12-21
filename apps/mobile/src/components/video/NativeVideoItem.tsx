import { mobileApi } from '@/lib/api/client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ProductDetail, TrustLensClaim, VideoCard } from '@/lib/types';
import { useAppStore } from '@/features/store/app-store';
import { getVideoEvidenceBundle } from '@/lib/evidence/evidence-repository';
import { formatMobileShopFallback } from '@/lib/commerce/v8-helpers';
import { formatPlaybackErrorForUser } from '@/lib/video/diagnostics';
import {
  createOpaqueSeekRequestId,
  validateSeekTarget,
  type SeekRequest,
} from '@/lib/video/playback-coordinator';
import { formatVND } from '@/lib/utils';
import { Palette, Radius, Spacing } from '@/theme/tokens';
import { ProductVisual } from '@/components/ui/MobileUI';
import VideoPlayerSurface, { type VideoSurfaceSnapshot } from './VideoPlayerSurface';
import VideoActionRail from './VideoActionRail';
import VideoProgressScrubber from './VideoProgressScrubber';
import VideoProductSheet from './VideoProductSheet';
import VideoEvidenceSheet, {
  type AskMomentSnapshot,
  type EvidenceSheetMode,
} from './VideoEvidenceSheet';

interface NativeVideoItemProps {
  video: VideoCard;
  height: number;
  isActive: boolean;
  allocated: boolean;
  isScreenFocused: boolean;
  appStateActive: boolean;
  getSavedPosition: (videoId: string) => number;
  externalSeekRequest: SeekRequest | null;
  onFirstFrameReady: (videoId: string, ttffMs: number) => void;
  onPositionUpdate: (videoId: string, sec: number) => void;
}

const DEFAULT_SNAPSHOT: VideoSurfaceSnapshot = {
  lifecycleState: 'idle',
  isPlaying: false,
  firstFrameRendered: false,
  usingFallback: false,
  retryCount: 0,
  ttffMs: null,
  diagnostic: null,
};

export default function NativeVideoItem({
  video,
  height,
  isActive,
  allocated,
  isScreenFocused,
  appStateActive,
  getSavedPosition,
  externalSeekRequest,
  onFirstFrameReady,
  onPositionUpdate,
}: NativeVideoItemProps) {
  const insets = useSafeAreaInsets();
  const {
    addToCart,
    setCartQuantity,
    toggleCompareProduct,
    savedCompareIds,
    recordSignal,
    catalogProducts,
    shopNamesById,
    ensureShopName,
    likedVideoIds,
    toggleLikedVideo,
    videoBookmarks,
    pinVideoMoment,
  } = useAppStore();

  const [muted, setMuted] = useState(true);
  const [userPaused, setUserPaused] = useState(false);
  const [heartBurst, setHeartBurst] = useState(false);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(video.duration_ms ? video.duration_ms / 1000 : 10);

  const [productSheetOpen, setProductSheetOpen] = useState(false);
  const [evidenceSheetOpen, setEvidenceSheetOpen] = useState(false);
  const [evidenceMode, setEvidenceMode] = useState<EvidenceSheetMode>('trustlens');
  const [askSnapshot, setAskSnapshot] = useState<AskMomentSnapshot | null>(null);

  const [surfaceSnapshot, setSurfaceSnapshot] = useState<VideoSurfaceSnapshot>(DEFAULT_SNAPSHOT);
  const [localSeekRequest, setLocalSeekRequest] = useState<SeekRequest | null>(null);
  const [manualRetryNonce, setManualRetryNonce] = useState(0);

  const seekSeqRef = useRef(0);
  const lastRecordedSecRef = useRef(0);
  const prevActiveRef = useRef(isActive);
  const lastTapRef = useRef(0);
  const singleTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const likedLocal = likedVideoIds.includes(video.id);
  const pinCount = videoBookmarks.filter((b) => b.videoId === video.id).length;

  useEffect(() => {
    if (video.shop_id) {
      void ensureShopName(video.shop_id);
    }
  }, [video.shop_id, ensureShopName]);

  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
    };
  }, []);

  const shopName = shopNamesById[video.shop_id] ?? formatMobileShopFallback(video.shop_id);
  const signed = video.media_kind === 'backend_signed';
  const [playback, setPlayback] = useState<{ id: string; url: string; expiresAt: string }>();
  const [playbackError, setPlaybackError] = useState<string>();
  const [backendProducts, setBackendProducts] = useState<{ id: string; items: ProductDetail[] }>();
  useEffect(() => {
    if (!signed || !allocated) return;
    let live = true;
    void mobileApi.getVideoPlayback(video.id).then(result => {
      if (!live) return;
      if (result.ok) {
        setPlayback({ id: video.id, url: result.data.url, expiresAt: result.data.expires_at });
        setPlaybackError(undefined);
      } else {
        setPlaybackError(result.error.message);
      }
    });
    return () => { live = false; };
  }, [signed, allocated, video.id, manualRetryNonce]);
  useEffect(() => {
    if (!signed || !isActive) return;
    let live = true;
    void mobileApi.getVideoProducts(video.id).then(result => {
      if (live && result.ok) setBackendProducts({
        id: video.id,
        items: result.data.items.map(p => ({ ...p, description: null, attributes: {}, images: [] })),
      });
    });
    return () => { live = false; };
  }, [signed, isActive, video.id]);
  const linkedProducts: ProductDetail[] = signed
    ? (backendProducts?.id === video.id ? backendProducts.items : [])
    : catalogProducts.filter((p) => video.product_ids.includes(p.id));
  const playbackUrl = signed ? (playback?.id === video.id ? playback.url : '') : video.playback_url;

  const evidence = useMemo(
    () =>
      getVideoEvidenceBundle({
        video,
        usingFallback: surfaceSnapshot.usingFallback,
      }),
    [video, surfaceSnapshot.usingFallback]
  );

  const primaryProduct = linkedProducts[0];
  const anyModalOpen = productSheetOpen || evidenceSheetOpen;
  const activeSeekRequest = localSeekRequest ?? externalSeekRequest;
  const hasAudio = evidence.isFallbackActive ? true : evidence.manifest.hasAudioTrack;

  // Record quick skip (<3s) when swiping away from previously active video
  useEffect(() => {
    if (prevActiveRef.current && !isActive) {
      if (lastRecordedSecRef.current > 0 && lastRecordedSecRef.current < 3) {
        recordSignal({
          videoId: video.id,
          type: 'skip',
          watchSeconds: lastRecordedSecRef.current,
        });
      }
    }
    prevActiveRef.current = isActive;
  }, [isActive, video.id, recordSignal]);

  const handleTimeUpdate = (vidId: string, curSec: number, durSec: number) => {
    if (!isScrubbing) {
      setCurrentTime(curSec);
    }
    if (durSec > 0) {
      setDuration(durSec);
    }
    onPositionUpdate(vidId, curSec);

    if (isActive && Math.floor(curSec) - Math.floor(lastRecordedSecRef.current) >= 2) {
      lastRecordedSecRef.current = curSec;
      recordSignal({
        videoId: video.id,
        type: 'watch_progress',
        watchSeconds: curSec,
        durationSeconds: durSec,
      });
    }
  };

  const issueSeek = (seconds: number, kind: SeekRequest['kind']) => {
    const check = validateSeekTarget({ seconds, durationSec: duration, kind });
    if (!check.ok) return;
    seekSeqRef.current += 1;
    setCurrentTime(check.clampedSec);
    setLocalSeekRequest({
      requestId: createOpaqueSeekRequestId(seekSeqRef.current),
      targetSec: check.clampedSec,
      kind,
    });
  };

  const handleTogglePlayPause = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 260) {
      if (singleTapTimerRef.current) {
        clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapRef.current = 0;
      if (!likedLocal) {
        toggleLikedVideo(video.id);
        recordSignal({ videoId: video.id, type: 'like' });
      }
      setHeartBurst(true);
      setTimeout(() => setHeartBurst(false), 620);
      return;
    }
    lastTapRef.current = now;
    singleTapTimerRef.current = setTimeout(() => {
      setUserPaused((p) => !p);
      singleTapTimerRef.current = null;
    }, 240);
  };

  const handleLike = () => {
    toggleLikedVideo(video.id);
    recordSignal({ videoId: video.id, type: 'like' });
  };

  const handlePinMoment = () => {
    const label = primaryProduct?.name ?? video.caption ?? shopName;
    pinVideoMoment(video.id, currentTime, label);
  };

  const handleBuyNowFromSheet = async (prod: ProductDetail, qty: number) => {
    const ok = await setCartQuantity(prod, qty);
    if (!ok) return;
    setProductSheetOpen(false);
    router.push(`/checkout?shopId=${prod.shop_id}&productId=${prod.id}`);
  };

  const handleOpenEvidence = (mode: EvidenceSheetMode) => {
    setAskSnapshot({
      videoId: video.id,
      mediaVersion: evidence.manifest.mediaVersion,
      capturedAtSec: currentTime,
      productIds: video.product_ids,
    });
    setEvidenceMode(mode);
    setEvidenceSheetOpen(true);
  };

  const handleSeekFromEvidence = (seconds: number, _claim: TrustLensClaim) => {
    issueSeek(seconds, 'evidence_tap');
    setEvidenceSheetOpen(false);
    setUserPaused(false);
  };

  const handleOpenProduct = (prod: ProductDetail) => {
    recordSignal({ videoId: video.id, type: 'product_click', productId: prod.id });
    setProductSheetOpen(false);
    router.push(`/product/${prod.id}`);
  };

  const sheetBottomPad = Math.max(insets.bottom, 16);
  const showLoadingOverlay =
    allocated &&
    isActive &&
    !surfaceSnapshot.firstFrameRendered &&
    surfaceSnapshot.lifecycleState !== 'error';

  const currentSnapshot: AskMomentSnapshot = askSnapshot ?? {
    videoId: video.id,
    mediaVersion: evidence.manifest.mediaVersion,
    capturedAtSec: currentTime,
    productIds: video.product_ids,
  };

  return (
    <View style={[styles.page, { height }]}>
      {/* Poster / Thumbnail backdrop shown for non-allocated items & until first frame renders */}
      <View style={styles.posterBackdrop}>
        <ProductVisual
          productId={primaryProduct?.id ?? 'prod-01'}
          categoryId={primaryProduct?.category_id ?? 'cat-01'}
          thumbnailUrl={primaryProduct?.thumbnail_url}
          size={92}
          iconSize={44}
          borderRadius={Radius.xxl}
        />
        <Text style={styles.posterTitle} numberOfLines={1}>
          {primaryProduct?.name ?? `@${shopName}`}
        </Text>
        <Text style={styles.posterMeta}>
          {evidence.isTechnicalFixture
            ? `Clip kỹ thuật (${evidence.manifest.aspectRatio})`
             : signed ? 'Video cửa hàng' : 'Video sản phẩm Demo'}
        </Text>
      </View>

      {/* Bounded Player Surface (mounted strictly for Active + <=1 Preload Neighbor) */}
      {allocated && Boolean(playbackUrl) && (
        <VideoPlayerSurface
          key={signed ? playback?.expiresAt : video.id}
          video={signed ? { ...video, playback_url: playbackUrl } : video}
          isActive={isActive}
          isScreenFocused={isScreenFocused}
          appStateActive={appStateActive}
          anyModalOpen={anyModalOpen}
          userPaused={userPaused}
          isScrubbing={isScrubbing}
          muted={muted}
          videoId={video.id}
          getSavedPosition={getSavedPosition}
          seekRequest={activeSeekRequest}
          manualRetryNonce={manualRetryNonce}
          onPressTogglePlay={handleTogglePlayPause}
          onFirstFrameReady={onFirstFrameReady}
          onTimeUpdate={handleTimeUpdate}
          onPlayToEnd={(id) => recordSignal({ videoId: id, type: 'watch_complete' })}
          onSnapshotChange={setSurfaceSnapshot}
        />
      )}

      {allocated && signed && playbackError && !playbackUrl && (
        <View style={styles.centerOverlay}>
          <Text style={styles.errorText}>{playbackError}</Text>
          <TouchableOpacity accessibilityRole="button" style={{ minHeight: 44, minWidth: 44 }} onPress={() => setManualRetryNonce(n => n + 1)}>
            <Text style={styles.errorText}>Thử tải lại</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Loading Indicator Overlay */}
      {showLoadingOverlay && (
        <View pointerEvents="none" style={styles.centerOverlay}>
          <ActivityIndicator size="large" color={Palette.white} />
          <Text style={styles.loadingHint}>Đang tải luồng video…</Text>
        </View>
      )}

      {/* Error + Bounded Manual Retry Overlay */}
      {allocated && surfaceSnapshot.lifecycleState === 'error' && (
        <View style={styles.centerOverlay}>
          <Ionicons name="alert-circle-outline" size={38} color="#FB7185" />
          <Text style={styles.errorText}>
            {surfaceSnapshot.diagnostic
              ? formatPlaybackErrorForUser(surfaceSnapshot.diagnostic.errorCategory)
              : 'Không thể tải luồng phát video'}
          </Text>
          {surfaceSnapshot.diagnostic && (
            <Text style={styles.diagMeta}>
              Nguồn: {surfaceSnapshot.diagnostic.sanitizedHost} ({surfaceSnapshot.diagnostic.format})
              {` · Lần thử #${surfaceSnapshot.diagnostic.retryCount + 1}`}
            </Text>
          )}
          <TouchableOpacity
            onPress={() => {
              setUserPaused(false);
              setManualRetryNonce((n) => n + 1);
            }}
            style={styles.retryBtn}
            accessibilityRole="button"
            accessibilityLabel="Thử phát lại video"
          >
            <Ionicons name="refresh" size={16} color={Palette.white} />
            <Text style={styles.retryText}>Thử lại</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Paused Big Play Overlay */}
      {allocated &&
        isActive &&
        !anyModalOpen &&
        !surfaceSnapshot.isPlaying &&
        surfaceSnapshot.lifecycleState !== 'loading' &&
        surfaceSnapshot.lifecycleState !== 'error' && (
          <Pressable onPress={handleTogglePlayPause} style={styles.centerOverlay}>
            <View style={styles.playCircle}>
              <Ionicons name="play" size={32} color={Palette.white} style={{ marginLeft: 3 }} />
            </View>
          </Pressable>
        )}

      {heartBurst && (
        <View pointerEvents="none" style={styles.heartBurstWrap}>
          <Ionicons name="heart" size={84} color="#FB7185" />
        </View>
      )}

      {/* Subtle Top & Bottom Scrims */}
      <View pointerEvents="none" style={styles.topScrim} />
      <View pointerEvents="none" style={styles.bottomScrimMid} />
      <View pointerEvents="none" style={styles.bottomScrimDeep} />

      {/* Top Overlay: Truthful TrustLens / Technical Source Badge + Sound Control */}
      <View style={[styles.topOverlay, { top: Math.max(insets.top, 10) + 6 }]}>
        {evidence.claims.length > 0 ? (
          <TouchableOpacity
            onPress={() => handleOpenEvidence('trustlens')}
            style={styles.trustLensChip}
            accessibilityRole="button"
            accessibilityLabel="Mở kiểm tra thông tin TrustLens"
          >
            <View
              style={[
                styles.trustLensLiveDot,
                { backgroundColor: evidence.isTechnicalFixture ? '#FBBF24' : '#14B8A6' },
              ]}
            />
            <Ionicons
              name="shield-checkmark"
              size={14}
              color={evidence.isTechnicalFixture ? '#FCD34D' : '#5EEAD4'}
            />
            <Text style={styles.trustLensChipText} numberOfLines={1}>
              {evidence.isTechnicalFixture
                ? `Kịch bản · ${evidence.claims.length} mốc`
                : `TrustLens · ${evidence.claims.length} mốc`}
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.demoTag}>
            <Text style={styles.demoTagText}>
              {evidence.isFallbackActive ? 'Clip dự phòng kỹ thuật' : 'Clip kỹ thuật Demo'}
            </Text>
          </View>
        )}

        <View style={styles.topRightRow}>
          {evidence.isFallbackActive && (
            <View style={styles.offlineBadge}>
              <Text style={styles.offlineBadgeText}>Dự phòng CC0</Text>
            </View>
          )}
          <TouchableOpacity
            onPress={() => {
              if (hasAudio) setMuted((m) => !m);
            }}
            style={[styles.muteBtn, !hasAudio && { opacity: 0.72 }]}
            accessibilityRole="button"
            accessibilityLabel={
              !hasAudio ? 'Clip mẫu không có kênh âm thanh' : muted ? 'Bật âm thanh' : 'Tắt tiếng'
            }
          >
            <Ionicons
              name={!hasAudio || muted ? 'volume-mute' : 'volume-high'}
              size={18}
              color={Palette.white}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Consolidated Right Vertical Action Rail (<=5 actions) */}
      <VideoActionRail
        shopName={shopName}
        liked={likedLocal}
        linkedProductCount={linkedProducts.length}
        askAvailable={evidence.claims.length > 0 && !evidence.isFallbackActive}
        pinCount={pinCount}
        onOpenShop={() => router.push(`/shop/${video.shop_id}`)}
        onToggleLike={handleLike}
        onOpenProducts={() => setProductSheetOpen(true)}
        onOpenAsk={() => handleOpenEvidence('ask')}
        onPinMoment={handlePinMoment}
      />

      {/* Bottom Info, Single Primary Product Card & Interactive Scrubber */}
      <View style={styles.bottomArea}>
        <TouchableOpacity onPress={() => router.push(`/shop/${video.shop_id}`)}>
          <Text style={styles.sellerName}>@{shopName}</Text>
        </TouchableOpacity>
        {video.caption ? (
          <Text style={styles.caption} numberOfLines={2}>
            {video.caption}
          </Text>
        ) : null}

        {primaryProduct && (
          <View style={styles.productOverlayCard}>
            <TouchableOpacity
              activeOpacity={0.9}
              onPress={() => setProductSheetOpen(true)}
              style={styles.productOverlayMain}
              accessibilityRole="button"
              accessibilityLabel={`Mở sản phẩm ${primaryProduct.name}`}
            >
              <ProductVisual
                productId={primaryProduct.id}
                categoryId={primaryProduct.category_id}
                thumbnailUrl={primaryProduct.thumbnail_url}
                size={42}
                iconSize={22}
                borderRadius={Radius.sm}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.prodTitle} numberOfLines={1}>
                  {primaryProduct.name}
                </Text>
                <Text style={styles.prodPrice}>{formatVND(primaryProduct.price_amount)}</Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => addToCart(primaryProduct, 1)}
              disabled={!primaryProduct.in_stock}
              style={[styles.buyPill, !primaryProduct.in_stock && { opacity: 0.45 }]}
              accessibilityRole="button"
              accessibilityLabel={`Thêm nhanh ${primaryProduct.name} vào giỏ hàng`}
            >
              <Text style={styles.buyPillText}>
                {primaryProduct.in_stock ? '+ Giỏ' : 'Hết hàng'}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        <VideoProgressScrubber
          currentTimeSec={currentTime}
          durationSec={duration}
          claims={evidence.claims}
          showEvidenceMarkers={!evidence.isFallbackActive}
          isBuffering={surfaceSnapshot.lifecycleState === 'buffering'}
          onScrubStart={() => setIsScrubbing(true)}
          onScrubChange={(sec) => setCurrentTime(sec)}
          onScrubEnd={(sec) => {
            setIsScrubbing(false);
            issueSeek(sec, sec === 0 ? 'restart_zero' : 'scrub');
          }}
          onSeekToMarker={(sec) => issueSeek(sec, 'evidence_tap')}
        />
      </View>

      <VideoProductSheet
        visible={productSheetOpen}
        products={linkedProducts}
        savedCompareIds={savedCompareIds}
        sheetBottomPad={sheetBottomPad}
        onClose={() => setProductSheetOpen(false)}
        onAddToCart={(prod, qty) => addToCart(prod, qty)}
        onBuyNow={(prod, qty) => void handleBuyNowFromSheet(prod, qty)}
        onOpenProduct={handleOpenProduct}
        onToggleCompare={(pid) => toggleCompareProduct(pid)}
      />

      <VideoEvidenceSheet
        visible={evidenceSheetOpen}
        mode={evidenceMode}
        video={video}
        snapshot={currentSnapshot}
        evidence={evidence}
        sheetBottomPad={sheetBottomPad}
        onChangeMode={setEvidenceMode}
        onClose={() => setEvidenceSheetOpen(false)}
        onSeekToTimestamp={handleSeekFromEvidence}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    width: '100%',
    backgroundColor: Palette.videoBg,
    overflow: 'hidden',
  },
  posterBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#0B101C',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 28,
  },
  posterTitle: {
    color: Palette.white,
    fontSize: 15,
    fontWeight: '800',
    textAlign: 'center',
  },
  posterMeta: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '600',
  },
  centerOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.34)',
    paddingHorizontal: 28,
    zIndex: 8,
  },
  loadingHint: { color: '#CBD5E1', fontSize: 12, fontWeight: '600', marginTop: 10 },
  playCircle: {
    width: 64,
    height: 64,
    borderRadius: 999,
    backgroundColor: 'rgba(11,16,32,0.68)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    color: Palette.white,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 10,
    textAlign: 'center',
    lineHeight: 20,
  },
  diagMeta: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 4,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 20,
    paddingVertical: 12,
    minHeight: 44,
    borderRadius: Radius.pill,
    backgroundColor: Palette.primary,
  },
  retryText: { color: Palette.white, fontSize: 13, fontWeight: '700' },
  topOverlay: {
    position: 'absolute',
    left: Spacing.lg,
    right: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    zIndex: 10,
  },
  topRightRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  offlineBadge: {
    backgroundColor: 'rgba(180,83,9,0.28)',
    borderWidth: 1,
    borderColor: 'rgba(251,191,36,0.45)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  offlineBadgeText: { color: '#FDE68A', fontSize: 10, fontWeight: '700' },
  topScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 120,
    backgroundColor: 'rgba(0,0,0,0.42)',
    zIndex: 5,
  },
  bottomScrimMid: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 290,
    backgroundColor: 'rgba(0,0,0,0.34)',
    zIndex: 5,
  },
  bottomScrimDeep: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 175,
    backgroundColor: 'rgba(0,0,0,0.68)',
    zIndex: 6,
  },
  heartBurstWrap: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 14,
  },
  trustLensChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(11,16,32,0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 38,
    borderRadius: Radius.pill,
    flexShrink: 1,
  },
  trustLensLiveDot: {
    width: 6,
    height: 6,
    borderRadius: 99,
  },
  trustLensChipText: { color: Palette.white, fontSize: 12, fontWeight: '700', flexShrink: 1 },
  demoTag: {
    backgroundColor: 'rgba(11,16,32,0.72)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  demoTagText: { color: Palette.white, fontSize: 11, fontWeight: '600' },
  muteBtn: {
    width: 44,
    height: 44,
    borderRadius: 999,
    backgroundColor: 'rgba(11,16,32,0.7)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomArea: {
    position: 'absolute',
    left: Spacing.lg,
    right: 76,
    bottom: 14,
    gap: 8,
    zIndex: 10,
  },
  sellerName: { color: Palette.white, fontSize: 14, fontWeight: '800' },
  caption: { color: 'rgba(255,255,255,0.92)', fontSize: 13, lineHeight: 18 },
  productOverlayCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(11,16,28,0.84)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    borderRadius: Radius.lg,
    padding: 8,
  },
  productOverlayMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  prodTitle: { color: Palette.white, fontSize: 12, fontWeight: '700' },
  prodPrice: { color: '#A5B4FC', fontSize: 12, fontWeight: '800', marginTop: 1 },
  buyPill: {
    backgroundColor: Palette.primary,
    paddingHorizontal: 12,
    paddingVertical: 9,
    minHeight: 36,
    borderRadius: Radius.sm,
    justifyContent: 'center',
  },
  buyPillText: { color: Palette.white, fontSize: 11, fontWeight: '800' },
});
