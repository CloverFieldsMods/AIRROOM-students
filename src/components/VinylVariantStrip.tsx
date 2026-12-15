import React from "react";
import { Disc3, RotateCcw, SlidersHorizontal } from "lucide-react";
import {
  getPressingRarityShortLabel,
  getPressingRarityScore,
} from "../lib/recordStore";
import { vinylSfx } from "../lib/sfx";
import { resolveVinylAppearance } from "../lib/vinylAppearance";
import VinylDiscSurface from "./VinylDiscSurface";
import type { DiscArtMetadata, PressingVariant } from "../types";

interface VinylVariantStripProps {
  variant?: "booth" | "stage" | "stage-mobile";
  variants: PressingVariant[];
  discInfo: Partial<DiscArtMetadata> | null;
  selectedVariant: PressingVariant | null;
  isLoadingDiscArt?: boolean;
  isFocusLocked?: boolean;
  isDarkAmbient?: boolean;
  accentHex?: string;
  onSelectVariant: (variant: PressingVariant) => void;
  onResetAuto: () => void;
  onOpenAllEditions: () => void;
}

function variantToAppearance(variant: PressingVariant, fallbackHex: string) {
  return resolveVinylAppearance(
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
      eqMid: variant.primaryHex || fallbackHex,
      progressFrom: variant.primaryHex || fallbackHex,
      accent: variant.primaryHex || fallbackHex,
    },
  );
}

function isSameVariant(
  candidate: PressingVariant,
  selected: PressingVariant | null,
  discInfo: Partial<DiscArtMetadata> | null,
  index: number,
): boolean {
  if (selected) {
    return (
      candidate.id === selected.id ||
      (candidate.label.toLowerCase() === selected.label.toLowerCase() &&
        candidate.primaryHex.toLowerCase() === selected.primaryHex.toLowerCase() &&
        (candidate.patternType ?? null) === (selected.patternType ?? null) &&
        (candidate.pictureDiscUrl ?? null) === (selected.pictureDiscUrl ?? null))
    );
  }
  if (discInfo?.vinylColorLabel) {
    return (
      candidate.label.toLowerCase() === discInfo.vinylColorLabel.toLowerCase() &&
      (candidate.pressingType ?? null) === (discInfo.pressingType ?? null) &&
      (candidate.patternType ?? null) === (discInfo.patternType ?? null) &&
      (candidate.pictureDiscUrl ?? null) === (discInfo.pictureDiscUrl ?? null)
    );
  }
  return index === 0;
}

export default function VinylVariantStrip({
  variant = "booth",
  variants,
  discInfo,
  selectedVariant,
  isLoadingDiscArt = false,
  isFocusLocked = false,
  isDarkAmbient = true,
  accentHex = "#2E6F5E",
  onSelectVariant,
  onResetAuto,
  onOpenAllEditions,
}: VinylVariantStripProps) {
  const sortedVariants = React.useMemo(
    () =>
      [...variants].sort(
        (a, b) => getPressingRarityScore(b) - getPressingRarityScore(a),
      ),
    [variants],
  );

  const activeIndex = sortedVariants.findIndex((item, idx) =>
    isSameVariant(item, selectedVariant, discInfo, idx),
  );
  const activeItem =
    (activeIndex >= 0 ? sortedVariants[activeIndex] : sortedVariants[0]) ?? null;
  const activeRarity = activeItem
    ? getPressingRarityShortLabel(activeItem)
    : discInfo?.vinylColorLabel
      ? getPressingRarityShortLabel({
          pressingType: discInfo.pressingType ?? null,
          patternType: discInfo.patternType ?? null,
          finish: discInfo.finish ?? null,
          isTranslucent: discInfo.isTranslucent,
          primaryHex: discInfo.vinylColorHex ?? null,
          label: discInfo.vinylColorLabel,
        })
      : "180g Black";

  const activeTitle =
    activeItem?.label || discInfo?.vinylColorLabel || "Classic Black 180g";
  const isAutoMode = !selectedVariant;

  if (variant === "stage") {
    return (
      <div
        className={`border-t pt-4 text-left ${
          isDarkAmbient ? "border-white/[0.1]" : "border-black/[0.09]"
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="min-w-0">
            <p
              className={`text-[11px] font-medium flex items-center gap-1.5 ${
                isDarkAmbient ? "text-[#A7A0B3]" : "text-[var(--ps-muted)]"
              }`}
            >
              <span>Pressing Editions</span>
              {sortedVariants.length > 0 && (
                <span className="tabular-nums">· {sortedVariants.length}</span>
              )}
              {isLoadingDiscArt && sortedVariants.length > 0 && (
                <span className="text-[10px] opacity-80">· Scanning…</span>
              )}
            </p>
            <p
              className={`text-xs font-medium truncate mt-0.5 ${
                isDarkAmbient ? "text-[#F3EFE8]" : "text-[var(--ps-ink)]"
              }`}
            >
              {activeTitle}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isAutoMode && !isFocusLocked && (
              <button
                type="button"
                onClick={() => {
                  vinylSfx.playSoftSwitch();
                  onResetAuto();
                }}
                title="Reset to rarest auto-picked pressing"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isDarkAmbient
                    ? "bg-white/[0.08] hover:bg-white/[0.15] text-[#EDE7DE]"
                    : "bg-black/[0.06] hover:bg-black/[0.11] text-[var(--ps-ink)]"
                }`}
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>Auto</span>
              </button>
            )}
            <button
              type="button"
              disabled={isFocusLocked}
              onClick={() => {
                vinylSfx.playSoftSwitch();
                onOpenAllEditions();
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-medium disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 ${
                isDarkAmbient
                  ? "bg-white/[0.08] hover:bg-white/[0.15] border-white/[0.12] text-[#F1ECE4]"
                  : "bg-black/[0.05] hover:bg-black/[0.1] border-black/[0.1] text-[var(--ps-ink)]"
              }`}
            >
              <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
              <span>All</span>
            </button>
          </div>
        </div>

        {isLoadingDiscArt && sortedVariants.length === 0 ? (
          <div className="space-y-2 py-1">
            {[0, 1, 2].map((skeleton) => (
              <div
                key={skeleton}
                className={`flex items-center gap-2.5 px-2 py-1.5 rounded-xl animate-pulse ${
                  isDarkAmbient ? "bg-white/[0.04]" : "bg-black/[0.04]"
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-full shrink-0 ${
                    isDarkAmbient ? "bg-white/[0.1]" : "bg-black/[0.1]"
                  }`}
                />
                <span
                  className={`h-3 flex-1 rounded ${
                    isDarkAmbient ? "bg-white/[0.08]" : "bg-black/[0.08]"
                  }`}
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-1 max-h-[224px] overflow-y-auto studio-scroll pr-0.5">
            {sortedVariants.map((item, idx) => {
              const selected = isSameVariant(item, selectedVariant, discInfo, idx);
              const appearance = variantToAppearance(item, accentHex);
              const showSlipmat =
                appearance.isTranslucent ||
                appearance.finish === "smoke" ||
                appearance.finish === "clear";
              const shortTier = getPressingRarityShortLabel(item);
              const subLine = [shortTier, item.vaultTag]
                .filter(Boolean)
                .join(" · ");

              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={isFocusLocked}
                  onClick={() => {
                    if (isFocusLocked) return;
                    vinylSfx.playSoftSwitch();
                    onSelectVariant(item);
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-left transition-colors focus-visible:outline-none focus-visible:ring-2 disabled:opacity-45 ${
                    isDarkAmbient
                      ? "focus-visible:ring-white/60"
                      : "focus-visible:ring-black/40"
                  } ${
                    selected
                      ? isDarkAmbient
                        ? "bg-white/[0.13] border border-white/[0.22] text-[#F5F0E8]"
                        : "bg-black/[0.08] border border-black/[0.15] text-[var(--ps-ink)]"
                      : isDarkAmbient
                        ? "border border-transparent text-[#C7C0D1] hover:bg-white/[0.06] hover:text-[#F1ECE4]"
                        : "border border-transparent text-[var(--ps-muted)] hover:bg-black/[0.045] hover:text-[var(--ps-ink)]"
                  }`}
                >
                  <span
                    className={`relative w-7 h-7 rounded-full shrink-0 border overflow-hidden flex items-center justify-center ${
                      isDarkAmbient ? "border-white/40" : "border-black/20"
                    }`}
                  >
                    {showSlipmat && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 rounded-full"
                        style={{
                          background:
                            "radial-gradient(circle at 38% 34%, #FCF7EC 0%, #F5ECDC 56%, #EAE0CC 92%)",
                        }}
                      />
                    )}
                    <VinylDiscSurface
                      appearance={appearance}
                      compact
                      className="relative w-full h-full"
                    >
                      <span
                        aria-hidden="true"
                        className="relative z-10 w-2 h-2 rounded-full bg-white/90 border border-black/25"
                      />
                    </VinylDiscSurface>
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-medium truncate">
                      {item.label}
                    </span>
                    <span
                      className={`block text-[10px] truncate ${
                        isDarkAmbient ? "text-[#9C95A8]" : "text-[var(--ps-muted)]"
                      }`}
                    >
                      {idx === 0 && isAutoMode
                        ? `${subLine} · Rarest`
                        : subLine}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (variant === "stage-mobile") {
    return (
      <div className="lg:hidden mt-3 w-full max-w-[460px] mx-auto flex items-center justify-center gap-2 overflow-x-auto studio-scroll py-1">
        {sortedVariants.map((item, idx) => {
          const selected = isSameVariant(item, selectedVariant, discInfo, idx);
          const appearance = variantToAppearance(item, accentHex);
          const showSlipmat =
            appearance.isTranslucent ||
            appearance.finish === "smoke" ||
            appearance.finish === "clear";
          return (
            <button
              key={item.id}
              type="button"
              disabled={isFocusLocked}
              title={item.label}
              aria-label={`Select ${item.label}`}
              aria-pressed={selected}
              onClick={() => {
                if (isFocusLocked) return;
                vinylSfx.playSoftSwitch();
                onSelectVariant(item);
              }}
              className={`relative w-8 h-8 rounded-full shrink-0 transition-transform focus-visible:outline-none focus-visible:ring-2 ${
                isDarkAmbient
                  ? "focus-visible:ring-white/70"
                  : "focus-visible:ring-black/50"
              } ${
                selected
                  ? isDarkAmbient
                    ? "ring-2 ring-[#F1ECE4] ring-offset-2 ring-offset-black/40 scale-110"
                    : "ring-2 ring-[var(--ps-ink)] ring-offset-2 ring-offset-[var(--ps-canvas)] scale-110"
                  : "opacity-80 hover:opacity-100 hover:scale-105"
              }`}
            >
              {showSlipmat && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full"
                  style={{
                    background:
                      "radial-gradient(circle at 38% 34%, #FCF7EC 0%, #F5ECDC 56%, #EAE0CC 92%)",
                  }}
                />
              )}
              <VinylDiscSurface
                appearance={appearance}
                compact
                className="relative w-full h-full"
              >
                <span
                  aria-hidden="true"
                  className="relative z-10 w-2 h-2 rounded-full bg-white/90 border border-black/25"
                />
              </VinylDiscSurface>
            </button>
          );
        })}

        <button
          type="button"
          disabled={isFocusLocked}
          onClick={() => {
            vinylSfx.playSoftSwitch();
            onOpenAllEditions();
          }}
          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border text-[11px] font-medium whitespace-nowrap shrink-0 ${
            isDarkAmbient
              ? "bg-white/[0.08] border-white/[0.12] text-[#F1ECE4]"
              : "bg-black/[0.05] border-black/[0.1] text-[var(--ps-ink)]"
          }`}
        >
          <Disc3 className="w-3 h-3" aria-hidden="true" />
          <span>Editions</span>
        </button>
      </div>
    );
  }

  // Default: Booth inline variant strip
  const boothMetaParts = [
    activeRarity,
    activeItem?.vaultTag || null,
    isAutoMode ? "Auto Rarest" : "Custom Pick",
  ].filter(Boolean);

  return (
    <div className="w-full max-w-[540px] mx-auto pt-3 border-t border-[var(--ps-border)]">
      <div className="flex items-center justify-between gap-3 mb-2.5">
        <div className="min-w-0 text-left">
          <p className="text-xs font-semibold text-[var(--ps-ink)] truncate">
            {activeTitle}
          </p>
          <p className="text-[11px] text-[var(--ps-muted)] truncate">
            {boothMetaParts.join(" · ")}
            {isLoadingDiscArt ? " · Finding more editions…" : ""}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isAutoMode && !isFocusLocked && (
            <button
              type="button"
              onClick={() => {
                vinylSfx.playSoftSwitch();
                onResetAuto();
              }}
              title="Reset to rarest auto-picked pressing"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full liquid-glass-control text-[11px] font-medium text-[var(--ps-ink)] whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Auto</span>
            </button>
          )}

          <button
            type="button"
            disabled={isFocusLocked}
            onClick={() => {
              if (isFocusLocked) return;
              vinylSfx.playSoftSwitch();
              onOpenAllEditions();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full liquid-glass-control text-[11px] font-semibold text-[var(--ps-ink)] disabled:opacity-45 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
          >
            <Disc3 className="w-3.5 h-3.5 text-[var(--ps-muted)]" aria-hidden="true" />
            <span>
              All Editions
              {sortedVariants.length > 0 ? (
                <span className="tabular-nums"> ({sortedVariants.length})</span>
              ) : null}
            </span>
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2.5 overflow-x-auto studio-scroll py-1 px-0.5">
        {sortedVariants.map((item, idx) => {
          const selected = isSameVariant(item, selectedVariant, discInfo, idx);
          const appearance = variantToAppearance(item, accentHex);
          const showSlipmat =
            appearance.isTranslucent ||
            appearance.finish === "smoke" ||
            appearance.finish === "clear";
          const shortTier = getPressingRarityShortLabel(item);

          return (
            <button
              key={item.id}
              type="button"
              disabled={isFocusLocked}
              title={`${item.label} (${shortTier}${item.vaultTag ? ` · ${item.vaultTag}` : ""})`}
              aria-label={`Spin ${item.label}`}
              aria-pressed={selected}
              onClick={() => {
                if (isFocusLocked) return;
                vinylSfx.playSoftSwitch();
                onSelectVariant(item);
              }}
              className={`group relative flex flex-col items-center gap-1 shrink-0 transition-transform duration-150 focus-visible:outline-none disabled:opacity-45 ${
                selected ? "scale-[1.06]" : "hover:-translate-y-0.5"
              }`}
            >
              <span
                className={`relative w-10 h-10 rounded-full border overflow-hidden flex items-center justify-center transition-shadow ${
                  selected
                    ? "border-[var(--ps-accent)] ring-2 ring-[var(--ps-accent)] ring-offset-2 ring-offset-[var(--ps-canvas)] shadow-sm"
                    : "border-[var(--ps-border)] opacity-85 group-hover:opacity-100"
                }`}
              >
                {showSlipmat && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-full"
                    style={{
                      background:
                        "radial-gradient(circle at 38% 34%, #FCF7EC 0%, #F5ECDC 56%, #EAE0CC 92%)",
                    }}
                  />
                )}
                <VinylDiscSurface
                  appearance={appearance}
                  compact
                  className="relative w-full h-full"
                >
                  <span
                    aria-hidden="true"
                    className="relative z-10 w-2.5 h-2.5 rounded-full bg-white/90 border border-black/25"
                  />
                </VinylDiscSurface>
              </span>

              <span
                className={`max-w-[54px] truncate text-[10px] leading-none ${
                  selected
                    ? "font-semibold text-[var(--ps-ink)]"
                    : "font-medium text-[var(--ps-muted)]"
                }`}
              >
                {shortTier}
              </span>
            </button>
          );
        })}

        {isLoadingDiscArt && (
          <div
            aria-label="Searching more vinyl editions"
            className="flex items-center gap-2 shrink-0"
          >
            {(sortedVariants.length <= 2 ? [0, 1, 2] : [0, 1]).map((skeleton) => (
              <div
                key={skeleton}
                className="flex flex-col items-center gap-1 animate-pulse"
              >
                <span className="w-10 h-10 rounded-full bg-[var(--ps-ink)]/[0.08] border border-[var(--ps-border)]" />
                <span className="w-8 h-2 rounded bg-[var(--ps-ink)]/[0.06]" />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
