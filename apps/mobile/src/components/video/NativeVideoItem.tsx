import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ScrollView,
  ActivityIndicator,
  Pressable,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useEvent, useEventListener } from 'expo';
import { useVideoPlayer, VideoView, type VideoPlayer, type VideoSource } from 'expo-video';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { VideoCard, ProductDetail, TrustLensClaim } from '@/lib/types';
import { MOCK_SHOPS } from '@/lib/mocks/catalog';
import { getClaimsForVideo } from '@/lib/recommendation-engine';
import { answerThisMoment, type MomentAnswer } from '@/lib/ask-this-moment';
import {
  createVideoDiagnosticEvent,
  formatPlaybackErrorForUser,
  shouldFallbackToBundledDemo,
  type VideoDiagnosticEvent,
} from '@/lib/video/diagnostics';
import { useAppStore } from '@/features/store/app-store';
import { Palette, Radius, Spacing } from '@/theme/tokens';
import { formatVND, formatTimestampMmSs } from '@/lib/utils';
import { ProductVisual } from '@/components/ui/MobileUI';

// Small local CC0 H.264/AAC MP4 bundled asset used strictly as offline/network fallback in Demo Mode
const BUNDLED_DEMO_FALLBACK: VideoSource = require('../../../assets/videos/demo-cc0-fallback.mp4');

const STATUS_LABELS: Record<
  TrustLensClaim['verificationStatus'],
  { label: string; color: string; bg: string; icon: keyof typeof Ionicons.glyphMap }
> = {
  supported: {
    label: 'Được chứng minh',
    color: '#34D399',
    bg: 'rgba(16,185,129,0.18)',
    icon: 'checkmark-circle',
  },
  contradicted: {
    label: 'Mâu thuẫn bằng chứng',
    color: '#FB7185',
    bg: 'rgba(244,63,94,0.18)',
    icon: 'close-circle',
  },
  insufficient: {
    label: 'Chưa đủ bằng chứng',
    color: '#FBBF24',
    bg: 'rgba(245,158,11,0.18)',
    icon: 'alert-circle',
  },
  not_evaluated: {
    label: 'Chưa đánh giá',
    color: '#94A3B8',
    bg: 'rgba(148,163,184,0.18)',
    icon: 'ellipse-outline',
  },
};

const SOURCE_LABELS: Record<TrustLensClaim['sourceType'], string> = {
  seller_claim: 'Tuyên bố Seller',
  visual_demo: 'Trình diễn video',
  catalog_spec: 'Thông số Catalog',
  ai_interpretation: 'Diễn giải AI',
};

const QUICK_ASK_CHIPS = ['Pin dùng bao lâu?', 'Có chống nước không?', 'Chất liệu ra sao?'];

function applyMuted(p: VideoPlayer, val: boolean) {
  p.muted = val;
}

function applySeek(p: VideoPlayer, sec: number) {
  p.currentTime = sec;
}

interface NativeVideoItemProps {
  video: VideoCard;
  height: number;
  isActive: boolean;
  initialSeekSec?: number;
  seekRequestKey?: string;
}

export default function NativeVideoItem({
  video,
  height,
  isActive,
  initialSeekSec = 0,
  seekRequestKey = 'default',
}: NativeVideoItemProps) {
  const insets = useSafeAreaInsets();
  const { addToCart, toggleCompareProduct, savedCompareIds, recordSignal, catalogProducts } =
    useAppStore();

  const [muted, setMuted] = useState(true);
  const [userPaused, setUserPaused] = useState(false);
  const [likedLocal, setLikedLocal] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(video.duration_ms ? video.duration_ms / 1000 : 10);
  const [productSheetOpen, setProductSheetOpen] = useState(false);
  const [trustLensOpen, setTrustLensOpen] = useState(false);
  const [selectedQty, setSelectedQty] = useState(1);
  const [askOpen, setAskOpen] = useState(false);
  const [askQuestion, setAskQuestion] = useState('');
  const [askAnswer, setAskAnswer] = useState<MomentAnswer | null>(null);
  const [askAtSec, setAskAtSec] = useState(0);

  const [usingFallback, setUsingFallback] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [diagnostic, setDiagnostic] = useState<VideoDiagnosticEvent | null>(null);

  const lastRecordedSec = useRef(0);
  const lastSeekAppliedKey = useRef('');
  const activeSourceRef = useRef<VideoSource>(video.playback_url);
  const isActiveRef = useRef(isActive);
  const userPausedRef = useRef(userPaused);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    isActiveRef.current = isActive;
  }, [isActive]);

  useEffect(() => {
    userPausedRef.current = userPaused;
  }, [userPaused]);

  const shop = MOCK_SHOPS.find((s) => s.id === video.shop_id);
  const linkedProducts: ProductDetail[] = catalogProducts.filter((p) =>
    video.product_ids.includes(p.id)
  );
  const claims = getClaimsForVideo(video.id);

  const player = useVideoPlayer(video.playback_url, (p) => {
    p.loop = true;
    p.muted = true;
    p.timeUpdateEventInterval = 0.5;
  });

  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const { status, error } = useEvent(player, 'statusChange', {
    status: player.status,
    error: undefined,
  });

  // Handle source errors, record sanitized diagnostics, and apply Demo offline fallback cleanly
  useEventListener(player, 'statusChange', (payload) => {
    if (payload.status === 'readyToPlay') {
      setDiagnostic(null);
      if (player.duration > 0) {
        setDuration(player.duration);
      }
      return;
    }

    if (payload.status === 'error') {
      const diag = createVideoDiagnosticEvent({
        videoId: video.id,
        source: activeSourceRef.current as string | number,
        isDemoPlaceholder: Boolean(video.is_demo_placeholder),
        playerState: payload.status,
        errorMessage: payload.error?.message ?? 'Lỗi tải luồng video',
        retryCount,
        platform: Platform.OS,
      });

      if (__DEV__) {
        console.warn('[SmartShop VideoDiagnostic]', JSON.stringify(diag));
      }

      const canFallback = shouldFallbackToBundledDemo({
        isDemoPlaceholder: Boolean(video.is_demo_placeholder),
        alreadyUsingFallback: usingFallback,
        hasBundledFallback: Boolean(BUNDLED_DEMO_FALLBACK),
      });

      if (canFallback) {
        setUsingFallback(true);
        setRetryCount((c) => c + 1);
        activeSourceRef.current = BUNDLED_DEMO_FALLBACK;
        setDiagnostic(null);
        void player
          .replaceAsync(BUNDLED_DEMO_FALLBACK)
          .then(() => {
            if (mountedRef.current && isActiveRef.current && !userPausedRef.current) {
              player.play();
            }
          })
          .catch((fallbackErr: unknown) => {
            if (!mountedRef.current) return;
            const errMsg =
              fallbackErr instanceof Error ? fallbackErr.message : 'Fallback asset load failed';
            setDiagnostic(
              createVideoDiagnosticEvent({
                videoId: video.id,
                source: BUNDLED_DEMO_FALLBACK as string | number,
                isDemoPlaceholder: Boolean(video.is_demo_placeholder),
                playerState: 'error',
                errorMessage: errMsg,
                retryCount: retryCount + 1,
                platform: Platform.OS,
              })
            );
          });
      } else {
        setDiagnostic(diag);
      }
    }
  });

  useEventListener(player, 'timeUpdate', (payload) => {
    setCurrentTime(payload.currentTime);
    if (player.duration > 0) {
      setDuration(player.duration);
    }
    if (Math.floor(payload.currentTime) - Math.floor(lastRecordedSec.current) >= 2) {
      lastRecordedSec.current = payload.currentTime;
      recordSignal({
        videoId: video.id,
        type: 'watch_progress',
        watchSeconds: payload.currentTime,
        durationSeconds: player.duration > 0 ? player.duration : duration,
      });
    }
  });

  useEventListener(player, 'playToEnd', () => {
    recordSignal({ videoId: video.id, type: 'watch_complete' });
  });

  // Single-active-video lifecycle + handle deep-link seek changes reliably
  useEffect(() => {
    const anyModalOpen = askOpen || productSheetOpen || trustLensOpen;
    if (isActive && !userPaused && !anyModalOpen) {
      if (initialSeekSec > 0 && lastSeekAppliedKey.current !== seekRequestKey) {
        lastSeekAppliedKey.current = seekRequestKey;
        const safeSec = duration > 0 ? Math.min(initialSeekSec, Math.max(0, duration - 0.5)) : initialSeekSec;
        applySeek(player, safeSec);
      }
      player.play();
    } else {
      player.pause();
    }
  }, [isActive, userPaused, askOpen, productSheetOpen, trustLensOpen, initialSeekSec, seekRequestKey, duration, player]);

  // Mute sync
  useEffect(() => {
    applyMuted(player, muted);
  }, [muted, player]);

  // Track quick skip (< 3s) when scrolling away
  const prevActive = useRef(isActive);
  useEffect(() => {
    if (prevActive.current && !isActive) {
      if (lastRecordedSec.current > 0 && lastRecordedSec.current < 3) {
        recordSignal({
          videoId: video.id,
          type: 'skip',
          watchSeconds: lastRecordedSec.current,
        });
      }
    }
    prevActive.current = isActive;
  }, [isActive, video.id, recordSignal]);

  const togglePlayPause = () => {
    if (isPlaying) {
      setUserPaused(true);
      player.pause();
    } else {
      setUserPaused(false);
      player.play();
    }
  };

  const handleManualRetry = async () => {
    setRetryCount((c) => c + 1);
    setDiagnostic(null);
    const nextTarget: VideoSource =
      video.is_demo_placeholder && !usingFallback ? BUNDLED_DEMO_FALLBACK : activeSourceRef.current;
    if (nextTarget === BUNDLED_DEMO_FALLBACK) {
      setUsingFallback(true);
    }
    activeSourceRef.current = nextTarget;
    try {
      await player.replaceAsync(nextTarget);
      if (!mountedRef.current) return;
      setUserPaused(false);
      if (isActiveRef.current) {
        player.play();
      }
    } catch (e) {
      if (!mountedRef.current) return;
      const msg = e instanceof Error ? e.message : 'Retry failed';
      setDiagnostic(
        createVideoDiagnosticEvent({
          videoId: video.id,
          source: nextTarget as string | number,
          isDemoPlaceholder: Boolean(video.is_demo_placeholder),
          playerState: 'error',
          errorMessage: msg,
          retryCount: retryCount + 1,
          platform: Platform.OS,
        })
      );
    }
  };

  const handleSeekTo = (sec: number) => {
    const safeSec = duration > 0 ? Math.min(sec, Math.max(0, duration - 0.3)) : sec;
    applySeek(player, safeSec);
    setCurrentTime(safeSec);
    setTrustLensOpen(false);
    setUserPaused(false);
    player.play();
  };

  const handleLike = () => {
    setLikedLocal((v) => !v);
    recordSignal({ videoId: video.id, type: 'like' });
  };

  const handleOpenProduct = (prod: ProductDetail) => {
    recordSignal({ videoId: video.id, type: 'product_click', productId: prod.id });
    setProductSheetOpen(false);
    router.push(`/product/${prod.id}`);
  };

  const progressRatio = duration > 0 ? Math.min(1, currentTime / duration) : 0;
  const primaryProduct = linkedProducts[0];
  const sheetBottomPad = Math.max(insets.bottom, 16);

  return (
    <View style={[styles.page, { height }]}>
      {/* Full-bleed native video player (textureView prevents Android SurfaceView clipping in FlatList) */}
      <Pressable onPress={togglePlayPause} style={styles.playerPressable}>
        <VideoView
          style={styles.videoView}
          player={player}
          contentFit="cover"
          surfaceType={Platform.OS === 'android' ? 'textureView' : undefined}
          nativeControls={false}
          playsInline
        />
      </Pressable>

      {/* Buffering / Error indicator */}
      {status === 'loading' && (
        <View pointerEvents="none" style={styles.centerOverlay}>
          <ActivityIndicator size="large" color={Palette.white} />
          <Text style={styles.loadingHint}>Đang tải luồng video…</Text>
        </View>
      )}
      {status === 'error' && (diagnostic !== null || !usingFallback) && (
        <View style={styles.centerOverlay}>
          <Ionicons name="alert-circle-outline" size={38} color="#FB7185" />
          <Text style={styles.errorText}>
            {diagnostic
              ? formatPlaybackErrorForUser(diagnostic.errorCategory)
              : error?.message
                ? 'Không thể tải luồng phát video'
                : 'Lỗi phát video'}
          </Text>
          {diagnostic && (
            <Text style={styles.diagMeta}>
              Nguồn: {diagnostic.sanitizedHost} ({diagnostic.format}) · Lần thử #{diagnostic.retryCount}
            </Text>
          )}
          <TouchableOpacity onPress={handleManualRetry} style={styles.retryBtn}>
            <Ionicons name="refresh" size={15} color={Palette.white} />
            <Text style={styles.retryText}>Thử lại</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Paused big play icon */}
      {!isPlaying && status !== 'loading' && status !== 'error' && (
        <Pressable onPress={togglePlayPause} style={styles.centerOverlay}>
          <View style={styles.playCircle}>
            <Ionicons name="play" size={32} color={Palette.white} style={{ marginLeft: 3 }} />
          </View>
        </Pressable>
      )}

      {/* Subtle Top & Bottom Scrim for clear text contrast on bright frames */}
      <View pointerEvents="none" style={styles.topScrim} />
      <View pointerEvents="none" style={styles.bottomScrimDeep} />
      <View pointerEvents="none" style={styles.bottomScrimMid} />

      {/* Top Overlay Controls: TrustLens Trigger & Mute */}
      <View style={[styles.topOverlay, { top: Math.max(insets.top, 10) + 6 }]}>
        {claims.length > 0 ? (
          <TouchableOpacity
            onPress={() => setTrustLensOpen(true)}
            style={styles.trustLensChip}
            accessibilityLabel="Mở kiểm tra thông tin TrustLens"
          >
            <View style={styles.trustLensLiveDot} />
            <Ionicons name="shield-checkmark" size={14} color="#A7F3D0" />
            <Text style={styles.trustLensChipText}>
              TrustLens · {claims.length} mốc
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.demoTag}>
            <Text style={styles.demoTagText}>Video Demo</Text>
          </View>
        )}

        <View style={styles.topRightRow}>
          {usingFallback && (
            <View style={styles.offlineBadge}>
              <Text style={styles.offlineBadgeText}>Clip dự phòng</Text>
            </View>
          )}
          <TouchableOpacity
            onPress={() => setMuted((m) => !m)}
            style={styles.muteBtn}
            accessibilityLabel={muted ? 'Bật âm thanh' : 'Tắt tiếng'}
          >
            <Ionicons
              name={muted ? 'volume-mute' : 'volume-high'}
              size={18}
              color={Palette.white}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Consolidated Right Vertical Action Rail (4 primary actions to preserve video space) */}
      <View style={[styles.actionRail, { bottom: 132 }]}>
        <TouchableOpacity
          onPress={() => router.push(`/shop/${video.shop_id}`)}
          style={styles.railBtn}
          accessibilityLabel={`Xem cửa hàng ${shop?.name ?? ''}`}
        >
          <View style={styles.shopAvatar}>
            <Text style={styles.shopAvatarText}>{shop?.name.charAt(0) ?? 'S'}</Text>
            <View style={styles.shopPlusBadge}>
              <Ionicons name="storefront" size={9} color={Palette.white} />
            </View>
          </View>
          <Text style={styles.railLabel}>Shop</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleLike}
          style={styles.railBtn}
          accessibilityLabel="Thích video"
        >
          <View
            style={[
              styles.railCircle,
              likedLocal && { backgroundColor: 'rgba(225,29,72,0.42)', borderColor: '#FB7185' },
            ]}
          >
            <Ionicons
              name={likedLocal ? 'heart' : 'heart-outline'}
              size={24}
              color={likedLocal ? '#FB7185' : Palette.white}
            />
          </View>
          <Text style={styles.railLabel}>Thích</Text>
        </TouchableOpacity>

        {linkedProducts.length > 0 && (
          <TouchableOpacity
            onPress={() => setProductSheetOpen(true)}
            style={styles.railBtn}
            accessibilityLabel="Xem sản phẩm gắn trong video"
          >
            <View style={styles.railCircle}>
              <Ionicons name="bag-handle-outline" size={22} color={Palette.white} />
              <View style={styles.countDot}>
                <Text style={styles.countDotText}>{linkedProducts.length}</Text>
              </View>
            </View>
            <Text style={styles.railLabel}>Sản phẩm</Text>
          </TouchableOpacity>
        )}

        {claims.length > 0 && (
          <TouchableOpacity
            onPress={() => {
              setAskAtSec(currentTime);
              setAskAnswer(null);
              setAskOpen(true);
            }}
            style={styles.railBtn}
            accessibilityLabel="Hỏi về khoảnh khắc này"
          >
            <View style={styles.railCircle}>
              <Ionicons name="chatbubble-ellipses-outline" size={21} color={Palette.white} />
            </View>
            <Text style={styles.railLabel}>Hỏi video</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Bottom Info & Linked Product Card */}
      <View style={styles.bottomArea}>
        <TouchableOpacity onPress={() => router.push(`/shop/${video.shop_id}`)}>
          <Text style={styles.sellerName}>@{shop?.name ?? video.shop_id}</Text>
        </TouchableOpacity>
        {video.caption ? (
          <Text style={styles.caption} numberOfLines={2}>
            {video.caption}
          </Text>
        ) : null}

        {primaryProduct && (
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => setProductSheetOpen(true)}
            style={styles.productOverlayCard}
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
            <TouchableOpacity
              onPress={(e) => {
                e.stopPropagation();
                addToCart(primaryProduct, 1);
              }}
              style={styles.buyPill}
            >
              <Text style={styles.buyPillText}>+ Giỏ</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        )}

        {/* Playback progress bar + interactive TrustLens marker dots */}
        <View style={styles.progressWrap}>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progressRatio * 100}%` }]} />
            {duration > 0 &&
              claims.map((c) => {
                const leftPct = Math.min(95, Math.max(5, (c.timestampSeconds / duration) * 100));
                return (
                  <TouchableOpacity
                    key={c.id}
                    hitSlop={10}
                    onPress={() => handleSeekTo(c.timestampSeconds)}
                    style={[styles.timelineMarkerDot, { left: `${leftPct}%` }]}
                    accessibilityLabel={`Mốc ${formatTimestampMmSs(c.timestampSeconds)}`}
                  />
                );
              })}
          </View>
          <Text style={styles.timeText}>
            {formatTimestampMmSs(currentTime)} / {formatTimestampMmSs(duration)}
          </Text>
        </View>
      </View>

      {/* Product Bottom Sheet Modal */}
      <Modal
        visible={productSheetOpen}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setProductSheetOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={{ flex: 1 }} onPress={() => setProductSheetOpen(false)} />
          <View style={[styles.sheetBox, { paddingBottom: sheetBottomPad }]}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>
                Sản phẩm trong video ({linkedProducts.length})
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <TouchableOpacity
                  onPress={() => {
                    setProductSheetOpen(false);
                    router.push('/(tabs)/ai');
                  }}
                  style={styles.sheetAiShortcut}
                >
                  <Ionicons name="sparkles-outline" size={13} color={Palette.primary} />
                  <Text style={styles.sheetAiShortcutText}>AI Gợi ý</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setProductSheetOpen(false)} hitSlop={8}>
                  <Ionicons name="close" size={22} color={Palette.text} />
                </TouchableOpacity>
              </View>
            </View>
            <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 12 }}>
              {linkedProducts.map((p) => {
                const isCompared = savedCompareIds.includes(p.id);
                return (
                  <View key={p.id} style={styles.sheetProductCard}>
                    <TouchableOpacity
                      onPress={() => handleOpenProduct(p)}
                      style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}
                    >
                      <ProductVisual
                        productId={p.id}
                        categoryId={p.category_id}
                        size={56}
                        iconSize={28}
                        borderRadius={Radius.md}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.sheetProdName}>{p.name}</Text>
                        <Text style={styles.sheetProdPrice}>{formatVND(p.price_amount)}</Text>
                        <Text style={[styles.sheetProdStock, !p.in_stock && { color: Palette.rose }]}>
                          {p.in_stock ? 'Còn hàng (Demo)' : 'Tạm hết hàng'}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    <View style={styles.sheetActions}>
                      <View style={styles.qtyControl}>
                        <TouchableOpacity
                          onPress={() => setSelectedQty((q) => Math.max(1, q - 1))}
                          style={styles.qtyBtn}
                        >
                          <Ionicons name="remove" size={15} color={Palette.text} />
                        </TouchableOpacity>
                        <Text style={styles.qtyVal}>{selectedQty}</Text>
                        <TouchableOpacity
                          onPress={() => setSelectedQty((q) => Math.min(10, q + 1))}
                          style={styles.qtyBtn}
                        >
                          <Ionicons name="add" size={15} color={Palette.text} />
                        </TouchableOpacity>
                      </View>

                      <TouchableOpacity
                        disabled={!p.in_stock}
                        onPress={() => {
                          addToCart(p, selectedQty);
                          setProductSheetOpen(false);
                        }}
                        style={[styles.addCartBtn, !p.in_stock && { opacity: 0.45 }]}
                      >
                        <Text style={styles.addCartBtnText}>Thêm vào giỏ</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => toggleCompareProduct(p.id)}
                        style={[styles.detailOutlineBtn, isCompared && { borderColor: Palette.primary, backgroundColor: Palette.primaryLight }]}
                      >
                        <Text style={[styles.detailOutlineText, isCompared && { color: Palette.primaryDark }]}>
                          {isCompared ? '✓ So sánh' : 'So sánh'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Ask This Moment — KeyboardAvoidingView keeps input visible above keyboard */}
      <Modal
        visible={askOpen}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setAskOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <Pressable style={{ flex: 1 }} onPress={() => setAskOpen(false)} />
          <View style={[styles.sheetBox, { backgroundColor: Palette.obsidian, paddingBottom: sheetBottomPad }]}>
            <View style={[styles.sheetHandle, { backgroundColor: 'rgba(255,255,255,0.28)' }]} />
            <View style={[styles.sheetHeader, { borderBottomColor: 'rgba(255,255,255,0.1)' }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sheetTitle, { color: Palette.white }]}>
                  Hỏi khoảnh khắc {formatTimestampMmSs(askAtSec)}
                </Text>
                <Text style={{ fontSize: 11, color: '#94A3B8', marginTop: 2 }}>
                  Trả lời dựa trên chú thích dữ liệu Demo đã biên soạn, không tự suy diễn hình ảnh.
                </Text>
              </View>
              <TouchableOpacity onPress={() => setAskOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={Palette.white} />
              </TouchableOpacity>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6, marginBottom: 10 }}
              keyboardShouldPersistTaps="handled"
            >
              {QUICK_ASK_CHIPS.map((chip) => (
                <TouchableOpacity
                  key={chip}
                  onPress={() => {
                    setAskQuestion(chip);
                    setAskAnswer(
                      answerThisMoment({
                        videoId: video.id,
                        currentTimeSec: askAtSec,
                        question: chip,
                      })
                    );
                  }}
                  style={styles.quickAskChip}
                >
                  <Text style={styles.quickAskText}>{chip}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <View style={styles.askRow}>
              <TextInput
                value={askQuestion}
                onChangeText={setAskQuestion}
                placeholder="Ví dụ: Đồng hồ chống nước thế nào?"
                placeholderTextColor="#64748B"
                style={styles.askInput}
                returnKeyType="send"
                onSubmitEditing={() =>
                  setAskAnswer(
                    answerThisMoment({
                      videoId: video.id,
                      currentTimeSec: askAtSec,
                      question: askQuestion,
                    })
                  )
                }
              />
              <TouchableOpacity
                onPress={() =>
                  setAskAnswer(
                    answerThisMoment({
                      videoId: video.id,
                      currentTimeSec: askAtSec,
                      question: askQuestion,
                    })
                  )
                }
                style={styles.askSend}
              >
                <Ionicons name="arrow-up" size={18} color={Palette.white} />
              </TouchableOpacity>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ gap: 10, paddingBottom: 12 }}
            >
              {askAnswer && (
                <>
                  <Text
                    style={[
                      styles.askMessage,
                      askAnswer.status === 'insufficient' && { color: '#FBBF24' },
                    ]}
                  >
                    {askAnswer.message}
                  </Text>
                  {askAnswer.citations.map((c) => (
                    <TouchableOpacity
                      key={c.claim.id}
                      onPress={() => {
                        handleSeekTo(c.claim.timestampSeconds);
                        setAskOpen(false);
                      }}
                      style={styles.tlCard}
                    >
                      <View style={styles.tlTop}>
                        <View style={styles.tlTimePill}>
                          <Ionicons name="play" size={11} color={Palette.white} />
                          <Text style={styles.tlTimeText}>
                            {formatTimestampMmSs(c.claim.timestampSeconds)}
                          </Text>
                        </View>
                        <Text style={styles.tlSource}>
                          {c.inWindow ? 'Gần khoảnh khắc đang xem' : 'Khớp từ khóa'}
                        </Text>
                      </View>
                      <Text style={styles.tlClaim}>“{c.claim.claimText}”</Text>
                      <Text style={styles.tlSummary}>{c.claim.evidenceSummary}</Text>
                    </TouchableOpacity>
                  ))}
                </>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* TrustLens Evidence Bottom Sheet Modal */}
      <Modal
        visible={trustLensOpen}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setTrustLensOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={{ flex: 1 }} onPress={() => setTrustLensOpen(false)} />
          <View style={[styles.sheetBox, { backgroundColor: Palette.obsidian, paddingBottom: sheetBottomPad }]}>
            <View style={[styles.sheetHandle, { backgroundColor: 'rgba(255,255,255,0.28)' }]} />
            <View style={[styles.sheetHeader, { borderBottomColor: 'rgba(255,255,255,0.1)' }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sheetTitle, { color: Palette.white }]}>
                  TrustLens — Kiểm tra thông tin sản phẩm
                </Text>
                <Text style={{ fontSize: 11, color: '#94A3B8', marginTop: 2 }}>
                  Video mẫu kiểm thử phát lại (CC0 Demo) kèm mốc tua tương tác. Thiếu bằng chứng không kết luận vi phạm.
                </Text>
              </View>
              <TouchableOpacity onPress={() => setTrustLensOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={Palette.white} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: 12 }}>
              {claims.map((c) => {
                const st = STATUS_LABELS[c.verificationStatus];
                return (
                  <TouchableOpacity
                    key={c.id}
                    onPress={() => handleSeekTo(c.timestampSeconds)}
                    style={styles.tlCard}
                  >
                    <View style={styles.tlTop}>
                      <View style={styles.tlTimePill}>
                        <Ionicons name="play" size={11} color={Palette.white} />
                        <Text style={styles.tlTimeText}>
                          {formatTimestampMmSs(c.timestampSeconds)}
                        </Text>
                      </View>
                      <View style={[styles.tlStatusPill, { backgroundColor: st.bg }]}>
                        <Ionicons name={st.icon} size={12} color={st.color} />
                        <Text style={[styles.tlStatusText, { color: st.color }]}>{st.label}</Text>
                      </View>
                    </View>
                    <Text style={styles.tlClaim}>“{c.claimText}”</Text>
                    <Text style={styles.tlSummary}>{c.evidenceSummary}</Text>
                    <Text style={styles.tlSource}>Nguồn: {SOURCE_LABELS[c.sourceType]}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', backgroundColor: Palette.videoBg, overflow: 'hidden' },
  playerPressable: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, width: '100%', height: '100%' },
  videoView: { width: '100%', height: '100%' },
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
    backgroundColor: 'rgba(11,16,32,0.65)',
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
    paddingHorizontal: 18,
    paddingVertical: 10,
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
    zIndex: 10,
  },
  topRightRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  offlineBadge: {
    backgroundColor: 'rgba(16,185,129,0.24)',
    borderWidth: 1,
    borderColor: 'rgba(52,211,153,0.45)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  offlineBadgeText: { color: '#A7F3D0', fontSize: 10, fontWeight: '700' },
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
    backgroundColor: 'rgba(0,0,0,0.42)',
    zIndex: 6,
  },
  trustLensChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(11,16,32,0.75)',
    borderWidth: 1,
    borderColor: 'rgba(52,211,153,0.45)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.pill,
  },
  trustLensLiveDot: {
    width: 6,
    height: 6,
    borderRadius: 99,
    backgroundColor: '#34D399',
  },
  trustLensChipText: { color: Palette.white, fontSize: 12, fontWeight: '700' },
  demoTag: {
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
  },
  demoTagText: { color: Palette.white, fontSize: 11, fontWeight: '600' },
  muteBtn: {
    width: 40,
    height: 40,
    borderRadius: 999,
    backgroundColor: 'rgba(11,16,32,0.68)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionRail: {
    position: 'absolute',
    right: Spacing.md,
    alignItems: 'center',
    gap: 16,
    zIndex: 10,
  },
  railBtn: { alignItems: 'center', gap: 4, minWidth: 46 },
  shopAvatar: {
    width: 46,
    height: 46,
    borderRadius: 999,
    backgroundColor: Palette.primary,
    borderWidth: 2,
    borderColor: Palette.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shopPlusBadge: {
    position: 'absolute',
    bottom: -4,
    width: 18,
    height: 18,
    borderRadius: 99,
    backgroundColor: Palette.rose,
    borderWidth: 1.5,
    borderColor: Palette.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shopAvatarText: { color: Palette.white, fontWeight: '800', fontSize: 16 },
  railCircle: {
    width: 44,
    height: 44,
    borderRadius: 999,
    backgroundColor: 'rgba(11,16,32,0.58)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countDot: {
    position: 'absolute',
    top: -3,
    right: -3,
    width: 18,
    height: 18,
    borderRadius: 99,
    backgroundColor: Palette.rose,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countDotText: { color: Palette.white, fontSize: 10, fontWeight: '800' },
  railLabel: { color: Palette.white, fontSize: 10, fontWeight: '700' },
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
    backgroundColor: 'rgba(9,9,11,0.82)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    borderRadius: Radius.lg,
    padding: 8,
  },
  prodTitle: { color: Palette.white, fontSize: 12, fontWeight: '700' },
  prodPrice: { color: '#A5B4FC', fontSize: 12, fontWeight: '800', marginTop: 1 },
  buyPill: {
    backgroundColor: Palette.primary,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radius.sm,
  },
  buyPillText: { color: Palette.white, fontSize: 11, fontWeight: '800' },
  progressWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  progressTrack: {
    flex: 1,
    height: 4,
    borderRadius: 99,
    backgroundColor: 'rgba(255,255,255,0.28)',
    position: 'relative',
    justifyContent: 'center',
  },
  progressFill: { height: '100%', backgroundColor: Palette.primary, borderRadius: 99 },
  timelineMarkerDot: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 99,
    backgroundColor: '#FBBF24',
    borderWidth: 1.5,
    borderColor: '#09090B',
    marginLeft: -5,
  },
  timeText: { color: 'rgba(255,255,255,0.8)', fontSize: 10, fontWeight: '600' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.58)',
    justifyContent: 'flex-end',
  },
  sheetBox: {
    backgroundColor: Palette.surface,
    borderTopLeftRadius: Radius.xxl,
    borderTopRightRadius: Radius.xxl,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    maxHeight: '78%',
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 99,
    backgroundColor: Palette.border,
    alignSelf: 'center',
    marginBottom: 10,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: Spacing.md,
    marginBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
    gap: 8,
  },
  sheetTitle: { fontSize: 16, fontWeight: '800', color: Palette.text, flex: 1 },
  sheetAiShortcut: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Palette.primaryLight,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radius.pill,
  },
  sheetAiShortcutText: { fontSize: 11, fontWeight: '700', color: Palette.primaryDark },
  sheetProductCard: {
    backgroundColor: Palette.background,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: Spacing.md,
    gap: 10,
  },
  sheetProdName: { fontSize: 14, fontWeight: '700', color: Palette.text },
  sheetProdPrice: { fontSize: 14, fontWeight: '800', color: Palette.primaryDark, marginTop: 2 },
  sheetProdStock: { fontSize: 11, color: Palette.emerald, fontWeight: '600', marginTop: 2 },
  sheetActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qtyControl: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.sm,
  },
  qtyBtn: { paddingHorizontal: 9, paddingVertical: 7 },
  qtyVal: { width: 24, textAlign: 'center', fontWeight: '700', color: Palette.text, fontSize: 13 },
  addCartBtn: {
    flex: 1,
    backgroundColor: Palette.obsidian,
    paddingVertical: 10,
    borderRadius: Radius.sm,
    alignItems: 'center',
  },
  addCartBtnText: { color: Palette.white, fontSize: 12, fontWeight: '700' },
  detailOutlineBtn: {
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.surface,
    paddingHorizontal: 11,
    paddingVertical: 10,
    borderRadius: Radius.sm,
  },
  detailOutlineText: { color: Palette.text, fontSize: 12, fontWeight: '700' },
  tlCard: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: Radius.lg,
    padding: Spacing.md,
    gap: 6,
  },
  tlTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
  tlTimePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Palette.primary,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.sm,
  },
  tlTimeText: { color: Palette.white, fontSize: 11, fontWeight: '800' },
  tlStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.pill,
  },
  tlStatusText: { fontSize: 10, fontWeight: '700' },
  tlClaim: { color: Palette.white, fontSize: 13, fontWeight: '700', lineHeight: 18 },
  tlSummary: { color: '#CBD5E1', fontSize: 12, lineHeight: 17 },
  tlSource: { color: '#94A3B8', fontSize: 11, fontWeight: '600' },
  quickAskChip: {
    backgroundColor: 'rgba(99,102,241,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(165,180,252,0.3)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  quickAskText: { color: '#E0E7FF', fontSize: 11, fontWeight: '700' },
  askRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: Spacing.md },
  askInput: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: Palette.white,
    fontSize: 13,
  },
  askSend: {
    width: 40,
    height: 40,
    borderRadius: 999,
    backgroundColor: Palette.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  askMessage: { color: '#CBD5E1', fontSize: 12, lineHeight: 17 },
});
