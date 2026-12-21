import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  AppState,
  Image,
  Modal,
  Platform,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  type LayoutChangeEvent,
  type ListRenderItem,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, router, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { VideoCard } from '@/lib/types';
import { useAppStore } from '@/features/store/app-store';
import { useNoel } from '@/lib/noel/noel-store';
import { usePulse } from '@/lib/pulse/pulse-context';
import { getPulseClipByVideoId, resolvePulsePosterSource } from '@/lib/pulse/pulse-media';
import { formatPulseClock } from '@/lib/pulse/pulse-store';
import { normalizeVietnameseText } from '@/lib/commerce/search-filter';
import { EmptyStateView, ProductVisual } from '@/components/ui/MobileUI';
import NativeVideoItem, {
  type ActiveVideoCommand,
  type PulseFeedTab,
} from '@/components/video/NativeVideoItem';
import { PULSE_LIME } from '@/components/video/VideoActionRail';
import {
  allocatePlayerSlots,
  validateSeekTarget,
  type SeekRequest,
} from '@/lib/video/playback-coordinator';
import { resolveVideoResumeState } from '@/lib/video/video-session-store';
import { computeVideoStageMetrics } from '@/lib/ui/responsive';
import { formatVND } from '@/lib/utils';
import { Palette, Radius } from '@/theme/tokens';

const VIEWABILITY_CONFIG = {
  itemVisiblePercentThreshold: 65,
};

export default function VideoFeedScreen() {
  const insets = useSafeAreaInsets();
  const { v, t, req, tab } = useLocalSearchParams<{
    v?: string;
    t?: string;
    req?: string;
    tab?: string;
  }>();
  const {
    cartItems,
    catalogProducts,
    getLastActiveVideoId,
    setLastActiveVideoId,
    getVideoResume,
    getVideoResumeMap,
    showToast,
  } = useAppStore();
  const { isDemoMode } = useNoel();
  const {
    pulseFeedVideos,
    likedVideoIds,
    pinnedMoments,
    removePinnedMoment,
    undoRemovePinnedMoment,
    lastRemovedPin,
  } = usePulse();

  const routeRequestSignature = v ? `${v}|${t ?? ''}|${req ?? '0'}` : null;

  const [isScreenFocused, setIsScreenFocused] = useState(true);
  const [feedTab, setFeedTab] = useState<PulseFeedTab>(tab === 'liked' ? 'liked' : 'for_you');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCommand, setActiveCommand] = useState<ActiveVideoCommand | null>(null);
  const [containerSize, setContainerSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  // Deterministic initial `true` avoids SSR vs Client AppState.currentState mismatch
  const [appStateActive, setAppStateActive] = useState(true);
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(() =>
    getLastActiveVideoId()
  );
  const [readyVideoId, setReadyVideoId] = useState<string | null>(null);
  const [consumedRouteSignatures, setConsumedRouteSignatures] = useState<string[]>([]);
  const [dismissedNotice, setDismissedNotice] = useState<string | null>(null);
  const [pinJumpSeek, setPinJumpSeek] = useState<{
    videoId: string;
    request: SeekRequest;
  } | null>(null);

  const listRef = useRef<FlatList<VideoCard>>(null);
  const positionsRef = useRef<Map<string, number>>(new Map());
  const routeSigRef = useRef<string | null>(routeRequestSignature);
  const programmaticScrollUntilRef = useRef<number>(0);
  const wheelAccumRef = useRef<number>(0);
  const lastWheelEventAtRef = useRef<number>(0);
  const wheelLockUntilRef = useRef<number>(0);
  const cmdSeqRef = useRef<number>(0);

  useEffect(() => {
    routeSigRef.current = routeRequestSignature;
  }, [routeRequestSignature]);

  // Keep feedTab synchronized when navigating with ?tab=liked or jumping to a video from Account/Home
  useEffect(() => {
    if (tab === 'liked') {
      queueMicrotask(() => setFeedTab('liked'));
    } else if (v && feedTab === 'liked' && !likedVideoIds.includes(v)) {
      queueMicrotask(() => setFeedTab('for_you'));
    }
  }, [tab, v, feedTab, likedVideoIds]);

  // Visible feed list switches seamlessly between "Dành cho bạn" and "Đã thích"
  const visibleVideos = useMemo(() => {
    if (feedTab === 'liked') {
      return pulseFeedVideos.filter((item) => likedVideoIds.includes(item.id));
    }
    return pulseFeedVideos;
  }, [feedTab, likedVideoIds, pulseFeedVideos]);

  const videoIds = useMemo(() => visibleVideos.map((item) => item.id), [visibleVideos]);

  const isRouteRequestActive = Boolean(
    routeRequestSignature && !consumedRouteSignatures.includes(routeRequestSignature)
  );

  const resumeResolution = useMemo(
    () =>
      resolveVideoResumeState({
        validVideoIds: videoIds,
        routeVideoId: isRouteRequestActive ? v : undefined,
        lastActiveVideoId: selectedVideoId,
        resumeMap: getVideoResumeMap(),
      }),
    [videoIds, isRouteRequestActive, v, selectedVideoId, getVideoResumeMap]
  );

  const activeVideoId = resumeResolution.targetVideoId;
  const activeVideo = useMemo(
    () => visibleVideos.find((item) => item.id === activeVideoId) ?? visibleVideos[0] ?? null,
    [visibleVideos, activeVideoId]
  );
  const activePulseClip = useMemo(
    () => (activeVideo ? getPulseClipByVideoId(activeVideo.id) : null),
    [activeVideo]
  );

  const slots = useMemo(
    () =>
      allocatePlayerSlots({
        videoIds,
        activeVideoId,
        activeReadyForPreload: activeVideoId !== null && readyVideoId === activeVideoId,
        isScreenFocused: isScreenFocused && !searchOpen,
        appStateActive,
      }),
    [videoIds, activeVideoId, readyVideoId, isScreenFocused, searchOpen, appStateActive]
  );

  // Purely derived opaque route seek request (never overwrites resume once consumed)
  const deepLinkSeek = useMemo<{ videoId: string; request: SeekRequest } | null>(() => {
    if (pinJumpSeek) return pinJumpSeek;
    if (!isRouteRequestActive || !v || t === undefined) return null;
    const vid = visibleVideos.find((item) => item.id === v);
    if (!vid) return null;
    const parsed = Number(t);
    const check = validateSeekTarget({
      seconds: parsed,
      durationSec: vid.duration_ms ? vid.duration_ms / 1000 : null,
      kind: 'evidence_deep_link',
    });
    if (!check.ok) return null;
    return {
      videoId: v,
      request: {
        requestId: `route-${v}-${t}-${req ?? '0'}`,
        targetSec: check.clampedSec,
        kind: parsed === 0 ? 'restart_zero' : 'evidence_deep_link',
      },
    };
  }, [pinJumpSeek, isRouteRequestActive, v, t, req, visibleVideos]);

  useFocusEffect(
    useCallback(() => {
      setIsScreenFocused(true);
      const storedLast = getLastActiveVideoId();
      if (storedLast) {
        setSelectedVideoId((prev) => prev ?? storedLast);
      }
      return () => {
        setIsScreenFocused(false);
        const sig = routeSigRef.current;
        if (sig) {
          setConsumedRouteSignatures((prev) => (prev.includes(sig) ? prev : [...prev, sig]));
        }
      };
    }, [getLastActiveVideoId])
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      setAppStateActive(nextState === 'active');
    });
    return () => sub.remove();
  }, []);

  // Desktop 3-column layout activates cleanly on wide Web (>= 900px)
  const isWideDesktop = Platform.OS === 'web' && containerSize.width >= 900;
  const desktopEffectiveWidth = Math.min(containerSize.width, 1320);
  const rightRailWidth = desktopEffectiveWidth >= 1180 ? 320 : 276;
  const leftRailWidth = 216;
  const centerStageContainerWidth = isWideDesktop
    ? Math.max(340, desktopEffectiveWidth - leftRailWidth - rightRailWidth - 88)
    : containerSize.width;

  const stageMetrics = useMemo(
    () => computeVideoStageMetrics(centerStageContainerWidth, containerSize.height),
    [centerStageContainerWidth, containerSize.height]
  );

  // Scroll smoothly when an unconsumed deep link ?v=... arrives while mounted
  useEffect(() => {
    if (!isRouteRequestActive || !v || containerSize.height <= 0) return;
    const targetIdx = visibleVideos.findIndex((item) => item.id === v);
    if (targetIdx >= 0) {
      programmaticScrollUntilRef.current = Date.now() + 450;
      listRef.current?.scrollToOffset({
        offset: targetIdx * containerSize.height,
        animated: false,
      });
    }
  }, [isRouteRequestActive, v, req, containerSize.height, visibleVideos]);

  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: { item?: VideoCard; isViewable?: boolean }[] }) => {
      const primary = viewableItems.find((entry) => entry.isViewable && entry.item);
      if (primary?.item) {
        const nextId = primary.item.id;
        setSelectedVideoId((prev) => (prev === nextId ? prev : nextId));
        setLastActiveVideoId(nextId);
        const sig = routeSigRef.current;
        if (sig && !sig.startsWith(`${nextId}|`)) {
          setConsumedRouteSignatures((prev) => (prev.includes(sig) ? prev : [...prev, sig]));
        }
      }
    },
    [setLastActiveVideoId]
  );

  const handleLayout = useCallback((e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    const h = Math.round(e.nativeEvent.layout.height);
    if (w > 0 && h > 0) {
      setContainerSize((prev) =>
        Math.abs(prev.width - w) > 1 || Math.abs(prev.height - h) > 1
          ? { width: w, height: h }
          : prev
      );
    }
  }, []);

  const handleFirstFrameReady = useCallback((videoId: string) => {
    setReadyVideoId((prev) => (prev === videoId ? prev : videoId));
  }, []);

  const handlePositionUpdate = useCallback((videoId: string, sec: number) => {
    positionsRef.current.set(videoId, sec);
  }, []);

  const getSavedPosition = useCallback(
    (videoId: string) => {
      const livePos = positionsRef.current.get(videoId);
      if (typeof livePos === 'number') return livePos;
      return getVideoResume(videoId)?.positionSec ?? 0;
    },
    [getVideoResume]
  );

  const handleSwitchFeedTab = useCallback(
    (nextTab: PulseFeedTab) => {
      if (nextTab === 'liked' && likedVideoIds.length === 0) {
        showToast('Chạm hai lần vào video để thích trước khi xem tab Đã thích', 'info');
      }
      setFeedTab(nextTab);
      setPinJumpSeek(null);
    },
    [likedVideoIds.length, showToast]
  );

  const keyExtractor = useCallback((item: VideoCard) => item.id, []);

  const getItemLayout = useCallback(
    (_: ArrayLike<VideoCard> | null | undefined, index: number) => ({
      length: containerSize.height,
      offset: containerSize.height * index,
      index,
    }),
    [containerSize.height]
  );

  const renderItem = useCallback<ListRenderItem<VideoCard>>(
    ({ item }) => {
      const isActive =
        item.id === slots.activeVideoId && isScreenFocused && appStateActive && !searchOpen;
      const allocated = slots.allocatedVideoIds.includes(item.id);
      const extSeek =
        deepLinkSeek && deepLinkSeek.videoId === item.id ? deepLinkSeek.request : null;
      return (
        <NativeVideoItem
          video={item}
          height={containerSize.height}
          stageWidth={stageMetrics.stageWidth}
          stageHeight={stageMetrics.stageHeight}
          isDesktopFramed={stageMetrics.isDesktopFramed || isWideDesktop}
          isActive={isActive}
          allocated={allocated}
          isScreenFocused={isScreenFocused && !searchOpen}
          appStateActive={appStateActive}
          feedTab={feedTab}
          onChangeFeedTab={handleSwitchFeedTab}
          onOpenSearch={() => setSearchOpen(true)}
          activeCommand={isActive ? activeCommand : null}
          getResumeContext={getVideoResume}
          getSavedPosition={getSavedPosition}
          externalSeekRequest={extSeek}
          onFirstFrameReady={handleFirstFrameReady}
          onPositionUpdate={handlePositionUpdate}
        />
      );
    },
    [
      slots.activeVideoId,
      slots.allocatedVideoIds,
      isScreenFocused,
      appStateActive,
      searchOpen,
      deepLinkSeek,
      containerSize.height,
      stageMetrics.stageWidth,
      stageMetrics.stageHeight,
      stageMetrics.isDesktopFramed,
      isWideDesktop,
      feedTab,
      handleSwitchFeedTab,
      activeCommand,
      getVideoResume,
      getSavedPosition,
      handleFirstFrameReady,
      handlePositionUpdate,
    ]
  );

  const listExtraData = useMemo(
    () =>
      `${slots.activeVideoId ?? ''}|${slots.allocatedVideoIds.join(',')}|${isScreenFocused ? 1 : 0}|${appStateActive ? 1 : 0}|${feedTab}|${activeCommand?.nonce ?? 0}|${deepLinkSeek?.request.requestId ?? ''}|${stageMetrics.stageWidth}x${stageMetrics.stageHeight}`,
    [
      slots.activeVideoId,
      slots.allocatedVideoIds,
      isScreenFocused,
      appStateActive,
      feedTab,
      activeCommand?.nonce,
      deepLinkSeek?.request.requestId,
      stageMetrics.stageWidth,
      stageMetrics.stageHeight,
    ]
  );

  const activeIndex = useMemo(() => {
    if (!activeVideoId) return 0;
    const idx = visibleVideos.findIndex((item) => item.id === activeVideoId);
    return idx >= 0 ? idx : 0;
  }, [activeVideoId, visibleVideos]);

  const [initialScrollIdx] = useState<number>(() => {
    const startId = v ?? getLastActiveVideoId();
    if (!startId) return 0;
    const idx = visibleVideos.findIndex((item) => item.id === startId);
    return idx >= 0 ? idx : 0;
  });

  const navigateToIndex = useCallback(
    (nextIdx: number) => {
      if (visibleVideos.length === 0 || containerSize.height <= 0) return;
      const clamped = Math.max(0, Math.min(visibleVideos.length - 1, nextIdx));
      const target = visibleVideos[clamped];
      if (!target) return;
      setPinJumpSeek(null);
      setSelectedVideoId(target.id);
      setLastActiveVideoId(target.id);
      const sig = routeSigRef.current;
      if (sig && !sig.startsWith(`${target.id}|`)) {
        setConsumedRouteSignatures((prev) => (prev.includes(sig) ? prev : [...prev, sig]));
      }
      programmaticScrollUntilRef.current = Date.now() + 550;
      listRef.current?.scrollToOffset({
        offset: clamped * containerSize.height,
        animated: true,
      });
    },
    [visibleVideos, containerSize.height, setLastActiveVideoId]
  );

  const jumpToVideoAndTimestamp = useCallback(
    (videoId: string, timestampSec?: number) => {
      let targetList = visibleVideos;
      let idx = targetList.findIndex((item) => item.id === videoId);
      if (idx < 0 && feedTab === 'liked') {
        setFeedTab('for_you');
        targetList = pulseFeedVideos;
        idx = targetList.findIndex((item) => item.id === videoId);
      }
      if (idx < 0) return;
      setSelectedVideoId(videoId);
      setLastActiveVideoId(videoId);
      if (typeof timestampSec === 'number' && Number.isFinite(timestampSec)) {
        setPinJumpSeek({
          videoId,
          request: {
            requestId: `pin-jump-${videoId}-${Date.now()}`,
            targetSec: Math.max(0, timestampSec),
            kind: timestampSec === 0 ? 'restart_zero' : 'evidence_deep_link',
          },
        });
      }
      if (containerSize.height > 0) {
        programmaticScrollUntilRef.current = Date.now() + 550;
        listRef.current?.scrollToOffset({
          offset: idx * containerSize.height,
          animated: true,
        });
      }
    },
    [visibleVideos, feedTab, pulseFeedVideos, containerSize.height, setLastActiveVideoId]
  );

  const dispatchActiveCommand = useCallback(
    (type: ActiveVideoCommand['type'], deltaSec?: number) => {
      cmdSeqRef.current += 1;
      setActiveCommand({ nonce: cmdSeqRef.current, type, deltaSec });
    },
    []
  );

  // Restore exact Web scroll offset when returning focus to video #2/#3 without fighting handleWebScroll
  useEffect(() => {
    if (Platform.OS !== 'web' || !isScreenFocused || containerSize.height <= 0) return;
    if (activeIndex > 0) {
      programmaticScrollUntilRef.current = Date.now() + 450;
      listRef.current?.scrollToOffset({
        offset: activeIndex * containerSize.height,
        animated: false,
      });
    }
  }, [isScreenFocused, containerSize.height, activeIndex]);

  // Single-source Web keyboard (ArrowUp/Down/Left/Right, Space, L, G, M, P) & inertial wheel guard
  useEffect(() => {
    if (Platform.OS !== 'web' || !isScreenFocused || searchOpen || typeof window === 'undefined') {
      return undefined;
    }
    const isBlockedByOverlayOrInput = () => {
      const el = document.activeElement as HTMLElement | null;
      const tag = el?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || el?.isContentEditable) return true;
      return Boolean(document.querySelector('[role="dialog"]'));
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
      if (isBlockedByOverlayOrInput()) return;
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        navigateToIndex(activeIndex + 1);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        navigateToIndex(activeIndex - 1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        dispatchActiveCommand('seek_delta', 1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        dispatchActiveCommand('seek_delta', -1);
      } else if (event.code === 'Space') {
        const el = document.activeElement as HTMLElement | null;
        if (el?.tagName?.toLowerCase() === 'button') return;
        event.preventDefault();
        dispatchActiveCommand('play_pause');
      } else if (event.code === 'KeyL') {
        event.preventDefault();
        dispatchActiveCommand('like');
      } else if (event.code === 'KeyG') {
        event.preventDefault();
        dispatchActiveCommand('pin');
      } else if (event.code === 'KeyM') {
        event.preventDefault();
        dispatchActiveCommand('mute');
      } else if (event.code === 'KeyP') {
        event.preventDefault();
        dispatchActiveCommand('product');
      }
    };
    const onWheel = (event: WheelEvent) => {
      if (isBlockedByOverlayOrInput()) return;
      const now = Date.now();
      if (now < wheelLockUntilRef.current) {
        event.preventDefault();
        return;
      }
      if (now - lastWheelEventAtRef.current > 165) {
        wheelAccumRef.current = 0;
      }
      lastWheelEventAtRef.current = now;
      wheelAccumRef.current += event.deltaY * (event.deltaMode ? 32 : 1);
      if (Math.abs(wheelAccumRef.current) > 44) {
        event.preventDefault();
        const dir = wheelAccumRef.current > 0 ? 1 : -1;
        wheelAccumRef.current = 0;
        wheelLockUntilRef.current = now + 540;
        navigateToIndex(activeIndex + dir);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('wheel', onWheel);
    };
  }, [isScreenFocused, searchOpen, activeIndex, navigateToIndex, dispatchActiveCommand]);

  const handleWebScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (Platform.OS !== 'web' || containerSize.height <= 0) return;
      if (Date.now() < programmaticScrollUntilRef.current) return;
      const y = e.nativeEvent.contentOffset.y;
      const idx = Math.round(y / containerSize.height);
      const target = visibleVideos[idx];
      if (target && target.id !== activeVideoId) {
        setSelectedVideoId(target.id);
        setLastActiveVideoId(target.id);
      }
    },
    [containerSize.height, visibleVideos, activeVideoId, setLastActiveVideoId]
  );

  const totalCartQty = cartItems.reduce((s, i) => s + i.quantity, 0);

  // Next 2 videos for Desktop Right Queue
  const nextUpVideos = useMemo(() => {
    if (visibleVideos.length <= 1) return [];
    const out: VideoCard[] = [];
    for (let offset = 1; offset <= Math.min(2, visibleVideos.length - 1); offset++) {
      const idx = (activeIndex + offset) % visibleVideos.length;
      const item = visibleVideos[idx];
      if (item && item.id !== activeVideo?.id && !out.some((x) => x.id === item.id)) {
        out.push(item);
      }
    }
    return out;
  }, [visibleVideos, activeIndex, activeVideo?.id]);

  // Vietnamese diacritic-insensitive multi-token search across Pulse videos & products
  const searchMatches = useMemo(() => {
    const q = normalizeVietnameseText(searchQuery).trim();
    const tokens = q ? q.split(' ').filter(Boolean) : [];
    return pulseFeedVideos.filter((vid) => {
      if (tokens.length === 0) return true;
      const clip = getPulseClipByVideoId(vid.id);
      const prod = catalogProducts.find((p) => vid.product_ids.includes(p.id));
      const haystack = normalizeVietnameseText(
        `${clip?.hook ?? ''} ${clip?.shortTitle ?? ''} ${vid.caption ?? ''} ${prod?.name ?? ''}`
      );
      return tokens.every((tok) => haystack.includes(tok));
    });
  }, [searchQuery, pulseFeedVideos, catalogProducts]);

  const activeNotice =
    resumeResolution.hiddenVideoNotice && resumeResolution.hiddenVideoNotice !== dismissedNotice
      ? resumeResolution.hiddenVideoNotice
      : null;

  return (
    <View style={styles.container} onLayout={handleLayout}>
      {isScreenFocused && <StatusBar style="light" />}

      {/* Subtle Ambient Poster-Tint Charcoal Glow on Desktop (never duplicates video!) */}
      {isWideDesktop && activePulseClip && (
        <View
          pointerEvents="none"
          style={[
            styles.ambientGlow,
            { backgroundColor: activePulseClip.tint },
          ]}
        />
      )}

      {activeNotice ? (
        <View style={[styles.noticeBanner, { top: Math.max(insets.top, 10) + 58 }]}>
          <Ionicons name="information-circle-outline" size={16} color="#FDE68A" />
          <Text style={styles.noticeText}>{activeNotice}</Text>
          <TouchableOpacity
            onPress={() => setDismissedNotice(activeNotice)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Đóng thông báo video"
          >
            <Ionicons name="close" size={16} color="#E2E8F0" />
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={isWideDesktop ? styles.desktopShell : styles.mobileShell}>
        {/* DESKTOP LEFT NAVIGATION RAIL (>= 900px) */}
        {isWideDesktop && (
          <View style={styles.leftRail}>
            <TouchableOpacity
              onPress={() => router.push('/(tabs)')}
              style={styles.brandRow}
              accessibilityRole="button"
              accessibilityLabel="SmartShop AI — Về Cửa hàng"
            >
              <View style={styles.pulseLogoBars}>
                <View style={[styles.pulseLogoBar, { height: 12 }]} />
                <View style={[styles.pulseLogoBar, { height: 22 }]} />
                <View style={[styles.pulseLogoBar, { height: 16 }]} />
              </View>
              <Text style={styles.brandText}>SmartShop</Text>
              <Text style={styles.brandAi}>AI</Text>
            </TouchableOpacity>

            <View style={styles.leftNavList}>
              <TouchableOpacity
                onPress={() => setSearchOpen(true)}
                style={styles.leftNavBtn}
                accessibilityRole="button"
                accessibilityLabel="Tìm kiếm video và sản phẩm"
              >
                <Ionicons name="search-outline" size={20} color="#BCBCC5" />
                <Text style={styles.leftNavText}>Tìm kiếm</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => handleSwitchFeedTab('for_you')}
                style={[styles.leftNavBtn, feedTab === 'for_you' && styles.leftNavBtnActive]}
                accessibilityRole="button"
                accessibilityLabel="Khám phá video"
              >
                <Ionicons
                  name="play-circle"
                  size={21}
                  color={feedTab === 'for_you' ? PULSE_LIME : '#BCBCC5'}
                />
                <Text
                  style={[
                    styles.leftNavText,
                    feedTab === 'for_you' && { color: PULSE_LIME, fontWeight: '800' },
                  ]}
                >
                  Khám phá
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => router.push('/(tabs)')}
                style={styles.leftNavBtn}
                accessibilityRole="button"
                accessibilityLabel="Về Cửa hàng"
              >
                <Ionicons name="home-outline" size={20} color="#BCBCC5" />
                <Text style={styles.leftNavText}>Cửa hàng</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => handleSwitchFeedTab('liked')}
                style={[styles.leftNavBtn, feedTab === 'liked' && styles.leftNavBtnActive]}
                accessibilityRole="button"
                accessibilityLabel="Video đã thích"
              >
                <Ionicons
                  name={feedTab === 'liked' ? 'heart' : 'heart-outline'}
                  size={20}
                  color={feedTab === 'liked' ? '#FF375E' : '#BCBCC5'}
                />
                <Text
                  style={[
                    styles.leftNavText,
                    feedTab === 'liked' && { color: '#FFFFFF', fontWeight: '800' },
                  ]}
                >
                  Đã thích
                </Text>
                {likedVideoIds.length > 0 && (
                  <View style={styles.navMiniCount}>
                    <Text style={styles.navMiniCountText}>{likedVideoIds.length}</Text>
                  </View>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => router.push('/(tabs)/ai')}
                style={styles.leftNavBtn}
                accessibilityRole="button"
                accessibilityLabel="Trợ lý AI Shopping"
              >
                <Ionicons name="sparkles-outline" size={20} color="#BCBCC5" />
                <Text style={styles.leftNavText}>Trợ lý AI</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => router.push('/(tabs)/cart')}
                style={styles.leftNavBtn}
                accessibilityRole="button"
                accessibilityLabel={`Giỏ hàng (${totalCartQty} sản phẩm)`}
              >
                <Ionicons name="bag-handle-outline" size={20} color="#BCBCC5" />
                <Text style={styles.leftNavText}>Giỏ hàng</Text>
                {totalCartQty > 0 && (
                  <View style={styles.navLimeCount}>
                    <Text style={styles.navLimeCountText}>{totalCartQty}</Text>
                  </View>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => router.push('/(tabs)/account')}
                style={styles.leftNavBtn}
                accessibilityRole="button"
                accessibilityLabel="Tài khoản và mốc đã ghim"
              >
                <Ionicons name="person-outline" size={20} color="#BCBCC5" />
                <Text style={styles.leftNavText}>Cá nhân</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.leftDemoCard}>
              <Text style={styles.leftDemoTag}>
                {isDemoMode ? 'BẢN THỬ · DEMO' : 'REAL API'}
              </Text>
              <Text style={styles.leftDemoNote}>
                Ảnh minh họa AI và phim sản phẩm 3D dùng cho Demo. Không thay thế bằng chứng thực tế.
              </Text>
            </View>
          </View>
        )}

        {/* CENTER FULLSCREEN / 9:16 VERTICAL FEED STAGE */}
        <View style={styles.centerStage}>
          {containerSize.height > 0 && visibleVideos.length === 0 ? (
            <View style={styles.emptyWrap}>
              <EmptyStateView
                icon={feedTab === 'liked' ? 'heart-outline' : 'videocam-off-outline'}
                title={
                  feedTab === 'liked'
                    ? 'Chưa có video nào trong Đã thích'
                    : 'Hiện chưa có video công khai'
                }
                description={
                  feedTab === 'liked'
                    ? 'Chạm hai lần vào video bất kỳ hoặc bấm nút Thích để lưu lại.'
                    : 'Seller đang ẩn hoặc chưa phát hành video trong phiên này.'
                }
                actionLabel={feedTab === 'liked' ? 'Xem Dành cho bạn' : 'Về Trang chủ'}
                onAction={() => {
                  if (feedTab === 'liked') setFeedTab('for_you');
                  else router.push('/(tabs)');
                }}
              />
            </View>
          ) : (
            containerSize.height > 0 && (
              <FlatList
                ref={listRef}
                style={styles.feedList}
                data={visibleVideos}
                keyExtractor={keyExtractor}
                extraData={listExtraData}
                pagingEnabled={Platform.OS !== 'web'}
                snapToInterval={Platform.OS !== 'web' ? containerSize.height : undefined}
                snapToAlignment="start"
                decelerationRate="fast"
                showsVerticalScrollIndicator={false}
                initialScrollIndex={Platform.OS !== 'web' ? initialScrollIdx : undefined}
                getItemLayout={getItemLayout}
                onScroll={Platform.OS === 'web' ? handleWebScroll : undefined}
                scrollEventThrottle={120}
                onScrollToIndexFailed={(info) => {
                  setTimeout(() => {
                    listRef.current?.scrollToIndex({ index: info.index, animated: false });
                  }, 80);
                }}
                windowSize={3}
                maxToRenderPerBatch={1}
                updateCellsBatchingPeriod={60}
                initialNumToRender={1}
                removeClippedSubviews={false}
                onViewableItemsChanged={onViewableItemsChanged}
                viewabilityConfig={VIEWABILITY_CONFIG}
                renderItem={renderItem}
              />
            )
          )}
        </View>

        {/* DESKTOP RIGHT PANEL: Next Up + Pinned Moments + Keyboard Shortcuts (>= 900px) */}
        {isWideDesktop && (
          <ScrollView
            style={styles.rightRail}
            contentContainerStyle={styles.rightRailContent}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.rightHeader}>
              <Text style={styles.rightTitle}>Tiếp theo</Text>
              <View style={styles.rightControls}>
                <TouchableOpacity
                  onPress={() => navigateToIndex(activeIndex - 1)}
                  disabled={activeIndex <= 0}
                  accessibilityRole="button"
                  accessibilityLabel="Video trước"
                  style={[styles.ctrlRoundBtn, activeIndex <= 0 && { opacity: 0.35 }]}
                >
                  <Ionicons name="chevron-up" size={18} color="#FFFFFF" />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => navigateToIndex(activeIndex + 1)}
                  disabled={activeIndex >= visibleVideos.length - 1}
                  accessibilityRole="button"
                  accessibilityLabel="Video kế tiếp"
                  style={[
                    styles.ctrlRoundBtn,
                    activeIndex >= visibleVideos.length - 1 && { opacity: 0.35 },
                  ]}
                >
                  <Ionicons name="chevron-down" size={18} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            </View>

            <View style={{ gap: 10 }}>
              {nextUpVideos.map((vid) => {
                const clip = getPulseClipByVideoId(vid.id);
                const poster = resolvePulsePosterSource(vid.id, isDemoMode);
                const prod = catalogProducts.find((p) => vid.product_ids.includes(p.id));
                return (
                  <TouchableOpacity
                    key={vid.id}
                    onPress={() => jumpToVideoAndTimestamp(vid.id)}
                    style={styles.queuedCard}
                    accessibilityRole="button"
                    accessibilityLabel={`Chuyển sang video ${clip?.hook ?? vid.caption ?? vid.id}`}
                  >
                    {poster ? (
                      <Image source={poster} resizeMode="cover" style={styles.queuedPoster} />
                    ) : (
                      <ProductVisual
                        productId={prod?.id ?? 'prod-01'}
                        categoryId={prod?.category_id ?? 'cat-01'}
                        size={60}
                        borderRadius={10}
                      />
                    )}
                    <View style={{ flex: 1, gap: 3 }}>
                      <Text style={styles.queuedHook} numberOfLines={2}>
                        {clip?.hook ?? vid.caption ?? 'Video sản phẩm'}
                      </Text>
                      <Text style={styles.queuedShort} numberOfLines={1}>
                        {clip?.shortTitle ?? prod?.name ?? ''}
                      </Text>
                      {prod && (
                        <Text style={styles.queuedPrice}>{formatVND(prod.price_amount)}</Text>
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Saved Pinned Moments on Desktop Rail */}
            <View style={styles.rightSection}>
              <View style={styles.rightHeader}>
                <Text style={styles.rightSubTitle}>
                  Mốc đã ghim ({pinnedMoments.length})
                </Text>
                {lastRemovedPin && (
                  <TouchableOpacity onPress={undoRemovePinnedMoment}>
                    <Text style={styles.undoLink}>Hoàn tác</Text>
                  </TouchableOpacity>
                )}
              </View>
              {pinnedMoments.length === 0 ? (
                <Text style={styles.rightHint}>
                  Bấm Ghim (hoặc phím G) khi đang xem để quay lại đúng khoảnh khắc.
                </Text>
              ) : (
                <View style={{ gap: 8 }}>
                  {pinnedMoments.slice(0, 4).map((pin) => (
                    <View key={pin.id} style={styles.pinRowCard}>
                      <TouchableOpacity
                        onPress={() => jumpToVideoAndTimestamp(pin.videoId, pin.timestampSec)}
                        style={styles.pinRowMain}
                        accessibilityRole="button"
                        accessibilityLabel={`Mở mốc ${formatPulseClock(pin.timestampSec)} của ${pin.hook}`}
                      >
                        <View style={styles.pinClockBadge}>
                          <Text style={styles.pinClockText}>
                            {formatPulseClock(pin.timestampSec)}
                          </Text>
                        </View>
                        <Text style={styles.pinHookText} numberOfLines={1}>
                          {pin.hook}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => removePinnedMoment(pin.id)}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel="Xóa mốc đã ghim"
                      >
                        <Ionicons name="close" size={16} color="#8E8F99" />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}
            </View>

            {/* Keyboard Shortcuts Cheat Card */}
            <View style={styles.tipsCard}>
              <View style={styles.tipRow}>
                <Text style={styles.tipLabel}>Chuyển video</Text>
                <Text style={styles.tipKbd}>↑  ↓</Text>
              </View>
              <View style={styles.tipRow}>
                <Text style={styles.tipLabel}>Phát / Dừng</Text>
                <Text style={styles.tipKbd}>Space</Text>
              </View>
              <View style={styles.tipRow}>
                <Text style={styles.tipLabel}>Thả tim / Ghim</Text>
                <Text style={styles.tipKbd}>L  ·  G</Text>
              </View>
              <View style={styles.tipRow}>
                <Text style={styles.tipLabel}>Âm thanh / Sản phẩm</Text>
                <Text style={styles.tipKbd}>M  ·  P</Text>
              </View>
            </View>
          </ScrollView>
        )}
      </View>

      {/* Pulse In-Feed Search Modal (Vietnamese Diacritic-Insensitive) */}
      <Modal
        visible={searchOpen}
        animationType="fade"
        transparent
        onRequestClose={() => setSearchOpen(false)}
      >
        <View style={styles.searchBackdrop}>
          <View style={styles.searchCard}>
            <View style={styles.searchTopRow}>
              <Text style={styles.searchTitle}>Tìm trong video</Text>
              <TouchableOpacity
                onPress={() => setSearchOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Đóng tìm kiếm"
                style={styles.searchCloseBtn}
              >
                <Ionicons name="close" size={19} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
            <View style={styles.searchInputWrap}>
              <Ionicons name="search" size={17} color="#8E8F99" />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Tai nghe, đồng hồ, loa..."
                placeholderTextColor="#8E8F99"
                style={styles.searchInput}
                autoFocus
                accessibilityLabel="Tìm sản phẩm trong video"
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery('')}>
                  <Ionicons name="close-circle" size={18} color="#8E8F99" />
                </TouchableOpacity>
              )}
            </View>
            <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 8 }}>
              {searchMatches.length === 0 ? (
                <Text style={styles.searchEmpty}>Không tìm thấy video phù hợp.</Text>
              ) : (
                searchMatches.map((vid) => {
                  const clip = getPulseClipByVideoId(vid.id);
                  const prod = catalogProducts.find((p) => vid.product_ids.includes(p.id));
                  return (
                    <TouchableOpacity
                      key={vid.id}
                      onPress={() => {
                        setSearchOpen(false);
                        jumpToVideoAndTimestamp(vid.id);
                      }}
                      style={styles.searchResultRow}
                    >
                      <ProductVisual
                        productId={prod?.id ?? 'prod-01'}
                        categoryId={prod?.category_id ?? 'cat-01'}
                        imageUrl={prod?.thumbnail_url}
                        isDemoMode={isDemoMode}
                        size={48}
                        borderRadius={10}
                      />
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={styles.searchResTitle} numberOfLines={1}>
                          {clip?.shortTitle ?? prod?.name ?? vid.caption}
                        </Text>
                        <Text style={styles.searchResSub} numberOfLines={1}>
                          {clip?.hook ?? vid.caption}
                        </Text>
                      </View>
                      {prod && (
                        <Text style={styles.searchResPrice}>{formatVND(prod.price_amount)}</Text>
                      )}
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
            <TouchableOpacity
              onPress={() => {
                setSearchOpen(false);
                router.push('/(tabs)' as Href);
              }}
              style={styles.searchCatalogBtn}
            >
              <Text style={styles.searchCatalogBtnText}>Mở toàn bộ Cửa hàng →</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#08090D',
    position: 'relative',
    overflow: 'hidden',
  },
  ambientGlow: {
    position: 'absolute',
    width: 680,
    height: 680,
    borderRadius: 999,
    alignSelf: 'center',
    top: '12%',
    opacity: 0.24,
  },
  mobileShell: {
    flex: 1,
  },
  desktopShell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'stretch',
    justifyContent: 'center',
    paddingHorizontal: 20,
    gap: 24,
    maxWidth: 1320,
    width: '100%',
    alignSelf: 'center',
  },
  leftRail: {
    width: 216,
    flexGrow: 0,
    flexShrink: 0,
    paddingTop: 28,
    paddingBottom: 22,
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 24,
    paddingHorizontal: 10,
  },
  pulseLogoBars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
    transform: [{ skewX: '-12deg' }],
  },
  pulseLogoBar: {
    width: 4,
    borderRadius: 2,
    backgroundColor: PULSE_LIME,
  },
  brandText: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '900',
    letterSpacing: -0.6,
  },
  brandAi: {
    color: PULSE_LIME,
    fontSize: 12,
    fontWeight: '900',
    marginTop: -8,
  },
  leftNavList: {
    gap: 4,
    flex: 1,
  },
  leftNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    height: 44,
    borderRadius: 12,
  },
  leftNavBtnActive: {
    backgroundColor: 'rgba(209,255,81,0.1)',
  },
  leftNavText: {
    color: '#E3E3E9',
    fontSize: 14.5,
    fontWeight: '600',
    flex: 1,
  },
  navMiniCount: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 99,
  },
  navMiniCountText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  navLimeCount: {
    backgroundColor: PULSE_LIME,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 99,
  },
  navLimeCountText: {
    color: '#101409',
    fontSize: 11,
    fontWeight: '900',
  },
  leftDemoCard: {
    backgroundColor: 'rgba(23,24,31,0.85)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 14,
    padding: 12,
    gap: 6,
  },
  leftDemoTag: {
    color: PULSE_LIME,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1,
  },
  leftDemoNote: {
    color: '#9A9BA5',
    fontSize: 11.5,
    lineHeight: 16,
  },
  centerStage: {
    flex: 1,
    minWidth: 0,
    width: '100%',
    height: '100%',
    overflow: 'hidden',
  },
  feedList: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  rightRail: {
    width: 316,
    flexGrow: 0,
    flexShrink: 0,
  },
  rightRailContent: {
    paddingTop: 28,
    paddingBottom: 24,
    gap: 18,
  },
  rightHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rightTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  rightControls: {
    flexDirection: 'row',
    gap: 8,
  },
  ctrlRoundBtn: {
    width: 38,
    height: 38,
    borderRadius: 99,
    backgroundColor: '#17181F',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  queuedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(23,24,31,0.86)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 16,
    padding: 10,
  },
  queuedPoster: {
    width: 58,
    height: 86,
    borderRadius: 10,
    backgroundColor: '#1F2029',
  },
  queuedHook: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  queuedShort: {
    color: '#BCBCC5',
    fontSize: 12,
  },
  queuedPrice: {
    color: PULSE_LIME,
    fontSize: 13,
    fontWeight: '800',
    marginTop: 2,
  },
  rightSection: {
    backgroundColor: 'rgba(23,24,31,0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  rightSubTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  undoLink: {
    color: PULSE_LIME,
    fontSize: 12,
    fontWeight: '700',
  },
  rightHint: {
    color: '#9A9BA5',
    fontSize: 12,
    lineHeight: 17,
  },
  pinRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  pinRowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pinClockBadge: {
    backgroundColor: 'rgba(209,255,81,0.16)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  pinClockText: {
    color: PULSE_LIME,
    fontSize: 11,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  pinHookText: {
    flex: 1,
    color: '#E3E3E9',
    fontSize: 12.5,
    fontWeight: '600',
  },
  tipsCard: {
    backgroundColor: 'rgba(23,24,31,0.68)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  tipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tipLabel: {
    color: '#9A9BA5',
    fontSize: 12,
  },
  tipKbd: {
    color: '#E3E3E9',
    fontSize: 11,
    fontWeight: '700',
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 6,
  },
  emptyWrap: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
    maxWidth: 460,
    width: '100%',
    alignSelf: 'center',
  },
  noticeBanner: {
    position: 'absolute',
    left: 16,
    right: 16,
    maxWidth: 440,
    alignSelf: 'center',
    zIndex: 25,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(23,24,31,0.94)',
    borderWidth: 1,
    borderColor: 'rgba(209,255,81,0.4)',
    borderRadius: Radius.lg,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  noticeText: {
    flex: 1,
    color: '#F8FAFC',
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
  },
  searchBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    padding: 20,
  },
  searchCard: {
    backgroundColor: '#17181F',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    padding: 18,
    gap: 12,
    maxWidth: 460,
    width: '100%',
    alignSelf: 'center',
  },
  searchTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  searchTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
  },
  searchCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 99,
    backgroundColor: '#2B2D36',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#23242D',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 14,
  },
  searchEmpty: {
    color: '#9A9BA5',
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 20,
  },
  searchResultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#22232C',
    padding: 10,
    borderRadius: 12,
  },
  searchResTitle: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  searchResSub: {
    color: '#BCBCC5',
    fontSize: 12,
  },
  searchResPrice: {
    color: PULSE_LIME,
    fontSize: 13,
    fontWeight: '800',
  },
  searchCatalogBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#262832',
    borderRadius: 12,
    height: 44,
    marginTop: 2,
  },
  searchCatalogBtnText: {
    color: Palette.white,
    fontSize: 13,
    fontWeight: '700',
  },
});
