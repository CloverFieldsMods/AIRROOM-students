import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CassetteTape,
  CheckCircle2,
  Disc,
  Disc3,
  Maximize2,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Timer,
  X,
} from "lucide-react";
import { resolveVinylAppearance } from "../lib/vinylAppearance";
import {
  WINTER_GIFT_JACKET_IMG_STYLE,
  isWinterGiftJacketImage,
} from "../lib/winterGift";
import VinylDiscSurface from "./VinylDiscSurface";
import type {
  MiniBroadcastAction,
  MiniBroadcastState,
  PlayerDeckMode,
} from "../types";

interface MiniBroadcastPlayerProps {
  state: MiniBroadcastState | null;
  onAction: (action: MiniBroadcastAction) => void;
  variant?: "window" | "floating";
}

function formatSec(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function formatCountdown(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function getDeckBadge(mode: PlayerDeckMode): {
  label: string;
  Icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
} {
  if (mode === "cassette") return { label: "Cassette", Icon: CassetteTape };
  if (mode === "cd") return { label: "CD", Icon: Disc };
  return { label: "Vinyl", Icon: Disc3 };
}

export default function MiniBroadcastPlayer({
  state,
  onAction,
  variant = "window",
}: MiniBroadcastPlayerProps) {
  const [artFailed, setArtFailed] = useState(false);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const dragStartRef = useRef<{
    pointerX: number;
    pointerY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const cleanCoverArt = !artFailed ? state?.trackArt || null : null;

  useEffect(() => {
    setArtFailed(false);
  }, [state?.trackTitle, state?.trackArt]);

  useEffect(() => {
    if (variant !== "floating") return;
    const handlePointerMove = (e: PointerEvent) => {
      if (!dragStartRef.current) return;
      const dx = e.clientX - dragStartRef.current.pointerX;
      const dy = e.clientY - dragStartRef.current.pointerY;
      const rawX = dragStartRef.current.originX + dx;
      const rawY = dragStartRef.current.originY + dy;
      const rect = rootRef.current?.getBoundingClientRect();
      const width = rect?.width ?? 308;
      const height = rect?.height ?? 114;
      const maxLeft = Math.max(0, window.innerWidth - width - 16);
      const maxUp = Math.max(0, window.innerHeight - height - 16);
      setDragOffset({
        x: Math.min(12, Math.max(-maxLeft, rawX)),
        y: Math.min(12, Math.max(-maxUp, rawY)),
      });
    };
    const handlePointerUp = () => {
      dragStartRef.current = null;
    };
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [variant]);

  const paletteStyle = useMemo(() => {
    if (!state) return undefined;
    return {
      "--ps-canvas": state.palette.canvas,
      "--ps-cloud-1": state.palette.cloud1 || state.palette.glow,
      "--ps-cloud-2": state.palette.cloud2 || state.palette.progressTo,
      "--ps-cloud-3": state.palette.cloud3 || state.palette.progressFrom,
      "--ps-ink": state.palette.ink,
      "--ps-muted": state.palette.muted,
      "--ps-accent": state.palette.accent,
      "--ps-accent-ink": state.palette.accentInk,
      "--ps-accent-2": state.palette.accent2,
      "--ps-border": state.palette.border,
      "--ps-glow": state.palette.glow,
      "--ps-progress-from": state.palette.progressFrom,
      "--ps-progress-to": state.palette.progressTo,
    } as React.CSSProperties;
  }, [state]);

  const resolvedMiniVinyl = useMemo(() => {
    if (!state) return null;
    return resolveVinylAppearance(
      state.vinylColorMode,
      {
        vinylColorHex: state.vinylColorHex,
        vinylSecondaryHex: state.vinylSecondaryHex,
        colors: state.colors ?? null,
        patternType: state.patternType ?? null,
        finish: state.finish ?? null,
        splatterColors: state.splatterColors,
        splatterStyle: state.splatterStyle,
        isTranslucent: state.isTranslucent,
        pressingType: state.pressingType,
        pictureDiscUrl: state.pictureDiscUrl ?? null,
      },
      {
        eqMid: state.palette.progressFrom,
        progressFrom: state.palette.progressFrom,
        accent: state.palette.accent,
      },
    );
  }, [state]);

  if (!state) {
    return (
      <div
        className={
          variant === "window"
            ? "w-full h-screen bg-[#14161e] text-white flex items-center justify-center px-3 py-2 select-none electron-drag"
            : "fixed bottom-4 right-4 z-50 w-[308px] rounded-xl bg-[#14161e] text-white px-3 py-2.5 shadow-xl border border-white/15"
        }
      >
        <div className="flex items-center gap-2 text-xs text-white/75">
          <Radio className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">Syncing AIRROOM…</span>
        </div>
      </div>
    );
  }

  const progressPct =
    state.duration > 0
      ? Math.max(0, Math.min(100, (state.currentTime / state.duration) * 100))
      : 0;
  const { label: deckLabel, Icon: DeckIcon } = getDeckBadge(state.deckMode);
  const isHostTalking = state.phase === "playing-break" && Boolean(state.activeHostName);
  const timer = state.studyTimer;
  const timerTotalSec = timer ? Math.max(60, timer.selectedMinutes * 60) : 0;
  const timerElapsedPct =
    timer && timerTotalSec > 0
      ? Math.max(
          0,
          Math.min(100, ((timerTotalSec - timer.remainingSeconds) / timerTotalSec) * 100),
        )
      : 0;
  const isAutoAlbumMatch = Boolean(state.trackArt) && (state.themePreset ?? "auto") === "auto";
  const containerClasses =
    variant === "window"
      ? "w-full h-screen min-h-[84px] overflow-hidden flex flex-col justify-between px-2.5 pt-2 pb-1.5 select-none relative theme-transition"
      : "fixed bottom-4 right-4 z-50 w-[308px] max-w-[calc(100vw-1.5rem)] rounded-2xl overflow-hidden flex flex-col justify-between px-2.5 pt-2 pb-1.5 select-none theme-transition shadow-[0_18px_42px_-12px_rgba(12,10,24,0.46)] border border-[var(--ps-border)]";

  const handleFloatingDragStart =
    variant === "floating"
      ? (e: React.PointerEvent<HTMLDivElement>) => {
          if ((e.target as HTMLElement).closest("button")) return;
          dragStartRef.current = {
            pointerX: e.clientX,
            pointerY: e.clientY,
            originX: dragOffset.x,
            originY: dragOffset.y,
          };
        }
      : undefined;

  const secondaryText = isHostTalking && state.liveLine
    ? `${state.activeHostName}: ${state.liveLine}`
    : state.trackArtist || state.statusText;

  return (
    <div
      ref={rootRef}
      data-ambient={state.palette.isDarkAmbient ? "dark" : "light"}
      onPointerDown={handleFloatingDragStart}
      style={{
        ...paletteStyle,
        backgroundColor: state.palette.canvas,
        color: state.palette.ink,
        ...(variant === "floating" && (dragOffset.x !== 0 || dragOffset.y !== 0)
          ? {
              transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`,
            }
          : undefined),
      }}
      className={`${containerClasses} ${
        variant === "window" ? "electron-drag" : "cursor-grab active:cursor-grabbing"
      }`}
    >
      {/* Subtle Adaptive Album Color Wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {isAutoAlbumMatch ? (
          <div
            className="absolute inset-0 transition-opacity duration-700"
            style={{
              background: state.palette.isDarkAmbient
                ? `radial-gradient(ellipse 85% 95% at 14% 50%, ${state.palette.glow} 0%, rgba(12, 12, 18, 0.92) 72%)`
                : `radial-gradient(ellipse 85% 95% at 14% 50%, ${state.palette.glow} 0%, transparent 70%)`,
              opacity: state.palette.isDarkAmbient ? 0.58 : 0.24,
            }}
          />
        ) : (
          <div
            className="absolute inset-0 theme-transition"
            style={{
              background: `radial-gradient(ellipse 80% 90% at 16% 50%, ${state.palette.cloud1 || state.palette.glow} 0%, transparent 70%)`,
            }}
          />
        )}
      </div>

      {/* Single Compact Main Row: Mini Deck + Info + Transport */}
      <div className="relative z-10 flex items-center gap-2.5 min-w-0 flex-1">
        {/* Compact 44x44 Hardware Deck Visual */}
        <div className="shrink-0 flex items-center justify-center">
          {state.deckMode === "vinyl" && (
            <div className="relative w-11 h-11 flex items-center justify-center">
              <div
                aria-hidden="true"
                className="absolute inset-0 rounded-full turntable-platter-rim opacity-85 border border-white/60 shadow-xs"
              />
              {resolvedMiniVinyl && (
                <VinylDiscSurface
                  appearance={resolvedMiniVinyl}
                  isSpinning={state.isRecordSpinning}
                  compact
                  className="!w-10 !h-10"
                >
                  {resolvedMiniVinyl.patternType === "picture-disc" ? (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#15121B] border border-white/85 relative z-10" />
                  ) : (
                    <div
                      className={`relative z-10 w-4 h-4 rounded-full overflow-hidden flex items-center justify-center ${
                        resolvedMiniVinyl.patternType === "snowflake"
                          ? "border border-white/25"
                          : "border border-white/80 bg-gradient-to-br from-[var(--ps-accent)] to-[var(--ps-progress-to)]"
                      }`}
                      style={
                        resolvedMiniVinyl.patternType === "snowflake"
                          ? { backgroundColor: "#30467E" }
                          : undefined
                      }
                    >
                      {cleanCoverArt && resolvedMiniVinyl.patternType !== "snowflake" ? (
                        <img
                          src={cleanCoverArt}
                          alt={`${state.trackTitle} label`}
                          referrerPolicy="no-referrer"
                          onError={() => setArtFailed(true)}
                          className="w-full h-full object-cover scale-110"
                        />
                      ) : resolvedMiniVinyl.patternType === "snowflake" ? null : (
                        <Disc3 className="w-2.5 h-2.5 text-white/85" aria-hidden="true" />
                      )}
                      <span
                        className={`absolute w-1 h-1 rounded-full ${
                          resolvedMiniVinyl.patternType === "snowflake"
                            ? "bg-[#F3F4F6]"
                            : "bg-[#15121B]"
                        }`}
                      />
                    </div>
                  )}
                </VinylDiscSurface>
              )}
              <div className="pointer-events-none absolute inset-0.5 rounded-full vinyl-specular-overlay opacity-70" />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full border border-black/25 transition-colors"
                style={{
                  backgroundColor: state.isRecordSpinning ? "#F59E0B" : "#94A3B8",
                  boxShadow: state.isRecordSpinning ? "0 0 6px #F59E0B" : "none",
                }}
              />
            </div>
          )}

          {state.deckMode === "cassette" && (
            <div
              className="relative w-12 h-9 rounded-md border border-black/20 shadow-xs overflow-hidden flex flex-col justify-between p-1"
              style={{
                background: `linear-gradient(155deg, ${state.palette.accent2}, ${state.palette.progressFrom})`,
              }}
            >
              <div className="h-2.5 rounded-[2px] bg-white/90 px-0.5 flex items-center gap-0.5 overflow-hidden">
                {cleanCoverArt && (
                  <img
                    src={cleanCoverArt}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() => setArtFailed(true)}
                    style={
                      isWinterGiftJacketImage(cleanCoverArt)
                        ? WINTER_GIFT_JACKET_IMG_STYLE
                        : undefined
                    }
                    className="w-2 h-2 rounded-[1px] object-cover shrink-0"
                  />
                )}
                <span className="text-[5.5px] font-mono font-bold text-[#1A181D]/80 truncate">
                  {state.trackTitle}
                </span>
              </div>
              <div className="rounded-[3px] bg-[#18141E]/85 h-4 flex items-center justify-around px-1">
                {[0, 1].map((reelIdx) => (
                  <span
                    key={reelIdx}
                    className={`w-2.5 h-2.5 rounded-full border border-white/85 flex items-center justify-center vinyl-rotor ${
                      state.isRecordSpinning ? "" : "is-paused"
                    }`}
                  >
                    <span className="w-0.5 h-1.5 bg-white/80 rounded-full" />
                  </span>
                ))}
              </div>
            </div>
          )}

          {state.deckMode === "cd" && (
            <div className="relative w-11 h-11 rounded-xl border border-black/20 bg-gradient-to-br from-[#1C1E26] to-[#0B0D12] p-0.5 shadow-xs flex items-center justify-center overflow-hidden">
              <div
                className={`relative w-9 h-9 rounded-full cd-disc-iridescent vinyl-rotor flex items-center justify-center ${
                  state.isRecordSpinning ? "" : "is-paused"
                }`}
              >
                {cleanCoverArt && (
                  <div
                    className="absolute inset-0.5 rounded-full overflow-hidden opacity-90"
                    style={{
                      WebkitMaskImage:
                        "radial-gradient(circle at center, transparent 0 28%, black 30% 100%)",
                      maskImage:
                        "radial-gradient(circle at center, transparent 0 28%, black 30% 100%)",
                    }}
                  >
                    <img
                      src={cleanCoverArt}
                      alt={`${state.trackTitle} CD artwork`}
                      referrerPolicy="no-referrer"
                      onError={() => setArtFailed(true)}
                      style={
                        isWinterGiftJacketImage(cleanCoverArt)
                          ? WINTER_GIFT_JACKET_IMG_STYLE
                          : undefined
                      }
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
                <span className="relative z-10 w-2.5 h-2.5 rounded-full bg-white/80 border border-slate-500/40 flex items-center justify-center">
                  <span className="w-1 h-1 rounded-full bg-[#181A22]" />
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Track Title, Artist / Live Host Line */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <p className="font-display text-xs font-semibold text-[var(--ps-ink)] truncate leading-tight">
              {state.trackTitle || state.stationName}
            </p>
            {isHostTalking && (
              <span
                className={`text-[9px] font-mono font-semibold shrink-0 ${
                  state.activeHostSlot === "B"
                    ? state.palette.isDarkAmbient
                      ? "text-teal-300"
                      : "text-teal-700"
                    : state.palette.isDarkAmbient
                      ? "text-amber-300"
                      : "text-amber-700"
                }`}
              >
                MIC
              </span>
            )}
          </div>
          <p
            aria-live={isHostTalking ? "polite" : "off"}
            title={secondaryText}
            className="text-[10.5px] font-medium text-[var(--ps-muted)] truncate leading-tight mt-0.5"
          >
            {secondaryText}
          </p>
          <p className="text-[9.5px] font-mono tabular-nums text-[var(--ps-muted)]/85 truncate leading-none mt-1">
            {formatSec(state.currentTime)} / {formatSec(state.duration)}
            {state.totalTracks > 0 ? ` · ${state.trackIndex + 1}/${state.totalTracks}` : ""}
          </p>
        </div>

        {/* Compact Controls */}
        <div className="flex items-center gap-1 shrink-0 electron-no-drag">
          <button
            type="button"
            onClick={() => onAction("toggle-play")}
            disabled={state.phase === "loading-break"}
            aria-label={state.isPlaying ? "Pause playback" : "Play playback"}
            style={{
              backgroundColor: "var(--ps-accent)",
              color: "var(--ps-accent-ink)",
            }}
            className="w-7 h-7 rounded-full flex items-center justify-center shadow-xs disabled:opacity-45 transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
          >
            {state.isPlaying ? (
              <Pause className="w-3 h-3 fill-current" aria-hidden="true" />
            ) : (
              <Play
                className="w-3 h-3 fill-current translate-x-[0.5px]"
                aria-hidden="true"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => onAction("cycle-deck")}
            title={`Deck style: ${deckLabel} (click to switch)`}
            aria-label={`Deck style ${deckLabel}. Click to switch`}
            className="w-6 h-6 rounded-full liquid-glass-control text-[var(--ps-muted)] hover:text-[var(--ps-ink)] inline-flex items-center justify-center"
          >
            <DeckIcon className="w-3 h-3" aria-hidden={true} />
          </button>

          <button
            type="button"
            onClick={() => onAction("dock")}
            title="Return to full AIRROOM"
            aria-label="Return to full AIRROOM window"
            className="w-6 h-6 rounded-full liquid-glass-control text-[var(--ps-muted)] hover:text-[var(--ps-ink)] inline-flex items-center justify-center"
          >
            <Maximize2 className="w-2.5 h-2.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onAction("close")}
            title="Close mini deck"
            aria-label="Close mini deck"
            className="w-6 h-6 rounded-full liquid-glass-control text-[var(--ps-muted)] hover:text-[#FA2D48] inline-flex items-center justify-center"
          >
            <X className="w-3 h-3" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Slim Single-Row Focus Timer Strip */}
      {timer && (
        <div className="relative z-10 mt-1.5 pt-1.5 border-t border-[var(--ps-border)] flex items-center justify-between gap-2 electron-no-drag">
          <div className="flex items-center gap-1.5 min-w-0">
            {timer.phase === "completed" ? (
              <CheckCircle2
                className="w-3 h-3 text-emerald-500 shrink-0"
                aria-hidden="true"
              />
            ) : (
              <Timer
                className="w-3 h-3 text-[var(--ps-accent)] shrink-0"
                aria-hidden="true"
              />
            )}
            <span className="font-mono tabular-nums text-[11px] font-bold text-[var(--ps-ink)] leading-none shrink-0">
              {timer.phase === "idle"
                ? formatCountdown(timer.selectedMinutes * 60)
                : formatCountdown(timer.remainingSeconds)}
            </span>
            <span className="text-[10px] font-medium text-[var(--ps-muted)] truncate">
              {timer.phase === "completed"
                ? `+${timer.lastEarnedCoins}c`
                : timer.isSyncedToHost
                  ? "Co-Op"
                  : timer.phase === "paused"
                    ? "Paused"
                    : `+${timer.rewardPreview}c`}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {timer.isSyncedToHost ? (
              <span className="text-[9.5px] font-medium text-[var(--ps-muted)] whitespace-nowrap">
                Host timer
              </span>
            ) : timer.phase === "idle" ? (
              <>
                <button
                  type="button"
                  onClick={() => onAction("timer-cycle-preset")}
                  title="Cycle focus duration"
                  aria-label={`Focus duration ${timer.selectedMinutes} minutes. Click to cycle`}
                  className="h-5 px-1.5 rounded-full liquid-glass-control text-[10px] font-mono tabular-nums font-semibold text-[var(--ps-ink)] whitespace-nowrap"
                >
                  {timer.selectedMinutes}m
                </button>
                <button
                  type="button"
                  onClick={() => onAction("timer-start")}
                  aria-label={`Start ${timer.selectedMinutes} minute focus timer`}
                  style={{
                    backgroundColor: "var(--ps-accent)",
                    color: "var(--ps-accent-ink)",
                  }}
                  className="h-5 px-2 rounded-full text-[10px] font-semibold inline-flex items-center gap-0.5 whitespace-nowrap"
                >
                  <Play className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                  <span>Focus</span>
                </button>
              </>
            ) : timer.phase === "running" ? (
              <button
                type="button"
                onClick={() => onAction("timer-pause")}
                aria-label="Pause focus timer"
                className="h-5 px-2 rounded-full liquid-glass-control text-[10px] font-semibold text-[var(--ps-ink)] inline-flex items-center gap-0.5 whitespace-nowrap"
              >
                <Pause className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                <span>Pause</span>
              </button>
            ) : timer.phase === "paused" ? (
              <>
                <button
                  type="button"
                  onClick={() => onAction("timer-resume")}
                  aria-label="Resume focus timer"
                  style={{
                    backgroundColor: "var(--ps-accent)",
                    color: "var(--ps-accent-ink)",
                  }}
                  className="h-5 px-2 rounded-full text-[10px] font-semibold inline-flex items-center gap-0.5 whitespace-nowrap"
                >
                  <Play className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                  <span>Resume</span>
                </button>
                <button
                  type="button"
                  onClick={() => onAction("timer-abandon")}
                  title="End focus session early"
                  aria-label="End focus session early"
                  className="w-5 h-5 rounded-full liquid-glass-control text-[var(--ps-muted)] hover:text-red-500 inline-flex items-center justify-center"
                >
                  <RotateCcw className="w-2.5 h-2.5" aria-hidden="true" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onAction("timer-reset")}
                aria-label="Reset focus timer"
                style={{
                  backgroundColor: "var(--ps-accent)",
                  color: "var(--ps-accent-ink)",
                }}
                className="h-5 px-2 rounded-full text-[10px] font-semibold inline-flex items-center gap-0.5 whitespace-nowrap"
              >
                <RotateCcw className="w-2.5 h-2.5" aria-hidden="true" />
                <span>New</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Edge-to-Edge 2px Playback Progress Track (with faint timer overlay when running) */}
      <div className="absolute inset-x-0 bottom-0 h-[2.5px] bg-[var(--ps-border)]/80 overflow-hidden pointer-events-none">
        <div
          className="h-full transition-[width] duration-200"
          style={{
            width: `${progressPct}%`,
            background: isHostTalking
              ? state.activeHostSlot === "B"
                ? "#14B8A6"
                : "#F59E0B"
              : `linear-gradient(90deg, ${state.palette.progressFrom}, ${state.palette.progressTo})`,
          }}
        />
      </div>
      {timer && (timer.phase === "running" || timer.phase === "paused") && (
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[2px] bg-transparent overflow-hidden pointer-events-none"
        >
          <div
            className="h-full transition-[width] duration-300"
            style={{
              width: `${timerElapsedPct}%`,
              backgroundColor: "var(--ps-accent)",
              opacity: 0.85,
            }}
          />
        </div>
      )}
    </div>
  );
}
