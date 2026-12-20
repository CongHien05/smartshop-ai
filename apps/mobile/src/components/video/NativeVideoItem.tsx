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
import { MOCK_SHOPS } from '@/lib/mocks/catalog';
import { useAppStore } from '@/features/store/app-store';
import { getVideoEvidenceBundle } from '@/lib/evidence/evidence-repository';
import { formatPlaybackErrorForUser } from '@/lib/video/diagnostics';
import {
  createOpaqueSeekRequestId,
  validateSeekTarget,
  type SeekRequest,
} from '@/lib/video/playback-coordinator';
import {
  computeOrganicWatchDeltaSec,
  type VideoResumeContext,
} from '@/lib/video/video-session-store';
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
  stageWidth: number;
  stageHeight: number;
  isDesktopFramed: boolean;
  isActive: boolean;
  allocated: boolean;
  isScreenFocused: boolean;
  appStateActive: boolean;
  getResumeContext: (videoId: string) => VideoResumeContext | null;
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

function NativeVideoItemInner({
  video,
  height,
  stageWidth,
  stageHeight,
  isDesktopFramed,
  isActive,
  allocated,
  isScreenFocused,
  appStateActive,
  getResumeContext,
  getSavedPosition,
  externalSeekRequest,
  onFirstFrameReady,
  onPositionUpdate,
}: NativeVideoItemProps) {
  const insets = useSafeAreaInsets();
  const {
    cartItems,
    addToCart,
    toggleCompareProduct,
    savedCompareIds,
    recordSignal,
    catalogProducts,
    videoDraftQuantities,
    setVideoDraftQty,
    resetVideoDraftQty,
    saveVideoResume,
    setAiContext,
  } = useAppStore();

  const [initialResume] = useState<VideoResumeContext | null>(() => getResumeContext(video.id));
  const [muted, setMuted] = useState(initialResume?.muted ?? true);
  const [userPaused, setUserPaused] = useState(initialResume?.userPaused ?? false);
  const [likedLocal, setLikedLocal] = useState(false);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [currentTime, setCurrentTime] = useState(initialResume?.positionSec ?? 0);
  const [duration, setDuration] = useState(video.duration_ms ? video.duration_ms / 1000 : 10);

  const [productSheetOpen, setProductSheetOpen] = useState(false);
  const [evidenceSheetOpen, setEvidenceSheetOpen] = useState(false);
  const [evidenceMode, setEvidenceMode] = useState<EvidenceSheetMode>('trustlens');
  const [askSnapshot, setAskSnapshot] = useState<AskMomentSnapshot | null>(null);

  const [surfaceSnapshot, setSurfaceSnapshot] = useState<VideoSurfaceSnapshot>(DEFAULT_SNAPSHOT);
  const [localSeekRequest, setLocalSeekRequest] = useState<SeekRequest | null>(null);
  const [manualRetryNonce, setManualRetryNonce] = useState(0);

  const seekSeqRef = useRef(0);
  const lastRawTickSecRef = useRef(initialResume?.positionSec ?? 0);
  const organicWatchedSecRef = useRef(0);
  const lastRecordedOrganicSecRef = useRef(0);
  const currentTimeRef = useRef(initialResume?.positionSec ?? 0);
  const userPausedRef = useRef(initialResume?.userPaused ?? false);
  const mutedRef = useRef(initialResume?.muted ?? true);
  const isScrubbingRef = useRef(false);
  const prevActiveRef = useRef(isActive);
  const isActiveRef = useRef(isActive);

  useEffect(() => {
    isActiveRef.current = isActive;
  }, [isActive]);

  useEffect(() => {
    userPausedRef.current = userPaused;
  }, [userPaused]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    isScrubbingRef.current = isScrubbing;
  }, [isScrubbing]);

  const shop = MOCK_SHOPS.find((s) => s.id === video.shop_id);
  const linkedProducts: ProductDetail[] = useMemo(
    () => catalogProducts.filter((p) => video.product_ids.includes(p.id)),
    [catalogProducts, video.product_ids]
  );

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

  const persistResume = (selectedProductId?: string | null) => {
    saveVideoResume({
      videoId: video.id,
      mediaVersion: evidence.manifest.mediaVersion,
      positionSec: currentTimeRef.current,
      userPaused: userPausedRef.current,
      muted: mutedRef.current,
      selectedProductId: selectedProductId ?? null,
      updatedAtMs: Date.now(),
    });
  };

  // Record quick skip (<3s organic watch) & save resume when swiping away or losing focus
  useEffect(() => {
    if (prevActiveRef.current && !isActive) {
      saveVideoResume({
        videoId: video.id,
        mediaVersion: evidence.manifest.mediaVersion,
        positionSec: currentTimeRef.current,
        userPaused: userPausedRef.current,
        muted: mutedRef.current,
        selectedProductId: null,
        updatedAtMs: Date.now(),
      });
      if (organicWatchedSecRef.current > 0 && organicWatchedSecRef.current < 3) {
        recordSignal({
          videoId: video.id,
          type: 'skip',
          watchSeconds: organicWatchedSecRef.current,
        });
      }
    }
    prevActiveRef.current = isActive;
  }, [isActive, video.id, evidence.manifest.mediaVersion, recordSignal, saveVideoResume]);

  const handleTimeUpdate = (vidId: string, curSec: number, durSec: number) => {
    if (!isActiveRef.current) return;
    const delta = computeOrganicWatchDeltaSec(
      lastRawTickSecRef.current,
      curSec,
      isScrubbingRef.current
    );
    lastRawTickSecRef.current = curSec;
    currentTimeRef.current = curSec;

    if (!isScrubbingRef.current) {
      setCurrentTime(curSec);
    }
    if (durSec > 0) {
      setDuration(durSec);
    }
    onPositionUpdate(vidId, curSec);

    if (delta > 0) {
      organicWatchedSecRef.current += delta;
    }

    if (
      isActive &&
      Math.floor(organicWatchedSecRef.current) - Math.floor(lastRecordedOrganicSecRef.current) >= 2
    ) {
      lastRecordedOrganicSecRef.current = organicWatchedSecRef.current;
      recordSignal({
        videoId: video.id,
        type: 'watch_progress',
        watchSeconds: organicWatchedSecRef.current,
        durationSeconds: durSec,
      });
    }
  };

  const issueSeek = (seconds: number, kind: SeekRequest['kind']) => {
    const check = validateSeekTarget({ seconds, durationSec: duration, kind });
    if (!check.ok) return;
    seekSeqRef.current += 1;
    lastRawTickSecRef.current = check.clampedSec;
    currentTimeRef.current = check.clampedSec;
    setCurrentTime(check.clampedSec);
    setLocalSeekRequest({
      requestId: createOpaqueSeekRequestId(seekSeqRef.current),
      targetSec: check.clampedSec,
      kind,
    });
  };

  const handleTogglePlayPause = () => {
    setUserPaused((p) => {
      const next = !p;
      userPausedRef.current = next;
      saveVideoResume({
        videoId: video.id,
        mediaVersion: evidence.manifest.mediaVersion,
        positionSec: currentTimeRef.current,
        userPaused: next,
        muted: mutedRef.current,
        selectedProductId: null,
        updatedAtMs: Date.now(),
      });
      return next;
    });
  };

  const handleLike = () => {
    setLikedLocal((v) => !v);
    recordSignal({ videoId: video.id, type: 'like' });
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
    persistResume(prod.id);
    recordSignal({ videoId: video.id, type: 'product_click', productId: prod.id });
    setProductSheetOpen(false);
    router.push(`/product/${prod.id}`);
  };

  const handleAskSimilarAi = (prod: ProductDetail) => {
    persistResume(prod.id);
    setAiContext(prod.id, video.id);
    setProductSheetOpen(false);
    router.push({
      pathname: '/(tabs)/ai',
      params: { contextProductId: prod.id, fromVideoId: video.id },
    });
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
      <View
        style={[
          styles.stageFrame,
          isDesktopFramed
            ? [styles.stageFrameDesktop, { width: stageWidth, height: stageHeight }]
            : { width: '100%', height: '100%' },
        ]}
      >
      {/* Poster / Thumbnail backdrop shown for non-allocated items & until first frame renders */}
      <View style={styles.posterBackdrop}>
        <ProductVisual
          productId={primaryProduct?.id ?? 'prod-01'}
          categoryId={primaryProduct?.category_id ?? 'cat-01'}
          size={92}
          iconSize={44}
          borderRadius={Radius.xxl}
        />
        <Text style={styles.posterTitle} numberOfLines={1}>
          {primaryProduct?.name ?? `@${shop?.name ?? video.shop_id}`}
        </Text>
        <Text style={styles.posterMeta}>
          {evidence.isTechnicalFixture
            ? `Clip kỹ thuật (${evidence.manifest.aspectRatio})`
            : 'Video sản phẩm Demo'}
        </Text>
      </View>

      {/* Bounded Player Surface (mounted strictly for Active + <=1 Preload Neighbor) */}
      {allocated && (
        <VideoPlayerSurface
          video={video}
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
              if (!hasAudio) return;
              setMuted((m) => {
                const next = !m;
                mutedRef.current = next;
                saveVideoResume({
                  videoId: video.id,
                  mediaVersion: evidence.manifest.mediaVersion,
                  positionSec: currentTimeRef.current,
                  userPaused: userPausedRef.current,
                  muted: next,
                  selectedProductId: null,
                  updatedAtMs: Date.now(),
                });
                return next;
              });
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

      {/* Consolidated Right Vertical Action Rail (<=4 actions) */}
      <VideoActionRail
        shopName={shop?.name ?? video.shop_id}
        liked={likedLocal}
        linkedProductCount={linkedProducts.length}
        askAvailable={evidence.claims.length > 0 && !evidence.isFallbackActive}
        onOpenShop={() => {
          persistResume(null);
          router.push(`/shop/${video.shop_id}`);
        }}
        onToggleLike={handleLike}
        onOpenProducts={() => setProductSheetOpen(true)}
        onOpenAsk={() => handleOpenEvidence('ask')}
      />

      {/* Bottom Info, Single Primary Product Card & Interactive Scrubber */}
      <View style={styles.bottomArea}>
        <TouchableOpacity
          onPress={() => {
            persistResume(null);
            router.push(`/shop/${video.shop_id}`);
          }}
        >
          <Text style={styles.sellerName}>@{shop?.name ?? video.shop_id}</Text>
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
          onScrubCancel={() => {
            setIsScrubbing(false);
            setCurrentTime(currentTimeRef.current);
          }}
          onSeekToMarker={(sec) => issueSeek(sec, 'evidence_tap')}
        />
      </View>

      <VideoProductSheet
        visible={productSheetOpen}
        videoId={video.id}
        products={linkedProducts}
        cartItems={cartItems}
        savedCompareIds={savedCompareIds}
        draftQuantities={videoDraftQuantities}
        sheetBottomPad={sheetBottomPad}
        onClose={() => setProductSheetOpen(false)}
        onChangeDraftQty={setVideoDraftQty}
        onResetDraftQty={resetVideoDraftQty}
        onAddToCart={(prod, qty) => addToCart(prod, qty)}
        onOpenProduct={handleOpenProduct}
        onToggleCompare={(pid) => toggleCompareProduct(pid)}
        onAskSimilarAi={handleAskSimilarAi}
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
    </View>
  );
}

const NativeVideoItem = React.memo(
  NativeVideoItemInner,
  (prev, next) =>
    prev.video.id === next.video.id &&
    prev.video.caption === next.video.caption &&
    prev.video.product_ids === next.video.product_ids &&
    prev.height === next.height &&
    prev.stageWidth === next.stageWidth &&
    prev.stageHeight === next.stageHeight &&
    prev.isDesktopFramed === next.isDesktopFramed &&
    prev.isActive === next.isActive &&
    prev.allocated === next.allocated &&
    prev.isScreenFocused === next.isScreenFocused &&
    prev.appStateActive === next.appStateActive &&
    prev.externalSeekRequest?.requestId === next.externalSeekRequest?.requestId
);

export default NativeVideoItem;

const styles = StyleSheet.create({
  page: {
    width: '100%',
    backgroundColor: Palette.videoBg,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  stageFrame: {
    position: 'relative',
    backgroundColor: '#0B101C',
    overflow: 'hidden',
  },
  stageFrameDesktop: {
    borderRadius: Radius.xxl,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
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
    height: 110,
    backgroundColor: 'rgba(0,0,0,0.2)',
    zIndex: 5,
  },
  bottomScrimMid: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 250,
    backgroundColor: 'rgba(0,0,0,0.18)',
    zIndex: 5,
  },
  bottomScrimDeep: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 145,
    backgroundColor: 'rgba(0,0,0,0.44)',
    zIndex: 6,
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
