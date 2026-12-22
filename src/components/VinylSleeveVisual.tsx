import React, { useMemo, useState } from "react";
import { Disc3 } from "lucide-react";
import { resolveVinylAppearance } from "../lib/vinylAppearance";
import {
  WINTER_GIFT_JACKET_IMG_STYLE,
  isWinterGiftJacketImage,
} from "../lib/winterGift";
import type { AlbumPressingSpec } from "../types";
import VinylDiscSurface from "./VinylDiscSurface";

interface VinylSleeveVisualProps {
  art: string | null;
  title: string;
  artist: string;
  pressing: AlbumPressingSpec;
  size?: "sm" | "md" | "lg";
  peek?: boolean;
  spinning?: boolean;
  pulled?: boolean;
  year?: string;
  trackCount?: number;
  catalogCode?: string;
  showObi?: boolean;
}

function formatCatalogStamp(
  title: string,
  catalogCode?: string,
  year?: string,
): string {
  if (catalogCode) return catalogCode;
  const letters = title
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 3)
    .toUpperCase() || "AIR";
  const yr = year ? year.slice(-2) : "LP";
  return `${letters}-${yr}`;
}

export default function VinylSleeveVisual({
  art,
  title,
  artist,
  pressing,
  size = "md",
  peek = true,
  spinning = false,
  pulled = false,
  year,
  trackCount,
  catalogCode,
  showObi = true,
}: VinylSleeveVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const showArt = Boolean(art) && !imgFailed;

  const discAppearance = useMemo(
    () =>
      resolveVinylAppearance(
        "auto",
        {
          vinylColorHex: pressing.primaryHex,
          vinylSecondaryHex: pressing.secondaryHex,
          colors: pressing.colors ?? null,
          patternType: pressing.patternType ?? null,
          finish: pressing.finish ?? null,
          splatterColors: pressing.splatterColors ?? null,
          splatterStyle: pressing.splatterStyle ?? null,
          isTranslucent: pressing.isTranslucent,
          vinylColorLabel: pressing.editionLabel,
          pressingType: pressing.pressingType,
          pictureDiscUrl: pressing.pictureDiscUrl ?? null,
        },
        {
          eqMid: pressing.primaryHex,
          progressFrom: pressing.primaryHex,
          accent: pressing.primaryHex,
        },
      ),
    [pressing],
  );
  const showSlipmat =
    discAppearance.isTranslucent ||
    discAppearance.finish === "smoke" ||
    discAppearance.finish === "clear";

  const wrapperDims =
    size === "lg"
      ? "w-44 h-44 sm:w-48 sm:h-48"
      : size === "sm"
        ? "w-24 h-24"
        : "w-32 h-32 sm:w-36 sm:h-36";

  const cornerClass = size === "sm" ? "rounded-[7px]" : "rounded-[10px]";

  const discRestingOffset = pulled
    ? size === "lg"
      ? "translate-x-16"
      : size === "sm"
        ? "translate-x-8"
        : "translate-x-12"
    : size === "lg"
      ? "translate-x-10 group-hover:translate-x-16"
      : size === "sm"
        ? "translate-x-5 group-hover:translate-x-8"
        : "translate-x-7 group-hover:translate-x-12";

  const rightMargin = peek
    ? size === "lg"
      ? pulled
        ? "mr-14 sm:mr-16"
        : "mr-9 sm:mr-12"
      : size === "sm"
        ? "mr-5 sm:mr-6"
        : "mr-7 sm:mr-9"
    : "";

  const stamp = formatCatalogStamp(title, catalogCode, year);
  const shortEdition =
    pressing.editionLabel.length > 18
      ? `${pressing.editionLabel.slice(0, 17)}…`
      : pressing.editionLabel;

  return (
    <div
      className={`relative ${wrapperDims} ${rightMargin} select-none shrink-0 group`}
    >
      {/* Die-Cut Archival Paper Inner Sleeve Tab */}
      {peek && (
        <div
          aria-hidden="true"
          className={`absolute inset-y-[3px] right-0 left-3 ${cornerClass} bg-[#EFE9DC] border border-black/10 shadow-sm translate-x-1.5 group-hover:translate-x-2.5 transition-transform duration-300 ease-out pointer-events-none z-[4]`}
        >
          <div className="absolute right-0 top-1/2 -translate-y-1/2 w-2.5 h-10 rounded-l-full bg-black/[0.04]" />
        </div>
      )}

      {/* Pull-Out Pressed Vinyl Disc */}
      {peek && (
        <div
          aria-hidden="true"
          className={`absolute inset-y-1 right-0 w-[94%] aspect-square rounded-full border border-black/35 shadow-[0_12px_24px_-8px_rgba(12,10,8,0.55)] transition-transform duration-300 ease-out overflow-hidden ${discRestingOffset} z-[6]`}
        >
          {showSlipmat && (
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
            appearance={discAppearance}
            isSpinning={spinning}
            compact
            className="absolute inset-0"
          >
            {/* Outer Raised Bead Rim */}
            <div className="absolute inset-[1px] rounded-full border border-white/15 pointer-events-none" />

            {/* Inner Dead-Wax Lead-Out Band */}
            {pressing.patternType !== "picture-disc" && (
              <div className="absolute inset-[27%] rounded-full border border-white/10 bg-black/15 pointer-events-none" />
            )}

            {pressing.patternType === "picture-disc" && pressing.pictureDiscUrl ? (
              <div className="relative z-10 w-[18%] h-[18%] rounded-full bg-white/35 border border-white/75 shadow-inner flex items-center justify-center">
                <div className="w-2 h-2 rounded-full bg-[#1B1E1B] ring-1 ring-white/40 shadow-inner shrink-0" />
              </div>
            ) : (
              /* Printed Center Paper Label */
              <div
                className="relative z-10 w-[32%] h-[32%] rounded-full border border-black/25 shadow-inner flex flex-col items-center justify-center p-1 text-center overflow-hidden"
                style={{
                  background:
                    pressing.patternType === "snowflake"
                      ? "#30467E"
                      : pressing.pressingType === "liquid"
                        ? "linear-gradient(145deg, #F8F4EA 0%, #E7E0D0 100%)"
                        : "#F5F0E3",
                }}
              >
                <div
                  className="absolute inset-[3px] rounded-full border border-black/15 pointer-events-none"
                  style={{
                    borderColor:
                      pressing.patternType === "snowflake"
                        ? "rgba(255,255,255,0.22)"
                        : pressing.primaryHex
                          ? `${pressing.primaryHex}55`
                          : "rgba(27,30,27,0.16)",
                  }}
                />
                {size !== "sm" && pressing.patternType !== "snowflake" && (
                  <span className="text-[6px] font-mono tracking-[0.14em] uppercase text-[#1B1E1B]/70 leading-none mb-0.5 truncate max-w-[90%]">
                    33⅓ RPM
                  </span>
                )}
                {/* Spindle Hole */}
                <div
                  className={`w-2 h-2 rounded-full ring-1 shadow-inner shrink-0 ${
                    pressing.patternType === "snowflake"
                      ? "bg-[#F8FAFC] ring-white/40"
                      : "bg-[#1B1E1B] ring-black/25"
                  }`}
                />
                {size === "lg" && pressing.patternType !== "snowflake" && (
                  <span className="text-[6px] font-medium text-[#1B1E1B]/75 leading-none mt-0.5 truncate max-w-[85%]">
                    {stamp}
                  </span>
                )}
              </div>
            )}
          </VinylDiscSurface>

          {/* Stationary Anisotropic Studio Light Bow-Tie Sheen */}
          <div className="absolute inset-0 rounded-full vinyl-specular-overlay opacity-75 pointer-events-none" />
        </div>
      )}

      {/* Physical Cardboard Album Jacket */}
      <div
        className={`relative z-10 w-full h-full ${cornerClass} overflow-hidden border border-black/20 dark:border-white/15 bg-[#EAE4D7] dark:bg-[#1E1E22] flex items-center justify-center shadow-[0_14px_26px_-12px_rgba(20,14,10,0.48),0_2px_4px_rgba(20,14,10,0.16)]`}
      >
        {showArt ? (
          isWinterGiftJacketImage(art) ? (
            <img
              src={art || ""}
              alt={`${title} by ${artist} cover`}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              style={WINTER_GIFT_JACKET_IMG_STYLE}
            />
          ) : (
            <img
              src={art || ""}
              alt={`${title} by ${artist} cover`}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          )
        ) : (
          <div className="w-full h-full p-3 flex flex-col justify-between bg-gradient-to-br from-[#DED6C4] via-[#CEC4AF] to-[#B7AC95] text-[#1B1E1B]">
            <Disc3 className="w-5 h-5 opacity-70 ml-auto" aria-hidden="true" />
            <div className="min-w-0 pl-4">
              <p className="font-display text-xs font-semibold leading-tight line-clamp-2">
                {title}
              </p>
              <p className="text-[10px] opacity-75 truncate mt-0.5">{artist}</p>
            </div>
          </div>
        )}

        {/* Japanese-Style Vertical Obi Strip */}
        {showObi && (
          <div
            aria-hidden="true"
            className={`absolute inset-y-0 left-1.5 z-20 flex flex-col justify-between py-1.5 px-1 bg-[#F5F1E7]/95 text-[#1B1E1B] border-x border-black/15 shadow-[2px_0_8px_rgba(0,0,0,0.28)] pointer-events-none ${
              size === "lg"
                ? "w-6"
                : size === "sm"
                  ? "w-3.5 py-1 px-0.5"
                  : "w-[18px]"
            }`}
          >
            <span className="font-mono text-[6.5px] font-bold tracking-tighter text-center leading-none border-b border-black/15 pb-0.5">
              LP
            </span>
            {size !== "sm" && (
              <span
                className="font-mono text-[6px] font-semibold tracking-wider uppercase text-[#1B1E1B]/80 mx-auto overflow-hidden max-h-[64%]"
                style={{ writingMode: "vertical-rl", textOrientation: "mixed" }}
              >
                {shortEdition}
              </span>
            )}
            <span className="font-mono text-[5.5px] font-semibold text-center leading-none text-[#2E6F5E]">
              {size === "sm"
                ? year?.slice(-2) || "33"
                : trackCount
                  ? `${trackCount}T`
                  : year?.slice(-2) || "33⅓"}
            </span>
          </div>
        )}

        {/* Matte Cardboard Ring-Wear & Edge Lighting Patina */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none z-10"
          style={{
            background:
              "radial-gradient(circle at 50% 50%, transparent 58%, rgba(255,250,240,0.06) 62%, transparent 65%), linear-gradient(135deg, rgba(255,255,255,0.16) 0%, transparent 32%, rgba(0,0,0,0.14) 100%)",
          }}
        />

        {/* Rare Pressing Holographic Foil Shimmer */}
        {(pressing.pressingType === "liquid" ||
          pressing.pressingType === "splatter" ||
          pressing.patternType === "picture-disc" ||
          pressing.patternType === "snowflake" ||
          pressing.patternType === "liquid" ||
          pressing.patternType === "splatter") && (
          <div
            aria-hidden="true"
            className="absolute -inset-2 pointer-events-none z-[15] rare-foil-sheen"
          />
        )}

        {/* Tactile Glossy Jacket Light Sweep on Hover */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none z-[16] sleeve-specular-sweep"
        />

        {/* Folded Cardboard Spine Crease + Open Pocket Edge Shadow */}
        <div
          aria-hidden="true"
          className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-r from-black/25 via-white/10 to-transparent pointer-events-none z-30"
        />
        <div
          aria-hidden="true"
          className="absolute inset-y-0 right-0 w-[2px] bg-gradient-to-l from-black/25 to-transparent pointer-events-none z-30"
        />
      </div>
    </div>
  );
}
