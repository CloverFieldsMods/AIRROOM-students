import React, { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, Check, Copy, Link2, Radio, Users, X } from "lucide-react";

interface PublicBoothModalProps {
  open: boolean;
  tunedRoomId?: string | null;
  liveRoomId?: string | null;
  portableTrackCount?: number;
  coopDisplayName: string;
  activeCourseTitle?: string | null;
  onChangeCoopDisplayName?: (name: string) => void;
  onJoinRoom?: (roomId: string) => void;
  onLeaveRoom?: () => void;
  onOpenHostShare?: () => void;
  onClose: () => void;
}

export default function PublicBoothModal({
  open,
  tunedRoomId = null,
  liveRoomId = null,
  portableTrackCount = 0,
  coopDisplayName,
  activeCourseTitle = null,
  onChangeCoopDisplayName,
  onJoinRoom,
  onLeaveRoom,
  onOpenHostShare,
  onClose,
}: PublicBoothModalProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [tableCodeInput, setTableCodeInput] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setCopiedCode(false);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const parseCodeOrUrl = (raw: string): string => {
    const trimmed = raw.trim();
    if (!trimmed) return "";
    try {
      if (/^https?:\/\//i.test(trimmed)) {
        const url = new URL(trimmed);
        const param = url.searchParams.get("room");
        if (param) return param.trim().toUpperCase();
      }
    } catch {
      // Treat as raw code
    }
    return trimmed.replace(/[^a-zA-Z0-9_-]/g, "").toUpperCase();
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = parseCodeOrUrl(tableCodeInput);
    if (normalized.length < 4) {
      setErrorMsg("Enter a valid 6-character table code or invite link.");
      return;
    }
    setErrorMsg(null);
    onJoinRoom?.(normalized);
    onClose();
  };

  const activeCode = liveRoomId || tunedRoomId;

  const handleCopyCode = async () => {
    if (!activeCode) return;
    try {
      await navigator.clipboard?.writeText(activeCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="coop-tables-backdrop"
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
            aria-labelledby="coop-tables-title"
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md liquid-glass-surface rounded-[28px] shadow-2xl overflow-hidden flex flex-col text-[var(--ps-ink)]"
          >
            <div className="px-6 py-4 border-b border-[var(--ps-border)] flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-2xl bento-mint flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="coop-tables-title"
                    className="font-display text-base sm:text-lg font-semibold truncate"
                  >
                    Co-Op Study Tables
                  </h2>
                  <p className="text-xs text-[var(--ps-muted)] truncate">
                    Invite-only · Synced deck &amp; timer
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close Co-Op Study Tables"
                className="w-8 h-8 rounded-full liquid-glass-control flex items-center justify-center text-[var(--ps-muted)] hover:text-[var(--ps-ink)] shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {/* Active Table Banner if Joined or Hosting */}
              {activeCode && (
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      {liveRoomId ? "Hosting Co-Op Table" : "Seated at Co-Op Table"}
                    </p>
                    <p className="font-mono text-lg font-bold tracking-wider text-[var(--ps-ink)]">
                      {activeCode}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopyCode()}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)]"
                    >
                      {copiedCode ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{copiedCode ? "Copied" : "Code"}</span>
                    </button>
                    {onLeaveRoom && (
                      <button
                        type="button"
                        onClick={() => {
                          onLeaveRoom();
                          onClose();
                        }}
                        className="px-3 py-1.5 rounded-full liquid-glass-control text-xs font-medium text-red-600 dark:text-red-400"
                      >
                        Leave
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Desk Name & Course Badge */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="coop-desk-label"
                    className="block text-[11px] font-medium text-[var(--ps-muted)] mb-1"
                  >
                    Your Desk Name
                  </label>
                  <input
                    id="coop-desk-label"
                    type="text"
                    maxLength={24}
                    value={coopDisplayName}
                    onChange={(e) => onChangeCoopDisplayName?.(e.target.value)}
                    placeholder="Student"
                    className="w-full rounded-xl liquid-glass-subtle px-3 py-2 text-xs text-[var(--ps-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                  />
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-[var(--ps-muted)] mb-1">
                    Active Course
                  </span>
                  <div className="rounded-xl liquid-glass-subtle px-3 py-2 text-xs font-medium text-[var(--ps-ink)] truncate">
                    {activeCourseTitle || "General Study"}
                  </div>
                </div>
              </div>

              {/* Join by Invite Code or Link */}
              <form onSubmit={handleJoinSubmit} className="space-y-2.5">
                <label
                  htmlFor="coop-table-code-input"
                  className="block text-xs font-semibold text-[var(--ps-ink)]"
                >
                  Join with Table Code or Link
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Link2
                      className="w-3.5 h-3.5 text-[var(--ps-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="coop-table-code-input"
                      type="text"
                      value={tableCodeInput}
                      onChange={(e) => {
                        setTableCodeInput(e.target.value);
                        setErrorMsg(null);
                      }}
                      placeholder="e.g. K7M4P2 or invite URL"
                      className="w-full rounded-full liquid-glass-subtle pl-8 pr-3 py-2 text-xs font-mono text-[var(--ps-ink)] placeholder:font-sans placeholder:text-[var(--ps-muted)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!tableCodeInput.trim()}
                    className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold disabled:opacity-40 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <span>Join</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
                {errorMsg && (
                  <p role="alert" className="text-[11px] text-red-600 dark:text-red-400">
                    {errorMsg}
                  </p>
                )}
              </form>

              {/* Host Your Own Table */}
              <div className="pt-3 border-t border-[var(--ps-border)] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--ps-ink)]">
                    Host a Table
                  </p>
                  <p className="text-[11px] text-[var(--ps-muted)] truncate">
                    +25% Co-Op coins when studying together
                  </p>
                </div>

                <button
                  type="button"
                  disabled={!onOpenHostShare || portableTrackCount === 0}
                  onClick={() => {
                    onClose();
                    onOpenHostShare?.();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <Radio className="w-3.5 h-3.5 text-[var(--ps-accent)]" aria-hidden="true" />
                  <span>{liveRoomId ? "Invite Peers" : "Open Table"}</span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
