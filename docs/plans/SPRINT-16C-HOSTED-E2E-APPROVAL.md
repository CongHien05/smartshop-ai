# Sprint 16C · Hosted E2E approval request

Approve one controlled Web and Android run on Hosted Test `fflaqgakytndxbmrhlkt`, starting from the accepted Hosted backend RC `3553820` and the local Sprint 16C candidate. G1–G9 remain accepted. Admin runs on Web per the approved SRS. Device and Hosted acceptance are pending.

## Fixtures to approve

- Reuse synthetic Buyer A/B, Seller A/B and the Test Admin through the approved credential channel. Approve one disposable confirmed buyer identity for the application-to-Seller journey. Approval must name its removal operator or authorize retention of that Test identity and its append-only audit trail. Leave existing accounts and roles intact.
- Add one labelled test category and four purchasable items across the two existing shops, two per shop, each with an approved PNG/JPEG and stock of at least four. Include two items below the agreed Vietnamese-dong budget for Gemini and initialize two approved licensed MP4 clips at most, one upload per client. Record exact UUIDs, owner, MIME, byte counts, hashes and private paths before use. Preserve the G7 notebook fixture.
- Approve two test shipping addresses and up to four Demo COD orders (one per shop per buyer journey), with at least one cancellable and one Seller-managed order. No payment capture.

## Mutations and acceptance

- Allow password sign-in for the named Test accounts, cart writes, addresses, checkout quote/confirm with same-key replay, one Seller application and one Admin decision, product/image management, at most two video grants and signed uploads through `/storage/v1/upload/resumable/sign`, finalize/link/publish and one moderation action per dedicated product/video fixture. Allow at most four Gemini requests against the known budget fixtures and normal Redis charges from these routes. Reuse G9 quota evidence.
- Verify Guest catalogue, signed image and playback, Buyer checkout/order ownership and retry, Seller stock/order transitions and cross-shop denial, Web Admin approval/moderation and Mobile/Web Gemini plus Recommendation. Verify no production traffic, Frame2Shop Gated OFF and V6.1 safe area/44×44 targets. Multi-chunk resume needs an additional licensed fixture larger than 6 MiB and separate inclusion in this manifest.
- Freeze the execution ledger with newly created account, row and object IDs and expected results. Revoke visibility before cleanup, wait for signed URLs to expire, then remove only exact authorized test IDs/paths after verifying ownership and dependencies. Retain append-only audit entries and delivered demo orders unless their exact teardown is separately approved. Stop on mismatch or unexpected writes. No migration, policy, credential, model, or deployment change.

