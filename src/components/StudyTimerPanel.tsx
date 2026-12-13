import React, { useState } from "react";
import {
  CheckCircle2,
  Coins,
  Flame,
  Gift,
  Lock,
  Pause,
  Play,
  RotateCcw,
  ShoppingBag,
  Timer,
} from "lucide-react";
import {
  MAX_STUDY_MINUTES,
  MIN_STUDY_MINUTES,
  STUDY_TIMER_PRESETS,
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
  StudySessionRecord,
  StudyStreakState,
  StudyTimerPhase,
} from "../types";

interface StudyTimerPanelProps {
  phase: StudyTimerPhase;
  selectedMinutes: number;
  remainingSeconds: number;
  lastEarnedCoins: number;
  totalStudyMinutes: number;
  completedSessions: number;
  streakState: StudyStreakState;
  sessions: readonly StudySessionRecord[];
  isSignedIn: boolean;
  onSelectMinutes: (minutes: number) => void;
  onStartTimer: () => void;
  onPauseTimer: () => void;
  onResumeTimer: () => void;
  onAbandonTimer: () => void;
  onResetCompleted: () => void;
  onOpenShop: () => void;
  onOpenStreaks: () => void;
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

export default function StudyTimerPanel({
  phase,
  selectedMinutes,
  remainingSeconds,
  lastEarnedCoins,
  totalStudyMinutes,
  completedSessions,
  streakState,
  sessions,
  isSignedIn,
  onSelectMinutes,
  onStartTimer,
  onPauseTimer,
  onResumeTimer,
  onAbandonTimer,
  onResetCompleted,
  onOpenShop,
  onOpenStreaks,
}: StudyTimerPanelProps) {
  const [showCustomInput, setShowCustomInput] = useState(
    !STUDY_TIMER_PRESETS.some((p) => p.minutes === selectedMinutes),
  );
  const [customDraft, setCustomDraft] = useState(String(selectedMinutes));
  const [confirmAbandon, setConfirmAbandon] = useState(false);

  const rewardPreview = calculateStudyCoins(selectedMinutes);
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

  const handleCustomCommit = () => {
    const parsed = Number.parseInt(customDraft, 10);
    const clamped = clampStudyMinutes(Number.isNaN(parsed) ? 25 : parsed);
    setCustomDraft(String(clamped));
    onSelectMinutes(clamped);
  };

  return (
    <section
      aria-label="Study timer and focus lock"
      className="p-5 sm:p-6 border-b border-[var(--ps-border)]"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Timer className="w-4 h-4 text-[var(--ps-accent)] shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="font-display text-sm font-semibold text-[var(--ps-ink)] whitespace-nowrap">
              Focus Timer
            </h2>
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums text-amber-700 dark:text-amber-300 font-semibold whitespace-nowrap shrink-0">
          <Coins className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            {phase === "completed"
              ? `+${lastEarnedCoins} earned`
              : `+${rewardPreview} coins · 2/min`}
          </span>
        </div>
      </div>

      {phase === "idle" && (
        <div className="mt-3.5 space-y-3.5">
          <div
            role="radiogroup"
            aria-label="Study session duration presets"
            className="grid grid-cols-5 gap-1.5 p-1 rounded-2xl obsidian-dock"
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
                  className="w-20 rounded-xl liquid-glass-control px-2.5 py-1 text-right text-xs font-mono tabular-nums text-[var(--ps-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                />
                <span className="text-xs text-[var(--ps-muted)]">min</span>
              </div>
            </div>
          )}

          <p className="text-xs text-[var(--ps-muted)] leading-relaxed flex items-start gap-2">
            <Lock className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              Focus Lock keeps distractions away (no skipping or theme edits) until 00:00. Complete the block to claim {rewardPreview} coins.
            </span>
          </p>

          <button
            type="button"
            onClick={() => {
              setConfirmAbandon(false);
              onStartTimer();
            }}
            className="w-full py-2.5 px-4 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            <span>
              Start {selectedMinutes === 25 ? "25m Pomodoro" : `${selectedMinutes}m Focus Block`}
            </span>
          </button>
        </div>
      )}

      {(phase === "running" || phase === "paused") && (
        <div className="mt-3.5 space-y-3.5">
          <div className="rounded-2xl liquid-glass-subtle p-4 text-center space-y-2">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--ps-muted)]">
              <Lock className="w-3 h-3" aria-hidden="true" />
              <span>
                {phase === "paused"
                  ? "Timer Paused · Focus Lock Active"
                  : "Focus Lock Active · Stay in the Zone"}
              </span>
            </div>

            <div className="font-display text-4xl font-semibold tracking-tight font-mono tabular-nums text-[var(--ps-ink)]">
              {formatCountdown(remainingSeconds)}
            </div>

            <div className="w-full h-1.5 rounded-full bg-[var(--ps-border)] overflow-hidden">
              <div
                className="h-full bg-[var(--ps-accent)] transition-[width] duration-300"
                style={{ width: `${elapsedPercent}%` }}
              />
            </div>

            <p className="text-[11px] text-[var(--ps-muted)] font-mono tabular-nums">
              {Math.round(elapsedPercent)}% complete · {rewardPreview} coins on finish
            </p>
          </div>

          {confirmAbandon ? (
            <div className="rounded-2xl border border-red-500/25 bg-red-500/10 p-3.5 space-y-2.5">
              <p className="text-xs font-medium text-[var(--ps-ink)] leading-snug">
                End session early? You will forfeit all {rewardPreview} coins for this study block.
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
                  Forfeit &amp; Unlock
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={phase === "paused" ? onResumeTimer : onPauseTimer}
                className="flex-1 py-2.5 px-4 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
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
                className="py-2.5 px-4 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-muted)] hover:text-red-600 transition-colors whitespace-nowrap"
              >
                End Early
              </button>
            </div>
          )}
        </div>
      )}

      {phase === "completed" && (
        <div className="mt-3.5 space-y-3">
          <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Study Session Complete</span>
            </div>
            <p className="text-sm font-medium text-[var(--ps-ink)]">
              You earned{" "}
              <span className="font-mono tabular-nums font-semibold">
                {lastEarnedCoins} coins
              </span>{" "}
              for {selectedMinutes} minutes of focused study.
            </p>
            <p className="text-[11px] text-[var(--ps-muted)]">
              {isSignedIn
                ? "Synced to your cloud student account."
                : "Saved locally in Guest mode. Sign in to sync across devices."}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenShop}
              className="flex-1 py-2.5 px-4 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Visit Record Store</span>
            </button>
            <button
              type="button"
              onClick={onResetCompleted}
              className="py-2.5 px-4 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New Timer</span>
            </button>
          </div>
        </div>
      )}

      {/* Daily Study Streak & Milestone Shortcut */}
      <div className="mt-3.5 pt-3 border-t border-[var(--ps-border)] flex items-center justify-between gap-2.5">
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
                ? "Today logged"
                : streakSummary.isAtRisk
                  ? "Study today to keep"
                  : "Day 1 ready"}
            </span>
          </div>
          {nextMilestone && (
            <p className="mt-0.5 text-[11px] font-mono tabular-nums text-[var(--ps-muted)] truncate">
              Next: {nextMilestone.badgeLabel} ({Math.min(streakSummary.bestAchievedStreak, nextMilestone.requiredDays)}/{nextMilestone.requiredDays}d · {nextMilestone.title})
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
          <span>
            {unclaimedCount > 0
              ? `Claim (${unclaimedCount})`
              : "Rewards"}
          </span>
        </button>
      </div>

      <div className="mt-3 pt-2.5 border-t border-[var(--ps-border)] flex items-center justify-between text-[11px] text-[var(--ps-muted)] font-mono tabular-nums">
        <span>{completedSessions} sessions done</span>
        <span>{totalStudyMinutes} min total focus</span>
      </div>
    </section>
  );
}
