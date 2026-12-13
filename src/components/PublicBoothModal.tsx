import React, { useEffect } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Disc3, Globe2, Headphones, Radio, RefreshCw, Sparkles, Users, X } from "lucide-react";
import { vinylSfx } from "../lib/sfx";
import type { PublicRoomSummary } from "../types";

interface PublicBoothModalProps {
  open: boolean;
  rooms: PublicRoomSummary[];
  isLoading: boolean;
  tunedRoomId: string | null;
  liveRoomId: string | null;
  portableTrackCount: number;
  onRefresh: () => void;
  onJoinRoom: (roomId: string) => void;
  onOpenHostShare: () => void;
  onClose: () => void;
}

export default function PublicBoothModal({
  open,
  rooms,
  isLoading,
  tunedRoomId,
  liveRoomId,
  portableTrackCount,
  onRefresh,
  onJoinRoom,
  onOpenHostShare,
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

  const commonsRoom = rooms.find((r) => r.isServerManaged) ?? null;
  const studentRooms = rooms.filter((r) => !r.isServerManaged);

  const formatAttendance = (count: number) =>
    count === 0
      ? "Open booth · Be the first to tune in"
      : count === 1
        ? "Today: 1 listener tuned in"
        : `Today: ${count} listeners tuned in`;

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
            className="w-full max-w-2xl liquid-glass-surface rounded-[28px] shadow-2xl overflow-hidden flex flex-col max-h-[88vh] text-[var(--ps-ink)]"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-[var(--ps-border)] flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-2xl bento-mint flex items-center justify-center shrink-0">
                  <Globe2 className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="public-booth-title"
                    className="font-display text-base sm:text-lg font-semibold truncate"
                  >
                    Public Listening Booth
                  </h2>
                  <p className="text-xs text-[var(--ps-muted)] truncate">
                    Tune into shared campus study airwaves with real live attendance &amp; host liner notes
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    vinylSfx.playSoftSwitch();
                    onRefresh();
                  }}
                  disabled={isLoading}
                  aria-label="Refresh public listening rooms"
                  className="w-8 h-8 rounded-full liquid-glass-control flex items-center justify-center text-[var(--ps-muted)] hover:text-[var(--ps-ink)] disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close public listening booth directory"
                  className="w-8 h-8 rounded-full liquid-glass-control flex items-center justify-center text-[var(--ps-muted)] hover:text-[var(--ps-ink)]"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="p-6 space-y-5 overflow-y-auto">
              {/* Featured Canonical Commons Booth */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ps-muted)]">
                    Always-Open Shared Booth · Ages 18–26
                  </span>
                  {commonsRoom && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      {formatAttendance(commonsRoom.listenerCount)}
                    </span>
                  )}
                </div>

                {commonsRoom ? (
                  <div className="rounded-[24px] obsidian-dock p-5 text-white border border-white/10 shadow-lg space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-14 h-14 rounded-2xl overflow-hidden bg-white/10 shrink-0 flex items-center justify-center border border-white/15">
                          {commonsRoom.currentTrack?.art ? (
                            <img
                              src={commonsRoom.currentTrack.art}
                              alt={commonsRoom.currentTrack.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Disc3 className="w-6 h-6 text-white/70" aria-hidden="true" />
                          )}
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <h3 className="font-display text-base font-semibold truncate text-white">
                              {commonsRoom.showName}
                            </h3>
                          </div>
                          <p className="text-xs text-white/70 truncate">
                            Hosts: {commonsRoom.hostLabel} · {commonsRoom.vibeTag || "Late-Night Study"}
                          </p>
                          {commonsRoom.currentTrack && (
                            <p className="text-xs text-emerald-300 font-medium truncate">
                              Now spinning: {commonsRoom.currentTrack.title} — {commonsRoom.currentTrack.artist}
                            </p>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          vinylSfx.playSoftSwitch();
                          onJoinRoom(commonsRoom.roomId);
                        }}
                        disabled={tunedRoomId === commonsRoom.roomId}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-white text-[#111318] hover:bg-white/90 text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-60 transition"
                      >
                        <Headphones className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {tunedRoomId === commonsRoom.roomId ? "Tuned In Now" : "Tune In Together"}
                        </span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10 text-[11px] text-white/70">
                      <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                        <Users className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                        {commonsRoom.listenerCount} live {commonsRoom.listenerCount === 1 ? "student" : "students"} · {commonsRoom.checkInCount} study check-ins
                      </span>
                      <span>Hosts call out live listener count every break</span>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-[24px] liquid-glass-subtle p-5 text-center space-y-2">
                    <p className="text-sm font-medium">
                      {isLoading
                        ? "Tuning up Campus Commons airwaves…"
                        : "Campus Commons is warming up its crate."}
                    </p>
                    <p className="text-xs text-[var(--ps-muted)]">
                      Tap refresh in a moment to join the live study rotation.
                    </p>
                  </div>
                )}
              </div>

              {/* Student-Hosted Live Public Booths */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ps-muted)]">
                    Student-Hosted Public Rooms ({studentRooms.length})
                  </span>
                </div>

                {studentRooms.length > 0 ? (
                  <div className="space-y-2.5">
                    {studentRooms.map((room) => {
                      const isCurrentHost = liveRoomId === room.roomId;
                      const isJoined = tunedRoomId === room.roomId;
                      return (
                        <div
                          key={room.roomId}
                          className="rounded-2xl liquid-glass-subtle p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-11 rounded-xl overflow-hidden bg-[var(--ps-ink)]/[0.06] shrink-0 flex items-center justify-center">
                              {room.currentTrack?.art ? (
                                <img
                                  src={room.currentTrack.art}
                                  alt={room.currentTrack.title}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Disc3 className="w-5 h-5 text-[var(--ps-muted)]" aria-hidden="true" />
                              )}
                            </div>
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-2 min-w-0">
                                <p className="text-sm font-semibold truncate">{room.showName}</p>
                                <span className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-emerald-600 dark:text-emerald-400 shrink-0">
                                  <Users className="w-3 h-3" aria-hidden="true" />
                                  {room.listenerCount}
                                </span>
                              </div>
                              <p className="text-xs text-[var(--ps-muted)] truncate">
                                {room.hostLabel}
                                {room.vibeTag ? ` · ${room.vibeTag}` : ""}
                              </p>
                              {room.currentTrack && (
                                <p className="text-[11px] text-[var(--ps-muted)] truncate">
                                  Spinning: {room.currentTrack.title} — {room.currentTrack.artist}
                                </p>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={isCurrentHost || isJoined}
                            onClick={() => {
                              vinylSfx.playSoftSwitch();
                              onJoinRoom(room.roomId);
                            }}
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-55"
                          >
                            <Headphones className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {isCurrentHost
                                ? "Hosting Live"
                                : isJoined
                                  ? "Tuned In"
                                  : "Join Booth"}
                            </span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-2xl liquid-glass-subtle p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[var(--ps-accent)]" aria-hidden="true" />
                        No student-hosted rooms open right now
                      </p>
                      <p className="text-xs text-[var(--ps-muted)]">
                        Tune into Campus Commons above or broadcast your own study queue publicly.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-[var(--ps-border)] flex flex-wrap items-center justify-between gap-3 shrink-0">
              <p className="text-xs text-[var(--ps-muted)]">
                Real-time WebSocket rooms · Zero bots or simulated attendance
              </p>
              <button
                type="button"
                disabled={portableTrackCount === 0}
                onClick={() => {
                  vinylSfx.playSoftSwitch();
                  onClose();
                  onOpenHostShare();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full liquid-glass-control text-xs font-semibold hover:opacity-90 whitespace-nowrap shrink-0 disabled:opacity-45"
              >
                <Radio className="w-3.5 h-3.5 text-[var(--ps-accent)]" aria-hidden="true" />
                <span>
                  {liveRoomId
                    ? "Manage My Live Room"
                    : portableTrackCount > 0
                      ? "Broadcast My Booth Publicly"
                      : "Load Tracks to Broadcast"}
                </span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
