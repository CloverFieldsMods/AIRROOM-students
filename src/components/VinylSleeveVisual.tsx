import React, { useState } from "react";
import { Disc3 } from "lucide-react";
import type { AlbumPressingSpec } from "../types";

interface VinylSleeveVisualProps {
  art: string | null;
  title: string;
  artist: string;
  pressing: AlbumPressingSpec;
  size?: "sm" | "md" | "lg";
  peek?: boolean;
  spinning?: boolean;
}

function buildDiscBackground(pressing: AlbumPressingSpec): string {
  const primary = pressing.primaryHex || "#9E8CF9";
  if (pressing.pressingType === "splatter" && pressing.splatterColors?.length) {
    const c1 = pressing.splatterColors[0] || "#78B7FA";
    const c2 = pressing.splatterColors[1] || "#F4A3F1";
    return `radial-gradient(circle at 30% 30%, ${c1}55 0%, transparent 45%), radial-gradient(circle at 72% 68%, ${c2}55 0%, transparent 48%), radial-gradient(circle at center, #141418 14%, ${primary} 15%, ${primary} 88%, #141418 100%)`;
  }
  if (pressing.pressingType === "liquid") {
    const sec = pressing.secondaryHex || "#BFE0FE";
    return `linear-gradient(135deg, ${primary} 0%, ${sec} 55%, ${primary} 100%)`;
  }
  return `radial-gradient(circle at center, #141418 14%, ${primary} 15%, ${primary} 92%, #0c0c10 100%)`;
}

export default function VinylSleeveVisual({
  art,
  title,
  artist,
  pressing,
  size = "md",
  peek = true,
  spinning = false,
}: VinylSleeveVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const showArt = Boolean(art) && !imgFailed;

  const wrapperDims =
    size === "lg"
      ? "w-44 h-44 sm:w-48 sm:h-48"
      : size === "sm"
        ? "w-24 h-24"
        : "w-32 h-32 sm:w-36 sm:h-36";

  const discOffset =
    size === "lg" ? "translate-x-10" : size === "sm" ? "translate-x-5" : "translate-x-7";

  return (
    <div
      className={`relative ${wrapperDims} ${peek ? "mr-6 sm:mr-8" : ""} select-none shrink-0 group`}
    >
      {/* Peeking Vinyl Disc */}
      {peek && (
        <div
          aria-hidden="true"
          className={`absolute inset-y-1.5 right-0 w-[92%] aspect-square rounded-full border border-black/20 shadow-lg transition-transform duration-300 ease-out ${discOffset} group-hover:translate-x-9 ${
            spinning ? "vinyl-rotor" : ""
          }`}
          style={{ background: buildDiscBackground(pressing) }}
        >
          {/* Micro groove highlight */}
          <div
            className="absolute inset-2 rounded-full border border-white/20 pointer-events-none"
          />
          <div
            className="absolute inset-5 rounded-full border border-black/15 pointer-events-none"
          />
          {/* Center Label */}
          <div className="absolute inset-[34%] rounded-full bg-[#F8F6F0] border border-black/15 flex items-center justify-center shadow-inner">
            <div className="w-2 h-2 rounded-full bg-[#111318]" />
          </div>
        </div>
      )}

      {/* Physical Album Sleeve */}
      <div className="relative z-10 w-full h-full rounded-2xl overflow-hidden border border-black/10 dark:border-white/15 shadow-md bg-[#EAE5F9] dark:bg-[#1E1E26] flex items-center justify-center">
        {showArt ? (
          <img
            src={art || ""}
            alt={`${title} by ${artist} cover`}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full p-3 flex flex-col justify-between bg-gradient-to-br from-[#CFC4FE] to-[#A998FA] text-[#111318]">
            <Disc3 className="w-5 h-5 opacity-75" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-display text-xs font-semibold leading-tight line-clamp-2">
                {title}
              </p>
              <p className="text-[10px] opacity-75 truncate mt-0.5">{artist}</p>
            </div>
          </div>
        )}
        {/* Subtle vinyl sleeve spine sheen */}
        <div
          aria-hidden="true"
          className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-r from-black/15 to-transparent pointer-events-none"
        />
      </div>
    </div>
  );
}
