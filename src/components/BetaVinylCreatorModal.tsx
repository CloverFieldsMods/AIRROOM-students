import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowLeftRight,
  Check,
  Disc3,
  ImagePlus,
  Lock,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  BETA_BEA_ARTIST,
  BETA_BEA_COVER_URL,
  BETA_BEA_TITLE,
  type BetaVinylPromoMode,
  type CustomVinylDraft,
  DEFAULT_BETA_VINYL_DRAFT,
  VINYL_LAB_FINISHES,
  VINYL_LAB_PATTERNS,
  VINYL_LAB_PIGMENTS,
  VINYL_LAB_SPLATTER_STYLES,
  buildCanonicalBeaOffer,
  buildCustomPressingSpec,
  compressPictureDiscImageFile,
  loadBetaBeaReleaseOffer,
  suggestCustomEditionLabel,
} from "../lib/betaCustomVinyl";
import { vinylSfx } from "../lib/sfx";
import { resolveVinylAppearance } from "../lib/vinylAppearance";
import type {
  AlbumPressingSpec,
  CollectedAlbum,
  RecordStoreOffer,
} from "../types";
import VinylDiscSurface from "./VinylDiscSurface";

interface BetaVinylCreatorModalProps {
  open: boolean;
  mode: BetaVinylPromoMode | null;
  isSubmitting: boolean;
  errorMessage: string | null;
  mintedAlbum: CollectedAlbum | null;
  onMintCustomVinyl: (params: {
    mode: BetaVinylPromoMode;
    offer: RecordStoreOffer;
    pressing: AlbumPressingSpec;
  }) => void;
  onCreateAnotherDev?: () => void;
  onSpinInBooth: (album: CollectedAlbum) => void;
  onViewShelf: () => void;
  onClose: () => void;
}

export default function BetaVinylCreatorModal({
  open,
  mode,
  isSubmitting,
  errorMessage,
  mintedAlbum,
  onMintCustomVinyl,
  onCreateAnotherDev,
  onSpinInBooth,
  onViewShelf,
  onClose,
}: BetaVinylCreatorModalProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [offer, setOffer] = useState<RecordStoreOffer>(() =>
    buildCanonicalBeaOffer(),
  );
  const [isLoadingOffer, setIsLoadingOffer] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);
  const [draft, setDraft] = useState<CustomVinylDraft>(DEFAULT_BETA_VINYL_DRAFT);
  const [isDiscSpinning, setIsDiscSpinning] = useState(true);
  const [customSplatterHex, setCustomSplatterHex] = useState("#C084FC");
  const [isCompressingPicture, setIsCompressingPicture] = useState(false);
  const [pictureUploadError, setPictureUploadError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraft(DEFAULT_BETA_VINYL_DRAFT);
    setCoverFailed(false);
    setIsCompressingPicture(false);
    setPictureUploadError(null);
    setIsDiscSpinning(!prefersReducedMotion);
    let cancelled = false;
    setIsLoadingOffer(true);
    void loadBetaBeaReleaseOffer()
      .then((loaded) => {
        if (!cancelled) {
          setOffer(loaded);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingOffer(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, prefersReducedMotion]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, isSubmitting, onClose]);

  const activePressingSpec = useMemo(
    () =>
      mintedAlbum
        ? mintedAlbum.pressing
        : buildCustomPressingSpec(draft),
    [mintedAlbum, draft],
  );

  const previewAppearance = useMemo(
    () =>
      resolveVinylAppearance(
        "auto",
        {
          vinylColorHex: activePressingSpec.primaryHex,
          vinylSecondaryHex: activePressingSpec.secondaryHex,
          colors: activePressingSpec.colors ?? null,
          patternType: activePressingSpec.patternType ?? null,
          finish: activePressingSpec.finish ?? null,
          splatterColors: activePressingSpec.splatterColors ?? null,
          splatterStyle: activePressingSpec.splatterStyle ?? null,
          isTranslucent: activePressingSpec.isTranslucent,
          vinylColorLabel: activePressingSpec.editionLabel,
          pressingType: activePressingSpec.pressingType,
          pressingFormat: 'Custom 12" Exclusive LP',
          pictureDiscUrl: activePressingSpec.pictureDiscUrl ?? null,
        },
        {
          eqMid: activePressingSpec.primaryHex,
          progressFrom: activePressingSpec.primaryHex,
          accent: activePressingSpec.primaryHex,
        },
      ),
    [activePressingSpec],
  );

  const selectedPatternMeta = useMemo(
    () => VINYL_LAB_PATTERNS.find((p) => p.id === draft.patternType),
    [draft.patternType],
  );

  const showSlipmatUnderDisc =
    previewAppearance.isTranslucent ||
    previewAppearance.finish === "smoke" ||
    previewAppearance.finish === "clear";

  const coverUrl = offer.art?.trim() || BETA_BEA_COVER_URL;
  const suggestedName = useMemo(() => suggestCustomEditionLabel(draft), [draft]);

  const handleToggleSplatterHex = (hex: string) => {
    const upper = hex.toUpperCase();
    vinylSfx.playSoftSwitch();
    setDraft((prev) => {
      const exists = prev.splatterColors.some(
        (c) => c.toUpperCase() === upper,
      );
      if (exists) {
        if (prev.splatterColors.length <= 1) return prev;
        return {
          ...prev,
          splatterColors: prev.splatterColors.filter(
            (c) => c.toUpperCase() !== upper,
          ),
        };
      }
      if (prev.splatterColors.length >= 5) {
        return {
          ...prev,
          splatterColors: [...prev.splatterColors.slice(1), upper],
        };
      }
      return {
        ...prev,
        splatterColors: [...prev.splatterColors, upper],
      };
    });
  };

  const handlePictureDiscFile = async (file: File | null | undefined) => {
    if (!file) return;
    setPictureUploadError(null);
    setIsCompressingPicture(true);
    try {
      const dataUrl = await compressPictureDiscImageFile(file);
      vinylSfx.playSoftSwitch();
      setDraft((prev) => ({
        ...prev,
        patternType: "picture-disc",
        pictureDiscUrl: dataUrl,
      }));
    } catch (err) {
      setPictureUploadError(
        err instanceof Error
          ? err.message
          : "Could not process the selected image.",
      );
    } finally {
      setIsCompressingPicture(false);
    }
  };

  const handleSubmitMint = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mode || isSubmitting || isCompressingPicture) return;
    if (draft.patternType === "picture-disc" && !draft.pictureDiscUrl) {
      setPictureUploadError("Upload a picture before pressing your Picture Disc.");
      return;
    }
    vinylSfx.playSoftSwitch();
    onMintCustomVinyl({
      mode,
      offer,
      pressing: buildCustomPressingSpec(draft),
    });
  };

  const modalContent = (
    <AnimatePresence>
      {open && mode && (
        <motion.div
          key="beta-vinyl-creator-backdrop"
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={() => {
            if (!isSubmitting) onClose();
          }}
          className="fixed inset-0 z-[75] flex items-center justify-center p-4 sm:p-6 bg-slate-950/65 backdrop-blur-md overflow-y-auto"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="beta-vinyl-modal-title"
            initial={
              prefersReducedMotion
                ? false
                : { opacity: 0, scale: 0.97, y: 12 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReducedMotion
                ? undefined
                : { opacity: 0, scale: 0.97, y: 8 }
            }
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl liquid-glass-surface rounded-[28px] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] text-[var(--ps-ink)]"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-[var(--ps-border)] flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bento-lavender flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold tracking-[0.06em] text-[var(--ps-muted)] truncate">
                    {mode === "single"
                      ? "Beta Tester Exclusive · 1 Variant Per Account"
                      : "Developer Pressing Lab · Unlimited Variants"}
                  </p>
                  <h2
                    id="beta-vinyl-modal-title"
                    className="font-display text-lg sm:text-xl font-semibold tracking-tight truncate"
                  >
                    Custom Vinyl Pressing Lab
                  </h2>
                </div>
              </div>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                aria-label="Close custom vinyl pressing lab"
                className="w-9 h-9 rounded-full liquid-glass-control flex items-center justify-center text-[var(--ps-muted)] hover:text-[var(--ps-ink)] disabled:opacity-45 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto studio-scroll p-6">
              {mintedAlbum ? (
                /* Completion Showcase */
                <div className="py-4 max-w-xl mx-auto text-center space-y-6">
                  <div className="rounded-2xl liquid-glass-subtle p-6 flex flex-col items-center gap-5">
                    <div className="relative flex items-center justify-center pr-20 sm:pr-24 py-1">
                      <div
                        aria-hidden="true"
                        className="relative z-0 translate-x-[96px] sm:translate-x-[108px] w-40 h-40 sm:w-44 sm:h-44 rounded-full shadow-2xl overflow-hidden flex items-center justify-center border border-white/40"
                      >
                        {showSlipmatUnderDisc && (
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 rounded-full"
                            style={{
                              background:
                                "radial-gradient(circle at 38% 34%, #FCF7EC 0%, #F5ECDC 54%, #EAE0CC 90%)",
                            }}
                          />
                        )}
                        <VinylDiscSurface
                          appearance={previewAppearance}
                          isSpinning={!prefersReducedMotion}
                          className="relative w-full h-full"
                        >
                          {previewAppearance.patternType === "picture-disc" ? (
                            <div className="relative z-10 w-6 h-6 rounded-full bg-white/30 backdrop-blur-xs border border-white/75 flex items-center justify-center shadow-sm">
                              <span className="w-2.5 h-2.5 rounded-full bg-white border border-black/35" />
                            </div>
                          ) : (
                            <div className="relative z-10 w-12 h-12 rounded-full overflow-hidden border border-black/25 bg-[var(--ps-ink)] flex items-center justify-center">
                              {!coverFailed ? (
                                <img
                                  src={coverUrl}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Disc3 className="w-5 h-5 text-white" aria-hidden="true" />
                              )}
                              <span className="absolute w-2 h-2 rounded-full bg-white border border-black/30" />
                            </div>
                          )}
                        </VinylDiscSurface>
                      </div>

                      <div className="relative z-10 -ml-28 sm:-ml-32 w-40 h-40 sm:w-44 sm:h-44 rounded-xl overflow-hidden shadow-2xl ring-1 ring-black/15 dark:ring-white/20 bg-slate-900">
                        {!coverFailed ? (
                          <img
                            src={coverUrl}
                            alt={`${BETA_BEA_TITLE} locked album cover`}
                            referrerPolicy="no-referrer"
                            onError={() => setCoverFailed(true)}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center text-white bg-slate-900">
                            <Disc3 className="w-8 h-8 mb-2 opacity-80" aria-hidden="true" />
                            <span className="text-xs font-semibold">{BETA_BEA_TITLE}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Variant Added to Bea and her Business (2023-2025)</span>
                      </p>
                      <h3 className="font-display text-xl font-semibold text-[var(--ps-ink)]">
                        {mintedAlbum.pressing.editionLabel}
                      </h3>
                      <p className="text-xs text-[var(--ps-muted)]">
                        {BETA_BEA_TITLE} · {BETA_BEA_ARTIST} · {mintedAlbum.trackCount} Tracks
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        vinylSfx.playSoftSwitch();
                        onViewShelf();
                      }}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] whitespace-nowrap"
                    >
                      <Disc3 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>View on Shelf</span>
                    </button>

                    {mode === "dev" && onCreateAnotherDev && (
                      <button
                        type="button"
                        onClick={() => {
                          vinylSfx.playSoftSwitch();
                          setDraft(DEFAULT_BETA_VINYL_DRAFT);
                          setPictureUploadError(null);
                          onCreateAnotherDev();
                        }}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Create Another Variant</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        vinylSfx.playSoftSwitch();
                        onSpinInBooth(mintedAlbum);
                      }}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold shadow-sm whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                      <span>Spin in Study Booth</span>
                    </button>
                  </div>
                </div>
              ) : (
                /* Two-Column Live Pressing Lab */
                <form
                  onSubmit={handleSubmitMint}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
                >
                  {/* Left Showcase Column: Locked Cover + Live Disc */}
                  <div className="lg:col-span-5 lg:sticky lg:top-0 space-y-4">
                    <div className="rounded-2xl liquid-glass-subtle p-5 flex flex-col items-center text-center gap-4">
                      {/* Sleeve + Emerging Disc */}
                      <div className="relative flex items-center justify-center pr-16 sm:pr-20 py-2">
                        <div
                          aria-hidden="true"
                          className="relative z-0 translate-x-[82px] sm:translate-x-[94px] w-36 h-36 sm:w-40 sm:h-40 rounded-full shadow-2xl overflow-hidden flex items-center justify-center border border-white/40"
                        >
                          {showSlipmatUnderDisc && (
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 rounded-full"
                              style={{
                                background:
                                  "radial-gradient(circle at 38% 34%, #FCF7EC 0%, #F5ECDC 54%, #EAE0CC 90%)",
                              }}
                            />
                          )}
                          <VinylDiscSurface
                            appearance={previewAppearance}
                            isSpinning={isDiscSpinning && !prefersReducedMotion}
                            className="relative w-full h-full"
                          >
                            {previewAppearance.patternType === "picture-disc" ? (
                              <div className="relative z-10 w-6 h-6 rounded-full bg-white/30 backdrop-blur-xs border border-white/75 flex items-center justify-center shadow-sm">
                                <span className="w-2.5 h-2.5 rounded-full bg-white border border-black/35" />
                              </div>
                            ) : (
                              <div className="relative z-10 w-11 h-11 rounded-full overflow-hidden border border-black/25 bg-[var(--ps-ink)] flex items-center justify-center">
                                {!coverFailed ? (
                                  <img
                                    src={coverUrl}
                                    alt=""
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <Disc3 className="w-4 h-4 text-white" aria-hidden="true" />
                                )}
                                <span className="absolute w-2 h-2 rounded-full bg-white border border-black/30" />
                              </div>
                            )}
                          </VinylDiscSurface>
                        </div>

                        {/* Locked Sleeve Jacket */}
                        <div className="relative z-10 -ml-24 sm:-ml-28 w-36 h-36 sm:w-40 sm:h-40 rounded-xl overflow-hidden shadow-2xl ring-1 ring-black/15 dark:ring-white/20 bg-slate-900">
                          {!coverFailed ? (
                            <img
                              src={coverUrl}
                              alt={`${BETA_BEA_TITLE} locked album cover`}
                              referrerPolicy="no-referrer"
                              onError={() => setCoverFailed(true)}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center text-white bg-slate-900">
                              <Disc3 className="w-7 h-7 mb-1.5 opacity-80" aria-hidden="true" />
                              <span className="text-[11px] font-semibold leading-tight">
                                {BETA_BEA_TITLE}
                              </span>
                            </div>
                          )}
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-y-0 left-0 w-1.5 bg-gradient-to-r from-white/25 to-transparent"
                          />
                        </div>
                      </div>

                      {/* Locked Release Metadata (Clean Unboxed Typography) */}
                      <div className="space-y-1 w-full">
                        <div className="inline-flex items-center justify-center gap-1.5 text-[11px] font-medium text-[var(--ps-muted)]">
                          <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>Cover Locked · Variant of Original Release</span>
                        </div>
                        <h3 className="font-display text-lg font-semibold text-[var(--ps-ink)] leading-snug">
                          {BETA_BEA_TITLE}
                        </h3>
                        <p className="text-xs text-[var(--ps-muted)]">
                          {BETA_BEA_ARTIST} · {offer.year} ·{" "}
                          <span className="font-mono tabular-nums">
                            {isLoadingOffer ? "Loading tracks…" : `${offer.tracks.length} Tracks`}
                          </span>
                        </p>
                      </div>

                      <div className="w-full pt-3 border-t border-[var(--ps-border)] flex items-center justify-between gap-2 text-xs">
                        <span className="text-[var(--ps-muted)] truncate">
                          {activePressingSpec.editionLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            vinylSfx.playSoftSwitch();
                            setIsDiscSpinning((s) => !s);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full liquid-glass-control text-[11px] font-medium text-[var(--ps-ink)] whitespace-nowrap shrink-0"
                        >
                          {isDiscSpinning ? (
                            <>
                              <Pause className="w-3 h-3" aria-hidden="true" />
                              <span>Pause</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                              <span>Spin</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Tracklist Summary */}
                    <div className="rounded-2xl liquid-glass-subtle p-4 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[var(--ps-ink)]">
                          Included Album Tracks
                        </span>
                        <span className="font-mono tabular-nums text-[var(--ps-muted)]">
                          {offer.tracks.length}
                        </span>
                      </div>
                      <ul className="max-h-36 overflow-y-auto studio-scroll divide-y divide-[var(--ps-border)] text-xs">
                        {offer.tracks.map((tr, i) => (
                          <li
                            key={tr.id}
                            className="py-1.5 flex items-center justify-between gap-2"
                          >
                            <span className="truncate text-[var(--ps-ink)]">
                              <span className="font-mono tabular-nums text-[var(--ps-muted)] mr-2">
                                {String(i + 1).padStart(2, "0")}
                              </span>
                              {tr.title}
                            </span>
                            {typeof tr.durationSec === "number" && (
                              <span className="font-mono tabular-nums text-[11px] text-[var(--ps-muted)] shrink-0">
                                {Math.floor(tr.durationSec / 60)}:
                                {String(tr.durationSec % 60).padStart(2, "0")}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Right Column: Full Pressing Lab Controls */}
                  <div className="lg:col-span-7 space-y-5">
                    {/* Custom Edition Name */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="beta-vinyl-edition-label"
                          className="text-xs font-semibold text-[var(--ps-ink)]"
                        >
                          Custom Variant Name
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            vinylSfx.playSoftSwitch();
                            setDraft(DEFAULT_BETA_VINYL_DRAFT);
                            setPictureUploadError(null);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--ps-muted)] hover:text-[var(--ps-ink)]"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          <span>Reset Lab</span>
                        </button>
                      </div>
                      <input
                        id="beta-vinyl-edition-label"
                        type="text"
                        maxLength={80}
                        value={draft.editionLabel}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            editionLabel: e.target.value,
                          }))
                        }
                        placeholder={suggestedName}
                        className="w-full rounded-xl liquid-glass-subtle border border-[var(--ps-border)] px-3.5 py-2.5 text-sm text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                      />
                    </div>

                    {/* Pressing Pattern Selector */}
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-[var(--ps-ink)]">
                        Pressing Pattern
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {VINYL_LAB_PATTERNS.map((pat) => {
                          const active = draft.patternType === pat.id;
                          return (
                            <button
                              key={pat.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => {
                                vinylSfx.playSoftSwitch();
                                setPictureUploadError(null);
                                setDraft((prev) => ({
                                  ...prev,
                                  patternType: pat.id,
                                  finish:
                                    pat.id === "liquid"
                                      ? "clear"
                                      : prev.finish,
                                }));
                              }}
                              className={`px-3 py-2 rounded-xl text-xs font-medium text-left border transition-colors ${
                                active
                                  ? "bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] border-transparent font-semibold shadow-sm"
                                  : "liquid-glass-subtle border-[var(--ps-border)] text-[var(--ps-ink)] hover:border-[var(--ps-ink)]/30"
                              }`}
                            >
                              {pat.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Picture Disc Photo Upload */}
                    {draft.patternType === "picture-disc" && (
                      <div
                        onDragOver={(e) => {
                          e.preventDefault();
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          const droppedFile = e.dataTransfer.files?.[0];
                          void handlePictureDiscFile(droppedFile);
                        }}
                        className="rounded-2xl liquid-glass-subtle border border-dashed border-[var(--ps-border)] p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <ImagePlus
                              className="w-4 h-4 text-[var(--ps-ink)] shrink-0"
                              aria-hidden="true"
                            />
                            <p className="text-xs font-semibold text-[var(--ps-ink)]">
                              Picture Disc Artwork
                            </p>
                          </div>
                          <span className="text-[11px] text-[var(--ps-muted)]">
                            PNG, JPG, WebP
                          </span>
                        </div>

                        <input
                          id="beta-picture-disc-upload"
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/*"
                          onChange={(e) => {
                            const selected = e.target.files?.[0];
                            void handlePictureDiscFile(selected);
                            e.target.value = "";
                          }}
                          className="sr-only"
                        />

                        {draft.pictureDiscUrl ? (
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <img
                                src={draft.pictureDiscUrl}
                                alt="Uploaded picture disc artwork preview"
                                className="w-12 h-12 rounded-full object-cover border border-[var(--ps-border)] shrink-0 shadow-xs"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[var(--ps-ink)] truncate">
                                  Custom photo pressed
                                </p>
                                <p className="text-[11px] text-[var(--ps-muted)] truncate">
                                  {isCompressingPicture
                                    ? "Optimizing image…"
                                    : "Ready for turntable & shelf"}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <label
                                htmlFor="beta-picture-disc-upload"
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] cursor-pointer whitespace-nowrap"
                              >
                                <Upload className="w-3 h-3" aria-hidden="true" />
                                <span>Replace</span>
                              </label>
                              <button
                                type="button"
                                aria-label="Remove picture disc image"
                                onClick={() => {
                                  vinylSfx.playSoftSwitch();
                                  setPictureUploadError(null);
                                  setDraft((prev) => ({
                                    ...prev,
                                    pictureDiscUrl: null,
                                  }));
                                }}
                                className="w-8 h-8 rounded-full liquid-glass-control inline-flex items-center justify-center text-[var(--ps-muted)] hover:text-[#FA2D48]"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <label
                            htmlFor="beta-picture-disc-upload"
                            className="flex flex-col items-center justify-center gap-1.5 py-4 px-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer text-center transition-colors"
                          >
                            <Upload
                              className="w-5 h-5 text-[var(--ps-muted)]"
                              aria-hidden="true"
                            />
                            <span className="text-xs font-semibold text-[var(--ps-ink)]">
                              {isCompressingPicture
                                ? "Optimizing picture disc…"
                                : "Choose or drop a picture"}
                            </span>
                            <span className="text-[11px] text-[var(--ps-muted)]">
                              Auto center-cropped onto your spinning vinyl
                            </span>
                          </label>
                        )}

                        {pictureUploadError && (
                          <p
                            role="alert"
                            className="text-[11px] font-medium text-red-600 dark:text-red-400"
                          >
                            {pictureUploadError}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Surface Finish Selector */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-[var(--ps-ink)]">
                          Vinyl Finish &amp; Opacity
                        </p>
                        {draft.patternType === "liquid" && (
                          <span className="text-[11px] text-[var(--ps-muted)]">
                            Liquid shells use crystal clear vinyl
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {VINYL_LAB_FINISHES.map((fin) => {
                          const active = draft.finish === fin.id;
                          const disabled =
                            draft.patternType === "liquid" && fin.id !== "clear";
                          return (
                            <button
                              key={fin.id}
                              type="button"
                              disabled={disabled}
                              aria-pressed={active}
                              onClick={() => {
                                vinylSfx.playSoftSwitch();
                                setDraft((prev) => ({
                                  ...prev,
                                  finish: fin.id,
                                }));
                              }}
                              className={`px-3 py-1.5 rounded-full text-xs border transition-colors whitespace-nowrap disabled:opacity-40 ${
                                active
                                  ? "bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] border-transparent font-semibold"
                                  : "liquid-glass-subtle border-[var(--ps-border)] text-[var(--ps-ink)] hover:border-[var(--ps-ink)]/30"
                              }`}
                            >
                              {fin.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Base Color Picker */}
                    <div className="rounded-2xl liquid-glass-subtle p-4 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <label
                          htmlFor="beta-primary-color-picker"
                          className="text-xs font-semibold text-[var(--ps-ink)]"
                        >
                          {draft.patternType === "liquid"
                            ? "Shell Color"
                            : draft.patternType === "picture-disc"
                              ? "Outer Rim Color"
                              : "Base Vinyl Color"}
                        </label>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono tabular-nums text-[var(--ps-muted)]">
                            {draft.primaryHex.toUpperCase()}
                          </span>
                          <input
                            id="beta-primary-color-picker"
                            type="color"
                            value={draft.primaryHex}
                            onChange={(e) =>
                              setDraft((prev) => ({
                                ...prev,
                                primaryHex: e.target.value.toUpperCase(),
                              }))
                            }
                            aria-label="Choose custom base vinyl color"
                            className="w-7 h-7 rounded-lg cursor-pointer border border-[var(--ps-border)] bg-transparent p-0"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {VINYL_LAB_PIGMENTS.map((pigment) => {
                          const selected =
                            draft.primaryHex.toUpperCase() ===
                            pigment.hex.toUpperCase();
                          return (
                            <button
                              key={`primary-${pigment.hex}`}
                              type="button"
                              title={pigment.name}
                              aria-label={`${pigment.name} base color`}
                              aria-pressed={selected}
                              onClick={() => {
                                vinylSfx.playSoftSwitch();
                                setDraft((prev) => ({
                                  ...prev,
                                  primaryHex: pigment.hex,
                                }));
                              }}
                              className={`w-7 h-7 rounded-full border transition-transform ${
                                selected
                                  ? "scale-110 ring-2 ring-[var(--ps-accent)] ring-offset-2 ring-offset-transparent border-white"
                                  : "border-black/20 dark:border-white/25 hover:scale-105"
                              }`}
                              style={{ backgroundColor: pigment.hex }}
                            />
                          );
                        })}
                      </div>
                    </div>

                    {/* Secondary / Accent Color (for multi-color patterns excluding splatter) */}
                    {selectedPatternMeta?.usesSecondary &&
                      draft.patternType !== "splatter" && (
                        <div className="rounded-2xl liquid-glass-subtle p-4 space-y-3">
                          <div className="flex items-center justify-between gap-3">
                            <label
                              htmlFor="beta-secondary-color-picker"
                              className="text-xs font-semibold text-[var(--ps-ink)]"
                            >
                              {draft.patternType === "liquid"
                                ? "Liquid Fluid Color"
                                : "Secondary / Accent Color"}
                            </label>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  vinylSfx.playSoftSwitch();
                                  setDraft((prev) => ({
                                    ...prev,
                                    primaryHex: prev.secondaryHex,
                                    secondaryHex: prev.primaryHex,
                                  }));
                                }}
                                title="Swap primary and secondary colors"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg liquid-glass-control text-[11px] font-medium text-[var(--ps-ink)]"
                              >
                                <ArrowLeftRight className="w-3 h-3" aria-hidden="true" />
                                <span>Swap</span>
                              </button>
                              <span className="text-xs font-mono tabular-nums text-[var(--ps-muted)]">
                                {draft.secondaryHex.toUpperCase()}
                              </span>
                              <input
                                id="beta-secondary-color-picker"
                                type="color"
                                value={draft.secondaryHex}
                                onChange={(e) =>
                                  setDraft((prev) => ({
                                    ...prev,
                                    secondaryHex: e.target.value.toUpperCase(),
                                  }))
                                }
                                aria-label="Choose custom secondary vinyl color"
                                className="w-7 h-7 rounded-lg cursor-pointer border border-[var(--ps-border)] bg-transparent p-0"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            {VINYL_LAB_PIGMENTS.map((pigment) => {
                              const selected =
                                draft.secondaryHex.toUpperCase() ===
                                pigment.hex.toUpperCase();
                              return (
                                <button
                                  key={`sec-${pigment.hex}`}
                                  type="button"
                                  title={pigment.name}
                                  aria-label={`${pigment.name} secondary color`}
                                  aria-pressed={selected}
                                  onClick={() => {
                                    vinylSfx.playSoftSwitch();
                                    setDraft((prev) => ({
                                      ...prev,
                                      secondaryHex: pigment.hex,
                                    }));
                                  }}
                                  className={`w-7 h-7 rounded-full border transition-transform ${
                                    selected
                                      ? "scale-110 ring-2 ring-[var(--ps-accent)] ring-offset-2 ring-offset-transparent border-white"
                                      : "border-black/20 dark:border-white/25 hover:scale-105"
                                  }`}
                                  style={{ backgroundColor: pigment.hex }}
                                />
                              );
                            })}
                          </div>
                        </div>
                      )}

                    {/* Splatter Palette & Style Controls */}
                    {draft.patternType === "splatter" && (
                      <div className="rounded-2xl liquid-glass-subtle p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-[var(--ps-ink)]">
                            Splatter Style &amp; Colors ({draft.splatterColors.length}/5)
                          </p>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="color"
                              value={customSplatterHex}
                              onChange={(e) =>
                                setCustomSplatterHex(e.target.value.toUpperCase())
                              }
                              aria-label="Pick custom splatter ink hex"
                              className="w-6 h-6 rounded cursor-pointer border border-[var(--ps-border)] bg-transparent p-0"
                            />
                            <button
                              type="button"
                              onClick={() => handleToggleSplatterHex(customSplatterHex)}
                              className="px-2.5 py-1 rounded-lg liquid-glass-control text-[11px] font-medium text-[var(--ps-ink)]"
                            >
                              Add Ink
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {VINYL_LAB_SPLATTER_STYLES.map((st) => {
                            const active = draft.splatterStyle === st.id;
                            return (
                              <button
                                key={st.id}
                                type="button"
                                aria-pressed={active}
                                onClick={() => {
                                  vinylSfx.playSoftSwitch();
                                  setDraft((prev) => ({
                                    ...prev,
                                    splatterStyle: st.id,
                                  }));
                                }}
                                className={`px-3 py-1 rounded-full text-xs border transition-colors ${
                                  active
                                    ? "bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] border-transparent font-semibold"
                                    : "liquid-glass-control border-[var(--ps-border)] text-[var(--ps-ink)]"
                                }`}
                              >
                                {st.label}
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex flex-wrap gap-2 pt-1">
                          {VINYL_LAB_PIGMENTS.map((pigment) => {
                            const included = draft.splatterColors.some(
                              (c) =>
                                c.toUpperCase() === pigment.hex.toUpperCase(),
                            );
                            return (
                              <button
                                key={`splat-${pigment.hex}`}
                                type="button"
                                title={pigment.name}
                                aria-label={`Toggle ${pigment.name} splatter color`}
                                aria-pressed={included}
                                onClick={() => handleToggleSplatterHex(pigment.hex)}
                                className={`w-7 h-7 rounded-full border transition-transform flex items-center justify-center ${
                                  included
                                    ? "scale-110 ring-2 ring-[var(--ps-accent)] ring-offset-2 ring-offset-transparent border-white"
                                    : "border-black/20 dark:border-white/25 opacity-75 hover:opacity-100"
                                }`}
                                style={{ backgroundColor: pigment.hex }}
                              >
                                {included && (
                                  <Check
                                    className="w-3 h-3 text-white drop-shadow"
                                    aria-hidden="true"
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {errorMessage && (
                      <div
                        role="alert"
                        className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-[var(--ps-ink)]"
                      >
                        {errorMessage}
                      </div>
                    )}

                    {/* Primary Submit Footer */}
                    <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ps-border)]">
                      <p className="text-xs text-[var(--ps-muted)]">
                        {draft.patternType === "picture-disc" && !draft.pictureDiscUrl
                          ? "Upload a picture above to press your Picture Disc."
                          : mode === "single"
                            ? "1-time exclusive variant on Bea and her Business (2023-2025)."
                            : "Added as a variant on Bea and her Business (2023-2025)."}
                      </p>

                      <div className="flex items-center gap-2 ml-auto">
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={onClose}
                          className="px-4 py-2.5 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] disabled:opacity-45"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={
                            isSubmitting ||
                            isCompressingPicture ||
                            (draft.patternType === "picture-disc" && !draft.pictureDiscUrl)
                          }
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold shadow-sm disabled:opacity-50 whitespace-nowrap"
                        >
                          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {isSubmitting
                              ? "Pressing Vinyl…"
                              : "Add Custom Variant"}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                </form>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document !== "undefined" && document.body) {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
}
