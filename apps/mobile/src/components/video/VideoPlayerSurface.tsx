import React, { useEffect, useRef, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  type GestureResponderEvent,
} from 'react-native';
import { useEvent, useEventListener } from 'expo';
import { useVideoPlayer, VideoView, type VideoPlayer, type VideoSource } from 'expo-video';
import type { VideoCard } from '@/lib/types';
import {
  BUNDLED_FALLBACK_MANIFEST,
  resolveMediaManifest,
  resolveVideoContentFit,
} from '@/lib/video/media-manifest';
import {
  resolvePulseLocalVideoSource,
  resolvePulsePosterSource,
} from '@/lib/pulse/pulse-media';
import { isRealModeConfigured } from '@/lib/api/client';
import {
  computeRetryBackoffMs,
  createVideoDiagnosticEvent,
  shouldAutoRetryErrorCategory,
  shouldFallbackToBundledDemo,
  type VideoDiagnosticEvent,
} from '@/lib/video/diagnostics';
import {
  canCoordinatorPlay,
  type PlayerLifecycleState,
  type SeekRequest,
} from '@/lib/video/playback-coordinator';

function applyMuted(p: VideoPlayer, val: boolean) {
  p.muted = val;
}

function applySeek(p: VideoPlayer, sec: number) {
  p.currentTime = sec;
}

// Bundled CC0 technical fallback MP4 (1.1MB fastStart H.264/AAC) used strictly in Demo Mode.
const BUNDLED_DEMO_FALLBACK: VideoSource = require('../../../assets/videos/demo-cc0-fallback.mp4');

export interface VideoSurfaceSnapshot {
  lifecycleState: PlayerLifecycleState;
  isPlaying: boolean;
  firstFrameRendered: boolean;
  usingFallback: boolean;
  retryCount: number;
  ttffMs: number | null;
  diagnostic: VideoDiagnosticEvent | null;
}

interface VideoPlayerSurfaceProps {
  video: VideoCard;
  isActive: boolean;
  isScreenFocused: boolean;
  appStateActive: boolean;
  anyModalOpen: boolean;
  userPaused: boolean;
  isScrubbing: boolean;
  muted: boolean;
  videoId: string;
  getSavedPosition: (videoId: string) => number;
  seekRequest: SeekRequest | null;
  manualRetryNonce: number;
  onPressTogglePlay: () => void;
  onDoubleTapLike?: (x: number, y: number) => void;
  onFirstFrameReady: (videoId: string, ttffMs: number) => void;
  onTimeUpdate: (videoId: string, currentSec: number, durationSec: number) => void;
  onPlayToEnd: (videoId: string) => void;
  onSnapshotChange: (snapshot: VideoSurfaceSnapshot) => void;
}

export default function VideoPlayerSurface({
  video,
  isActive,
  isScreenFocused,
  appStateActive,
  anyModalOpen,
  userPaused,
  isScrubbing,
  muted,
  videoId,
  getSavedPosition,
  seekRequest,
  manualRetryNonce,
  onPressTogglePlay,
  onDoubleTapLike,
  onFirstFrameReady,
  onTimeUpdate,
  onPlayToEnd,
  onSnapshotChange,
}: VideoPlayerSurfaceProps) {
  const isDemoMode = !isRealModeConfigured();
  const manifest = resolveMediaManifest(video);
  const contentFit = resolveVideoContentFit(manifest.aspectRatio);
  const pulseLocalSource = resolvePulseLocalVideoSource(video.id, isDemoMode);
  const posterSource = resolvePulsePosterSource(video.id, isDemoMode);
  const initialSource: VideoSource = pulseLocalSource ?? video.playback_url;

  const [usingFallback, setUsingFallback] = useState(false);
  const [firstFrameRendered, setFirstFrameRendered] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [ttffMs, setTtffMs] = useState<number | null>(null);
  const [diagnostic, setDiagnostic] = useState<VideoDiagnosticEvent | null>(null);

  const mountedRef = useRef(true);
  const generationRef = useRef(1);
  const loadStartedAtRef = useRef(0);
  const autoRetryCountRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeSourceRef = useRef<VideoSource>(initialSource);
  const appliedSeekIdRef = useRef<string>('');
  const pendingSeekRef = useRef<SeekRequest | null>(null);
  const pendingRestoreSecRef = useRef<number | null>(null);
  const restoredPositionRef = useRef(false);
  const isActiveRef = useRef(isActive);
  const lastManualRetryNonceRef = useRef(manualRetryNonce);
  const lastTapRef = useRef<{ x: number; y: number; when: number } | null>(null);
  const singleTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const initialDurationSec =
    video.duration_ms && video.duration_ms > 0 ? video.duration_ms / 1000 : 10;

  const player = useVideoPlayer(initialSource, (p) => {
    p.loop = true;
    p.muted = !isActive || muted;
    p.timeUpdateEventInterval = 0.25;
  });

  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const { status } = useEvent(player, 'statusChange', {
    status: player.status,
    error: undefined,
  });

  const lifecycleState: PlayerLifecycleState =
    status === 'error'
      ? 'error'
      : status === 'loading' || status === 'idle'
        ? isActive && firstFrameRendered
          ? 'buffering'
          : 'loading'
        : isPlaying
          ? 'playing'
          : firstFrameRendered
            ? 'paused'
            : 'ready';

  const canPlayNow = canCoordinatorPlay({
    isActiveLease: isActive,
    isScreenFocused,
    appStateActive,
    anyModalOpen,
    userPaused,
    isScrubbing,
    state: lifecycleState,
  });

  const canPlayRef = useRef(canPlayNow);
  const usingFallbackRef = useRef(usingFallback);
  const onSnapshotRef = useRef(onSnapshotChange);

  useEffect(() => {
    canPlayRef.current = canPlayNow;
  }, [canPlayNow]);

  useEffect(() => {
    isActiveRef.current = isActive;
  }, [isActive]);

  useEffect(() => {
    // Capture saved resume position synchronously on mount/video change before any 0.0s timeUpdate tick arrives
    const saved = getSavedPosition(videoId);
    pendingRestoreSecRef.current = saved > 0.2 ? saved : null;
    restoredPositionRef.current = saved <= 0.2;
  }, [videoId, getSavedPosition]);

  useEffect(() => {
    usingFallbackRef.current = usingFallback;
  }, [usingFallback]);

  useEffect(() => {
    onSnapshotRef.current = onSnapshotChange;
  }, [onSnapshotChange]);

  useEffect(() => {
    onSnapshotRef.current({
      lifecycleState,
      isPlaying,
      firstFrameRendered,
      usingFallback,
      retryCount,
      ttffMs,
      diagnostic,
    });
  }, [lifecycleState, isPlaying, firstFrameRendered, usingFallback, retryCount, ttffMs, diagnostic]);

  useEffect(() => {
    mountedRef.current = true;
    loadStartedAtRef.current = Date.now();
    return () => {
      mountedRef.current = false;
      generationRef.current += 1;
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      if (singleTapTimerRef.current) {
        clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      try {
        // Persist exact final playback position on unmount/blur before pausing
        const finalSec = typeof player.currentTime === 'number' ? player.currentTime : 0;
        const dur = player.duration > 0 ? player.duration : initialDurationSec;
        if (isActiveRef.current && restoredPositionRef.current && finalSec > 0.2) {
          onTimeUpdate(video.id, finalSec, dur);
        }
        player.pause();
      } catch {
        // player may already be released on unmount
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player]);

  const applyPlayGate = () => {
    if (!mountedRef.current) return;
    if (canPlayRef.current) {
      // Avoid firing play() before media is ready or redundantly when already playing
      if (player.status === 'readyToPlay' && !player.playing) {
        try {
          const maybePromise = player.play() as unknown as Promise<void> | undefined;
          if (maybePromise && typeof maybePromise.catch === 'function') {
            maybePromise.catch((err: unknown) => {
              const name = (err as { name?: string })?.name;
              if (name === 'AbortError' && (!mountedRef.current || !canPlayRef.current)) {
                return;
              }
            });
          }
        } catch {
          // Handled via statusChange error listener
        }
      }
    } else if (player.playing) {
      try {
        player.pause();
      } catch {
        // Player may already be released during unmount
      }
    }
  };

  // Prevent preloaded or blurred players from ever staying in playing state (e.g. Web replace() autoplay)
  // Also enforce deferred resume seek right as playback begins (fixes Web HTML5 discarding early seeks before HAVE_METADATA)
  useEventListener(player, 'playingChange', (payload) => {
    if (payload.isPlaying && !canPlayRef.current) {
      player.pause();
      return;
    }
    if (payload.isPlaying && isActiveRef.current && pendingRestoreSecRef.current !== null) {
      const target = pendingRestoreSecRef.current;
      const cur = typeof player.currentTime === 'number' ? player.currentTime : 0;
      if (Math.abs(cur - target) > 0.75) {
        const dur = player.duration > 0 ? player.duration : initialDurationSec;
        const clamped = Math.min(target, Math.max(0, dur - 0.5));
        applySeek(player, clamped);
      } else {
        restoredPositionRef.current = true;
        pendingRestoreSecRef.current = null;
      }
    }
  });

  useEventListener(player, 'statusChange', (payload) => {
    if (!mountedRef.current) return;
    const gen = generationRef.current;

    if (payload.status === 'readyToPlay') {
      autoRetryCountRef.current = 0;
      setDiagnostic(null);

      // Apply pending deferred seek or initial restore position cleanly once ready
      const pending = pendingSeekRef.current;
      if (pending && appliedSeekIdRef.current !== pending.requestId) {
        appliedSeekIdRef.current = pending.requestId;
        pendingSeekRef.current = null;
        pendingRestoreSecRef.current = null;
        restoredPositionRef.current = true;
        applySeek(player, pending.targetSec);
        onTimeUpdate(video.id, pending.targetSec, player.duration > 0 ? player.duration : initialDurationSec);
      } else if (!restoredPositionRef.current) {
        const saved = pendingRestoreSecRef.current ?? getSavedPosition(videoId);
        if (saved > 0.2) {
          const dur = player.duration > 0 ? player.duration : initialDurationSec;
          const clamped = Math.min(saved, Math.max(0, dur - 0.5));
          pendingRestoreSecRef.current = clamped;
          applySeek(player, clamped);
          onTimeUpdate(video.id, clamped, dur);
          // Only mark restored immediately if player actually accepted the seek; otherwise playingChange/timeUpdate will retry cleanly
          const actual = typeof player.currentTime === 'number' ? player.currentTime : 0;
          if (Math.abs(actual - clamped) <= 0.75) {
            restoredPositionRef.current = true;
            pendingRestoreSecRef.current = null;
          }
        } else {
          restoredPositionRef.current = true;
          pendingRestoreSecRef.current = null;
        }
      }

      if (isActive && !firstFrameRendered) {
        const elapsed = Math.max(1, Date.now() - loadStartedAtRef.current);
        setTtffMs((prev) => prev ?? elapsed);
      }
      applyPlayGate();
      return;
    }

    if (payload.status === 'error') {
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      if (singleTapTimerRef.current) {
        clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }

      const diag = createVideoDiagnosticEvent({
        videoId: video.id,
        source: activeSourceRef.current as string | number,
        isDemoPlaceholder: Boolean(video.is_demo_placeholder),
        mediaKind: usingFallbackRef.current ? 'bundled_technical_fallback' : manifest.mediaKind,
        sourceId: usingFallbackRef.current ? BUNDLED_FALLBACK_MANIFEST.sourceId : manifest.sourceId,
        playerState: payload.status,
        errorMessage: payload.error?.message ?? 'Lỗi tải luồng video',
        retryCount: autoRetryCountRef.current,
        platform: Platform.OS,
      });

      if (__DEV__) {
        console.warn('[SmartShop VideoDiagnostic]', JSON.stringify(diag));
      }

      // Bounded automatic retry on transient network/5xx errors
      if (shouldAutoRetryErrorCategory(diag.errorCategory) && autoRetryCountRef.current < 2) {
        const attemptIdx = autoRetryCountRef.current;
        autoRetryCountRef.current += 1;
        setRetryCount((c) => c + 1);
        const delayMs = computeRetryBackoffMs(attemptIdx, { jitterSeed: 0.25 });
        const target = activeSourceRef.current;

        retryTimerRef.current = setTimeout(() => {
          if (!mountedRef.current || generationRef.current !== gen) return;
          void player.replaceAsync(target).then(() => {
            if (mountedRef.current && generationRef.current === gen) {
              applyPlayGate();
            }
          }).catch(() => {
            // Handled cleanly by subsequent statusChange error or manual retry
          });
        }, delayMs);
        return;
      }

      // After bounded retries exhaust, only fallback for explicit Demo placeholders
      const canFallback = shouldFallbackToBundledDemo({
        isDemoPlaceholder: Boolean(video.is_demo_placeholder),
        alreadyUsingFallback: usingFallbackRef.current,
        hasBundledFallback: Boolean(BUNDLED_DEMO_FALLBACK),
      });

      if (canFallback) {
        setUsingFallback(true);
        setFirstFrameRendered(false);
        setRetryCount((c) => c + 1);
        activeSourceRef.current = BUNDLED_DEMO_FALLBACK;
        setDiagnostic(null);
        void player
          .replaceAsync(BUNDLED_DEMO_FALLBACK)
          .then(() => {
            if (mountedRef.current && generationRef.current === gen) {
              applyPlayGate();
            }
          })
          .catch((fallbackErr: unknown) => {
            if (!mountedRef.current || generationRef.current !== gen) return;
            setDiagnostic(
              createVideoDiagnosticEvent({
                videoId: video.id,
                source: BUNDLED_DEMO_FALLBACK as string | number,
                isDemoPlaceholder: Boolean(video.is_demo_placeholder),
                mediaKind: 'bundled_technical_fallback',
                sourceId: BUNDLED_FALLBACK_MANIFEST.sourceId,
                playerState: 'error',
                errorMessage:
                  fallbackErr instanceof Error ? fallbackErr.message : 'Fallback asset load failed',
                retryCount: autoRetryCountRef.current + 1,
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
    if (!mountedRef.current) return;
    if (!isActiveRef.current) return;

    // If a saved resume seek is still pending (e.g. Web HTML5 discarded early seek before metadata), enforce it now and block 0.0s overwrite!
    if (!restoredPositionRef.current) {
      const target = pendingRestoreSecRef.current;
      if (target !== null && target > 0.2) {
        if (Math.abs(payload.currentTime - target) > 0.75) {
          const dur = player.duration > 0 ? player.duration : initialDurationSec;
          const clamped = Math.min(target, Math.max(0, dur - 0.5));
          applySeek(player, clamped);
          return;
        }
      }
      restoredPositionRef.current = true;
      pendingRestoreSecRef.current = null;
    }

    if (isActiveRef.current && payload.currentTime > 0 && !firstFrameRendered) {
      const elapsed = Math.max(1, Date.now() - loadStartedAtRef.current);
      setFirstFrameRendered(true);
      setTtffMs((prev) => prev ?? elapsed);
      onFirstFrameReady(video.id, elapsed);
    }
    const dur = player.duration > 0 ? player.duration : initialDurationSec;
    onTimeUpdate(video.id, payload.currentTime, dur);
  });

  // Ensure initial restore also runs if player became readyToPlay before listener settled
  useEffect(() => {
    if (!mountedRef.current || status !== 'readyToPlay' || restoredPositionRef.current) return;
    const saved = pendingRestoreSecRef.current ?? getSavedPosition(videoId);
    if (saved > 0.2) {
      const dur = player.duration > 0 ? player.duration : initialDurationSec;
      const clamped = Math.min(saved, Math.max(0, dur - 0.5));
      pendingRestoreSecRef.current = clamped;
      applySeek(player, clamped);
      onTimeUpdate(video.id, clamped, dur);
      const actual = typeof player.currentTime === 'number' ? player.currentTime : 0;
      if (Math.abs(actual - clamped) <= 0.75) {
        restoredPositionRef.current = true;
        pendingRestoreSecRef.current = null;
      }
    } else {
      restoredPositionRef.current = true;
      pendingRestoreSecRef.current = null;
    }
    applyPlayGate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, videoId]);

  useEventListener(player, 'playToEnd', () => {
    if (mountedRef.current && isActive) {
      onPlayToEnd(video.id);
    }
  });

  // Enforce single Play Gate whenever focus / active / modal / pause / scrub changes
  useEffect(() => {
    applyPlayGate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canPlayNow, player]);

  // Preloaded videos stay strictly muted until active AND user unmutes
  useEffect(() => {
    applyMuted(player, !isActive || muted);
  }, [isActive, muted, player]);

  // Handle opaque seek requests reliably (including repeat seeks to identical timestamp or t=0)
  useEffect(() => {
    if (!seekRequest || !isActive) return;
    if (appliedSeekIdRef.current === seekRequest.requestId) return;

    if (player.status === 'readyToPlay') {
      appliedSeekIdRef.current = seekRequest.requestId;
      pendingSeekRef.current = null;
      applySeek(player, seekRequest.targetSec);
      const dur = player.duration > 0 ? player.duration : initialDurationSec;
      onTimeUpdate(video.id, seekRequest.targetSec, dur);
      applyPlayGate();
    } else {
      pendingSeekRef.current = seekRequest;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seekRequest, isActive, player]);

  // Handle bounded manual retry requested from UI
  useEffect(() => {
    if (manualRetryNonce === lastManualRetryNonceRef.current) return;
    lastManualRetryNonceRef.current = manualRetryNonce;

    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    generationRef.current += 1;
    const gen = generationRef.current;
    autoRetryCountRef.current = 0;
    loadStartedAtRef.current = Date.now();

    const target: VideoSource =
      !pulseLocalSource && video.is_demo_placeholder && !usingFallbackRef.current
        ? BUNDLED_DEMO_FALLBACK
        : activeSourceRef.current;
    if (target === BUNDLED_DEMO_FALLBACK && !usingFallbackRef.current) {
      void Promise.resolve().then(() => {
        if (mountedRef.current) setUsingFallback(true);
      });
    }
    activeSourceRef.current = target;

    void player
      .replaceAsync(target)
      .then(() => {
        if (mountedRef.current && generationRef.current === gen) {
          applyPlayGate();
        }
      })
      .catch((e: unknown) => {
        if (!mountedRef.current || generationRef.current !== gen) return;
        const msg = e instanceof Error ? e.message : 'Manual retry failed';
        setDiagnostic(
          createVideoDiagnosticEvent({
            videoId: video.id,
            source: target as string | number,
            isDemoPlaceholder: Boolean(video.is_demo_placeholder),
            mediaKind: usingFallbackRef.current ? 'bundled_technical_fallback' : manifest.mediaKind,
            playerState: 'error',
            errorMessage: msg,
            retryCount: retryCount + 1,
            platform: Platform.OS,
          })
        );
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manualRetryNonce]);

  const handleFirstFrame = () => {
    if (!mountedRef.current) return;
    const elapsed = Math.max(1, Date.now() - loadStartedAtRef.current);
    setFirstFrameRendered(true);
    setTtffMs((prev) => prev ?? elapsed);
    if (isActive) {
      onFirstFrameReady(video.id, elapsed);
    }
  };

  const handleSurfacePress = (e: GestureResponderEvent) => {
    if (!onDoubleTapLike) {
      onPressTogglePlay();
      return;
    }
    const { locationX, locationY } = e.nativeEvent;
    const now = Date.now();
    const prev = lastTapRef.current;
    if (
      prev &&
      now - prev.when <= 270 &&
      Math.hypot(locationX - prev.x, locationY - prev.y) < 72
    ) {
      if (singleTapTimerRef.current) {
        clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapRef.current = null;
      onDoubleTapLike(locationX, locationY);
      return;
    }
    lastTapRef.current = { x: locationX, y: locationY, when: now };
    if (singleTapTimerRef.current) {
      clearTimeout(singleTapTimerRef.current);
    }
    singleTapTimerRef.current = setTimeout(() => {
      lastTapRef.current = null;
      singleTapTimerRef.current = null;
      onPressTogglePlay();
    }, 265);
  };

  return (
    <Pressable
      onPress={handleSurfacePress}
      style={styles.playerPressable}
      accessibilityRole="button"
      accessibilityLabel={isPlaying ? 'Tạm dừng video' : 'Phát video'}
    >
      <VideoView
        style={styles.videoView}
        player={player}
        contentFit={contentFit}
        surfaceType={Platform.OS === 'android' ? 'textureView' : undefined}
        useExoShutter={false}
        nativeControls={false}
        playsInline
        onFirstFrameRender={handleFirstFrame}
      />
      {posterSource && !firstFrameRendered && (
        <Image
          source={posterSource}
          resizeMode="cover"
          style={styles.posterCover}
          accessibilityIgnoresInvertColors
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  playerPressable: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  videoView: {
    width: '100%',
    height: '100%',
  },
  posterCover: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
});
