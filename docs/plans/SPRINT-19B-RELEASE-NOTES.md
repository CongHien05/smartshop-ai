# SmartShop AI · Demo release candidate

## Accepted evidence

- Web/Mobile Auth/RBAC, catalogue, cart/COD checkout, Seller/Admin workflows, reviews, video and Recommendation reuse accepted Sprint 16–18 evidence. Expo Go on physical Android was accepted for the defense. Data seeded for the defense remains retained, including 30 products, 6 videos, orders and reviews.
- Hosted Test `fflaqgakytndxbmrhlkt` journal 19. Migration 18 initializes a missing profile name from bounded authenticated signup metadata; existing names and business roles are preserved. Migration 19 permits exact-ID email claims while leaving the preexisting queue untouched.
- PostgreSQL isolated synthetic migrations 19/19 and focused profile/claim SQL PASS. Deno Auth/one-shot 21/21, Resend diagnostic tests 2/2, focused recheck after lint correction PASS. Web and Mobile typecheck and changed-file lint PASS.
- Private Edge version 3 ACTIVE, JWT verification true; public version 2 ACTIVE, JWT verification false. No privilege expansion, FORCE RLS preserved. T011 recovery NOT VERIFIED under Lead's Test-only backup waiver.
- Actual hosted email test: new pending COD order `57355788-bb54-49db-9090-ee76dc40ccb0`, one event `2deaae66-61c3-467e-8e25-554bd83953dc`, one POST, accepted (receipt `01a296f8-1f19-7e22-9619-27edabe60c65`); Lead verified inbox receipt. Checkout replay returned same order. Existing six rows (1 failed, 5 queued) preserved exactly, hash `36fb2ec4faa8bacc637281e0602a7967`. Final outbox totals 1 accepted, 1 failed, 5 queued. Buyer profile name present and persisted on re-login. New SKU stock 0 and Buyer cart empty. Scheduler OFF, no worker/resolver process. Closed maintenance at 2026-12-21 05:01:12.179 UTC.

## Deferred for defense

- Scheduler stays OFF while using the Resend testing sender, which only permits the account-owner inbox. Live customer email delivery requires a verified production sender/domain, approval and an explicit historical-event handling plan. Old events must not be requeued or reassigned.
- Native Android APK and two approved native Auth redirect URLs deferred at Lead's priority update. Local short-path prebuild and JS bundle succeeded, Gradle was stopped before APK completion. Continue with accepted Expo Go workflow and manual email confirmation.
- Gemini Android returned an actual answer in Expo Go after Lead reconnected ADB. The first Karatsu tap showed the Expo developer menu with no answer; no matching Gateway logs were available. Lead approved one replacement tap, which activated the quick query “Giày chạy bộ” and returned “Hiện chưa có sản phẩm phù hợp với yêu cầu của bạn.” Android response path demonstrated; the Karatsu under 35,000 VND criterion remains NOT VERIFIED. No further request sent. Hosted Gemini passed previously; known multi-option parsing limitation remains. Frame2Shop gated OFF.

## Git integration plan

Source branch `codex/sprint-19a-order-email`, contains the reviewed checkpoints `1a99954`, `d314550e`, `f2b8c114`, `24715c0`, `6f4a04c`, Mobile contributor `ca13aee` and Sprint 19B candidate `5d201d17`. Remote `main` at `07c86aa216e7f15405fe7415dfae44a53e6b98aa` is an ancestor. PR #22 and #23 were verified Open/Draft, head `1a9995488440b4bf989a06619825138fa90da5df` and `d314550e5c36699ebd49dbf935f0b6d214d416af` respectively, both ancestors of the release candidate. Release diff path check found no generated APK, vault, actual dotenv or raw dataset additions. Nine credential regex matches were reviewed as documented DSN templates and synthetic loopback/test DSNs.

After Lead's explicit publication approval, push the final clean checkpoint to its feature branch using CongHien05, verify remote SHA, open a Draft final release PR targeting main and verify its full ancestry and checks. After explicit merge approval, use a merge commit to preserve contributor history, verify final main SHA and feature freeze. A merge into main may mark PR #22 merged through ancestry; do not edit or close PR #22/#23 manually. No Git publication or merge performed yet.
