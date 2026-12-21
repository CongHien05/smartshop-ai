import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  ScrollView,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { TrustLensClaim, VideoCard } from '@/lib/types';
import type { ResolvedVideoEvidence } from '@/lib/evidence/evidence-repository';
import { answerThisMoment, type MomentAnswer } from '@/lib/ask-this-moment';
import { formatTimestampMmSs } from '@/lib/utils';
import { getPulseClipByVideoId } from '@/lib/pulse/pulse-media';
import { Palette, Radius, Spacing } from '@/theme/tokens';

export type EvidenceSheetMode = 'trustlens' | 'ask';

export interface AskMomentSnapshot {
  videoId: string;
  mediaVersion: string;
  capturedAtSec: number;
  productIds: string[];
}

const STATUS_LABELS: Record<
  TrustLensClaim['verificationStatus'],
  { label: string; color: string; bg: string; icon: keyof typeof Ionicons.glyphMap }
> = {
  supported: {
    label: 'Khớp nguồn xác thực',
    color: '#2DD4BF',
    bg: 'rgba(13,148,136,0.22)',
    icon: 'checkmark-circle',
  },
  contradicted: {
    label: 'Mâu thuẫn thông số',
    color: '#FB7185',
    bg: 'rgba(185,28,28,0.24)',
    icon: 'close-circle',
  },
  insufficient: {
    label: 'Chưa đủ bằng chứng',
    color: '#FBBF24',
    bg: 'rgba(180,83,9,0.24)',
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
  visual_demo: 'Quan sát Video',
  catalog_spec: 'Thông số Catalog',
  ai_interpretation: 'Tổng hợp quy tắc',
};

const QUICK_ASK_CHIPS = ['Pin dùng bao lâu?', 'Có chống nước không?', 'Chất liệu ra sao?'];

interface VideoEvidenceSheetProps {
  visible: boolean;
  mode: EvidenceSheetMode;
  video: VideoCard;
  snapshot: AskMomentSnapshot;
  evidence: ResolvedVideoEvidence;
  sheetBottomPad: number;
  onChangeMode: (mode: EvidenceSheetMode) => void;
  onClose: () => void;
  onSeekToTimestamp: (seconds: number, claim: TrustLensClaim) => void;
}

export default function VideoEvidenceSheet({
  visible,
  mode,
  video,
  snapshot,
  evidence,
  sheetBottomPad,
  onChangeMode,
  onClose,
  onSeekToTimestamp,
}: VideoEvidenceSheetProps) {
  const [question, setQuestion] = useState('');
  const [submittedKey, setSubmittedKey] = useState<string>('');
  const [askAnswer, setAskAnswer] = useState<MomentAnswer | null>(null);
  const pulseClip = getPulseClipByVideoId(video.id);

  const expectedKey = `${snapshot.videoId}:${snapshot.mediaVersion}:${Math.floor(snapshot.capturedAtSec * 10)}`;
  const visibleAnswer = submittedKey === expectedKey ? askAnswer : null;

  const handleClose = () => {
    setAskAnswer(null);
    setSubmittedKey('');
    onClose();
  };

  const handleRunAsk = (overrideQ?: string) => {
    const q = (overrideQ ?? question).trim();
    if (!q) return;
    setQuestion(q);
    setSubmittedKey(expectedKey);
    setAskAnswer(
      answerThisMoment({
        videoId: snapshot.videoId,
        mediaVersion: snapshot.mediaVersion,
        videoDurationMs: video.duration_ms,
        currentTimeSec: snapshot.capturedAtSec,
        question: q,
        isFallbackActive: evidence.isFallbackActive,
        isTechnicalFixture: evidence.isTechnicalFixture,
      })
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.modalBackdrop}
      >
        <Pressable
          style={{ flex: 1 }}
          onPress={handleClose}
          accessibilityLabel="Đóng bảng kiểm chứng và hỏi đáp"
        />
        <View style={[styles.sheetBox, { paddingBottom: sheetBottomPad }]}>
          <View style={styles.sheetHandle} />

          <View style={styles.sheetHeader}>
            <View style={styles.modeTabs}>
              <TouchableOpacity
                onPress={() => onChangeMode('trustlens')}
                style={[styles.modeTab, mode === 'trustlens' && styles.modeTabActive]}
                accessibilityRole="tab"
                accessibilityState={{ selected: mode === 'trustlens' }}
              >
                <Ionicons
                  name="shield-checkmark"
                  size={13}
                  color={mode === 'trustlens' ? '#2DD4BF' : '#94A3B8'}
                />
                <Text style={[styles.modeTabText, mode === 'trustlens' && styles.modeTabTextActive]}>
                  TrustLens ({evidence.claims.length})
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => onChangeMode('ask')}
                style={[styles.modeTab, mode === 'ask' && styles.modeTabActive]}
                accessibilityRole="tab"
                accessibilityState={{ selected: mode === 'ask' }}
              >
                <Ionicons
                  name="chatbubble-ellipses"
                  size={13}
                  color={mode === 'ask' ? '#A5B4FC' : '#94A3B8'}
                />
                <Text style={[styles.modeTabText, mode === 'ask' && styles.modeTabTextActive]}>
                  Hỏi khoảnh khắc
                </Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              onPress={handleClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Đóng"
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={22} color={Palette.white} />
            </TouchableOpacity>
          </View>

          <View
            style={[
              styles.noticeBox,
              evidence.isFallbackActive
                ? styles.noticeFallback
                : evidence.isTechnicalFixture || pulseClip
                  ? styles.noticeTech
                  : styles.noticeVerified,
            ]}
          >
            <Ionicons
              name={evidence.isFallbackActive ? 'warning' : 'information-circle'}
              size={15}
              color={
                evidence.isFallbackActive || evidence.isTechnicalFixture || pulseClip
                  ? '#FBBF24'
                  : '#2DD4BF'
              }
            />
            <Text style={styles.noticeText}>
              {pulseClip
                ? `${pulseClip.demoBadgeLabel} — ${pulseClip.trustDisclaimer}`
                : evidence.noticeText}
            </Text>
          </View>

          {mode === 'trustlens' ? (
            <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: 12 }}>
              {evidence.claims.length === 0 ? (
                <View style={styles.emptyEvidenceBox}>
                  <Text style={styles.emptyEvidenceText}>
                    {evidence.isFallbackActive
                      ? 'Không có dữ liệu bằng chứng cho Clip dự phòng kỹ thuật.'
                      : 'Chưa có mốc bằng chứng hợp lệ cho nguồn phát hiện tại.'}
                  </Text>
                </View>
              ) : (
                evidence.claims.map((c) => {
                  const st = STATUS_LABELS[c.verificationStatus];
                  return (
                    <TouchableOpacity
                      key={c.id}
                      onPress={() => onSeekToTimestamp(c.timestampSeconds, c)}
                      style={styles.tlCard}
                      accessibilityRole="button"
                      accessibilityLabel={`Tua tới giây ${formatTimestampMmSs(c.timestampSeconds)}: ${c.claimText}`}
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
                      <Text style={styles.tlSource}>
                        Nguồn: {SOURCE_LABELS[c.sourceType]} · {c.id}
                        {c.sourceReference ? ` · ${c.sourceReference}` : ''}
                      </Text>
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          ) : (
            <View style={{ gap: 10 }}>
              <Text style={styles.askMeta}>
                Mốc chụp: {formatTimestampMmSs(snapshot.capturedAtSec)} · Phiên bản {snapshot.mediaVersion}
              </Text>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6 }}
                keyboardShouldPersistTaps="handled"
              >
                {QUICK_ASK_CHIPS.map((chip) => (
                  <TouchableOpacity
                    key={chip}
                    onPress={() => handleRunAsk(chip)}
                    style={styles.quickAskChip}
                    accessibilityRole="button"
                  >
                    <Text style={styles.quickAskText}>{chip}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <View style={styles.askRow}>
                <TextInput
                  value={question}
                  onChangeText={setQuestion}
                  placeholder="Hỏi thông số hoặc kiểm chứng quanh mốc này..."
                  placeholderTextColor="#64748B"
                  style={styles.askInput}
                  returnKeyType="send"
                  onSubmitEditing={() => handleRunAsk()}
                />
                <TouchableOpacity
                  onPress={() => handleRunAsk()}
                  style={styles.askSend}
                  accessibilityRole="button"
                  accessibilityLabel="Gửi câu hỏi"
                >
                  <Ionicons name="arrow-up" size={18} color={Palette.white} />
                </TouchableOpacity>
              </View>

              <ScrollView
                keyboardShouldPersistTaps="handled"
                style={{ maxHeight: 260 }}
                contentContainerStyle={{ gap: 10, paddingBottom: 12 }}
              >
                {visibleAnswer && (
                  <>
                    <Text
                      style={[
                        styles.askMessage,
                        visibleAnswer.status === 'insufficient' && { color: '#FBBF24' },
                      ]}
                    >
                      {visibleAnswer.message}
                    </Text>
                    {visibleAnswer.citations.map((c) => (
                      <TouchableOpacity
                        key={c.claim.id}
                        onPress={() => onSeekToTimestamp(c.claim.timestampSeconds, c.claim)}
                        style={styles.tlCard}
                        accessibilityRole="button"
                      >
                        <View style={styles.tlTop}>
                          <View style={styles.tlTimePill}>
                            <Ionicons name="play" size={11} color={Palette.white} />
                            <Text style={styles.tlTimeText}>
                              {formatTimestampMmSs(c.claim.timestampSeconds)}
                            </Text>
                          </View>
                          <Text style={styles.tlSource}>
                            {c.inWindow ? 'Gần khoảnh khắc đang xem' : 'Khớp từ khóa'} · {c.claim.id} · {SOURCE_LABELS[c.claim.sourceType]}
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
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.62)',
    justifyContent: 'flex-end',
  },
  sheetBox: {
    backgroundColor: Palette.obsidian,
    borderTopLeftRadius: Radius.xxl,
    borderTopRightRadius: Radius.xxl,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    maxHeight: '84%',
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 99,
    backgroundColor: 'rgba(255,255,255,0.28)',
    alignSelf: 'center',
    marginBottom: 10,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: Spacing.sm,
    marginBottom: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
    gap: 8,
  },
  modeTabs: { flexDirection: 'row', gap: 8, flex: 1 },
  modeTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  modeTabActive: {
    backgroundColor: 'rgba(79,70,229,0.32)',
    borderColor: 'rgba(129,140,248,0.6)',
  },
  modeTabText: { fontSize: 12, fontWeight: '700', color: '#94A3B8' },
  modeTabTextActive: { color: Palette.white },
  closeBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  noticeBox: {
    flexDirection: 'row',
    gap: 8,
    padding: 10,
    borderRadius: Radius.md,
    borderWidth: 1,
    marginBottom: 10,
    alignItems: 'flex-start',
  },
  noticeTech: { backgroundColor: 'rgba(180,83,9,0.22)', borderColor: 'rgba(251,191,36,0.4)' },
  noticeFallback: { backgroundColor: 'rgba(185,28,28,0.22)', borderColor: 'rgba(251,113,133,0.45)' },
  noticeVerified: { backgroundColor: 'rgba(13,148,136,0.18)', borderColor: 'rgba(45,212,191,0.4)' },
  noticeText: { flex: 1, fontSize: 11, color: '#E2E8F0', lineHeight: 16 },
  emptyEvidenceBox: {
    padding: 16,
    borderRadius: Radius.lg,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  emptyEvidenceText: { fontSize: 12, color: '#CBD5E1', textAlign: 'center' },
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
  tlStatusText: { fontSize: 11, fontWeight: '700' },
  tlClaim: { color: Palette.white, fontSize: 13, fontWeight: '700', lineHeight: 18 },
  tlSummary: { color: '#CBD5E1', fontSize: 12, lineHeight: 17 },
  tlSource: { color: '#94A3B8', fontSize: 11 },
  askMeta: { color: '#94A3B8', fontSize: 11, fontWeight: '600' },
  quickAskChip: {
    backgroundColor: 'rgba(99,102,241,0.24)',
    borderWidth: 1,
    borderColor: 'rgba(129,140,248,0.45)',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radius.pill,
  },
  quickAskText: { color: '#E0E7FF', fontSize: 11, fontWeight: '600' },
  askRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  askInput: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: Palette.white,
    fontSize: 13,
  },
  askSend: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    backgroundColor: Palette.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  askMessage: { color: '#A5B4FC', fontSize: 13, lineHeight: 19, fontWeight: '600' },
});
