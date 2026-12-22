# AIRROOM Store, Shelf & Booth Polish Plan

This update streamlines the Record Store, Record Shelf, Weekly Wrapped modal, top navigation bar, and Booth vinyl playback around faster loading, clean metadata deduplication, and faithful hardware realism. Users get snappier daily crate curation capped at two manual refreshes per day, cleaner top navigation breathing room, an unpinned-by-default shelf workflow, a warm cream turntable slipmat, and Booth playback that always auto-selects the highest real unlocked vinyl tier.

## User Review & Critical Decisions

> [!IMPORTANT]
> Your three Phase 1 preferences are locked in below. One backend security schema sync is flagged for deployment readiness during execution.

- **Confirmed — Daily Store Curation Limit (`1 initial load + 2 manual refreshes/day`)**: Each local calendar day starts with 1 automatic daily Store load (`refreshCount = 0`) and allows up to **2 manual Refresh Picks actions** (`refreshCount` up to `2`). Remaining daily refreshes display clearly in the Store header and lock cleanly until midnight local time.
- **Confirmed — Icon Spacing Target (`Top navigation bar icons across the top of the app`)**: Added horizontal breathing room applies to both the desktop navigation capsule dock and the top-right coin/account/mobile navigation cluster so icons never feel cramped or collide during hover label expansion.
- **Confirmed — Booth Pressing Behavior (`Always auto-pick best available unlocked tier in Booth`)**: The Booth automatically selects the highest-tier pressing that is both **verified available** for the playing album/track and **unlocked** by the user, strictly in descending order (`Liquid` > `Splatter` > `Translucent` > `Color` > `Black`), without forcing unavailable Studio color presets or requiring manual overrides.
- **Deployment Note — Firestore Schema & Rules Sync**: Persisting `dailyStoreState.refreshCount` for signed-in students requires adding `refreshCount` to the profile blueprint and adding a narrow monotonic counter update branch to Firestore security rules alongside rule validation and deployment.

---

## 1. Overview & Core Concept

- **What It Does**: Speeds up both Daily Record Store generation and Record Shelf Pressing Progression lookups, enforces real-pressing integrity across Shelf and Booth, removes shelf auto-pinning clutter, tidies the top navigation and Weekly Wrapped empty state, and swaps the Booth platter mat beneath translucent vinyl to a warm cream felt slipmat.
- **Target Audience & Context**: Students curating albums with study-earned coins, managing vinyl pressings on their Record Shelf, reviewing Weekly Wrapped stats, and spinning records in the study Booth.
- **Key Value**: Eliminates multi-second stalls in Store curation and Shelf inspection, prevents duplicate "double" pressing entries from cluttering tier lists, guarantees the Booth spins real collectible editions instead of synthetic colors, and refines visual craft across the header and turntable deck.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Daily Record Store Curation & Refresh Budget**
   - Opening the Record Store performs the automatic initial daily curation immediately (`1` initial load, no refresh charge).
   - A compact counter near the **Refresh Picks** button shows remaining manual refreshes (`2 left today`, `1 left today`, `Daily limit reached`).
   - Clicking **Refresh Picks** excludes the current crate's albums so the refreshed slate delivers fresh recommendations in seconds, increments the daily counter (`0 -> 1 -> 2`), and disables further refreshes for the day once `2/2` are used.
2. **Record Shelf & Pressing Progression Inspection**
   - Buying an album in the Record Store or claiming a milestone edition adds it to the shelf **unpinned by default** (`isPinned: false`), leaving existing pinned shelf slots undisturbed (completing tracks on an already-pinned partial album preserves its pinned status).
   - Opening an album sleeve displays **Pressing Progression** nearly instantaneously when cached or after a single fast parallel lookup.
   - Each of the 5 tiers (`Classic Black`, `Colored`, `Translucent`, `Splatter`, `Liquid-Filled`) and the **Verified Editions** row show strictly unique, deduplicated editions—eliminating "double" entries caused by slightly different wording or overlapping sources.
3. **Weekly Wrapped & Top Navigation**
   - Opening the Weekly Wrapped recap with fewer than the threshold of completed sessions shows the helpful study-session guidance without any `Preview Sample (DBti-4055)` button.
   - Across the top navigation bar, icons in both the dark segmented capsule dock and the right-hand mobile/account action strip sit with balanced horizontal spacing (`gap-2` in the dock, `gap-2.5` to `gap-3` in the right cluster) and comfortable button hit-targets.
4. **Booth Turntable & Cream Slipmat**
   - Playing any record in the Booth or Fullscreen Showcase automatically chooses the best available & unlocked pressing tier (`Liquid` > `Splatter` > `Translucent` > `Color` > `Black`) verified for that release.
   - Whenever a translucent, crystal-clear, smoky, or liquid-filled vinyl disc spins on the platter, a matte warm **cream** felt slipmat (`#F6EFE0` / `#EADFC9`) with crisp concentric stitched rings sits cleanly beneath the translucent resin instead of an album-art rainbow gradient.

### Visual Identity & Theme

- **Aesthetic Direction**: Warm archival record shop meets minimalist analog hi-fi hardware—restrained paper/obsidian surfaces paired with tactile physical media metaphors.
- **Color Palette & Mood**:
  - Top capsule dock retains obsidian charcoal (`#1E221F`) with expanded padding rhythm so active white pill highlights and icon neighbors breathe cleanly.
  - Cream turntable slipmat uses warm unbleached felt cream (`#F6EFE0` core radial gradient to `#EAE0C8` edge shadow, `#D8CCB2` subtle concentric felt stitching) so clear/translucent vinyl hues tint organically over neutral felt without color muddiness.
- **Component Styling & Typography**: Preserve tabular numerals (`tabular-nums`) for daily refresh counts, unlock ratios (`X / Y unlocked`), and timer readouts; maintain strict single-badge restraint per Pressing card without decorative pill clutter.
- **Interactive Feedback & Motion**: Smooth loading skeleton/transition while Pressing Progression resolves once per album, instant cache hit on revisit, and clear disabled button tooltip when the 2x/day Store refresh quota is exhausted.

---

## 3. Key Product Decisions & Trade-Offs

- **Fast Store Grid vs. Deep Exhaustive Tier Search at Curation Time**
  - *Chosen Approach*: During 5-card Daily Store generation, batch all 5 candidate lookups concurrently with tighter per-album network budgets, skip slow sequential MusicBrainz retries and grounded Gemini web-search falls during initial store curation, and compute full 5-tier Pressing Progression cleanly when an album is inspected or opened on the Shelf (backed by shared client + server caches).
  - *Why*: Sequential 1.15s-throttled MusicBrainz queries + grounded web searches multiplied across multiple candidate batches were the main cause of multi-second Store stalls. Fast Discogs + Vault lookups still surface featured special pressings immediately on store cards while keeping curation crisp.
  - *Alternatives Considered*: Keeping full deep pressing resolution on all 5 daily store offers sequentially; rejected because it blocks UI rendering for 10–25+ seconds.

- **Strict Deduplication Signature vs. Raw Label String Comparison**
  - *Chosen Approach*: Normalize pressing variants across server merging and 5-tier client bucketing using a composite identity key (`canonical pressing type + translucent finish + primary/secondary color hex + normalized core descriptors + vault tag`), preferring richer source entries (e.g., Vault / full release metadata) when duplicates collide.
  - *Why*: Previously, primary Discogs metadata, master version lists, and specialty vaults often emitted both `"Crystal Clear"` and `"Clear Vinyl"`, or both primary and variant copies of the exact same liquid pressing, creating visual "doubles" in Pressing Progression.
  - *Alternatives Considered*: Hiding the Verified Editions list entirely; rejected because multi-color albums (e.g., two genuine colored pressings within the Color tier) remain valuable once actual duplicates are stripped.

- **Strict Booth Auto-Priority vs. Global Studio Color Override**
  - *Chosen Approach*: Always resolve the Booth disc from the track/album's verified available pressings intersected with unlocked pressing tiers in order `liquid > splatter > translucent > color > black`, ignoring synthetic Studio Settings color overrides when an album lacks a matching real pressing.
  - *Why*: Enforces authentic collector progression—buying higher pressing tiers in the Store directly upgrades what spins in the Booth without allowing global preset dropdowns to spoof Liquid or Splatter editions on standard black releases.
  - *Alternatives Considered*: Allowing Studio Settings to override uncollected albums while restricting owned ones; rejected because user explicitly requested strict real-availability priority everywhere in the Booth.

- **Dual Cloud + Guest Refresh Quota Tracking**
  - *Chosen Approach*: Store `refreshCount` alongside `dateKey` inside `dailyStoreState` in both guest browser storage and the signed-in student profile document, guarded by server-validated Firestore security rules (`0 -> 1 -> 2` monotonic increment per `dateKey`).
  - *Why*: Prevents simple page reloads from bypassing the twice-daily manual refresh cap while keeping the automatic first daily load free (`refreshCount = 0`).

---

## 4. Technical Architecture & Data Strategy

### System & Data Flow Diagram

```
┌────────────────────────────────────────────────────────────────────────────┐
│                           TOP NAVIGATION BAR                               │
│   Brand & Lock ─── [ Capsule Dock: wider gaps ] ─── [ Coins / Auth / Mobile ] │
└────────────────────────────────────────────────────────────────────────────┘
         │                      │                          │
         ▼                      ▼                          ▼
┌───────────────────┐  ┌─────────────────────┐   ┌──────────────────────────┐
│   RECORD STORE    │  │    RECORD SHELF     │   │      LISTENING BOOTH     │
│                   │  │                     │   │                          │
│ • Initial load (0)│  │ • Unpinned on buy   │   │ • Cream Felt Slipmat     │
│ • Refresh Picks   │  │ • Shared Pressing   │   │ • Real Available Tiers ∩ │
│   (max 2 / day)   │  │   Cache (instant)   │   │   Unlocked Tiers Only    │
│ • Exclude shown   │  │ • Deduplicated 5-   │   │ • Auto Priority:         │
│   daily IDs       │  │   Tier & Editions   │   │   liquid > splatter >    │
└─────────┬─────────┘  └──────────┬──────────┘   │   translucent > color >  │
          │                       │              │   black                  │
          ▼                       ▼              └─────────────┬────────────┘
┌─────────────────────────────────────────────┐                │
│      SERVER CURATION & PRESSING ENGINE      │◄───────────────┘
│                                             │
│ • Parallel 5-card store hydration + timeouts│
│ • Server TTL cache for Disc Art & Pressings │
│ • Parallel Vaults/Discogs + bounded MB/Web  │
│ • Strict variant signature deduplication    │
└─────────┬───────────────────────────────────┘
          │
          ▼
┌─────────────────────────────────────────────┐
│   FIRESTORE / GUEST PROFILE PERSISTENCE     │
│ • dailyStoreState: { dateKey, refreshCount }│
│ • collectedAlbums: isPinned = false default │
│ • Firestore Rules & Blueprint synced        │
└─────────────────────────────────────────────┘
```

### Data Model & State Changes

- **Daily Store Quota State**: Extend `DailyStoreState` with `refreshCount?: number` (`0..2` integer for the active `dateKey`). Reset automatically to `0` whenever `dateKey` rolls over to a new local calendar date. Keep profile validation schema and Firestore rules synchronized with a dedicated update rule permitting `dailyStoreState.refreshCount` increments without requiring a coin spend.
- **Collected Album Pin Default**: Newly purchased Record Store albums and newly claimed streak milestone albums initialize with `isPinned: false` unless completing an existing partial shelf entry that is already pinned (`existingPartialAlbum.isPinned`).
- **Pressing Metadata Cache & Normalization**: Introduce an in-memory TTL cache in the pressing lookup engine and a shared client lookup cache keyed by normalized `artist|album|title` so Shelf, Store preview, and Booth share resolved variants without redundant network round-trips. Tighten variant merging so normalized label + tier + hex signature guarantees zero duplicates.

### Interactive Component & State Mapping

- **Record Store Refresh Action**: Validates `refreshCount < 2` for today -> passes currently visible daily `collectionId`s in an exclusion list -> fetches fast parallel batch -> updates daily cache key & persists `refreshCount + 1` to guest storage or Firestore -> updates remaining-refresh badge (`2 -> 1 -> 0`).
- **Shelf Pressing Progression Panel**: Reads shared pressing cache immediately on sleeve open; if missing, triggers deduplicated `/api/disc-art` lookup -> builds deduplicated 5-tier map and unique remaining editions -> allows equipping any unlocked real tier while keeping booth auto-selection aligned with highest unlocked tier.
- **Booth Vinyl Renderer & Deck**: Resolves pressing spec strictly through `resolveBoothPressingSpec` (`liquid > splatter > translucent > color > black` constrained to verified available & unlocked tiers), renders the warm cream felt slipmat layer beneath translucent/liquid vinyl, and hides the sample preview button when Weekly Wrapped is below threshold.
