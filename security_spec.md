# Security Specification — AIRROOM for Students

## 1. Data Invariants
1. **Owner-Only Profile & Subcollections**: `/users/{userId}` and its subcollections (`studySessions`, `savedStations`, `collectedAlbums`) are strictly readable and writable only by the authenticated owner `request.auth.uid == userId`, with optional salted SHA-256 `securityChallenge` verification stored on the profile.
2. **Server-Time Integrity**: `createdAt`, `updatedAt`, `completedAt`, and `purchasedAt` must equal `request.time`.
3. **Bounded Session Coin & Co-Op Bonus Credit**: Completed study sessions award `durationMinutes * 2` base coins (for `5..180` min) plus an optional `coopBonusCoins` (`0..45`) only when `coopPeerCount >= 1`, capping session credit at `405` coins.
4. **Course & Sleeve Stamp Bounds**: `StudentProfile.courses` is bounded to `<= 24` map entries; `CollectedAlbum.milestoneStamps` is bounded to `<= 30` map entries and may only be added via authenticated owner updates alongside `isValidCollectedAlbum`.
5. **Winter Gift Single Integrity**: Only the designated one-track seasonal single (`winter-gift-billie-eilish-come-out-and-play`) may be created free with `source == 'winter-gift'` once per account; all other free albums require starter playlist rules or a verified streak milestone claim.
6. **No Blanket List or Client Query Delegation**: Every `allow list` verifies `resource.data.uid == request.auth.uid`, and `isValidId` guards document path parameters.
7. **Exclusive Promo Vinyl Integrity**: Zero-price `promo-custom` editions and `customPressings` (`<= 16` bounded variants, optional `pictureDiscUrl <= 45000` chars) are strictly locked to **Bea and her Business (2023-2025)** (`dz-917889481`), attached directly to the original album (`album-dz-917889481`); the one-time `BE(T)A_TESTER` redemption requires atomically setting `betaTesterUsed: true` (`false -> true` only), preventing replay or reversion.
8. **PLAYLIST_2026 Custom Playlist Disc Integrity**: Zero-price `playlist-disc-2026` creation requires atomically setting `playlist2026Used: true` (`false -> true` only) on the owner's profile, enforces `<= 45000`-char compressed JPEG/WebP cover art (or `<= 512`-char URL) and `<= 50` inline tracks on the parent document, and stores overflow tracks (`51..1000`) atomically in owner-only immutable `trackChunks` subcollection docs (`1..50` tracks each) guarded by `existsAfter(...)`.

## 2. The "Dirty Dozen" Payloads (Expected `PERMISSION_DENIED`)
1. Unauthenticated read or write to `/users/{uid}`.
2. User A attempting `get`, `create`, or `update` on `/users/{userB}`.
3. Writing a malformed `securityChallenge` (non-hex `answerHash`, short salt, or extra fields).
4. Profile update injecting an undeclared ghost field (`isAdmin: true`) via Shadow Update.
5. Study session claiming `coopBonusCoins: 45` with `coopPeerCount: 0` or missing.
6. Study session claiming `coinsEarned: 999` exceeding `durationMinutes * 2 + 45`.
7. Profile update incrementing `coins` by `+500` in Action 1 without `completedSessions == existing().completedSessions + 1`.
8. Profile update injecting `courses` with `> 24` items or invalid non-list type.
9. Collected album update attempting to alter `pricePaid` without corresponding `users/{uid}` coin deduction.
10. Collected album update injecting `> 30` entries into `milestoneStamps`.
11. Creating a `studySessions` doc with client-forged `completedAt` timestamp != `request.time`.
12. `list` query on `/users` (collection list denied) or `/users/{userB}/studySessions`.
