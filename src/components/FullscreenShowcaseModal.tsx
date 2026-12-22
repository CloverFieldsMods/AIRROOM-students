import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  CassetteTape,
  Check,
  Clock,
  Disc,
  Disc3,
  Lock,
  Maximize2,
  Minimize2,
  Palette,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { AlbumPalette } from "../lib/albumPalette";
import { getActiveSingleLineCaption } from "../lib/boothTiming";
import {
  getPressingRarityScore,
  getPressingRarityShortLabel,
} from "../lib/recordStore";
import { isDeckUnlocked } from "../lib/studentShop";
import {
  SHOWCASE_MOOD_OPTIONS,
  SHOW_FORMAT_OPTIONS,
  sanitizeShowcaseMood,
} from "../lib/studioSettings";
import { readMigratedBrowserStorage } from "../lib/storageMigration";
import type {
  BanterMode,
  BanterTurn,
  HostDuo,
  HostFormat,
  PlaybackPhase,
  PlayerDeckMode,
  PressingVariant,
  ShopItemId,
  ShowFormat,
  ShowcaseMood,
  StudioThemePreset,
  Track,
  VinylColorMode,
} from "../types";
import {
  WINTER_GIFT_JACKET_IMG_STYLE,
  isWinterGiftJacketImage,
} from "../lib/winterGift";
import PlayerDeckStage, { type DiscArtInfo } from "./PlayerDeckStage";
import VinylVariantStrip from "./VinylVariantStrip";

interface FullscreenShowcaseModalProps {
  open: boolean;
  onExit: () => void;
  isNativeFullscreen?: boolean;
  fullscreenBlockedByFrame?: boolean;
  onRequestMonitorFullscreen?: () => void;
  deckMode: PlayerDeckMode;
  onChangeDeckMode: (mode: PlayerDeckMode) => void;
  vinylColorMode: VinylColorMode;
  discInfo: DiscArtInfo | null;
  variants?: PressingVariant[];
  selectedVariant?: PressingVariant | null;
  isLoadingDiscArt?: boolean;
  currentTrack: Track | null;
  tracks: Track[];
  currentIndex: number;
  hasArt: boolean;
  failedArtIds: Record<string, boolean>;
  onArtError: (trackId: string) => void;
  palette: AlbumPalette;
  themePreset?: StudioThemePreset;
  glowColor: string;
  isPlaying: boolean;
  isRecordSpinning: boolean;
  isDiscPulledOut: boolean;
  phase: PlaybackPhase;
  stationName: string;
  stationFrequency: string;
  stationTagline: string;
  hosts: HostDuo;
  hostFormat: HostFormat;
  banterMode?: BanterMode;
  activeHostSlot: "A" | "B" | null;
  activeHostName: string | null;
  turns: BanterTurn[];
  activeTurnIndex: number;
  currentTime: number;
  duration: number;
  progressPercent: number;
  subtitleParts: string;
  statusLine: string;
  isMuted: boolean;
  prefersReducedMotion: boolean;
  onTogglePlayPause: () => void;
  onSeek: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onToggleMute: () => void;
  onStepTrack?: (delta: -1 | 1) => void;
  canStepPrev?: boolean;
  canStepNext?: boolean;
  cassetteSide?: "A" | "B";
  isFlippingTape?: boolean;
  onOpenPressingPicker?: () => void;
  onSelectVariant?: (variant: PressingVariant) => void;
  onResetAuto?: () => void;
  onOpenJCard?: () => void;
  isFocusLocked?: boolean;
  studyRemainingSec?: number;
  unlockedItems?: ShopItemId[];
  showcaseMood?: ShowcaseMood;
  onChangeShowcaseMood?: (mood: ShowcaseMood) => void;
  showcaseDeskClock?: boolean;
  onToggleShowcaseDeskClock?: (enabled: boolean) => void;
  showFormat?: ShowFormat;
}

const LEGACY_WARM_DIM_STORAGE_KEY = "pop-studio:fullscreen-warm-dim";
const WARM_DIM_STORAGE_KEY = "airroom:fullscreen-warm-dim";

const DECK_OPTIONS: Array<{
  id: PlayerDeckMode;
  label: string;
  Icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
}> = [
  { id: "vinyl", label: "Vinyl", Icon: Disc3 },
  { id: "cassette", label: "Cassette", Icon: CassetteTape },
  { id: "cd", label: "CD", Icon: Disc },
];

function formatSec(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function getHardwareFormatLabel(
  deckMode: PlayerDeckMode,
  vinylColorMode: VinylColorMode,
  discInfo: DiscArtInfo | null,
): string {
  if (deckMode === "cassette") return "Type II Chrome";
  if (deckMode === "cd") return "CD-DA · 44.1 kHz";
  if (vinylColorMode === "black") return "Classic Black 180g";
  if (vinylColorMode === "liquid") {
    return discInfo?.pressingType === "liquid" && discInfo.vinylColorLabel
      ? discInfo.vinylColorLabel
      : "Liquid-Filled Vinyl";
  }
  if (vinylColorMode === "splatter") {
    return discInfo?.pressingType === "splatter" && discInfo.vinylColorLabel
      ? discInfo.vinylColorLabel
      : "Splatter Vinyl";
  }
  if (vinylColorMode === "album") return "Cover-Matched Vinyl";
  if (vinylColorMode === "ruby") return "Ruby Red Vinyl";
  if (vinylColorMode === "cobalt") return "Cobalt Blue Vinyl";
  if (vinylColorMode === "mint") return "Emerald Mint Vinyl";
  if (vinylColorMode === "amber") return "Gold Amber Vinyl";
  if (vinylColorMode === "cream") return "Bone Cream Vinyl";
  if (vinylColorMode === "clear") return "Crystal Clear Vinyl";
  if (discInfo?.vinylColorLabel) return discInfo.vinylColorLabel;
  return "Classic Black 180g";
}

export default function FullscreenShowcaseModal({
  open,
  onExit,
  isNativeFullscreen = false,
  fullscreenBlockedByFrame = false,
  onRequestMonitorFullscreen,
  deckMode,
  onChangeDeckMode,
  vinylColorMode,
  discInfo,
  variants = [],
  selectedVariant = null,
  isLoadingDiscArt = false,
  currentTrack,
  tracks,
  currentIndex,
  hasArt,
  failedArtIds,
  onArtError,
  palette,
  themePreset = "auto",
  glowColor,
  isPlaying,
  isRecordSpinning,
  isDiscPulledOut,
  phase,
  stationName,
  stationFrequency,
  stationTagline,
  hosts,
  hostFormat,
  banterMode = "every",
  activeHostSlot,
  activeHostName,
  turns,
  activeTurnIndex,
  currentTime,
  duration,
  progressPercent,
  subtitleParts,
  statusLine,
  isMuted,
  prefersReducedMotion,
  onTogglePlayPause,
  onSeek,
  onToggleMute,
  onStepTrack,
  canStepPrev = false,
  canStepNext = false,
  cassetteSide = "A",
  isFlippingTape = false,
  onOpenPressingPicker,
  onSelectVariant,
  onResetAuto,
  onOpenJCard,
  isFocusLocked = false,
  studyRemainingSec,
  unlockedItems,
  showcaseMood,
  onChangeShowcaseMood,
  showcaseDeskClock = true,
  onToggleShowcaseDeskClock,
  showFormat = "hangout",
}: FullscreenShowcaseModalProps) {
  const [localMood, setLocalMood] = useState<ShowcaseMood>(() => {
    try {
      const legacyWarm = readMigratedBrowserStorage(WARM_DIM_STORAGE_KEY, [
        LEGACY_WARM_DIM_STORAGE_KEY,
      ]);
      if (legacyWarm === "1") return "warm-night";
      const saved = window.localStorage.getItem("airroom:showcase-mood");
      return sanitizeShowcaseMood(saved);
    } catch {
      return "album";
    }
  });
  const activeMood: ShowcaseMood = showcaseMood
    ? sanitizeShowcaseMood(showcaseMood)
    : localMood;
  const [moodMenuOpen, setMoodMenuOpen] = useState(false);
  const [clockNow, setClockNow] = useState<Date>(() => new Date());
  const [controlsIdle, setControlsIdle] = useState(false);
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>(() =>
    typeof window !== "undefined"
      ? { width: window.innerWidth, height: window.innerHeight }
      : { width: 1280, height: 800 },
  );

  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    const syncSize = () => {
      setViewportSize({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };
    syncSize();
    window.addEventListener("resize", syncSize, { passive: true });
    return () => window.removeEventListener("resize", syncSize);
  }, [open]);

  useEffect(() => {
    if (!open || !showcaseDeskClock || typeof window === "undefined") return;
    setClockNow(new Date());
    const id = window.setInterval(() => setClockNow(new Date()), 15000);
    return () => window.clearInterval(id);
  }, [open, showcaseDeskClock]);

  useEffect(() => {
    if (!open) setMoodMenuOpen(false);
  }, [open]);

  const handleSelectMood = (nextMood: ShowcaseMood) => {
    setLocalMood(nextMood);
    try {
      window.localStorage.setItem("airroom:showcase-mood", nextMood);
      window.localStorage.setItem(
        WARM_DIM_STORAGE_KEY,
        nextMood === "warm-night" ? "1" : "0",
      );
    } catch {
      // Ignore storage errors
    }
    onChangeShowcaseMood?.(nextMood);
    setMoodMenuOpen(false);
  };

  // Fade peripheral chrome after 3.5s of idle while playing so the hardware owns the room
  useEffect(() => {
    if (!open) {
      setControlsIdle(false);
      return;
    }

    let idleTimer: number | null = null;

    const resetIdle = () => {
      setControlsIdle(false);
      if (idleTimer !== null) {
        window.clearTimeout(idleTimer);
      }
      if (isPlaying && !moodMenuOpen) {
        idleTimer = window.setTimeout(() => {
          setControlsIdle(true);
        }, 3500);
      }
    };

    resetIdle();
    window.addEventListener("pointermove", resetIdle, { passive: true });
    window.addEventListener("pointerdown", resetIdle, { passive: true });
    window.addEventListener("keydown", resetIdle);

    return () => {
      if (idleTimer !== null) {
        window.clearTimeout(idleTimer);
      }
      window.removeEventListener("pointermove", resetIdle);
      window.removeEventListener("pointerdown", resetIdle);
      window.removeEventListener("keydown", resetIdle);
    };
  }, [open, isPlaying, moodMenuOpen]);

  const activeTurn =
    phase === "playing-break" && activeTurnIndex >= 0
      ? turns[activeTurnIndex] ?? null
      : null;

  const recentHostTurns = useMemo(() => {
    if (turns.length === 0) return [];
    if (phase === "playing-break" && activeTurnIndex >= 0) {
      const start = Math.max(0, activeTurnIndex - 1);
      return turns.slice(start, start + 3).map((turn, offset) => ({
        turn,
        idx: start + offset,
      }));
    }
    return turns.slice(-2).map((turn, offset) => ({
      turn,
      idx: Math.max(0, turns.length - 2) + offset,
    }));
  }, [turns, phase, activeTurnIndex]);

  const sortedVariants = useMemo(
    () =>
      [...variants].sort(
        (a, b) => getPressingRarityScore(b) - getPressingRarityScore(a),
      ),
    [variants],
  );

  const upNextTracks = useMemo(() => {
    if (tracks.length <= 1 || currentIndex < 0) return [];
    return tracks
      .slice(currentIndex + 1, currentIndex + 5)
      .map((item, offset) => ({
        track: item,
        number: currentIndex + 2 + offset,
      }));
  }, [tracks, currentIndex]);

  const displayStation = stationName.trim() || "AIRROOM";
  const displayFreq = stationFrequency.trim() || "98.4 FM";
  const hardwareLabel = getHardwareFormatLabel(deckMode, vinylColorMode, discInfo);
  const activeEditionRarity = useMemo(() => {
    if (deckMode !== "vinyl") return null;
    if (selectedVariant) return getPressingRarityShortLabel(selectedVariant);
    if (discInfo) {
      return getPressingRarityShortLabel({
        pressingType: discInfo.pressingType ?? null,
        patternType: discInfo.patternType ?? null,
        finish: discInfo.finish ?? null,
        isTranslucent: discInfo.isTranslucent,
        primaryHex: discInfo.vinylColorHex ?? null,
        label: discInfo.vinylColorLabel ?? null,
      });
    }
    return sortedVariants[0]
      ? getPressingRarityShortLabel(sortedVariants[0])
      : "180g Black";
  }, [deckMode, discInfo, selectedVariant, sortedVariants]);

  const hostsLabel =
    hostFormat === "solo" ? hosts[0].name : `${hosts[0].name} & ${hosts[1].name}`;
  const pacingLabel =
    banterMode === "chill"
      ? "Chill · Music first"
      : banterMode === "three"
        ? "Every 3 songs"
        : "Every song";
  const activeShowFormatOption =
    SHOW_FORMAT_OPTIONS.find((opt) => opt.id === showFormat) ??
    SHOW_FORMAT_OPTIONS[0];
  const activeMoodOption =
    SHOWCASE_MOOD_OPTIONS.find((opt) => opt.id === activeMood) ??
    SHOWCASE_MOOD_OPTIONS[0];
  const isRareActivePressing = useMemo(() => {
    if (deckMode !== "vinyl") return false;
    const pType = selectedVariant?.pressingType ?? discInfo?.pressingType;
    const pat = selectedVariant?.patternType ?? discInfo?.patternType;
    const translucent = selectedVariant?.isTranslucent ?? discInfo?.isTranslucent;
    return Boolean(
      pType === "liquid" ||
        pType === "splatter" ||
        pat === "picture-disc" ||
        pat === "marble" ||
        pat === "snowflake" ||
        pat === "liquid" ||
        pat === "splatter" ||
        pat === "pinwheel" ||
        pat === "swirl" ||
        translucent,
    );
  }, [deckMode, discInfo, selectedVariant]);
  const formattedDeskTime = useMemo(
    () =>
      clockNow.toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      }),
    [clockNow],
  );
  const formattedDeskDate = useMemo(
    () =>
      clockNow.toLocaleDateString([], {
        weekday: "short",
        month: "short",
        day: "numeric",
      }),
    [clockNow],
  );
  const safeProgress = Number.isFinite(progressPercent)
    ? Math.max(0, Math.min(100, progressPercent))
    : 0;
  const remainingSec = Math.max(0, duration - currentTime);
  const railFromColor =
    activeHostSlot === "A"
      ? "#F59E0B"
      : activeHostSlot === "B"
        ? "#2DD4BF"
        : palette.progressFrom || "#ECE6DC";
  const railToColor =
    activeHostSlot === "A"
      ? "#FDE68A"
      : activeHostSlot === "B"
        ? "#99F6E4"
        : palette.progressTo || "#FFFFFF";

  const hasVariantShelf =
    deckMode === "vinyl" && (sortedVariants.length > 0 || isLoadingDiscArt);

  const isCompactWidth = viewportSize.width < 640;
  const activeCaption = useMemo(() => {
    if (!activeTurn) return null;
    return getActiveSingleLineCaption(
      turns,
      activeTurnIndex,
      currentTime,
      duration,
      isCompactWidth ? 42 : 60,
    );
  }, [activeTurn, turns, activeTurnIndex, currentTime, duration, isCompactWidth]);
  const baseDeckH = isCompactWidth ? 256 : 306;
  const baseDeckW = isCompactWidth ? 328 : 416;
  const chromeReserve = controlsIdle ? 24 : isCompactWidth ? 136 : 146;
  const metaReserve = isCompactWidth ? (hasVariantShelf ? 218 : 176) : 186;
  const availH = Math.max(190, viewportSize.height - chromeReserve - metaReserve);
  const availW = (() => {
    if (viewportSize.width < 1024) {
      return Math.max(260, viewportSize.width - 36);
    }
    if (controlsIdle) {
      return Math.min(viewportSize.width - 64, 920);
    }
    const wingReserve = viewportSize.width >= 1280 ? 644 : 560;
    return Math.max(300, Math.min(viewportSize.width, 1400) - wingReserve - 64);
  })();
  const maxFitScale = Math.min(availH / baseDeckH, availW / baseDeckW);
  const desiredScaleCap = controlsIdle
    ? prefersReducedMotion
      ? 1.56
      : 1.82
    : 1.36;
  const stageScale = Number(
    Math.max(0.74, Math.min(desiredScaleCap, maxFitScale)).toFixed(3),
  );
  const stageHeightPx = Math.round(baseDeckH * stageScale);

  const isDark =
    activeMood === "listening-bar" || activeMood === "vinyl-gold"
      ? true
      : activeMood === "gallery"
        ? false
        : palette.isDarkAmbient;
  const moodCanvas =
    activeMood === "listening-bar"
      ? "#16100C"
      : activeMood === "vinyl-gold"
        ? "#14100B"
        : activeMood === "gallery"
          ? "#F4F0E7"
          : palette.canvas;
  const moodInk =
    activeMood === "listening-bar" || activeMood === "vinyl-gold"
      ? "#F5EFE4"
      : activeMood === "gallery"
        ? "#1C1915"
        : palette.ink;
  const isAutoAlbumMatch = hasArt && themePreset === "auto" && activeMood === "album";
  const paletteCssVars = useMemo(
    () =>
      ({
        "--ps-canvas": moodCanvas,
        "--ps-cloud-1": palette.cloud1,
        "--ps-cloud-2": palette.cloud2,
        "--ps-cloud-3": palette.cloud3,
        "--ps-ink": moodInk,
        "--ps-muted": activeMood === "gallery" ? "#5F574D" : palette.muted,
        "--ps-accent": activeMood === "vinyl-gold" ? "#D4A24A" : activeMood === "listening-bar" ? "#C57C44" : palette.accent,
        "--ps-accent-ink": activeMood === "vinyl-gold" || activeMood === "listening-bar" ? "#1A1208" : palette.accentInk,
        "--ps-border": palette.border,
        "--ps-glow": palette.glow,
        "--ps-progress-from": activeMood === "vinyl-gold" ? "#D4A24A" : palette.progressFrom,
        "--ps-progress-to": activeMood === "vinyl-gold" ? "#F5DC99" : palette.progressTo,
      }) as React.CSSProperties,
    [palette, moodCanvas, moodInk, activeMood],
  );
  const inkText = isDark ? "text-[#F5EFE6]" : "text-[var(--ps-ink)]";
  const secondaryText = isDark ? "text-[#E1D8CA]" : "text-[var(--ps-ink)]";
  const mutedText = isDark ? "text-[#B5A99B]" : "text-[var(--ps-muted)]";
  const subtleText = isDark ? "text-[#93877A]" : "text-[var(--ps-muted)]";
  const hairlineBorder = isDark ? "border-white/[0.12]" : "border-black/[0.1]";
  const glassBtn = isDark
    ? "bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.14] text-[#F1ECE4] focus-visible:ring-white/60"
    : "bg-black/[0.05] hover:bg-black/[0.1] border border-black/[0.12] text-[var(--ps-ink)] focus-visible:ring-black/40";

  const modalContent = (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Full screen vinyl and deck listening showcase"
          data-ambient={isDark ? "dark" : "light"}
          data-showcase-mood={activeMood}
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          style={{
            ...paletteCssVars,
            backgroundColor: moodCanvas,
            color: moodInk,
          }}
          className="fixed inset-0 w-screen h-dvh z-50 overflow-hidden select-none flex flex-col justify-between theme-transition"
        >
          {/* Expressive Room Mood Atmospheric Backdrop */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {activeMood === "vinyl-gold" ? (
              <>
                <div
                  className={`absolute inset-0 ${!prefersReducedMotion ? "showcase-aura-motion" : ""}`}
                  style={{
                    background:
                      "radial-gradient(ellipse 68% 54% at 50% 24%, rgba(212, 162, 74, 0.28) 0%, rgba(125, 90, 30, 0.14) 38%, rgba(20, 16, 11, 0.94) 78%), radial-gradient(circle at 82% 86%, rgba(245, 220, 153, 0.14) 0%, transparent 52%)",
                  }}
                />
                <div
                  className="absolute inset-x-0 bottom-0 h-[38%]"
                  style={{
                    background:
                      "radial-gradient(ellipse 60% 62% at 50% 100%, rgba(212, 162, 74, 0.22) 0%, transparent 72%)",
                  }}
                />
              </>
            ) : activeMood === "listening-bar" ? (
              <>
                <div
                  className={`absolute inset-0 ${!prefersReducedMotion ? "showcase-aura-motion" : ""}`}
                  style={{
                    background:
                      "radial-gradient(ellipse 62% 52% at 50% 18%, rgba(196, 120, 62, 0.28) 0%, rgba(92, 46, 22, 0.18) 40%, rgba(22, 16, 12, 0.96) 80%), radial-gradient(circle at 18% 82%, rgba(164, 96, 48, 0.12) 0%, transparent 54%)",
                  }}
                />
                <div
                  className="absolute inset-x-0 bottom-0 h-[42%]"
                  style={{
                    background:
                      "radial-gradient(ellipse 58% 60% at 50% 100%, rgba(208, 134, 68, 0.2) 0%, transparent 74%)",
                  }}
                />
              </>
            ) : activeMood === "gallery" ? (
              <div
                className="absolute inset-0"
                style={{
                  background:
                    "radial-gradient(ellipse 72% 48% at 50% 0%, rgba(255, 252, 244, 0.85) 0%, transparent 66%), radial-gradient(circle at 50% 95%, rgba(196, 174, 132, 0.2) 0%, transparent 58%)",
                }}
              />
            ) : isAutoAlbumMatch ? (
              <>
                <div
                  className={`absolute inset-0 transition-opacity duration-700 ${!prefersReducedMotion ? "showcase-aura-motion" : ""}`}
                  style={{
                    background: isDark
                      ? `radial-gradient(ellipse 75% 58% at 50% 22%, ${palette.glow} 0%, ${palette.progressFrom} 32%, rgba(12, 12, 18, 0.94) 76%), radial-gradient(circle at 82% 88%, ${palette.cloud2} 0%, transparent 56%)`
                      : `radial-gradient(ellipse 75% 56% at 50% 14%, ${palette.glow} 0%, transparent 66%), radial-gradient(circle at 84% 88%, ${palette.progressTo} 0%, transparent 52%)`,
                    opacity: isDark ? 0.68 : 0.3,
                  }}
                />
                <div
                  className="absolute inset-x-0 bottom-0 h-[44%] transition-opacity duration-700"
                  style={{
                    background: `radial-gradient(ellipse 56% 60% at 50% 100%, ${palette.progressTo || glowColor} 0%, transparent 72%)`,
                    opacity: isDark ? 0.18 : 0.15,
                  }}
                />
              </>
            ) : (
              <div
                className={`absolute inset-0 theme-transition ${!prefersReducedMotion ? "showcase-aura-motion" : ""}`}
                style={{
                  background: `radial-gradient(ellipse 76% 52% at 50% -6%, ${palette.cloud1} 0%, transparent 68%), radial-gradient(circle at 88% 92%, ${palette.cloud2} 0%, transparent 56%)`,
                }}
              />
            )}
          </div>

          {/* Warm Night comfort overlay */}
          {activeMood === "warm-night" && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20"
              style={{
                background: isDark
                  ? "radial-gradient(circle at 50% 45%, rgba(214, 152, 86, 0.14) 0%, rgba(22, 13, 8, 0.46) 100%)"
                  : "radial-gradient(circle at 50% 45%, rgba(214, 152, 86, 0.16) 0%, rgba(170, 114, 58, 0.22) 100%)",
              }}
            />
          )}

          {/* Subtle Ambient Desk Clock (stays softly visible in idle cinema mode) */}
          {showcaseDeskClock && (
            <div
              aria-label="Current local time"
              className={`pointer-events-none fixed top-5 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center transition-all duration-700 ease-out ${
                controlsIdle
                  ? "opacity-90 translate-y-0"
                  : "opacity-0 -translate-y-2"
              }`}
            >
              <span
                className={`font-display text-3xl sm:text-4xl font-semibold tracking-tight tabular-nums leading-none ${inkText}`}
              >
                {formattedDeskTime}
              </span>
              <span className={`mt-1 text-[11px] tracking-wide uppercase font-mono tabular-nums ${mutedText}`}>
                {formattedDeskDate}
                {isFocusLocked && typeof studyRemainingSec === "number"
                  ? ` · Focus ${formatSec(studyRemainingSec)}`
                  : ""}
              </span>
            </div>
          )}

          {/* Minimal Top Bar (collapses smoothly so hardware fills the room) */}
          <header
            aria-hidden={controlsIdle}
            className={`relative z-30 shrink-0 w-full max-w-[1400px] mx-auto px-5 sm:px-8 flex items-center justify-between gap-4 overflow-hidden transition-all duration-700 ease-out ${
              controlsIdle
                ? "max-h-0 pt-0 pb-0 opacity-0 pointer-events-none"
                : "max-h-20 pt-3.5 sm:pt-5 pb-1.5 opacity-100"
            }`}
          >
            {/* Left: Quiet station identity */}
            <div className="flex items-center gap-2.5 min-w-0">
              <span className={`font-display text-sm sm:text-base font-medium tracking-tight whitespace-nowrap truncate max-w-[160px] sm:max-w-[240px] ${inkText}`}>
                {displayStation}
              </span>
              <span className={`text-xs hidden sm:inline ${subtleText}`} aria-hidden="true">
                ·
              </span>
              <span className={`text-xs font-mono tabular-nums hidden sm:inline whitespace-nowrap ${mutedText}`}>
                {displayFreq}
              </span>
              <span className={`text-xs hidden md:inline ${subtleText}`} aria-hidden="true">
                ·
              </span>
              <span className={`text-xs hidden md:inline truncate max-w-[220px] ${mutedText}`}>
                {isFocusLocked && typeof studyRemainingSec === "number"
                  ? `Focus Lock · ${formatSec(studyRemainingSec)}`
                  : statusLine}
              </span>
            </div>

            {/* Center: Calm Deck Look Switcher */}
            <div
              role="radiogroup"
              aria-label="Full screen deck look"
              className={`inline-flex items-center p-1 rounded-full border shrink-0 ${
                isDark
                  ? "bg-white/[0.07] border-white/[0.1]"
                  : "bg-black/[0.05] border-black/[0.08]"
              }`}
            >
              {DECK_OPTIONS.map(({ id, label, Icon }) => {
                const active = deckMode === id;
                const unlocked = !unlockedItems || isDeckUnlocked(id, unlockedItems);
                const disabled = isFocusLocked || !unlocked;
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={disabled}
                    title={
                      isFocusLocked
                        ? "Deck switching is locked during your study timer"
                        : !unlocked
                          ? `Unlock ${label} Deck in the Coin Shop`
                          : label
                    }
                    onClick={() => onChangeDeckMode(id)}
                    style={
                      active
                        ? {
                            backgroundColor: palette.accent,
                            color: palette.accentInk,
                          }
                        : undefined
                    }
                    className={
                      active
                        ? "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                        : `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 ${
                            isDark
                              ? "text-[#C7C0D1] hover:text-[#F1ECE4] focus-visible:ring-white/60"
                              : "text-[var(--ps-muted)] hover:text-[var(--ps-ink)] focus-visible:ring-black/40"
                          }`
                    }
                  >
                    {!unlocked ? (
                      <Lock className="w-3 h-3 shrink-0" aria-hidden={true} />
                    ) : (
                      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                    )}
                    <span className="hidden sm:inline">{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Right: Monitor Fullscreen / Night Comfort / Exit */}
            <div className="flex items-center gap-2 shrink-0">
              {!isNativeFullscreen && fullscreenBlockedByFrame && (
                <span
                  title="This preview pane sits inside a browser frame that blocks full-monitor mode. Press F11 or switch to the standalone AIRROOM tab for true full screen."
                  className={`hidden xl:inline text-[11px] whitespace-nowrap mr-1 ${mutedText}`}
                >
                  Press F11 or open standalone tab for monitor view
                </span>
              )}

              {!isNativeFullscreen && !fullscreenBlockedByFrame && onRequestMonitorFullscreen && (
                <button
                  type="button"
                  onClick={onRequestMonitorFullscreen}
                  title="Expand across your full monitor"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 ${glassBtn}`}
                >
                  <Maximize2 className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                  <span className="hidden sm:inline">Full Monitor</span>
                </button>
              )}

              {onToggleShowcaseDeskClock && (
                <button
                  type="button"
                  aria-pressed={showcaseDeskClock}
                  onClick={() => onToggleShowcaseDeskClock(!showcaseDeskClock)}
                  title={showcaseDeskClock ? "Hide ambient desk clock" : "Show ambient desk clock when idle"}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 ${
                    showcaseDeskClock
                      ? isDark
                        ? "bg-white/[0.14] border border-white/[0.22] text-[#F5EFE6]"
                        : "bg-black/[0.09] border border-black/[0.16] text-[var(--ps-ink)]"
                      : glassBtn
                  }`}
                >
                  <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                  <span className="hidden md:inline tabular-nums">{formattedDeskTime}</span>
                </button>
              )}

              <div className="relative">
                <button
                  type="button"
                  aria-expanded={moodMenuOpen}
                  aria-haspopup="menu"
                  onClick={() => setMoodMenuOpen((prev) => !prev)}
                  title="Switch room mood lighting"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 ${
                    activeMood === "vinyl-gold"
                      ? "brushed-gold-foil font-semibold"
                      : glassBtn
                  }`}
                >
                  <Palette className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                  <span className="hidden sm:inline">{activeMoodOption.shortLabel}</span>
                </button>

                <AnimatePresence>
                  {moodMenuOpen && (
                    <motion.div
                      role="menu"
                      aria-label="Room mood lighting"
                      initial={prefersReducedMotion ? false : { opacity: 0, y: -6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4, scale: 0.98 }}
                      transition={{ duration: 0.16, ease: "easeOut" }}
                      className={`fixed sm:absolute right-4 sm:right-0 top-14 sm:top-full sm:mt-2 z-50 w-60 rounded-2xl p-1.5 border shadow-2xl backdrop-blur-xl ${
                        isDark
                          ? "bg-[#1B1714]/92 border-white/[0.14] text-[#F5EFE6]"
                          : "bg-[#FAF6EE]/95 border-black/[0.12] text-[#1C1915]"
                      }`}
                    >
                      {SHOWCASE_MOOD_OPTIONS.map((opt) => {
                        const selected = opt.id === activeMood;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="menuitemradio"
                            aria-checked={selected}
                            onClick={() => handleSelectMood(opt.id)}
                            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors ${
                              selected
                                ? isDark
                                  ? "bg-white/[0.12]"
                                  : "bg-black/[0.08]"
                                : isDark
                                  ? "hover:bg-white/[0.07]"
                                  : "hover:bg-black/[0.04]"
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className="w-5 h-5 rounded-full shrink-0 border border-white/25"
                              style={{ background: opt.swatch }}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold leading-tight truncate">
                                {opt.label}
                              </p>
                              <p className={`text-[10px] leading-tight truncate mt-0.5 ${isDark ? "text-[#B5A99B]" : "text-[#635B52]"}`}>
                                {opt.description}
                              </p>
                            </div>
                            {selected && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />}
                          </button>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <button
                type="button"
                onClick={onExit}
                aria-label="Exit Full Screen mode (Escape)"
                title="Exit Full Screen (Esc / F)"
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 ${glassBtn}`}
              >
                <Minimize2 className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                <span>Exit</span>
              </button>
            </div>
          </header>

          {/* Cinematic 3-Column Stage (Left Specs · Center Hero Deck · Right Variant Shelf / Up Next) */}
          <main className="relative z-10 flex-1 w-full max-w-[1400px] mx-auto px-5 sm:px-8 py-2 flex items-center justify-center min-h-0 overflow-hidden">
            <div className="w-full grid grid-cols-1 lg:grid-cols-[248px_minmax(0,1fr)_248px] xl:grid-cols-[276px_minmax(0,1fr)_276px] items-center gap-6 xl:gap-10">
              {/* Left Wing: Quiet Pressing Specs & Studio Liner Notes */}
              <aside
                aria-label="Session details and liner notes"
                aria-hidden={controlsIdle}
                className={`hidden lg:flex flex-col text-left transition-opacity duration-700 ease-out ${
                  controlsIdle ? "opacity-0 pointer-events-none" : "opacity-95"
                }`}
              >
                {/* Bold Vinyl-Shop Display Plaque */}
                <div
                  className={`rounded-2xl p-3.5 mb-4 ${
                    isDark ? "vinyl-shop-plaque" : "vinyl-shop-plaque-light"
                  }`}
                >
                  {isRareActivePressing && !prefersReducedMotion && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 w-1/2 gold-foil-glint"
                    />
                  )}
                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-[0.14em] font-semibold ${
                        isRareActivePressing
                          ? isDark
                            ? "text-amber-300"
                            : "text-amber-800"
                          : subtleText
                      }`}
                    >
                      {isRareActivePressing && (
                        <Sparkles className="w-3 h-3 shrink-0" aria-hidden={true} />
                      )}
                      <span>{isRareActivePressing ? "Rare Pressing" : "Now Spinning"}</span>
                    </span>
                    <span className={`text-[10px] font-mono tabular-nums ${subtleText}`}>
                      {displayFreq}
                    </span>
                  </div>
                  <p className={`relative z-10 mt-1.5 font-display text-sm font-semibold leading-snug truncate ${inkText}`}>
                    {hardwareLabel}
                  </p>
                  <p className={`relative z-10 mt-0.5 text-[11px] truncate ${mutedText}`}>
                    {[
                      activeEditionRarity,
                      activeShowFormatOption.label,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>

                <div className={`space-y-2.5 border-t pt-3.5 ${hairlineBorder}`}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className={`text-[11px] shrink-0 ${subtleText}`}>On Air</span>
                    <span className={`text-xs font-medium truncate text-right ${secondaryText}`}>
                      {hostsLabel}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className={`text-[11px] shrink-0 ${subtleText}`}>Format</span>
                    <span className={`text-xs font-medium truncate text-right ${secondaryText}`}>
                      {activeShowFormatOption.label}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className={`text-[11px] shrink-0 ${subtleText}`}>Pacing</span>
                    <span className={`text-xs truncate text-right ${mutedText}`}>
                      {pacingLabel}
                    </span>
                  </div>
                  {currentTrack?.genre && (
                    <div className="flex items-baseline justify-between gap-3">
                      <span className={`text-[11px] shrink-0 ${subtleText}`}>Genre</span>
                      <span className={`text-xs truncate text-right ${mutedText}`}>
                        {currentTrack.genre}
                      </span>
                    </div>
                  )}
                </div>

                {/* Quiet Host Liner Note */}
                <div className={`mt-5 border-t pt-4 space-y-2.5 ${hairlineBorder}`}>
                  <p className={`text-[11px] font-medium ${subtleText}`}>
                    {phase === "playing-break" ? "Studio Mic" : "Liner Notes"}
                  </p>
                  {recentHostTurns.length > 0 ? (
                    <div className="space-y-2">
                      {recentHostTurns.map(({ turn, idx }) => {
                        const isLive =
                          phase === "playing-break" && idx === activeTurnIndex;
                        const turnSlot =
                          turn.slot ?? (turn.host === hosts[1].name ? "B" : "A");
                        return (
                          <p
                            key={`${idx}-${turn.host}`}
                            className={`text-xs leading-relaxed line-clamp-3 transition-opacity duration-200 ${
                              isLive
                                ? inkText
                                : phase === "playing-break"
                                  ? `${mutedText} opacity-70`
                                  : mutedText
                            }`}
                          >
                            <span
                              className={
                                turnSlot === "B"
                                  ? isDark
                                    ? "font-semibold text-teal-300/90 mr-1.5"
                                    : "font-semibold text-teal-800 mr-1.5"
                                  : isDark
                                    ? "font-semibold text-amber-200/90 mr-1.5"
                                    : "font-semibold text-amber-800 mr-1.5"
                              }
                            >
                              {turn.host}
                            </span>
                            <span>{turn.text}</span>
                          </p>
                        );
                      })}
                    </div>
                  ) : (
                    <p className={`text-xs leading-relaxed ${subtleText}`}>
                      {stationTagline.trim() ||
                        (banterMode === "chill"
                          ? "Uninterrupted vinyl room listening."
                          : "Host commentary appears here between records.")}
                    </p>
                  )}
                </div>
              </aside>

              {/* Centerpiece: Dominant Vinyl / Cassette / CD Hardware + Track Title */}
              <div className="relative flex flex-col items-center text-center min-w-0">
                {/* Soft Plinth Horizon Light Pool */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1/2 top-[54%] -translate-x-1/2 -translate-y-1/2 w-[94%] max-w-[700px] h-[260px] rounded-full opacity-40"
                  style={{
                    background: `radial-gradient(ellipse 68% 65% at 50% 50%, ${glowColor} 0%, transparent 72%)`,
                  }}
                />

                <PlayerDeckStage
                  variant="stage"
                  expanded={controlsIdle}
                  stageScale={stageScale}
                  stageHeightPx={stageHeightPx}
                  deckMode={deckMode}
                  onChangeDeckMode={onChangeDeckMode}
                  vinylColorMode={vinylColorMode}
                  discInfo={discInfo}
                  currentTrack={currentTrack}
                  tracks={tracks}
                  currentIndex={currentIndex}
                  hasArt={hasArt}
                  failedArtIds={failedArtIds}
                  onArtError={onArtError}
                  palette={palette}
                  glowColor={glowColor}
                  isPlaying={isPlaying}
                  isRecordSpinning={isRecordSpinning}
                  isDiscPulledOut={isDiscPulledOut}
                  phase={phase}
                  stationName={stationName}
                  stationFrequency={stationFrequency}
                  stationTagline={stationTagline}
                  hosts={hosts}
                  hostFormat={hostFormat}
                  activeHostSlot={activeHostSlot}
                  activeHostName={activeHostName}
                  turns={turns}
                  currentTime={currentTime}
                  duration={duration}
                  progressPercent={progressPercent}
                  prefersReducedMotion={prefersReducedMotion}
                  onTogglePlayPause={onTogglePlayPause}
                  onSeek={onSeek}
                  cassetteSide={cassetteSide}
                  isFlippingTape={isFlippingTape}
                  onOpenPressingPicker={onOpenPressingPicker}
                  onOpenJCard={onOpenJCard}
                  unlockedItems={unlockedItems}
                  isFocusLocked={isFocusLocked}
                />

                {/* Subtle hairline grounding plane below hardware */}
                <div
                  aria-hidden="true"
                  className={`w-full max-w-[480px] h-px bg-gradient-to-r from-transparent to-transparent mb-3.5 ${
                    isDark ? "via-white/[0.14]" : "via-black/[0.12]"
                  }`}
                />

                {/* Calm Track Title, Unboxed Metadata & Always-Visible Groove Progress Rail */}
                <div className="w-full max-w-[560px] px-2">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={`fs-meta-${currentTrack?.id ?? "none"}`}
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                      transition={{ duration: 0.24, ease: "easeOut" }}
                    >
                      <h2 className={`font-display text-2xl sm:text-3xl lg:text-[34px] font-semibold tracking-tight leading-tight [text-wrap:balance] ${inkText}`}>
                        {currentTrack?.title ?? displayStation}
                      </h2>
                      {subtitleParts && (
                        <p className={`mt-1.5 text-sm sm:text-[15px] truncate ${mutedText}`}>
                          {subtitleParts}
                        </p>
                      )}
                    </motion.div>
                  </AnimatePresence>

                  {/* Always-visible Groove Progress Rail */}
                  <div className="mt-4 w-full max-w-[460px] mx-auto">
                    <div className="flex items-center gap-3.5">
                      <span className={`text-[11px] font-mono tabular-nums w-9 text-right shrink-0 ${secondaryText}`}>
                        {formatSec(currentTime)}
                      </span>

                      <div className="group relative h-6 flex-1 flex items-center">
                        <div
                          className={`relative w-full h-[3px] group-hover:h-[5px] transition-[height] duration-200 rounded-full ${
                            isDark ? "bg-white/[0.14]" : "bg-black/[0.12]"
                          }`}
                        >
                          {[25, 50, 75].map((tick) => (
                            <span
                              key={tick}
                              aria-hidden="true"
                              className={`pointer-events-none absolute top-1/2 -translate-y-1/2 w-px h-2 ${
                                isDark ? "bg-white/20" : "bg-black/20"
                              }`}
                              style={{ left: `${tick}%` }}
                            />
                          ))}

                          <div
                            className="h-full rounded-full transition-[width] duration-150"
                            style={{
                              width: `${safeProgress}%`,
                              backgroundImage: `linear-gradient(90deg, ${railFromColor}, ${railToColor})`,
                            }}
                          />

                          <span
                            aria-hidden="true"
                            className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full transition-[left,transform] duration-150 group-hover:scale-125 ${
                              isDark ? "bg-[#F8F5EE]" : "bg-[#18181B]"
                            }`}
                            style={{
                              left: `${safeProgress}%`,
                              boxShadow: `0 0 10px ${railToColor}, 0 0 3px ${
                                isDark ? "rgba(255,255,255,0.9)" : "rgba(0,0,0,0.28)"
                              }`,
                              opacity: safeProgress > 0 || isPlaying ? 1 : 0.45,
                            }}
                          />
                        </div>

                        {phase === "playing-track" && duration > 0 && !isFocusLocked && (
                          <input
                            type="range"
                            min={0}
                            max={duration}
                            step={0.25}
                            value={Math.min(currentTime, duration)}
                            onChange={onSeek}
                            aria-label="Seek track position"
                            className="absolute inset-0 w-full opacity-0 cursor-pointer"
                          />
                        )}
                      </div>

                      <span className={`text-[11px] font-mono tabular-nums w-9 text-left shrink-0 ${subtleText}`}>
                        {formatSec(duration)}
                      </span>
                    </div>

                    <div className="mt-1.5 min-h-[20px] flex items-center justify-center max-w-full overflow-hidden">
                      <AnimatePresence mode="wait">
                        {activeCaption ? (
                          <motion.p
                            key={`fs-cap-${activeCaption.key}`}
                            initial={prefersReducedMotion ? false : { opacity: 0, y: 3 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -3 }}
                            transition={{ duration: 0.16, ease: "easeOut" }}
                            aria-live="polite"
                            className={`text-[11px] sm:text-xs font-medium whitespace-nowrap truncate max-w-full leading-tight ${secondaryText}`}
                          >
                            <span
                              className={
                                (activeCaption.slot ?? activeHostSlot) === "B"
                                  ? isDark
                                    ? "font-semibold text-teal-300 mr-1.5"
                                    : "font-semibold text-teal-800 mr-1.5"
                                  : isDark
                                    ? "font-semibold text-amber-200 mr-1.5"
                                    : "font-semibold text-amber-800 mr-1.5"
                              }
                            >
                              {activeCaption.host}:
                            </span>
                            <span>{activeCaption.text}</span>
                          </motion.p>
                        ) : phase === "loading-break" ? (
                          <motion.p
                            key="fs-loading-break"
                            initial={prefersReducedMotion ? false : { opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={prefersReducedMotion ? undefined : { opacity: 0 }}
                            className={`text-[11px] ${mutedText}`}
                          >
                            {statusLine}
                          </motion.p>
                        ) : (
                          <p className={`text-[11px] font-mono tabular-nums ${subtleText}`}>
                            {tracks.length > 0
                              ? `Track ${currentIndex + 1} of ${tracks.length}${
                                  duration > 0 ? ` · -${formatSec(remainingSec)} left` : ""
                                }`
                              : displayFreq}
                          </p>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>

                  {/* Mobile / Tablet Live Mini-Disc Strip */}
                  {hasVariantShelf && onSelectVariant && onResetAuto && onOpenPressingPicker && (
                    <div
                      aria-hidden={controlsIdle}
                      className={`transition-opacity duration-500 ${
                        controlsIdle ? "opacity-0 pointer-events-none" : "opacity-100"
                      }`}
                    >
                      <VinylVariantStrip
                        variant="stage-mobile"
                        variants={sortedVariants}
                        discInfo={discInfo}
                        selectedVariant={selectedVariant}
                        isLoadingDiscArt={isLoadingDiscArt}
                        isFocusLocked={isFocusLocked}
                        isDarkAmbient={isDark}
                        accentHex={palette.progressFrom || glowColor}
                        onSelectVariant={onSelectVariant}
                        onResetAuto={onResetAuto}
                        onOpenAllEditions={onOpenPressingPicker}
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Right Wing: Live Vinyl Variant Shelf or Up Next Queue */}
              <aside
                aria-label={deckMode === "vinyl" ? "Pressing variants and queue" : "Up next"}
                aria-hidden={controlsIdle}
                className={`hidden lg:flex flex-col text-left transition-opacity duration-700 ease-out ${
                  controlsIdle ? "opacity-0 pointer-events-none" : "opacity-95"
                }`}
              >
                {deckMode === "vinyl" && onSelectVariant && onResetAuto && onOpenPressingPicker ? (
                  <div className="space-y-4">
                    <VinylVariantStrip
                      variant="stage"
                      variants={sortedVariants}
                      discInfo={discInfo}
                      selectedVariant={selectedVariant}
                      isLoadingDiscArt={isLoadingDiscArt}
                      isFocusLocked={isFocusLocked}
                      isDarkAmbient={isDark}
                      accentHex={palette.progressFrom || glowColor}
                      onSelectVariant={onSelectVariant}
                      onResetAuto={onResetAuto}
                      onOpenAllEditions={onOpenPressingPicker}
                    />

                    {upNextTracks.length > 0 && (
                      <div className={`border-t pt-3.5 space-y-2 ${hairlineBorder}`}>
                        <p className={`text-[11px] font-medium ${subtleText}`}>Up Next</p>
                        <div className="space-y-1.5">
                          {upNextTracks.slice(0, 2).map(({ track: nextItem, number }) => (
                            <div
                              key={`${nextItem.id}-${number}`}
                              className="flex items-center gap-2.5 min-w-0"
                            >
                              <span className={`text-[10px] font-mono tabular-nums w-4 shrink-0 ${subtleText}`}>
                                {String(number).padStart(2, "0")}
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className={`text-xs font-medium truncate ${secondaryText}`}>
                                  {nextItem.title}
                                </p>
                                <p className={`text-[10px] truncate ${subtleText}`}>
                                  {nextItem.artist}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className={`border-t pt-4 space-y-3 ${hairlineBorder}`}>
                    <div className="flex items-center justify-between gap-2">
                      <p className={`text-[11px] font-medium ${subtleText}`}>
                        {deckMode === "cassette"
                          ? `Cassette · Side ${cassetteSide}`
                          : "CD-DA · Up Next"}
                      </p>
                      {deckMode === "cassette" && onOpenJCard && (
                        <button
                          type="button"
                          onClick={onOpenJCard}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${glassBtn}`}
                        >
                          <CassetteTape className="w-3 h-3" aria-hidden="true" />
                          <span>J-Card</span>
                        </button>
                      )}
                    </div>

                    {upNextTracks.length > 0 ? (
                      <div className="space-y-2.5">
                        {upNextTracks.map(({ track: nextItem, number }) => (
                          <div
                            key={`${nextItem.id}-${number}`}
                            className="flex items-center gap-2.5 min-w-0"
                          >
                            {nextItem.art && !failedArtIds[nextItem.id] ? (
                              <div
                                className={`relative w-8 h-8 rounded-md overflow-hidden shrink-0 border ${
                                  isDark ? "border-white/15" : "border-black/15"
                                }`}
                              >
                                <img
                                  src={nextItem.art}
                                  alt=""
                                  onError={() => onArtError(nextItem.id)}
                                  style={
                                    isWinterGiftJacketImage(nextItem.art)
                                      ? WINTER_GIFT_JACKET_IMG_STYLE
                                      : undefined
                                  }
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            ) : (
                              <div
                                className={`w-8 h-8 rounded-md border flex items-center justify-center shrink-0 text-[10px] font-mono tabular-nums ${
                                  isDark
                                    ? "bg-white/[0.06] border-white/10 text-[#8E8799]"
                                    : "bg-black/[0.05] border-black/10 text-[var(--ps-muted)]"
                                }`}
                              >
                                {String(number).padStart(2, "0")}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className={`text-xs font-medium truncate ${secondaryText}`}>
                                {nextItem.title}
                              </p>
                              <p className={`text-[10px] truncate ${subtleText}`}>
                                {nextItem.artist}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className={`text-xs ${subtleText}`}>
                        Final track in this crate.
                      </p>
                    )}
                  </div>
                )}
              </aside>
            </div>
          </main>

          {/* Quiet Bottom Transport Dock (collapses smoothly so hardware owns the space) */}
          <footer
            aria-hidden={controlsIdle}
            className={`relative z-30 shrink-0 w-full max-w-[540px] mx-auto px-5 overflow-hidden transition-all duration-700 ease-out ${
              controlsIdle
                ? "max-h-0 pt-0 pb-0 opacity-0 pointer-events-none"
                : "max-h-24 pt-1.5 pb-4 sm:pb-6 opacity-100"
            }`}
          >
            {/* Calm Centered Transport */}
            <div className="flex items-center justify-center gap-3.5 sm:gap-5">
              <button
                type="button"
                onClick={onToggleMute}
                aria-pressed={isMuted}
                aria-label={isMuted ? "Unmute audio (M)" : "Mute audio (M)"}
                title={isMuted ? "Unmute (M)" : "Mute (M)"}
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 ${
                  isDark
                    ? "text-[#A9A2B5] hover:text-[#F1ECE4] hover:bg-white/[0.08] focus-visible:ring-white/60"
                    : "text-[var(--ps-muted)] hover:text-[var(--ps-ink)] hover:bg-black/[0.06] focus-visible:ring-black/40"
                }`}
              >
                {isMuted ? (
                  <VolumeX className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                )}
              </button>

              {onStepTrack && (
                <button
                  type="button"
                  disabled={!canStepPrev || isFocusLocked || phase === "loading-break"}
                  onClick={() => onStepTrack(-1)}
                  aria-label="Previous track"
                  title="Previous track"
                  className={`w-10 h-10 rounded-full flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 ${
                    isDark
                      ? "text-[#CFC8D8] hover:text-[#F1ECE4] hover:bg-white/[0.08] focus-visible:ring-white/60"
                      : "text-[var(--ps-ink)] hover:bg-black/[0.07] focus-visible:ring-black/40"
                  }`}
                >
                  <SkipBack className="w-4 h-4" aria-hidden="true" />
                </button>
              )}

              <button
                type="button"
                disabled={tracks.length === 0 || phase === "loading-break"}
                onClick={onTogglePlayPause}
                aria-label={isPlaying ? "Pause playback (Space)" : "Play playback (Space)"}
                title={isPlaying ? "Pause (Space)" : "Play (Space)"}
                style={{
                  backgroundColor: palette.accent,
                  color: palette.accentInk,
                }}
                className="w-13 h-13 rounded-full flex items-center justify-center disabled:opacity-40 shadow-[0_8px_24px_rgba(0,0,0,0.28)] hover:brightness-105 transition-all shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
              >
                {isPlaying ? (
                  <Pause className="w-5 h-5 fill-current" aria-hidden="true" />
                ) : (
                  <Play className="w-5 h-5 fill-current translate-x-0.5" aria-hidden="true" />
                )}
              </button>

              {onStepTrack && (
                <button
                  type="button"
                  disabled={!canStepNext || isFocusLocked || phase === "loading-break"}
                  onClick={() => onStepTrack(1)}
                  aria-label="Next track"
                  title="Next track"
                  className={`w-10 h-10 rounded-full flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 ${
                    isDark
                      ? "text-[#CFC8D8] hover:text-[#F1ECE4] hover:bg-white/[0.08] focus-visible:ring-white/60"
                      : "text-[var(--ps-ink)] hover:bg-black/[0.07] focus-visible:ring-black/40"
                  }`}
                >
                  <SkipForward className="w-4 h-4" aria-hidden="true" />
                </button>
              )}

              <button
                type="button"
                onClick={onExit}
                aria-label="Return to studio booth"
                title="Return to Studio Booth (Esc)"
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 ${
                  isDark
                    ? "text-[#A9A2B5] hover:text-[#F1ECE4] hover:bg-white/[0.08] focus-visible:ring-white/60"
                    : "text-[var(--ps-muted)] hover:text-[var(--ps-ink)] hover:bg-black/[0.06] focus-visible:ring-black/40"
                }`}
              >
                <Minimize2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </footer>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document !== "undefined" && document.body) {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
}
