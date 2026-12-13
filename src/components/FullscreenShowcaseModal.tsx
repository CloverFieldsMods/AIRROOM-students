import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  CassetteTape,
  Disc,
  Disc3,
  Eye,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { AlbumPalette } from "../lib/albumPalette";
import {
  getPressingRarityScore,
  getPressingRarityShortLabel,
} from "../lib/recordStore";
import { isDeckUnlocked } from "../lib/studentShop";
import type {
  BanterMode,
  BanterTurn,
  HostDuo,
  HostFormat,
  PlaybackPhase,
  PlayerDeckMode,
  PressingVariant,
  ShopItemId,
  Track,
  VinylColorMode,
} from "../types";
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
}

const WARM_DIM_STORAGE_KEY = "pop-studio:fullscreen-warm-dim";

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
}: FullscreenShowcaseModalProps) {
  const [warmDim, setWarmDim] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(WARM_DIM_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });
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

  const handleToggleWarmDim = () => {
    setWarmDim((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(WARM_DIM_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage errors
      }
      return next;
    });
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
      if (isPlaying) {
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
  }, [open, isPlaying]);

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

  const modalContent = (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Full screen vinyl and deck listening showcase"
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 w-screen h-dvh z-50 overflow-hidden select-none flex flex-col justify-between bg-[#0B0A0F] text-[#F1ECE4]"
        >
          {/* Low-glare cinematic ambient room backdrop */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            <div
              className="absolute inset-0 transition-opacity duration-700"
              style={{
                background: hasArt
                  ? `radial-gradient(ellipse 76% 62% at 50% 42%, ${glowColor} 0%, ${palette.progressFrom || "#2A2140"} 32%, rgba(11, 10, 15, 0.92) 72%, #09080D 100%)`
                  : "radial-gradient(circle at 50% 44%, rgba(44, 36, 62, 0.68) 0%, rgba(10, 9, 14, 0.92) 68%, #07060A 100%)",
                opacity: hasArt ? 0.48 : 1,
              }}
            />

            {/* Secondary plinth warm horizon sheen */}
            <div
              className="absolute inset-x-0 bottom-0 h-[44%] transition-opacity duration-700"
              style={{
                background: `radial-gradient(ellipse 56% 60% at 50% 100%, ${palette.progressTo || glowColor} 0%, transparent 72%)`,
                opacity: hasArt ? 0.16 : 0.08,
              }}
            />

            {/* Soft matte vignette keeping luminance gentle on eyes */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  "radial-gradient(circle at 50% 44%, rgba(24, 20, 34, 0.22) 0%, rgba(10, 9, 14, 0.82) 70%, rgba(7, 6, 10, 0.96) 100%)",
              }}
            />
          </div>

          {/* Optional Warm Night comfort overlay */}
          {warmDim && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20"
              style={{
                background:
                  "radial-gradient(circle at 50% 45%, rgba(214, 152, 86, 0.11) 0%, rgba(22, 13, 8, 0.42) 100%)",
              }}
            />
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
              <span className="font-display text-sm sm:text-base font-medium tracking-tight text-[#EDE7DE] whitespace-nowrap truncate max-w-[160px] sm:max-w-[240px]">
                {displayStation}
              </span>
              <span className="text-[#8E8799] text-xs hidden sm:inline" aria-hidden="true">
                ·
              </span>
              <span className="text-xs font-mono tabular-nums text-[#9B94A6] hidden sm:inline whitespace-nowrap">
                {displayFreq}
              </span>
              <span className="text-[#8E8799] text-xs hidden md:inline" aria-hidden="true">
                ·
              </span>
              <span className="text-xs text-[#9B94A6] hidden md:inline truncate max-w-[220px]">
                {isFocusLocked && typeof studyRemainingSec === "number"
                  ? `Focus Lock · ${formatSec(studyRemainingSec)}`
                  : statusLine}
              </span>
            </div>

            {/* Center: Calm Deck Look Switcher */}
            <div
              role="radiogroup"
              aria-label="Full screen deck look"
              className="inline-flex items-center p-1 rounded-full bg-[#1B1822]/92 border border-white/[0.08] shrink-0"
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
                    className={
                      active
                        ? "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#ECE6DC] text-[#141218] text-xs font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ECE6DC]"
                        : "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-[#ABA4B6] hover:text-[#F1ECE4] disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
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
                  className="hidden xl:inline text-[11px] text-[#9E97AA] whitespace-nowrap mr-1"
                >
                  Press F11 or open standalone tab for monitor view
                </span>
              )}

              {!isNativeFullscreen && !fullscreenBlockedByFrame && onRequestMonitorFullscreen && (
                <button
                  type="button"
                  onClick={onRequestMonitorFullscreen}
                  title="Expand across your full monitor"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.09] text-[#CFC8D8] hover:text-[#F1ECE4] text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                >
                  <Maximize2 className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                  <span className="hidden sm:inline">Full Monitor</span>
                </button>
              )}

              <button
                type="button"
                aria-pressed={warmDim}
                onClick={handleToggleWarmDim}
                title={warmDim ? "Switch to Velvet Dark tone" : "Soften glare with Warm Night tint"}
                className={
                  warmDim
                    ? "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-300/18 border border-amber-200/30 text-amber-100 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/70"
                    : "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.09] text-[#CFC8D8] hover:text-[#F1ECE4] text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                }
              >
                <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                <span className="hidden sm:inline">{warmDim ? "Warm Night" : "Soft Dim"}</span>
              </button>

              <button
                type="button"
                onClick={onExit}
                aria-label="Exit Full Screen mode (Escape)"
                title="Exit Full Screen (Esc / F)"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.12] text-[#F1ECE4] text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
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
                  controlsIdle ? "opacity-0 pointer-events-none" : "opacity-90"
                }`}
              >
                <div className="space-y-3 border-t border-white/[0.08] pt-4">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-[11px] text-[#7E778B] shrink-0">
                      {deckMode === "vinyl" ? "Pressing" : "Hardware"}
                    </span>
                    <span className="text-xs font-medium text-[#DFD8CE] truncate text-right">
                      {hardwareLabel}
                    </span>
                  </div>
                  {activeEditionRarity && (
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-[11px] text-[#7E778B] shrink-0">Edition</span>
                      <span className="text-xs font-medium text-[#DFD8CE] truncate text-right">
                        {activeEditionRarity}
                        {selectedVariant ? " · Custom" : " · Auto Rarest"}
                      </span>
                    </div>
                  )}
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-[11px] text-[#7E778B] shrink-0">On Air</span>
                    <span className="text-xs font-medium text-[#DFD8CE] truncate text-right">
                      {hostsLabel}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-[11px] text-[#7E778B] shrink-0">Pacing</span>
                    <span className="text-xs text-[#B6AFC2] truncate text-right">
                      {pacingLabel}
                    </span>
                  </div>
                  {currentTrack?.genre && (
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-[11px] text-[#7E778B] shrink-0">Genre</span>
                      <span className="text-xs text-[#B6AFC2] truncate text-right">
                        {currentTrack.genre}
                      </span>
                    </div>
                  )}
                </div>

                {/* Quiet Host Liner Note */}
                <div className="mt-5 border-t border-white/[0.08] pt-4 space-y-2.5">
                  <p className="text-[11px] font-medium text-[#7E778B]">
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
                                ? "text-[#F1ECE4]"
                                : phase === "playing-break"
                                  ? "text-[#8B8498]/70"
                                  : "text-[#B6AFC2]/85"
                            }`}
                          >
                            <span
                              className={
                                turnSlot === "B"
                                  ? "font-semibold text-teal-300/90 mr-1.5"
                                  : "font-semibold text-amber-200/90 mr-1.5"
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
                    <p className="text-xs leading-relaxed text-[#8E8799]">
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
                  className="w-full max-w-[480px] h-px bg-gradient-to-r from-transparent via-white/[0.12] to-transparent mb-3.5"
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
                      <h2 className="font-display text-2xl sm:text-3xl lg:text-[34px] font-semibold tracking-tight text-[#F3EFE8] leading-tight [text-wrap:balance]">
                        {currentTrack?.title ?? displayStation}
                      </h2>
                      {subtitleParts && (
                        <p className="mt-1.5 text-sm sm:text-[15px] text-[#A9A2B5] truncate">
                          {subtitleParts}
                        </p>
                      )}
                    </motion.div>
                  </AnimatePresence>

                  {/* Always-visible Groove Progress Rail */}
                  <div className="mt-4 w-full max-w-[460px] mx-auto">
                    <div className="flex items-center gap-3.5">
                      <span className="text-[11px] font-mono tabular-nums text-[#C9C1D4] w-9 text-right shrink-0">
                        {formatSec(currentTime)}
                      </span>

                      <div className="group relative h-6 flex-1 flex items-center">
                        <div className="relative w-full h-[3px] group-hover:h-[5px] transition-[height] duration-200 rounded-full bg-white/[0.12]">
                          {[25, 50, 75].map((tick) => (
                            <span
                              key={tick}
                              aria-hidden="true"
                              className="pointer-events-none absolute top-1/2 -translate-y-1/2 w-px h-2 bg-white/18"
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
                            className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[#F8F5EE] transition-[left,transform] duration-150 group-hover:scale-125"
                            style={{
                              left: `${safeProgress}%`,
                              boxShadow: `0 0 10px ${railToColor}, 0 0 3px rgba(255,255,255,0.9)`,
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

                      <span className="text-[11px] font-mono tabular-nums text-[#8E8799] w-9 text-left shrink-0">
                        {formatSec(duration)}
                      </span>
                    </div>

                    <div className="mt-1 min-h-[18px] flex items-center justify-center">
                      <AnimatePresence mode="wait">
                        {activeTurn ? (
                          <motion.p
                            key={`fs-turn-${activeTurnIndex}`}
                            initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                            transition={{ duration: 0.2 }}
                            className="lg:hidden text-xs text-[#DDD5C7] leading-relaxed line-clamp-2 max-w-md"
                          >
                            <span
                              className={
                                activeHostSlot === "B"
                                  ? "font-semibold text-teal-300 mr-1.5"
                                  : "font-semibold text-amber-200 mr-1.5"
                              }
                            >
                              {activeTurn.host}:
                            </span>
                            <span>{activeTurn.text}</span>
                          </motion.p>
                        ) : phase === "loading-break" ? (
                          <motion.p
                            key="fs-loading-break"
                            initial={prefersReducedMotion ? false : { opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={prefersReducedMotion ? undefined : { opacity: 0 }}
                            className="text-[11px] text-[#9B94A6]"
                          >
                            {statusLine}
                          </motion.p>
                        ) : (
                          <p className="text-[11px] font-mono tabular-nums text-[#7E778B]">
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
                      accentHex={palette.progressFrom || glowColor}
                      onSelectVariant={onSelectVariant}
                      onResetAuto={onResetAuto}
                      onOpenAllEditions={onOpenPressingPicker}
                    />

                    {upNextTracks.length > 0 && (
                      <div className="border-t border-white/[0.08] pt-3.5 space-y-2">
                        <p className="text-[11px] font-medium text-[#8E8799]">Up Next</p>
                        <div className="space-y-1.5">
                          {upNextTracks.slice(0, 2).map(({ track: nextItem, number }) => (
                            <div
                              key={`${nextItem.id}-${number}`}
                              className="flex items-center gap-2.5 min-w-0"
                            >
                              <span className="text-[10px] font-mono tabular-nums text-[#7E778B] w-4 shrink-0">
                                {String(number).padStart(2, "0")}
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-medium text-[#DFD8CE] truncate">
                                  {nextItem.title}
                                </p>
                                <p className="text-[10px] text-[#8E8799] truncate">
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
                  <div className="border-t border-white/[0.08] pt-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-medium text-[#8E8799]">
                        {deckMode === "cassette"
                          ? `Cassette · Side ${cassetteSide}`
                          : "CD-DA · Up Next"}
                      </p>
                      {deckMode === "cassette" && onOpenJCard && (
                        <button
                          type="button"
                          onClick={onOpenJCard}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.1] text-[11px] font-medium text-[#F1ECE4] transition-colors whitespace-nowrap shrink-0"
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
                              <img
                                src={nextItem.art}
                                alt=""
                                onError={() => onArtError(nextItem.id)}
                                className="w-8 h-8 rounded-md object-cover shrink-0 border border-white/10"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-md bg-white/[0.06] border border-white/10 flex items-center justify-center shrink-0 text-[10px] font-mono tabular-nums text-[#8E8799]">
                                {String(number).padStart(2, "0")}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-medium text-[#DFD8CE] truncate">
                                {nextItem.title}
                              </p>
                              <p className="text-[10px] text-[#8E8799] truncate">
                                {nextItem.artist}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-[#8E8799]">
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
                className="w-10 h-10 rounded-full flex items-center justify-center text-[#A9A2B5] hover:text-[#F1ECE4] hover:bg-white/[0.07] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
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
                  className="w-10 h-10 rounded-full flex items-center justify-center text-[#CFC8D8] hover:text-[#F1ECE4] hover:bg-white/[0.07] disabled:opacity-30 disabled:cursor-not-allowed transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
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
                className="w-13 h-13 rounded-full bg-[#ECE6DC] hover:bg-[#F5F0E8] text-[#141218] flex items-center justify-center disabled:opacity-40 shadow-[0_8px_24px_rgba(0,0,0,0.45)] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ECE6DC]"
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
                  className="w-10 h-10 rounded-full flex items-center justify-center text-[#CFC8D8] hover:text-[#F1ECE4] hover:bg-white/[0.07] disabled:opacity-30 disabled:cursor-not-allowed transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                >
                  <SkipForward className="w-4 h-4" aria-hidden="true" />
                </button>
              )}

              <button
                type="button"
                onClick={onExit}
                aria-label="Return to studio booth"
                title="Return to Studio Booth (Esc)"
                className="w-10 h-10 rounded-full flex items-center justify-center text-[#A9A2B5] hover:text-[#F1ECE4] hover:bg-white/[0.07] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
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
