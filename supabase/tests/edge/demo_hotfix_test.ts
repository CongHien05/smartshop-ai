import { deepEqual, doesNotMatch, equal, match } from "node:assert/strict";
import { explainRecommendation } from "../../../apps/shared/recommendation-explanation.ts";
import { signupConfirmationRedirect } from "../../../apps/shared/signup-confirmation.ts";
import { confirmationResponse } from "../../functions/auth-confirmation/response.ts";

Deno.test("Recommendation explains only the returned strategy and fallback", () => {
  match(
    explainRecommendation({
      strategy: "content",
      personalized: true,
      fallback_reason: null,
    }),
    /lịch sử đơn đã giao · Cá nhân hóa/,
  );
  match(
    explainRecommendation({
      strategy: "popularity",
      personalized: false,
      fallback_reason: "NO_CONTENT_MATCH",
    }),
    /phổ biến.*Không tìm thấy nội dung tương đồng/,
  );
  match(
    explainRecommendation({
      strategy: "recent",
      personalized: false,
      fallback_reason: "NO_ELIGIBLE_SIGNAL",
    }),
    /sản phẩm mới.*Chưa có tín hiệu/,
  );
  doesNotMatch(
    explainRecommendation({
      strategy: "recent",
      personalized: false,
      fallback_reason: "arbitrary-untrusted",
    }),
    /arbitrary-untrusted/,
  );
});

Deno.test("Local and Expo Go signup redirects use the reachable project page", () => {
  const origin = "https://fflaqgakytndxbmrhlkt.supabase.co";
  const hosted = origin + "/functions/v1/auth-confirmation";
  deepEqual([
    signupConfirmationRedirect(origin, "http://localhost:3000/dang-nhap"),
    signupConfirmationRedirect(
      origin,
      "exp://192.168.1.7:8081/--/auth/confirm-email",
    ),
    signupConfirmationRedirect(origin, "https://demo.example/dang-nhap"),
    signupConfirmationRedirect(origin, "smartshopai://auth/confirm-email"),
  ], [hosted, hosted, "https://demo.example/dang-nhap", hosted]);
});

Deno.test("Confirmation feedback is public, non-cacheable and never echoes query tokens", async () => {
  const base = "https://example.test/functions/v1/auth-confirmation";
  const response = confirmationResponse(
    new Request(base + "?code=fake-private-token"),
  );
  equal(response.status, 200);
  equal(response.headers.get("cache-control"), "no-store");
  const text = await response.text();
  match(text, /Quay lại ứng dụng/);
  doesNotMatch(text, /fake-private-token/);
  const error = confirmationResponse(
    new Request(
      base + "?error_code=otp_expired&error_description=fake-private-token",
    ),
  );
  match(await error.text(), /hết hạn/);
  equal(
    confirmationResponse(new Request(base, { method: "POST" })).status,
    405,
  );
});
