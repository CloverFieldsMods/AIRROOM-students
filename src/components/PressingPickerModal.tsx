import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, Disc3, RotateCcw, Sparkles, X } from "lucide-react";
import {
  PRESSING_TIER_ORDER,
  classifyPressingTier,
  getPressingRarityScore,
  getPressingRarityShortLabel,
} from "../lib/recordStore";
import { vinylSfx } from "../lib/sfx";
import { resolveVinylAppearance } from "../lib/vinylAppearance";
import {
  WINTER_GIFT_JACKET_IMG_STYLE,
  isWinterGiftJacketImage,
} from "../lib/winterGift";
import VinylDiscSurface from "./VinylDiscSurface";
import type {
  DiscArtMetadata,
  PressingVariant,
  Track,
  VinylPressingTier,
} from "../types";

interface PressingPickerModalProps {
  open: boolean;
  track: Track | null;
  discInfo: DiscArtMetadata | null;
  selectedVariant: PressingVariant | null;
  isLoadingDiscArt?: boolean;
  allVariantsOverride?: PressingVariant[];
  unlockedTiers?: VinylPressingTier[];
  isFullAlbum?: boolean;
  onClose: () => void;
  onSelectVariant: (variant: PressingVariant) => void;
  onResetAuto: () => void;
  onOpenStoreForAlbum?: () => void;
}

type PressingFilter =
  | "all"
  | "black"
  | "color"
  | "patterns"
  | "translucent"
  | "splatter"
  | "liquid"
  | "vaults";

const VAULT_KEYWORDS =
  /bad world|blood records|rough trade|urban outfitters|target|walmart|newbury|turntable lab|assai|hmv|artist webstore|indie exclusive/i;

function isPatternedVariant(v: PressingVariant): boolean {
  return Boolean(
    v.patternType && !["solid", "splatter", "liquid"].includes(v.patternType),
  );
}

export default function PressingPickerModal({
  open,
  track,
  discInfo,
  selectedVariant,
  isLoadingDiscArt = false,
  allVariantsOverride,
  unlockedTiers,
  isFullAlbum = false,
  onClose,
  onSelectVariant,
  onResetAuto,
  onOpenStoreForAlbum,
}: PressingPickerModalProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [filter, setFilter] = useState<PressingFilter>("all");

  useEffect(() => {
    if (open) {
      setFilter("all");
    }
  }, [open, track?.id]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const effectiveUnlockedTiers = useMemo<VinylPressingTier[]>(() => {
    void isFullAlbum;
    void unlockedTiers;
    return [...PRESSING_TIER_ORDER];
  }, [isFullAlbum, unlockedTiers]);

  const variants = useMemo<PressingVariant[]>(() => {
    if (allVariantsOverride && allVariantsOverride.length > 0) {
      return allVariantsOverride;
    }
    const rawList = discInfo?.variants ?? [];
    if (rawList.length > 0) return rawList;
    if (discInfo?.vinylColorLabel || discInfo?.vinylColorHex || discInfo?.pressingType) {
      return [
        {
          id: "auto-primary",
          label: discInfo.vinylColorLabel || "Auto Pressing",
          pressingType: discInfo.pressingType ?? null,
          primaryHex: discInfo.vinylColorHex || "#16121F",
          secondaryHex: discInfo.vinylSecondaryHex ?? null,
          colors: discInfo.colors ?? null,
          patternType: discInfo.patternType ?? null,
          finish: discInfo.finish ?? null,
          splatterColors: discInfo.splatterColors ?? null,
          splatterStyle: discInfo.splatterStyle ?? null,
          isTranslucent: discInfo.isTranslucent,
          format: discInfo.pressingFormat || "Vinyl LP",
          vaultTag: null,
          artUrl: discInfo.discArtUrl ?? null,
          pressingPhotoUrl: discInfo.pressingPhotoUrl ?? null,
          pictureDiscUrl: discInfo.pictureDiscUrl ?? null,
          source: discInfo.source || "auto",
        },
      ];
    }
    return [];
  }, [allVariantsOverride, discInfo]);

  const unlockedSet = useMemo(
    () => new Set<VinylPressingTier>(effectiveUnlockedTiers),
    [effectiveUnlockedTiers],
  );

  const filtered = useMemo(() => {
    return variants.filter((v) => {
      const tier = classifyPressingTier(v);
      if (filter === "all") return true;
      if (filter === "black") return tier === "black";
      if (filter === "color") return tier === "color";
      if (filter === "patterns") return isPatternedVariant(v);
      if (filter === "translucent") return tier === "translucent";
      if (filter === "splatter") return tier === "splatter";
      if (filter === "liquid") return tier === "liquid";
      if (filter === "vaults") return Boolean(v.vaultTag && VAULT_KEYWORDS.test(v.vaultTag));
      return true;
    });
  }, [variants, filter]);

  const isWinterGiftOnly = useMemo(
    () =>
      variants.length > 0 &&
      variants.every((v) => v.source === "winter-gift"),
    [variants],
  );

  const allFilterTabs: Array<{ id: PressingFilter; label: string; count: number }> = [
    { id: "all", label: "All", count: variants.length },
    { id: "black", label: "Black", count: variants.filter((v) => classifyPressingTier(v) === "black").length },
    { id: "color", label: "Color", count: variants.filter((v) => classifyPressingTier(v) === "color").length },
    { id: "patterns", label: "Patterns", count: variants.filter(isPatternedVariant).length },
    { id: "translucent", label: "Translucent", count: variants.filter((v) => classifyPressingTier(v) === "translucent").length },
    { id: "splatter", label: "Splatter", count: variants.filter((v) => classifyPressingTier(v) === "splatter").length },
    { id: "liquid", label: "Liquid", count: variants.filter((v) => classifyPressingTier(v) === "liquid").length },
    { id: "vaults", label: "Vaults", count: variants.filter((v) => Boolean(v.vaultTag && VAULT_KEYWORDS.test(v.vaultTag))).length },
  ];
  const filterTabs = allFilterTabs.filter(
    (tab) => !isWinterGiftOnly || tab.id === "all" || tab.id === "translucent" || tab.id === "color",
  );

  const modalContent = (
    <AnimatePresence>
      {open && (
        <motion.div
          key="pressing-picker-backdrop"
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 sm:p-6 bg-black/55 backdrop-blur-md overflow-y-auto"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pressing-picker-title"
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl liquid-glass-surface rounded-[28px] shadow-2xl overflow-hidden flex flex-col max-h-[86vh] text-[var(--ps-ink)]"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-[var(--ps-border)] flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-2xl bento-sky flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="pressing-picker-title"
                    className="font-display text-base sm:text-lg font-semibold truncate"
                  >
                    Pressing Picker &amp; Vaults
                  </h2>
                  <p className="text-xs text-[var(--ps-muted)] truncate">
                    {track ? `${track.title} · ${track.artist}` : "Choose an official vinyl pressing edition"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {selectedVariant && (
                  <button
                    type="button"
                    onClick={() => {
                      vinylSfx.playSoftSwitch();
                      onResetAuto();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full liquid-glass-control text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reset to Auto</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close pressing picker"
                  className="w-8 h-8 rounded-full liquid-glass-control flex items-center justify-center text-[var(--ps-muted)] hover:text-[var(--ps-ink)] shrink-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Status Strip */}
            <div className="px-6 py-2.5 border-b border-[var(--ps-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[var(--ps-muted)]">
                {isWinterGiftOnly
                  ? "Official Winter Gift single pressings: Snowflake Cobalt 7\" & White 7\"."
                  : isLoadingDiscArt && variants.length > 0
                    ? "Scanning Discogs, vaults & MusicBrainz for more editions…"
                    : "All verified non-picture-disc pressings are unlocked and ready to spin."}
              </span>
              {onOpenStoreForAlbum && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenStoreForAlbum();
                  }}
                  className="text-xs font-semibold text-[var(--ps-ink)] underline underline-offset-4 hover:opacity-80 whitespace-nowrap"
                >
                  Open Record Store →
                </button>
              )}
            </div>

            {/* Filter Bar */}
            <div className="px-6 py-3 border-b border-[var(--ps-border)] flex items-center gap-1.5 overflow-x-auto">
              {filterTabs.map((tab) => {
                const active = filter === tab.id;
                const disabled = tab.id !== "all" && tab.count === 0;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      vinylSfx.playSoftSwitch();
                      setFilter(tab.id);
                    }}
                    className={
                      active
                        ? "px-3 py-1.5 rounded-full bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] text-xs font-semibold whitespace-nowrap shrink-0"
                        : "px-3 py-1.5 rounded-full liquid-glass-subtle text-xs font-medium text-[var(--ps-muted)] hover:text-[var(--ps-ink)] disabled:opacity-40 whitespace-nowrap shrink-0"
                    }
                  >
                    {tab.label}
                    <span className="ml-1 font-mono tabular-nums opacity-75">
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto studio-scroll flex-1">
              {isLoadingDiscArt && variants.length === 0 ? (
                <div className="py-12 text-center text-xs text-[var(--ps-muted)]">
                  Searching Discogs, Bad World, Blood Records, and MusicBrainz vaults…
                </div>
              ) : filtered.length === 0 ? (
                <div className="py-10 text-center space-y-2 border border-dashed border-[var(--ps-border)] rounded-2xl px-4">
                  <Disc3 className="w-7 h-7 mx-auto text-[var(--ps-muted)]/60" aria-hidden="true" />
                  <p className="text-sm font-medium text-[var(--ps-ink)]">
                    No matching pressings in this filter
                  </p>
                  <p className="text-xs text-[var(--ps-muted)] max-w-sm mx-auto">
                    Switch filter tabs above or click Reset to Auto to let AIRROOM match the release automatically.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[var(--ps-border)]">
                  {[...filtered]
                    .sort((a, b) => getPressingRarityScore(b) - getPressingRarityScore(a))
                    .map((variant, idx) => {
                    const tier = classifyPressingTier(variant);
                    const rarityShort = getPressingRarityShortLabel(variant);
                    const isUnlocked = unlockedSet.has(tier);

                    const isSelected = selectedVariant
                      ? selectedVariant.id === variant.id ||
                        (selectedVariant.label.toLowerCase() === variant.label.toLowerCase() &&
                          selectedVariant.primaryHex.toLowerCase() === variant.primaryHex.toLowerCase() &&
                          (selectedVariant.patternType ?? null) === (variant.patternType ?? null) &&
                          (selectedVariant.pictureDiscUrl ?? null) === (variant.pictureDiscUrl ?? null))
                      : discInfo?.vinylColorLabel
                        ? discInfo.vinylColorLabel.toLowerCase() === variant.label.toLowerCase() &&
                          (discInfo.pressingType ?? null) === (variant.pressingType ?? null) &&
                          (discInfo.patternType ?? null) === (variant.patternType ?? null) &&
                          (discInfo.pictureDiscUrl ?? null) === (variant.pictureDiscUrl ?? null)
                        : idx === 0;
                    const swatchAppearance = resolveVinylAppearance(
                      "auto",
                      {
                        vinylColorHex: variant.primaryHex,
                        vinylSecondaryHex: variant.secondaryHex,
                        colors: variant.colors ?? null,
                        patternType: variant.patternType ?? null,
                        finish: variant.finish ?? null,
                        splatterColors: variant.splatterColors ?? null,
                        splatterStyle: variant.splatterStyle ?? null,
                        isTranslucent: variant.isTranslucent,
                        vinylColorLabel: variant.label,
                        pressingType: variant.pressingType,
                        pressingFormat: variant.format,
                        pressingPhotoUrl: variant.pressingPhotoUrl ?? null,
                        pictureDiscUrl: variant.pictureDiscUrl ?? null,
                      },
                      {
                        eqMid: variant.primaryHex,
                        progressFrom: variant.primaryHex,
                        accent: variant.primaryHex,
                      },
                    );
                    const showSwatchSlipmat =
                      swatchAppearance.isTranslucent ||
                      swatchAppearance.finish === "smoke" ||
                      swatchAppearance.finish === "clear";
                    const previewPhoto =
                      variant.source === "promo-custom"
                        ? variant.pressingPhotoUrl ?? null
                        : variant.pressingPhotoUrl || variant.artUrl;

                    const metaParts = [
                      rarityShort,
                      variant.vaultTag,
                      variant.format,
                      variant.source,
                    ].filter(Boolean);

                    return (
                      <li key={variant.id} className="py-3 first:pt-0 last:pb-0">
                        <div
                          className={`w-full text-left flex items-center justify-between gap-3 p-3 rounded-2xl transition-colors ${
                            isSelected && isUnlocked
                              ? "bento-lavender ring-2 ring-[var(--ps-accent)]"
                              : isUnlocked
                                ? "hover:bg-[var(--ps-ink)]/[0.04]"
                                : "opacity-80"
                          }`}
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <div className="relative w-11 h-11 rounded-full shrink-0 border border-white/75 shadow-sm overflow-hidden flex items-center justify-center">
                              {showSwatchSlipmat && (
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
                                appearance={swatchAppearance}
                                compact
                                className="relative w-full h-full"
                              >
                                <span
                                  aria-hidden="true"
                                  className="relative z-10 w-3 h-3 rounded-full bg-white/90 border border-black/20 shadow-xs"
                                />
                              </VinylDiscSurface>
                            </div>

                            {previewPhoto && (
                              <div className="relative w-10 h-10 rounded-xl overflow-hidden shrink-0 border border-[var(--ps-border)]">
                                <img
                                  src={previewPhoto}
                                  alt={`${variant.label} pressing`}
                                  referrerPolicy="no-referrer"
                                  style={
                                    isWinterGiftJacketImage(previewPhoto)
                                      ? WINTER_GIFT_JACKET_IMG_STYLE
                                      : undefined
                                  }
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            )}

                            <div className="min-w-0">
                              <p className="text-sm font-semibold truncate">
                                {variant.label}
                              </p>
                              <p
                                className={`text-xs truncate mt-0.5 ${
                                  isSelected && isUnlocked ? "opacity-80" : "text-[var(--ps-muted)]"
                                }`}
                              >
                                {metaParts.join(" · ")}
                              </p>
                            </div>
                          </div>

                          <div className="shrink-0">
                            {isSelected ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white text-[#111318] text-[11px] font-semibold whitespace-nowrap">
                                <Check className="w-3 h-3" aria-hidden="true" />
                                Active
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  vinylSfx.playSoftSwitch();
                                  onSelectVariant(variant);
                                  onClose();
                                }}
                                className="px-3 py-1 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-ink)] whitespace-nowrap"
                              >
                                Apply
                              </button>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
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
