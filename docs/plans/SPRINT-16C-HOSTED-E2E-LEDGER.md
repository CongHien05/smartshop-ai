# Sprint 16C · Frozen Hosted Test fixture ledger

Approved scope file SHA-256 `f5db647fd43fed13b72b3fa4fa86bf5da1a0c5d61b7de41ac80511c026737c05`. Target `fflaqgakytndxbmrhlkt`, Hosted backend `3553820`. Before mutations, direct Test Session Pooler TLS/role/identity matched; approved buyers' carts empty, fixed category and applicant absent, G7 product active.

| Identity | Exact Hosted ID |
|---|---|
| Buyer A | `01ed37eb-e679-4d23-91c0-f20b6f3f17b0` |
| Buyer B | `b51cf237-8031-47aa-ac4b-0625b2194da9` |
| Seller A / Shop A | `32e86201-2294-45a4-9ecd-42bef3340744` / `2d18a3a2-48a3-466b-aa95-ac2700cd1ffa` |
| Seller B / Shop B | `1bbdcb77-1a0a-41e6-a1f1-627fc892d704` / `9ed3988f-c9bf-4a7b-92e2-e2e95f18e3a0` |
| Admin | `cbd361b6-d0ba-452b-9b44-cc670a3c9d6e` |
| Disposable buyer to retain | `s16c-demo-applicant@example.test`; Auth UUID and Seller application/shop from API, record immediately |

Category `16c00000-0000-4000-8000-000000000001`, slug `s16c-demo`, label `Sprint 16C Demo`.

| SKU label | Shop | VND | Opening stock |
|---|---|---:|---:|
| S16C Sổ tay giấy tái chế | A | 19000 | 8 |
| S16C Hộp bút để bàn | A | 65000 | 8 |
| S16C Bút đánh dấu trang | B | 29000 | 8 |
| S16C Giá đỡ sách | B | 75000 | 8 |

Four product IDs, image grant paths and image row IDs are API-assigned. Image starts from the accepted original G7 PNG (4,148 bytes, SHA-256 `4376dbfef4b27a323791810ed0405122be4c3ed7508d95478465920f6ccd068d`); create four new exact paths `smartshop-media/shops/{shop}/products/{product}/{provider UUID}.png`, without overwrite. Preserve original G7 row/object. At most two MP4 grant paths `smartshop-media/videos/{shop}/{video}/1128375.mp4`, using approved CC0 fixture `demo-cc0-fallback.mp4` (1,128,375 bytes, SHA-256 `0cd83d944a6ca7822b4a8306cecc60a36e859b041f6702c6a1ad9ead78924451`). Bind exact paths before transfer. Use one per available approved client, no quota benchmark.

Two synthetic shipping addresses, one per existing buyer; up to four Demo COD orders, one per shop per buyer. Planned Buyer A Shop A delivery and Buyer B Shop B cancellation, one exact same-key replay per selected order. Retain new applicant, delivered order(s) and append-only audit. Gemini maximum 4 requests with budget strictly below 35,000 VND; two planned prompts, one per available client. No payments, APK, Git publication or policy changes.

## Execution


- Baseline ledger SHA-256 ef19f0dfa1b3d11434469ca731e94e0769047444f1bb2237ae8fa175c753e934. Web Guest BFF catalogue 200 and anonymous cart 401. Category 16c00000-0000-4000-8000-000000000001 inserted once through guarded TLS executor.
- Web sign-in admin stopped, HTTP 403, code FORBIDDEN.
- Five existing Test accounts signed in through Web BFF, HTTP 200 with expected identities and roles.
- Synthetic buyer Auth create stopped, HTTP 401, code UNAVAILABLE.

- Stop verification via Test Session Pooler, TLS and explicit read-only. Frozen category exists. Synthetic buyer count 0, products in frozen category 0, existing Buyer A/B cart item count 0, G7 product remains active. No further Hosted mutations. Android Expo Go loaded the SDK 58 bundle; device UI acceptance remains pending.
- 16D Auth Admin SDK returned ID 66c4732a-4f9a-4f93-84cf-9c39b35a3561 for authorized synthetic email s16c-demo-applicant@example.test; confirmed=True.
- Application 25b15318-69f6-497b-82ea-897248da3f2b, owner 66c4732a-4f9a-4f93-84cf-9c39b35a3561, pending.
- Admin approved application 25b15318-69f6-497b-82ea-897248da3f2b through Web; retain identity and append-only audit.
- Seller promotion verified through authoritative /me; Admin lists 200, unauthorized Buyer Admin/Seller routes 403.
- Product A1 d0e1d7a1-f6c6-4c9e-8a05-64c7c1270ba3, shop 2d18a3a2-48a3-466b-aa95-ac2700cd1ffa, VND 19000, stock 0 draft.
- PNG path bound smartshop-media/shops/2d18a3a2-48a3-466b-aa95-ac2700cd1ffa/products/d0e1d7a1-f6c6-4c9e-8a05-64c7c1270ba3/4a2674d9-e1db-498a-9e52-948e0a9ed06e.png for A1 before upload.
- PNG created HTTP 200 smartshop-media/shops/2d18a3a2-48a3-466b-aa95-ac2700cd1ffa/products/d0e1d7a1-f6c6-4c9e-8a05-64c7c1270ba3/4a2674d9-e1db-498a-9e52-948e0a9ed06e.png.
- Product A1 active stock 8; image row 640e7b98-9425-49af-8fbf-2f2236fb3dec, position 0.
- Product A2 5e5464d9-126a-4d85-a633-7ec006df5961, shop 2d18a3a2-48a3-466b-aa95-ac2700cd1ffa, VND 65000, stock 0 draft.
- PNG path bound smartshop-media/shops/2d18a3a2-48a3-466b-aa95-ac2700cd1ffa/products/5e5464d9-126a-4d85-a633-7ec006df5961/c1c9fc71-3ba4-4c79-8995-cfd079433efc.png for A2 before upload.
- PNG created HTTP 200 smartshop-media/shops/2d18a3a2-48a3-466b-aa95-ac2700cd1ffa/products/5e5464d9-126a-4d85-a633-7ec006df5961/c1c9fc71-3ba4-4c79-8995-cfd079433efc.png.
- Product A2 active stock 8; image row 60ca2b02-f055-43fe-93c8-b15fb1c06dee, position 0.
- Product B1 e3b7f960-0ea3-4b75-8b97-e6662ebe0df0, shop 9ed3988f-c9bf-4a7b-92e2-e2e95f18e3a0, VND 29000, stock 0 draft.
- PNG path bound smartshop-media/shops/9ed3988f-c9bf-4a7b-92e2-e2e95f18e3a0/products/e3b7f960-0ea3-4b75-8b97-e6662ebe0df0/f87324d4-b335-4b6a-9e0e-45626b7a73b9.png for B1 before upload.
- PNG created HTTP 200 smartshop-media/shops/9ed3988f-c9bf-4a7b-92e2-e2e95f18e3a0/products/e3b7f960-0ea3-4b75-8b97-e6662ebe0df0/f87324d4-b335-4b6a-9e0e-45626b7a73b9.png.
- Product B1 active stock 8; image row 12a0391c-14a1-4823-aac0-413256556938, position 0.
- Product B2 ff53a000-bf51-4091-8797-b2b383c80121, shop 9ed3988f-c9bf-4a7b-92e2-e2e95f18e3a0, VND 75000, stock 0 draft.
- PNG path bound smartshop-media/shops/9ed3988f-c9bf-4a7b-92e2-e2e95f18e3a0/products/ff53a000-bf51-4091-8797-b2b383c80121/09064778-1db2-42e3-946d-aa2c184a60e3.png for B2 before upload.
- PNG created HTTP 200 smartshop-media/shops/9ed3988f-c9bf-4a7b-92e2-e2e95f18e3a0/products/ff53a000-bf51-4091-8797-b2b383c80121/09064778-1db2-42e3-946d-aa2c184a60e3.png.
- Product B2 active stock 8; image row f2f57460-c069-423a-b3b4-c0c5850edb69, position 0.
- Catalogue: four public products with PNG hash verified; Seller B list excludes Shop A fixtures.
- Synthetic address d4fbe499-16e7-464e-add7-d700dd96e311 for Buyer A / Shop A.
- Cart item 6db8d780-6d64-4664-b730-1b5966e5e657 for Buyer A / Shop A, quantity 1.
- Demo COD order 1953badb-d369-4cae-b570-2f67d94b9d98 for Buyer A / Shop A, VND 19000, state succeeded.
- Synthetic address 2cc31c09-1a50-4d29-b2d9-4635a64506e7 for Buyer B / Shop B.
- Cart item 4b92b384-012b-4fec-aae5-b8efc967839a for Buyer B / Shop B, quantity 1.
- Demo COD order 6bb35ca4-bc74-4d8b-b2fb-6b299341af1b for Buyer B / Shop B, VND 29000, state succeeded.
- Retain delivered order 1953badb-d369-4cae-b570-2f67d94b9d98; confirmed, shipping and delivered OK. Same-key replay and cross-buyer/cross-shop isolation passed.
- Buyer B cancelled 6bb35ca4-bc74-4d8b-b2fb-6b299341af1b; same-key replay and cross-role reads verified.
- Recommendation Web returned 4 in-stock items; strategy content.
- Web video grant generated ID 423c8d55-6df3-4c1a-9389-5c23c8e0e341, exact path smartshop-media/videos/2d18a3a2-48a3-466b-aa95-ac2700cd1ffa/423c8d55-6df3-4c1a-9389-5c23c8e0e341/1128375.mp4, linked fixture candidate d0e1d7a1-f6c6-4c9e-8a05-64c7c1270ba3, expiry 2026-12-20T17:40:13.7300000+00:00.
- Web TUS wrote exact object smartshop-media/videos/2d18a3a2-48a3-466b-aa95-ac2700cd1ffa/423c8d55-6df3-4c1a-9389-5c23c8e0e341/1128375.mp4; HEAD offset 0; no overwrite.
- Video 423c8d55-6df3-4c1a-9389-5c23c8e0e341 published with only A1 d0e1d7a1-f6c6-4c9e-8a05-64c7c1270ba3; technical CC0 content.
- Web playback 200, TTL 300 seconds, correct Range 206 bytes, expires 2026-12-20T17:15:22.7110000+00:00. Nonzero-offset TUS resume not verified.

- New applicant email confirmed and seller role verified via read-only lookup. Application 25b15318-69f6-497b-82ea-897248da3f2b approved and generated shop bb84d377-04b6-42b6-95d8-a64ae7bf7426. Existing G7 product still active.
- 16D stop: one Web Gemini request returned HTTP 200 but failed the combined answered/nonempty/in-stock/strictly below 35,000 VND assertions. The response payload was not retained; there was no retry. Fixture video 423c8d55-6df3-4c1a-9389-5c23c8e0e341 remains public in Test. Admin moderation, Android journey and exact cleanup were not executed after the stop.
- Gemini original diagnostic replay (local, zero provider calls): parser resolves max VND 35000 exclusive, ANDs 18 fallback keywords from both alternatives and narrative, and selects zero matching fixture candidates. Thus pre-provider no_match/empty results explain original status and count criterion failures, not price overflow. Retry targets A1 only.
- Gemini controlled retry only (total 2 of 4 maximum), sanitized response {"http":200,"request_id":"e201d16f-e701-4a71-9dfe-7d2fdb590444","status":"answered","count":1,"criteria":{"answered":true,"nonempty":true,"expected_fixture":true,"below_35000_vnd":true,"in_stock":true},"products":[{"id":"d0e1d7a1-f6c6-4c9e-8a05-64c7c1270ba3","price":"19000","in_stock":true,"currency":"VND"}]}.
- Admin Web moderation recorded for exact product 5e5464d9-126a-4d85-a633-7ec006df5961; authorized action once.
- Admin A2 moderation verified with Guest 404; existing checkout products untouched.

- Admin Web moderation recorded once for video 423c8d55-6df3-4c1a-9389-5c23c8e0e341.
- Confirmed Guest 404 for moderated video and Seller-hidden B2. Exact row/object removals wait for signed URLs to expire.
- Android device check: Expo SDK 58 bundle served to AVD through `10.0.2.2`; Expo Go initially exited with LOW_MEMORY. In the read-only 4096 MB AVD it received the bundle, then stopped before catalogue/playback could be exercised. Android crash buffer identifies native SIGSEGV in `libart.so` on its JIT thread. No SmartShop APK was built, and no app JavaScript error was observed. Stop-device evidence, not an Android acceptance pass.
- Admin audits retained: product hide f942b592-f85a-4066-bb73-3fb21227cb2b and video hide aab8dcec-369b-46cd-9fb5-143a26497732. A2 and video Guest routes returned 404; Seller B also hid unused B2 and Guest returned 404.
- Cleanup boundary 2026-12-20 17:30:44.515709 UTC (latest visibility revocation + 306 s). Exact hashes of both unused PNGs and the one video object matched. Plan removes only A2/B2, their two images, the new video/link, the three exact objects and two synthetic address rows. Both orders keep their shipping snapshots, product references A1/B1 and their PNGs. Category, applicant, promotion and moderation audit remain.

- Guarded post-TTL cleanup committed. Removed exact two unused product rows and image rows, one video and link, two synthetic address rows. Orders, references, identities and audits retained.
- Storage API removed only exact object smartshop-media/shops/2d18a3a2-48a3-466b-aa95-ac2700cd1ffa/products/5e5464d9-126a-4d85-a633-7ec006df5961/c1c9fc71-3ba4-4c79-8995-cfd079433efc.png, HTTP 200.
- Storage API removed only exact object smartshop-media/shops/9ed3988f-c9bf-4a7b-92e2-e2e95f18e3a0/products/ff53a000-bf51-4091-8797-b2b383c80121/09064778-1db2-42e3-946d-aa2c184a60e3.png, HTTP 200.
- Storage API removed only exact object smartshop-media/videos/2d18a3a2-48a3-466b-aa95-ac2700cd1ffa/423c8d55-6df3-4c1a-9389-5c23c8e0e341/1128375.mp4, HTTP 200.
- Final TLS/READ ONLY reconciliation passed: zero exact targeted rows/objects; both orders and their shipping snapshots/product references, confirmed synthetic buyer, G7 product, and two moderation audit events retained.
