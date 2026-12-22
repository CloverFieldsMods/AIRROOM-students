# AIRROOM

An interactive vinyl study booth powered by two AI co-hosts. Turn any song list, public Spotify/Apple Music link, or local audio files into a live focus session with custom host personas, album-adaptive glass visuals, deep-dive music trivia, Study Coins, and crossfading playback.

## Launch Trailers

- [**Hero Launch Trailer (35s · 16:9 1280×720)**](./trailers/airroom-hero-35s.mp4) — "Chaos to Sanctuary" spotlighting custom vinyl pressings, analog Vinyl / Cassette / CD hardware decks, Focus Lock coins, and Alex & Sam AI co-host voiceover.
- [**Vertical Social Cut (25s · 9:16 720×1280)**](./trailers/airroom-social-25s.mp4) — Fast-paced vertical showcase formatted for Reels, Shorts, and TikTok safe zones.
- [**Extended Product Walkthrough (45s · 16:9 1280×720)**](./trailers/airroom-walkthrough-45s.mp4) — Full tour covering Full-Screen Showcase mode, ambient rain/café mixer, Daily Record Store personalized crates, and Wooden Record Shelf.

Reproduce or customize the MP4 trailer suite locally with `node scripts/generate-trailers.mjs` (requires `ffmpeg`/`ffprobe` and `playwright-cli`).

## Use AIRROOM

### Option 1: Download the Windows App (`.exe`)

1. Go to this repository's **Releases** page on GitHub (`../../releases/latest`).
2. Download either:
   - **`AIRROOM.exe`** (single-file portable app — just double-click to run), or
   - **`AIRROOM-students-1.0.0-Setup.exe`** (Windows installer for **AIRROOM students**).
3. Launch **AIRROOM**.
   - **Works immediately with no API key:** Drag and drop local audio files, paste song titles (`Artist - Title`), or import public Spotify / Apple Music links. Browser voices and built-in deck transitions work out of the box.
   - **Optional AI Studio Voices:** To enable Gemini-written banter and multi-speaker studio voices, open **AIRROOM → Open Config Folder (.env)** in the app menu, copy `.env.example` to `.env`, and add your `GEMINI_API_KEY` (or set `AIRROOM_API_URL` to a hosted AIRROOM backend).

### Option 2: Run the Web App Locally

**Prerequisites:** Node.js 22+

```bash
npm install
# Optional: create .env and add GEMINI_API_KEY=... for Gemini AI banter & voices
npm run dev
```

Open `http://localhost:3000`.

### Build the Windows `.exe` Locally

```bash
npm install
npm run build:exe
```

Or double-click `build-exe.bat` on Windows. Installers are written to `release/`.
