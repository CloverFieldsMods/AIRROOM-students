#!/usr/bin/env node
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const TRAILERS_DIR = path.join(ROOT_DIR, "trailers");
const SCRATCH_DIR = path.join(ROOT_DIR, ".playwright-cli", "trailer-scratch");
const RAW_16X9_DIR = path.join(SCRATCH_DIR, "raw-16x9");
const RAW_9X16_DIR = path.join(SCRATCH_DIR, "raw-9x16");
const OVERLAYS_DIR = path.join(SCRATCH_DIR, "overlays");
const AUDIO_DIR = path.join(SCRATCH_DIR, "audio");
const VERIFY_DIR = path.join(SCRATCH_DIR, "verify");
const ASSETS_IMG_DIR = path.join(ROOT_DIR, "src", "assets", "images");

const APP_URL = process.env.AIRROOM_TRAILER_URL || "http://localhost:3000/";

const args = new Set(process.argv.slice(2));
const stageArg = [...args].find((a) => a.startsWith("--stage="))?.split("=")[1] ?? "all";
const keepScratch = args.has("--keep-scratch");

function ensureDirs() {
  for (const dir of [
    TRAILERS_DIR,
    SCRATCH_DIR,
    RAW_16X9_DIR,
    RAW_9X16_DIR,
    OVERLAYS_DIR,
    AUDIO_DIR,
    VERIFY_DIR,
  ]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function runFfmpeg(ffmpegArgs, label = "ffmpeg") {
  try {
    execFileSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "warning", ...ffmpegArgs], {
      cwd: ROOT_DIR,
      stdio: "inherit",
    });
  } catch (err) {
    throw new Error(`[${label}] ffmpeg failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

function probeDurationSec(filePath) {
  const out = execFileSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      filePath,
    ],
    { encoding: "utf8" },
  ).trim();
  const val = Number.parseFloat(out);
  return Number.isFinite(val) ? val : 0;
}

function runPlaywrightCli(cliArgs) {
  const res = spawnSync("playwright-cli", cliArgs, {
    cwd: ROOT_DIR,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  if (res.status !== 0) {
    throw new Error(
      `playwright-cli ${cliArgs[0] ?? ""} failed (${res.status}):\n${res.stdout}\n${res.stderr}`,
    );
  }
  return res.stdout;
}

function closePlaywrightSafe() {
  spawnSync("playwright-cli", ["close"], { cwd: ROOT_DIR, stdio: "ignore" });
}

function moveLatestVideo(dir, targetName) {
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".webm") && !f.startsWith("clip-"))
    .map((f) => {
      const full = path.join(dir, f);
      return { full, mtime: fs.statSync(full).mtimeMs };
    })
    .sort((a, b) => b.mtime - a.mtime);
  if (files.length === 0) {
    throw new Error(`No recorded webm found in ${dir} for ${targetName}`);
  }
  const dest = path.join(dir, targetName);
  if (fs.existsSync(dest)) fs.unlinkSync(dest);
  fs.renameSync(files[0].full, dest);
  for (const extra of files.slice(1)) {
    fs.unlinkSync(extra.full);
  }
  return dest;
}

// ============================================================================
// STAGE 1: LIVE BROWSER CAPTURE & EDITORIAL OVERLAY GENERATION
// ============================================================================

function buildEditorialOverlaysSpec() {
  return [
    // 16:9 Editorial Cards & Feature Lower-Thirds (1280x720)
    {
      filename: "card-16x9-noise.png",
      width: 1280,
      height: 720,
      html: `
        <div class="frame dark-card">
          <div class="noise-grid">
            <div class="tab"><span>Lecture Notes 14.pdf</span><span>•••</span></div>
            <div class="tab"><span>Assignment Rubric (28 unread)</span><span>•••</span></div>
            <div class="tab"><span>12 open tabs · 01:42 AM</span><span>•••</span></div>
          </div>
          <div class="center-stack">
            <div class="kicker">BEFORE THE NEEDLE DROPS</div>
            <div class="hero-serif">Late-night tabs everywhere.<br/>Static in your head.</div>
          </div>
        </div>
      `,
    },
    {
      filename: "callout-16x9-ritual.png",
      width: 1280,
      height: 720,
      html: `
        <div class="frame overlay-frame">
          <div class="lower-third left">
            <div class="badge">PASTEL RITUAL</div>
            <div class="title">Clear the desk. Cue the crate.</div>
            <div class="sub">Storybook loading scenes set the pace before focus begins.</div>
          </div>
        </div>
      `,
    },
    {
      filename: "callout-16x9-vinyl.png",
      width: 1280,
      height: 720,
      html: `
        <div class="frame overlay-frame">
          <div class="lower-third left">
            <div class="badge">THE LIVE SANCTUARY</div>
            <div class="title">Custom vinyl pressings & album-matched glass</div>
            <div class="sub">Emerald Swirl, Liquid-Filled & Picture Disc pressings spin live.</div>
          </div>
        </div>
      `,
    },
    {
      filename: "callout-16x9-decks.png",
      width: 1280,
      height: 720,
      html: `
        <div class="frame overlay-frame">
          <div class="lower-third left">
            <div class="badge">TACTILE HARDWARE</div>
            <div class="title">Vinyl turntable, Cassette deck & CD transport</div>
            <div class="sub">Switch physical hardware decks & earn 2 Study Coins every focus minute.</div>
          </div>
        </div>
      `,
    },
    {
      filename: "callout-16x9-banter.png",
      width: 1280,
      height: 720,
      html: `
        <div class="frame overlay-frame">
          <div class="lower-third left">
            <div class="badge">ON AIR · ALEX & SAM</div>
            <div class="title">AI radio co-hosts between tracks</div>
            <div class="sub">Real music stories, gentle study check-ins & Full-Screen Showcase mode.</div>
          </div>
        </div>
      `,
    },
    {
      filename: "callout-16x9-ambient.png",
      width: 1280,
      height: 720,
      html: `
        <div class="frame overlay-frame">
          <div class="lower-third left">
            <div class="badge">FOCUS LAYER & MIXER</div>
            <div class="title">Rain, Coffee Shop & Warm Hearth stems</div>
            <div class="sub">Fine-tune ambient background textures alongside Focus Lock streaks.</div>
          </div>
        </div>
      `,
    },
    {
      filename: "callout-16x9-shelf.png",
      width: 1280,
      height: 720,
      html: `
        <div class="frame overlay-frame">
          <div class="lower-third left">
            <div class="badge">RECORD SHELF & DAILY STORE</div>
            <div class="title">Curated crates tuned to your library</div>
            <div class="sub">Spend Study Coins on Daily Picks, rare pressings & custom playlist discs.</div>
          </div>
        </div>
      `,
    },
    {
      filename: "card-16x9-end.png",
      width: 1280,
      height: 720,
      html: `
        <div class="frame end-card">
          <div class="vinyl-halo"></div>
          <div class="center-stack">
            <div class="wordmark">AIRROOM <span>students</span></div>
            <div class="hero-serif">Your quiet study desk, on loop.</div>
            <div class="meta-row">
              <span>Windows .exe</span>
              <span>•</span>
              <span>Web App</span>
              <span>•</span>
              <span>AI Co-Hosts + Custom Vinyl</span>
            </div>
          </div>
        </div>
      `,
    },

    // 9:16 Vertical Safe-Zone Overlays (720x1280 — kept inside y: 155px..1020px)
    {
      filename: "callout-9x16-hook.png",
      width: 720,
      height: 1280,
      html: `
        <div class="frame overlay-frame vertical">
          <div class="v-top-banner">
            <div class="badge">AIRROOM · NEEDLE DROP</div>
            <div class="v-title">POV: turning study chaos into your own radio booth</div>
          </div>
        </div>
      `,
    },
    {
      filename: "callout-9x16-vinyl.png",
      width: 720,
      height: 1280,
      html: `
        <div class="frame overlay-frame vertical">
          <div class="v-bottom-banner">
            <div class="badge">CUSTOM PRESSINGS</div>
            <div class="v-title">Liquid, Marble & Picture Disc vinyl</div>
            <div class="v-sub">Adaptive Liquid Glass matched to every cover.</div>
          </div>
        </div>
      `,
    },
    {
      filename: "callout-9x16-decks.png",
      width: 720,
      height: 1280,
      html: `
        <div class="frame overlay-frame vertical">
          <div class="v-bottom-banner">
            <div class="badge">3 ANALOG DECKS</div>
            <div class="v-title">Vinyl · Cassette · CD Transport</div>
            <div class="v-sub">Live AI co-host stories + Focus Lock timer.</div>
          </div>
        </div>
      `,
    },
    {
      filename: "callout-9x16-shelf.png",
      width: 720,
      height: 1280,
      html: `
        <div class="frame overlay-frame vertical">
          <div class="v-bottom-banner">
            <div class="badge">EARN AS YOU FOCUS</div>
            <div class="v-title">Collect records for your wooden shelf</div>
            <div class="v-sub">2 Study Coins per focus minute · Daily Record Store.</div>
          </div>
        </div>
      `,
    },
    {
      filename: "card-9x16-end.png",
      width: 720,
      height: 1280,
      html: `
        <div class="frame end-card vertical">
          <div class="vinyl-halo small"></div>
          <div class="center-stack">
            <div class="wordmark">AIRROOM <span>students</span></div>
            <div class="hero-serif v-hero">Spin. Focus.<br/>Tune out the noise.</div>
            <div class="meta-row vertical-meta">
              <span>Free Windows .exe & Web</span>
              <span>Link in README · GitHub</span>
            </div>
          </div>
        </div>
      `,
    },
  ];
}

function buildOverlayPageHtml(cardSpec) {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=JetBrains+Mono:wght@500;600&family=Outfit:wght@400;500;600&display=swap" rel="stylesheet" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${cardSpec.width}px;
    height: ${cardSpec.height}px;
    background: transparent;
    overflow: hidden;
    font-family: 'Outfit', -apple-system, BlinkMacSystemFont, sans-serif;
    color: #FBF7F0;
    -webkit-font-smoothing: antialiased;
  }
  .frame {
    position: relative;
    width: 100%;
    height: 100%;
  }
  .dark-card {
    background: radial-gradient(ellipse 80% 70% at 50% 45%, #211B24 0%, #121016 74%);
    display: flex;
    align-items: center;
    justify-content: center;
    text-align: center;
  }
  .end-card {
    background: radial-gradient(ellipse 68% 62% at 50% 46%, #2B2029 0%, #121016 75%);
    display: flex;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 48px;
  }
  .vinyl-halo {
    position: absolute;
    width: 460px;
    height: 460px;
    border-radius: 999px;
    background: radial-gradient(circle, rgba(245, 158, 11, 0.22) 0%, rgba(236, 72, 153, 0.08) 45%, transparent 72%);
    filter: blur(18px);
  }
  .vinyl-halo.small {
    width: 380px;
    height: 380px;
  }
  .noise-grid {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    gap: 14px;
    opacity: 0.22;
    transform: scale(1.06) rotate(-2deg);
    filter: blur(1.5px);
  }
  .tab {
    width: 540px;
    padding: 14px 20px;
    border-radius: 12px;
    border: 1px solid rgba(251, 247, 240, 0.2);
    background: rgba(251, 247, 240, 0.06);
    display: flex;
    justify-content: space-between;
    font-family: 'JetBrains Mono', monospace;
    font-size: 13px;
    color: rgba(251, 247, 240, 0.8);
  }
  .center-stack {
    position: relative;
    z-index: 2;
    max-width: 880px;
    padding: 0 36px;
  }
  .kicker {
    font-family: 'JetBrains Mono', monospace;
    font-size: 12px;
    letter-spacing: 0.22em;
    color: #F59E0B;
    margin-bottom: 16px;
  }
  .wordmark {
    font-family: 'Outfit', sans-serif;
    font-weight: 600;
    letter-spacing: 0.16em;
    font-size: 17px;
    text-transform: uppercase;
    color: #F59E0B;
    margin-bottom: 18px;
  }
  .wordmark span {
    font-weight: 400;
    letter-spacing: 0.08em;
    color: rgba(251, 247, 240, 0.72);
    text-transform: lowercase;
    margin-left: 6px;
  }
  .hero-serif {
    font-family: 'Fraunces', Georgia, serif;
    font-weight: 500;
    font-size: 54px;
    line-height: 1.12;
    letter-spacing: -0.02em;
    color: #FBF7F0;
    text-shadow: 0 8px 32px rgba(0, 0, 0, 0.45);
  }
  .hero-serif.v-hero {
    font-size: 46px;
    line-height: 1.14;
  }
  .meta-row {
    margin-top: 26px;
    display: inline-flex;
    align-items: center;
    gap: 14px;
    padding: 10px 22px;
    border-radius: 999px;
    background: rgba(251, 247, 240, 0.08);
    border: 1px solid rgba(251, 247, 240, 0.18);
    font-size: 14px;
    font-weight: 500;
    color: rgba(251, 247, 240, 0.92);
  }
  .meta-row.vertical-meta {
    flex-direction: column;
    border-radius: 20px;
    gap: 4px;
    padding: 12px 24px;
  }
  .lower-third {
    position: absolute;
    bottom: 42px;
    left: 48px;
    max-width: 650px;
    padding: 16px 22px 18px;
    border-radius: 18px;
    background: rgba(18, 16, 22, 0.78);
    backdrop-filter: blur(18px);
    border: 1px solid rgba(251, 247, 240, 0.16);
    box-shadow: 0 18px 42px rgba(0, 0, 0, 0.42);
  }
  .badge {
    font-family: 'JetBrains Mono', monospace;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.16em;
    color: #F59E0B;
    margin-bottom: 6px;
  }
  .title {
    font-family: 'Fraunces', Georgia, serif;
    font-size: 27px;
    font-weight: 500;
    line-height: 1.18;
    color: #FBF7F0;
  }
  .sub {
    margin-top: 5px;
    font-size: 14px;
    font-weight: 400;
    line-height: 1.38;
    color: rgba(251, 247, 240, 0.8);
  }
  .v-top-banner {
    position: absolute;
    top: 158px;
    left: 40px;
    right: 40px;
    padding: 16px 20px;
    border-radius: 20px;
    background: rgba(18, 16, 22, 0.82);
    border: 1px solid rgba(251, 247, 240, 0.16);
    box-shadow: 0 16px 36px rgba(0, 0, 0, 0.45);
    text-align: center;
  }
  .v-bottom-banner {
    position: absolute;
    bottom: 220px;
    left: 40px;
    right: 40px;
    padding: 16px 20px 18px;
    border-radius: 20px;
    background: rgba(18, 16, 22, 0.84);
    border: 1px solid rgba(251, 247, 240, 0.18);
    box-shadow: 0 18px 40px rgba(0, 0, 0, 0.48);
    text-align: center;
  }
  .v-title {
    font-family: 'Fraunces', Georgia, serif;
    font-size: 26px;
    font-weight: 500;
    line-height: 1.2;
    color: #FBF7F0;
  }
  .v-sub {
    margin-top: 6px;
    font-size: 13.5px;
    color: rgba(251, 247, 240, 0.82);
    line-height: 1.35;
  }
</style>
</head>
<body>${cardSpec.html}</body>
</html>`;
}

function runCaptureBatch(batchName, clipDefs, buildBrowserScript) {
  for (const s of clipDefs) {
    fs.rmSync(s.dir, { recursive: true, force: true });
    fs.mkdirSync(s.dir, { recursive: true });
  }
  const browserScript = buildBrowserScript();
  try {
    runPlaywrightCli(["open", APP_URL]);
    runPlaywrightCli(["run-code", browserScript]);
  } finally {
    closePlaywrightSafe();
  }
  const durations = {};
  for (const s of clipDefs) {
    moveLatestVideo(s.dir, path.basename(s.dest));
    const moved = path.join(s.dir, path.basename(s.dest));
    if (fs.existsSync(s.dest)) fs.unlinkSync(s.dest);
    fs.renameSync(moved, s.dest);
    fs.rmSync(s.dir, { recursive: true, force: true });
    durations[s.key] = probeDurationSec(s.dest);
  }
  console.log(`[capture:${batchName}] Captured ${clipDefs.length} clips:`, durations);
  return durations;
}

function captureAllScenesAndOverlays(mode = "all") {
  console.log(`[capture:${mode}] Opening headless Chromium via playwright-cli...`);
  const overlays = buildEditorialOverlaysSpec();

  const clips16 = [
    { key: "wMascotte", dir: path.join(RAW_16X9_DIR, "w-mascotte"), dest: path.join(RAW_16X9_DIR, "clip-16x9-mascotte.webm") },
    { key: "wVinyl", dir: path.join(RAW_16X9_DIR, "w-vinyl"), dest: path.join(RAW_16X9_DIR, "clip-16x9-vinyl.webm") },
    { key: "wCassette", dir: path.join(RAW_16X9_DIR, "w-cassette"), dest: path.join(RAW_16X9_DIR, "clip-16x9-cassette.webm") },
    { key: "wCd", dir: path.join(RAW_16X9_DIR, "w-cd"), dest: path.join(RAW_16X9_DIR, "clip-16x9-cd.webm") },
    { key: "wShowcase", dir: path.join(RAW_16X9_DIR, "w-showcase"), dest: path.join(RAW_16X9_DIR, "clip-16x9-showcase.webm") },
  ];
  const clips9 = [
    { key: "vVinyl", dir: path.join(RAW_9X16_DIR, "v-vinyl"), dest: path.join(RAW_9X16_DIR, "clip-9x16-vinyl.webm") },
    { key: "vCassette", dir: path.join(RAW_9X16_DIR, "v-cassette"), dest: path.join(RAW_9X16_DIR, "clip-9x16-cassette.webm") },
    { key: "vShowcase", dir: path.join(RAW_9X16_DIR, "v-showcase"), dest: path.join(RAW_9X16_DIR, "clip-9x16-showcase.webm") },
  ];

  const overlayPayloads = overlays.map((o) => ({
    outPath: path.join(OVERLAYS_DIR, o.filename),
    width: o.width,
    height: o.height,
    htmlDoc: buildOverlayPageHtml(o),
  }));

  const shots16 = {
    settings: path.join(RAW_16X9_DIR, "shot-16x9-settings.png"),
    shelf: path.join(RAW_16X9_DIR, "shot-16x9-shelf.png"),
    store: path.join(RAW_16X9_DIR, "shot-16x9-store.png"),
  };
  const shots9 = {
    shelf: path.join(RAW_9X16_DIR, "shot-9x16-shelf.png"),
  };

  const commonHelpersSnippet = `
    const primeAndSeed = async (browser) => {
      const primeCtx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      const primePage = await primeCtx.newPage();
      await primePage.goto(appUrl, { waitUntil: "domcontentloaded" });
      await primePage.evaluate(() => {
        const profile = {
          uid: "guest",
          displayName: "Maya",
          coins: 960,
          totalStudyMinutes: 360,
          completedSessions: 14,
          unlockedItems: [
            "vinyl-colors",
            "vinyl-special",
            "deck-cassette",
            "deck-cd",
            "visual-eq",
            "visual-accents",
            "theme-daylight",
            "theme-midnight",
            "ai-voices"
          ],
          hasPickedStarterPlaylist: true,
          streakState: {
            currentStreak: 7,
            longestStreak: 12,
            lastStudyDateKey: new Date().toISOString().slice(0, 10),
            claimedMilestoneIds: [],
            shieldCount: 1
          },
          settings: {
            youtubeFullSongs: false,
            deckMode: "vinyl",
            vinylColorMode: "auto",
            themePreset: "auto",
            hostFormat: "duo",
            eqStyle: "bars"
          }
        };
        localStorage.setItem("airroom-student-guest-v1", JSON.stringify(profile));
        localStorage.setItem("airroom-guest-mode-v1", "1");
        localStorage.setItem("airroom-settings-v1", JSON.stringify(profile.settings));
      });
      await primePage.reload({ waitUntil: "domcontentloaded" });
      await primePage.waitForTimeout(800);
      await primePage.getByTestId("study-loading-screen").waitFor({ state: "detached", timeout: 25000 }).catch(() => {});
      const buyLocator = primePage.getByRole("button", { name: /^(Collect|Complete) · [0-9]+c$/i });
      await buyLocator.first().waitFor({ state: "visible", timeout: 15000 });
      await primePage.waitForTimeout(600);
      // Buy first 3 distinct daily albums and wait until tracks are persisted to localStorage
      for (let i = 1; i <= 3; i++) {
        const btn = buyLocator.first();
        if (await btn.isVisible().catch(() => false)) {
          await btn.click();
          await primePage.waitForFunction((targetCount) => {
            try {
              const raw = localStorage.getItem("airroom-collected-albums-v1");
              if (!raw) return false;
              const arr = JSON.parse(raw);
              return Array.isArray(arr) && arr.length >= targetCount && arr.every((a) => Array.isArray(a.tracks) && a.tracks.length > 0);
            } catch {
              return false;
            }
          }, i, { timeout: 12000 }).catch(() => {});
          await primePage.waitForTimeout(400);
        }
      }
      const hasAlbums = await primePage.evaluate(() => {
        try {
          const arr = JSON.parse(localStorage.getItem("airroom-collected-albums-v1") || "[]");
          return Array.isArray(arr) && arr.length > 0;
        } catch {
          return false;
        }
      });
      if (!hasAlbums) {
        throw new Error("primeAndSeed failed to collect any albums into airroom-collected-albums-v1");
      }
      // Open Shelf and pin first album so Display Stand + fallbackAlbum hydration both shine
      await primePage.getByRole("button", { name: /^Record Shelf/i }).first().click();
      await primePage.getByText("Wall Ledges").waitFor({ state: "visible", timeout: 10000 });
      const pinBtn = primePage.locator('button[aria-label*="to display stand"]').first();
      if (await pinBtn.isVisible().catch(() => false)) {
        await pinBtn.click();
        await primePage.waitForTimeout(400);
      }
      const seededData = await primePage.evaluate(() => {
        const dump = {};
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k) dump[k] = localStorage.getItem(k);
        }
        return dump;
      });
      await primeCtx.close();
      return seededData;
    };

    const startFpsPump = async (p, zoomLevel) => {
      await p.evaluate((z) => {
        if (z) document.documentElement.style.zoom = String(z);
        if (!document.getElementById("__fps_pump")) {
          const el = document.createElement("div");
          el.id = "__fps_pump";
          el.style.cssText = "position:fixed;bottom:0;right:0;width:3px;height:3px;background:#fff;opacity:0.02;pointer-events:none;z-index:999999;";
          document.body.appendChild(el);
          let tick = 0;
          const step = () => {
            tick = (tick + 1) % 60;
            el.style.opacity = tick % 2 === 0 ? "0.015" : "0.035";
            if (el.isConnected) requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        }
      }, zoomLevel || 1);
    };

    const bootHydratedBooth = async (p, seededData, zoomLevel) => {
      await p.goto(appUrl, { waitUntil: "domcontentloaded" });
      await p.evaluate((d) => {
        for (const [k, v] of Object.entries(d)) {
          if (typeof v === "string") localStorage.setItem(k, v);
        }
        localStorage.setItem("airroom-guest-mode-v1", "1");
      }, seededData);
      await p.reload({ waitUntil: "domcontentloaded" });
      await p.waitForTimeout(800);
      await p.getByTestId("study-loading-screen").waitFor({ state: "detached", timeout: 25000 }).catch(() => {});
      const vinylRadio = p.getByRole("radio", { name: "Vinyl" });
      const boothVisible = await vinylRadio.waitFor({ state: "visible", timeout: 8000 }).then(() => true).catch(() => false);
      if (!boothVisible) {
        await p.getByRole("button", { name: /^Record Shelf/i }).first().click();
        await p.getByText("Wall Ledges").waitFor({ state: "visible", timeout: 10000 });
        await p.waitForTimeout(400);
        await p.locator('[aria-label="Personal Record Shelf"] article button').filter({ hasText: /^(Spin|Booth)$/ }).first().click();
        const justListen = p.getByRole("button", { name: "Just Listen" });
        if (await justListen.waitFor({ state: "visible", timeout: 2500 }).then(() => true).catch(() => false)) {
          await justListen.click();
        }
        await p.getByTestId("study-loading-screen").waitFor({ state: "detached", timeout: 25000 }).catch(() => {});
        await vinylRadio.waitFor({ state: "visible", timeout: 15000 });
      }
      await p.waitForTimeout(1600);
      await startFpsPump(p, zoomLevel);
    };

    // IMPORTANT: clicking Play the first time shows BoothNoteLoadingScreen ("Writing & voicing host opening")
    // OVER the booth. Wait for it to finish & detach BEFORE recording/switching decks!
    const startPlayingAndWaitReady = async (p) => {
      const playBtn = p.getByRole("button", { name: /Play playback/i });
      if (await playBtn.isVisible().catch(() => false)) {
        await playBtn.click();
      }
      await p.waitForTimeout(500);
      await p.getByTestId("study-loading-screen").waitFor({ state: "detached", timeout: 30000 }).catch(() => {});
      await p.getByRole("button", { name: /Pause playback/i }).waitFor({ state: "visible", timeout: 12000 }).catch(() => {});
      await p.waitForTimeout(1400);
    };

    const holdConstantFps = async (p, holdMs) => {
      const totalMs = holdMs + 1600; // extra encoder tail so last active frames flush cleanly before ctx.close()
      const steps = Math.max(1, Math.ceil(totalMs / 450));
      for (let i = 0; i < steps; i++) {
        await p.mouse.move(100 + (i % 4) * 6, 100);
        await p.waitForTimeout(Math.min(450, totalMs - i * 450));
      }
    };
  `;

  let durations = {};

  if (mode === "all" || mode === "16x9") {
    const dir16Map = Object.fromEntries(clips16.map((c) => [c.key, c.dir]));
    const d16 = runCaptureBatch("16x9", clips16, () => `async page => {
      const browser = page.context().browser();
      const appUrl = ${JSON.stringify(APP_URL)};
      const overlaySpecs = ${JSON.stringify(overlayPayloads)};
      const dirs = ${JSON.stringify(dir16Map)};
      const shots = ${JSON.stringify(shots16)};

      // 1. Editorial PNG cards & overlays
      const overlayCtx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
      const oPage = await overlayCtx.newPage();
      for (const spec of overlaySpecs) {
        await oPage.setViewportSize({ width: spec.width, height: spec.height });
        await oPage.setContent(spec.htmlDoc, { waitUntil: "networkidle" }).catch(async () => {
          await oPage.setContent(spec.htmlDoc, { waitUntil: "domcontentloaded" });
        });
        await oPage.evaluate(() => document.fonts && document.fonts.ready);
        await oPage.waitForTimeout(120);
        await oPage.screenshot({ path: spec.outPath, omitBackground: true });
      }
      await overlayCtx.close();

      ${commonHelpersSnippet}
      const seededData = await primeAndSeed(browser);

      // 2. Crisp 2x high-res screenshots for smooth panning of Settings, Record Shelf & Record Store
      const shotCtx = await browser.newContext({ viewport: { width: 1280, height: 960 }, deviceScaleFactor: 2 });
      const sPage = await shotCtx.newPage();
      await bootHydratedBooth(sPage, seededData, 1);

      await sPage.getByRole("button", { name: "Settings" }).first().click();
      await sPage.getByText("Ambient Audio").waitFor({ state: "visible", timeout: 10000 });
      await sPage.waitForTimeout(1200);
      await sPage.screenshot({ path: shots.settings });

      await sPage.getByRole("button", { name: /Record Shelf/i }).first().click();
      await sPage.getByText("Wall Ledges").waitFor({ state: "visible", timeout: 10000 });
      await sPage.waitForTimeout(1200);
      await sPage.screenshot({ path: shots.shelf });

      await sPage.getByRole("button", { name: "Record Store" }).first().click();
      await sPage.getByText("Daily Picks").waitFor({ state: "visible", timeout: 10000 });
      await sPage.waitForTimeout(1400);
      await sPage.screenshot({ path: shots.store });
      await shotCtx.close();

      const recordClip = async (key, fn) => {
        const ctx = await browser.newContext({
          viewport: { width: 1280, height: 720 },
          recordVideo: { dir: dirs[key], size: { width: 1280, height: 720 } }
        });
        const p = await ctx.newPage();
        await fn(p);
        await ctx.close();
      };

      // 3. Mascotte loading -> Study Booth
      await recordClip("wMascotte", async (p) => {
        await bootHydratedBooth(p, seededData, 0.86);
        await p.getByRole("button", { name: /^Record Shelf/i }).first().click();
        await p.getByText("Wall Ledges").waitFor({ state: "visible", timeout: 10000 });
        await p.waitForTimeout(500);
        await p.locator('[aria-label="Personal Record Shelf"] article button').filter({ hasText: /^(Spin|Booth)$/ }).first().click();
        const justListen = p.getByRole("button", { name: "Just Listen" });
        if (await justListen.waitFor({ state: "visible", timeout: 2500 }).then(() => true).catch(() => false)) {
          await justListen.click();
        }
        await p.getByTestId("study-loading-screen").waitFor({ state: "visible", timeout: 6000 }).catch(() => {});
        await p.waitForTimeout(1600);
        await p.getByTestId("study-loading-screen").waitFor({ state: "detached", timeout: 25000 }).catch(() => {});
        await startFpsPump(p, 0.86);
        await holdConstantFps(p, 2600);
      });

      // 4. Vinyl spinning actively (tonearm dropped, disc spinning, EQ dancing)
      await recordClip("wVinyl", async (p) => {
        await bootHydratedBooth(p, seededData, 0.86);
        await startPlayingAndWaitReady(p);
        await p.waitForTimeout(800);
        await holdConstantFps(p, 9200);
      });

      // 5. Cassette dual-reel transport actively spinning
      await recordClip("wCassette", async (p) => {
        await bootHydratedBooth(p, seededData, 0.86);
        await startPlayingAndWaitReady(p);
        await p.getByRole("radio", { name: "Cassette" }).click();
        await p.getByText(/J-Card/i).waitFor({ state: "visible", timeout: 8000 });
        await p.waitForTimeout(1400);
        await holdConstantFps(p, 9200);
      });

      // 6. CD silver disc actively spinning
      await recordClip("wCd", async (p) => {
        await bootHydratedBooth(p, seededData, 0.86);
        await p.getByRole("radio", { name: "CD" }).click();
        await p.locator(".cd-disc-iridescent").waitFor({ state: "visible", timeout: 8000 });
        await startPlayingAndWaitReady(p);
        await p.waitForTimeout(800);
        await holdConstantFps(p, 6500);
      });

      // 7. Full-Screen Showcase mode actively spinning (fullscreen stub avoids Chromium grey resize in recordVideo)
      await recordClip("wShowcase", async (p) => {
        await p.addInitScript(() => {
          Element.prototype.requestFullscreen = () => Promise.resolve();
        });
        await bootHydratedBooth(p, seededData, 1);
        await startPlayingAndWaitReady(p);
        await p.getByRole("button", { name: /Enter Full Screen mode/i }).first().click();
        await p.getByRole("button", { name: /Exit Full Screen mode/i }).waitFor({ state: "visible", timeout: 8000 });
        await p.waitForTimeout(1000);
        await startFpsPump(p, 1);
        await holdConstantFps(p, 6200);
      });

      return { ok: true };
    }`);
    durations = { ...durations, ...d16 };
  }

  if (mode === "all" || mode === "9x16") {
    const dir9Map = Object.fromEntries(clips9.map((c) => [c.key, c.dir]));
    const d9 = runCaptureBatch("9x16", clips9, () => `async page => {
      const browser = page.context().browser();
      const appUrl = ${JSON.stringify(APP_URL)};
      const dirs = ${JSON.stringify(dir9Map)};
      const shots = ${JSON.stringify(shots9)};
      ${commonHelpersSnippet}
      const seededData = await primeAndSeed(browser);

      // 1. Crisp 2x high-res vertical Record Shelf screenshot
      const shotCtx = await browser.newContext({ viewport: { width: 720, height: 1500 }, deviceScaleFactor: 2 });
      const sPage = await shotCtx.newPage();
      await bootHydratedBooth(sPage, seededData, 1);
      await sPage.getByRole("button", { name: /^Record Shelf/i }).first().click();
      await sPage.getByText("Wall Ledges").waitFor({ state: "visible", timeout: 10000 });
      await sPage.waitForTimeout(1200);
      await sPage.screenshot({ path: shots.shelf });
      await shotCtx.close();

      const recordClip = async (key, fn) => {
        const ctx = await browser.newContext({
          viewport: { width: 720, height: 1280 },
          recordVideo: { dir: dirs[key], size: { width: 720, height: 1280 } }
        });
        const p = await ctx.newPage();
        await fn(p);
        await ctx.close();
      };

      await recordClip("vVinyl", async (p) => {
        await bootHydratedBooth(p, seededData, 1);
        await startPlayingAndWaitReady(p);
        await p.waitForTimeout(800);
        await holdConstantFps(p, 7200);
      });

      await recordClip("vCassette", async (p) => {
        await bootHydratedBooth(p, seededData, 1);
        await p.getByRole("radio", { name: "Cassette" }).click();
        await p.getByText(/J-Card/i).waitFor({ state: "visible", timeout: 8000 });
        await startPlayingAndWaitReady(p);
        await p.waitForTimeout(800);
        await holdConstantFps(p, 7600);
      });

      await recordClip("vShowcase", async (p) => {
        await p.addInitScript(() => {
          Element.prototype.requestFullscreen = () => Promise.resolve();
        });
        await bootHydratedBooth(p, seededData, 1);
        await startPlayingAndWaitReady(p);
        await p.getByRole("button", { name: /Enter Full Screen mode/i }).first().click();
        await p.getByRole("button", { name: /Exit Full Screen mode/i }).waitFor({ state: "visible", timeout: 8000 });
        await p.waitForTimeout(1000);
        await startFpsPump(p, 1);
        await holdConstantFps(p, 7400);
      });

      return { ok: true };
    }`);
    durations = { ...durations, ...d9 };
  }

  if (mode === "fixclips") {
    const fixSpecs = [
      { key: "wVinyl", dir: path.join(RAW_16X9_DIR, "w-vinyl"), dest: path.join(RAW_16X9_DIR, "clip-16x9-vinyl.webm") },
      { key: "wCassette", dir: path.join(RAW_16X9_DIR, "w-cassette"), dest: path.join(RAW_16X9_DIR, "clip-16x9-cassette.webm") },
      { key: "wShowcase", dir: path.join(RAW_16X9_DIR, "w-showcase"), dest: path.join(RAW_16X9_DIR, "clip-16x9-showcase.webm") },
      { key: "vVinyl", dir: path.join(RAW_9X16_DIR, "v-vinyl"), dest: path.join(RAW_9X16_DIR, "clip-9x16-vinyl.webm") },
      { key: "vShowcase", dir: path.join(RAW_9X16_DIR, "v-showcase"), dest: path.join(RAW_9X16_DIR, "clip-9x16-showcase.webm") },
    ];
    const dirMap = Object.fromEntries(fixSpecs.map((c) => [c.key, c.dir]));
    const dFix = runCaptureBatch("fixclips", fixSpecs, () => `async page => {
      const browser = page.context().browser();
      const appUrl = ${JSON.stringify(APP_URL)};
      const dirs = ${JSON.stringify(dirMap)};
      ${commonHelpersSnippet}
      const seededData = await primeAndSeed(browser);

      const recordClip = async (key, w, h, fn) => {
        const ctx = await browser.newContext({
          viewport: { width: w, height: h },
          recordVideo: { dir: dirs[key], size: { width: w, height: h } }
        });
        const p = await ctx.newPage();
        await fn(p);
        await ctx.close();
      };

      await recordClip("wVinyl", 1280, 720, async (p) => {
        await bootHydratedBooth(p, seededData, 0.86);
        await startPlayingAndWaitReady(p);
        await p.waitForTimeout(800);
        await holdConstantFps(p, 9200);
      });

      await recordClip("wCassette", 1280, 720, async (p) => {
        await bootHydratedBooth(p, seededData, 0.86);
        await startPlayingAndWaitReady(p);
        await p.getByRole("radio", { name: "Cassette" }).click();
        await p.getByText(/J-Card/i).waitFor({ state: "visible", timeout: 8000 });
        await p.waitForTimeout(1400);
        await holdConstantFps(p, 9200);
      });

      await recordClip("wShowcase", 1280, 720, async (p) => {
        await p.addInitScript(() => {
          Element.prototype.requestFullscreen = () => Promise.resolve();
        });
        await bootHydratedBooth(p, seededData, 1);
        await startPlayingAndWaitReady(p);
        await p.getByRole("button", { name: /Enter Full Screen mode/i }).first().click();
        await p.getByRole("button", { name: /Exit Full Screen mode/i }).waitFor({ state: "visible", timeout: 8000 });
        await p.waitForTimeout(1000);
        await startFpsPump(p, 1);
        await holdConstantFps(p, 6200);
      });

      await recordClip("vVinyl", 720, 1280, async (p) => {
        await bootHydratedBooth(p, seededData, 1);
        await startPlayingAndWaitReady(p);
        await p.waitForTimeout(800);
        await holdConstantFps(p, 7200);
      });

      await recordClip("vShowcase", 720, 1280, async (p) => {
        await p.addInitScript(() => {
          Element.prototype.requestFullscreen = () => Promise.resolve();
        });
        await bootHydratedBooth(p, seededData, 1);
        await startPlayingAndWaitReady(p);
        await p.getByRole("button", { name: /Enter Full Screen mode/i }).first().click();
        await p.getByRole("button", { name: /Exit Full Screen mode/i }).waitFor({ state: "visible", timeout: 8000 });
        await p.waitForTimeout(1000);
        await startFpsPump(p, 1);
        await holdConstantFps(p, 7400);
      });

      return { ok: true };
    }`);
    durations = { ...durations, ...dFix };
  }

  const manifestOutPath = path.join(SCRATCH_DIR, "capture-manifest.json");
  fs.writeFileSync(manifestOutPath, JSON.stringify({ durations }, null, 2));
}

// ============================================================================
// STAGE 2: PROCEDURAL LO-FI AUDIO BED + FOLEY + ALEX & SAM HOST VOICEOVER
// ============================================================================

function writeStereoWav(filePath, sampleRate, left, right) {
  const numSamples = left.length;
  const dataBytes = numSamples * 4;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataBytes, 40);

  let off = 44;
  for (let i = 0; i < numSamples; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    buf.writeInt16LE(Math.round(l * 32767), off);
    buf.writeInt16LE(Math.round(r * 32767), off + 2);
    off += 4;
  }
  fs.writeFileSync(filePath, buf);
}

function synthLofiMusicWav(outPath, durationSec) {
  const sr = 48000;
  const totalSamples = Math.floor(durationSec * sr);
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const bpm = 82;
  const beatDur = 60 / bpm;
  const barDur = beatDur * 4;

  // Warm jazz-hop 4-bar chord progression: Fmaj9 -> Em7 -> Dm9 -> Cmaj9
  const chords = [
    { bass: 87.31, notes: [174.61, 220.0, 261.63, 329.63, 392.0] }, // Fmaj9
    { bass: 82.41, notes: [164.81, 196.0, 246.94, 293.66, 392.0] }, // Em7
    { bass: 73.42, notes: [146.83, 220.0, 261.63, 329.63, 392.0] }, // Dm9
    { bass: 65.41, notes: [130.81, 196.0, 246.94, 293.66, 329.63] }, // Cmaj9
  ];

  // Deterministic PRNG for warm organic dust crackle & brushed snare
  let seed = 133742;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  let pink = 0;
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sr;
    const barIdx = Math.floor(t / barDur) % chords.length;
    const barLocalT = t % barDur;
    const chord = chords[barIdx];

    // Envelope within bar (gentle Rhodes key strike + warm sustain)
    const chordEnv =
      Math.min(1, barLocalT / 0.035) * Math.exp(-barLocalT * 0.62) * 0.85 + 0.15 * Math.sin((Math.PI * barLocalT) / barDur);

    // Subtle analog tape wow/flutter (~0.5 Hz gentle pitch drift)
    const wow = 1 + 0.0018 * Math.sin(2 * Math.PI * 0.45 * t);

    let keysL = 0;
    let keysR = 0;
    for (let n = 0; n < chord.notes.length; n++) {
      const f = chord.notes[n] * wow;
      const pan = (n / (chord.notes.length - 1)) * 0.6 - 0.3;
      const tone =
        Math.sin(2 * Math.PI * f * t) +
        0.22 * Math.sin(2 * Math.PI * f * 2 * t) * Math.exp(-barLocalT * 2.2) +
        0.08 * Math.sin(2 * Math.PI * f * 3 * t) * Math.exp(-barLocalT * 4.5);
      keysL += tone * (0.5 - pan * 0.45);
      keysR += tone * (0.5 + pan * 0.45);
    }
    keysL *= chordEnv * 0.11;
    keysR *= chordEnv * 0.11;

    // Warm sub bass (pulse on beats 1 and 2.5)
    const bassBeat = barLocalT % (beatDur * 2);
    const bassEnv = Math.min(1, bassBeat / 0.025) * Math.exp(-bassBeat * 1.9);
    const bassSig = Math.sin(2 * Math.PI * chord.bass * wow * t) * bassEnv * 0.24;

    // Soft analog kick & brushed snare
    const beatInBar = barLocalT / beatDur;
    const eighthBeat = (barLocalT % (beatDur * 0.5)) / (beatDur * 0.5);
    // Kick on beat 0 and 2.5
    const kickTime =
      beatInBar < 1.2
        ? barLocalT
        : beatInBar >= 2.5 && beatInBar < 3.6
          ? barLocalT - 2.5 * beatDur
          : 99;
    let kick = 0;
    if (kickTime < 0.28) {
      const kf = 52 + 88 * Math.exp(-kickTime * 28);
      kick = Math.sin(2 * Math.PI * kf * kickTime) * Math.exp(-kickTime * 11) * 0.36;
    }

    // Brushed lo-fi snare on beats 1 & 3
    const snareTime =
      beatInBar >= 1.0 && beatInBar < 1.5
        ? barLocalT - 1.0 * beatDur
        : beatInBar >= 3.0 && beatInBar < 3.5
          ? barLocalT - 3.0 * beatDur
          : 99;
    const white = rand() * 2 - 1;
    pink = 0.96 * pink + 0.04 * white;
    let snare = 0;
    if (snareTime < 0.22) {
      snare = (white * 0.55 + Math.sin(2 * Math.PI * 185 * snareTime) * 0.45) * Math.exp(-snareTime * 19) * 0.16;
    }

    // Gentle closed hi-hat swing
    let hat = 0;
    const hatLocal = barLocalT % (beatDur * 0.5);
    if (hatLocal < 0.045) {
      hat = (white - pink) * Math.exp(-hatLocal * 65) * (eighthBeat > 0.05 ? 0.05 : 0.035);
    }

    // Organic warm vinyl crackle bed
    const crackleSpike = rand() > 0.9986 ? (rand() * 2 - 1) * 0.18 : 0;
    const dust = pink * 0.038 + crackleSpike * 0.35;

    // Gentle fade out final 1.4s
    const tailFade = t > durationSec - 1.4 ? Math.max(0, (durationSec - t) / 1.4) : 1;
    const headFade = t < 0.12 ? t / 0.12 : 1;
    const env = tailFade * headFade;

    left[i] = Math.tanh((keysL + bassSig + kick + snare * 0.92 + hat * 1.1 + dust) * env);
    right[i] = Math.tanh((keysR + bassSig + kick + snare * 1.08 + hat * 0.9 + dust * 0.95) * env);
  }

  writeStereoWav(outPath, sr, left, right);
}

function synthNeedleDropFoleyWav(outPath) {
  const sr = 48000;
  const dur = 1.4;
  const total = Math.floor(sr * dur);
  const left = new Float32Array(total);
  const right = new Float32Array(total);
  let seed = 918273;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  let lp = 0;

  for (let i = 0; i < total; i++) {
    const t = i / sr;
    const w = rand() * 2 - 1;
    lp = 0.88 * lp + 0.12 * w;
    // Sleeve paper pull swish (0.00 - 0.32s)
    const swish = t < 0.32 ? (w - lp) * Math.sin((Math.PI * t) / 0.32) * 0.12 : 0;
    // Mechanical stylus touchdown click + warm sub thud at t = 0.35s
    const dt = t - 0.35;
    let thump = 0;
    let click = 0;
    if (dt >= 0 && dt < 0.55) {
      const f = 95 * Math.exp(-dt * 24) + 38;
      thump = Math.sin(2 * Math.PI * f * dt) * Math.exp(-dt * 12) * 0.52;
      if (dt < 0.025) {
        click = w * Math.exp(-dt * 140) * 0.42;
      }
    }
    // Lead-in groove crackle burst (0.35s - 1.3s)
    const groove = dt > 0.02 ? (rand() > 0.992 ? (rand() * 2 - 1) * 0.25 : lp * 0.05) * Math.exp(-dt * 1.4) : 0;

    left[i] = Math.tanh(swish + thump + click * 0.9 + groove);
    right[i] = Math.tanh(swish * 0.9 + thump + click * 1.05 + groove * 0.92);
  }
  writeStereoWav(outPath, sr, left, right);
}

function generateVoiceoverCues() {
  const tsHelperPath = path.join(SCRATCH_DIR, "tts-batch.ts");
  const manifestPath = path.join(AUDIO_DIR, "tts-manifest.json");
  if (fs.existsSync(manifestPath)) {
    try {
      const existing = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
      const allPresent = Object.values(existing).flat().every((c) => c?.filePath && fs.existsSync(c.filePath));
      if (allPresent) {
        console.log("[audio] Reusing cached Alex & Sam TTS cues from tts-manifest.json...");
        return existing;
      }
    } catch {
      // Regenerate below
    }
  }
  console.log("[audio] Synthesizing Alex & Sam dual-host voiceover via server/tts.ts...");
  const cuesSpec = {
    hero: [
      { id: "h1", slot: "A", host: "Alex", startSec: 0.45, text: "Late night tabs everywhere. Zero quiet to think." },
      { id: "h2", slot: "B", host: "Sam", startSec: 4.35, text: "Close the noise. Drop the needle on your own study station." },
      { id: "h3", slot: "A", host: "Alex", startSec: 10.2, text: "This is AIRROOM. Spin Liquid, Marble, and custom vinyl pressings matched to your album." },
      { id: "h4", slot: "B", host: "Sam", startSec: 17.6, text: "Flip between turntables, cassette decks, and CDs while you focus." },
      { id: "h5", slot: "A", host: "Alex", startSec: 24.5, text: "Earn Study Coins every minute to build your wooden record shelf." },
      { id: "h6", slot: "B", host: "Sam", startSec: 30.8, text: "Your quiet study desk, on loop." },
    ],
    social: [
      { id: "s1", slot: "B", host: "Sam", startSec: 0.5, text: "POV: turning study chaos into your own radio booth." },
      { id: "s2", slot: "A", host: "Alex", startSec: 4.3, text: "Spin rare vinyl pressings matched live to your album glow." },
      { id: "s3", slot: "B", host: "Sam", startSec: 9.6, text: "Switch to cassette or CD decks whenever you need a reset." },
      { id: "s4", slot: "A", host: "Alex", startSec: 14.9, text: "Lock in the timer, earn Study Coins, and fill your wooden shelf." },
      { id: "s5", slot: "B", host: "Sam", startSec: 20.5, text: "AIRROOM. Free on Windows and web." },
    ],
    walkthrough: [
      { id: "w1", slot: "A", host: "Alex", startSec: 0.5, text: "Studying shouldn't feel like fighting twelve noisy browser tabs." },
      { id: "w2", slot: "B", host: "Sam", startSec: 5.5, text: "Meet AIRROOM, your cozy analog study booth with live AI co-hosts." },
      { id: "w3", slot: "A", host: "Alex", startSec: 12.0, text: "Spin custom editions—from cobalt marbled wax to your own playlist disc." },
      { id: "w4", slot: "B", host: "Sam", startSec: 18.8, text: "Glide across Vinyl, Cassette, and CD hardware, or expand into Full Screen Showcase." },
      { id: "w5", slot: "A", host: "Alex", startSec: 26.3, text: "Mix rain and café ambiance while Focus Lock earns Study Coins." },
      { id: "w6", slot: "B", host: "Sam", startSec: 34.4, text: "Collect daily crates tuned to your library in the Record Store." },
      { id: "w7", slot: "A", host: "Alex", startSec: 40.6, text: "Built for deep focus. Try AIRROOM free on Windows and the web." },
    ],
  };

  const code = `
import fs from "node:fs";
import path from "node:path";
import { synthesizeBanterAudio } from ${JSON.stringify(path.join(ROOT_DIR, "server/tts.ts"))};

const cuesSpec = ${JSON.stringify(cuesSpec)};
const audioDir = ${JSON.stringify(AUDIO_DIR)};

const hosts = [
  { name: "Alex", voice: "Charon", personality: "Warm late-night FM co-host", speed: 1.0, pitch: 1.0 },
  { name: "Sam", voice: "Zephyr", personality: "Bright thoughtful studio co-host", speed: 1.02, pitch: 1.0 }
];

const results = {};
for (const [trailer, items] of Object.entries(cuesSpec)) {
  results[trailer] = [];
  for (const cue of items) {
    const out = await synthesizeBanterAudio(
      [{ host: cue.host, slot: cue.slot, text: cue.text }],
      hosts,
      true,
      { isPreview: false }
    );
    if (!out.audio) {
      throw new Error("TTS failed for cue " + cue.id);
    }
    const ext = out.mimeType?.includes("wav") ? "wav" : "mp3";
    const filePath = path.join(audioDir, cue.id + "." + ext);
    fs.writeFileSync(filePath, Buffer.from(out.audio, "base64"));
    results[trailer].push({ ...cue, filePath });
    console.log("  [tts]", cue.id, "->", path.basename(filePath));
  }
}
fs.writeFileSync(${JSON.stringify(manifestPath)}, JSON.stringify(results, null, 2));
`;
  fs.writeFileSync(tsHelperPath, code);
  execFileSync("npx", ["tsx", tsHelperPath], { cwd: ROOT_DIR, stdio: "inherit" });
  return JSON.parse(fs.readFileSync(manifestPath, "utf8"));
}

function buildMasterAudioTrack({ trailerKey, totalDur, needleDropSec, muffledBeforeNeedle, cues }) {
  console.log(`[audio] Mastering soundtrack + ducking for ${trailerKey} (${totalDur}s)...`);
  const bedRaw = path.join(AUDIO_DIR, `bed-${trailerKey}.wav`);
  const foleyWav = path.join(AUDIO_DIR, `needle-${trailerKey}.wav`);
  const voTrackWav = path.join(AUDIO_DIR, `vo-${trailerKey}.wav`);
  const finalAudioWav = path.join(AUDIO_DIR, `master-${trailerKey}.wav`);

  synthLofiMusicWav(bedRaw, totalDur);
  synthNeedleDropFoleyWav(foleyWav);

  // Convert & trim trailing silence from each TTS cue, then schedule sequentially so zero overlaps happen
  const cueInputs = [];
  let minNextStart = 0;
  for (const cue of cues) {
    const cleanCueWav = path.join(AUDIO_DIR, `${cue.id}-clean.wav`);
    runFfmpeg([
      "-i",
      cue.filePath,
      "-af",
      "silenceremove=start_periods=1:start_silence=0.04:start_threshold=-42dB:detection=peak,areverse,silenceremove=start_periods=1:start_silence=0.04:start_threshold=-42dB:detection=peak,areverse,loudnorm=I=-16:TP=-1.5:LRA=7,aresample=48000",
      "-ar",
      "48000",
      "-ac",
      "2",
      cleanCueWav,
    ]);
    const dur = probeDurationSec(cleanCueWav);
    const actualStart = Math.max(cue.startSec, minNextStart);
    minNextStart = actualStart + dur + 0.35;
    cueInputs.push({ wav: cleanCueWav, startMs: Math.round(actualStart * 1000) });
  }

  // Mix Voiceover cues onto a 48kHz stereo track aligned to totalDur
  const voArgs = ["-f", "lavfi", "-t", String(totalDur), "-i", "anullsrc=r=48000:cl=stereo"];
  const voFilters = [];
  const voLabels = ["[0:a]"];
  cueInputs.forEach((c, idx) => {
    voArgs.push("-i", c.wav);
    const lbl = `[v${idx}]`;
    voFilters.push(`[${idx + 1}:a]adelay=${c.startMs}|${c.startMs}${lbl}`);
    voLabels.push(lbl);
  });
  voFilters.push(
    `${voLabels.join("")}amix=inputs=${cueInputs.length + 1}:duration=first:normalize=0,volume=1.18[vout]`,
  );
  runFfmpeg([...voArgs, "-filter_complex", voFilters.join(";"), "-map", "[vout]", "-ar", "48000", "-ac", "2", voTrackWav]);

  // Mix music bed (with optional lowpass muffled Act I -> wide stereo open at needle drop) + needle Foley + sidechain ducked voiceover
  const needleMs = Math.max(0, Math.round((needleDropSec - 0.35) * 1000));
  const bedFilter = muffledBeforeNeedle
    ? `[0:a]lowpass=f=420:enable='lt(t,${needleDropSec.toFixed(2)})',volume='if(lt(t,${needleDropSec.toFixed(2)}),0.55,1.0)':eval=frame[bedeq]`
    : `[0:a]anull[bedeq]`;

  const masterFilter = [
    bedFilter,
    `[1:a]adelay=${needleMs}|${needleMs},volume=0.88,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[foley]`,
    `[bedeq]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[bedfmt]`,
    `[bedfmt][foley]amix=inputs=2:duration=first:normalize=0,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[musicfull]`,
    `[2:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,asplit=2[vo_sc][vo_mix]`,
    `[musicfull][vo_sc]sidechaincompress=threshold=0.028:ratio=4.5:attack=35:release=320[ducked]`,
    `[ducked][vo_mix]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.2:LRA=9[mfinal]`,
  ].join(";");

  runFfmpeg([
    "-i",
    bedRaw,
    "-i",
    foleyWav,
    "-i",
    voTrackWav,
    "-filter_complex",
    masterFilter,
    "-map",
    "[mfinal]",
    "-ar",
    "48000",
    "-ac",
    "2",
    finalAudioWav,
  ]);
  return finalAudioWav;
}

function generateAllAudio() {
  const ttsManifest = generateVoiceoverCues();
  return {
    hero: buildMasterAudioTrack({
      trailerKey: "hero",
      totalDur: 35.0,
      needleDropSec: 9.0,
      muffledBeforeNeedle: true,
      cues: ttsManifest.hero,
    }),
    social: buildMasterAudioTrack({
      trailerKey: "social",
      totalDur: 25.0,
      needleDropSec: 0.35,
      muffledBeforeNeedle: false,
      cues: ttsManifest.social,
    }),
    walkthrough: buildMasterAudioTrack({
      trailerKey: "walkthrough",
      totalDur: 45.0,
      needleDropSec: 5.0,
      muffledBeforeNeedle: true,
      cues: ttsManifest.walkthrough,
    }),
  };
}

// ============================================================================
// STAGE 3: FFMPEG CINEMATIC COMPOSITION (H.264 + AAC + FASTSTART)
// ============================================================================

function ensureNormalizedCfrMp4(webmPath) {
  const normPath = path.join(SCRATCH_DIR, `cfr-${path.basename(webmPath, ".webm")}.mp4`);
  if (fs.existsSync(normPath) && fs.statSync(normPath).mtimeMs >= fs.statSync(webmPath).mtimeMs) {
    return normPath;
  }
  runFfmpeg([
    "-i",
    webmPath,
    "-r",
    "30",
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "16",
    "-pix_fmt",
    "yuv420p",
    "-an",
    normPath,
  ], `cfr-${path.basename(webmPath, ".webm")}`);
  return normPath;
}

function renderClipSegment(spec) {
  const { id, type, source, ss, dur, width, height, overlayPng, kenBurns, isOpeningNoise } = spec;
  const outMp4 = path.join(SCRATCH_DIR, `seg-${id}.mp4`);
  const inputs = [];
  let filterParts = [];

  if (type === "image") {
    const fps = 30;
    const totalFrames = Math.max(1, Math.round(dur * fps));
    inputs.push("-loop", "1", "-t", String(dur), "-i", source);
    const kbExpr =
      kenBurns === "zoomOut"
        ? `zoompan=z='1.08-0.08*on/${totalFrames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=${width}x${height}:fps=${fps}`
        : `zoompan=z='1+0.07*on/${totalFrames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=${width}x${height}:fps=${fps}`;
    filterParts.push(`[0:v]scale=${width * 2}:${height * 2}:force_original_aspect_ratio=increase,crop=${width * 2}:${height * 2},${kbExpr},setsar=1[base]`);
  } else if (type === "panImage") {
    // High-res 2x tall UI capture with silky subpixel downward scroll
    inputs.push("-loop", "1", "-t", String(dur), "-i", source);
    const outW2 = width * 2;
    const outH2 = height * 2;
    filterParts.push(
      `[0:v]scale=${outW2}:-2:flags=lanczos,crop=${outW2}:${outH2}:0:'(ih-${outH2})*min(1,t/${dur.toFixed(2)})',scale=${width}:${height}:flags=lanczos,fps=30,setsar=1[base]`,
    );
  } else {
    inputs.push("-ss", String(ss ?? 0), "-t", String(dur), "-i", source);
    const baseFilters = [
      `scale=${width}:${height}:force_original_aspect_ratio=decrease`,
      `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=#121016`,
      `fps=30`,
      `tpad=stop_mode=clone:stop_duration=3.0`,
      `setsar=1`,
    ];
    if (isOpeningNoise) {
      baseFilters.push(`eq=saturation=0.35:contrast=1.08:brightness=-0.04`);
    }
    filterParts.push(`[0:v]${baseFilters.join(",")}[base]`);
  }

  // Warm analog color grade + ultra-subtle 16mm grain + gentle vignette
  filterParts.push(`[base]noise=alls=4:allf=t+u,vignette=PI/7[graded]`);

  let finalLabel = "[graded]";
  if (overlayPng) {
    inputs.push("-loop", "1", "-t", String(dur), "-i", overlayPng);
    const fadeStart = Math.max(0.25, dur - 0.35).toFixed(2);
    filterParts.push(`[1:v]format=rgba,fade=t=in:st=0.22:d=0.28:alpha=1,fade=t=out:st=${fadeStart}:d=0.30:alpha=1[ov]`);
    filterParts.push(`[graded][ov]overlay=0:0:shortest=1[comp]`);
    finalLabel = "[comp]";
  }

  runFfmpeg([
    ...inputs,
    "-filter_complex",
    filterParts.join(";"),
    "-map",
    finalLabel,
    "-t",
    String(dur),
    "-r",
    "30",
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-crf",
    "18",
    "-pix_fmt",
    "yuv420p",
    "-an",
    outMp4,
  ], `seg-${id}`);

  return outMp4;
}

function concatSegmentsWithAudio(segmentPaths, xfadeDur, audioWavPath, outMp4) {
  const inputs = [];
  for (const p of segmentPaths) {
    inputs.push("-i", p);
  }
  inputs.push("-i", audioWavPath);

  const durations = segmentPaths.map((p) => probeDurationSec(p));
  const filters = [];
  let prev = "[0:v]";
  let offset = durations[0] - xfadeDur;

  for (let i = 1; i < segmentPaths.length; i++) {
    const outLbl = i === segmentPaths.length - 1 ? "[vfinal]" : `[vx${i}]`;
    filters.push(`${prev}[${i}:v]xfade=transition=fade:duration=${xfadeDur}:offset=${offset.toFixed(3)}${outLbl}`);
    prev = outLbl;
    offset += durations[i] - xfadeDur;
  }

  const audioInputIdx = segmentPaths.length;
  runFfmpeg([
    ...inputs,
    "-filter_complex",
    filters.join(";"),
    "-map",
    "[vfinal]",
    "-map",
    `${audioInputIdx}:a`,
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-crf",
    "19",
    "-pix_fmt",
    "yuv420p",
    "-r",
    "30",
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-ar",
    "48000",
    "-ac",
    "2",
    "-movflags",
    "+faststart",
    "-shortest",
    outMp4,
  ], path.basename(outMp4));
}

function composeAllTrailers(audioPaths) {
  console.log("[compose] Rendering final H.264/AAC faststart MP4 trailers...");

  const clip16Mascotte = ensureNormalizedCfrMp4(path.join(RAW_16X9_DIR, "clip-16x9-mascotte.webm"));
  const clip16Vinyl = ensureNormalizedCfrMp4(path.join(RAW_16X9_DIR, "clip-16x9-vinyl.webm"));
  const clip16Cassette = ensureNormalizedCfrMp4(path.join(RAW_16X9_DIR, "clip-16x9-cassette.webm"));
  const clip16Cd = ensureNormalizedCfrMp4(path.join(RAW_16X9_DIR, "clip-16x9-cd.webm"));
  const clip16Showcase = ensureNormalizedCfrMp4(path.join(RAW_16X9_DIR, "clip-16x9-showcase.webm"));
  const shot16Settings = path.join(RAW_16X9_DIR, "shot-16x9-settings.png");
  const shot16Shelf = path.join(RAW_16X9_DIR, "shot-16x9-shelf.png");
  const shot16Store = path.join(RAW_16X9_DIR, "shot-16x9-store.png");

  const clip9Vinyl = ensureNormalizedCfrMp4(path.join(RAW_9X16_DIR, "clip-9x16-vinyl.webm"));
  const clip9Cassette = ensureNormalizedCfrMp4(path.join(RAW_9X16_DIR, "clip-9x16-cassette.webm"));
  const clip9Showcase = ensureNormalizedCfrMp4(path.join(RAW_9X16_DIR, "clip-9x16-showcase.webm"));
  const shot9Shelf = path.join(RAW_9X16_DIR, "shot-9x16-shelf.png");

  const imgCohost = path.join(ASSETS_IMG_DIR, "trailer_cohost_booth_pastel_1796993748524.jpg");
  const imgVinylCrate = path.join(ASSETS_IMG_DIR, "trailer_vinyl_crate_pastel_1796993746360.jpg");

  // Slice trailing stabilized live frames from CFR-normalized MP4s
  const tailOffset = (clipPath, segDur) => {
    const clipDur = probeDurationSec(clipPath);
    return Math.max(0.05, clipDur - segDur - 0.35);
  };

  // 1. HERO 35s (1280x720) — 6 segments, 5 xfades * 0.35 = 1.75s -> sum 36.75s -> final 35.0s
  const heroSegs = [
    renderClipSegment({
      id: "h1",
      type: "image",
      source: path.join(OVERLAYS_DIR, "card-16x9-noise.png"),
      dur: 4.3,
      width: 1280,
      height: 720,
      kenBurns: "zoomIn",
    }),
    renderClipSegment({
      id: "h2",
      type: "video",
      source: clip16Mascotte,
      ss: Math.max(0.05, probeDurationSec(clip16Mascotte) - 10.2),
      dur: 5.2,
      width: 1280,
      height: 720,
      overlayPng: path.join(OVERLAYS_DIR, "callout-16x9-ritual.png"),
    }),
    renderClipSegment({
      id: "h3",
      type: "video",
      source: clip16Vinyl,
      ss: tailOffset(clip16Vinyl, 7.2),
      dur: 7.2,
      width: 1280,
      height: 720,
      overlayPng: path.join(OVERLAYS_DIR, "callout-16x9-vinyl.png"),
    }),
    renderClipSegment({
      id: "h4",
      type: "video",
      source: clip16Cassette,
      ss: Math.max(0.05, probeDurationSec(clip16Cassette) - 3.95),
      dur: 5.0,
      width: 1280,
      height: 720,
      overlayPng: path.join(OVERLAYS_DIR, "callout-16x9-decks.png"),
    }),
    renderClipSegment({
      id: "h5",
      type: "panImage",
      source: shot16Shelf,
      dur: 8.8,
      width: 1280,
      height: 720,
      overlayPng: path.join(OVERLAYS_DIR, "callout-16x9-shelf.png"),
    }),
    renderClipSegment({
      id: "h6",
      type: "image",
      source: path.join(OVERLAYS_DIR, "card-16x9-end.png"),
      dur: 6.25,
      width: 1280,
      height: 720,
      kenBurns: "zoomOut",
    }),
  ];
  concatSegmentsWithAudio(heroSegs, 0.35, audioPaths.hero, path.join(TRAILERS_DIR, "airroom-hero-35s.mp4"));

  // 2. VERTICAL SOCIAL 25s (720x1280) — 5 segments, 4 xfades * 0.30 = 1.2s -> sum 26.2s -> final 25.0s
  const socialSegs = [
    renderClipSegment({
      id: "s1",
      type: "video",
      source: clip9Vinyl,
      ss: tailOffset(clip9Vinyl, 5.7),
      dur: 5.7,
      width: 720,
      height: 1280,
      overlayPng: path.join(OVERLAYS_DIR, "callout-9x16-hook.png"),
    }),
    renderClipSegment({
      id: "s2",
      type: "video",
      source: clip9Showcase,
      ss: Math.max(0.05, probeDurationSec(clip9Showcase) - 2.35),
      dur: 3.2,
      width: 720,
      height: 1280,
      overlayPng: path.join(OVERLAYS_DIR, "callout-9x16-vinyl.png"),
    }),
    renderClipSegment({
      id: "s3",
      type: "video",
      source: clip9Cassette,
      ss: tailOffset(clip9Cassette, 6.6),
      dur: 6.6,
      width: 720,
      height: 1280,
      overlayPng: path.join(OVERLAYS_DIR, "callout-9x16-decks.png"),
    }),
    renderClipSegment({
      id: "s4",
      type: "panImage",
      source: shot9Shelf,
      dur: 5.4,
      width: 720,
      height: 1280,
      overlayPng: path.join(OVERLAYS_DIR, "callout-9x16-shelf.png"),
    }),
    renderClipSegment({
      id: "s5",
      type: "image",
      source: path.join(OVERLAYS_DIR, "card-9x16-end.png"),
      dur: 5.3,
      width: 720,
      height: 1280,
      kenBurns: "zoomOut",
    }),
  ];
  concatSegmentsWithAudio(socialSegs, 0.3, audioPaths.social, path.join(TRAILERS_DIR, "airroom-social-25s.mp4"));

  // 3. WALKTHROUGH 45s (1280x720) — 8 segs -> 7 xfades * 0.35 = 2.45s; sum = 47.45s -> final 45.0s
  const walkthroughSegs = [
    renderClipSegment({
      id: "w1",
      type: "video",
      source: clip16Mascotte,
      ss: Math.max(0.05, probeDurationSec(clip16Mascotte) - 10.2),
      dur: 5.2,
      width: 1280,
      height: 720,
      overlayPng: path.join(OVERLAYS_DIR, "callout-16x9-ritual.png"),
    }),
    renderClipSegment({
      id: "w2",
      type: "image",
      source: imgCohost,
      dur: 6.5,
      width: 1280,
      height: 720,
      kenBurns: "zoomIn",
      overlayPng: path.join(OVERLAYS_DIR, "callout-16x9-banter.png"),
    }),
    renderClipSegment({
      id: "w3",
      type: "image",
      source: imgVinylCrate,
      dur: 6.8,
      width: 1280,
      height: 720,
      kenBurns: "zoomOut",
      overlayPng: path.join(OVERLAYS_DIR, "callout-16x9-vinyl.png"),
    }),
    renderClipSegment({
      id: "w4",
      type: "image",
      source: fs.existsSync(path.join(VERIFY_DIR, "test-showcase.jpg"))
        ? path.join(VERIFY_DIR, "test-showcase.jpg")
        : clip16Showcase,
      ss: tailOffset(clip16Showcase, 3.6),
      dur: 3.6,
      width: 1280,
      height: 720,
      kenBurns: "zoomIn",
      overlayPng: path.join(OVERLAYS_DIR, "callout-16x9-banter.png"),
    }),
    renderClipSegment({
      id: "w5",
      type: "video",
      source: clip16Cd,
      ss: tailOffset(clip16Cd, 4.4),
      dur: 4.4,
      width: 1280,
      height: 720,
      overlayPng: path.join(OVERLAYS_DIR, "callout-16x9-decks.png"),
    }),
    renderClipSegment({
      id: "w6",
      type: "panImage",
      source: shot16Settings,
      dur: 7.6,
      width: 1280,
      height: 720,
      overlayPng: path.join(OVERLAYS_DIR, "callout-16x9-ambient.png"),
    }),
    renderClipSegment({
      id: "w7",
      type: "panImage",
      source: shot16Store,
      dur: 7.2,
      width: 1280,
      height: 720,
      overlayPng: path.join(OVERLAYS_DIR, "callout-16x9-shelf.png"),
    }),
    renderClipSegment({
      id: "w8",
      type: "image",
      source: path.join(OVERLAYS_DIR, "card-16x9-end.png"),
      dur: 6.15,
      width: 1280,
      height: 720,
      kenBurns: "zoomOut",
    }),
  ];
  concatSegmentsWithAudio(
    walkthroughSegs,
    0.35,
    audioPaths.walkthrough,
    path.join(TRAILERS_DIR, "airroom-walkthrough-45s.mp4"),
  );
}

// ============================================================================
// MAIN ORCHESTRATOR
// ============================================================================

async function main() {
  ensureDirs();
  let audioPaths = null;

  if (stageArg === "all" || stageArg === "capture") {
    captureAllScenesAndOverlays("all");
  } else if (stageArg === "capture16") {
    captureAllScenesAndOverlays("16x9");
  } else if (stageArg === "capture9") {
    captureAllScenesAndOverlays("9x16");
  } else if (stageArg === "fixclips") {
    captureAllScenesAndOverlays("fixclips");
  }
  if (stageArg === "all" || stageArg === "audio") {
    audioPaths = generateAllAudio();
  }
  if (stageArg === "all" || stageArg === "compose") {
    if (!audioPaths) {
      audioPaths = {
        hero: path.join(AUDIO_DIR, "master-hero.wav"),
        social: path.join(AUDIO_DIR, "master-social.wav"),
        walkthrough: path.join(AUDIO_DIR, "master-walkthrough.wav"),
      };
    }
    composeAllTrailers(audioPaths);
  }

  console.log("[done] Generated trailer suite:");
  for (const name of ["airroom-hero-35s.mp4", "airroom-social-25s.mp4", "airroom-walkthrough-45s.mp4"]) {
    const p = path.join(TRAILERS_DIR, name);
    if (fs.existsSync(p)) {
      const mb = (fs.statSync(p).size / (1024 * 1024)).toFixed(2);
      console.log(`  ✓ ${name} (${probeDurationSec(p).toFixed(2)}s · ${mb} MB)`);
    }
  }

  if (!keepScratch && stageArg === "all") {
    fs.rmSync(SCRATCH_DIR, { recursive: true, force: true });
    console.log("[cleanup] Removed temporary scratch folder.");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
