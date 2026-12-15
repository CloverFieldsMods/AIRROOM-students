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
      setDragOffset({
        x: dragStartRef.current.originX + dx,
        y: dragStartRef.current.originY + dy,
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
            ? "w-full h-screen bg-[#14161e] text-white flex items-center justify-center p-4 select-none electron-drag"
            : "fixed bottom-4 right-4 z-50 w-[360px] rounded-2xl bg-[#14161e] text-white p-4 shadow-2xl border border-white/15"
        }
      >
        <div className="flex items-center gap-2.5 text-xs text-white/75">
          <Radio className="w-4 h-4" aria-hidden="true" />
          <span>Syncing AIRROOM study deck…</span>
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
      ? "w-full h-screen min-h-[214px] overflow-hidden flex flex-col justify-between p-3 select-none relative theme-transition"
      : "fixed bottom-4 right-4 z-50 w-[392px] max-w-[calc(100vw-1.5rem)] rounded-2xl overflow-hidden flex flex-col justify-between p-3 select-none theme-transition shadow-[0_24px_54px_-14px_rgba(12,10,24,0.48)] border border-[var(--ps-border)]";

  return (
    <div
      data-ambient={state.palette.isDarkAmbient ? "dark" : "light"}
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
      className={containerClasses}
    >
      {/* Studio-Booth-Matched Adaptive Album Cover Color Wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {isAutoAlbumMatch ? (
          <div
            className="absolute inset-0 transition-opacity duration-700"
            style={{
              background: state.palette.isDarkAmbient
                ? `radial-gradient(ellipse 78% 64% at 44% 18%, ${state.palette.glow} 0%, ${state.palette.progressFrom} 32%, rgba(12, 12, 18, 0.94) 76%), radial-gradient(circle at 84% 88%, ${state.palette.cloud2 || state.palette.progressTo} 0%, transparent 58%)`
                : `radial-gradient(ellipse 78% 62% at 44% 14%, ${state.palette.glow} 0%, transparent 66%), radial-gradient(circle at 84% 88%, ${state.palette.progressTo} 0%, transparent 54%)`,
              opacity: state.palette.isDarkAmbient ? 0.65 : 0.28,
            }}
          />
        ) : (
          <div
            className="absolute inset-0 theme-transition"
            style={{
              background: `radial-gradient(ellipse 76% 52% at 50% -6%, ${state.palette.cloud1 || state.palette.glow} 0%, transparent 68%), radial-gradient(circle at 88% 92%, ${state.palette.cloud2 || state.palette.progressTo} 0%, transparent 56%)`,
            }}
          />
        )}
      </div>

      {/* Top Drag Strip & Window Controls */}
      <div
        onPointerDown={
          variant === "floating"
            ? (e) => {
                if ((e.target as HTMLElement).closest("button")) return;
                dragStartRef.current = {
                  pointerX: e.clientX,
                  pointerY: e.clientY,
                  originX: dragOffset.x,
                  originY: dragOffset.y,
                };
              }
            : undefined
        }
        className={`relative z-10 flex items-center justify-between gap-2 pb-2 ${
          variant === "window" ? "electron-drag cursor-move" : "cursor-grab active:cursor-grabbing"
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            aria-hidden="true"
            className={
              isHostTalking
                ? state.activeHostSlot === "B"
                  ? "w-2 h-2 rounded-full bg-teal-500 shrink-0"
                  : "w-2 h-2 rounded-full bg-amber-500 shrink-0"
                : state.isOnAir
                  ? "w-2 h-2 rounded-full bg-[#E11D48] shrink-0"
                  : "w-2 h-2 rounded-full bg-[var(--ps-muted)]/45 shrink-0"
            }
          />
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--ps-ink)] truncate">
            {isHostTalking
              ? `ON MIC · ${state.activeHostName}`
              : state.isOnAir
                ? "ON AIR"
                : "STANDBY"}
          </span>
          <span className="text-[10px] font-medium text-[var(--ps-muted)] truncate">
            · {state.stationName}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0 electron-no-drag">
          <button
            type="button"
            onClick={() => onAction("cycle-deck")}
            title={`Deck style: ${deckLabel} (click to switch)`}
            aria-label={`Deck style ${deckLabel}. Click to switch between Vinyl, Cassette, and CD`}
            className="h-6 px-2 rounded-full liquid-glass-control text-[10px] font-semibold text-[var(--ps-ink)] inline-flex items-center gap-1"
          >
            <DeckIcon className="w-3 h-3" aria-hidden={true} />
            <span>{deckLabel}</span>
          </button>

          <button
            type="button"
            onClick={() => onAction("dock")}
            title="Return to full AIRROOM"
            aria-label="Return to full AIRROOM window"
            className="w-6 h-6 rounded-full liquid-glass-control text-[var(--ps-muted)] hover:text-[var(--ps-ink)] inline-flex items-center justify-center"
          >
            <Maximize2 className="w-3 h-3" aria-hidden="true" />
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

      {/* Main Content: Animated Hardware Deck + Track & Host Metadata */}
      <div className="relative z-10 flex items-center gap-3 flex-1 min-h-0">
        {/* Left: Active Vinyl / Cassette / CD Visual */}
        <div className="shrink-0 flex items-center justify-center">
          {state.deckMode === "vinyl" && (
            <div className="relative w-[104px] h-[104px] flex items-center justify-center">
              <div
                aria-hidden="true"
                className="absolute inset-0 rounded-full turntable-platter-rim opacity-90 border border-white/75 shadow-md"
              />
              {(resolvedMiniVinyl?.isTranslucent ||
                resolvedMiniVinyl?.finish === "smoke" ||
                resolvedMiniVinyl?.finish === "clear") && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-[4px] rounded-full overflow-hidden"
                  style={{
                    background:
                      "radial-gradient(circle at 38% 34%, #FCF7EC 0%, #F5ECDC 54%, #EAE0CC 90%)",
                    boxShadow: "inset 0 0 8px rgba(120, 96, 62, 0.14)",
                  }}
                >
                  <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full" aria-hidden="true">
                    <circle
                      cx="50"
                      cy="50"
                      r="43"
                      fill="none"
                      stroke="rgba(162, 138, 102, 0.3)"
                      strokeWidth="0.9"
                      strokeDasharray="2.5 2.5"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r="30"
                      fill="none"
                      stroke="rgba(162, 138, 102, 0.22)"
                      strokeWidth="0.7"
                    />
                  </svg>
                </div>
              )}
              {resolvedMiniVinyl && (
                <VinylDiscSurface
                  appearance={resolvedMiniVinyl}
                  isSpinning={state.isRecordSpinning}
                  compact
                  className="!w-[96px] !h-[96px]"
                >
                  {resolvedMiniVinyl.patternType === "picture-disc" ? (
                    <div className="relative z-10 w-4 h-4 rounded-full bg-white/30 border border-white/75 flex items-center justify-center shadow-sm">
                      <span className="w-2 h-2 rounded-full bg-[#15121B] border border-white/85" />
                    </div>
                  ) : (
                    <div
                      className={`relative z-10 w-10 h-10 rounded-full overflow-hidden flex items-center justify-center ${
                        resolvedMiniVinyl.patternType === "snowflake"
                          ? "border border-white/25"
                          : "border-2 border-white/85 bg-gradient-to-br from-[var(--ps-accent)] to-[var(--ps-progress-to)]"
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
                          alt={`${state.trackTitle} vinyl label`}
                          referrerPolicy="no-referrer"
                          onError={() => setArtFailed(true)}
                          className="w-full h-full object-cover blur-[1.5px] scale-110 saturate-110"
                        />
                      ) : resolvedMiniVinyl.patternType === "snowflake" ? null : (
                        <Disc3 className="w-4 h-4 text-white/80" aria-hidden="true" />
                      )}
                      <span
                        className={`absolute w-2 h-2 rounded-full shadow-inner ${
                          resolvedMiniVinyl.patternType === "snowflake"
                            ? "bg-[#F3F4F6] border border-[#1E3A8A]/45"
                            : "bg-[#15121B] border border-white/85"
                        }`}
                      />
                    </div>
                  )}
                </VinylDiscSurface>
              )}
              <div className="pointer-events-none absolute inset-1 rounded-full vinyl-specular-overlay opacity-80" />
              {/* Miniature Pivoting Tonearm */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-0.5 right-0.5 origin-[82%_18%] transition-transform duration-500"
                style={{
                  transform: state.isRecordSpinning
                    ? "rotate(22deg)"
                    : "rotate(2deg)",
                }}
              >
                <div className="w-5 h-5 rounded-full bg-gradient-to-br from-white to-slate-300 border border-black/20 shadow-sm flex items-center justify-center">
                  <span className="w-2 h-2 rounded-full bg-slate-700" />
                </div>
                <div className="w-[3px] h-12 bg-gradient-to-b from-slate-200 to-slate-400 border border-black/15 rounded-full ml-[8px] -mt-1 rotate-[12deg] shadow-sm" />
              </div>
            </div>
          )}

          {state.deckMode === "cassette" && (
            <div
              className="relative w-[114px] h-[82px] rounded-xl border border-black/20 shadow-md overflow-hidden flex flex-col justify-between p-1.5"
              style={{
                background: `linear-gradient(155deg, ${state.palette.accent2}, ${state.palette.progressFrom})`,
              }}
            >
              {/* Top Cassette Label */}
              <div className="rounded-md bg-white/90 border border-black/10 px-1.5 py-1 flex items-center gap-1.5 shadow-2xs">
                <div className="relative w-5 h-5 rounded-xs overflow-hidden bg-black/10 shrink-0 flex items-center justify-center">
                  {cleanCoverArt ? (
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
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <CassetteTape className="w-3 h-3 text-[#1A181D]/65" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0 flex-1 leading-none">
                  <p className="text-[7px] font-mono font-bold text-[#1A181D]/70 uppercase truncate">
                    SIDE A · {state.stationFrequency || "98.4 FM"}
                  </p>
                  <p className="text-[9px] font-bold text-[#111318] truncate mt-0.5">
                    {state.trackTitle}
                  </p>
                </div>
              </div>

              {/* Translucent Tape Window + Dual Spinning Hubs */}
              <div className="mx-1 rounded-md bg-[#18141E]/85 border border-white/25 h-9 flex items-center justify-around px-2 relative">
                {[0, 1].map((reelIdx) => (
                  <div
                    key={reelIdx}
                    className={`relative w-6 h-6 rounded-full border-2 border-white/90 bg-white/20 flex items-center justify-center vinyl-rotor ${
                      state.isRecordSpinning ? "" : "is-paused"
                    }`}
                  >
                    {[0, 60, 120, 180, 240, 300].map((deg) => (
                      <span
                        key={deg}
                        className="absolute w-1 h-1.5 bg-[#15121B]"
                        style={{
                          transform: `rotate(${deg}deg) translateY(-6px)`,
                        }}
                      />
                    ))}
                    <span className="w-2.5 h-2.5 rounded-full bg-[#D2CDD9] border border-black/30" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {state.deckMode === "cd" && (
            <div className="relative w-[104px] h-[104px] rounded-2xl border border-black/20 bg-gradient-to-br from-[#1C1E26] via-[#12141B] to-[#0B0D12] p-1.5 shadow-md flex items-center justify-center overflow-hidden">
              {/* Optical Laser LED */}
              <span
                aria-hidden="true"
                className="absolute bottom-2.5 right-2.5 w-1.5 h-1.5 rounded-full z-0 transition-colors"
                style={{
                  backgroundColor: state.isRecordSpinning
                    ? state.palette.progressFrom
                    : "#4B5563",
                  boxShadow: state.isRecordSpinning
                    ? `0 0 8px ${state.palette.progressFrom}, 0 0 3px #fff`
                    : "none",
                }}
              />
              <div
                className={`relative w-[88px] h-[88px] rounded-full cd-disc-iridescent vinyl-rotor flex items-center justify-center z-10 ${
                  state.isRecordSpinning ? "" : "is-paused"
                }`}
              >
                {cleanCoverArt && (
                  <div
                    className="absolute inset-1 rounded-full overflow-hidden opacity-92 border border-white/55"
                    style={{
                      WebkitMaskImage:
                        "radial-gradient(circle at center, transparent 0 28.5%, black 29.5% 100%)",
                      maskImage:
                        "radial-gradient(circle at center, transparent 0 28.5%, black 29.5% 100%)",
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
                <div className="relative z-10 w-8 h-8 rounded-full border border-white/80 bg-white/35 backdrop-blur-[2px] flex items-center justify-center">
                  <div className="w-5 h-5 rounded-full bg-gradient-to-br from-white to-slate-400 border border-slate-500/40 flex items-center justify-center">
                    <span className="w-2 h-2 rounded-full bg-[#181A22]" />
                  </div>
                </div>
              </div>
              <div className="pointer-events-none absolute inset-1.5 rounded-full vinyl-specular-overlay opacity-75 z-20" />
            </div>
          )}
        </div>

        {/* Right: Title, Artist, Host Line, Progress, Transport */}
        <div className="min-w-0 flex-1 flex flex-col justify-between h-full py-0.5">
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-2">
              <p className="font-display text-sm font-bold text-[var(--ps-ink)] truncate leading-tight">
                {state.trackTitle || state.stationName}
              </p>
              <span className="text-[10px] font-mono tabular-nums text-[var(--ps-muted)] shrink-0">
                {state.totalTracks > 0
                  ? `${state.trackIndex + 1}/${state.totalTracks}`
                  : ""}
              </span>
            </div>

            <p className="text-xs font-medium text-[var(--ps-muted)] truncate mt-0.5">
              {state.trackArtist}
              {state.trackAlbum ? ` · ${state.trackAlbum}` : ""}
            </p>

            <p
              aria-live={isHostTalking ? "polite" : "off"}
              title={isHostTalking && state.liveLine ? `${state.activeHostName}: ${state.liveLine}` : state.statusText}
              className={
                isHostTalking && state.liveLine
                  ? "text-[11px] font-medium text-[var(--ps-ink)] truncate mt-1 leading-tight"
                  : "text-[11px] font-medium text-[var(--ps-muted)] truncate mt-1"
              }
            >
              {isHostTalking && state.liveLine ? (
                <>
                  <span
                    className={
                      state.activeHostSlot === "B"
                        ? state.palette.isDarkAmbient
                          ? "font-semibold text-teal-300 mr-1"
                          : "font-semibold text-teal-800 mr-1"
                        : state.palette.isDarkAmbient
                          ? "font-semibold text-amber-200 mr-1"
                          : "font-semibold text-amber-800 mr-1"
                    }
                  >
                    {state.activeHostName}:
                  </span>
                  <span>{state.liveLine}</span>
                </>
              ) : (
                state.statusText
              )}
            </p>
          </div>

          <div className="mt-2">
            {/* Progress Bar */}
            <div className="w-full h-1 rounded-full bg-[var(--ps-border)] overflow-hidden">
              <div
                className="h-full rounded-full transition-[width] duration-200"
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

            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono tabular-nums text-[var(--ps-muted)]">
                {formatSec(state.currentTime)} / {formatSec(state.duration)}
              </span>

              <div className="flex items-center gap-1.5 electron-no-drag">
                <button
                  type="button"
                  onClick={() => onAction("toggle-play")}
                  disabled={state.phase === "loading-break"}
                  aria-label={state.isPlaying ? "Pause playback" : "Play playback"}
                  style={{
                    backgroundColor: "var(--ps-accent)",
                    color: "var(--ps-accent-ink)",
                  }}
                  className="w-8 h-8 rounded-full flex items-center justify-center shadow-sm disabled:opacity-45 transition-transform active:scale-95"
                >
                  {state.isPlaying ? (
                    <Pause className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  ) : (
                    <Play
                      className="w-3.5 h-3.5 fill-current translate-x-[1px]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Integrated Focus Timer Bar */}
      {timer && (
        <div className="relative z-10 mt-2 pt-2 border-t border-[var(--ps-border)] electron-no-drag space-y-1.5">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              {timer.phase === "completed" ? (
                <CheckCircle2
                  className="w-3.5 h-3.5 text-emerald-500 shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <Timer
                  className="w-3.5 h-3.5 text-[var(--ps-accent)] shrink-0"
                  aria-hidden="true"
                />
              )}
              <span className="font-mono tabular-nums text-sm font-bold text-[var(--ps-ink)] leading-none shrink-0">
                {timer.phase === "idle"
                  ? formatCountdown(timer.selectedMinutes * 60)
                  : formatCountdown(timer.remainingSeconds)}
              </span>
              <span className="text-[11px] font-medium text-[var(--ps-muted)] truncate">
                {timer.phase === "completed"
                  ? `Session done · +${timer.lastEarnedCoins}c`
                  : timer.isSyncedToHost
                    ? `Co-Op · +${timer.rewardPreview}c`
                    : timer.courseTitle
                      ? `${timer.courseTitle} · +${timer.rewardPreview}c`
                      : timer.phase === "paused"
                        ? `Paused · +${timer.rewardPreview}c`
                        : `Focus · +${timer.rewardPreview}c`}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {timer.isSyncedToHost ? (
                <span className="text-[10px] font-medium text-[var(--ps-muted)] whitespace-nowrap">
                  Host timer
                </span>
              ) : timer.phase === "idle" ? (
                <>
                  <button
                    type="button"
                    onClick={() => onAction("timer-cycle-preset")}
                    title="Cycle focus duration (15m / 25m / 45m / 60m)"
                    aria-label={`Focus duration ${timer.selectedMinutes} minutes. Click to cycle preset`}
                    className="h-7 px-2.5 rounded-full liquid-glass-control text-[11px] font-mono tabular-nums font-semibold text-[var(--ps-ink)] whitespace-nowrap"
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
                    className="h-7 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 shadow-xs transition-transform active:scale-95 whitespace-nowrap"
                  >
                    <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                    <span>Focus</span>
                  </button>
                </>
              ) : timer.phase === "running" ? (
                <button
                  type="button"
                  onClick={() => onAction("timer-pause")}
                  aria-label="Pause focus timer"
                  className="h-7 px-2.5 rounded-full liquid-glass-control text-[11px] font-semibold text-[var(--ps-ink)] inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Pause className="w-3 h-3 fill-current" aria-hidden="true" />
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
                    className="h-7 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 shadow-xs whitespace-nowrap"
                  >
                    <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                    <span>Resume</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onAction("timer-abandon")}
                    title="End focus session early"
                    aria-label="End focus session early"
                    className="w-7 h-7 rounded-full liquid-glass-control text-[var(--ps-muted)] hover:text-red-500 inline-flex items-center justify-center"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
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
                  className="h-7 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 shadow-xs whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>New</span>
                </button>
              )}
            </div>
          </div>

          {(timer.phase === "running" || timer.phase === "paused") && (
            <div className="w-full h-1 rounded-full bg-[var(--ps-border)] overflow-hidden">
              <div
                className="h-full rounded-full transition-[width] duration-300"
                style={{
                  width: `${timerElapsedPct}%`,
                  backgroundColor: "var(--ps-accent)",
                }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
