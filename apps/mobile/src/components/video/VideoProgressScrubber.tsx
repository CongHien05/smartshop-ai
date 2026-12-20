import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import type { TrustLensClaim } from '@/lib/types';
import { formatTimestampMmSs } from '@/lib/utils';
import { Palette } from '@/theme/tokens';

interface VideoProgressScrubberProps {
  currentTimeSec: number;
  durationSec: number;
  claims: TrustLensClaim[];
  showEvidenceMarkers: boolean;
  isBuffering: boolean;
  onScrubStart: () => void;
  onScrubChange: (sec: number) => void;
  onScrubEnd: (sec: number) => void;
  onScrubCancel?: () => void;
  onSeekToMarker: (sec: number, claim: TrustLensClaim) => void;
}

export default function VideoProgressScrubber({
  currentTimeSec,
  durationSec,
  claims,
  showEvidenceMarkers,
  isBuffering,
  onScrubStart,
  onScrubChange,
  onScrubEnd,
  onScrubCancel,
  onSeekToMarker,
}: VideoProgressScrubberProps) {
  const [trackWidth, setTrackWidth] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [previewSec, setPreviewSec] = useState(0);
  const trackWidthRef = useRef(0);
  const scrubSecRef = useRef(currentTimeSec);
  const startPointRef = useRef<{ x: number; y: number } | null>(null);
  const canScrub = Number.isFinite(durationSec) && durationSec > 0;

  const resolveSecAtX = (locationX: number) => {
    const w = trackWidthRef.current;
    if (w <= 0 || !canScrub) return 0;
    const ratio = Math.max(0, Math.min(1, locationX / w));
    return Math.round(ratio * durationSec * 10) / 10;
  };

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0) {
      trackWidthRef.current = w;
      setTrackWidth(w);
    }
  };

  const handleGrant = (e: GestureResponderEvent) => {
    if (!canScrub) return;
    setDragging(true);
    onScrubStart();
    startPointRef.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
    const sec = resolveSecAtX(e.nativeEvent.locationX);
    scrubSecRef.current = sec;
    setPreviewSec(sec);
    onScrubChange(sec);
  };

  const handleMove = (e: GestureResponderEvent) => {
    if (!canScrub) return;
    const sec = resolveSecAtX(e.nativeEvent.locationX);
    scrubSecRef.current = sec;
    setPreviewSec(sec);
    onScrubChange(sec);
  };

  const handleRelease = () => {
    startPointRef.current = null;
    setDragging(false);
    if (!canScrub) return;
    onScrubEnd(scrubSecRef.current);
  };

  const handleTerminate = () => {
    startPointRef.current = null;
    setDragging(false);
    if (onScrubCancel) {
      onScrubCancel();
    } else if (canScrub) {
      onScrubEnd(scrubSecRef.current);
    }
  };

  const shownSec = dragging ? previewSec : currentTimeSec;
  const progressRatio = canScrub ? Math.max(0, Math.min(1, shownSec / durationSec)) : 0;

  return (
    <View style={styles.progressOuter}>
      {dragging && canScrub && (
        <View style={styles.scrubPreviewPill} pointerEvents="none">
          <Text style={styles.scrubPreviewText}>
            Tua tới {formatTimestampMmSs(previewSec)} / {formatTimestampMmSs(durationSec)}
          </Text>
        </View>
      )}
      <View style={styles.progressWrap}>
        <View
          style={styles.touchArea}
          onLayout={handleLayout}
          onStartShouldSetResponder={() => canScrub}
          onMoveShouldSetResponder={(e) => {
            if (!canScrub) return false;
            const st = startPointRef.current;
            if (!st) return false;
            const dx = Math.abs(e.nativeEvent.pageX - st.x);
            const dy = Math.abs(e.nativeEvent.pageY - st.y);
            return dx > dy && dx > 4;
          }}
          onResponderTerminationRequest={() => false}
          onResponderGrant={handleGrant}
          onResponderMove={handleMove}
          onResponderRelease={handleRelease}
          onResponderTerminate={handleTerminate}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={`Thanh tua video ${formatTimestampMmSs(shownSec)} trên ${canScrub ? formatTimestampMmSs(durationSec) : 'chưa rõ thời lượng'}`}
          accessibilityActions={canScrub ? [{ name: 'increment' }, { name: 'decrement' }] : []}
          onAccessibilityAction={(e) => {
            if (!canScrub) return;
            const step = Math.max(1, Math.round(durationSec * 0.1));
            const next =
              e.nativeEvent.actionName === 'increment'
                ? Math.min(durationSec, currentTimeSec + step)
                : Math.max(0, currentTimeSec - step);
            onScrubEnd(next);
          }}
          testID="video-progress-scrubber"
        >
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              { width: trackWidth > 0 ? trackWidth * progressRatio : `${progressRatio * 100}%` },
            ]}
          />
          {trackWidth > 0 && (
            <View
              pointerEvents="none"
              style={[
                styles.playHead,
                { left: Math.max(0, Math.min(trackWidth - 8, trackWidth * progressRatio - 4)) },
              ]}
            />
          )}
        </View>
      </View>

      {showEvidenceMarkers && durationSec > 0 && claims.length > 0 && (
        <View style={styles.markersOverlay} pointerEvents="box-none">
          {claims.map((c) => {
            const leftPct = Math.min(94, Math.max(4, (c.timestampSeconds / durationSec) * 100));
            const dotColor =
              c.verificationStatus === 'contradicted'
                ? '#FB7185'
                : c.sourceType === 'catalog_spec' && c.verificationStatus === 'supported'
                  ? '#14B8A6'
                  : '#FBBF24';
            return (
              <TouchableOpacity
                key={c.id}
                hitSlop={10}
                onPress={() => onSeekToMarker(c.timestampSeconds, c)}
                style={[styles.timelineMarkerDot, { left: `${leftPct}%`, backgroundColor: dotColor }]}
                accessibilityRole="button"
                accessibilityLabel={`Tua tới mốc ${formatTimestampMmSs(c.timestampSeconds)}: ${c.claimText}`}
              />
            );
          })}
        </View>
      )}

      <Text style={styles.timeText} numberOfLines={1}>
        {isBuffering ? 'Đệm... ' : ''}
        {formatTimestampMmSs(shownSec)} / {canScrub ? formatTimestampMmSs(durationSec) : '--:--'}
      </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  progressOuter: {
    position: 'relative',
  },
  scrubPreviewPill: {
    alignSelf: 'center',
    backgroundColor: 'rgba(11,16,28,0.92)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
    marginBottom: 4,
  },
  scrubPreviewText: {
    color: Palette.white,
    fontSize: 11,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  progressWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
    position: 'relative',
  },
  touchArea: {
    flex: 1,
    minHeight: 28,
    justifyContent: 'center',
  },
  progressTrack: {
    height: 4,
    borderRadius: 99,
    backgroundColor: 'rgba(255,255,255,0.28)',
    position: 'relative',
    justifyContent: 'center',
  },
  progressFill: {
    height: '100%',
    backgroundColor: Palette.primary,
    borderRadius: 99,
  },
  playHead: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 99,
    backgroundColor: Palette.white,
    top: -2,
  },
  markersOverlay: {
    position: 'absolute',
    left: 0,
    right: 78,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  timelineMarkerDot: {
    position: 'absolute',
    width: 11,
    height: 11,
    borderRadius: 99,
    borderWidth: 1.5,
    borderColor: '#09090B',
    marginLeft: -5.5,
  },
  timeText: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 10.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    minWidth: 68,
    textAlign: 'right',
  },
});
