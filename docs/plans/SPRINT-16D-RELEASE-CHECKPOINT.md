# Sprint 16D · Release checkpoint and Git publication approval

Base candidate `3553820d56968b118ba1b40ed0ad290e62343459`, local branch `codex/sprint-16a-candidate`. Hosted Test `fflaqgakytndxbmrhlkt`, backend RC `3553820`. Web demo is accepted. Android device acceptance is pending: Expo Go SDK 58 loaded the Android bundle, then crashed in the Android ART JIT with native SIGSEGV before catalogue or playback could be verified. This checkpoint uses existing results only.

## Evidence and remaining limitation

[Hosted E2E ledger](SPRINT-16C-HOSTED-E2E-LEDGER.md) retains the scrubbed Gemini result and request ID, order IDs, exact media and cleanup IDs, moderation audit IDs, and read-only reconciliation. [Approved scope](SPRINT-16C-HOSTED-E2E-APPROVAL.md) remains the original approved scope. Original workspace G7–G9 evidence is preserved separately. Web production build, Android bundle export, and 18 targeted tests passed during Sprint 16C. The original G7 seed, retained applicant/approval and audit evidence, delivered/cancelled demo orders, and their A1/B1 products and images were preserved on Hosted Test.

Gemini treats keywords from both alternatives in a multi-option Vietnamese question as simultaneous requirements. The original “sổ tay hoặc bút…” request matched no catalog candidates with a correctly parsed strict 35,000 VND cap. The single-item request returned A1 at 19,000 VND in stock. Present one product intent per request. This is a retrieval limitation; no model or parser change is included.

## Demo fixtures to recreate

- **Video:** one new approved CC0 MP4 in the private bucket, uploaded via signed TUS and linked to an in-stock demo product. The tested video, its link and object were removed. Publish temporarily for Guest playback, then record the new ID/path for cleanup.
- **Checkout:** synthetic addresses for whichever buyers will run a new checkout. The two standalone addresses were removed; saved order snapshots remain. A1/B1 and their signed images are available from the retained orders, and G7 remains available. Do not recreate delivered or cancelled evidence orders.
- **Live Seller approval and moderation:** if presented live, use a newly approved disposable applicant and a disposable product/video target. The retained applicant has already been approved; A2/B2 and the moderated video were removed. Recreate spare products/PNG only if a fresh moderation or larger demo catalogue is required.

## Approval requested

Approve staging **only** the paths in the manifest below, committing on the candidate with message `feat(demo): integrate fullstack demo flows and record release checkpoint`, pushing to `origin/codex/sprint-16d-demo-release`, and opening a draft PR targeting `feat/fullstack-integration`. Verify the pushed SHA against the commit SHA. This request does not authorize a merge or changes to an existing PR. No commit, staging or push has occurred during this checkpoint.

Generated `apps/.next/`, APKs, Android bundle output, local environment files, protected vault inputs, signed URLs, raw media uploads and original-workspace Git changes are excluded. The ledger contains synthetic fixture IDs, asset hashes and sanitized evidence only. Secret review scans tracked additions and all proposed untracked manifest files for credential-shaped values, without printing matching content.

Manifest verification matched 59 proposed files and excluded 11 generated Next files. Git whitespace check passed, with zero staged paths and no secret-shaped literals in the manifest. E2E ledger SHA-256: c0a06fb545691592a1c92f1e089b91466275030f63faf4b3e599d651250d4dd7.

## Exact proposed staging manifest

- `apps/mobile/metro.config.js`
- `apps/mobile/package-lock.json`
- `apps/mobile/package.json`
- `apps/mobile/src/app/(tabs)/ai.tsx`
- `apps/mobile/src/app/(tabs)/index.tsx`
- `apps/mobile/src/app/account/addresses.tsx`
- `apps/mobile/src/app/checkout/index.tsx`
- `apps/mobile/src/app/orders/[id].tsx`
- `apps/mobile/src/app/product/[id].tsx`
- `apps/mobile/src/app/seller/apply.tsx`
- `apps/mobile/src/app/seller/index.tsx`
- `apps/mobile/src/app/shop/[id].tsx`
- `apps/mobile/src/components/ui/MobileUI.tsx`
- `apps/mobile/src/components/video/NativeVideoItem.tsx`
- `apps/mobile/src/features/store/app-store.tsx`
- `apps/mobile/src/lib/api/endpoints.ts`
- `apps/mobile/src/lib/commerce/checkout-machine.ts`
- `apps/shared/signed-tus.ts`
- `apps/web/next.config.ts`
- `apps/web/src/app/admin/don-hang/page.tsx`
- `apps/web/src/app/admin/layout.tsx`
- `apps/web/src/app/admin/nguoi-dung/page.tsx`
- `apps/web/src/app/admin/noi-dung/page.tsx`
- `apps/web/src/app/admin/page.tsx`
- `apps/web/src/app/admin/seller/page.tsx`
- `apps/web/src/app/ai/page.tsx`
- `apps/web/src/app/cua-hang/[id]/page.tsx`
- `apps/web/src/app/dang-ky-seller/page.tsx`
- `apps/web/src/app/dia-chi/page.tsx`
- `apps/web/src/app/don-hang/[id]/page.tsx`
- `apps/web/src/app/don-hang/page.tsx`
- `apps/web/src/app/gio-hang/page.tsx`
- `apps/web/src/app/page.tsx`
- `apps/web/src/app/san-pham/[id]/ProductActions.tsx`
- `apps/web/src/app/san-pham/[id]/page.tsx`
- `apps/web/src/app/san-pham/page.tsx`
- `apps/web/src/app/seller/don-hang/page.tsx`
- `apps/web/src/app/seller/layout.tsx`
- `apps/web/src/app/seller/page.tsx`
- `apps/web/src/app/seller/san-pham/page.tsx`
- `apps/web/src/app/seller/video/page.tsx`
- `apps/web/src/app/thanh-toan/page.tsx`
- `apps/web/src/app/video/[id]/page.tsx`
- `apps/web/src/app/video/page.tsx`
- `apps/web/src/components/video/ProductBottomSheet.tsx`
- `apps/web/src/components/video/RecommendedProducts.tsx`
- `apps/web/src/components/video/VideoDetailPlayer.tsx`
- `apps/web/src/components/video/VideoDetailWorkspace.tsx`
- `apps/web/src/components/video/VideoFeedItem.tsx`
- `apps/web/src/components/video/VideoProductOverlay.tsx`
- `apps/web/src/lib/__tests__/signed-tus.test.ts`
- `apps/web/src/lib/api/commerce.ts`
- `apps/web/src/lib/api/public-server.ts`
- `apps/web/src/lib/api/use-business-query.ts`
- `docs/plans/AGENT-HANDOFF.md`
- `docs/plans/BACKEND-STATE.md`
- `docs/plans/SPRINT-16C-HOSTED-E2E-APPROVAL.md`
- `docs/plans/SPRINT-16C-HOSTED-E2E-LEDGER.md`
- `docs/plans/SPRINT-16D-RELEASE-CHECKPOINT.md`
