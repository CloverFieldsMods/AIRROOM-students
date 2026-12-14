import React, { useState } from "react";
import {
  CheckCircle2,
  Coffee,
  Coins,
  Droplets,
  Eye,
  Flame,
  Gift,
  Lock,
  Pause,
  Play,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Timer,
  Users,
  Wind,
} from "lucide-react";
import {
  MAX_STUDY_MINUTES,
  MIN_STUDY_MINUTES,
  STUDY_TIMER_PRESETS,
  calculateCoopBonusCoins,
  calculateStudyCoins,
  clampStudyMinutes,
} from "../lib/studentShop";
import {
  computeEffectiveStreak,
  getNextPendingMilestone,
  getUnclaimedMilestoneCount,
  mergeStreakWithSessionHistory,
} from "../lib/studyStreaks";
import type {
  StudentCourse,
  StudySessionRecord,
  StudyStreakState,
  StudyTimerPhase,
} from "../types";
import CourseTagPicker from "./CourseTagPicker";

interface StudyTimerPanelProps {
  phase: StudyTimerPhase;
  selectedMinutes: number;
  remainingSeconds: number;
  lastEarnedCoins: number;
  totalStudyMinutes: number;
  completedSessions: number;
  streakState: StudyStreakState;
  sessions: readonly StudySessionRecord[];
  courses: readonly StudentCourse[];
  selectedCourseId: string | null;
  coopPeerCount?: number;
  isSyncedToHost?: boolean;
  isSignedIn: boolean;
  breakRitualEnabled?: boolean;
  breakRitualPhase?: "idle" | "active" | "done";
  breakRemainingSec?: number;
  onStartBreakRitual?: () => void;
  onStartNextFocus?: () => void;
  onSkipBreakRitual?: () => void;
  onSelectMinutes: (minutes: number) => void;
  onSelectCourse: (courseId: string | null) => void;
  onAddCourse: (title: string, examDateIso: string | null) => void;
  onDeleteCourse?: (courseId: string) => void;
  onStartTimer: () => void;
  onPauseTimer: () => void;
  onResumeTimer: () => void;
  onAbandonTimer: () => void;
  onResetCompleted: () => void;
  onOpenShop: () => void;
  onOpenStreaks: () => void;
  onOpenWrapped?: () => void;
}

const BREAK_RITUAL_DURATION_SEC = 300;

const BREAK_RITUAL_STEPS = [
  {
    id: "eyes",
    shortLabel: "Eyes",
    title: "20-20-20 Eye Rest",
    guidance: "Look at something 20 ft away and blink slowly to relax your eyes.",
  },
  {
    id: "stretch",
    shortLabel: "Stretch",
    title: "Shoulder & Wrist Reset",
    guidance: "Drop your shoulders, unclench your jaw, and roll both wrists.",
  },
  {
    id: "hydrate",
    shortLabel: "Hydrate",
    title: "Water & Three Breaths",
    guidance: "Take a sip of water and three steady breaths before your next block.",
  },
] as const;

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

export default function StudyTimerPanel({
  phase,
  selectedMinutes,
  remainingSeconds,
  lastEarnedCoins,
  totalStudyMinutes,
  completedSessions,
  streakState,
  sessions,
  courses,
  selectedCourseId,
  coopPeerCount = 0,
  isSyncedToHost = false,
  isSignedIn,
  breakRitualEnabled = false,
  breakRitualPhase = "idle",
  breakRemainingSec = BREAK_RITUAL_DURATION_SEC,
  onStartBreakRitual,
  onStartNextFocus,
  onSkipBreakRitual,
  onSelectMinutes,
  onSelectCourse,
  onAddCourse,
  onDeleteCourse,
  onStartTimer,
  onPauseTimer,
  onResumeTimer,
  onAbandonTimer,
  onResetCompleted,
  onOpenShop,
  onOpenStreaks,
  onOpenWrapped,
}: StudyTimerPanelProps) {
  const [showCustomInput, setShowCustomInput] = useState(
    !STUDY_TIMER_PRESETS.some((p) => p.minutes === selectedMinutes),
  );
  const [customDraft, setCustomDraft] = useState(String(selectedMinutes));
  const [confirmAbandon, setConfirmAbandon] = useState(false);

  const baseReward = calculateStudyCoins(selectedMinutes);
  const coopBonus = calculateCoopBonusCoins(selectedMinutes, coopPeerCount);
  const rewardPreview = baseReward + coopBonus;
  const totalSeconds = clampStudyMinutes(selectedMinutes) * 60;
  const elapsedPercent =
    totalSeconds > 0
      ? Math.max(
          0,
          Math.min(100, ((totalSeconds - remainingSeconds) / totalSeconds) * 100),
        )
      : 0;
  const isTimerLocked = phase === "running" || phase === "paused";
  const effectiveSeed = mergeStreakWithSessionHistory(streakState, sessions);
  const streakSummary = computeEffectiveStreak(effectiveSeed);
  const unclaimedCount = getUnclaimedMilestoneCount(effectiveSeed);
  const nextMilestone = getNextPendingMilestone(effectiveSeed);
  const activeCourse =
    courses.find((c) => c.id === selectedCourseId) ?? null;

  const handleCustomCommit = () => {
    const parsed = Number.parseInt(customDraft, 10);
    const clamped = clampStudyMinutes(Number.isNaN(parsed) ? 25 : parsed);
    setCustomDraft(String(clamped));
    onSelectMinutes(clamped);
  };

  return (
    <section
      aria-label="Focus timer"
      className="p-5 flex flex-col gap-3.5"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Timer className="w-4 h-4 text-[var(--ps-accent)] shrink-0" aria-hidden="true" />
          <h2 className="font-display text-sm font-semibold tracking-tight text-[var(--ps-ink)] whitespace-nowrap">
            Focus Timer
          </h2>
          {coopPeerCount >= 1 && (
            <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
              <Users className="w-3 h-3" aria-hidden="true" />
              <span>+{coopBonus}c Co-Op</span>
            </span>
          )}
        </div>

        <div className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums text-amber-700 dark:text-amber-300 font-semibold whitespace-nowrap shrink-0">
          <Coins className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            {phase === "completed"
              ? `+${lastEarnedCoins}c`
              : `+${rewardPreview}c`}
          </span>
        </div>
      </div>

      {/* Course Tag Selector */}
      <CourseTagPicker
        courses={courses}
        selectedCourseId={selectedCourseId}
        disabled={isTimerLocked}
        onSelectCourse={onSelectCourse}
        onAddCourse={onAddCourse}
        onDeleteCourse={onDeleteCourse}
      />

      {/* Chronograph Countdown & Controls */}
      {phase === "idle" && (
        <div className="space-y-3">
          <div className="py-3.5 border-y border-[var(--ps-border)] text-center">
            <div className="font-display text-4xl sm:text-[42px] font-semibold tracking-tight font-mono tabular-nums leading-none text-[var(--ps-ink)]">
              {formatCountdown(totalSeconds)}
            </div>
            <div className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--ps-muted)]">
              <Lock className="w-3 h-3" aria-hidden="true" />
              <span>
                {activeCourse ? activeCourse.title : "Focus Lock · 2c/min"}
                {breakRitualEnabled ? " · 5m Break" : ""}
              </span>
            </div>
          </div>

          <div
            role="radiogroup"
            aria-label="Study session duration presets"
            className="grid grid-cols-5 gap-1 p-1 rounded-2xl obsidian-dock"
          >
            {STUDY_TIMER_PRESETS.map((preset) => {
              const active = !showCustomInput && selectedMinutes === preset.minutes;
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
                      ? "py-2 px-1 rounded-xl bg-white text-[#1E221F] text-xs font-semibold font-mono tabular-nums shadow-sm whitespace-nowrap"
                      : "py-2 px-1 rounded-xl text-white/75 hover:text-white text-xs font-medium font-mono tabular-nums transition-colors whitespace-nowrap"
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
                  ? "py-2 px-1 rounded-xl bg-white text-[#1E221F] text-[11px] sm:text-xs font-semibold shadow-sm whitespace-nowrap"
                  : "py-2 px-1 rounded-xl text-white/75 hover:text-white text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap"
              }
            >
              Custom
            </button>
          </div>

          {showCustomInput && (
            <div className="flex items-center justify-between gap-3 py-1.5">
              <label
                htmlFor="custom-study-minutes"
                className="text-xs font-medium text-[var(--ps-ink)] whitespace-nowrap"
              >
                Minutes ({MIN_STUDY_MINUTES}–{MAX_STUDY_MINUTES})
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="custom-study-minutes"
                  type="number"
                  min={MIN_STUDY_MINUTES}
                  max={MAX_STUDY_MINUTES}
                  value={customDraft}
                  onChange={(e) => {
                    setCustomDraft(e.target.value);
                    const parsed = Number.parseInt(e.target.value, 10);
                    if (!Number.isNaN(parsed) && parsed >= MIN_STUDY_MINUTES && parsed <= MAX_STUDY_MINUTES) {
                      onSelectMinutes(parsed);
                    }
                  }}
                  onBlur={handleCustomCommit}
                  className="w-20 rounded-xl liquid-glass-control px-2.5 py-1.5 text-right text-xs font-mono tabular-nums text-[var(--ps-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                />
                <span className="text-xs text-[var(--ps-muted)]">min</span>
              </div>
            </div>
          )}

          {isSyncedToHost ? (
            <div className="py-3 text-center text-xs font-medium text-[var(--ps-muted)]">
              Synced to table host timer
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setConfirmAbandon(false);
                onStartTimer();
              }}
              className="w-full py-3 px-4 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              <span>Start Focus · {selectedMinutes}m</span>
            </button>
          )}
        </div>
      )}

      {(phase === "running" || phase === "paused") && (
        <div className="space-y-3">
          <div className="py-3.5 border-y border-[var(--ps-border)] text-center space-y-2.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--ps-muted)]">
              <Lock className="w-3 h-3" aria-hidden="true" />
              <span>
                {phase === "paused"
                  ? "Paused"
                  : isSyncedToHost
                    ? "Co-Op Synced"
                    : activeCourse
                      ? activeCourse.title
                      : "Focus Lock"}
              </span>
            </div>

            <div className="font-display text-4xl sm:text-[42px] font-semibold tracking-tight font-mono tabular-nums leading-none text-[var(--ps-ink)]">
              {formatCountdown(remainingSeconds)}
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="w-full h-1.5 rounded-full bg-[var(--ps-border)] overflow-hidden">
                <div
                  className="h-full bg-[var(--ps-accent)] transition-[width] duration-300"
                  style={{ width: `${elapsedPercent}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-[var(--ps-muted)] font-mono tabular-nums">
                <span>{Math.round(elapsedPercent)}% complete</span>
                <span>+{rewardPreview}c on finish</span>
              </div>
            </div>
          </div>

          {!isSyncedToHost && (
            confirmAbandon ? (
              <div className="rounded-2xl border border-red-500/25 bg-red-500/10 p-3.5 space-y-2.5">
                <p className="text-xs font-medium text-[var(--ps-ink)]">
                  End early? Forfeit {rewardPreview} coins.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmAbandon(false)}
                    className="flex-1 py-2 px-3 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] whitespace-nowrap"
                  >
                    Keep Studying
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmAbandon(false);
                      onAbandonTimer();
                    }}
                    className="flex-1 py-2 px-3 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-semibold whitespace-nowrap transition-colors"
                  >
                    End Early
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={phase === "paused" ? onResumeTimer : onPauseTimer}
                  className="flex-1 py-3 px-4 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  {phase === "paused" ? (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                      <span>Resume</span>
                    </>
                  ) : (
                    <>
                      <Pause className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                      <span>Pause</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmAbandon(true)}
                  className="py-3 px-4 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-muted)] hover:text-red-600 transition-colors whitespace-nowrap"
                >
                  End Early
                </button>
              </div>
            )
          )}
        </div>
      )}

      {phase === "completed" && breakRitualPhase !== "idle" && (
        (() => {
          const clampedBreakRemaining = Math.max(
            0,
            Math.min(BREAK_RITUAL_DURATION_SEC, breakRemainingSec),
          );
          const breakElapsed = BREAK_RITUAL_DURATION_SEC - clampedBreakRemaining;
          const breakProgressPct = Math.max(
            0,
            Math.min(100, (breakElapsed / BREAK_RITUAL_DURATION_SEC) * 100),
          );
          const activeStepIdx =
            breakRitualPhase === "done"
              ? BREAK_RITUAL_STEPS.length - 1
              : Math.min(
                  BREAK_RITUAL_STEPS.length - 1,
                  Math.floor(breakElapsed / 100),
                );
          const currentStep = BREAK_RITUAL_STEPS[activeStepIdx];

          return (
            <div className="space-y-3">
              <div className="py-3.5 border-y border-[var(--ps-border)] text-center space-y-2.5">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--ps-accent)]">
                  {breakRitualPhase === "done" ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />
                      <span className="text-emerald-700 dark:text-emerald-300">
                        Break Complete · Refreshed
                      </span>
                    </>
                  ) : (
                    <>
                      <Coffee className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        5m Break Ritual · Step {activeStepIdx + 1}/
                        {BREAK_RITUAL_STEPS.length}
                      </span>
                    </>
                  )}
                </div>

                <div className="font-display text-4xl sm:text-[42px] font-semibold tracking-tight font-mono tabular-nums leading-none text-[var(--ps-ink)]">
                  {formatCountdown(
                    breakRitualPhase === "done" ? 0 : clampedBreakRemaining,
                  )}
                </div>

                <div className="space-y-1.5 pt-1">
                  <div className="w-full h-1.5 rounded-full bg-[var(--ps-border)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--ps-accent)] transition-[width] duration-300"
                      style={{
                        width: `${breakRitualPhase === "done" ? 100 : breakProgressPct}%`,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--ps-muted)] font-mono tabular-nums">
                    <span>+{lastEarnedCoins}c earned</span>
                    <span>
                      {breakRitualPhase === "done"
                        ? "Ready for next block"
                        : `${Math.round(breakProgressPct)}% reset`}
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl bento-lavender border border-[var(--ps-accent)]/25 p-3 text-left space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ps-ink)]">
                    {activeStepIdx === 0 && (
                      <Eye className="w-3.5 h-3.5 text-[var(--ps-accent)] shrink-0" aria-hidden="true" />
                    )}
                    {activeStepIdx === 1 && (
                      <Wind className="w-3.5 h-3.5 text-[var(--ps-accent)] shrink-0" aria-hidden="true" />
                    )}
                    {activeStepIdx === 2 && (
                      <Droplets className="w-3.5 h-3.5 text-[var(--ps-accent)] shrink-0" aria-hidden="true" />
                    )}
                    <span>{currentStep.title}</span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[var(--ps-muted)]">
                    {currentStep.guidance}
                  </p>
                  <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                    {BREAK_RITUAL_STEPS.map((step, idx) => {
                      const isCurrent = idx === activeStepIdx && breakRitualPhase !== "done";
                      const isDone = idx < activeStepIdx || breakRitualPhase === "done";
                      return (
                        <div
                          key={step.id}
                          className={`rounded-lg px-2 py-1 text-center text-[10px] font-semibold transition-colors ${
                            isCurrent
                              ? "bg-[var(--ps-accent)] text-[var(--ps-accent-ink)]"
                              : isDone
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : "bg-[var(--ps-ink)]/[0.06] text-[var(--ps-muted)]"
                          }`}
                        >
                          {idx + 1}. {step.shortLabel}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {onStartNextFocus && !isSyncedToHost && (
                  <button
                    type="button"
                    onClick={onStartNextFocus}
                    className="flex-1 py-2.5 px-4 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    <span>Start Next Focus · {selectedMinutes}m</span>
                  </button>
                )}

                {breakRitualPhase === "active" && onSkipBreakRitual ? (
                  <button
                    type="button"
                    onClick={onSkipBreakRitual}
                    className="py-2.5 px-4 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] whitespace-nowrap"
                  >
                    Skip Break
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onResetCompleted}
                    className="py-2.5 px-4 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Done</span>
                  </button>
                )}
              </div>
            </div>
          );
        })()
      )}

      {phase === "completed" && breakRitualPhase === "idle" && (
        <div className="space-y-3">
          <div className="py-3.5 border-y border-[var(--ps-border)] text-center space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Session Complete</span>
            </div>
            <p className="font-display text-2xl font-semibold font-mono tabular-nums text-[var(--ps-ink)]">
              +{lastEarnedCoins} coins · {selectedMinutes}m
            </p>
            <p className="text-[11px] text-[var(--ps-muted)]">
              {isSignedIn ? "Synced to account" : "Saved locally"}
            </p>
          </div>

          {breakRitualEnabled && onStartBreakRitual && (
            <button
              type="button"
              onClick={onStartBreakRitual}
              className="w-full py-2.5 px-4 rounded-full bento-lavender border border-[var(--ps-accent)]/35 hover:border-[var(--ps-accent)] text-[var(--ps-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Coffee className="w-3.5 h-3.5 text-[var(--ps-accent)]" aria-hidden="true" />
              <span>Start 5m Break Ritual</span>
            </button>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenShop}
              className="flex-1 py-2.5 px-4 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Store</span>
            </button>
            <button
              type="button"
              onClick={onResetCompleted}
              className="py-2.5 px-4 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New</span>
            </button>
          </div>
        </div>
      )}

      {/* Streak & Summary Footer */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ps-ink)]">
              <Flame
                className={`w-3.5 h-3.5 shrink-0 ${
                  streakSummary.activeStreak > 0
                    ? "text-amber-500"
                    : "text-[var(--ps-muted)]"
                }`}
                aria-hidden="true"
              />
              <span className="font-mono tabular-nums">
                {streakSummary.activeStreak}d streak
              </span>
              <span
                className={`text-[11px] font-medium truncate ${
                  streakSummary.studiedToday
                    ? "text-emerald-700 dark:text-emerald-300"
                    : streakSummary.isAtRisk
                      ? "text-amber-700 dark:text-amber-300"
                      : "text-[var(--ps-muted)]"
                }`}
              >
                ·{" "}
                {streakSummary.studiedToday
                  ? "Today"
                  : streakSummary.isAtRisk
                    ? "At risk"
                    : "Ready"}
              </span>
            </div>
            {nextMilestone && (
              <p className="mt-0.5 text-[11px] font-mono tabular-nums text-[var(--ps-muted)] truncate">
                {nextMilestone.badgeLabel} ·{" "}
                {Math.min(streakSummary.bestAchievedStreak, nextMilestone.requiredDays)}/{nextMilestone.requiredDays}d
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={isTimerLocked}
            onClick={onOpenStreaks}
            className={
              unclaimedCount > 0
                ? "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-[11px] font-semibold disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                : "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full liquid-glass-control text-[11px] font-semibold text-[var(--ps-ink)] disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            }
          >
            <Gift className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>{unclaimedCount > 0 ? `Claim (${unclaimedCount})` : "Rewards"}</span>
          </button>
        </div>

        <div className="pt-2 border-t border-[var(--ps-border)] flex items-center justify-between gap-2 text-[11px] text-[var(--ps-muted)] font-mono tabular-nums">
          <span>{completedSessions} sessions · {totalStudyMinutes}m</span>
          {onOpenWrapped && (
            <button
              type="button"
              onClick={onOpenWrapped}
              className="inline-flex items-center gap-1 font-sans font-semibold text-[var(--ps-accent)] hover:underline whitespace-nowrap"
            >
              <Sparkles className="w-3 h-3" aria-hidden="true" />
              <span>Wrapped</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
