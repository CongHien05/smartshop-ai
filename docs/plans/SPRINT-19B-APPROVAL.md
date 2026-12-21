# Sprint 19B · Scoped email, profile and native Android

Hosted Test `fflaqgakytndxbmrhlkt`, operator ADMIN. Lead authorized the procedural write freeze from 2026-12-21 04:41:40 UTC for up to 60 minutes, plus a one-time backup waiver for migrations 18–19 (T011 recovery NOT VERIFIED). No scheduler activation.

## Release scope

- Migration 18 `20261221110000_profile_signup_name.sql`, SHA-256 `9b4335def3bdaee3e0a62057af6091bcf38457768fbccf0fd61b01114f1a84b5`, preserves existing profile names and initializes only NULL names from the authenticated user's display-name metadata. No role metadata, bulk backfill or new privileges.
- Migration 19 `20261221120000_scoped_order_email_claim.sql`, SHA-256 `5e76c1576dd1fc20e99852dfdc2c2a7012faf4b311f191a807a9fd3bbeb29dd5`, filters both claim and abandonment sweep to the exact transaction-scoped event UUID when supplied. Existing global behavior and RPC ACL remain.
- One approved `migration up --remote=<pinned Session Pooler URI> --yes` for exactly migrations 18–19, followed only on success by one deployment of `api-v1-private` with JWT verification enabled. Public deployment stays as accepted. Lead approved two native redirect URLs, now deferred with the APK under the revised defense priority. Existing Auth settings remain.
- Local evidence: PostgreSQL 17.12 synthetic database applied 19 migrations. Profile initialization, existing name edit retention, Admin role isolation and scoped old-queue preservation passed. Deno Auth and one-shot tests 21/21 passed, with a lint correction and focused Auth test passing after it.

## Email E2E

One verified Buyer whose Auth email matches the newly entered DPAPI inbox, no pending email change. Old outbox ledger hash `36fb2ec4faa8bacc637281e0602a7967` across exactly six rows (one failed, five queued). No changes to those rows, including automatic pre-enable sweep. Reuse synthetic SKU `0d822e80-6d27-4dab-adf9-d4e8b6b26b3d` in Seller A shop `2d18a3a2-48a3-466b-aa95-ac2700cd1ffa`, active, stock 1, VND 1,000. Create at most one synthetic delivery address, one cart line, one COD pending order and corresponding pending outbox row. Log generated IDs immediately; checkout replay with the same key/selection must return the same order. One worker invocation scoped to the newly generated event ID, explicit count=1, same Resend Sending API key and `onboarding@resend.dev`, maximum one POST. Stop on mismatch or failure; no retry, requeue, or reassignment. Preserve order and new event for evidence. Verify inbox delivery with Lead, keep scheduler OFF.

## Android

Native app scheme `smartshopai`, package `com.smartshopai.mobile` configured locally. Short copy `C:\ss19`, shared TUS dependency `C:\shared\signed-tus.ts`, pinned SDK/Gradle reused. Prebuild and Android JS bundle succeeded; native build cancelled by Lead's priority update. APK and native redirects deferred. Expo Go is accepted for the defense. No APK produced or installed.
