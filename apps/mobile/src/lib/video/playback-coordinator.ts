// ============================================================
// VIDEO PLAYBACK COORDINATOR (Stage 1 — 3.2 Pure State Machine)
// Guarantees:
// - At most 1 active playing video lease (keyed by videoId + generation)
// - At most 2 allocated players (1 active + <=1 preload neighbor)
// - Single play-gate preventing stale/blurred/background/modal playback
// - Opaque monotonic seekRequestId handling repeat identical seeks & t=0
// - Clamped scrub seeks & strict evidence range check
// ============================================================

export type PlayerLifecycleState =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'playing'
  | 'paused'
  | 'buffering'
  | 'error'
  | 'released';

export interface PlayGateInput {
  isActiveLease: boolean;
  isScreenFocused: boolean;
  appStateActive: boolean;
  anyModalOpen: boolean;
  userPaused: boolean;
  isScrubbing: boolean;
  state: PlayerLifecycleState;
}

export interface PlayerSlotAllocation {
  activeVideoId: string | null;
  preloadVideoId: string | null;
  allocatedVideoIds: string[];
}

export interface SeekRequest {
  requestId: string;
  targetSec: number;
  kind: 'scrub' | 'evidence_deep_link' | 'evidence_tap' | 'restart_zero';
}

export interface VideoTelemetrySnapshot {
  videoId: string;
  generation: number;
  ttffMs: number | null;
  rebufferCount: number;
  allocatedSlots: number;
}

export function canCoordinatorPlay(input: PlayGateInput): boolean {
  if (!input.isActiveLease) return false;
  if (!input.isScreenFocused) return false;
  if (!input.appStateActive) return false;
  if (input.anyModalOpen) return false;
  if (input.userPaused) return false;
  if (input.isScrubbing) return false;
  return (
    input.state === 'ready' ||
    input.state === 'paused' ||
    input.state === 'playing' ||
    input.state === 'buffering'
  );
}

/**
 * Resolves the active videoId cleanly when catalog items change,
 * prefer deep-linked videoId > current activeVideoId > first available item.
 */
export function resolveActiveVideoId(params: {
  videoIds: string[];
  routeVideoId?: string;
  currentActiveVideoId: string | null;
}): string | null {
  if (params.videoIds.length === 0) return null;
  if (params.routeVideoId && params.videoIds.includes(params.routeVideoId)) {
    return params.routeVideoId;
  }
  if (params.currentActiveVideoId && params.videoIds.includes(params.currentActiveVideoId)) {
    return params.currentActiveVideoId;
  }
  return params.videoIds[0];
}

/**
 * Enforces hard ceiling of <= 2 allocated VideoPlayers (1 active + <= 1 preload next).
 * Evicts preload player immediately when tab blurs, app backgrounds, memory constrained,
 * offline, or active video is not yet ready/first-frame painted.
 */
export function allocatePlayerSlots(params: {
  videoIds: string[];
  activeVideoId: string | null;
  activeReadyForPreload: boolean;
  isScreenFocused: boolean;
  appStateActive: boolean;
  lowMemoryMode?: boolean;
  isOffline?: boolean;
}): PlayerSlotAllocation {
  if (!params.activeVideoId || !params.videoIds.includes(params.activeVideoId)) {
    return { activeVideoId: null, preloadVideoId: null, allocatedVideoIds: [] };
  }

  const allowPreload =
    params.isScreenFocused &&
    params.appStateActive &&
    params.activeReadyForPreload &&
    !params.lowMemoryMode &&
    !params.isOffline;

  let preloadVideoId: string | null = null;
  if (allowPreload && params.videoIds.length > 1) {
    const idx = params.videoIds.indexOf(params.activeVideoId);
    const nextIdx = idx + 1;
    if (nextIdx >= 0 && nextIdx < params.videoIds.length) {
      preloadVideoId = params.videoIds[nextIdx];
    }
  }

  const allocatedVideoIds = preloadVideoId
    ? [params.activeVideoId, preloadVideoId]
    : [params.activeVideoId];

  return {
    activeVideoId: params.activeVideoId,
    preloadVideoId,
    allocatedVideoIds,
  };
}

/**
 * Validates and clamps scrub seeks to [0, maxDuration], while strictly validating
 * TrustLens evidence seeks (out-of-range evidence returns ok=false instead of silently shifting).
 */
export function validateSeekTarget(params: {
  seconds: number;
  durationSec: number | null;
  kind: SeekRequest['kind'];
}): { ok: boolean; clampedSec: number; reason?: string } {
  if (!Number.isFinite(params.seconds) || params.seconds < 0) {
    return { ok: false, clampedSec: 0, reason: 'TIMESTAMP_INVALID' };
  }

  const dur = params.durationSec && params.durationSec > 0 ? params.durationSec : null;

  if (params.kind === 'evidence_deep_link' || params.kind === 'evidence_tap') {
    if (dur !== null && params.seconds > dur + 0.01) {
      return { ok: false, clampedSec: 0, reason: 'EVIDENCE_OUT_OF_RANGE' };
    }
    const safeMax = dur !== null ? Math.max(0, dur - 0.15) : params.seconds;
    return { ok: true, clampedSec: Math.min(params.seconds, safeMax) };
  }

  if (dur !== null) {
    const safeMax = Math.max(0, dur - 0.15);
    return { ok: true, clampedSec: Math.min(params.seconds, safeMax) };
  }

  return { ok: true, clampedSec: params.seconds };
}

export function createOpaqueSeekRequestId(seq: number): string {
  return `seek-${seq}`;
}
