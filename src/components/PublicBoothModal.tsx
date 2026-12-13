import React, { useEffect } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Globe2, Lock, Radio, ShieldCheck, Users, X } from "lucide-react";
import type { PublicRoomSummary } from "../types";

interface PublicBoothModalProps {
  open: boolean;
  rooms?: PublicRoomSummary[];
  isLoading?: boolean;
  tunedRoomId?: string | null;
  liveRoomId?: string | null;
  portableTrackCount?: number;
  onRefresh?: () => void;
  onJoinRoom?: (roomId: string) => void;
  onOpenHostShare?: () => void;
  onClose: () => void;
}

export default function PublicBoothModal({
  open,
  onClose,
}: PublicBoothModalProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="public-booth-backdrop"
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/45 backdrop-blur-md overflow-y-auto"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="public-booth-title"
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg liquid-glass-surface rounded-[28px] shadow-2xl overflow-hidden flex flex-col text-[var(--ps-ink)]"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-[var(--ps-border)] flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-2xl bento-lavender flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="public-booth-title"
                    className="font-display text-base sm:text-lg font-semibold truncate"
                  >
                    Public Study Booths
                  </h2>
                  <p className="text-xs text-[var(--ps-muted)] truncate">
                    Shared campus rooms · Coming soon
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close Public Booth screen"
                className="w-8 h-8 rounded-full liquid-glass-control flex items-center justify-center text-[var(--ps-muted)] hover:text-[var(--ps-ink)] shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Locked Coming Soon Body */}
            <div className="p-6 sm:p-7 space-y-5">
              <div className="rounded-[22px] liquid-glass-subtle p-6 text-center space-y-3">
                <div className="relative w-14 h-14 mx-auto rounded-2xl obsidian-dock text-white flex items-center justify-center shadow-sm">
                  <Globe2 className="w-6 h-6 opacity-85" aria-hidden="true" />
                  <span className="absolute -bottom-1.5 -right-1.5 w-6 h-6 rounded-full bg-[var(--ps-accent)] border-2 border-white flex items-center justify-center text-white">
                    <Lock className="w-3 h-3" aria-hidden="true" />
                  </span>
                </div>

                <p className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--ps-muted)]">
                  Locked · Coming Soon
                </p>

                <h3 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[var(--ps-ink)] [text-wrap:balance]">
                  Shared campus listening rooms are on the way.
                </h3>

                <p className="text-xs sm:text-sm text-[var(--ps-muted)] leading-relaxed max-w-md mx-auto">
                  Public Booths are currently locked while we finalize calm, focus-safe campus study rooms. Your solo Study Booth, Pomodoro timer, and coins work seamlessly right now.
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--ps-border)] divide-y divide-[var(--ps-border)]">
                <div className="px-4 py-3 flex items-center gap-3 text-xs">
                  <Users className="w-4 h-4 text-[var(--ps-accent)] shrink-0" aria-hidden="true" />
                  <span className="text-[var(--ps-ink)] font-medium">
                    Synchronized campus study blocks with shared focus timers
                  </span>
                </div>
                <div className="px-4 py-3 flex items-center gap-3 text-xs">
                  <Radio className="w-4 h-4 text-[var(--ps-accent)] shrink-0" aria-hidden="true" />
                  <span className="text-[var(--ps-ink)] font-medium">
                    Live full-song playback &amp; song requests for the room
                  </span>
                </div>
                <div className="px-4 py-3 flex items-center gap-3 text-xs">
                  <ShieldCheck className="w-4 h-4 text-[var(--ps-accent)] shrink-0" aria-hidden="true" />
                  <span className="text-[var(--ps-ink)] font-medium">
                    Distraction-free by design — zero live chat clutter
                  </span>
                </div>
              </div>

              <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-[11px] text-[var(--ps-muted)]">
                  Want to listen with a friend today? Use private invite links inside Study Booth.
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                >
                  Back to Study Booth
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
