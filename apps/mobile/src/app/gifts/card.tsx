import React, { useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAppStore } from '@/features/store/app-store';
import { useNoel } from '@/lib/noel/noel-store';
import {
  CARD_GREETING_SUGGESTIONS,
  CARD_LIMITS,
  CARD_TEMPLATES,
  countGraphemes,
  type CardTemplateSpec,
} from '@/lib/noel/gift-engine';
import { NOEL_HERO_ASSET } from '@/lib/noel/demo-media';
import { LAYOUT_MAX_WIDTH } from '@/lib/ui/responsive';
import { Radius, Shadows, Spacing } from '@/theme/tokens';

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        // Break overly long unbroken tokens safely
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = '';
          for (const ch of Array.from(word)) {
            if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

async function renderCardPngDataUrlOnWeb(params: {
  template: CardTemplateSpec;
  recipient: string;
  message: string;
  signature: string;
}): Promise<string> {
  if (typeof document === 'undefined') {
    throw new Error('Canvas chỉ khả dụng trên trình duyệt Web');
  }
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Không khởi tạo được Canvas 2D');

  // Background fill
  ctx.fillStyle = params.template.bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle decorative inset frame
  ctx.strokeStyle = params.template.border;
  ctx.lineWidth = 4;
  ctx.strokeRect(48, 48, W - 96, H - 96);

  // Optional internal holiday gift artwork at bottom-right (same-origin asset only)
  if (params.template.useNoelArt) {
    const resolvedUri =
      typeof NOEL_HERO_ASSET === 'object' && NOEL_HERO_ASSET && 'uri' in NOEL_HERO_ASSET
        ? String((NOEL_HERO_ASSET as { uri?: string }).uri ?? '')
        : typeof NOEL_HERO_ASSET === 'string'
          ? NOEL_HERO_ASSET
          : '';
    if (resolvedUri) {
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new window.Image();
          el.crossOrigin = 'anonymous';
          el.onload = () => resolve(el);
          el.onerror = reject;
          el.src = resolvedUri;
        });
        const artH = 540;
        const artW = (img.width / Math.max(1, img.height)) * artH;
        ctx.save();
        ctx.globalAlpha = 0.92;
        ctx.drawImage(img, W - artW + 90, H - artH - 48, artW, artH);
        const grad = ctx.createLinearGradient(0, H - artH - 80, 0, H - artH + 140);
        grad.addColorStop(0, params.template.bg);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(48, H - artH - 80, W - 96, 220);
        ctx.restore();
      } catch {
        // Artwork optional: text card still exports cleanly even if image fails
      }
    }
  }

  // Top star emblem
  ctx.fillStyle = params.template.headingColor;
  ctx.font = '44px Lora, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('✦', W / 2, 165);

  // Recipient heading
  const recipientLine = params.recipient.trim() ? `Gửi ${params.recipient.trim()},` : 'Gửi người thương,';
  ctx.fillStyle = params.template.headingColor;
  ctx.font = 'italic 78px Lora, Georgia, serif';
  ctx.fillText(recipientLine, W / 2, 290, W - 160);

  // Message body (adaptive font size for long notes)
  const msg = params.message.trim() || 'Chúc một mùa Giáng sinh an lành và thật nhiều niềm vui.';
  const bodyFontSize = countGraphemes(msg) > 110 ? 40 : 48;
  ctx.fillStyle = params.template.bodyColor;
  ctx.font = `${bodyFontSize}px Inter, system-ui, sans-serif`;
  const wrapped = wrapCanvasText(ctx, msg, W - 200).slice(0, 7);
  let y = 395;
  for (const line of wrapped) {
    ctx.fillText(line, W / 2, y);
    y += bodyFontSize * 1.48;
  }

  // Signature bottom-left
  ctx.textAlign = 'left';
  ctx.fillStyle = params.template.signatureColor;
  ctx.globalAlpha = 0.82;
  ctx.font = '34px Inter, system-ui, sans-serif';
  ctx.fillText('Thương mến,', 112, H - 178);
  ctx.globalAlpha = 1;
  ctx.font = '700 46px Lora, Georgia, serif';
  ctx.fillText(params.signature.trim() || 'Một người bạn', 112, H - 118, 520);

  return canvas.toDataURL('image/png');
}

export default function DigitalCardScreen() {
  const { showToast } = useAppStore();
  const {
    palette,
    isNoel,
    giftBox,
    cardDraft,
    updateCardDraft,
    applyCardSuggestion,
  } = useNoel();

  const [previewPng, setPreviewPng] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const visibleTemplates = isNoel
    ? CARD_TEMPLATES
    : [CARD_TEMPLATES[3], CARD_TEMPLATES[2], CARD_TEMPLATES[0], CARD_TEMPLATES[1]];

  const activeTemplate =
    CARD_TEMPLATES.find((t) => t.id === cardDraft.templateId) ?? CARD_TEMPLATES[0];

  const suggestions = CARD_GREETING_SUGGESTIONS[giftBox.recipient] ?? CARD_GREETING_SUGGESTIONS.friends;

  const handleCopyText = async () => {
    const fullText = `Gửi ${cardDraft.recipient || 'bạn'},\n${cardDraft.message}\nThương mến, ${cardDraft.signature || 'SmartShop AI'}`;
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(fullText);
        showToast('Đã sao chép lời chúc vào bộ nhớ tạm', 'success');
        return;
      } catch {
        // fall through
      }
    }
    showToast('Đã chuẩn bị lời chúc để bạn tự sao chép', 'info');
  };

  const handleExportCard = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      if (Platform.OS === 'web') {
        const dataUrl = await renderCardPngDataUrlOnWeb({
          template: activeTemplate,
          recipient: cardDraft.recipient,
          message: cardDraft.message,
          signature: cardDraft.signature,
        });
        setPreviewPng(dataUrl);
        setPreviewOpen(true);

        // Trigger local PNG download (1080x1350)
        const link = document.createElement('a');
        link.href = dataUrl;
        link.download = 'thiep-giang-sinh-smartshop.png';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        showToast('Đã tạo & tải thiệp PNG (1080×1350) về thiết bị', 'success');
      } else {
        setPreviewOpen(true);
        showToast(
          'Xuất file PNG trực tiếp trên Native chưa kiểm chứng — bạn có thể xem trước hoặc sao chép lời chúc.',
          'info'
        );
      }
    } catch {
      showToast('Không xuất được ảnh PNG trên môi trường này. Bạn có thể dùng "Sao chép lời chúc".', 'warning');
    } finally {
      setExporting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.page }]} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Top bar */}
        <View style={[styles.topBar, { backgroundColor: palette.page, borderBottomColor: palette.line }]}>
          <TouchableOpacity
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Quay lại"
            style={[styles.iconBtn, { backgroundColor: palette.surface, borderColor: palette.line }]}
          >
            <Ionicons name="arrow-back" size={20} color={palette.ink} />
          </TouchableOpacity>
          <Text style={[styles.topTitle, { color: palette.ink }]}>Viết thiệp</Text>
          <TouchableOpacity
            onPress={() => setPreviewOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Xem trước thiệp"
            style={[styles.iconBtn, { backgroundColor: palette.surface, borderColor: palette.line }]}
          >
            <Ionicons name="eye-outline" size={20} color={palette.ink} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {/* Live Luxury Card Preview (matching mobile.webp right frame) */}
          <View
            style={[
              styles.cardCanvas,
              {
                backgroundColor: activeTemplate.bg,
                borderColor: activeTemplate.border,
              },
              Shadows.floating,
            ]}
          >
            <View style={[styles.cardInnerBorder, { borderColor: activeTemplate.border }]}>
              {activeTemplate.useNoelArt && (
                <Image
                  source={NOEL_HERO_ASSET}
                  resizeMode="cover"
                  style={styles.cardArtBg}
                  accessibilityIgnoresInvertColors
                />
              )}
              {activeTemplate.useNoelArt && (
                <View style={[styles.cardArtFade, { backgroundColor: activeTemplate.bg }]} />
              )}

              <View style={styles.cardTextStage}>
                <Text style={[styles.cardStar, { color: activeTemplate.headingColor }]}>✦</Text>
                <Text
                  style={[styles.cardRecipient, { color: activeTemplate.headingColor }]}
                  numberOfLines={2}
                >
                  Gửi {cardDraft.recipient.trim() || 'người thương'},
                </Text>
                <Text style={[styles.cardMessage, { color: activeTemplate.bodyColor }]}>
                  {cardDraft.message.trim() || 'Chúc một mùa Giáng sinh thật ấm áp và an lành.'}
                </Text>
              </View>

              <View style={styles.cardSignatureBlock}>
                <Text style={[styles.cardSigLabel, { color: activeTemplate.signatureColor }]}>
                  Thương mến,
                </Text>
                <Text style={[styles.cardSigName, { color: activeTemplate.signatureColor }]} numberOfLines={1}>
                  {cardDraft.signature.trim() || 'Một người bạn'}
                </Text>
              </View>
            </View>
          </View>

          {/* Template Swatches */}
          <View style={styles.swatchRow}>
            {visibleTemplates.map((tpl) => {
              const active = tpl.id === activeTemplate.id;
              return (
                <TouchableOpacity
                  key={tpl.id}
                  onPress={() => updateCardDraft({ templateId: tpl.id })}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={styles.swatchItem}
                >
                  <View
                    style={[
                      styles.swatchRing,
                      { borderColor: active ? palette.primary : 'transparent' },
                    ]}
                  >
                    <View
                      style={[
                        styles.swatchDot,
                        { backgroundColor: tpl.swatch, borderColor: palette.line },
                      ]}
                    />
                  </View>
                  <Text
                    style={[
                      styles.swatchLabel,
                      { color: active ? palette.ink : palette.muted, fontWeight: active ? '800' : '600' },
                    ]}
                  >
                    {tpl.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* 3 Vietnamese Greeting Suggestions (never overwrites unless user taps!) */}
          <View style={{ gap: 8 }}>
            <Text style={[styles.fieldLabel, { color: palette.ink }]}>Gợi ý lời chúc tiếng Việt</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {suggestions.map((text, idx) => (
                <TouchableOpacity
                  key={idx}
                  onPress={() => applyCardSuggestion(text)}
                  accessibilityRole="button"
                  style={[styles.suggestPill, { backgroundColor: palette.surface, borderColor: palette.line }]}
                >
                  <Text style={[styles.suggestText, { color: palette.ink }]} numberOfLines={2}>
                    “{text}”
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          {/* Inputs */}
          <View style={styles.twoColInputs}>
            <View style={{ flex: 1, gap: 5 }}>
              <View style={styles.labelRow}>
                <Text style={[styles.fieldLabel, { color: palette.ink }]}>Người nhận</Text>
                <Text style={[styles.counterText, { color: palette.muted }]}>
                  {countGraphemes(cardDraft.recipient)}/{CARD_LIMITS.recipient}
                </Text>
              </View>
              <TextInput
                value={cardDraft.recipient}
                onChangeText={(val) => updateCardDraft({ recipient: val })}
                placeholder="An"
                placeholderTextColor={palette.muted}
                style={[styles.input, { backgroundColor: palette.surface, borderColor: palette.line, color: palette.ink }]}
              />
            </View>
            <View style={{ flex: 1, gap: 5 }}>
              <View style={styles.labelRow}>
                <Text style={[styles.fieldLabel, { color: palette.ink }]}>Chữ ký</Text>
                <Text style={[styles.counterText, { color: palette.muted }]}>
                  {countGraphemes(cardDraft.signature)}/{CARD_LIMITS.signature}
                </Text>
              </View>
              <TextInput
                value={cardDraft.signature}
                onChangeText={(val) => updateCardDraft({ signature: val })}
                placeholder="Khánh"
                placeholderTextColor={palette.muted}
                style={[styles.input, { backgroundColor: palette.surface, borderColor: palette.line, color: palette.ink }]}
              />
            </View>
          </View>

          <View style={{ gap: 5 }}>
            <View style={styles.labelRow}>
              <Text style={[styles.fieldLabel, { color: palette.ink }]}>Lời nhắn</Text>
              <Text style={[styles.counterText, { color: palette.muted }]}>
                {countGraphemes(cardDraft.message)}/{CARD_LIMITS.message}
              </Text>
            </View>
            <TextInput
              value={cardDraft.message}
              onChangeText={(val) => updateCardDraft({ message: val, userEditedMessage: true })}
              placeholder="Viết vài lời ấm áp..."
              placeholderTextColor={palette.muted}
              multiline
              numberOfLines={4}
              style={[
                styles.textarea,
                { backgroundColor: palette.surface, borderColor: palette.line, color: palette.ink },
              ]}
            />
          </View>

          <Text style={[styles.privacyNote, { color: palette.muted }]}>
            Thiệp lưu trên thiết bị của bạn. Bạn có thể tự chia sẻ sau khi tải về. Nội dung thiệp không gửi lên máy chủ hay lưu vào đơn hàng.
          </Text>

          <View style={styles.actionsRow}>
            <TouchableOpacity
              onPress={handleCopyText}
              accessibilityRole="button"
              style={[styles.copyBtn, { backgroundColor: palette.surface, borderColor: palette.line }]}
            >
              <Ionicons name="copy-outline" size={17} color={palette.primary} />
              <Text style={[styles.copyBtnText, { color: palette.primary }]}>Sao chép</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleExportCard}
              disabled={exporting}
              accessibilityRole="button"
              style={[styles.saveBtn, { backgroundColor: palette.primary }]}
            >
              <Ionicons name="download-outline" size={18} color={palette.onPrimary} />
              <Text style={[styles.saveBtnText, { color: palette.onPrimary }]}>
                {exporting ? 'Đang xuất PNG...' : 'Lưu thiệp'}
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>

        {/* Exported PNG Preview Modal */}
        <Modal visible={previewOpen} transparent animationType="fade" onRequestClose={() => setPreviewOpen(false)}>
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalCard, { backgroundColor: palette.surface, borderColor: palette.line }]}>
              <View style={styles.labelRow}>
                <Text style={[styles.modalTitle, { color: palette.ink }]}>
                  {previewPng ? 'Thành phẩm thiệp PNG (1080×1350)' : 'Xem trước thiệp'}
                </Text>
                <TouchableOpacity
                  onPress={() => setPreviewOpen(false)}
                  accessibilityRole="button"
                  accessibilityLabel="Đóng xem trước thiệp"
                >
                  <Ionicons name="close" size={22} color={palette.ink} />
                </TouchableOpacity>
              </View>
              {previewPng ? (
                <Image
                  source={{ uri: previewPng }}
                  resizeMode="contain"
                  style={styles.exportedPreviewImg}
                />
              ) : (
                <View style={[styles.miniPreview, { backgroundColor: activeTemplate.bg }]}>
                  <Text style={[styles.cardRecipient, { color: activeTemplate.headingColor }]}>
                    Gửi {cardDraft.recipient || 'người thương'},
                  </Text>
                  <Text style={[styles.cardMessage, { color: activeTemplate.bodyColor }]}>
                    {cardDraft.message}
                  </Text>
                </View>
              )}
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <TouchableOpacity
                  onPress={handleCopyText}
                  style={[styles.copyBtn, { flex: 1, borderColor: palette.line }]}
                >
                  <Text style={[styles.copyBtnText, { color: palette.primary }]}>Sao chép lời chúc</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setPreviewOpen(false)}
                  style={[styles.saveBtn, { flex: 1, backgroundColor: palette.primary }]}
                >
                  <Text style={[styles.saveBtnText, { color: palette.onPrimary }]}>Xong</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { fontSize: 16, fontWeight: '800' },
  content: {
    padding: Spacing.lg,
    gap: 16,
    paddingBottom: 40,
    width: '100%',
    maxWidth: LAYOUT_MAX_WIDTH.form,
    alignSelf: 'center',
  },
  cardCanvas: {
    borderRadius: Radius.xxl,
    borderWidth: 1,
    padding: 12,
    minHeight: 360,
    overflow: 'hidden',
  },
  cardInnerBorder: {
    flex: 1,
    minHeight: 336,
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 20,
    justifyContent: 'space-between',
    overflow: 'hidden',
    position: 'relative',
  },
  cardArtBg: {
    position: 'absolute',
    right: -14,
    bottom: -10,
    width: '92%',
    height: 175,
    opacity: 0.9,
  },
  cardArtFade: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 215,
    opacity: 0.88,
  },
  cardTextStage: {
    alignItems: 'center',
    gap: 10,
    zIndex: 2,
    paddingTop: 6,
  },
  cardStar: { fontSize: 18 },
  cardRecipient: {
    fontFamily: 'Lora_400Regular_Italic',
    fontSize: 30,
    lineHeight: 38,
    textAlign: 'center',
  },
  cardMessage: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 320,
  },
  cardSignatureBlock: { zIndex: 2, paddingTop: 28 },
  cardSigLabel: { fontSize: 12, opacity: 0.82 },
  cardSigName: { fontSize: 16, fontWeight: '800', marginTop: 2 },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 14,
  },
  swatchItem: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40 },
  swatchRing: { padding: 3, borderRadius: Radius.pill, borderWidth: 2 },
  swatchDot: { width: 22, height: 22, borderRadius: Radius.pill, borderWidth: 1 },
  swatchLabel: { fontSize: 13 },
  fieldLabel: { fontSize: 13, fontWeight: '700' },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  counterText: { fontSize: 11, fontWeight: '600' },
  suggestPill: {
    width: 230,
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 10,
  },
  suggestText: { fontSize: 12, lineHeight: 17 },
  twoColInputs: { flexDirection: 'row', gap: 10 },
  input: {
    minHeight: 44,
    borderRadius: Radius.lg,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  textarea: {
    minHeight: 96,
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 12,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  privacyNote: { fontSize: 12, lineHeight: 18 },
  actionsRow: { flexDirection: 'row', gap: 10 },
  copyBtn: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: Radius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  copyBtnText: { fontSize: 14, fontWeight: '700' },
  saveBtn: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: 20,
    borderRadius: Radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  saveBtnText: { fontSize: 15, fontWeight: '800' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.62)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    borderRadius: Radius.xxl,
    borderWidth: 1,
    padding: 16,
    gap: 14,
  },
  modalTitle: { fontSize: 15, fontWeight: '800' },
  exportedPreviewImg: { width: '100%', height: 380, borderRadius: Radius.lg },
  miniPreview: { padding: 24, borderRadius: Radius.xl, gap: 12, alignItems: 'center' },
});
