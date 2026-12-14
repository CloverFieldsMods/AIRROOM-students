import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Coffee, Coins, Play, Radio, Timer, Users, X } from "lucide-react";
import {
  MAX_STUDY_MINUTES,
  MIN_STUDY_MINUTES,
  STUDY_TIMER_PRESETS,
  calculateCoopBonusCoins,
  calculateStudyCoins,
  clampStudyMinutes,
} from "../lib/studentShop";
import type { StudentCourse } from "../types";
import CourseTagPicker from "./CourseTagPicker";

interface PreBoothTimerModalProps {
  open: boolean;
  showName: string;
  trackCount: number;
  selectedMinutes: number;
  courses: readonly StudentCourse[];
  selectedCourseId: string | null;
  coopPeerCount?: number;
  breakRitualEnabled: boolean;
  prefersReducedMotion: boolean;
  onSelectMinutes: (minutes: number) => void;
  onSelectCourse: (courseId: string | null) => void;
  onAddCourse: (title: string, examDateIso: string | null) => void;
  onToggleBreakRitual: () => void;
  onStartWithTimer: () => void;
  onSkipTimer: () => void;
}

export default function PreBoothTimerModal({
  open,
  showName,
  trackCount,
  selectedMinutes,
  courses,
  selectedCourseId,
  coopPeerCount = 0,
  breakRitualEnabled,
  prefersReducedMotion,
  onSelectMinutes,
  onSelectCourse,
  onAddCourse,
  onToggleBreakRitual,
  onStartWithTimer,
  onSkipTimer,
}: PreBoothTimerModalProps) {
  const [showCustomInput, setShowCustomInput] = useState(
    !STUDY_TIMER_PRESETS.some((p) => p.minutes === selectedMinutes),
  );
  const [customDraft, setCustomDraft] = useState(String(selectedMinutes));

  useEffect(() => {
    setCustomDraft(String(selectedMinutes));
  }, [selectedMinutes, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onSkipTimer();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onSkipTimer]);

  const baseReward = calculateStudyCoins(selectedMinutes);
  const coopBonus = calculateCoopBonusCoins(selectedMinutes, coopPeerCount);
  const rewardPreview = baseReward + coopBonus;

  const handleCustomCommit = () => {
    const parsed = Number.parseInt(customDraft, 10);
    const clamped = clampStudyMinutes(Number.isNaN(parsed) ? 25 : parsed);
    setCustomDraft(String(clamped));
    onSelectMinutes(clamped);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="pre-booth-timer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pre-booth-timer-title"
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-md"
          onClick={onSkipTimer}
        >
          <motion.div
            key="pre-booth-timer-card"
            initial={
              prefersReducedMotion
                ? false
                : { opacity: 0, scale: 0.95, y: 12 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, y: 8 }
            }
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[28px] liquid-glass-surface p-6 sm:p-7 shadow-2xl space-y-5 relative"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bento-lavender flex items-center justify-center shrink-0">
                  <Timer className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[var(--ps-muted)]">
                    Optional Focus Block
                  </p>
                  <h2
                    id="pre-booth-timer-title"
                    className="font-display text-lg font-semibold text-[var(--ps-ink)] leading-snug"
                  >
                    Start a study timer?
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={onSkipTimer}
                aria-label="Skip timer and enter Study Booth"
                className="w-8 h-8 rounded-full liquid-glass-control flex items-center justify-center text-[var(--ps-muted)] hover:text-[var(--ps-ink)] shrink-0 transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-2xl liquid-glass-subtle px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 min-w-0 font-medium text-[var(--ps-ink)]">
                <Radio className="w-3.5 h-3.5 text-[var(--ps-muted)] shrink-0" aria-hidden="true" />
                <span className="truncate">{showName}</span>
              </span>
              <span className="font-mono tabular-nums text-[11px] text-[var(--ps-muted)] shrink-0">
                {trackCount} {trackCount === 1 ? "track" : "tracks"}
              </span>
            </div>

            <CourseTagPicker
              courses={courses}
              selectedCourseId={selectedCourseId}
              onSelectCourse={onSelectCourse}
              onAddCourse={onAddCourse}
            />

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--ps-ink)]">
                  Duration
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-300">
                  {coopBonus > 0 && (
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                      <Users className="w-3 h-3" aria-hidden="true" />
                      <span>+{coopBonus}c Co-Op</span>
                      <span>·</span>
                    </span>
                  )}
                  <Coins className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>+{rewardPreview}c</span>
                </span>
              </div>

              <div
                role="radiogroup"
                aria-label="Pre-booth study timer presets"
                className="grid grid-cols-5 gap-1.5 p-1 rounded-2xl obsidian-dock"
              >
                {STUDY_TIMER_PRESETS.map((preset) => {
                  const active =
                    !showCustomInput && selectedMinutes === preset.minutes;
                  return (
                    <button
                      key={preset.minutes}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        setShowCustomInput(false);
                        setCustomDraft(String(preset.minutes));
                        onSelectMinutes(preset.minutes);
                      }}
                      className={
                        active
                          ? "py-1.5 px-2 rounded-xl bg-white text-[#171920] text-xs font-semibold font-mono tabular-nums shadow-sm whitespace-nowrap"
                          : "py-1.5 px-2 rounded-xl text-white/80 hover:text-white text-xs font-medium font-mono tabular-nums transition-colors whitespace-nowrap"
                      }
                    >
                      {preset.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  role="radio"
                  aria-checked={showCustomInput}
                  onClick={() => {
                    setShowCustomInput(true);
                    setCustomDraft(String(selectedMinutes));
                  }}
                  className={
                    showCustomInput
                      ? "py-1.5 px-2 rounded-xl bg-white text-[#171920] text-xs font-semibold shadow-sm whitespace-nowrap"
                      : "py-1.5 px-2 rounded-xl text-white/80 hover:text-white text-xs font-medium transition-colors whitespace-nowrap"
                  }
                >
                  Custom
                </button>
              </div>

              {showCustomInput && (
                <div className="flex items-center justify-between gap-3 rounded-2xl liquid-glass-subtle px-3.5 py-2.5">
                  <label
                    htmlFor="pre-booth-custom-minutes"
                    className="text-xs font-medium text-[var(--ps-ink)] whitespace-nowrap"
                  >
                    Minutes ({MIN_STUDY_MINUTES}–{MAX_STUDY_MINUTES})
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="pre-booth-custom-minutes"
                      type="number"
                      min={MIN_STUDY_MINUTES}
                      max={MAX_STUDY_MINUTES}
                      value={customDraft}
                      onChange={(e) => {
                        setCustomDraft(e.target.value);
                        const parsed = Number.parseInt(e.target.value, 10);
                        if (
                          !Number.isNaN(parsed) &&
                          parsed >= MIN_STUDY_MINUTES &&
                          parsed <= MAX_STUDY_MINUTES
                        ) {
                          onSelectMinutes(parsed);
                        }
                      }}
                      onBlur={handleCustomCommit}
                      className="w-20 rounded-xl liquid-glass-control px-2.5 py-1 text-right text-xs font-mono tabular-nums text-[var(--ps-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                    />
                    <span className="text-xs text-[var(--ps-muted)]">min</span>
                  </div>
                </div>
              )}

              <button
                type="button"
                role="switch"
                aria-checked={breakRitualEnabled}
                onClick={onToggleBreakRitual}
                className={`w-full rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                  breakRitualEnabled
                    ? "bento-lavender border-[var(--ps-accent)]/40"
                    : "liquid-glass-subtle border-[var(--ps-border)] hover:border-[var(--ps-ink)]/20"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Coffee
                    className={`w-4 h-4 shrink-0 ${
                      breakRitualEnabled
                        ? "text-[var(--ps-accent)]"
                        : "text-[var(--ps-muted)]"
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--ps-ink)] truncate">
                      5m Host-Guided Break Ritual
                    </p>
                    <p className="text-[11px] text-[var(--ps-muted)] truncate">
                      Optional eye rest, stretch &amp; water reset after focus
                    </p>
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    breakRitualEnabled
                      ? "bg-[var(--ps-accent)]"
                      : "bg-[var(--ps-ink)]/15"
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                      breakRitualEnabled ? "translate-x-[18px]" : "translate-x-[3px]"
                    }`}
                  />
                </span>
              </button>

              <button
                type="button"
                onClick={onStartWithTimer}
                className="w-full py-2.5 px-5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition-colors whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                <span>
                  Start Focus · {selectedMinutes}m
                  {breakRitualEnabled ? " + 5m Break" : ""}
                </span>
              </button>

              <button
                type="button"
                onClick={onSkipTimer}
                className="w-full py-2.5 px-5 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] hover:opacity-90 transition-opacity whitespace-nowrap"
              >
                Just Listen
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
