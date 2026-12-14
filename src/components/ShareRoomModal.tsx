import React, { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, Copy, Link2, Radio, Users, X } from "lucide-react";
import { vinylSfx } from "../lib/sfx";

interface ShareRoomModalProps {
  open: boolean;
  showName: string;
  portableTrackCount: number;
  liveRoomId: string | null;
  liveListenerCount: number;
  isCreatingRoom: boolean;
  onStartLiveRoom: (options?: { isPublic?: boolean; vibeTag?: string }) => Promise<string | null>;
  onStopLiveRoom: () => void;
  onCreateSnapshotLink: () => Promise<string>;
  onClose: () => void;
}

export default function ShareRoomModal({
  open,
  showName,
  portableTrackCount,
  liveRoomId,
  liveListenerCount,
  isCreatingRoom,
  onStartLiveRoom,
  onStopLiveRoom,
  onCreateSnapshotLink,
  onClose,
}: ShareRoomModalProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [activeTab, setActiveTab] = useState<"live" | "snapshot">("live");
  const [snapshotUrl, setSnapshotUrl] = useState<string | null>(null);
  const [isGeneratingSnapshot, setIsGeneratingSnapshot] = useState(false);
  const [copiedTarget, setCopiedTarget] = useState<"live" | "code" | "snapshot" | null>(
    null,
  );
  const [vibeTag, setVibeTag] = useState("");

  const liveRoomUrl =
    liveRoomId && typeof window !== "undefined"
      ? `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(liveRoomId)}`
      : null;

  useEffect(() => {
    if (open) {
      setCopiedTarget(null);
      setSnapshotUrl(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const copyText = async (
    value: string,
    target: "live" | "code" | "snapshot",
  ) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const area = document.createElement("textarea");
        area.value = value;
        area.setAttribute("readonly", "true");
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        document.execCommand("copy");
        area.remove();
      }
      setCopiedTarget(target);
      window.setTimeout(() => {
        setCopiedTarget((prev) => (prev === target ? null : prev));
      }, 2200);
    } catch {
      try {
        const area = document.createElement("textarea");
        area.value = value;
        area.setAttribute("readonly", "true");
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        document.execCommand("copy");
        area.remove();
        setCopiedTarget(target);
        window.setTimeout(() => {
          setCopiedTarget((prev) => (prev === target ? null : prev));
        }, 2200);
      } catch {
        // Clipboard blocked
      }
    }
  };

  const handleStartAndCopyRoom = async () => {
    vinylSfx.playSoftSwitch();
    if (liveRoomUrl) {
      await copyText(liveRoomUrl, "live");
      return;
    }
    const id = await onStartLiveRoom({
      isPublic: false,
      vibeTag: vibeTag.trim() || undefined,
    });
    if (id && typeof window !== "undefined") {
      const url = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(id)}`;
      await copyText(url, "live");
    }
  };

  const handleGenerateSnapshot = async () => {
    vinylSfx.playSoftSwitch();
    setIsGeneratingSnapshot(true);
    try {
      const url = await onCreateSnapshotLink();
      setSnapshotUrl(url);
      await copyText(url, "snapshot");
    } finally {
      setIsGeneratingSnapshot(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="share-room-backdrop"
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
            aria-labelledby="share-room-title"
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg liquid-glass-surface rounded-[28px] shadow-2xl overflow-hidden flex flex-col text-[var(--ps-ink)]"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-[var(--ps-border)] flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-2xl bento-mint flex items-center justify-center shrink-0">
                  <Radio className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="share-room-title"
                    className="font-display text-base sm:text-lg font-semibold truncate"
                  >
                    Co-Op Study Table
                  </h2>
                  <p className="text-xs text-[var(--ps-muted)] truncate">
                    {showName} · {portableTrackCount} tracks
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close share modal"
                className="w-8 h-8 rounded-full liquid-glass-control flex items-center justify-center text-[var(--ps-muted)] hover:text-[var(--ps-ink)] shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="flex items-center gap-1 p-1 rounded-full obsidian-dock self-start">
                <button
                  type="button"
                  onClick={() => {
                    vinylSfx.playSoftSwitch();
                    setActiveTab("live");
                  }}
                  className={
                    activeTab === "live"
                      ? "px-3.5 py-1.5 rounded-full bg-white text-[#171920] text-xs font-semibold whitespace-nowrap shrink-0"
                      : "px-3.5 py-1.5 rounded-full text-xs font-medium text-white/75 hover:text-white whitespace-nowrap shrink-0"
                  }
                >
                  Co-Op Table
                </button>
                <button
                  type="button"
                  onClick={() => {
                    vinylSfx.playSoftSwitch();
                    setActiveTab("snapshot");
                  }}
                  className={
                    activeTab === "snapshot"
                      ? "px-3.5 py-1.5 rounded-full bg-white text-[#171920] text-xs font-semibold whitespace-nowrap shrink-0"
                      : "px-3.5 py-1.5 rounded-full text-xs font-medium text-white/75 hover:text-white whitespace-nowrap shrink-0"
                  }
                >
                  Deck Snapshot
                </button>
              </div>

              {activeTab === "live" ? (
                <div className="rounded-2xl liquid-glass-subtle p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold">Invite-Only Co-Op Desk</p>
                    {liveRoomId ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                        <Users className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{liveListenerCount} at table</span>
                      </span>
                    ) : (
                      <span className="text-[11px] font-mono text-[var(--ps-accent)] font-semibold">
                        +25% Co-Op Bonus
                      </span>
                    )}
                  </div>

                  {!liveRoomId && (
                    <div>
                      <label
                        htmlFor="coop-table-topic-input"
                        className="block text-[11px] font-medium text-[var(--ps-muted)] mb-1"
                      >
                        Table Focus Note (optional)
                      </label>
                      <input
                        id="coop-table-topic-input"
                        type="text"
                        maxLength={48}
                        value={vibeTag}
                        onChange={(e) => setVibeTag(e.target.value)}
                        placeholder="e.g. Organic Chem · Quiet Synth"
                        className="w-full rounded-xl bg-white dark:bg-white/5 border border-[var(--ps-border)] px-3 py-2 text-xs text-[var(--ps-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--ps-accent)]/40"
                      />
                    </div>
                  )}

                  {liveRoomId && (
                    <div className="space-y-2">
                      <div className="rounded-xl bg-[var(--ps-ink)]/[0.05] px-3.5 py-2.5 flex items-center justify-between gap-2">
                        <div>
                          <span className="block text-[10px] font-mono uppercase tracking-wider text-[var(--ps-muted)]">
                            Table Code
                          </span>
                          <span className="font-mono text-lg font-bold tracking-widest text-[var(--ps-ink)]">
                            {liveRoomId}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void copyText(liveRoomId, "code")}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)]"
                        >
                          {copiedTarget === "code" ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>{copiedTarget === "code" ? "Copied" : "Copy Code"}</span>
                        </button>
                      </div>

                      {liveRoomUrl && (
                        <div className="flex items-center gap-2 rounded-xl bg-[var(--ps-ink)]/[0.04] px-3 py-2">
                          <input
                            type="text"
                            readOnly
                            value={liveRoomUrl}
                            aria-label="Co-Op study table URL"
                            className="flex-1 min-w-0 bg-transparent text-xs font-mono text-[var(--ps-ink)] focus:outline-none"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {liveRoomId ? (
                      <>
                        <button
                          type="button"
                          onClick={onStopLiveRoom}
                          className="px-3.5 py-2 rounded-full liquid-glass-control text-xs font-medium text-red-600 dark:text-red-400 whitespace-nowrap shrink-0"
                        >
                          Close Table
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleStartAndCopyRoom()}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold whitespace-nowrap shrink-0"
                        >
                          {copiedTarget === "live" ? (
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>{copiedTarget === "live" ? "Link Copied" : "Copy Invite Link"}</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={isCreatingRoom || portableTrackCount === 0}
                        onClick={() => void handleStartAndCopyRoom()}
                        className="ml-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-45"
                      >
                        <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {isCreatingRoom
                            ? "Opening…"
                            : "Open Co-Op Table & Copy Link"}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl liquid-glass-subtle p-4 space-y-3">
                  <p className="text-sm font-semibold">Saved Deck Snapshot</p>

                  {snapshotUrl && (
                    <div className="flex items-center gap-2 rounded-xl bg-[var(--ps-ink)]/[0.04] px-3 py-2">
                      <input
                        type="text"
                        readOnly
                        value={snapshotUrl}
                        aria-label="Station snapshot URL"
                        className="flex-1 min-w-0 bg-transparent text-xs font-mono text-[var(--ps-ink)] focus:outline-none"
                      />
                    </div>
                  )}

                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      disabled={isGeneratingSnapshot || portableTrackCount === 0}
                      onClick={() => void handleGenerateSnapshot()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-45"
                    >
                      {copiedTarget === "snapshot" ? (
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {isGeneratingSnapshot
                          ? "Creating…"
                          : copiedTarget === "snapshot"
                            ? "Copied"
                            : "Copy Snapshot Link"}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
