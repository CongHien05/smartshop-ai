// Kiểm nội dung JSX và dữ liệu đóng gói. Các thành phần native dùng thẻ thay thế trong phép kiểm văn bản.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createRequire } = require("node:module");
const { test } = require("node:test");
const root = path.resolve(__dirname, "../..");
const evidence = JSON.parse(
  fs.readFileSync(path.join(root, "ml/reports/lab.json")),
);
for (const platform of ["web", "mobile"]) {
  test(
    "Lab " + platform + " hiển thị số liệu đúng phiên bản đã công bố",
    () => {
      const app = path.join(root, "apps", platform);
      const requireApp = createRequire(path.join(app, "package.json"));
      const react = requireApp("react");
      const ts = requireApp("typescript");
      const bundled = requireApp("./src/lib/lab-results.json");
      assert.deepEqual(bundled, evidence);
      const file = platform === "web"
        ? "src/app/ai-lab/page.tsx"
        : "src/app/research/ai-lab.tsx";
      const code =
        ts.transpileModule(fs.readFileSync(path.join(app, file), "utf8"), {
          compilerOptions: {
            module: ts.ModuleKind.CommonJS,
            jsx: ts.JsxEmit.ReactJSX,
            esModuleInterop: true,
          },
        }).outputText;
      function localRequire(id) {
        if (id === "@/lib/lab-results.json") return bundled;
        if (id === "@/lib/evidence/frame2shop-adapter") {
          const adapter = fs.readFileSync(path.join(app, "src/lib/evidence/frame2shop-adapter.ts"), "utf8");
          const output = ts.transpileModule(adapter, {
            compilerOptions: { module: ts.ModuleKind.CommonJS },
          }).outputText;
          const adapterExports = {};
          new Function("exports", output)(adapterExports);
          assert.equal(adapterExports.ENABLE_EXPERIMENTAL_FRAME2SHOP, false);
          return adapterExports;
        }
        if (id === "react-native") {
          return {
            View: "div",
            Text: "span",
            ScrollView: ({ children }) =>
              react.createElement("div", null, children),
            TouchableOpacity: ({ children }) =>
              react.createElement("button", null, children),
            StyleSheet: { create: () => ({}) },
          };
        }
        if (id === "react-native-safe-area-context") {
          return { SafeAreaView: "main" };
        }
        if (id === "@/theme/tokens") {
          return {
            Palette: {},
            Typography: {},
            Radius: {},
            Spacing: {},
            Shadows: {},
          };
        }
        if (id === "expo-router") return { router: {} };
        if (id === "@expo/vector-icons") return { Ionicons: () => null };
        if (id.startsWith("@/components/layout/")) return () => null;
        if (id === "next/link") return "a";
        return requireApp(id);
      }
      const exports = {};
      new Function("require", "exports", code)(localRequire, exports);
      const { renderToStaticMarkup } = requireApp("react-dom/server");
      const html = renderToStaticMarkup(react.createElement(exports.default));
      const visible = html.replace(/<[^>]+>/g, "");
      if (platform === "mobile") assert.ok(visible.includes("Frame2Shop: Đang tắt."));
      for (
        const value of [
          evidence.version,
          evidence.dataset,
          evidence.limitations,
          "18,25%",
        ]
      ) assert.ok(visible.includes(value), value);
      const pct = (n) =>
        platform === "web"
          ? n.toLocaleString("vi-VN", {
            style: "percent",
            maximumFractionDigits: 2,
          })
          : (100 * n).toFixed(2).replace(".", ",") + "%";
      for (const m of evidence.models) {
        for (
          const value of [
            m.name,
            m.description,
            pct(m.all.precision4),
            pct(m.all.recall4),
            m.all.ndcg4.toFixed(4),
            pct(m.all.coverage),
            m.train_s.toFixed(6),
            m.all.p95_ms.toFixed(3),
            pct(m.cold.precision4),
            m.cold.ndcg4.toFixed(4),
          ]
        ) assert.ok(visible.includes(value), value);
      }
    },
  );
}
