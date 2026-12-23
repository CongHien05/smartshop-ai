'use client';

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { formatTimestampMmSs, type VideoEvidenceMarker } from '@/lib/v3-fixtures';

interface VideoPlayerProps {
  src: string;
  poster?: string;
  isActive: boolean;
  seekRequest?: { seconds: number; nonce: number } | null;
  markers?: VideoEvidenceMarker[];
  onSelectMarker?: (marker: VideoEvidenceMarker) => void;
  onEnded?: () => void;
  onPlay?: () => void;
  onPause?: () => void;
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  onRetry?: () => void;
  className?: string;
}

export default function VideoPlayer({
  src,
  poster,
  isActive,
  seekRequest,
  markers = [],
  onSelectMarker,
  onEnded,
  onPlay,
  onPause,
  onTimeUpdate,
  onRetry,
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

  // Auto-play / pause based on visibility
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (isActive && !userPaused) {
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
  }, [isActive, userPaused]);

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
  const handleCanPlay = useCallback(() => {
    setError(false);
    setLoading(false);
  }, []);
  const handleLoadStart = useCallback(() => {
    setError(false);
    setLoading(true);
  }, []);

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

  // Keyboard controls
  useEffect(() => {
    if (!isActive) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      switch (e.key) {
        case ' ':
        case 'k':
          e.preventDefault();
          togglePlay();
          break;
        case 'm':
          e.preventDefault();
          toggleMute();
          break;
        case 'ArrowLeft':
          e.preventDefault();
          if (videoRef.current) videoRef.current.currentTime -= 5;
          break;
        case 'ArrowRight':
          e.preventDefault();
          if (videoRef.current) videoRef.current.currentTime += 5;
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isActive, togglePlay, toggleMute]);

  // Cleanup
  useEffect(() => {
    const video = videoRef.current;
    return () => {
      if (hideControlsTimer.current) clearTimeout(hideControlsTimer.current);
      if (video) {
        try {
          video.pause();
        } catch {
          // ignore unmount pause error
        }
      }
    };
  }, []);

  // Format time mm:ss
  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, '0')}`;
  };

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
        onLoadStart={handleLoadStart}
        onWaiting={handleWaiting}
        onCanPlay={handleCanPlay}
      />

      {/* Loading spinner */}
      {loading && !error && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/20 z-10">
          <div className="w-10 h-10 border-3 border-white/30 border-t-white rounded-full animate-spin" />
        </div>
      )}

      {error && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-900/90 text-center text-white px-6">
          <div>
            <p className="text-sm font-medium">Không thể phát video</p>
            <p className="text-xs text-white/60 mt-1">Video tạm thời không khả dụng</p>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setError(false);
                setLoading(true);
                if (onRetry) {
                  onRetry();
                } else if (videoRef.current) {
                  videoRef.current.load();
                  if (isActive) {
                    videoRef.current.play().catch(() => {});
                  }
                }
              }}
              className="mt-3 px-4 py-2 text-xs bg-white/15 hover:bg-white/25 rounded-full transition"
            >
              Thử lại
            </button>
          </div>
        </div>
      )}

      {/* Play/Pause big center icon (shown on tap) */}
      {showControls && !loading && !error && (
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
