import React from "react";
import {
  Check,
  Clock,
  Coins,
  Disc3,
  Flame,
  Gift,
  Library,
  Lock,
  Sparkles,
  Trophy,
} from "lucide-react";
import { getShopItemById } from "../lib/studentShop";
import {
  STREAK_MILESTONES,
  computeEffectiveStreak,
  getLast7DaysActivity,
  getNextPendingMilestone,
  isMilestoneClaimed,
  isMilestoneUnlocked,
  mergeStreakWithSessionHistory,
  resolveMilestoneRewardPlan,
} from "../lib/studyStreaks";
import type {
  AlbumPressingSpec,
  CollectedAlbum,
  StudentProfile,
  StudySessionRecord,
} from "../types";
import VinylSleeveVisual from "./VinylSleeveVisual";

const MILESTONE_PREVIEW_PRESSINGS: Record<string, AlbumPressingSpec> = {
  "streak-day-3": {
    pressingType: "splatter",
    primaryHex: "#7C3AED",
    secondaryHex: "#EC4899",
    splatterColors: ["#38BDF8", "#F472B6"],
    splatterStyle: "starburst",
    isTranslucent: true,
    editionLabel: "Milky Violet Splatter LP",
  },
  "streak-day-7": {
    pressingType: "color",
    primaryHex: "#F59E0B",
    secondaryHex: "#FEF3C7",
    splatterColors: null,
    splatterStyle: null,
    isTranslucent: false,
    editionLabel: "Gold Pressing 180g LP",
  },
  "streak-day-21": {
    pressingType: "color",
    primaryHex: "#0F766E",
    secondaryHex: "#5EEAD4",
    splatterColors: null,
    splatterStyle: null,
    isTranslucent: true,
    editionLabel: "Sea-Glass Translucent LP",
  },
  "streak-day-30": {
    pressingType: "liquid",
    primaryHex: "#1D4ED8",
    secondaryHex: "#60A5FA",
    splatterColors: null,
    splatterStyle: null,
    isTranslucent: true,
    editionLabel: "Cobalt Liquid-Filled LP",
  },
};

interface StreakMilestonesViewProps {
  profile: StudentProfile;
  sessions: readonly StudySessionRecord[];
  collectedAlbums: readonly CollectedAlbum[];
  isFocusLocked: boolean;
  claimingMilestoneId: string | null;
  onClaimMilestone: (milestoneId: string) => Promise<boolean>;
  onOpenBooth: () => void;
  onOpenShelf: () => void;
}

export default function StreakMilestonesView({
  profile,
  sessions,
  collectedAlbums,
  isFocusLocked,
  claimingMilestoneId,
  onClaimMilestone,
  onOpenBooth,
  onOpenShelf,
}: StreakMilestonesViewProps) {
  const effectiveSeed = mergeStreakWithSessionHistory(
    profile.streakState,
    sessions,
  );
  const summary = computeEffectiveStreak(effectiveSeed);
  const last7Days = getLast7DaysActivity(effectiveSeed);
  const nextMilestone = getNextPendingMilestone(effectiveSeed);

  const claimedCount = STREAK_MILESTONES.filter((m) =>
    isMilestoneClaimed(m, summary.claimedMilestoneIds),
  ).length;
  const unclaimedReadyCount = STREAK_MILESTONES.filter(
    (m) =>
      isMilestoneUnlocked(m, summary) &&
      !isMilestoneClaimed(m, summary.claimedMilestoneIds),
  ).length;

  return (
    <div className="space-y-6">
      {/* Streak Overview Banner */}
      <section
        aria-label="Daily study streak summary"
        className="liquid-glass-surface rounded-[24px] p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--ps-muted)]">
              <Flame className="w-4 h-4 text-amber-500 shrink-0" aria-hidden="true" />
              <span>Daily Study Cadence</span>
              {unclaimedReadyCount > 0 && (
                <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                  · {unclaimedReadyCount} {unclaimedReadyCount === 1 ? "reward" : "rewards"} ready to claim
                </span>
              )}
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--ps-ink)]">
              {summary.activeStreak > 0
                ? `${summary.activeStreak}-day study streak`
                : "Start your daily study streak"}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--ps-muted)] max-w-2xl">
              {summary.studiedToday
                ? "Today's focus check-in is locked in. Come back tomorrow to grow your streak toward the next milestone."
                : summary.isAtRisk
                  ? `You studied yesterday — finish one timed focus session today to advance to Day ${summary.activeStreak + 1}.`
                  : "Finish any timed focus session (5–180 min) to log today's check-in and unlock your Day 1 reward."}
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenBooth}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 self-start lg:self-auto"
          >
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{summary.studiedToday ? "Study Booth" : "Start Today's Session"}</span>
          </button>
        </div>

        {/* Key Stats + 7-Day Strip */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-4 border-t border-[var(--ps-border)] items-center">
          <div className="lg:col-span-5 grid grid-cols-3 gap-3">
            <div className="rounded-2xl liquid-glass-subtle px-3.5 py-3">
              <p className="text-[11px] font-medium text-[var(--ps-muted)]">
                Current Streak
              </p>
              <p className="mt-1 font-display text-xl font-semibold font-mono tabular-nums text-[var(--ps-ink)]">
                {summary.activeStreak}d
              </p>
            </div>

            <div className="rounded-2xl liquid-glass-subtle px-3.5 py-3">
              <p className="text-[11px] font-medium text-[var(--ps-muted)]">
                Best Streak
              </p>
              <p className="mt-1 font-display text-xl font-semibold font-mono tabular-nums text-[var(--ps-ink)]">
                {summary.bestAchievedStreak}d
              </p>
            </div>

            <div className="rounded-2xl liquid-glass-subtle px-3.5 py-3">
              <p className="text-[11px] font-medium text-[var(--ps-muted)]">
                Claimed
              </p>
              <p className="mt-1 font-display text-xl font-semibold font-mono tabular-nums text-[var(--ps-ink)]">
                {claimedCount}/{STREAK_MILESTONES.length}
              </p>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-medium text-[var(--ps-muted)]">
                Last 7 days
              </span>
              <span className="text-[11px] font-mono tabular-nums text-[var(--ps-muted)]">
                {summary.studiedToday ? "Today complete" : "Today pending"}
              </span>
            </div>
            <div
              role="list"
              aria-label="Last 7 calendar days of study activity"
              className="grid grid-cols-7 gap-1.5 sm:gap-2"
            >
              {last7Days.map((day) => (
                <div
                  key={day.dateKey}
                  role="listitem"
                  aria-label={`${day.weekday} ${day.dayNumber}: ${day.completed ? "Completed" : day.isToday ? "Pending today" : "No session"}`}
                  className={`rounded-2xl py-2 px-1 text-center border transition-colors ${
                    day.completed
                      ? "border-emerald-500/35 bg-emerald-500/12 text-[var(--ps-ink)]"
                      : day.isToday
                        ? "border-amber-500/40 bg-amber-500/10 text-[var(--ps-ink)]"
                        : "border-[var(--ps-border)] liquid-glass-subtle text-[var(--ps-muted)]"
                  }`}
                >
                  <p className="text-[10px] font-medium uppercase tracking-wide">
                    {day.isToday ? "Today" : day.weekday}
                  </p>
                  <div className="mt-1.5 flex items-center justify-center">
                    {day.completed ? (
                      <span className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>
                    ) : (
                      <span
                        className={`w-6 h-6 rounded-full border border-dashed flex items-center justify-center text-[10px] font-mono tabular-nums ${
                          day.isToday
                            ? "border-amber-600/60 text-amber-700 dark:text-amber-300 font-semibold"
                            : "border-[var(--ps-border)]"
                        }`}
                      >
                        {day.dayNumber}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Milestone Rewards Grid */}
      <section aria-label="Streak milestone rewards" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-semibold text-[var(--ps-ink)]">
              Milestone Rewards Roadmap
            </h3>
            <p className="text-xs text-[var(--ps-muted)]">
              Earn bonus coins, unlock studio upgrades early, and collect full vinyl album editions. Already-owned rewards convert automatically into extra coins.
            </p>
          </div>
          {nextMilestone && (
            <span className="text-xs font-mono tabular-nums text-[var(--ps-muted)]">
              Next target: {nextMilestone.badgeLabel} ({nextMilestone.title})
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {STREAK_MILESTONES.map((milestone) => {
            const unlocked = isMilestoneUnlocked(milestone, summary);
            const claimed = isMilestoneClaimed(
              milestone,
              summary.claimedMilestoneIds,
            );
            const plan = resolveMilestoneRewardPlan(
              milestone,
              profile.unlockedItems,
              collectedAlbums,
            );
            const shopFeature = milestone.featureItemId
              ? getShopItemById(milestone.featureItemId)
              : undefined;
            const progressDays = Math.min(
              milestone.requiredDays,
              summary.bestAchievedStreak,
            );
            const progressPercent = Math.max(
              0,
              Math.min(100, (progressDays / milestone.requiredDays) * 100),
            );
            const daysRemaining = Math.max(
              0,
              milestone.requiredDays - summary.bestAchievedStreak,
            );
            const isBusy = claimingMilestoneId === milestone.id;
            const previewPressing =
              MILESTONE_PREVIEW_PRESSINGS[milestone.id] ?? {
                pressingType: null,
                primaryHex: "#16121F",
                secondaryHex: null,
                splatterColors: null,
                splatterStyle: null,
                isTranslucent: false,
                editionLabel: "Collector Vinyl LP",
              };

            return (
              <article
                key={milestone.id}
                className="liquid-glass-surface rounded-[24px] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-4">
                  {/* Top metadata line */}
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono tabular-nums font-semibold text-[var(--ps-ink)]">
                      {milestone.badgeLabel} · {milestone.requiredDays}{" "}
                      {milestone.requiredDays === 1 ? "day" : "days"}
                    </span>
                    <span
                      className={`font-medium ${
                        claimed
                          ? "text-emerald-700 dark:text-emerald-300"
                          : unlocked
                            ? "text-amber-700 dark:text-amber-300"
                            : "text-[var(--ps-muted)]"
                      }`}
                    >
                      {claimed
                        ? "Claimed"
                        : unlocked
                          ? "Unlocked · Ready"
                          : `${daysRemaining} ${daysRemaining === 1 ? "day" : "days"} to go`}
                    </span>
                  </div>

                  <div>
                    <h4 className="font-display text-lg font-semibold text-[var(--ps-ink)]">
                      {milestone.title}
                    </h4>
                    <p className="mt-1 text-xs text-[var(--ps-muted)] leading-relaxed">
                      {milestone.subtitle}
                    </p>
                  </div>

                  {/* Reward Package Breakdown */}
                  <div className="rounded-2xl liquid-glass-subtle p-3.5 space-y-3">
                    {/* Coin Grant */}
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 font-medium text-[var(--ps-ink)]">
                        <Coins
                          className="w-4 h-4 text-amber-500 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Milestone Coin Vault</span>
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-300">
                        +{milestone.coins} coins
                      </span>
                    </div>

                    {/* Studio Feature Unlock */}
                    {shopFeature && (
                      <div className="pt-2.5 border-t border-[var(--ps-border)] flex items-start justify-between gap-3 text-xs">
                        <div className="flex items-start gap-2 min-w-0">
                          <Sparkles
                            className="w-4 h-4 text-[var(--ps-accent)] mt-0.5 shrink-0"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-[var(--ps-ink)] truncate">
                              {shopFeature.title}
                            </p>
                            <p className="text-[11px] text-[var(--ps-muted)] leading-snug">
                              {plan.featureConvertedToCoins && !claimed
                                ? `Already unlocked · converts to +${milestone.featureFallbackCoins ?? shopFeature.price} bonus coins`
                                : shopFeature.description}
                            </p>
                          </div>
                        </div>
                        <span className="font-mono tabular-nums text-[11px] font-medium text-[var(--ps-muted)] whitespace-nowrap shrink-0">
                          {plan.featureConvertedToCoins && !claimed
                            ? `+${milestone.featureFallbackCoins ?? shopFeature.price}c`
                            : "Feature"}
                        </span>
                      </div>
                    )}

                    {/* Collector Vinyl Album Reward */}
                    {milestone.albumReward && (
                      <div className="pt-2.5 border-t border-[var(--ps-border)] flex items-center gap-3.5">
                        <div className="shrink-0">
                          <VinylSleeveVisual
                            art={null}
                            title={milestone.albumReward.title}
                            artist={milestone.albumReward.artist}
                            pressing={previewPressing}
                            size="sm"
                            peek
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[11px] font-medium text-[var(--ps-muted)] flex items-center gap-1">
                            <Disc3 className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>Bonus Full Album · All 5 Pressings</span>
                          </p>
                          <p className="text-xs font-semibold text-[var(--ps-ink)] truncate mt-0.5">
                            {milestone.albumReward.title} — {milestone.albumReward.artist}
                          </p>
                          <p className="text-[11px] text-[var(--ps-muted)] font-mono tabular-nums truncate">
                            {milestone.albumReward.genre} · {milestone.albumReward.year}
                          </p>
                          {plan.albumConvertedToCoins && !claimed && (
                            <p className="mt-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                              Already on shelf · awards +{milestone.albumFallbackCoins ?? 60} bonus coins
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Progress + Action */}
                <div className="pt-3 border-t border-[var(--ps-border)] space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[var(--ps-muted)]">
                      <span>Streak progress</span>
                      <span>
                        {progressDays} / {milestone.requiredDays}d
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[var(--ps-border)] overflow-hidden">
                      <div
                        className={`h-full transition-[width] duration-300 ${
                          claimed
                            ? "bg-emerald-600"
                            : unlocked
                              ? "bg-amber-500"
                              : "bg-[var(--ps-accent)]"
                        }`}
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    {claimed ? (
                      <>
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                          <Trophy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Milestone Claimed</span>
                        </span>
                        {milestone.albumReward && (
                          <button
                            type="button"
                            onClick={onOpenShelf}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] whitespace-nowrap shrink-0"
                          >
                            <Library className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>View Shelf</span>
                          </button>
                        )}
                      </>
                    ) : unlocked ? (
                      <button
                        type="button"
                        disabled={isFocusLocked || isBusy}
                        onClick={() => void onClaimMilestone(milestone.id)}
                        className="w-full py-2.5 px-4 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                      >
                        <Gift className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          {isBusy
                            ? "Claiming Reward…"
                            : isFocusLocked
                              ? "Unlocks After Timer"
                              : `Claim Reward (+${plan.coinsToAward}c${plan.unlockFeatureTitle ? " + Feature" : ""}${plan.grantsAlbum ? " + Album" : ""})`}
                        </span>
                      </button>
                    ) : (
                      <div className="w-full flex items-center justify-between gap-2 text-xs text-[var(--ps-muted)]">
                        <span className="inline-flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            Reach a {milestone.requiredDays}-day streak to unlock
                          </span>
                        </span>
                        <span className="font-mono tabular-nums font-semibold">
                          +{milestone.coins}c{shopFeature || milestone.albumReward ? "+" : ""}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
