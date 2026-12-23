import React from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Palette, Radius, Shadows, Spacing, Typography } from "@/theme/tokens";
import lab from "@/lib/lab-results.json";
import { ENABLE_EXPERIMENTAL_FRAME2SHOP } from "@/lib/evidence/frame2shop-adapter";

const percent = (n: number) => (100 * n).toFixed(2).replace(".", ",") + "%";
export default function AiLabMobileScreen() {
  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <View style={styles.topBar}>
        <TouchableOpacity
          accessibilityLabel="Quay lại"
          onPress={() => router.back()}
          style={styles.iconBtn}
        >
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Phòng thí nghiệm AI</Text>
        <View style={{ width: 48 }} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.heroBanner, Shadows.floating]}>
          <View style={styles.heroOrb} />
          <Text style={styles.heroTitle}>Đánh giá bốn mô hình</Text>
          <Text style={styles.heroSub}>
            {lab.version} · {lab.dataset} · {lab.license}
          </Text>
          <Text style={styles.heroSub}>{lab.protocol}</Text>
        </View>
        {lab.models.map((m) => (
          <View key={m.name} style={[styles.card, Shadows.card]}>
            <Text style={styles.cardTitle}>{m.name}</Text>
            <Text style={styles.sub}>{m.description}</Text>
            <View style={styles.modelRow}>
              <Text style={styles.modelScore}>
                Độ chính xác @4 {percent(m.all.precision4)} · Độ thu hồi @4{" "}
                {percent(m.all.recall4)}
              </Text>
              <Text style={styles.modelMeta}>
                NDCG@4 {m.all.ndcg4.toFixed(4)} · Độ phủ{" "}
                {percent(m.all.coverage)}
              </Text>
              <View style={styles.barTrack}>
                <View
                  style={[styles.barFill, {
                    backgroundColor: Palette.primary,
                    width: `${100 * m.all.coverage}%`,
                  }]}
                />
              </View>
              <Text style={styles.modelMeta}>
                Học {m.train_s.toFixed(6)} s · Suy luận p95{" "}
                {m.all.p95_ms.toFixed(3)} ms
              </Text>
              <Text style={styles.modelMeta}>
                Người mới · Độ chính xác @4 {percent(m.cold.precision4)}{" "}
                · NDCG@4 {m.cold.ndcg4.toFixed(4)}
              </Text>
            </View>
          </View>
        ))}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Giới hạn thực nghiệm</Text>
          <Text style={styles.sub}>
            {lab.limitations}{" "}
            ALS qua láng giềng và xếp trực tiếp bằng nhân tố có mức giao top 4
            trung bình 18,25% trên 100 hồ sơ.
          </Text>
          <Text style={styles.sub}>
            Nhận diện sản phẩm từ video: {ENABLE_EXPERIMENTAL_FRAME2SHOP ? "Thử nghiệm" : "Đang tắt"}.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Palette.background },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    backgroundColor: Palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSubtle,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  topTitle: { ...Typography.h3, color: Palette.text },
  content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: 32 },
  heroBanner: {
    backgroundColor: Palette.obsidian,
    borderRadius: Radius.xxl,
    padding: Spacing.xl,
    gap: 8,
    overflow: "hidden",
  },
  heroOrb: {
    position: "absolute",
    top: -35,
    right: -25,
    width: 130,
    height: 130,
    borderRadius: 999,
    backgroundColor: "rgba(139,92,246,0.3)",
  },
  heroTitle: { ...Typography.h1, color: Palette.white, marginTop: 2 },
  heroSub: { fontSize: 12, color: "#CBD5E1", lineHeight: 17 },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    padding: Spacing.lg,
    gap: 6,
  },
  cardTitle: { ...Typography.h3, color: Palette.text },
  sub: { fontSize: 12, color: Palette.textSecondary, lineHeight: 18 },
  modelRow: {
    padding: Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: Palette.background,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    gap: 6,
  },
  modelScore: { fontSize: 12, fontWeight: "800", color: Palette.primaryDark },
  barTrack: {
    height: 7,
    borderRadius: 99,
    backgroundColor: "rgba(15,23,42,0.08)",
    overflow: "hidden",
  },
  barFill: { height: "100%", borderRadius: 99 },
  modelMeta: { fontSize: 11, color: Palette.textSecondary },
});
