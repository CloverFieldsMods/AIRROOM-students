# PLAYLIST_2026 Custom Playlist Disc Studio

Add the `PLAYLIST_2026` promo code across both Settings and Record Store promo inputs, unlocking a one-time exclusive **Custom Playlist Disc Studio** where students can assemble a playlist of any length, design custom sleeve artwork, sculpt a bespoke vinyl pressing (including Picture Discs), and press it directly onto their personal Record Shelf for full turntable playback.

### User Review & Critical Decisions

> [!IMPORTANT]
> **Confirmed Phase 1 Requirements & Design Choices**
> - **All Three Playlist Input Sources**: Students can build their playlist by pasting Spotify or Apple Music links (or raw tracklists), importing one or more existing **Saved Stations**, or searching and adding songs manually—mixing and reordering tracks freely before pressing.
> - **Custom Cover Artwork**: Students can either upload a custom photo from their device (automatically cropped and compressed into a crisp square sleeve image) or select album artwork directly from any track inside their playlist, plus customize the disc title and creator subtitle.
> - **One-Time Exclusive Disc Per Account**: Redeeming `PLAYLIST_2026` unlocks one permanent, exclusive custom playlist disc per account (`playlist2026Used` guarded both locally for guests and atomically in Firestore transactions and security rules).
> - **Large & Arbitrary-Length Playlist Support**: The existing 50-track ceiling across link parsing, portable track sanitization, turntable loading, and Firestore document storage will be lifted for custom playlist discs so playlists of any practical length (including hundreds of tracks) persist and play back intact without exceeding cloud document limits.

### 1. Overview & Core Concept

- **What It Does**: Redeeming `PLAYLIST_2026` opens a multi-part Custom Playlist Disc Studio. Students assemble their tracklist from links, Saved Stations, or live song search; choose or upload custom front cover artwork; configure any vinyl pressing style (color, pattern, finish, splatter, or Picture Disc); and mint a playable custom album edition (`playlist-disc-2026`) onto their personal Record Shelf.
- **Target Audience / Persona**: Students and collectors who want to commemorate a signature study playlist, seasonal mix, or personal soundtrack as a permanent physical-style vinyl record in their AIRROOM collection.
- **Key Value**: Bridges AIRROOM's radio/station creation flow and tactile vinyl collecting—turning an arbitrary-length personal playlist into a bespoke collectible sleeve and spinning disc that can be admired on the shelf and loaded straight onto the Study Booth turntable.

### 2. User Experience & Visual Design

- **Key User Flows**:
  1. **Promo Code Activation**: Entering `PLAYLIST_2026` (case-insensitive) in either the **Settings → Promo Codes** card or the **Record Store → Promo Codes** bar checks whether the account has already minted its exclusive 2026 playlist disc. If already claimed, an inline status banner informs the student (`Your exclusive PLAYLIST_2026 disc is already in your collection`). Otherwise, the **Custom Playlist Disc Studio** modal launches immediately.
  2. **Three-Mode Playlist Assembler (Right Panel — Step 1)**:
     - *Import Link or Text*: Paste a Spotify playlist/album URL, Apple Music playlist/album URL, or multi-line `Title - Artist` tracklist and click `Import & Append`. Displays resolved track count and clear inline notice if an external link source exposes a partial preview window so students can supplement with additional links or manual tracks.
     - *Saved Stations*: Browse the student's existing Saved Stations with track counts and `Add Tracks` buttons to pull any station straight into the custom disc.
     - *Song Search & Manual Curation*: Live catalog search adds individual songs on click, paired with an ordered tracklist workbench featuring track numbers, move up/down controls, duplicate removal, clear-all, and live total duration and track count readouts (`tabular-nums`).
  3. **Cover Art & Jacket Editor (Right Panel — Step 2)**:
     - Editable *Disc Title* and *Curated By / Subtitle* inputs.
     - *Pick Track Artwork*: Clean scrollable grid of unique square album covers extracted from tracks currently in the playlist.
     - *Upload Custom Photo*: Drag-and-drop or file selector that crops to a square sleeve cover and compresses cleanly client-side, immediately reflected on the live jacket preview.
  4. **Full Pressing Lab & Showcase (Sticky Left Stage + Step 3 Controls)**:
     - *Sticky Left Preview*: Physical glassmorphic stage displaying the live custom jacket sleeve paired with the spinning vinyl disc peeking out beside it (`VinylSleeveVisual` / `VinylDiscSurface` preview), plus crisp unboxed metadata (`Title · X Tracks · Total Duration · PLAYLIST_2026 Exclusive`).
     - *Pressing Lab Controls*: Full pattern selector (solid, marble, swirl, split, pinwheel, color-in-color, splatter, snowflake, liquid, picture disc), base/secondary pigments, splatter palette, surface finishes, and Picture Disc uploader (including a one-click option to mirror the chosen playlist cover onto the disc center/face).
     - *Mint & Completion*: Pressing `Create Playlist Disc` saves the album atomically and reveals a completion card with `Spin in Study Booth` and `View on Shelf` actions.
- **Visual Identity & Theme**:
  - *Aesthetic Direction*: Warm editorial vinyl pressing workshop matching AIRROOM's glassmorphic hardware tokens (`--ps-ink`, `--ps-muted`, `--ps-accent`, `--ps-border`, `liquid-glass-surface`) across both light and dark modes.
  - *Color Palette & Mood*: Neutral studio backdrop (60%), hairline glass control surfaces (30%), and `--ps-accent` reserved strictly for active step tabs, selected swatches, and primary mint/spin actions (10%).
  - *Typography & Hierarchy*: Editorial display title paired with clean geometric body controls and monospace `tabular-nums` track numbers, totals, and durations; zero pill badge clutter or decorative borders.
- **Interactive Feedback & Motion**:
  - Live instant jacket and disc updates on every edit; responsive skeleton/progress feedback during multi-batch link imports; clear inline validation errors if an empty tracklist or failed upload is submitted; `Esc` key and close button dismissal with confirmation guard only while saving.

### 3. Key Product Decisions & Trade-Offs

- **Decision 1 — Chunked Firestore Persistence for Arbitrary-Length Playlists**
  - *Chosen Approach*: Keep the main `CollectedAlbum` document light and fast (storing the first 50 tracks directly on the parent record document along with exact `trackCount` and `totalAlbumTracks` up to 1,000 tracks) while storing any overflow tracks (`51+`) in an ordered `trackChunks` subcollection beneath that album document, written atomically with the parent mint and stitched seamlessly when hydrating the shelf or loading onto the turntable.
  - *Why*: Cloud Firestore enforces a strict 1 MiB per-document limit and security rule array size bounds. Keeping parent documents compact preserves instant Record Shelf rendering while allowing hundreds of tracks to persist safely across devices and sessions.
  - *Alternatives Considered*: Raising the single-document array limit to 1,000 was rejected because large track metadata arrays plus custom image data could hit Firestore document size caps and slow initial shelf queries.
- **Decision 2 — Client-Compressed Square Cover Art Stored Safely**
  - *Chosen Approach*: Compress uploaded sleeve cover photos client-side into square WebP/JPEG data URLs bounded strictly under 36 KB (matching the proven Picture Disc compression pipeline) alongside standard HTTPS artwork URLs selected from tracks, updating Firestore validation rules to accept bounded data-image URLs for `art`.
  - *Why*: Works reliably with zero external storage bucket dependencies, survives offline/cross-device sync cleanly, and renders identically anywhere an album cover is shown (`RecordShelfView`, `VinylSleeveVisual`, `MiniBroadcastPlayer`, and Booth).
  - *Alternatives Considered*: Keeping uploaded photos only in browser local storage was rejected because custom discs would lose their cover artwork when signed-in students switch browsers or devices.
- **Decision 3 — Lifting the 50-Track Cap Selectively Without Slowing Normal Radio Builds**
  - *Chosen Approach*: Parameterize the server and client playlist importers and track sanitizers with an explicit `maxTracks` budget (keeping `50` as the default for radio station prompts and Saved Stations, while passing `500–1,000` for `PLAYLIST_2026` imports and batching external iTunes metadata lookups in 50-ID chunks).
  - *Why*: Normal radio sessions remain fast and snappy, while custom playlist discs can ingest full-length multi-hour playlists without artificial truncation; additionally, loading a shelf album onto the Booth turntable will pass the album's true track count instead of clamping at 50.
  - *Alternatives Considered*: Raising every global sanitizer limit unconditionally would bloat Saved Stations and slow down quick radio station parsing.

### 4. Technical Architecture & Data Strategy *(Technical Reference)*

- **Architecture & Component Diagram**:

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    Settings & Record Store Promo Inputs                 │
│     Enter "PLAYLIST_2026" ──► Verify !playlist2026Used ──► Open Studio  │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                   Custom Playlist Disc Studio Modal                     │
│  ┌───────────────────────────┐   ┌───────────────────────────────────┐  │
│  │ Sticky Physical Showcase  │   │ 3-Tab Studio Workbench            │  │
│  │ • Live Custom Sleeve Art  │   │ 1. Playlist Builder ("Any Length")│  │
│  │ • Live Pressing Disc      │   │    • Spotify/Apple/Text Importer  │  │
│  │ • Title, Track Count &    │   │    • Saved Stations Picker        │  │
│  │   Total Duration Readout  │   │    • Live Song Search + Reorder   │  │
│  └───────────────────────────┘   │ 2. Cover & Title Studio           │  │
│                                  │    • Track Art Grid / Photo Upload│  │
│                                  │ 3. Pressing Lab + Picture Disc    │  │
│                                  └──────────────┬────────────────────┘  │
└─────────────────────────────────────────────────┼───────────────────────┘
                                                  │ Mint Exclusive Disc
                                                  ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                  Persistence, Hydration & Playback Layer                │
│  ├─ Server Playlist Importer: Batched ID lookup + raised track budget   │
│  ├─ Cloud Account (Atomic Transaction / Batch):                         │
│  │    • Profile: sets `playlist2026Used: true` (irreversible)           │
│  │    • Parent Album (`playlist-disc-2026`): tracks 1..50 + compressed  │
│  │      cover art + pressing + true `trackCount`                        │
│  │    • `trackChunks` subcollection: overflow tracks 51..N              │
│  ├─ Guest Mode: Full tracklist & cover stored in local profile shelf    │
│  └─ Shelf & Booth Loader: Automatically stitches chunks so full-length  │
│     playlists inspect and play end-to-end on the turntable              │
└─────────────────────────────────────────────────────────────────────────┘
```

- **Data Model & State**:
  - **Student Profile Extension**: Optional boolean `playlist2026Used` ensuring one-time exclusive redemption per account (enforced monotonically `false -> true` in security rules).
  - **Collected Album & Overflow Chunk Extension**:
    - Parent edition (`playlist-disc-2026`, `source: "promo-custom"`, `pricePaid: 0`, `isFullAlbum: true`) supports `trackCount` / `totalAlbumTracks` up to `1000`, accepts either HTTPS artwork URLs or bounded compressed data-image cover art, and stores tracks `0..49`.
    - Optional ordered `trackChunks` subcollection records store overflow slices (`startIndex` + up to 50 tracks per chunk) under strict owner-only schema rules so total playlist capacity scales cleanly without hitting single-document limits.
- **Interactive Component & State Mapping**:
  - **Promo Router**: Case-insensitive matching for `PLAYLIST_2026` wired identically from both Settings and Store promo inputs; shows immediate inline status if already claimed or opens the studio modal when eligible.
  - **Playlist Assembler State**: Maintains ordered `tracks` array, active source tab (`links`, `stations`, `search`), async import loading state with batched progress, duplicate toggle/cleanup, reorder handlers (`moveTrack`, `removeTrack`, `clearTracks`), and inline feedback when external links expose partial metadata.
  - **Cover & Pressing State**: Tracks `discTitle`, `discArtist`, `coverSelectionMode` (`track` vs `upload`), compressed uploaded cover data URL, and full pressing configuration (`patternType`, `finish`, `primaryHex`, `secondaryHex`, `splatterColors`, `splatterStyle`, `isTranslucent`, `pictureDiscUrl`, `editionLabel`), defaulting smartly from the imported playlist name and track artwork.
  - **Minting & Booth Integration**: Disables submission while writing atomically to cloud or guest storage, transitions directly to a post-mint confirmation card, refreshes the Record Shelf with full stitched tracklists, and ensures loading the disc into the Study Booth preserves all tracks without truncating at 50.
