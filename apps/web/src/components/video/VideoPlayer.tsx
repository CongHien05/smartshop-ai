'use client';

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { formatTimestampMmSs, type VideoEvidenceMarker } from '@/lib/v3-fixtures';
import { shouldIgnoreVideoHotkeyTarget } from '@/lib/commerce-store';

interface VideoPlayerProps {
  src: string;
  poster?: string;
  isActive: boolean;
  isModalOpen?: boolean;
  seekRequest?: { seconds: number; nonce: number } | null;
  markers?: VideoEvidenceMarker[];
  onSelectMarker?: (marker: VideoEvidenceMarker) => void;
  onEnded?: () => void;
  onPlay?: () => void;
  onPause?: () => void;
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  className?: string;
}

export default function VideoPlayer({
  src,
  poster,
  isActive,
  isModalOpen = false,
  seekRequest,
  markers = [],
  onSelectMarker,
  onEnded,
  onPlay,
  onPause,
  onTimeUpdate,
  className = '',
}: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const hideControlsTimer = useRef<ReturnType<typeof setTimeout>>(null);
  const [userPaused, setUserPaused] = useState(false);

  // Auto-play / pause based on visibility, modal state, and browser tab visibility (W03)
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (isActive && !isModalOpen && !userPaused && document.visibilityState === 'visible') {
      video.play().catch(() => {
        // Autoplay denied — keep muted and try again
        video.muted = true;
        setMuted(true);
        video.play().catch(() => {
          // Still denied — user must interact
          setPlaying(false);
        });
      });
    } else {
      video.pause();
    }
  }, [isActive, isModalOpen, userPaused]);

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

  // Video event handlers
  const handlePlay = useCallback(() => {
    setPlaying(true);
    onPlay?.();
  }, [onPlay]);

  const handlePause = useCallback(() => {
    setPlaying(false);
    onPause?.();
  }, [onPause]);

  const handleTimeUpdate = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    setProgress(video.currentTime);
    onTimeUpdate?.(video.currentTime, video.duration);
  }, [onTimeUpdate]);

  const handleLoadedMetadata = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    setDuration(video.duration);
    setLoading(false);
    if (seekRequest && seekRequest.seconds > 0 && seekRequest.seconds < video.duration) {
      video.currentTime = seekRequest.seconds;
      setProgress(seekRequest.seconds);
    }
  }, [seekRequest]);

  // Apply external seek requests immediately when video metadata is ready
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !seekRequest) return;
    if (video.readyState >= 1) {
      const target = Math.max(0, Math.min(seekRequest.seconds, video.duration || seekRequest.seconds));
      video.currentTime = target;
      setProgress(target);
      video.play().catch(() => {});
    }
  }, [seekRequest]);

  const handleProgress = useCallback(() => {
    const video = videoRef.current;
    if (!video || video.buffered.length === 0) return;
    setBuffered(video.buffered.end(video.buffered.length - 1));
  }, []);

  const handleEnded = useCallback(() => {
    // Loop: restart
    const video = videoRef.current;
    if (video) {
      video.currentTime = 0;
      video.play().catch(() => {});
    }
    onEnded?.();
  }, [onEnded]);

  const handleError = useCallback(() => {
    setError(true);
    setLoading(false);
  }, []);

  const handleWaiting = useCallback(() => setLoading(true), []);
  const handleCanPlay = useCallback(() => setLoading(false), []);

  // Toggle play/pause
  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;

    if (playing) {
      video.pause();
      setUserPaused(true);
    } else {
      setUserPaused(false);
      video.play().catch(() => {});
    }

    // Show controls briefly
    setShowControls(true);
    if (hideControlsTimer.current) clearTimeout(hideControlsTimer.current);
    hideControlsTimer.current = setTimeout(() => setShowControls(false), 3000);
  }, [playing]);

  // Toggle mute
  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setMuted(video.muted);
  }, []);

  // Seek
  const handleSeek = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const video = videoRef.current;
    if (!video || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const ratio = x / rect.width;
    video.currentTime = ratio * duration;
  }, [duration]);

  // Show/hide controls on interaction
  const handleInteraction = useCallback(() => {
    setShowControls(true);
    if (hideControlsTimer.current) clearTimeout(hideControlsTimer.current);
    if (playing) {
      hideControlsTimer.current = setTimeout(() => setShowControls(false), 3000);
    }
  }, [playing]);

  // Keyboard controls (W03: never hijack Space/Enter on focused buttons, links, inputs, or while dialog open)
  useEffect(() => {
    if (!isActive) return;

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
  }, [isActive, isModalOpen, togglePlay, toggleMute]);

  // Cleanup
  useEffect(() => {
    return () => {
      if (hideControlsTimer.current) clearTimeout(hideControlsTimer.current);
    };
  }, []);

  // Format time mm:ss
  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, '0')}`;
  };

  if (error) {
    return (
      <div className={`relative flex items-center justify-center bg-slate-900 ${className}`}>
        <div className="text-center text-white px-6">
          <svg className="w-12 h-12 mx-auto mb-3 text-white/40" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
          </svg>
          <p className="text-sm font-medium">Không thể phát video</p>
          <p className="text-xs text-white/50 mt-1">Video tạm thời không khả dụng</p>
          <button
            onClick={() => { setError(false); setLoading(true); videoRef.current?.load(); }}
            className="mt-3 px-4 py-1.5 text-xs bg-white/10 hover:bg-white/20 rounded-full transition"
          >
            Thử lại
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative bg-black overflow-hidden ${className}`}
      onClick={togglePlay}
      onMouseMove={handleInteraction}
      onTouchStart={handleInteraction}
    >
      {/* Video element */}
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        muted={muted}
        playsInline
        preload={isActive ? 'auto' : 'none'}
        className="absolute inset-0 w-full h-full object-cover"
        onPlay={handlePlay}
        onPause={handlePause}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onProgress={handleProgress}
        onEnded={handleEnded}
        onError={handleError}
        onWaiting={handleWaiting}
        onCanPlay={handleCanPlay}
      />

      {/* Loading spinner */}
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/20 z-10">
          <div className="w-10 h-10 border-3 border-white/30 border-t-white rounded-full animate-spin" />
        </div>
      )}

      {/* Play/Pause big center icon (shown on tap) */}
      {showControls && !loading && (
        <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
          <div className={`w-16 h-16 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center transition-opacity duration-200 ${playing ? 'opacity-0' : 'opacity-100'}`}>
            <svg className="w-8 h-8 text-white ml-1" fill="currentColor" viewBox="0 0 24 24">
              <path d="M8 5v14l11-7L8 5z" />
            </svg>
          </div>
        </div>
      )}

      {/* Bottom controls overlay */}
      <div className={`absolute inset-x-0 bottom-0 z-20 transition-opacity duration-200 ${showControls || !playing ? 'opacity-100' : 'opacity-0'}`}>
        {/* Progress bar + Interactive Evidence Marker Dots */}
        <div
          className="relative h-2 w-full cursor-pointer group"
          onClick={(e) => { e.stopPropagation(); handleSeek(e); }}
        >
          {/* Buffer bar */}
          <div className="absolute bottom-0 left-0 h-1 bg-white/20 transition-all" style={{ width: `${duration ? (buffered / duration) * 100 : 0}%` }} />
          {/* Progress bar */}
          <div className="absolute bottom-0 left-0 h-1 bg-indigo-500 transition-all group-hover:h-1.5" style={{ width: `${duration ? (progress / duration) * 100 : 0}%` }} />
          {/* Evidence Marker Dots */}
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
                    if (videoRef.current) {
                      videoRef.current.currentTime = m.timestampSeconds;
                      setProgress(m.timestampSeconds);
                    }
                    onSelectMarker?.(m);
                  }}
                  style={{ left: `${pct}%` }}
                  className="absolute bottom-0 -translate-x-1/2 translate-y-1/4 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-black/70 hover:scale-150 transition-transform z-10"
                />
              );
            })}
        </div>

        {/* Controls row */}
        <div className="flex items-center gap-3 px-4 py-3 bg-gradient-to-t from-black/60 to-transparent">
          {/* Play/Pause */}
          <button
            onClick={(e) => { e.stopPropagation(); togglePlay(); }}
            className="text-white hover:text-white/80 transition"
            aria-label={playing ? 'Tạm dừng' : 'Phát'}
          >
            {playing ? (
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" /></svg>
            ) : (
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7L8 5z" /></svg>
            )}
          </button>

          {/* Time */}
          <span className="text-xs text-white/70 font-mono tabular-nums min-w-[65px]">
            {formatTime(progress)} / {formatTime(duration)}
          </span>

          <div className="flex-1" />

          {/* Mute/Unmute */}
          <button
            onClick={(e) => { e.stopPropagation(); toggleMute(); }}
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
    </div>
  );
}
