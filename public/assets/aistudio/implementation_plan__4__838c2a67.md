# AIRROOM Cinematic Launch Trailers (MP4 Suite + GitHub Delivery)

Produce a suite of three studio-grade MP4 launch trailers for **AIRROOM**—a 35-second widescreen hero trailer (`16:9`), a 25-second vertical social cut (`9:16`), and a 45-second extended walkthrough (`16:9`)—pairing real live app captures and cozy pastel storybook moments with a custom lo-fi soundtrack, tactile needle-drop sound design, and AIRROOM's dual radio host voiceover, packaged cleanly in the repository for GitHub sync.

---

### User Review & Critical Decisions

> [!IMPORTANT]
> **Confirmed Phase 1 Decisions**
> - **Creative Blend**: Combines all three directions—opening with AIRROOM's cozy pastel watercolor mascotte moments, shifting on a tactile **"Chaos-to-Sanctuary" needle-drop beat**, and showcasing live AIRROOM UI in motion.
> - **Trailer Suite (All 3 Formats)**: Produces all three MP4 deliverables—**35s Widescreen (`16:9`)** for GitHub/YouTube, **25s Vertical (`9:16`)** for Reels/TikTok/Shorts, and **45s Extended Walkthrough (`16:9`)** covering deep features.
> - **Soundtrack**: Custom **warm lo-fi music bed + vinyl crackle & needle-drop SFX** layered under an **AIRROOM dual-host radio voiceover** with automatic music ducking.
> - **GitHub Delivery**: Because this workspace syncs to GitHub through AI Studio rather than a direct remote `.git` push inside the container, the finished MP4s and documentation updates will be saved to the repository and surfaced with the inline **GitHub Sync** action button once ready.

---

### 1. Overview & Core Concept

- **What It Delivers**: Three ready-to-publish H.264/AAC `.mp4` videos committed into a dedicated trailer media folder inside the repository and linked from the project README, alongside a reproducible generator pipeline so the trailers can be re-rendered anytime.
- **Target Audience**: Students discovering AIRROOM on GitHub Releases, YouTube, TikTok, Instagram Reels, and YouTube Shorts.
- **Core Narrative Arc ("Chaos to Sanctuary")**:
  1. **Act I — The Noise (Opening Friction)**: Quick, slightly muffled visual rhythm of study overwhelm and glowing desk fatigue, underscored by low-pass filtered room texture.
  2. **Act II — The Pastel Ritual & Needle Drop**: Smooth match-cut into AIRROOM's warm pastel watercolor mascotte scenes (coffee, study desk, sorting vinyl), followed by the crisp **stylus needle-drop cut** where harsh tension drops out and warm lo-fi chords + vinyl warmth bloom across the mix.
  3. **Act III — The Live Sanctuary Reveal**: Real captured footage of AIRROOM in action—spinning custom vinyl pressings (`Emerald Swirl`, `Liquid-Filled`, `Picture Disc`, `PLAYLIST_2026` custom covers), switching seamlessly across Vinyl, Cassette, and CD decks, adaptive album-tinted Liquid Glass atmosphere, live AI host banter, Focus Timer with Study Coins, Ambient Sound Mixer, and the wooden Record Shelf & Daily Record Store.
  4. **Act IV — Calm Resolve**: Gentle linger on the glowing study booth with editorial typography (*"Your quiet study desk, on loop."*), Windows `.exe` & web availability callouts, and an unhurried fade-out.

---

### 2. User Experience & Visual Design

- **Aesthetic Direction**: Intimate "slow cinema" hardware film meets warm analog nostalgia (inspired by A24 title cards and tactile hi-fi audio films). Instead of fast flashy neon cuts, shots hold deliberate breathing room, smooth Ken Burns motion, subtle 16mm warm grain, soft vignette framing, and rhythmic cuts synced directly to bar lines of the lo-fi groove.
- **Color Grading & Typography**:
  - *Palette*: Warm espresso charcoal (`#121016`), parchment cream (`#FBF7F0`), roasted amber gold (`#F59E0B`), and live adaptive vinyl tints sampled straight from AIRROOM's active covers.
  - *Typography*: Understated editorial serif/display pairing (`Fraunces` / clean humanist sans tracking) with calm lower-third feature callouts that glide in without obstructing the turntable centerpiece.
- **Deliverable Specs & Pacing**:
  - **Widescreen Hero (`1280×720`, 30fps, ~35s)**: Opening friction -> Watercolor ritual + needle drop -> Live Turntable spin + Album-adaptive glow -> Deck switcher (Vinyl / Cassette / CD) + Focus Timer -> Record Shelf & `PLAYLIST_2026` custom vinyl -> End card.
  - **Vertical Social Hook (`720×1280`, 30fps, ~25s)**: 3-second instant ASMR needle-drop & spinning disc hook right on frame 1 -> Rapid kinetic showcase of custom vinyl covers, Cassette/CD mode, Focus Coins & cozy watercolor mascotte -> Crisp vertical end card designed for mobile safe zones.
  - **Extended Feature Walkthrough (`1280×720`, 30fps, ~45s)**: Full unhurried tour adding the Live Host Banter captions, Ambient Sound Mixer layers, Daily Record Store rare pressings, Streak Milestones, and Desktop Floating Mini-Player.
- **Sound Design Architecture**:
  - *Layer 1 — Lo-Fi Musical Bed*: Original stereo Rhodes/electric-piano Rhodes-style seventh chords, warm sub-bass, soft brushed boom-bap percussion, and a dynamic EQ filter that starts muffled (`~450 Hz` low-pass) before opening full-spectrum at the needle drop.
  - *Layer 2 — Tactile Foley*: Vinyl surface crackle bed, subtle sleeve pull swish, and crisp mechanical stylus needle-drop transient aligned to the hero transition frame.
  - *Layer 3 — AIRROOM Host Voiceover*: Conversational dual-host script performed by AIRROOM's two host personas (Alex & Sam), dynamically ducking the lo-fi music bed so every line sits clearly in the center mix.

---

### 3. Key Product Decisions & Trade-Offs

- **Decision 1 — Storing Trailers Outside the Web App Bundle**
  - *Chosen Approach*: Save the `.mp4` trailers in a dedicated repository trailers folder outside the static web build assets directory, and reference them in `README.md`.
  - *Why*: The desktop packaging configuration bundles everything in the public static build folder directly into `AIRROOM.exe`. Keeping video assets outside that build folder guarantees they push cleanly to GitHub without bloating the Windows installer or web bundle.
  - *Alternatives Considered*: Placing MP4s inside the public assets directory (rejected because it increases `.exe` and web deploy payload size unnecessarily).

- **Decision 2 — Capturing Real Running App Footage Over Mock Animations**
  - *Chosen Approach*: Script headless Chromium (`playwright-cli` / browser automation) against the live running AIRROOM app at both desktop (`16:9`) and mobile (`9:16`) viewports to record genuine interactions—spinning platters, deck switching, watercolor loading scenes, Focus Timer, Custom `PLAYLIST_2026` cover, and Record Shelf—then master and composite with FFmpeg.
  - *Why*: Real UI recordings showcase authentic animations, typography, and Liquid Glass visuals with zero visual drift from the actual app.
  - *Alternatives Considered*: Pure generated AI video clips or static slideshows (rejected because generated video distorts real UI typography and turntable interactions).

- **Decision 3 — Hybrid Host Voiceover + Procedural Lo-Fi Audio Mastering**
  - *Chosen Approach*: Synthesize Alex & Sam's conversational trailer script via AIRROOM's configured studio speech pipeline (`gemini-3.8-flash-tts` when available, with automatic fallback to studio neural TTS voices) and master it together with a custom-synthesized stereo lo-fi progression + needle-drop Foley via FFmpeg sidechain ducking.
  - *Why*: Produces authentic host voices and copyright-safe, sample-accurate lo-fi music perfectly locked to the edit's needle-drop timestamp without requiring external stock downloads or paid video API keys.

- **Decision 4 — GitHub Upload Workflow**
  - *Chosen Approach*: Stage the finalized MP4 files and updated `README.md` showcase section cleanly in the workspace, validate every rendered MP4 (`ffprobe` + visual frame inspection), and display the inline **GitHub** action button so the user can sync straight to their GitHub repo.
  - *Why*: The local container does not hold remote GitHub credentials or `.git` history; AI Studio's native GitHub sync commits workspace additions safely to the linked repository.

---

### 4. Technical Architecture & Data Strategy

```
┌──────────────────────────────────────────────────────────────────────┐
│                    1. LIVE CAPTURE & STORYBOARD                      │
│   Headless Chromium records AIRROOM at 16:9 (1280x720) & 9:16        │
│   (720x1280): Watercolor Scenes, Vinyl/Cassette/CD Booth, Shelf,     │
│   Custom PLAYLIST_2026 Vinyl, Focus Timer & Title/Outro Cards        │
└──────────────────────────────────┬───────────────────────────────────┘
                                   │ Raw frames & lossless clips
                                   ▼
┌──────────────────────────────────────────────────────────────────────┐
│                   2. MULTI-LAYER AUDIO MASTERING                     │
│   • Custom Lo-Fi Stereo Track (chords, bass, brushed drums, EQ sweep) │
│   • Vinyl Crackle Bed + Stylus Needle-Drop Foley                     │
│   • Dual-Host Voiceover (Alex & Sam) -> Auto-ducked onto music bed   │
└──────────────────────────────────┬───────────────────────────────────┘
                                   │ Synced 48kHz stereo WAV masters
                                   ▼
┌──────────────────────────────────────────────────────────────────────┐
│                 3. FFMPEG CINEMATIC COMPOSITION                      │
│   • 35s Widescreen Hero (16:9 H.264 + AAC + faststart MP4)           │
│   • 25s Vertical Social Cut (9:16 H.264 + AAC + faststart MP4)       │
│   • 45s Extended Walkthrough (16:9 H.264 + AAC + faststart MP4)      │
│   • Film grain, warm color curve, crossfades & safe typography       │
└──────────────────────────────────┬───────────────────────────────────┘
                                   │ Verified MP4 deliverables
                                   ▼
┌──────────────────────────────────────────────────────────────────────┐
│                  4. REPOSITORY PACKAGING & GITHUB SYNC               │
│   Committed outside app bundle + linked in README -> Inline GitHub   │
│   Sync action button to push trailers to the GitHub repository       │
└──────────────────────────────────────────────────────────────────────┘
```

- **Media Compatibility & Verification**: All three MP4s will encode with `libx264` (`yuv420p` pixel format, `-movflags +faststart` for instant web/GitHub playback) and `aac` 48kHz stereo audio, verified with `ffprobe` stream checks and multi-timestamp frame inspections so no black frames, clipped vertical text, or audio desyncs appear.
- **Reproducibility**: All intermediate raw captures and scratch files stay inside temporary gitignored scratch directories during rendering, leaving only the clean generator script, final `.mp4` trailer files, and `README.md` showcase links in the workspace.
