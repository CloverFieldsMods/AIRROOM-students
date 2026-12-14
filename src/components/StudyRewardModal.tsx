import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Check,
  CheckCircle2,
  Coffee,
  Coins,
  Flame,
  Gift,
  ShoppingBag,
  Sparkles,
  Stamp,
  Users,
  X,
} from "lucide-react";

interface AnimatedCoinNumberProps {
  value: number;
  startFrom?: number;
  durationMs?: number;
  reducedMotion?: boolean;
  className?: string;
  prefix?: string;
}

export function AnimatedCoinNumber({
  value,
  startFrom,
  durationMs = 900,
  reducedMotion = false,
  className = "",
  prefix = "",
}: AnimatedCoinNumberProps) {
  const [displayValue, setDisplayValue] = useState<number>(
    typeof startFrom === "number" ? startFrom : value,
  );
  const currentRef = useRef<number>(
    typeof startFrom === "number" ? startFrom : value,
  );

  useEffect(() => {
    const from =
      typeof startFrom === "number" && currentRef.current === startFrom
        ? startFrom
        : currentRef.current;
    const to = value;

    if (reducedMotion || from === to || durationMs <= 0) {
      currentRef.current = to;
      setDisplayValue(to);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(from + (to - from) * eased);
      currentRef.current = next;
      setDisplayValue(next);
      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        currentRef.current = to;
        setDisplayValue(to);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [value, startFrom, durationMs, reducedMotion]);

  return (
    <span className={`font-mono tabular-nums ${className}`}>
      {prefix}
      {displayValue.toLocaleString()}
    </span>
  );
}

export interface StudyRewardPopupData {
  earnedCoins: number;
  coopBonusCoins?: number;
  previousBalance: number;
  newBalance: number;
  durationMinutes: number;
  streakDays: number;
  hasNewMilestone: boolean;
  breakRitualArmed?: boolean;
  courseTitle?: string | null;
  examDateIso?: string | null;
  stampTargetAlbum?: {
    id: string;
    title: string;
    artist: string;
  } | null;
}

interface StudyRewardModalProps {
  reward: StudyRewardPopupData | null;
  isSignedIn: boolean;
  prefersReducedMotion: boolean;
  onStampAlbumMilestone?: (reward: StudyRewardPopupData) => Promise<boolean>;
  onStartBreakRitual?: () => void;
  onOpenShop: () => void;
  onOpenStreaks: () => void;
  onClose: () => void;
}

const SPARKLE_OFFSETS = [
  { x: -64, y: -38, delay: 0.08 },
  { x: 66, y: -34, delay: 0.14 },
  { x: -78, y: 18, delay: 0.2 },
  { x: 74, y: 22, delay: 0.12 },
  { x: -34, y: -62, delay: 0.18 },
  { x: 38, y: -60, delay: 0.24 },
];

export default function StudyRewardModal({
  reward,
  isSignedIn,
  prefersReducedMotion,
  onStampAlbumMilestone,
  onStartBreakRitual,
  onOpenShop,
  onOpenStreaks,
  onClose,
}: StudyRewardModalProps) {
  const [stampState, setStampState] = useState<"idle" | "saving" | "stamped">("idle");

  useEffect(() => {
    setStampState("idle");
  }, [reward]);

  useEffect(() => {
    if (!reward) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [reward, onClose]);

  const handleConfirmStamp = async () => {
    if (!reward || !onStampAlbumMilestone || stampState !== "idle") return;
    setStampState("saving");
    const ok = await onStampAlbumMilestone(reward);
    setStampState(ok ? "stamped" : "idle");
  };

  return (
    <AnimatePresence>
      {reward && (
        <motion.div
          key="study-reward-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="study-reward-title"
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            key="study-reward-card"
            initial={
              prefersReducedMotion
                ? false
                : { opacity: 0, scale: 0.9, y: 16 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.94, y: 10 }
            }
            transition={{ type: "spring", stiffness: 320, damping: 24 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[28px] liquid-glass-surface p-6 sm:p-7 shadow-2xl space-y-5 relative overflow-hidden"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close coin reward summary"
              className="absolute top-4 right-4 w-8 h-8 rounded-full liquid-glass-control flex items-center justify-center text-[var(--ps-muted)] hover:text-[var(--ps-ink)] transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>

            {/* Animated Coin Medallion & Sparkles */}
            <div className="pt-2 flex flex-col items-center text-center">
              <div className="relative flex items-center justify-center">
                {!prefersReducedMotion &&
                  SPARKLE_OFFSETS.map((sp, idx) => (
                    <motion.span
                      key={idx}
                      initial={{ opacity: 0, scale: 0.3, x: 0, y: 0 }}
                      animate={{
                        opacity: [0, 1, 0],
                        scale: [0.4, 1.15, 0.7],
                        x: sp.x,
                        y: sp.y,
                      }}
                      transition={{
                        duration: 1.05,
                        delay: sp.delay,
                        ease: "easeOut",
                      }}
                      className="pointer-events-none absolute text-amber-500"
                      aria-hidden="true"
                    >
                      <Sparkles className="w-4 h-4" />
                    </motion.span>
                  ))}

                <motion.div
                  initial={
                    prefersReducedMotion
                      ? false
                      : { scale: 0.5, rotate: -18 }
                  }
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{
                    type: "spring",
                    stiffness: 280,
                    damping: 16,
                    delay: 0.05,
                  }}
                  className="w-20 h-20 rounded-full bg-gradient-to-br from-amber-300 via-amber-400 to-amber-500 text-[#171920] shadow-lg ring-4 ring-amber-400/25 flex items-center justify-center"
                >
                  <Coins className="w-9 h-9" aria-hidden="true" />
                </motion.div>
              </div>

              <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>
                  Focus Complete · {reward.durationMinutes}m
                  {reward.courseTitle ? ` · ${reward.courseTitle}` : ""}
                </span>
              </div>

              <h2
                id="study-reward-title"
                className="mt-1 font-display text-2xl font-bold tracking-tight text-[var(--ps-ink)]"
              >
                Study Coins Earned!
              </h2>

              <motion.div
                initial={
                  prefersReducedMotion ? false : { opacity: 0, y: 6, scale: 0.9 }
                }
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.28, delay: 0.12 }}
                className="mt-3 inline-flex items-center gap-2 px-5 py-2 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300"
              >
                <Coins className="w-5 h-5 shrink-0" aria-hidden="true" />
                <AnimatedCoinNumber
                  value={reward.earnedCoins}
                  startFrom={0}
                  durationMs={850}
                  reducedMotion={prefersReducedMotion}
                  prefix="+"
                  className="text-2xl font-bold"
                />
                <span className="text-xs font-semibold uppercase tracking-wide opacity-85">
                  coins
                </span>
              </motion.div>

              {(reward.coopBonusCoins ?? 0) > 0 && (
                <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                  <Users className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Includes +{reward.coopBonusCoins}c Co-Op Table Bonus</span>
                </p>
              )}
            </div>

            {/* Ask before stamping milestone onto Vinyl Back Sleeve */}
            {reward.stampTargetAlbum && onStampAlbumMilestone && (
              <div className="rounded-2xl border border-[var(--ps-border)] bg-[var(--ps-ink)]/[0.03] p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--ps-ink)] truncate">
                    Stamp {reward.durationMinutes}m
                    {reward.courseTitle ? ` · ${reward.courseTitle}` : ""} onto sleeve?
                  </p>
                  <p className="text-[11px] text-[var(--ps-muted)] truncate">
                    Back jacket of {reward.stampTargetAlbum.title}
                  </p>
                </div>

                {stampState === "stamped" ? (
                  <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold shrink-0">
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Stamped</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={stampState === "saving"}
                    onClick={() => void handleConfirmStamp()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full liquid-glass-control text-[11px] font-semibold text-[var(--ps-ink)] hover:border-[var(--ps-accent)] shrink-0 transition-colors"
                  >
                    <Stamp className="w-3.5 h-3.5 text-[var(--ps-accent)]" aria-hidden="true" />
                    <span>{stampState === "saving" ? "Stamping…" : "Stamp Sleeve"}</span>
                  </button>
                )}
              </div>
            )}

            {/* Animated Balance Counter Card */}
            <div className="rounded-2xl liquid-glass-subtle p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-[var(--ps-muted)]">
                  Balance
                </span>
                <span className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-300 font-semibold">
                  +{reward.earnedCoins.toLocaleString()}c
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-3">
                <div className="flex items-center gap-2 text-[var(--ps-ink)]">
                  <Coins
                    className="w-4 h-4 text-amber-500 shrink-0"
                    aria-hidden="true"
                  />
                  <AnimatedCoinNumber
                    value={reward.newBalance}
                    startFrom={reward.previousBalance}
                    durationMs={1100}
                    reducedMotion={prefersReducedMotion}
                    className="font-display text-2xl font-bold"
                  />
                  <span className="text-xs text-[var(--ps-muted)]">coins</span>
                </div>

                <span className="text-[11px] font-mono tabular-nums text-[var(--ps-muted)]">
                  was {reward.previousBalance.toLocaleString()}
                </span>
              </div>

              <div className="pt-2 border-t border-[var(--ps-border)] flex items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ps-ink)]">
                  <Flame className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                  <span>{reward.streakDays}d streak</span>
                </span>
                <span className="text-[var(--ps-muted)]">
                  {isSignedIn ? "Synced" : "Saved locally"}
                </span>
              </div>
            </div>

            {/* Actions */}
            <div className="space-y-2.5">
              {reward.breakRitualArmed && onStartBreakRitual && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onStartBreakRitual();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold shadow-sm transition-colors whitespace-nowrap"
                >
                  <Coffee className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Start 5m Break Ritual</span>
                </button>
              )}

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                {reward.hasNewMilestone ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenStreaks();
                    }}
                    className={
                      reward.breakRitualArmed && onStartBreakRitual
                        ? "flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] whitespace-nowrap"
                        : "flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold shadow-sm transition-colors whitespace-nowrap"
                    }
                  >
                    <Gift className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Claim Milestone</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenShop();
                    }}
                    className={
                      reward.breakRitualArmed && onStartBreakRitual
                        ? "flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] whitespace-nowrap"
                        : "flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold shadow-sm transition-colors whitespace-nowrap"
                    }
                  >
                    <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Store</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] whitespace-nowrap"
                >
                  <span>Done</span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
