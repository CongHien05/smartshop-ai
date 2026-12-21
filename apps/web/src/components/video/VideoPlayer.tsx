'use client';

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { formatTimestampMmSs, type VideoEvidenceMarker } from '@/lib/v3-fixtures';
import { shouldIgnoreVideoHotkeyTarget } from '@/lib/commerce-store';
import { formatPulseClock } from '@/lib/pulse/pulse-media';

export interface VideoPlayerExternalCommand {
  type: 'toggle-play' | 'toggle-mute' | 'seek-delta' | 'seek-abs';
  value?: number;
  nonce: number;
}

interface VideoPlayerProps {
  src: string;
  poster?: string;
  posterAlt?: string;
  isVertical916?: boolean;
  isActive: boolean;
  isModalOpen?: boolean;
  muted?: boolean;
  onMutedChange?: (muted: boolean) => void;
  seekRequest?: { seconds: number; nonce: number } | null;
  externalCommand?: VideoPlayerExternalCommand | null;
  markers?: VideoEvidenceMarker[];
  pinnedTimestampsSec?: number[];
  onSelectMarker?: (marker: VideoEvidenceMarker) => void;
  onSelectPinTime?: (sec: number) => void;
  onDoubleTapLike?: (coords: { x: number; y: number }) => void;
  onEnded?: () => void;
  onPlay?: () => void;
  onPause?: () => void;
  onPlayingChange?: (playing: boolean) => void;
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  pulseMode?: boolean;
  enableInternalHotkeys?: boolean;
  className?: string;
}

export default function VideoPlayer({
  src,
  poster,
  posterAlt = '',
  isVertical916 = true,
  isActive,
  isModalOpen = false,
  muted: controlledMuted,
  onMutedChange,
  seekRequest,
  externalCommand,
  markers = [],
  pinnedTimestampsSec = [],
  onSelectMarker,
  onSelectPinTime,
  onDoubleTapLike,
  onEnded,
  onPlay,
  onPause,
  onPlayingChange,
  onTimeUpdate,
  pulseMode = false,
  enableInternalHotkeys = true,
  className = '',
}: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [internalMuted, setInternalMuted] = useState(true);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [loading, setLoading] = useState(true);
  const [firstFrameReady, setFirstFrameReady] = useState(false);
  const [error, setError] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const hideControlsTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const singleTapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const appliedSeekNonceRef = useRef<number>(-1);
  const appliedCmdNonceRef = useRef<number>(-1);
  const [userPaused, setUserPaused] = useState(false);

  const muted = controlledMuted !== undefined ? controlledMuted : internalMuted;

  const setMutedBoth = useCallback(
    (next: boolean) => {
      if (controlledMuted === undefined) {
        setInternalMuted(next);
      }
      onMutedChange?.(next);
    },
    [controlledMuted, onMutedChange]
  );

  // Sync video.muted imperatively
  useEffect(() => {
    const video = videoRef.current;
    if (video) {
      video.muted = muted;
    }
  }, [muted]);

  // Reset per-source transient flags safely when src changes
  useEffect(() => {
    const t = setTimeout(() => {
      setError(false);
      setFirstFrameReady(false);
      setLoading(true);
      setUserPaused(false);
    }, 0);
    return () => clearTimeout(t);
  }, [src]);

  // Auto-play / pause based on visibility, modal state, and browser tab visibility
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (isActive && !isModalOpen && !userPaused && document.visibilityState === 'visible') {
      video.muted = muted;
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err: unknown) => {
          if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') {
            return;
          }
          // Autoplay denied with sound — fall back to muted autoplay cleanly
          video.muted = true;
          setMutedBoth(true);
          video.play().catch(() => {
            setPlaying(false);
            onPlayingChange?.(false);
          });
        });
      }
    } else {
      video.pause();
    }
  }, [isActive, isModalOpen, userPaused, muted, setMutedBoth, onPlayingChange]);

  // Immediately pause audio/video when tab is hidden
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState !== 'visible') {
        videoRef.current?.pause();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const handlePlay = useCallback(() => {
    setPlaying(true);
    setFirstFrameReady(true);
    setLoading(false);
    onPlay?.();
    onPlayingChange?.(true);
  }, [onPlay, onPlayingChange]);

  const handlePause = useCallback(() => {
    setPlaying(false);
    onPause?.();
    onPlayingChange?.(false);
  }, [onPause, onPlayingChange]);

  const handleTimeUpdate = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    setProgress(video.currentTime);
    onTimeUpdate?.(video.currentTime, video.duration || 0);
  }, [onTimeUpdate]);

  const applySeek = useCallback((seconds: number) => {
    const video = videoRef.current;
    if (!video) return;
    const maxDur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : seconds;
    const target = Math.max(0, Math.min(seconds, Math.max(0, maxDur - 0.05)));
    video.currentTime = target;
    setProgress(target);
  }, []);

  const handleLoadedMetadata = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (Number.isFinite(video.duration) && video.duration > 0) {
      setDuration(video.duration);
    }
    setLoading(false);
    if (seekRequest && appliedSeekNonceRef.current !== seekRequest.nonce) {
      appliedSeekNonceRef.current = seekRequest.nonce;
      applySeek(seekRequest.seconds);
    }
  }, [seekRequest, applySeek]);

  const handleLoadedData = useCallback(() => {
    setFirstFrameReady(true);
    setLoading(false);
  }, []);

  // Apply external seek requests immediately when metadata is ready
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !seekRequest) return;
    if (appliedSeekNonceRef.current === seekRequest.nonce) return;
    if (video.readyState >= 1) {
      appliedSeekNonceRef.current = seekRequest.nonce;
      applySeek(seekRequest.seconds);
      if (isActive && !isModalOpen && document.visibilityState === 'visible') {
        video.play().catch(() => {});
      }
    }
  }, [seekRequest, applySeek, isActive, isModalOpen]);

  const handleProgress = useCallback(() => {
    const video = videoRef.current;
    if (!video || video.buffered.length === 0) return;
    setBuffered(video.buffered.end(video.buffered.length - 1));
  }, []);

  const handleEnded = useCallback(() => {
    const video = videoRef.current;
    if (video && isActive) {
      video.currentTime = 0;
      video.play().catch(() => {});
    }
    onEnded?.();
  }, [isActive, onEnded]);

  const handleError = useCallback(() => {
    setError(true);
    setLoading(false);
  }, []);

  const handleWaiting = useCallback(() => setLoading(true), []);
  const handleCanPlay = useCallback(() => {
    setLoading(false);
    setFirstFrameReady(true);
  }, []);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;

    if (!video.paused) {
      video.pause();
      setUserPaused(true);
    } else {
      setUserPaused(false);
      video.play().catch(() => {});
    }

    setShowControls(true);
    if (hideControlsTimer.current) clearTimeout(hideControlsTimer.current);
    hideControlsTimer.current = setTimeout(() => setShowControls(false), 2600);
  }, []);

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    const nextMuted = !muted;
    if (video) video.muted = nextMuted;
    setMutedBoth(nextMuted);
  }, [muted, setMutedBoth]);

  // Execute parent external commands (keyboard shortcuts from VideoFeed)
  useEffect(() => {
    if (!externalCommand || !isActive) return;
    if (appliedCmdNonceRef.current === externalCommand.nonce) return;
    appliedCmdNonceRef.current = externalCommand.nonce;
    const cmd = externalCommand;

    queueMicrotask(() => {
      const video = videoRef.current;
      if (!video) return;

      switch (cmd.type) {
        case 'toggle-play':
          togglePlay();
          break;
        case 'toggle-mute':
          toggleMute();
          break;
        case 'seek-delta': {
          const delta = cmd.value ?? 0;
          const maxDur =
            Number.isFinite(video.duration) && video.duration > 0 ? video.duration : Infinity;
          const next = Math.max(0, Math.min(maxDur, video.currentTime + delta));
          video.currentTime = next;
          setProgress(next);
          break;
        }
        case 'seek-abs':
          if (typeof cmd.value === 'number') {
            applySeek(cmd.value);
          }
          break;
      }
    });
  }, [externalCommand, isActive, togglePlay, toggleMute, applySeek]);

  // Single-tap (play/pause) vs Double-tap (Heart burst like without pausing!)
  const handleStageClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const stage = stageRef.current;
      const rect = stage ? stage.getBoundingClientRect() : e.currentTarget.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      const relY = e.clientY - rect.top;
      const now = Date.now();

      if (!onDoubleTapLike) {
        togglePlay();
        return;
      }

      const prev = lastTapRef.current;
      const dist = prev ? Math.hypot(relX - prev.x, relY - prev.y) : Infinity;

      if (prev && now - prev.time < 265 && dist < 64) {
        if (singleTapTimer.current) {
          clearTimeout(singleTapTimer.current);
          singleTapTimer.current = null;
        }
        lastTapRef.current = null;
        onDoubleTapLike({ x: relX, y: relY });
        return;
      }

      lastTapRef.current = { time: now, x: relX, y: relY };
      if (singleTapTimer.current) clearTimeout(singleTapTimer.current);
      singleTapTimer.current = setTimeout(() => {
        singleTapTimer.current = null;
        lastTapRef.current = null;
        togglePlay();
      }, 265);
    },
    [onDoubleTapLike, togglePlay]
  );

  // Seek via click on scrubber bar
  const handleSeek = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const video = videoRef.current;
      if (!video || !duration) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
      const ratio = x / rect.width;
      const target = ratio * duration;
      video.currentTime = target;
      setProgress(target);
      onTimeUpdate?.(target, duration);
    },
    [duration, onTimeUpdate]
  );

  const handleInteraction = useCallback(() => {
    setShowControls(true);
    if (hideControlsTimer.current) clearTimeout(hideControlsTimer.current);
    if (playing) {
      hideControlsTimer.current = setTimeout(() => setShowControls(false), 2600);
    }
  }, [playing]);

  // Internal hotkeys (disabled when VideoFeed orchestrates hotkeys centrally)
  useEffect(() => {
    if (!isActive || !enableInternalHotkeys) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const dialogPresent = Boolean(isModalOpen || document.querySelector('[role="dialog"]'));
      if (shouldIgnoreVideoHotkeyTarget(target, dialogPresent)) return;

      switch (e.key) {
        case ' ':
        case 'k':
        case 'K':
          e.preventDefault();
          togglePlay();
          break;
        case 'm':
        case 'M':
          e.preventDefault();
          toggleMute();
          break;
        case 'ArrowLeft':
          e.preventDefault();
          if (videoRef.current) videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 5);
          break;
        case 'ArrowRight':
          e.preventDefault();
          if (videoRef.current) {
            const maxDur = videoRef.current.duration || Infinity;
            videoRef.current.currentTime = Math.min(maxDur, videoRef.current.currentTime + 5);
          }
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isActive, enableInternalHotkeys, isModalOpen, togglePlay, toggleMute]);

  useEffect(() => {
    return () => {
      if (hideControlsTimer.current) clearTimeout(hideControlsTimer.current);
      if (singleTapTimer.current) clearTimeout(singleTapTimer.current);
    };
  }, []);

  if (error) {
    return (
      <div className={`relative flex items-center justify-center bg-[#08090D] ${className}`}>
        <div className="text-center text-white px-6">
          <svg className="w-11 h-11 mx-auto mb-3 text-white/40" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
          </svg>
          <p className="text-sm font-semibold">Không thể phát video</p>
          <p className="text-xs text-white/55 mt-1">Luồng phát tạm thời không khả dụng</p>
          <button
            type="button"
            onClick={() => {
              setError(false);
              setLoading(true);
              videoRef.current?.load();
            }}
            className="mt-3 px-4 py-1.5 text-xs font-bold bg-[#D1FF51] text-[#101409] hover:opacity-90 rounded-full transition"
          >
            Thử lại
          </button>
        </div>
      </div>
    );
  }

  const objectFitClass = isVertical916 ? 'object-cover' : 'object-contain bg-[#08090D]';
  const pctPlayed = duration > 0 ? Math.min(100, (progress / duration) * 100) : 0;
  const pctBuffered = duration > 0 ? Math.min(100, (buffered / duration) * 100) : 0;

  return (
    <div
      ref={stageRef}
      className={`relative bg-[#08090D] overflow-hidden select-none ${className}`}
      onClick={handleStageClick}
      onMouseMove={handleInteraction}
      onTouchStart={handleInteraction}
    >
      {/* Crisp poster shown immediately until first video frame paints (no black flash!) */}
      {poster && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={poster}
          alt={posterAlt}
          className={`absolute inset-0 w-full h-full ${objectFitClass} transition-opacity duration-200 pointer-events-none ${
            firstFrameReady ? 'opacity-0' : 'opacity-100'
          }`}
        />
      )}

      {/* Video element */}
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        muted={muted}
        playsInline
        preload={isActive ? 'auto' : 'metadata'}
        className={`absolute inset-0 w-full h-full ${objectFitClass}`}
        onPlay={handlePlay}
        onPause={handlePause}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onLoadedData={handleLoadedData}
        onProgress={handleProgress}
        onEnded={handleEnded}
        onError={handleError}
        onWaiting={handleWaiting}
        onCanPlay={handleCanPlay}
      />

      {/* Loading spinner (only when active & waiting past initial poster) */}
      {loading && isActive && !firstFrameReady && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/15 z-10 pointer-events-none">
          <div className="w-9 h-9 border-2 border-white/25 border-t-[#D1FF51] rounded-full animate-spin" />
        </div>
      )}

      {/* Center Play Indicator when user explicitly paused */}
      {!playing && !loading && userPaused && (
        <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
          <div className="w-16 h-16 rounded-full bg-black/50 backdrop-blur-md border border-white/20 flex items-center justify-center shadow-2xl">
            <svg className="w-7 h-7 text-white ml-1" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M8 5v14l11-7L8 5z" />
            </svg>
          </div>
        </div>
      )}

      {/* Scrubber Bar */}
      {pulseMode ? (
        <div
          className="absolute inset-x-3 bottom-[62px] lg:bottom-2.5 z-30 flex items-center gap-2.5"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="text-[10.5px] font-mono tabular-nums text-white/85 drop-shadow">
            {formatPulseClock(progress)}
          </span>
          <div
            role="slider"
            aria-label="Thanh tiến trình video"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(progress)}
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation();
              handleSeek(e);
            }}
            className="relative flex-1 h-5 flex items-center cursor-pointer group"
          >
            <div className="w-full h-[3px] group-hover:h-[5px] rounded-full bg-white/25 overflow-hidden transition-all">
              <div
                className="h-full bg-white/35 transition-all"
                style={{ width: `${pctBuffered}%` }}
              />
            </div>
            <div
              className="absolute left-0 h-[3px] group-hover:h-[5px] rounded-full bg-white transition-all pointer-events-none"
              style={{ width: `${pctPlayed}%` }}
            />
            {/* User Pinned Moment Ticks (#D1FF51 Acid Lime!) */}
            {duration > 0 &&
              pinnedTimestampsSec.map((sec, i) => {
                const pct = Math.min(98, Math.max(2, (sec / duration) * 100));
                return (
                  <button
                    key={`pin-${sec}-${i}`}
                    type="button"
                    title={`Mốc đã ghim ${formatPulseClock(sec)}`}
                    aria-label={`Tua tới mốc đã ghim ${formatPulseClock(sec)}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      applySeek(sec);
                      onSelectPinTime?.(sec);
                    }}
                    style={{ left: `${pct}%` }}
                    className="absolute -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[#D1FF51] ring-2 ring-[#08090D] hover:scale-125 transition-transform z-10"
                  />
                );
              })}
            {/* Evidence Markers */}
            {duration > 0 &&
              markers.map((m) => {
                const pct = Math.min(98, Math.max(2, (m.timestampSeconds / duration) * 100));
                return (
                  <button
                    key={m.id}
                    type="button"
                    title={`${formatTimestampMmSs(m.timestampSeconds)} — ${m.title}`}
                    aria-label={`Mốc ${formatTimestampMmSs(m.timestampSeconds)}: ${m.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      applySeek(m.timestampSeconds);
                      onSelectMarker?.(m);
                    }}
                    style={{ left: `${pct}%` }}
                    className="absolute -translate-x-1/2 w-2 h-2 rounded-full bg-amber-300 ring-1 ring-black/80 hover:scale-150 transition-transform"
                  />
                );
              })}
          </div>
          <span className="text-[10.5px] font-mono tabular-nums text-white/65 drop-shadow">
            {formatPulseClock(duration)}
          </span>
        </div>
      ) : (
        /* Classic Detail Page Controls (preserved for VideoDetailWorkspace) */
        <div
          className={`absolute inset-x-0 bottom-0 z-20 transition-opacity duration-200 ${
            showControls || !playing ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <div
            className="relative h-2 w-full cursor-pointer group"
            onClick={(e) => {
              e.stopPropagation();
              handleSeek(e);
            }}
          >
            <div
              className="absolute bottom-0 left-0 h-1 bg-white/20 transition-all"
              style={{ width: `${pctBuffered}%` }}
            />
            <div
              className="absolute bottom-0 left-0 h-1 bg-[#D1FF51] transition-all group-hover:h-1.5"
              style={{ width: `${pctPlayed}%` }}
            />
            {duration > 0 &&
              markers.map((m) => {
                const pct = Math.min(98, Math.max(2, (m.timestampSeconds / duration) * 100));
                return (
                  <button
                    key={m.id}
                    type="button"
                    title={`${formatTimestampMmSs(m.timestampSeconds)} — ${m.title}`}
                    aria-label={`Mốc ${formatTimestampMmSs(m.timestampSeconds)}: ${m.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      applySeek(m.timestampSeconds);
                      onSelectMarker?.(m);
                    }}
                    style={{ left: `${pct}%` }}
                    className="absolute bottom-0 -translate-x-1/2 translate-y-1/4 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-black/70 hover:scale-150 transition-transform z-10"
                  />
                );
              })}
          </div>

          <div className="flex items-center gap-3 px-4 py-3 bg-gradient-to-t from-black/70 to-transparent">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                togglePlay();
              }}
              className="text-white hover:text-white/80 transition"
              aria-label={playing ? 'Tạm dừng' : 'Phát'}
            >
              {playing ? (
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M8 5v14l11-7L8 5z" />
                </svg>
              )}
            </button>

            <span className="text-xs text-white/80 font-mono tabular-nums min-w-[78px]">
              {formatPulseClock(progress)} / {formatPulseClock(duration)}
            </span>

            <div className="flex-1" />

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleMute();
              }}
              className="text-white hover:text-white/80 transition"
              aria-label={muted ? 'Bật âm thanh' : 'Tắt tiếng'}
            >
              {muted ? (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                </svg>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
