import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Award,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Disc3,
  Download,
  Flame,
  RefreshCw,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import { fetchWeeklyWrappedInsightsSmart } from "../lib/apiClient";
import { vinylSfx } from "../lib/sfx";
import {
  buildSampleWrappedData,
  exportWrappedCardPng,
} from "../lib/wrapped";
import type {
  WeeklyWrappedAiInsights,
  WeeklyWrappedSummary,
} from "../types";

interface WeeklyWrappedModalProps {
  open: boolean;
  summary: WeeklyWrappedSummary;
  isSamplePreview: boolean;
  prefersReducedMotion: boolean;
  onClose: () => void;
  onSwitchToLive?: () => void;
  onPreviewSample?: () => void;
}

const SLIDE_COUNT = 5;

export default function WeeklyWrappedModal({
  open,
  summary,
  isSamplePreview,
  prefersReducedMotion,
  onClose,
  onSwitchToLive,
  onPreviewSample,
}: WeeklyWrappedModalProps) {
  const [slideIndex, setSlideIndex] = useState(0);
  const [aiInsights, setAiInsights] = useState<WeeklyWrappedAiInsights | null>(
    null,
  );
  const [isLoadingAi, setIsLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const sampleBundle = useMemo(() => buildSampleWrappedData(), []);
  const displaySummary = isSamplePreview ? sampleBundle.summary : summary;
  const activeInsights = isSamplePreview ? sampleBundle.insights : aiInsights;

  useEffect(() => {
    if (!open) return;
    setSlideIndex(0);
    setExportStatus(null);
  }, [open, isSamplePreview]);

  useEffect(() => {
    if (!open) return;
    if (isSamplePreview || summary.totalSessions === 0) {
      setIsLoadingAi(false);
      setAiError(null);
      if (!isSamplePreview) setAiInsights(null);
      return;
    }

    const controller = new AbortController();
    setIsLoadingAi(true);
    setAiError(null);

    void fetchWeeklyWrappedInsightsSmart(summary, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setAiInsights(res);
          setIsLoadingAi(false);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setAiError(
          err instanceof Error ? err.message : "Could not load AI analytics.",
        );
        setIsLoadingAi(false);
      });

    return () => controller.abort();
  }, [open, isSamplePreview, summary, retryNonce]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowRight") {
        setSlideIndex((prev) => Math.min(SLIDE_COUNT - 1, prev + 1));
      } else if (e.key === "ArrowLeft") {
        setSlideIndex((prev) => Math.max(0, prev - 1));
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  const weekDeltaPct = useMemo(() => {
    if (displaySummary.previousWeekMinutes <= 0) return null;
    return Math.round(
      ((displaySummary.totalMinutes - displaySummary.previousWeekMinutes) /
        displaySummary.previousWeekMinutes) *
        100,
    );
  }, [displaySummary.totalMinutes, displaySummary.previousWeekMinutes]);

  const maxDailyMinutes = useMemo(
    () => Math.max(30, ...displaySummary.dailyBuckets.map((b) => b.minutes)),
    [displaySummary.dailyBuckets],
  );

  const handleDownloadCard = async () => {
    if (isExporting) return;
    vinylSfx.playSoftSwitch();
    setIsExporting(true);
    setExportStatus(null);
    try {
      await exportWrappedCardPng(displaySummary, activeInsights);
      setExportStatus("Card saved (PNG)");
    } catch (err) {
      setExportStatus(
        err instanceof Error ? err.message : "PNG export failed.",
      );
    } finally {
      setIsExporting(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="weekly-wrapped-title"
    >
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.97, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.97, y: 8 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-xl liquid-glass-modal rounded-[30px] overflow-hidden shadow-2xl border border-[var(--ps-border)]"
      >
        {/* Story Progress Bars + Header */}
        <div className="px-6 pt-5 pb-4 border-b border-[var(--ps-border)] space-y-3">
          <div className="grid grid-cols-5 gap-1.5" role="tablist" aria-label="Wrapped slides">
            {Array.from({ length: SLIDE_COUNT }).map((_, idx) => (
              <button
                key={idx}
                type="button"
                role="tab"
                aria-selected={slideIndex === idx}
                aria-label={`Slide ${idx + 1}`}
                onClick={() => {
                  vinylSfx.playSoftSwitch();
                  setSlideIndex(idx);
                }}
                className="h-1.5 rounded-full overflow-hidden bg-[var(--ps-border)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
              >
                <div
                  className={`h-full transition-all duration-300 ${
                    idx <= slideIndex
                      ? "bg-[var(--ps-accent)] w-full"
                      : "w-0 bg-transparent"
                  }`}
                />
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[var(--ps-accent)]/15 text-[var(--ps-accent)] flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2
                    id="weekly-wrapped-title"
                    className="font-display text-base font-semibold text-[var(--ps-ink)] truncate"
                  >
                    Weekly Wrapped
                  </h2>
                  {isSamplePreview && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-200 font-mono text-[10px] font-semibold shrink-0">
                      Sample · DBti-4055
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-mono text-[var(--ps-muted)]">
                  {displaySummary.weekRangeLabel} · {slideIndex + 1}/{SLIDE_COUNT}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {isSamplePreview && onSwitchToLive && (
                <button
                  type="button"
                  onClick={() => {
                    vinylSfx.playSoftSwitch();
                    onSwitchToLive();
                  }}
                  className="px-2.5 py-1 rounded-full liquid-glass-control text-[11px] font-semibold text-[var(--ps-ink)]"
                >
                  My Week
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Weekly Wrapped"
                className="p-2 rounded-full liquid-glass-control text-[var(--ps-muted)] hover:text-[var(--ps-ink)]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Animated Story Slide Stage */}
        <div className="px-6 py-5 min-h-[360px] flex flex-col justify-between">
          {!isSamplePreview && displaySummary.totalSessions === 0 ? (
            <div className="my-auto py-8 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bento-lavender flex items-center justify-center">
                <Clock className="w-7 h-7" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display text-xl font-semibold text-[var(--ps-ink)]">
                  No completed blocks this week
                </h3>
                <p className="text-xs text-[var(--ps-muted)]">
                  Finish a 5-minute study block to unlock your weekly recap.
                </p>
              </div>
              {onPreviewSample && (
                <button
                  type="button"
                  onClick={() => {
                    vinylSfx.playSoftSwitch();
                    onPreviewSample();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)]"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[var(--ps-accent)]" aria-hidden="true" />
                  <span>Preview Sample (DBti-4055)</span>
                </button>
              )}
            </div>
          ) : (
            <>
              {aiError && !isSamplePreview && (
                <div className="mb-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-[var(--ps-ink)]">
                  <span className="truncate">{aiError}</span>
                  <button
                    type="button"
                    onClick={() => setRetryNonce((n) => n + 1)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full liquid-glass-control font-semibold shrink-0"
                  >
                    <RefreshCw className="w-3 h-3" aria-hidden="true" />
                    <span>Retry</span>
                  </button>
                </div>
              )}

              <AnimatePresence mode="wait">
                <motion.div
                  key={`${isSamplePreview ? "sample" : "live"}-${slideIndex}`}
                  initial={
                    prefersReducedMotion ? false : { opacity: 0, x: 18 }
                  }
                  animate={{ opacity: 1, x: 0 }}
                  exit={
                    prefersReducedMotion ? undefined : { opacity: 0, x: -18 }
                  }
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-4"
                >
                  {/* SLIDE 1: Hero & Overview */}
                  {slideIndex === 0 && (
                    <div className="space-y-4">
                      <div className="rounded-[24px] bg-[var(--ps-accent)]/10 border border-[var(--ps-accent)]/25 p-5 space-y-2">
                        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ps-accent)] font-semibold">
                          7-Day Focus Summary
                        </p>
                        {isLoadingAi ? (
                          <div className="h-7 w-4/5 rounded-lg bg-[var(--ps-ink)]/10 animate-pulse" />
                        ) : (
                          <h3 className="font-display text-2xl font-semibold text-[var(--ps-ink)] leading-snug">
                            {activeInsights?.headline ||
                              `${displaySummary.totalMinutes} focused minutes logged.`}
                          </h3>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-2.5">
                        <div className="rounded-2xl liquid-glass-subtle p-3.5">
                          <p className="text-[11px] text-[var(--ps-muted)]">
                            Focus Time
                          </p>
                          <p className="mt-1 font-display text-2xl font-semibold font-mono tabular-nums text-[var(--ps-ink)]">
                            {displaySummary.totalMinutes}m
                          </p>
                          {weekDeltaPct !== null && (
                            <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-mono text-[var(--ps-accent)] font-semibold">
                              <TrendingUp className="w-3 h-3" aria-hidden="true" />
                              {weekDeltaPct >= 0
                                ? `+${weekDeltaPct}%`
                                : `${weekDeltaPct}%`}
                            </p>
                          )}
                        </div>

                        <div className="rounded-2xl liquid-glass-subtle p-3.5">
                          <p className="text-[11px] text-[var(--ps-muted)]">
                            Sessions
                          </p>
                          <p className="mt-1 font-display text-2xl font-semibold font-mono tabular-nums text-[var(--ps-ink)]">
                            {displaySummary.totalSessions}
                          </p>
                          <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-mono text-[var(--ps-muted)]">
                            <Coins className="w-3 h-3 text-amber-600" aria-hidden="true" />
                            {displaySummary.coinsEarned}c
                          </p>
                        </div>

                        <div className="rounded-2xl liquid-glass-subtle p-3.5">
                          <p className="text-[11px] text-[var(--ps-muted)]">
                            Streak
                          </p>
                          <p className="mt-1 font-display text-2xl font-semibold font-mono tabular-nums text-[var(--ps-ink)]">
                            {displaySummary.currentStreak}d
                          </p>
                          <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-[var(--ps-muted)]">
                            <Flame className="w-3 h-3 text-amber-600" aria-hidden="true" />
                            Active
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* SLIDE 2: Course & Exam Focus */}
                  {slideIndex === 1 && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <BookOpen className="w-4 h-4 text-[var(--ps-accent)]" aria-hidden="true" />
                          <h3 className="font-display text-lg font-semibold text-[var(--ps-ink)]">
                            Course &amp; Exam Focus
                          </h3>
                        </div>
                        <span className="text-xs font-mono text-[var(--ps-muted)]">
                          {displaySummary.courses.length} tracked
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {displaySummary.courses.slice(0, 4).map((course) => {
                          const share = Math.max(
                            8,
                            Math.round(
                              (course.minutes /
                                Math.max(1, displaySummary.totalMinutes)) *
                                100,
                            ),
                          );
                          return (
                            <div
                              key={course.courseTitle}
                              className="rounded-2xl liquid-glass-subtle p-3 space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-semibold text-[var(--ps-ink)] truncate">
                                  {course.courseTitle}
                                </span>
                                <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                                  {course.daysUntilExam !== null &&
                                    course.daysUntilExam >= 0 && (
                                      <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-200 text-[10px] font-semibold">
                                        {course.daysUntilExam === 0
                                          ? "Today"
                                          : `${course.daysUntilExam}d left`}
                                      </span>
                                    )}
                                  <span className="text-[var(--ps-muted)]">
                                    {course.minutes}m · {course.sessions}x
                                  </span>
                                </div>
                              </div>
                              <div className="h-2 rounded-full bg-[var(--ps-border)] overflow-hidden">
                                <motion.div
                                  initial={
                                    prefersReducedMotion ? false : { width: 0 }
                                  }
                                  animate={{ width: `${share}%` }}
                                  transition={{ duration: 0.45, ease: "easeOut" }}
                                  className="h-full rounded-full bg-[var(--ps-accent)]"
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="rounded-2xl border border-[var(--ps-border)] bg-[var(--ps-paper-soft)]/70 p-3.5 text-xs">
                        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--ps-accent)] font-semibold mb-1">
                          Exam Focus Note
                        </p>
                        {isLoadingAi ? (
                          <div className="h-4 w-3/4 rounded bg-[var(--ps-ink)]/10 animate-pulse" />
                        ) : (
                          <p className="text-[var(--ps-ink)] leading-relaxed">
                            {activeInsights?.examStrategyTip ||
                              "Tag upcoming exam dates to track countdown priority."}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {/* SLIDE 3: 7-Day Rhythm & Co-Op */}
                  {slideIndex === 2 && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-lg font-semibold text-[var(--ps-ink)]">
                          Weekly Rhythm
                        </h3>
                        <span className="text-xs font-mono text-[var(--ps-accent)] font-semibold">
                          {displaySummary.peakWindowLabel}
                        </span>
                      </div>

                      <div className="rounded-2xl liquid-glass-subtle p-4">
                        <div className="grid grid-cols-7 gap-2 items-end h-36 pt-4">
                          {displaySummary.dailyBuckets.map((bucket) => {
                            const pct =
                              bucket.minutes > 0
                                ? Math.max(
                                    14,
                                    Math.round(
                                      (bucket.minutes / maxDailyMinutes) * 100,
                                    ),
                                  )
                                : 6;
                            return (
                              <div
                                key={bucket.dateKey}
                                className="h-full flex flex-col items-center justify-end gap-1.5"
                              >
                                <span className="text-[10px] font-mono tabular-nums text-[var(--ps-muted)]">
                                  {bucket.minutes > 0 ? `${bucket.minutes}m` : ""}
                                </span>
                                <div className="w-full flex-1 flex items-end justify-center">
                                  <motion.div
                                    initial={
                                      prefersReducedMotion ? false : { height: 0 }
                                    }
                                    animate={{ height: `${pct}%` }}
                                    transition={{
                                      duration: 0.45,
                                      ease: [0.16, 1, 0.3, 1],
                                    }}
                                    className={`w-full max-w-[30px] rounded-lg ${
                                      bucket.minutes > 0
                                        ? "bg-[var(--ps-accent)]"
                                        : "bg-[var(--ps-border)]"
                                    }`}
                                  />
                                </div>
                                <span className="text-[10px] font-mono text-[var(--ps-muted)]">
                                  {bucket.dayLabel}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="rounded-2xl liquid-glass-subtle p-3.5 flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-[var(--ps-accent)]/15 text-[var(--ps-accent)] flex items-center justify-center shrink-0">
                            <Users className="w-4 h-4" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-[11px] text-[var(--ps-muted)]">
                              Co-Op Tables
                            </p>
                            <p className="text-sm font-semibold font-mono tabular-nums text-[var(--ps-ink)]">
                              {displaySummary.coopMinutes}m ·{" "}
                              {displaySummary.coopSessions} blocks
                            </p>
                          </div>
                        </div>

                        <div className="rounded-2xl border border-[var(--ps-border)] bg-[var(--ps-paper-soft)]/70 p-3.5 text-xs">
                          {isLoadingAi ? (
                            <div className="h-8 w-full rounded bg-[var(--ps-ink)]/10 animate-pulse" />
                          ) : (
                            <p className="text-[var(--ps-ink)] leading-relaxed">
                              {activeInsights?.momentumNote ||
                                `${displaySummary.totalMinutes} minutes across 7 days.`}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* SLIDE 4: Most Spun Record */}
                  {slideIndex === 3 && (
                    <div className="space-y-4">
                      <h3 className="font-display text-lg font-semibold text-[var(--ps-ink)]">
                        Booth Soundtrack
                      </h3>

                      <div className="walnut-grain rounded-[24px] p-5 flex items-center gap-4 text-[#FCFBF8]">
                        <div className="relative w-24 h-24 shrink-0">
                          <motion.div
                            animate={
                              prefersReducedMotion ? undefined : { rotate: 360 }
                            }
                            transition={{
                              repeat: Infinity,
                              duration: 9,
                              ease: "linear",
                            }}
                            className="w-full h-full rounded-full bg-gradient-to-br from-[#1C1A18] via-[#2F2B27] to-[#111] border border-white/15 flex items-center justify-center shadow-lg"
                          >
                            {displaySummary.topAlbum?.art ? (
                              <img
                                src={displaySummary.topAlbum.art}
                                alt={displaySummary.topAlbum.title}
                                className="w-10 h-10 rounded-full object-cover border border-white/40"
                              />
                            ) : (
                              <Disc3
                                className="w-8 h-8 text-amber-300"
                                aria-hidden="true"
                              />
                            )}
                          </motion.div>
                        </div>

                        <div className="min-w-0 space-y-1">
                          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-amber-300">
                            Most Spun Record
                          </p>
                          <p className="font-display text-xl font-semibold truncate">
                            {displaySummary.topAlbum
                              ? displaySummary.topAlbum.title
                              : "Free Vinyl Deck"}
                          </p>
                          <p className="text-xs text-white/75 truncate">
                            {displaySummary.topAlbum
                              ? `${displaySummary.topAlbum.artist} · ${displaySummary.topAlbum.minutes}m (${displaySummary.topAlbum.sessions} blocks)`
                              : `${displaySummary.totalSessions} focused sessions`}
                          </p>
                        </div>
                      </div>

                      <div className="rounded-2xl border border-[var(--ps-border)] bg-[var(--ps-paper-soft)]/70 p-4 text-xs">
                        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--ps-accent)] font-semibold mb-1">
                          Soundtrack Reflection
                        </p>
                        {isLoadingAi ? (
                          <div className="h-5 w-4/5 rounded bg-[var(--ps-ink)]/10 animate-pulse" />
                        ) : (
                          <p className="text-[var(--ps-ink)] leading-relaxed">
                            {activeInsights?.soundtrackReflection ||
                              "Spin an album from your Shelf while studying to see your top rotation here."}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {/* SLIDE 5: Archetype & PNG Card Export */}
                  {slideIndex === 4 && (
                    <div className="space-y-4">
                      <div className="rounded-[24px] bg-[#1F2421] text-[#FCFBF8] p-5 space-y-3 border border-white/10">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#A7D7C5]">
                            Study Archetype
                          </span>
                          <Award
                            className="w-4 h-4 text-[#A7D7C5]"
                            aria-hidden="true"
                          />
                        </div>

                        {isLoadingAi ? (
                          <div className="space-y-2">
                            <div className="h-7 w-2/3 rounded bg-white/15 animate-pulse" />
                            <div className="h-4 w-full rounded bg-white/10 animate-pulse" />
                          </div>
                        ) : (
                          <>
                            <h3 className="font-display text-2xl font-semibold">
                              {activeInsights?.archetypeTitle ||
                                "Steady Desk Scholar"}
                            </h3>
                            <p className="text-xs text-white/80 leading-relaxed">
                              {activeInsights?.archetypeTagline ||
                                `${displaySummary.totalMinutes} minutes across ${displaySummary.totalSessions} blocks.`}
                            </p>
                          </>
                        )}
                      </div>

                      <div className="rounded-2xl liquid-glass-subtle p-4 text-xs space-y-1">
                        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--ps-accent)] font-semibold">
                          Next Week Goal
                        </p>
                        {isLoadingAi ? (
                          <div className="h-4 w-3/4 rounded bg-[var(--ps-ink)]/10 animate-pulse" />
                        ) : (
                          <p className="text-[var(--ps-ink)] font-medium">
                            {activeInsights?.nextWeekGoal ||
                              "Log 3 tagged course blocks and 1 Co-Op table next week."}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          disabled={isExporting}
                          onClick={() => void handleDownloadCard()}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold disabled:opacity-50 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {isExporting ? "Exporting…" : "Download Card (PNG)"}
                          </span>
                        </button>
                        {exportStatus && (
                          <span className="text-xs font-mono text-[var(--ps-accent)]">
                            {exportStatus}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </>
          )}

          {/* Slide Navigation Footer */}
          <div className="pt-4 mt-4 border-t border-[var(--ps-border)] flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={slideIndex === 0}
              onClick={() => {
                vinylSfx.playSoftSwitch();
                setSlideIndex((prev) => Math.max(0, prev - 1));
              }}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Prev</span>
            </button>

            <div className="flex items-center gap-1.5">
              {Array.from({ length: SLIDE_COUNT }).map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`Jump to slide ${idx + 1}`}
                  onClick={() => setSlideIndex(idx)}
                  className={`h-2 rounded-full transition-all ${
                    idx === slideIndex
                      ? "w-5 bg-[var(--ps-accent)]"
                      : "w-2 bg-[var(--ps-border)]"
                  }`}
                />
              ))}
            </div>

            {slideIndex < SLIDE_COUNT - 1 ? (
              <button
                type="button"
                onClick={() => {
                  vinylSfx.playSoftSwitch();
                  setSlideIndex((prev) => Math.min(SLIDE_COUNT - 1, prev + 1));
                }}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold transition-colors"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)]"
              >
                Done
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
