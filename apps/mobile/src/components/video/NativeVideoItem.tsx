import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  Platform,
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
import { useNoel } from '@/lib/noel/noel-store';
import { usePulse } from '@/lib/pulse/pulse-context';
import { getPulseClipByVideoId, resolvePulsePosterSource } from '@/lib/pulse/pulse-media';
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
import { Palette, Radius } from '@/theme/tokens';
import { ProductVisual } from '@/components/ui/MobileUI';
import VideoPlayerSurface, { type VideoSurfaceSnapshot } from './VideoPlayerSurface';
import VideoActionRail, { PULSE_HEART, PULSE_LIME } from './VideoActionRail';
import VideoProgressScrubber from './VideoProgressScrubber';
import VideoProductSheet from './VideoProductSheet';
import VideoEvidenceSheet, {
  type AskMomentSnapshot,
  type EvidenceSheetMode,
} from './VideoEvidenceSheet';

export type PulseFeedTab = 'for_you' | 'liked';

export interface ActiveVideoCommand {
  nonce: number;
  type: 'play_pause' | 'like' | 'pin' | 'mute' | 'product' | 'seek_delta';
  deltaSec?: number;
}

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
  feedTab: PulseFeedTab;
  onChangeFeedTab: (tab: PulseFeedTab) => void;
  onOpenSearch: () => void;
  activeCommand: ActiveVideoCommand | null;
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

const EQUALIZER_STATIC_HEIGHTS = [5, 11, 7, 13, 5];

function PulseAudioEqualizer({
  playing,
  reducedMotion,
}: {
  playing: boolean;
  reducedMotion: boolean;
}) {
  const [pulsePhase] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!playing || reducedMotion) {
      pulsePhase.stopAnimation();
      pulsePhase.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulsePhase, {
          toValue: 1,
          duration: 380,
          useNativeDriver: false,
        }),
        Animated.timing(pulsePhase, {
          toValue: 0,
          duration: 380,
          useNativeDriver: false,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [playing, reducedMotion, pulsePhase]);

  return (
    <View style={styles.eqWrap} accessible={false}>
      {EQUALIZER_STATIC_HEIGHTS.map((baseH, idx) => {
        const altH = idx % 2 === 0 ? Math.min(15, baseH + 7) : Math.max(4, baseH - 5);
        const animatedH =
          playing && !reducedMotion
            ? pulsePhase.interpolate({
                inputRange: [0, 1],
                outputRange: [baseH, altH],
              })
            : baseH;
        return (
          <Animated.View
            key={`eq-${idx}`}
            style={[styles.eqBar, { height: animatedH }]}
          />
        );
      })}
    </View>
  );
}

function PulseShopMonogram() {
  return (
    <View style={styles.shopMonoCircle} accessible={false}>
      <View style={styles.shopMonoBars}>
        <View style={[styles.shopMonoBar, { height: 9 }]} />
        <View style={[styles.shopMonoBar, { height: 14 }]} />
        <View style={[styles.shopMonoBar, { height: 7 }]} />
      </View>
    </View>
  );
}

const SPARKLE_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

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
  feedTab,
  onChangeFeedTab,
  onOpenSearch,
  activeCommand,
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
  const { isDemoMode, effectiveReducedMotion } = useNoel();
  const {
    isVideoLiked,
    toggleLikeVideo,
    likeVideoForce,
    getPinsForVideo,
    pinVideoMoment,
  } = usePulse();

  const pulseClip = useMemo(() => getPulseClipByVideoId(video.id), [video.id]);
  const posterSource = useMemo(
    () => resolvePulsePosterSource(video.id, isDemoMode),
    [video.id, isDemoMode]
  );

  const [initialResume] = useState<VideoResumeContext | null>(() => getResumeContext(video.id));
  const [muted, setMuted] = useState(initialResume?.muted ?? true);
  // Respect Reduce Motion by not auto-playing when user explicitly enabled Reduce Motion
  const [userPaused, setUserPaused] = useState(
    initialResume?.userPaused ?? effectiveReducedMotion
  );
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [currentTime, setCurrentTime] = useState(initialResume?.positionSec ?? 0);
  const [duration, setDuration] = useState(
    video.duration_ms ? video.duration_ms / 1000 : pulseClip ? pulseClip.durationMs / 1000 : 10
  );

  const [productSheetOpen, setProductSheetOpen] = useState(false);
  const [evidenceSheetOpen, setEvidenceSheetOpen] = useState(false);
  const [evidenceMode, setEvidenceMode] = useState<EvidenceSheetMode>('trustlens');
  const [askSnapshot, setAskSnapshot] = useState<AskMomentSnapshot | null>(null);

  const [surfaceSnapshot, setSurfaceSnapshot] = useState<VideoSurfaceSnapshot>(DEFAULT_SNAPSHOT);
  const [localSeekRequest, setLocalSeekRequest] = useState<SeekRequest | null>(null);
  const [manualRetryNonce, setManualRetryNonce] = useState(0);

  // Double-tap heart burst animation state (safe with React Compiler)
  const [heartBurstPos, setHeartBurstPos] = useState<{ x: number; y: number } | null>(null);
  const [heartBurstAnim] = useState(() => new Animated.Value(0));

  const seekSeqRef = useRef(0);
  const lastRawTickSecRef = useRef(initialResume?.positionSec ?? 0);
  const organicWatchedSecRef = useRef(0);
  const lastRecordedOrganicSecRef = useRef(0);
  const currentTimeRef = useRef(initialResume?.positionSec ?? 0);
  const userPausedRef = useRef(userPaused);
  const mutedRef = useRef(muted);
  const isScrubbingRef = useRef(false);
  const prevActiveRef = useRef(isActive);
  const isActiveRef = useRef(isActive);
  const lastHandledCommandRef = useRef<number>(0);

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

  const liked = isVideoLiked(video.id);
  const videoPins = useMemo(
    () => getPinsForVideo(video.id, evidence.manifest.sourceId, evidence.manifest.mediaVersion),
    [getPinsForVideo, video.id, evidence.manifest.sourceId, evidence.manifest.mediaVersion]
  );
  const pinnedLatestSec =
    videoPins.length > 0 ? videoPins[videoPins.length - 1].timestampSec : null;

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

  const handleToggleMute = () => {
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
  };

  const triggerHeartBurst = (x: number, y: number) => {
    if (effectiveReducedMotion) return;
    setHeartBurstPos({ x, y });
    heartBurstAnim.setValue(0);
    Animated.timing(heartBurstAnim, {
      toValue: 1,
      duration: 660,
      useNativeDriver: Platform.OS !== 'web',
    }).start(({ finished }) => {
      if (finished) setHeartBurstPos(null);
    });
  };

  const handleDoubleTapLike = (x: number, y: number) => {
    likeVideoForce(video.id);
    triggerHeartBurst(x, y);
  };

  const handleToggleLike = () => {
    const nextLiked = toggleLikeVideo(video.id);
    if (nextLiked) {
      triggerHeartBurst(stageWidth * 0.5, stageHeight * 0.44);
    }
  };

  const handlePinCurrentMoment = () => {
    pinVideoMoment({
      videoId: video.id,
      sourceId: evidence.manifest.sourceId,
      mediaVersion: evidence.manifest.mediaVersion,
      productId: primaryProduct?.id ?? null,
      hook: pulseClip?.hook ?? video.caption ?? primaryProduct?.name ?? 'Khoảnh khắc video',
      timestampSec: currentTimeRef.current,
      durationSec: duration,
    });
  };

  const handleOpenEvidence = (mode: EvidenceSheetMode) => {
    setAskSnapshot({
      videoId: video.id,
      mediaVersion: evidence.manifest.mediaVersion,
      capturedAtSec: currentTimeRef.current,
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

  // Handle single-source keyboard shortcuts routed from parent VideoFeedScreen
  useEffect(() => {
    if (!isActive || !activeCommand || activeCommand.nonce === lastHandledCommandRef.current) {
      return;
    }
    lastHandledCommandRef.current = activeCommand.nonce;
    const cmd = activeCommand;
    queueMicrotask(() => {
      if (cmd.type === 'play_pause') handleTogglePlayPause();
      else if (cmd.type === 'like') handleToggleLike();
      else if (cmd.type === 'pin') handlePinCurrentMoment();
      else if (cmd.type === 'mute') handleToggleMute();
      else if (cmd.type === 'product') setProductSheetOpen((o) => !o);
      else if (cmd.type === 'seek_delta' && typeof cmd.deltaSec === 'number') {
        issueSeek(
          Math.max(0, Math.min(duration, currentTimeRef.current + cmd.deltaSec)),
          'scrub'
        );
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCommand, isActive]);

  const sheetBottomPad = Math.max(insets.bottom, 16);
  const showLoadingOverlay =
    allocated &&
    isActive &&
    !surfaceSnapshot.firstFrameRendered &&
    !posterSource &&
    surfaceSnapshot.lifecycleState !== 'error';

  const currentSnapshot: AskMomentSnapshot = askSnapshot ?? {
    videoId: video.id,
    mediaVersion: evidence.manifest.mediaVersion,
    capturedAtSec: currentTime,
    productIds: video.product_ids,
  };

  const isShortScreen = stageHeight > 0 && stageHeight < 610;
  const hookHeadline = pulseClip?.hook ?? video.caption ?? primaryProduct?.name ?? '';
  const trackLabel = pulseClip ? `${pulseClip.track} · SmartShop Sounds` : null;
  const shortProductTitle = pulseClip?.shortTitle ?? primaryProduct?.name ?? '';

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
        {/* Clean Poster Backdrop before player allocation / first frame */}
        {posterSource ? (
          <Image
            source={posterSource}
            resizeMode="cover"
            style={styles.posterCoverBg}
            accessibilityIgnoresInvertColors
          />
        ) : (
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
        )}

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
            onDoubleTapLike={handleDoubleTapLike}
            onFirstFrameReady={onFirstFrameReady}
            onTimeUpdate={handleTimeUpdate}
            onPlayToEnd={(id) => recordSignal({ videoId: id, type: 'watch_complete' })}
            onSnapshotChange={setSurfaceSnapshot}
          />
        )}

        {/* Top & Bottom Soft Editorial Scrims */}
        <View pointerEvents="none" style={styles.topScrim} />
        <View pointerEvents="none" style={styles.bottomScrimMid} />
        <View pointerEvents="none" style={styles.bottomScrimDeep} />

        {/* Loading Spinner (only when no poster is available) */}
        {showLoadingOverlay && (
          <View pointerEvents="none" style={styles.centerOverlay}>
            <ActivityIndicator size="large" color={Palette.white} />
            <Text style={styles.loadingHint}>Đang tải luồng video…</Text>
          </View>
        )}

        {/* Error + Bounded Manual Retry Overlay */}
        {allocated && surfaceSnapshot.lifecycleState === 'error' && (
          <View style={styles.centerOverlay}>
            <Ionicons name="alert-circle-outline" size={38} color={PULSE_HEART} />
            <Text style={styles.errorText}>
              {surfaceSnapshot.diagnostic
                ? formatPlaybackErrorForUser(surfaceSnapshot.diagnostic.errorCategory)
                : 'Không thể tải luồng phát video'}
            </Text>
            {surfaceSnapshot.diagnostic && (
              <Text style={styles.diagMeta}>
                Nguồn: {surfaceSnapshot.diagnostic.sanitizedHost} (
                {surfaceSnapshot.diagnostic.format}) · Lần thử #
                {surfaceSnapshot.diagnostic.retryCount + 1}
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
              <Ionicons name="refresh" size={16} color="#101409" />
              <Text style={styles.retryText}>Thử lại</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Centered Play Badge when Paused */}
        {allocated &&
          isActive &&
          !anyModalOpen &&
          !surfaceSnapshot.isPlaying &&
          surfaceSnapshot.lifecycleState !== 'loading' &&
          surfaceSnapshot.lifecycleState !== 'error' && (
            <Pressable
              onPress={handleTogglePlayPause}
              style={styles.centerOverlay}
              accessibilityRole="button"
              accessibilityLabel="Tiếp tục phát video"
            >
              <View style={styles.playCircle}>
                <Ionicons name="play" size={30} color="#FFFFFF" style={{ marginLeft: 3 }} />
              </View>
            </Pressable>
          )}

        {/* Double-Tap Coral Heart Burst + 8 Radial Sparkles at Tap Coordinates */}
        {heartBurstPos && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.heartBurstWrap,
              {
                left: heartBurstPos.x - 42,
                top: heartBurstPos.y - 42,
                opacity: heartBurstAnim.interpolate({
                  inputRange: [0, 0.55, 1],
                  outputRange: [1, 1, 0],
                }),
                transform: [
                  {
                    translateY: heartBurstAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, -34],
                    }),
                  },
                  {
                    scale: heartBurstAnim.interpolate({
                      inputRange: [0, 0.22, 0.5, 1],
                      outputRange: [0.3, 1.22, 1.0, 1.12],
                    }),
                  },
                  { rotate: '-10deg' },
                ],
              },
            ]}
          >
            <Ionicons name="heart" size={72} color={PULSE_HEART} />
            {SPARKLE_ANGLES.map((deg, idx) => {
              const rad = (deg * Math.PI) / 180;
              return (
                <Animated.View
                  key={`sp-${deg}`}
                  style={[
                    styles.burstSparkle,
                    {
                      backgroundColor: idx % 2 === 0 ? PULSE_HEART : '#FFFFFF',
                      transform: [
                        {
                          translateX: heartBurstAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0, Math.cos(rad) * 52],
                          }),
                        },
                        {
                          translateY: heartBurstAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0, Math.sin(rad) * 52],
                          }),
                        },
                        {
                          scale: heartBurstAnim.interpolate({
                            inputRange: [0, 0.3, 1],
                            outputRange: [0.4, 1, 0],
                          }),
                        },
                      ],
                    },
                  ]}
                />
              );
            })}
          </Animated.View>
        )}

        {/* Pulse Top Bar: Mute | Dành cho bạn / Đã thích (with 28x3 Lime Bar) | Search */}
        <View
          style={[
            styles.topBar,
            { top: isDesktopFramed ? 12 : Math.max(insets.top, 8) + 4 },
          ]}
        >
          <TouchableOpacity
            onPress={handleToggleMute}
            style={[styles.topIconBtn, !hasAudio && { opacity: 0.65 }]}
            accessibilityRole="button"
            accessibilityLabel={
              !hasAudio ? 'Clip mẫu không có kênh âm thanh' : muted ? 'Bật âm thanh' : 'Tắt tiếng'
            }
            testID="video-top-mute"
          >
            <Ionicons
              name={!hasAudio || muted ? 'volume-mute-outline' : 'volume-high-outline'}
              size={22}
              color="#FFFFFF"
              style={styles.topTextShadow}
            />
          </TouchableOpacity>

          <View style={styles.topTabsRow} accessibilityRole="tablist">
            <TouchableOpacity
              onPress={() => onChangeFeedTab('for_you')}
              style={styles.topTabBtn}
              accessibilityRole="tab"
              accessibilityState={{ selected: feedTab === 'for_you' }}
              accessibilityLabel="Dành cho bạn"
            >
              <Text
                style={[
                  styles.topTabText,
                  feedTab === 'for_you' ? styles.topTabActive : styles.topTabInactive,
                ]}
              >
                Dành cho bạn
              </Text>
              <View
                style={[
                  styles.topTabUnderline,
                  { opacity: feedTab === 'for_you' ? 1 : 0 },
                ]}
              />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => onChangeFeedTab('liked')}
              style={styles.topTabBtn}
              accessibilityRole="tab"
              accessibilityState={{ selected: feedTab === 'liked' }}
              accessibilityLabel="Đã thích"
            >
              <Text
                style={[
                  styles.topTabText,
                  feedTab === 'liked' ? styles.topTabActive : styles.topTabInactive,
                ]}
              >
                Đã thích
              </Text>
              <View
                style={[
                  styles.topTabUnderline,
                  { opacity: feedTab === 'liked' ? 1 : 0 },
                ]}
              />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            onPress={onOpenSearch}
            style={styles.topIconBtn}
            accessibilityRole="button"
            accessibilityLabel="Tìm sản phẩm trong video"
            testID="video-top-search"
          >
            <Ionicons
              name="search-outline"
              size={22}
              color="#FFFFFF"
              style={styles.topTextShadow}
            />
          </TouchableOpacity>
        </View>

        {/* Pulse Right Action Rail (Max 3 Actions: Thích, Ghim, TrustLens) */}
        <VideoActionRail
          liked={liked}
          pinnedLatestSec={pinnedLatestSec}
          pinCount={videoPins.length}
          bottomOffset={primaryProduct ? 132 : 76}
          onToggleLike={handleToggleLike}
          onTogglePin={handlePinCurrentMoment}
          onOpenTrustLens={() => handleOpenEvidence('trustlens')}
        />

        {/* Bottom Editorial Metadata, Single Dark-Glass Product Bar & Isolated Scrubber */}
        <View style={styles.bottomArea}>
          <View style={styles.metaColumn}>
            <View style={styles.shopLineRow}>
              <TouchableOpacity
                onPress={() => {
                  persistResume(null);
                  router.push(`/shop/${video.shop_id}`);
                }}
                style={styles.shopLineTap}
                accessibilityRole="button"
                accessibilityLabel={`Xem cửa hàng ${shop?.name ?? video.shop_id}`}
              >
                <PulseShopMonogram />
                <Text style={styles.sellerName} numberOfLines={1}>
                  {shop?.name ?? video.shop_id}
                </Text>
              </TouchableOpacity>
              {isDemoMode && (
                <View style={styles.demoPill}>
                  <Text style={styles.demoPillText}>DEMO</Text>
                </View>
              )}
            </View>

            {hookHeadline ? (
              <Text
                style={[styles.hookHeadline, isShortScreen && { fontSize: 21, lineHeight: 25 }]}
                numberOfLines={2}
              >
                {hookHeadline}
              </Text>
            ) : null}

            {trackLabel && !isShortScreen ? (
              <View style={styles.trackRow}>
                <PulseAudioEqualizer
                  playing={surfaceSnapshot.isPlaying && isActive && !anyModalOpen}
                  reducedMotion={effectiveReducedMotion}
                />
                <Text style={styles.trackText} numberOfLines={1}>
                  {trackLabel}
                </Text>
              </View>
            ) : null}
          </View>

          {/* Single Primary Product Glass Bar (Tapping entire bar opens Product Bottom Sheet) */}
          {primaryProduct && (
            <TouchableOpacity
              activeOpacity={0.9}
              onPress={() => setProductSheetOpen(true)}
              style={styles.productGlassBar}
              accessibilityRole="button"
              accessibilityLabel={`Xem ${primaryProduct.name}, ${formatVND(primaryProduct.price_amount)}`}
              testID="video-product-bar"
            >
              <ProductVisual
                productId={primaryProduct.id}
                categoryId={primaryProduct.category_id}
                imageUrl={primaryProduct.thumbnail_url}
                isDemoMode={isDemoMode}
                size={54}
                borderRadius={11}
              />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.prodTitle} numberOfLines={1}>
                  {shortProductTitle}
                </Text>
                <Text style={styles.prodPrice}>{formatVND(primaryProduct.price_amount)}</Text>
              </View>
              <View style={styles.viewLimePill}>
                <Text style={styles.viewLimeText}>Xem</Text>
                <Ionicons name="chevron-forward" size={14} color="#101409" />
              </View>
            </TouchableOpacity>
          )}

          <VideoProgressScrubber
            currentTimeSec={currentTime}
            durationSec={duration}
            claims={evidence.claims}
            showEvidenceMarkers={!evidence.isFallbackActive && !pulseClip}
            pinnedTimestampsSec={videoPins.map((p) => p.timestampSec)}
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
            onSeekToPin={(sec) => issueSeek(sec, sec === 0 ? 'restart_zero' : 'scrub')}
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
          onOpenTrustLens={() => handleOpenEvidence('trustlens')}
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
    prev.video.playback_url === next.video.playback_url &&
    prev.video.caption === next.video.caption &&
    prev.height === next.height &&
    prev.stageWidth === next.stageWidth &&
    prev.stageHeight === next.stageHeight &&
    prev.isDesktopFramed === next.isDesktopFramed &&
    prev.isActive === next.isActive &&
    prev.allocated === next.allocated &&
    prev.isScreenFocused === next.isScreenFocused &&
    prev.appStateActive === next.appStateActive &&
    prev.feedTab === next.feedTab &&
    prev.activeCommand?.nonce === next.activeCommand?.nonce &&
    prev.externalSeekRequest?.requestId === next.externalSeekRequest?.requestId
);

export default NativeVideoItem;

const styles = StyleSheet.create({
  page: {
    width: '100%',
    backgroundColor: 'transparent',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  stageFrame: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#08090D',
  },
  stageFrameDesktop: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  posterCoverBg: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  posterBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#08090D',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 32,
  },
  posterTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
  posterMeta: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '600',
  },
  topScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 112,
    backgroundColor: 'rgba(8,9,13,0.42)',
    zIndex: 4,
  },
  bottomScrimMid: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 136,
    height: 155,
    backgroundColor: 'rgba(8,9,13,0.34)',
    zIndex: 4,
  },
  bottomScrimDeep: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 146,
    backgroundColor: 'rgba(8,9,13,0.82)',
    zIndex: 4,
  },
  centerOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 14,
    paddingHorizontal: 28,
    gap: 10,
  },
  loadingHint: {
    color: '#E2E8F0',
    fontSize: 12.5,
    fontWeight: '600',
  },
  errorText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  diagMeta: {
    color: '#BCBCC5',
    fontSize: 11.5,
    textAlign: 'center',
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: PULSE_LIME,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 99,
    minHeight: 44,
    marginTop: 4,
  },
  retryText: {
    color: '#101409',
    fontSize: 13.5,
    fontWeight: '800',
  },
  playCircle: {
    width: 64,
    height: 64,
    borderRadius: 99,
    backgroundColor: 'rgba(8,10,16,0.52)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heartBurstWrap: {
    position: 'absolute',
    width: 84,
    height: 84,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 25,
  },
  burstSparkle: {
    position: 'absolute',
    width: 7,
    height: 7,
    borderRadius: 99,
  },
  topBar: {
    position: 'absolute',
    left: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 15,
  },
  topIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 99,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTextShadow: {
    textShadowColor: 'rgba(0,0,0,0.7)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 5,
  },
  topTabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
  },
  topTabBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    minHeight: 44,
  },
  topTabText: {
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: -0.35,
    textShadowColor: 'rgba(0,0,0,0.68)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  topTabActive: {
    color: '#FFFFFF',
  },
  topTabInactive: {
    color: 'rgba(255,255,255,0.72)',
  },
  topTabUnderline: {
    width: 28,
    height: 3,
    borderRadius: 99,
    backgroundColor: PULSE_LIME,
    marginTop: 5,
  },
  bottomArea: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 8,
    zIndex: 10,
    gap: 8,
  },
  metaColumn: {
    paddingRight: 64,
    gap: 6,
  },
  shopLineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  shopLineTap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  shopMonoCircle: {
    width: 26,
    height: 26,
    borderRadius: 99,
    backgroundColor: '#FBFBFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shopMonoBars: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    transform: [{ skewX: '-12deg' }],
  },
  shopMonoBar: {
    width: 3,
    borderRadius: 1,
    backgroundColor: '#13141A',
  },
  sellerName: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: -0.25,
    textShadowColor: 'rgba(0,0,0,0.75)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 5,
  },
  demoPill: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 5,
    backgroundColor: 'rgba(11,12,18,0.68)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.42)',
  },
  demoPillText: {
    color: '#F2F2F3',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  hookHeadline: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: '900',
    letterSpacing: -0.9,
    lineHeight: 29,
    textShadowColor: 'rgba(0,0,0,0.78)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 7,
  },
  trackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  eqWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: 15,
  },
  eqBar: {
    width: 2.3,
    borderRadius: 2,
    backgroundColor: PULSE_LIME,
  },
  trackText: {
    color: '#F0F0F3',
    fontSize: 12,
    fontWeight: '500',
    flexShrink: 1,
    textShadowColor: 'rgba(0,0,0,0.68)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  productGlassBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(24,25,30,0.92)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.24)',
    borderRadius: 17,
    padding: 10,
    minHeight: 74,
  },
  prodTitle: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  prodPrice: {
    color: PULSE_LIME,
    fontSize: 15.5,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  viewLimePill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    backgroundColor: PULSE_LIME,
    paddingHorizontal: 15,
    height: 40,
    borderRadius: 20,
    minWidth: 78,
  },
  viewLimeText: {
    color: '#101204',
    fontSize: 14,
    fontWeight: '800',
  },
});
