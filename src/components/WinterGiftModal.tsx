import React, { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Disc3, Play, Snowflake, Sparkles, X } from "lucide-react";
import {
  WINTER_GIFT_DISC_IMAGE,
  WINTER_GIFT_JACKET_IMG_STYLE,
  WINTER_GIFT_SLEEVE_IMAGE,
} from "../lib/winterGift";
import type { CollectedAlbum } from "../types";

interface WinterGiftModalProps {
  album: CollectedAlbum | null;
  prefersReducedMotion: boolean;
  onSpinInBooth: (album: CollectedAlbum) => void;
  onViewShelf: () => void;
  onClose: () => void;
}

export default function WinterGiftModal({
  album,
  prefersReducedMotion,
  onSpinInBooth,
  onViewShelf,
  onClose,
}: WinterGiftModalProps) {
  useEffect(() => {
    if (!album) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [album, onClose]);

  return (
    <AnimatePresence>
      {album && (
        <motion.div
          key="winter-gift-backdrop"
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={onClose}
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-6 bg-slate-950/70 backdrop-blur-md overflow-y-auto"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="winter-gift-title"
            initial={
              prefersReducedMotion
                ? false
                : { opacity: 0, scale: 0.94, y: 14 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReducedMotion
                ? undefined
                : { opacity: 0, scale: 0.96, y: 10 }
            }
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-lg rounded-[30px] overflow-hidden border border-sky-200/20 shadow-[0_32px_90px_-16px_rgba(2,28,74,0.85)] text-[#F4F8FF]"
            style={{
              background:
                "linear-gradient(155deg, #0A1633 0%, #0E2356 48%, #07122B 100%)",
            }}
          >
            {/* Subtle Winter Sky Glow */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[380px] h-[220px] rounded-full opacity-50 blur-3xl"
              style={{
                background:
                  "radial-gradient(circle, rgba(56, 189, 248, 0.42) 0%, rgba(4, 68, 151, 0.18) 58%, transparent 100%)",
              }}
            />

            {/* Header */}
            <div className="relative px-6 pt-5 pb-3 flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-sky-400/15 border border-sky-300/25 flex items-center justify-center text-sky-200 shrink-0">
                  <Snowflake className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-sky-200/85">
                    Seasonal Gift · Free Single
                  </p>
                  <h2
                    id="winter-gift-title"
                    className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-white leading-tight"
                  >
                    Winter Gift Unlocked
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close winter gift notice"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-sky-100/80 hover:text-white transition-colors shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Physical Sleeve + Cobalt Snowflake Disc Showcase */}
            <div className="relative px-6 py-4">
              <div className="rounded-2xl border border-white/12 bg-black/25 px-5 py-6 flex flex-col items-center text-center gap-5">
                <div className="relative flex items-center justify-center pr-20 sm:pr-24 py-1">
                  {/* Actual Etched Cobalt Snowflake 7" Disc Emerging from Right */}
                  <div
                    aria-hidden="true"
                    className="relative z-0 translate-x-[96px] sm:translate-x-[108px] w-40 h-40 sm:w-44 sm:h-44 rounded-full overflow-hidden shadow-[0_18px_40px_rgba(2,12,38,0.75)] ring-1 ring-sky-200/25"
                  >
                    <img
                      src={WINTER_GIFT_DISC_IMAGE}
                      alt=""
                      className={`w-full h-full object-cover scale-[1.035] ${
                        prefersReducedMotion ? "" : "vinyl-rotor"
                      }`}
                    />
                  </div>

                  {/* Cropped Borderless Night-Sky Winter Jacket */}
                  <div className="relative z-10 -ml-28 sm:-ml-32 w-40 h-40 sm:w-44 sm:h-44 rounded-xl overflow-hidden shadow-[0_20px_42px_rgba(2,8,24,0.85)] ring-1 ring-white/20 bg-[#101C48]">
                    <img
                      src={WINTER_GIFT_SLEEVE_IMAGE}
                      alt={`${album.title} by ${album.artist} winter single sleeve`}
                      style={WINTER_GIFT_JACKET_IMG_STYLE}
                      className="w-full h-full object-cover"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-0 w-1.5 bg-gradient-to-r from-white/20 to-transparent"
                    />
                  </div>
                </div>

                <div className="space-y-1.5 max-w-sm">
                  <p className="font-display text-lg sm:text-xl font-semibold text-white tracking-tight">
                    {album.title}
                  </p>
                  <p className="text-sm font-medium text-sky-100/85">
                    {album.artist} · {album.year || "2018"} Single
                  </p>
                  <p className="text-xs text-sky-200/75 font-mono">
                    {album.pressing.editionLabel} · Added free to your Record Shelf
                  </p>
                </div>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="relative px-6 pb-6 pt-1 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onViewShelf}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/18 border border-white/15 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                >
                  <Disc3 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>View on Shelf</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-white/6 hover:bg-white/14 border border-white/12 text-xs font-medium text-sky-100/85 hover:text-white transition-colors whitespace-nowrap"
                >
                  <span>Keep Browsing</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => onSpinInBooth(album)}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-sky-300 hover:bg-sky-200 text-[#071432] text-xs font-semibold shadow-lg transition-colors whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                <span>Spin in Study Booth</span>
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
