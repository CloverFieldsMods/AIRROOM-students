import { fetchAlbumEditionSmart } from "./apiClient";
import {
  PRESSING_TIER_ORDER,
  isSamePressingSpec,
  normalizeAlbumLookupKey,
  sanitizeAlbumPressing,
  sanitizeCustomPressingsList,
  sanitizePictureDiscUrl,
} from "./recordStore";
import type {
  AlbumPressingSpec,
  CollectedAlbum,
  RecordStoreOffer,
  Track,
  VinylFinishType,
  VinylPatternType,
  VinylPressingType,
  VinylSplatterStyle,
} from "../types";

export type BetaVinylPromoMode = "single" | "dev";

export const BETA_TESTER_CODE = "BE(T)A_TESTER";
export const BETA_TESTER_DEV_CODE = "BE(T)A_TESTER_DEV";

export const BETA_BEA_COLLECTION_ID = "dz-917889481";
export const BETA_BEA_ORIGINAL_ALBUM_ID = "album-dz-917889481";
export const BETA_BEA_SINGLE_ALBUM_ID = "beta-bea-2023-2025";
export const BETA_BEA_DEV_ALBUM_PREFIX = "beta-dev-bea-2023-2025-";

export const BETA_BEA_TITLE = "Bea and her Business (2023-2025)";
export const BETA_BEA_ARTIST = "Bea and her Business";
export const BETA_BEA_YEAR = "2026";
export const BETA_BEA_GENRE = "Pop";
export const BETA_BEA_COVER_URL =
  "https://cdn-images.dzcdn.net/images/cover/29f95dc12c3f60ea2e178b08eb82141b/1000x1000-000000-80-0-0.jpg";

export const MAX_CUSTOM_PRESSINGS_PER_ALBUM = 16;

export function parseBetaVinylPromoCode(
  rawCode: string,
): BetaVinylPromoMode | null {
  const normalized = rawCode.trim().toUpperCase();
  if (normalized === BETA_TESTER_CODE) return "single";
  if (normalized === BETA_TESTER_DEV_CODE) return "dev";
  return null;
}

export function isBetaBeaAlbum(
  album:
    | Pick<CollectedAlbum, "id" | "collectionId" | "artist" | "title">
    | null
    | undefined,
): boolean {
  if (!album) return false;
  return (
    album.id === BETA_BEA_ORIGINAL_ALBUM_ID ||
    album.id === BETA_BEA_SINGLE_ALBUM_ID ||
    album.id.startsWith(BETA_BEA_DEV_ALBUM_PREFIX) ||
    album.collectionId === BETA_BEA_COLLECTION_ID ||
    normalizeAlbumLookupKey(album.artist, album.title) ===
      normalizeAlbumLookupKey(BETA_BEA_ARTIST, BETA_BEA_TITLE)
  );
}

export function isBetaCustomAlbum(
  album:
    | Pick<CollectedAlbum, "id" | "source" | "customPressings">
    | null
    | undefined,
): boolean {
  if (!album) return false;
  return (
    album.source === "promo-custom" ||
    album.id === BETA_BEA_SINGLE_ALBUM_ID ||
    album.id.startsWith(BETA_BEA_DEV_ALBUM_PREFIX) ||
    (Array.isArray(album.customPressings) && album.customPressings.length > 0)
  );
}

export function findExistingBeaAlbum(
  albums: readonly CollectedAlbum[],
): CollectedAlbum | null {
  return (
    albums.find((a) => a.id === BETA_BEA_ORIGINAL_ALBUM_ID) ??
    albums.find((a) => a.collectionId === BETA_BEA_COLLECTION_ID) ??
    albums.find(
      (a) =>
        normalizeAlbumLookupKey(a.artist, a.title) ===
        normalizeAlbumLookupKey(BETA_BEA_ARTIST, BETA_BEA_TITLE),
    ) ??
    null
  );
}

const CANONICAL_BEA_TRACK_SPECS: Array<{
  id: string;
  title: string;
  durationSec: number;
}> = [
  { id: "dz-3841227121", title: "Smoking Lessons", durationSec: 179 },
  { id: "dz-3841227131", title: "All The Boys", durationSec: 151 },
  { id: "dz-3841227141", title: "Never Ever Love a Liar", durationSec: 165 },
  { id: "dz-3841227151", title: "If I Was A God", durationSec: 175 },
  { id: "dz-3841227161", title: "Born To Be Alive", durationSec: 157 },
  { id: "dz-3841227171", title: "Nightmare Being 19", durationSec: 173 },
  { id: "dz-3841227181", title: "Me Against My Head", durationSec: 200 },
  { id: "dz-3841227191", title: "Good Things", durationSec: 177 },
  { id: "dz-3841227201", title: "Sunburnt Shoulders", durationSec: 177 },
  { id: "dz-3841227211", title: "WOW!", durationSec: 172 },
  {
    id: "dz-3841227221",
    title: "Too Loud (And That's The Way I'm Going Out)",
    durationSec: 169,
  },
  { id: "dz-3841227231", title: "Safety Net", durationSec: 203 },
  {
    id: "dz-3841227251",
    title: "Safety Net (Cry in your bed version)",
    durationSec: 244,
  },
  {
    id: "dz-3841227261",
    title: "Safety Net (feat. Sarah Toscano)",
    durationSec: 202,
  },
  { id: "dz-3841227271", title: "The scientist", durationSec: 267 },
  { id: "dz-3841227281", title: "We're Not The Same", durationSec: 196 },
  { id: "dz-3841227291", title: "Rich", durationSec: 151 },
];

export function buildCanonicalBeaTracks(coverUrl = BETA_BEA_COVER_URL): Track[] {
  return CANONICAL_BEA_TRACK_SPECS.map((entry) => ({
    id: entry.id,
    title: entry.title,
    artist: BETA_BEA_ARTIST,
    album: BETA_BEA_TITLE,
    year: BETA_BEA_YEAR,
    genre: BETA_BEA_GENRE,
    art: coverUrl,
    preview: null,
    matched: true,
    durationSec: entry.durationSec,
  }));
}

export function buildCanonicalBeaOffer(): RecordStoreOffer {
  const tracks = buildCanonicalBeaTracks(BETA_BEA_COVER_URL);
  return {
    offerId: `beta-offer-${BETA_BEA_COLLECTION_ID}`,
    collectionId: BETA_BEA_COLLECTION_ID,
    title: BETA_BEA_TITLE,
    artist: BETA_BEA_ARTIST,
    year: BETA_BEA_YEAR,
    genre: BETA_BEA_GENRE,
    art: BETA_BEA_COVER_URL,
    trackCount: tracks.length,
    tracks,
    pressing: {
      pressingType: "color",
      primaryHex: "#EC4899",
      secondaryHex: "#16121F",
      colors: ["#EC4899", "#16121F"],
      patternType: "swirl",
      finish: "translucent",
      splatterColors: null,
      splatterStyle: null,
      isTranslucent: true,
      editionLabel: "Exclusive Tester Swirl",
    },
    price: 0,
    rationale: "Exclusive beta vinyl edition",
  };
}

export async function loadBetaBeaReleaseOffer(): Promise<RecordStoreOffer> {
  const fallback = buildCanonicalBeaOffer();
  try {
    const live = await fetchAlbumEditionSmart({
      collectionId: BETA_BEA_COLLECTION_ID,
      title: BETA_BEA_TITLE,
      artist: "Bea",
      isWildcard: true,
      enrichYoutube: false,
    });
    const cover = live.art?.trim() || BETA_BEA_COVER_URL;
    const rawTracks = live.tracks.length > 0 ? live.tracks : fallback.tracks;
    const normalizedTracks: Track[] = rawTracks.map((t) => ({
      ...t,
      artist: BETA_BEA_ARTIST,
      album: BETA_BEA_TITLE,
      year: live.year || BETA_BEA_YEAR,
      genre: live.genre || BETA_BEA_GENRE,
      art: cover,
    }));
    return {
      ...fallback,
      art: cover,
      year: live.year || BETA_BEA_YEAR,
      genre: live.genre || BETA_BEA_GENRE,
      trackCount: normalizedTracks.length,
      tracks: normalizedTracks,
    };
  } catch {
    return fallback;
  }
}

export interface StudioPigmentSwatch {
  name: string;
  hex: string;
}

export const VINYL_LAB_PIGMENTS: readonly StudioPigmentSwatch[] = [
  { name: "Obsidian Ink", hex: "#16121F" },
  { name: "Crimson Velvet", hex: "#9F1239" },
  { name: "Rose Quartz", hex: "#EC4899" },
  { name: "Soft Lilac", hex: "#C084FC" },
  { name: "Electric Violet", hex: "#7C3AED" },
  { name: "Cobalt Ice", hex: "#1D4ED8" },
  { name: "Sky Cerulean", hex: "#38BDF8" },
  { name: "Emerald Jade", hex: "#0F766E" },
  { name: "Mint Dew", hex: "#34D399" },
  { name: "Sunflower Gold", hex: "#FBBF24" },
  { name: "Amber Honey", hex: "#D97706" },
  { name: "Tangerine Glow", hex: "#FB7185" },
  { name: "Bone Cream", hex: "#EAE0CC" },
  { name: "Frost Clear", hex: "#CFE2F4" },
];

export const VINYL_LAB_PATTERNS: ReadonlyArray<{
  id: VinylPatternType;
  label: string;
  usesSecondary: boolean;
}> = [
  { id: "solid", label: "Solid", usesSecondary: false },
  { id: "marble", label: "Marble", usesSecondary: true },
  { id: "swirl", label: "Swirl", usesSecondary: true },
  { id: "split", label: "Half & Half", usesSecondary: true },
  { id: "pinwheel", label: "Pinwheel", usesSecondary: true },
  { id: "color-in-color", label: "Color-in-Color", usesSecondary: true },
  { id: "splatter", label: "Splatter", usesSecondary: true },
  { id: "snowflake", label: "Etched Snowflake", usesSecondary: true },
  { id: "liquid", label: "Liquid-Filled", usesSecondary: true },
  { id: "picture-disc", label: "Picture Disc", usesSecondary: false },
];

export const VINYL_LAB_FINISHES: ReadonlyArray<{
  id: VinylFinishType;
  label: string;
}> = [
  { id: "opaque", label: "Opaque" },
  { id: "translucent", label: "Translucent" },
  { id: "clear", label: "Crystal Clear" },
  { id: "smoke", label: "Smoke" },
  { id: "frosted", label: "Frosted" },
  { id: "milky", label: "Milky" },
  { id: "metallic", label: "Metallic Shimmer" },
];

export const VINYL_LAB_SPLATTER_STYLES: ReadonlyArray<{
  id: VinylSplatterStyle;
  label: string;
}> = [
  { id: "streaks", label: "Streaks" },
  { id: "starburst", label: "Starburst" },
  { id: "speckled", label: "Speckled" },
  { id: "multicolor", label: "Multicolor" },
];

export interface CustomVinylDraft {
  patternType: VinylPatternType;
  finish: VinylFinishType;
  primaryHex: string;
  secondaryHex: string;
  splatterColors: string[];
  splatterStyle: VinylSplatterStyle;
  editionLabel: string;
  pictureDiscUrl: string | null;
}

export const DEFAULT_BETA_VINYL_DRAFT: CustomVinylDraft = {
  patternType: "swirl",
  finish: "translucent",
  primaryHex: "#EC4899",
  secondaryHex: "#16121F",
  splatterColors: ["#EC4899", "#38BDF8", "#FBBF24"],
  splatterStyle: "streaks",
  editionLabel: "",
  pictureDiscUrl: null,
};

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function cleanHex(value: string, fallback: string): string {
  const trimmed = value.trim();
  return HEX_RE.test(trimmed) ? trimmed.toUpperCase() : fallback;
}

function findColorName(hex: string): string {
  const upper = hex.toUpperCase();
  return VINYL_LAB_PIGMENTS.find((p) => p.hex.toUpperCase() === upper)?.name ?? upper;
}

export function suggestCustomEditionLabel(draft: CustomVinylDraft): string {
  const primaryName = findColorName(draft.primaryHex);
  const patternName =
    VINYL_LAB_PATTERNS.find((p) => p.id === draft.patternType)?.label ?? "Custom";
  const finishName =
    draft.finish !== "opaque"
      ? VINYL_LAB_FINISHES.find((f) => f.id === draft.finish)?.label
      : null;
  if (draft.patternType === "picture-disc") {
    return `${finishName ? `${finishName} ` : ""}Picture Disc`.slice(0, 80);
  }
  if (draft.patternType === "solid") {
    return `${finishName ? `${finishName} ` : ""}${primaryName} LP`.slice(0, 80);
  }
  return `${finishName ? `${finishName} ` : ""}${primaryName} ${patternName}`.slice(
    0,
    80,
  );
}

export async function compressPictureDiscImageFile(file: File): Promise<string> {
  if (!file.type || !file.type.startsWith("image/")) {
    throw new Error("Please select an image file (PNG, JPEG, or WebP).");
  }
  if (file.type === "image/svg+xml") {
    throw new Error("SVG images are not supported for Picture Discs. Please upload PNG, JPEG, or WebP.");
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error("Image file is too large (max 20 MB).");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("Could not decode the selected image."));
      element.src = objectUrl;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) {
      throw new Error("Invalid image dimensions.");
    }

    const cropSide = Math.min(srcW, srcH);
    const cropX = Math.floor((srcW - cropSide) / 2);
    const cropY = Math.floor((srcH - cropSide) / 2);

    const sizes = [280, 224, 180, 144];
    const qualities = [0.84, 0.72, 0.6, 0.48];
    const mimes = ["image/webp", "image/jpeg"];

    for (const targetDim of sizes) {
      const canvas = document.createElement("canvas");
      canvas.width = targetDim;
      canvas.height = targetDim;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        throw new Error("Image processing is unavailable in this browser.");
      }
      ctx.fillStyle = "#16121F";
      ctx.fillRect(0, 0, targetDim, targetDim);
      ctx.drawImage(img, cropX, cropY, cropSide, cropSide, 0, 0, targetDim, targetDim);

      for (const mime of mimes) {
        for (const quality of qualities) {
          const dataUrl = canvas.toDataURL(mime, quality);
          if (
            dataUrl.length <= 36_000 &&
            (dataUrl.startsWith("data:image/webp;base64,") ||
              dataUrl.startsWith("data:image/jpeg;base64,"))
          ) {
            return dataUrl;
          }
        }
      }
    }

    throw new Error("Could not compress picture disc under size limit. Try a simpler image.");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function buildCustomPressingSpec(
  draft: CustomVinylDraft,
): AlbumPressingSpec {
  const primaryHex = cleanHex(draft.primaryHex, "#EC4899");
  const secondaryHex = cleanHex(draft.secondaryHex, "#16121F");
  const patternMeta = VINYL_LAB_PATTERNS.find((p) => p.id === draft.patternType);
  const isPictureDisc = draft.patternType === "picture-disc";
  const usesSecondary = Boolean(patternMeta?.usesSecondary) && !isPictureDisc;
  const cleanPictureUrl = isPictureDisc
    ? sanitizePictureDiscUrl(draft.pictureDiscUrl)
    : null;

  const pressingType: VinylPressingType | null =
    draft.patternType === "liquid"
      ? "liquid"
      : draft.patternType === "splatter"
        ? "splatter"
        : "color";

  const isTranslucent =
    draft.patternType === "liquid" ||
    draft.finish === "translucent" ||
    draft.finish === "clear" ||
    draft.finish === "smoke" ||
    draft.finish === "frosted" ||
    draft.finish === "milky";

  const cleanSplatter = draft.splatterColors
    .map((c) => cleanHex(c, "#EC4899"))
    .slice(0, 5);
  const splatterList =
    draft.patternType === "splatter"
      ? cleanSplatter.length > 0
        ? cleanSplatter
        : [secondaryHex]
      : null;

  const colors =
    draft.patternType === "splatter" && splatterList
      ? [primaryHex, ...splatterList].slice(0, 6)
      : usesSecondary
        ? [primaryHex, secondaryHex]
        : [primaryHex];

  const resolvedLabel =
    draft.editionLabel.trim().slice(0, 80) || suggestCustomEditionLabel(draft);

  return sanitizeAlbumPressing({
    pressingType,
    primaryHex,
    secondaryHex: usesSecondary ? secondaryHex : null,
    colors,
    patternType: draft.patternType,
    finish: draft.patternType === "liquid" ? "clear" : draft.finish,
    splatterColors: splatterList,
    splatterStyle: draft.patternType === "splatter" ? draft.splatterStyle : null,
    isTranslucent,
    editionLabel: resolvedLabel,
    ...(cleanPictureUrl ? { pictureDiscUrl: cleanPictureUrl } : {}),
  });
}

export function buildBetaCustomAlbum(params: {
  uid: string;
  mode: BetaVinylPromoMode;
  offer: RecordStoreOffer;
  pressing: AlbumPressingSpec;
  shelfOrder: number;
  albumId?: string;
}): CollectedAlbum {
  const albumId = params.albumId || BETA_BEA_ORIGINAL_ALBUM_ID;

  const coverUrl = params.offer.art?.trim() || BETA_BEA_COVER_URL;
  const sourceTracks =
    params.offer.tracks.length > 0
      ? params.offer.tracks
      : buildCanonicalBeaTracks(coverUrl);
  const cleanTracks: Track[] = sourceTracks.slice(0, 50).map((t) => ({
    ...t,
    artist: BETA_BEA_ARTIST,
    album: BETA_BEA_TITLE,
    art: coverUrl,
  }));

  const cleanPressing = sanitizeAlbumPressing(params.pressing);

  return {
    id: albumId,
    uid: params.uid,
    collectionId: BETA_BEA_COLLECTION_ID,
    title: BETA_BEA_TITLE,
    artist: BETA_BEA_ARTIST,
    year: params.offer.year || BETA_BEA_YEAR,
    genre: params.offer.genre || BETA_BEA_GENRE,
    art: coverUrl,
    trackCount: cleanTracks.length,
    totalAlbumTracks: cleanTracks.length,
    tracks: cleanTracks,
    pressing: cleanPressing,
    customPressings: [cleanPressing],
    unlockedPressingTiers: [...PRESSING_TIER_ORDER],
    isFullAlbum: true,
    pricePaid: 0,
    source: "promo-custom",
    isPinned: false,
    shelfOrder: Math.max(0, Math.min(100_000, Math.floor(params.shelfOrder || 0))),
    personalNote:
      params.mode === "single"
        ? `Exclusive Beta Pressing · ${cleanPressing.editionLabel}`
        : `Custom Beta Pressing · ${cleanPressing.editionLabel}`,
    purchasedAtMs: Date.now(),
  };
}

export function mergeBetaCustomPressingIntoAlbum(params: {
  existingAlbum: CollectedAlbum;
  offer: RecordStoreOffer;
  pressing: AlbumPressingSpec;
}): CollectedAlbum {
  const { existingAlbum, offer, pressing } = params;
  const cleanPressing = sanitizeAlbumPressing(pressing);
  const coverUrl =
    offer.art?.trim() || existingAlbum.art?.trim() || BETA_BEA_COVER_URL;

  const canonicalTracks =
    offer.tracks.length > 0 ? offer.tracks : buildCanonicalBeaTracks(coverUrl);
  const nextTracks =
    canonicalTracks.length >= existingAlbum.tracks.length
      ? canonicalTracks.slice(0, 50).map((t) => ({
          ...t,
          artist: BETA_BEA_ARTIST,
          album: BETA_BEA_TITLE,
          art: coverUrl,
        }))
      : existingAlbum.tracks;

  const currentList = sanitizeCustomPressingsList(existingAlbum.customPressings);
  const seedList =
    currentList.length > 0
      ? currentList
      : existingAlbum.source === "promo-custom"
        ? [sanitizeAlbumPressing(existingAlbum.pressing)]
        : [];
  const filtered = seedList.filter((item) => !isSamePressingSpec(item, cleanPressing));
  const nextCustomPressings = [...filtered, cleanPressing].slice(
    -MAX_CUSTOM_PRESSINGS_PER_ALBUM,
  );

  return {
    ...existingAlbum,
    collectionId: BETA_BEA_COLLECTION_ID,
    title: BETA_BEA_TITLE,
    artist: BETA_BEA_ARTIST,
    year: offer.year || existingAlbum.year || BETA_BEA_YEAR,
    genre: offer.genre || existingAlbum.genre || BETA_BEA_GENRE,
    art: coverUrl,
    trackCount: nextTracks.length,
    totalAlbumTracks: Math.max(nextTracks.length, existingAlbum.totalAlbumTracks || 0),
    tracks: nextTracks,
    pressing: cleanPressing,
    customPressings: nextCustomPressings,
    unlockedPressingTiers: [...PRESSING_TIER_ORDER],
    isFullAlbum: true,
  };
}
