import { sanitizeMilestoneStamps } from "./courses";
import {
  MAX_PLAYLIST_DISC_TRACKS,
  PLAYLIST_2026_ALBUM_ID,
  PLAYLIST_2026_COLLECTION_ID,
  sanitizePlaylistCoverArt,
} from "./playlistCustomDisc.ts";
import { sanitizePortableTracks } from "./savedStations";
import type {
  AlbumPressingSpec,
  CollectedAlbum,
  DailyStoreLibrarySignal,
  DailyStorePurchaseSignal,
  DailyStoreState,
  DiscArtMetadata,
  LockedWildcardAlbum,
  PressingVariant,
  RecordStoreOffer,
  SavedStation,
  StudentTasteProfile,
  Track,
  VinylFinishType,
  VinylPatternType,
  VinylPressingTier,
  VinylPressingType,
  VinylSplatterStyle,
} from "../types";
import {
  WINTER_GIFT_SLEEVE_IMAGE,
  buildWinterGiftFiveTierData,
  isWinterGiftEntry,
  normalizeWinterGiftArt,
} from "./winterGift.ts";

const DAILY_STORE_CACHE_KEY = "airroom-daily-store-v3";

export const MAX_PINNED_SHELF_ALBUMS = 4;
export const SINGLE_TRACK_PRICE = 5;

export const PRESSING_TIER_ORDER: readonly VinylPressingTier[] = [
  "black",
  "color",
  "translucent",
  "splatter",
  "liquid",
];

export const PRESSING_TIER_META: Record<
  VinylPressingTier,
  { label: string; shortLabel: string; price: number; description: string }
> = {
  black: {
    label: "Black Vinyl",
    shortLabel: "Black",
    price: 0,
    description: "Classic Black 180g starting pressing",
  },
  color: {
    label: "Color Pressing",
    shortLabel: "Color",
    price: 10,
    description: "Opaque colored vinyl from Discogs",
  },
  translucent: {
    label: "Translucent",
    shortLabel: "Translucent",
    price: 15,
    description: "Translucent & clear Discogs pressing",
  },
  splatter: {
    label: "Splatter",
    shortLabel: "Splatter",
    price: 20,
    description: "Discogs / Vault splatter edition",
  },
  liquid: {
    label: "Liquid-Filled",
    shortLabel: "Liquid",
    price: 25,
    description: "Discogs / Bad World liquid-filled vinyl",
  },
};

export const CLASSIC_BLACK_PRESSING: AlbumPressingSpec = {
  pressingType: null,
  primaryHex: "#16121F",
  secondaryHex: null,
  colors: ["#16121F"],
  patternType: "solid",
  finish: "opaque",
  splatterColors: null,
  splatterStyle: null,
  isTranslucent: false,
  editionLabel: "Classic Black 180g",
};

export const DEFAULT_TASTE_PROFILE: StudentTasteProfile = {
  topGenres: [],
  topArtists: [],
  preferredDecades: [],
  recentSeeds: [],
};

export function getLocalDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatCountdownToMidnight(now = new Date()): string {
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const diffMs = Math.max(0, midnight.getTime() - now.getTime());
  const totalMins = Math.floor(diffMs / 60000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return `${hours}h ${String(mins).padStart(2, "0")}m`;
}

export const MAX_DAILY_STORE_MANUAL_REFRESHES = 2;
const DAILY_REFRESH_STORAGE_KEY = "airroom-daily-refresh-v1";

export function loadLocalDailyRefreshCount(
  uid: string,
  dateKey = getLocalDateKey(),
): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.localStorage.getItem(
      `${DAILY_REFRESH_STORAGE_KEY}:${uid || "guest"}`,
    );
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { dateKey?: string; count?: number };
    if (parsed?.dateKey !== dateKey || typeof parsed.count !== "number") {
      return 0;
    }
    return Math.max(
      0,
      Math.min(MAX_DAILY_STORE_MANUAL_REFRESHES, Math.floor(parsed.count)),
    );
  } catch {
    return 0;
  }
}

export function saveLocalDailyRefreshCount(
  uid: string,
  dateKey: string,
  count: number,
): void {
  if (typeof window === "undefined") return;
  try {
    const clamped = Math.max(
      0,
      Math.min(MAX_DAILY_STORE_MANUAL_REFRESHES, Math.floor(count)),
    );
    window.localStorage.setItem(
      `${DAILY_REFRESH_STORAGE_KEY}:${uid || "guest"}`,
      JSON.stringify({ dateKey, count: clamped }),
    );
  } catch {
    // Ignore storage errors
  }
}

export function createDefaultDailyStoreState(
  dateKey = getLocalDateKey(),
): DailyStoreState {
  return {
    dateKey,
    purchasedOfferIds: [],
    wildcardUsedDate: null,
    lockedWildcard: null,
    manualRefreshCount: 0,
  };
}

export function sanitizeLockedWildcardAlbum(
  raw: unknown,
): LockedWildcardAlbum | null {
  if (!raw || typeof raw !== "object") return null;
  const rec = raw as Partial<LockedWildcardAlbum>;
  const collectionId =
    typeof rec.collectionId === "string" ? rec.collectionId.trim().slice(0, 64) : "";
  const title = typeof rec.title === "string" ? rec.title.trim().slice(0, 160) : "";
  const artist = typeof rec.artist === "string" ? rec.artist.trim().slice(0, 160) : "";
  if (!collectionId || !title || !artist) return null;
  const year = typeof rec.year === "string" ? rec.year.trim().slice(0, 16) : "";
  const genre =
    typeof rec.genre === "string" && rec.genre.trim()
      ? rec.genre.trim().slice(0, 64)
      : "Music";
  const art =
    typeof rec.art === "string" && rec.art.trim()
      ? rec.art.trim().slice(0, 512)
      : null;
  const trackCount =
    typeof rec.trackCount === "number" && Number.isFinite(rec.trackCount)
      ? Math.max(1, Math.min(50, Math.round(rec.trackCount)))
      : 1;
  return {
    collectionId,
    title,
    artist,
    year,
    genre,
    art,
    trackCount,
  };
}

export function buildLockedWildcardFromOffer(offer: {
  collectionId: string;
  title: string;
  artist: string;
  year?: string;
  genre?: string;
  art?: string | null;
  trackCount?: number;
  tracks?: readonly Track[];
}): LockedWildcardAlbum {
  return {
    collectionId: offer.collectionId.trim().slice(0, 64) || `wc-${Date.now()}`,
    title: offer.title.trim().slice(0, 160) || "Selected Release",
    artist: offer.artist.trim().slice(0, 160) || "Artist",
    year: (offer.year || "").trim().slice(0, 16),
    genre: (offer.genre || "Music").trim().slice(0, 64),
    art: offer.art?.trim() ? offer.art.trim().slice(0, 512) : null,
    trackCount: Math.max(
      1,
      Math.min(50, Math.round(offer.tracks?.length || offer.trackCount || 1)),
    ),
  };
}

function sanitizeStringArray(raw: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const cleaned = item.trim().slice(0, maxLen);
    if (!cleaned) continue;
    const lower = cleaned.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    out.push(cleaned);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function sanitizeTasteProfile(raw: unknown): StudentTasteProfile {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_TASTE_PROFILE };
  }
  const rec = raw as Partial<StudentTasteProfile>;
  return {
    topGenres: sanitizeStringArray(rec.topGenres, 8, 48),
    topArtists: sanitizeStringArray(rec.topArtists, 10, 80),
    preferredDecades: sanitizeStringArray(rec.preferredDecades, 5, 16),
    recentSeeds: sanitizeStringArray(rec.recentSeeds, 10, 120),
  };
}

export function sanitizeDailyStoreState(
  raw: unknown,
  currentDateKey = getLocalDateKey(),
): DailyStoreState {
  if (!raw || typeof raw !== "object") {
    return createDefaultDailyStoreState(currentDateKey);
  }
  const rec = raw as Partial<DailyStoreState>;
  const rawDate =
    typeof rec.dateKey === "string" && /^\d{4}-\d{2}-\d{2}$/.test(rec.dateKey)
      ? rec.dateKey
      : currentDateKey;
  const wildcardUsedDate =
    typeof rec.wildcardUsedDate === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(rec.wildcardUsedDate)
      ? rec.wildcardUsedDate
      : null;
  const lockedToday = wildcardUsedDate === currentDateKey;

  const rawManualRefreshCount =
    typeof rec.manualRefreshCount === "number" && Number.isFinite(rec.manualRefreshCount)
      ? Math.max(0, Math.min(MAX_DAILY_STORE_MANUAL_REFRESHES, Math.floor(rec.manualRefreshCount)))
      : 0;

  if (rawDate !== currentDateKey) {
    return {
      dateKey: currentDateKey,
      purchasedOfferIds: [],
      wildcardUsedDate: lockedToday ? currentDateKey : null,
      lockedWildcard: lockedToday
        ? sanitizeLockedWildcardAlbum(rec.lockedWildcard)
        : null,
      manualRefreshCount: 0,
    };
  }

  return {
    dateKey: currentDateKey,
    purchasedOfferIds: sanitizeStringArray(rec.purchasedOfferIds, 12, 96),
    wildcardUsedDate: lockedToday ? currentDateKey : null,
    lockedWildcard: lockedToday
      ? sanitizeLockedWildcardAlbum(rec.lockedWildcard)
      : null,
    manualRefreshCount: rawManualRefreshCount,
  };
}

function pushPriorityValues(
  incoming: string[],
  existing: string[],
  maxItems: number,
  maxLen: number,
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const val of [...incoming, ...existing]) {
    const cleaned = val.trim().slice(0, maxLen);
    if (!cleaned) continue;
    const lower = cleaned.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    out.push(cleaned);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function mergeTracksIntoTasteProfile(
  current: StudentTasteProfile,
  tracks: readonly Track[],
): { profile: StudentTasteProfile; changed: boolean } {
  const newGenres: string[] = [];
  const newArtists: string[] = [];
  const newDecades: string[] = [];
  const newSeeds: string[] = [];

  for (const track of tracks.slice(0, 12)) {
    if (track.genre?.trim()) {
      newGenres.push(track.genre.trim());
    }
    if (
      track.artist?.trim() &&
      track.artist.trim().toLowerCase() !== "unknown artist" &&
      track.artist.trim().toLowerCase() !== "independent artist"
    ) {
      newArtists.push(track.artist.trim());
    }
    const yearNum = Number.parseInt(track.year || "", 10);
    if (Number.isFinite(yearNum) && yearNum >= 1950 && yearNum <= 2030) {
      newDecades.push(`${Math.floor(yearNum / 10) * 10}s`);
    }
    if (track.title?.trim() && track.artist?.trim()) {
      newSeeds.push(`${track.artist.trim()} - ${track.title.trim()}`);
    }
  }

  if (
    newGenres.length === 0 &&
    newArtists.length === 0 &&
    newDecades.length === 0 &&
    newSeeds.length === 0
  ) {
    return { profile: current, changed: false };
  }

  const next: StudentTasteProfile = {
    topGenres: pushPriorityValues(newGenres, current.topGenres, 8, 48),
    topArtists: pushPriorityValues(newArtists, current.topArtists, 10, 80),
    preferredDecades: pushPriorityValues(newDecades, current.preferredDecades, 5, 16),
    recentSeeds: pushPriorityValues(newSeeds, current.recentSeeds, 10, 120),
  };

  const changed =
    JSON.stringify(next.topGenres) !== JSON.stringify(current.topGenres) ||
    JSON.stringify(next.topArtists) !== JSON.stringify(current.topArtists) ||
    JSON.stringify(next.preferredDecades) !== JSON.stringify(current.preferredDecades) ||
    JSON.stringify(next.recentSeeds) !== JSON.stringify(current.recentSeeds);

  return { profile: next, changed };
}

const VALID_PATTERN_TYPES = new Set<VinylPatternType>([
  "solid",
  "marble",
  "swirl",
  "split",
  "pinwheel",
  "color-in-color",
  "splatter",
  "snowflake",
  "picture-disc",
  "liquid",
]);

const VALID_FINISH_TYPES = new Set<VinylFinishType>([
  "opaque",
  "translucent",
  "clear",
  "smoke",
  "frosted",
  "milky",
  "metallic",
]);

function sanitizeHexList(raw: unknown, max = 6): string[] | null {
  if (!Array.isArray(raw)) return null;
  const cleaned = raw
    .filter((c): c is string => typeof c === "string" && /^#[0-9a-fA-F]{3,8}$/.test(c))
    .slice(0, max);
  return cleaned.length > 0 ? cleaned : null;
}

export function sanitizePictureDiscUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 45_000) return null;
  if (/^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  if (/^https:\/\/[^\s]+$/.test(trimmed) && trimmed.length <= 512) {
    return trimmed;
  }
  return null;
}

export function sanitizeAlbumPressing(raw: unknown): AlbumPressingSpec {
  const fallback: AlbumPressingSpec = { ...CLASSIC_BLACK_PRESSING };
  if (!raw || typeof raw !== "object") return fallback;
  const rec = raw as Partial<AlbumPressingSpec>;
  const pressingType: VinylPressingType | null =
    rec.pressingType === "liquid" ||
    rec.pressingType === "splatter" ||
    rec.pressingType === "color"
      ? rec.pressingType
      : null;
  const splatterStyle: VinylSplatterStyle | null =
    rec.splatterStyle === "starburst" ||
    rec.splatterStyle === "streaks" ||
    rec.splatterStyle === "speckled" ||
    rec.splatterStyle === "multicolor"
      ? rec.splatterStyle
      : null;
  const patternType: VinylPatternType | null =
    typeof rec.patternType === "string" &&
    VALID_PATTERN_TYPES.has(rec.patternType as VinylPatternType)
      ? (rec.patternType as VinylPatternType)
      : null;
  const finish: VinylFinishType | null =
    typeof rec.finish === "string" &&
    VALID_FINISH_TYPES.has(rec.finish as VinylFinishType)
      ? (rec.finish as VinylFinishType)
      : null;
  const pictureDiscUrl = sanitizePictureDiscUrl(rec.pictureDiscUrl);

  return {
    pressingType,
    primaryHex:
      typeof rec.primaryHex === "string" && /^#[0-9a-fA-F]{3,8}$/.test(rec.primaryHex)
        ? rec.primaryHex
        : fallback.primaryHex,
    secondaryHex:
      typeof rec.secondaryHex === "string" && /^#[0-9a-fA-F]{3,8}$/.test(rec.secondaryHex)
        ? rec.secondaryHex
        : null,
    colors: sanitizeHexList(rec.colors, 6),
    patternType,
    finish,
    splatterColors: sanitizeHexList(rec.splatterColors, 5),
    splatterStyle,
    isTranslucent: Boolean(rec.isTranslucent),
    editionLabel:
      typeof rec.editionLabel === "string" && rec.editionLabel.trim()
        ? rec.editionLabel.trim().slice(0, 80)
        : fallback.editionLabel,
    ...(pictureDiscUrl ? { pictureDiscUrl } : {}),
  };
}

export function sanitizeCustomPressingsList(raw: unknown): AlbumPressingSpec[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry) => entry && typeof entry === "object")
    .slice(0, 16)
    .map((entry) => sanitizeAlbumPressing(entry));
}

export function sortUnlockedPressingTiers(raw: unknown): VinylPressingTier[] {
  const set = new Set<VinylPressingTier>(["black"]);
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (
        item === "black" ||
        item === "color" ||
        item === "translucent" ||
        item === "splatter" ||
        item === "liquid"
      ) {
        set.add(item);
      }
    }
  }
  return PRESSING_TIER_ORDER.filter((tier) => set.has(tier));
}

export function getNextLockedPressingTier(
  unlockedTiers: readonly VinylPressingTier[],
  availableTiers: readonly VinylPressingTier[] = PRESSING_TIER_ORDER,
): VinylPressingTier | null {
  const set = new Set<VinylPressingTier>(["black", ...unlockedTiers]);
  const availableSet = new Set<VinylPressingTier>(["black", ...availableTiers]);
  for (const tier of PRESSING_TIER_ORDER) {
    if (!availableSet.has(tier)) continue;
    if (!set.has(tier)) return tier;
  }
  return null;
}

export function inferPressingPattern(item: {
  patternType?: VinylPatternType | null;
  pressingType?: VinylPressingType | null;
  label?: string | null;
  vinylColorLabel?: string | null;
  editionLabel?: string | null;
}): VinylPatternType | null {
  if (item.patternType) return item.patternType;
  if (item.pressingType === "liquid") return "liquid";
  if (item.pressingType === "splatter") return "splatter";
  const label = (item.label ?? item.vinylColorLabel ?? item.editionLabel ?? "").trim();
  if (!label) return null;
  if (/\b(liquid|blood[\s-]?fill|water[\s-]?fill|milkshake|oil[\s-]?fill)\b/i.test(label)) {
    return "liquid";
  }
  if (/\b(splatter|confetti)\b/i.test(label)) return "splatter";
  if (/\b(pinwheel|quad(?:rant)?|pie\s*slice)\b/i.test(label)) return "pinwheel";
  if (/\b(half[-\s]*(?:and|&|\/)[-\s]*half|bi-?colou?r|tri-?colou?r|split|a-?side\s*\/?\s*b-?side)\b/i.test(label)) {
    return "split";
  }
  if (/\b(colou?r[-\s]*in[-\s]*colou?r|moon\s*phase|eclipse)\b/i.test(label)) {
    return "color-in-color";
  }
  if (/\b(swirl|cornetto|tie[-\s]*dye|spiral)\b/i.test(label)) return "swirl";
  if (/\b(marbl(?:e|ed|ing)|galaxy|nebula|smoke\s*marble)\b/i.test(label)) return "marble";
  return null;
}

export function getPressingRarityScore(item: {
  tier?: VinylPressingTier;
  pressingType?: VinylPressingType | null;
  patternType?: VinylPatternType | null;
  finish?: VinylFinishType | null;
  isTranslucent?: boolean;
  primaryHex?: string | null;
  vinylColorHex?: string | null;
  label?: string | null;
  vinylColorLabel?: string | null;
  editionLabel?: string | null;
  vaultTag?: string | null;
  pressingPhotoUrl?: string | null;
  artUrl?: string | null;
  source?: string | null;
}): number {
  const pattern = inferPressingPattern(item);
  const label = (item.label ?? item.vinylColorLabel ?? item.editionLabel ?? "").trim();
  const hex = (item.primaryHex ?? item.vinylColorHex ?? "").toUpperCase();

  let base = 100; // Classic Black fallback
  if (item.pressingType === "liquid" || pattern === "liquid" || item.tier === "liquid") {
    base = 500;
  } else if (
    pattern === "picture-disc" ||
    Boolean((item as { pictureDiscUrl?: string | null }).pictureDiscUrl)
  ) {
    base = 490;
  } else if (pattern === "snowflake") {
    base = 485;
  } else if (item.pressingType === "splatter" || pattern === "splatter" || item.tier === "splatter") {
    base = 460;
  } else if (pattern === "pinwheel") {
    base = 440;
  } else if (pattern === "split") {
    base = 430;
  } else if (pattern === "swirl") {
    base = 420;
  } else if (pattern === "color-in-color") {
    base = 410;
  } else if (pattern === "marble") {
    base = 400;
  } else {
    const isBlack =
      !item.pressingType &&
      (hex === "#16121F" ||
        hex === "#181422" ||
        /\b(classic black|180g black|standard black|black vinyl)\b/i.test(label));
    if (isBlack) {
      base = 100;
    } else {
      const translucentHex =
        hex === "#CFE2F4" ||
        hex === "#C9DDF2" ||
        hex === "#DCE9F7" ||
        hex === "#E5ECF6" ||
        hex === "#9CE2CB" ||
        hex === "#86EFAC";
      const translucentText =
        /\b(clear|transparent|translucent|crystal|frosted|coke bottle|milky|see[- ]?through|smoky|smoke|ice)\b/i.test(
          label,
        );
      const isTrans =
        item.isTranslucent === true ||
        item.finish === "clear" ||
        item.finish === "translucent" ||
        item.finish === "smoke" ||
        item.finish === "frosted" ||
        item.finish === "milky" ||
        translucentHex ||
        translucentText ||
        item.tier === "translucent";
      if (isTrans) {
        base =
          item.finish === "clear"
            ? 320
            : item.finish === "smoke"
              ? 316
              : item.finish === "frosted"
                ? 314
                : item.finish === "milky"
                  ? 312
                  : 310;
      } else {
        base = item.finish === "metallic" ? 225 : 200;
      }
    }
  }

  let bonus = 0;
  if (item.isTranslucent && base >= 400 && base < 500) bonus += 3;
  if (item.vaultTag) bonus += 4;
  if (item.pressingPhotoUrl) bonus += 2;
  if (item.artUrl) bonus += 1;
  if (item.source && item.source !== "standard" && item.source !== "auto") bonus += 1;
  return base + bonus;
}

export function getPressingRarityShortLabel(item: {
  tier?: VinylPressingTier;
  pressingType?: VinylPressingType | null;
  patternType?: VinylPatternType | null;
  finish?: VinylFinishType | null;
  isTranslucent?: boolean;
  primaryHex?: string | null;
  vinylColorHex?: string | null;
  label?: string | null;
  vinylColorLabel?: string | null;
  editionLabel?: string | null;
  pictureDiscUrl?: string | null;
}): string {
  const score = getPressingRarityScore(item);
  if (score >= 500) return "Liquid";
  if (inferPressingPattern(item) === "picture-disc" || Boolean(item.pictureDiscUrl)) {
    return "Picture Disc";
  }
  if (inferPressingPattern(item) === "snowflake") return "Snowflake";
  if (score >= 460) return "Splatter";
  if (score >= 400) {
    const p = inferPressingPattern(item);
    if (p === "pinwheel") return "Pinwheel";
    if (p === "split") return "Split";
    if (p === "swirl") return "Swirl";
    if (p === "color-in-color") return "Color-in-Color";
    if (p === "marble") return "Marble";
    return "Pattern";
  }
  if (score >= 300) {
    if (item.finish === "clear") return "Clear";
    if (item.finish === "smoke") return "Smoke";
    if (item.finish === "frosted") return "Frosted";
    if (item.finish === "milky") return "Milky";
    return "Translucent";
  }
  if (score >= 200) {
    return item.finish === "metallic" ? "Metallic" : "Color";
  }
  return "180g Black";
}

export function classifyPressingTier(item: {
  tier?: VinylPressingTier;
  pressingType?: VinylPressingType | null;
  patternType?: VinylPatternType | null;
  finish?: VinylFinishType | null;
  isTranslucent?: boolean;
  primaryHex?: string | null;
  vinylColorHex?: string | null;
  label?: string | null;
  vinylColorLabel?: string | null;
  editionLabel?: string | null;
}): VinylPressingTier {
  if (
    item.tier === "black" ||
    item.tier === "color" ||
    item.tier === "translucent" ||
    item.tier === "splatter" ||
    item.tier === "liquid"
  ) {
    return item.tier;
  }
  const pattern = inferPressingPattern(item);
  if (item.pressingType === "liquid" || pattern === "liquid") return "liquid";
  if (item.pressingType === "splatter" || pattern === "splatter") return "splatter";

  const label = (item.label ?? item.vinylColorLabel ?? item.editionLabel ?? "").trim();
  const hex = (item.primaryHex ?? item.vinylColorHex ?? "").toUpperCase();
  if (
    !item.pressingType &&
    (!pattern || pattern === "solid") &&
    (hex === "#16121F" ||
      hex === "#181422" ||
      /\b(classic black|180g black|standard black|black vinyl)\b/i.test(label))
  ) {
    return "black";
  }

  const translucentHex =
    hex === "#CFE2F4" ||
    hex === "#C9DDF2" ||
    hex === "#DCE9F7" ||
    hex === "#E5ECF6" ||
    hex === "#9CE2CB" ||
    hex === "#86EFAC";
  const translucentText =
    /\b(clear|transparent|translucent|crystal|frosted|coke bottle|milky|see[- ]?through|smoky|smoke|ice)\b/i.test(
      label,
    );
  if (
    item.isTranslucent === true ||
    item.finish === "clear" ||
    item.finish === "translucent" ||
    item.finish === "smoke" ||
    item.finish === "frosted" ||
    item.finish === "milky" ||
    translucentHex ||
    translucentText
  ) {
    return "translucent";
  }
  return "color";
}

function normalizeTextSegment(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\((?:deluxe|expanded|bonus|explicit|clean|remaster(?:ed)?|anniversary|edition|version|single|ep|lp)[^)]*\)/gi, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\s+-\s+(?:single|ep|deluxe.*)$/gi, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function normalizeAlbumLookupKey(artist: string, title: string): string {
  const cleanArtist = normalizeTextSegment(
    artist.split(/\b(?:feat\.?|ft\.?|featuring|,|&)\b/i)[0] || artist,
  );
  const cleanTitle = normalizeTextSegment(title);
  return `${cleanArtist}::${cleanTitle}`;
}

function hashSlug(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function isTrackOwnedInAlbum(
  album: Pick<CollectedAlbum, "tracks">,
  track: Pick<Track, "id" | "title">,
): boolean {
  const targetTitle = normalizeTextSegment(track.title);
  return album.tracks.some((owned) => {
    if (owned.id === track.id) return true;
    return targetTitle.length > 0 && normalizeTextSegment(owned.title) === targetTitle;
  });
}

export function findMatchingCollectedAlbum(
  collectedAlbums: readonly CollectedAlbum[],
  target: { collectionId?: string; artist: string; title: string },
): CollectedAlbum | null {
  if (target.collectionId) {
    const byId = collectedAlbums.find(
      (a) => a.collectionId === target.collectionId,
    );
    if (byId) return byId;
  }
  const targetKey = normalizeAlbumLookupKey(target.artist, target.title);
  if (!targetKey || targetKey === "::") return null;
  const exact = collectedAlbums.find(
    (a) => normalizeAlbumLookupKey(a.artist, a.title) === targetKey,
  );
  if (exact) return exact;

  const cleanTargetTitle = normalizeTextSegment(target.title);
  if (cleanTargetTitle) {
    const cleanTargetArtist = normalizeTextSegment(target.artist);
    const compilationMatch = collectedAlbums.find((a) => {
      const cleanAlbumArtist = normalizeTextSegment(a.artist);
      const isCompilation =
        cleanAlbumArtist === "various artists" ||
        cleanTargetArtist === "various artists";
      return isCompilation && normalizeTextSegment(a.title) === cleanTargetTitle;
    });
    if (compilationMatch) return compilationMatch;
  }
  return null;
}

export function isSameAlbumIdentity(
  a: { collectionId?: string; artist: string; title: string },
  b: { collectionId?: string; artist: string; title: string },
): boolean {
  if (
    a.collectionId &&
    b.collectionId &&
    !a.collectionId.startsWith("starter-") &&
    !b.collectionId.startsWith("starter-") &&
    a.collectionId === b.collectionId
  ) {
    return true;
  }
  const keyA = normalizeAlbumLookupKey(a.artist, a.title);
  const keyB = normalizeAlbumLookupKey(b.artist, b.title);
  return Boolean(keyA && keyA !== "::" && keyA === keyB);
}

export function calculateAlbumDiscount(
  offer: {
    collectionId: string;
    artist: string;
    title: string;
    price: number;
    trackCount: number;
    tracks?: readonly Track[];
  },
  collectedAlbums: readonly CollectedAlbum[],
): {
  basePrice: number;
  finalPrice: number;
  ownedTrackCount: number;
  totalTrackCount: number;
  isOwnedFull: boolean;
  hasOwnedTracks: boolean;
  matchedAlbum: CollectedAlbum | null;
} {
  const matchedAlbum = findMatchingCollectedAlbum(collectedAlbums, {
    collectionId: offer.collectionId,
    artist: offer.artist,
    title: offer.title,
  });
  const totalTrackCount = Math.max(
    1,
    offer.tracks?.length || offer.trackCount || matchedAlbum?.totalAlbumTracks || 1,
  );
  const minAllowedPrice = totalTrackCount <= 3 ? SINGLE_TRACK_PRICE : 30;
  const basePrice = Math.max(
    minAllowedPrice,
    Math.min(50, Math.round(offer.price || 40)),
  );
  const isOwnedFull = Boolean(matchedAlbum?.isFullAlbum);

  let ownedTrackCount = 0;
  if (matchedAlbum) {
    if (offer.tracks && offer.tracks.length > 0) {
      ownedTrackCount = offer.tracks.filter((t) =>
        isTrackOwnedInAlbum(matchedAlbum, t),
      ).length;
      if (ownedTrackCount === 0 && matchedAlbum.tracks.length > 0) {
        ownedTrackCount = Math.min(totalTrackCount, matchedAlbum.tracks.length);
      }
    } else {
      ownedTrackCount = Math.min(totalTrackCount, matchedAlbum.tracks.length);
    }
  }

  if (isOwnedFull) {
    return {
      basePrice,
      finalPrice: 0,
      ownedTrackCount: totalTrackCount,
      totalTrackCount,
      isOwnedFull: true,
      hasOwnedTracks: true,
      matchedAlbum,
    };
  }

  if (matchedAlbum && ownedTrackCount > 0) {
    const remainingRatio =
      Math.max(0, totalTrackCount - ownedTrackCount) / totalTrackCount;
    const rawDiscounted = Math.round(basePrice * remainingRatio);
    const finalPrice = Math.max(5, Math.min(basePrice - 5, rawDiscounted));
    return {
      basePrice,
      finalPrice,
      ownedTrackCount,
      totalTrackCount,
      isOwnedFull: false,
      hasOwnedTracks: true,
      matchedAlbum,
    };
  }

  return {
    basePrice,
    finalPrice: basePrice,
    ownedTrackCount: 0,
    totalTrackCount,
    isOwnedFull: false,
    hasOwnedTracks: false,
    matchedAlbum: null,
  };
}

export function groupTracksIntoStarterAlbums(
  tracks: readonly Track[],
  uid: string,
  existingAlbums: readonly CollectedAlbum[],
  startShelfOrder: number,
): CollectedAlbum[] {
  const cleanTracks = sanitizePortableTracks(tracks);
  if (cleanTracks.length === 0) return [];

  const groups = new Map<string, Track[]>();
  for (const track of cleanTracks) {
    const albumName =
      track.album && track.album.trim() && !/^(single|unknown album)$/i.test(track.album.trim())
        ? track.album.trim()
        : track.title.trim();
    const key = normalizeAlbumLookupKey(track.artist, albumName);
    const list = groups.get(key) ?? [];
    list.push(track);
    groups.set(key, list);
  }

  const created: CollectedAlbum[] = [];
  let orderOffset = Math.max(0, Math.floor(startShelfOrder));

  for (const [key, groupTracks] of groups.entries()) {
    const lead = groupTracks[0];
    const albumTitle =
      lead.album && lead.album.trim() && !/^(single|unknown album)$/i.test(lead.album.trim())
        ? lead.album.trim().slice(0, 160)
        : lead.title.trim().slice(0, 160);
    const artistName = (lead.artist || "Independent Artist").trim().slice(0, 160);
    const alreadyExists = existingAlbums.some(
      (a) =>
        normalizeAlbumLookupKey(a.artist, a.title) === key ||
        groupTracks.every((gt) => isTrackOwnedInAlbum(a, gt)),
    );
    if (alreadyExists) continue;

    const dedupedTracks: Track[] = [];
    const seenTrackTitles = new Set<string>();
    for (const gt of groupTracks) {
      const nt = normalizeTextSegment(gt.title) || gt.id;
      if (seenTrackTitles.has(nt)) continue;
      seenTrackTitles.add(nt);
      dedupedTracks.push(gt);
    }
    if (dedupedTracks.length === 0) continue;

    const hash = hashSlug(key);
    const collectionId = `starter-${hash}`;
    const docId = `album-${collectionId}`;
    const art = dedupedTracks.find((t) => t.art)?.art ?? null;
    const year = dedupedTracks.find((t) => t.year)?.year ?? "";
    const genre = dedupedTracks.find((t) => t.genre)?.genre ?? "Pop";

    created.push({
      id: docId,
      uid,
      collectionId,
      title: albumTitle,
      artist: artistName,
      year,
      genre,
      art,
      trackCount: dedupedTracks.length,
      totalAlbumTracks: dedupedTracks.length,
      tracks: dedupedTracks,
      pressing: { ...CLASSIC_BLACK_PRESSING },
      unlockedPressingTiers: ["black"],
      isFullAlbum: false,
      pricePaid: 0,
      source: "starter-playlist",
      isPinned: false,
      shelfOrder: orderOffset++,
      personalNote: "",
      purchasedAtMs: Date.now(),
    });
  }

  return created;
}

export function pressingVariantToSpec(variant: PressingVariant): AlbumPressingSpec {
  const cleanPic = sanitizePictureDiscUrl(variant.pictureDiscUrl);
  return {
    pressingType: variant.pressingType,
    primaryHex: variant.primaryHex,
    secondaryHex: variant.secondaryHex,
    colors: variant.colors ?? null,
    patternType: variant.patternType ?? null,
    finish: variant.finish ?? null,
    splatterColors: variant.splatterColors ?? null,
    splatterStyle: variant.splatterStyle ?? null,
    isTranslucent: Boolean(variant.isTranslucent),
    editionLabel: variant.label,
    ...(cleanPic ? { pictureDiscUrl: cleanPic } : {}),
  };
}

export function isSamePressingSpec(
  a: AlbumPressingSpec,
  b: AlbumPressingSpec,
): boolean {
  return (
    a.editionLabel.trim().toLowerCase() === b.editionLabel.trim().toLowerCase() &&
    (a.pressingType ?? null) === (b.pressingType ?? null) &&
    (a.patternType ?? null) === (b.patternType ?? null) &&
    (a.finish ?? null) === (b.finish ?? null) &&
    a.primaryHex.toUpperCase() === b.primaryHex.toUpperCase() &&
    (a.secondaryHex?.toUpperCase() ?? null) === (b.secondaryHex?.toUpperCase() ?? null) &&
    (a.pictureDiscUrl ?? null) === (b.pictureDiscUrl ?? null)
  );
}

export function buildCustomPressingVariantsForAlbum(
  album: CollectedAlbum,
  fallbackArtUrl?: string | null,
): PressingVariant[] {
  const specs: AlbumPressingSpec[] =
    Array.isArray(album.customPressings) && album.customPressings.length > 0
      ? album.customPressings
      : album.source === "promo-custom"
        ? [album.pressing]
        : [];
  if (specs.length === 0) return [];

  return specs.map((p, idx) => {
    const cleanPic = sanitizePictureDiscUrl(p.pictureDiscUrl);
    return {
      id: `custom-${album.id}-${idx}`,
      label: p.editionLabel,
      pressingType: p.pressingType,
      tier: classifyPressingTier(p),
      primaryHex: p.primaryHex,
      secondaryHex: p.secondaryHex,
      colors: p.colors ?? null,
      patternType: p.patternType ?? null,
      finish: p.finish ?? null,
      splatterColors: p.splatterColors ?? null,
      splatterStyle: p.splatterStyle ?? null,
      isTranslucent: Boolean(p.isTranslucent),
      format: cleanPic ? 'Custom 12" Picture Disc' : 'Custom 12" Exclusive LP',
      vaultTag: "Exclusive Custom",
      artUrl: album.art ?? fallbackArtUrl ?? null,
      pressingPhotoUrl: null,
      pictureDiscUrl: cleanPic,
      source: "promo-custom",
    };
  });
}

export function buildFiveTierPressingVariants(
  discInfo: Partial<DiscArtMetadata> | null | undefined,
  _artist: string,
  _album: string,
  artUrl?: string | null,
): {
  byTier: Record<VinylPressingTier, PressingVariant[]>;
  all: PressingVariant[];
} {
  const byTier: Record<VinylPressingTier, PressingVariant[]> = {
    black: [],
    color: [],
    translucent: [],
    splatter: [],
    liquid: [],
  };

  const candidates: PressingVariant[] = [...(discInfo?.variants ?? [])];
  if (
    discInfo?.vinylColorHex ||
    discInfo?.vinylColorLabel ||
    discInfo?.pressingType
  ) {
    candidates.unshift({
      id: "discogs-primary",
      label: discInfo.vinylColorLabel || "Discogs Pressing",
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
      artUrl: discInfo.discArtUrl ?? artUrl ?? null,
      pressingPhotoUrl: discInfo.pressingPhotoUrl ?? null,
      source: discInfo.source || "discogs",
    });
  }

  const normalizePressingLabelKey = (
    label: string,
    tier: VinylPressingTier,
  ): string => {
    if (tier === "black") return "classic-black";
    const stripped = label
      .toLowerCase()
      .replace(
        /\b(vinyl|lp|12"|7"|10"|180g|edition|pressing|limited|exclusive|record|disc|coloured|colored|colour|color)\b/g,
        " ",
      )
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
    return stripped || label.toLowerCase().trim();
  };

  const seenByTier = new Map<VinylPressingTier, Map<string, number>>();
  for (const tier of PRESSING_TIER_ORDER) {
    seenByTier.set(tier, new Map<string, number>());
  }

  const PICTURE_DISC_EXCLUDE_RE = /\b(?:pic(?:ture)?[\s-]?disc|zoetrope|image\s+vinyl)\b/i;

  for (const raw of candidates) {
    if (!raw || !raw.label) continue;
    if (
      !raw.pictureDiscUrl &&
      raw.source !== "promo-custom" &&
      PICTURE_DISC_EXCLUDE_RE.test(`${raw.label} ${raw.format ?? ""}`)
    ) {
      continue;
    }
    const tier = classifyPressingTier(raw);
    const vaultNorm = (raw.vaultTag || "").toLowerCase().trim();
    const dedupe =
      tier === "black"
        ? vaultNorm
          ? `black|${vaultNorm}`
          : "classic-black"
        : `${normalizePressingLabelKey(raw.label, tier)}|${vaultNorm}|${raw.patternType ?? "solid"}|${raw.finish ?? "opaque"}|${(raw.primaryHex || "").toLowerCase()}`;
    const seen = seenByTier.get(tier)!;
    const existingIdx = seen.get(dedupe);
    const normalizedVariant: PressingVariant = {
      ...raw,
      tier,
      artUrl: raw.artUrl ?? artUrl ?? null,
    };
    if (existingIdx !== undefined) {
      const existing = byTier[tier][existingIdx];
      const existingRichness = (existing.vaultTag ? 2 : 0) + (existing.artUrl ? 1 : 0);
      const nextRichness = (normalizedVariant.vaultTag ? 2 : 0) + (normalizedVariant.artUrl ? 1 : 0);
      if (nextRichness > existingRichness) {
        byTier[tier][existingIdx] = {
          ...normalizedVariant,
          artUrl: normalizedVariant.artUrl ?? existing.artUrl,
          vaultTag: normalizedVariant.vaultTag ?? existing.vaultTag,
        };
      }
      continue;
    }
    seen.set(dedupe, byTier[tier].length);
    byTier[tier].push(normalizedVariant);
  }

  if (byTier.black.length === 0) {
    byTier.black.push({
      id: "tier-black-180g",
      label: CLASSIC_BLACK_PRESSING.editionLabel,
      pressingType: null,
      tier: "black",
      primaryHex: CLASSIC_BLACK_PRESSING.primaryHex,
      secondaryHex: null,
      splatterColors: null,
      splatterStyle: null,
      isTranslucent: false,
      format: '180g 12" Vinyl LP',
      vaultTag: null,
      artUrl: discInfo?.discArtUrl ?? artUrl ?? null,
      source: "standard",
    });
  }

  for (const tier of PRESSING_TIER_ORDER) {
    if (byTier[tier].length > 1) {
      byTier[tier].sort(
        (a, b) => getPressingRarityScore(b) - getPressingRarityScore(a),
      );
    }
  }

  const all: PressingVariant[] = [
    ...byTier.liquid,
    ...byTier.splatter,
    ...byTier.translucent,
    ...byTier.color,
    ...byTier.black,
  ].sort((a, b) => getPressingRarityScore(b) - getPressingRarityScore(a));
  return { byTier, all };
}

export function buildTierPressingSpec(
  tier: VinylPressingTier,
  discInfo: Partial<DiscArtMetadata> | null | undefined,
  artist: string,
  album: string,
): AlbumPressingSpec {
  const { byTier } = buildFiveTierPressingVariants(discInfo, artist, album);
  const top = byTier[tier][0] ?? byTier.black[0];
  return pressingVariantToSpec(top);
}

export function resolveTrackPressingAccess(
  track: Track | null,
  collectedAlbums: readonly CollectedAlbum[],
  rawDiscInfo: DiscArtMetadata | null | undefined,
  preferredAlbumId?: string | null,
): {
  matchedAlbum: CollectedAlbum | null;
  isFullAlbum: boolean;
  unlockedTiers: VinylPressingTier[];
  nextLockedTier: VinylPressingTier | null;
  fiveTierData: ReturnType<typeof buildFiveTierPressingVariants>;
  effectiveDiscInfo: DiscArtMetadata | null;
} {
  if (!track) {
    return {
      matchedAlbum: null,
      isFullAlbum: false,
      unlockedTiers: [...PRESSING_TIER_ORDER],
      nextLockedTier: null,
      fiveTierData: buildFiveTierPressingVariants(null, "", ""),
      effectiveDiscInfo: null,
    };
  }

  const preferredAlbum = preferredAlbumId
    ? collectedAlbums.find((album) => album.id === preferredAlbumId) ?? null
    : null;
  const preferredMatchesTrack =
    preferredAlbum &&
    (isTrackOwnedInAlbum(preferredAlbum, track) ||
      normalizeAlbumLookupKey(preferredAlbum.artist, preferredAlbum.title) ===
        normalizeAlbumLookupKey(track.artist, track.album || track.title));

  const matchedAlbum =
    (preferredMatchesTrack ? preferredAlbum : null) ??
    findMatchingCollectedAlbum(collectedAlbums, {
      artist: track.artist,
      title: track.album || track.title,
    }) ??
    collectedAlbums.find((album) => isTrackOwnedInAlbum(album, track)) ??
    null;

  const isFullAlbum = Boolean(matchedAlbum?.isFullAlbum);

  if (isWinterGiftEntry(matchedAlbum, track)) {
    const giftFiveTier = buildWinterGiftFiveTierData(
      matchedAlbum?.art ?? track.art,
    );
    const [giftVariant, whiteVariant] = giftFiveTier.all;
    const isWhiteEquipped =
      matchedAlbum &&
      (matchedAlbum.pressing.editionLabel.toLowerCase() ===
        whiteVariant.label.toLowerCase() ||
        (matchedAlbum.pressing.patternType === "solid" &&
          matchedAlbum.pressing.primaryHex.toUpperCase() ===
            whiteVariant.primaryHex.toUpperCase()));
    const activeDefault = isWhiteEquipped ? whiteVariant : giftVariant;

    return {
      matchedAlbum,
      isFullAlbum,
      unlockedTiers: ["color", "translucent"],
      nextLockedTier: null,
      fiveTierData: giftFiveTier,
      effectiveDiscInfo: {
        discArtUrl: activeDefault.artUrl ?? matchedAlbum?.art ?? track.art ?? null,
        pressingPhotoUrl: null,
        vinylColorHex: activeDefault.primaryHex,
        vinylSecondaryHex: activeDefault.secondaryHex,
        colors: activeDefault.colors ?? null,
        patternType: activeDefault.patternType ?? null,
        finish: activeDefault.finish ?? null,
        splatterColors: null,
        splatterStyle: null,
        isTranslucent: activeDefault.isTranslucent,
        vinylColorLabel: activeDefault.label,
        pressingType: activeDefault.pressingType,
        pressingFormat: activeDefault.format,
        source: "discogs",
        variants: giftFiveTier.all,
      },
    };
  }

  const unlockedTiers: VinylPressingTier[] = [...PRESSING_TIER_ORDER];
  const unlockedSet = new Set<VinylPressingTier>(unlockedTiers);

  const baseFiveTierData = buildFiveTierPressingVariants(
    rawDiscInfo,
    track.artist,
    track.album || track.title,
    track.art,
  );

  // Include user-owned exclusive custom variants attached to this release (and any legacy promo-custom docs)
  const matchingAlbumsForCustom = collectedAlbums.filter(
    (album) =>
      album.id === matchedAlbum?.id ||
      (album.source === "promo-custom" &&
        (isTrackOwnedInAlbum(album, track) ||
          normalizeAlbumLookupKey(album.artist, album.title) ===
            normalizeAlbumLookupKey(track.artist, track.album || track.title))),
  );
  const customPromoVariants: PressingVariant[] = [];
  const seenCustomKeys = new Set<string>();
  for (const album of matchingAlbumsForCustom) {
    for (const variant of buildCustomPressingVariantsForAlbum(album, track.art)) {
      const dedupeKey = `${variant.label.toLowerCase()}|${variant.patternType ?? ""}|${variant.primaryHex.toLowerCase()}|${variant.pictureDiscUrl ?? ""}`;
      if (seenCustomKeys.has(dedupeKey)) continue;
      seenCustomKeys.add(dedupeKey);
      customPromoVariants.push(variant);
    }
  }

  const fiveTierData: ReturnType<typeof buildFiveTierPressingVariants> =
    customPromoVariants.length > 0
      ? {
          byTier: {
            black: [...customPromoVariants.filter((v) => v.tier === "black"), ...baseFiveTierData.byTier.black],
            color: [...customPromoVariants.filter((v) => v.tier === "color"), ...baseFiveTierData.byTier.color],
            translucent: [
              ...customPromoVariants.filter((v) => v.tier === "translucent"),
              ...baseFiveTierData.byTier.translucent,
            ],
            splatter: [
              ...customPromoVariants.filter((v) => v.tier === "splatter"),
              ...baseFiveTierData.byTier.splatter,
            ],
            liquid: [
              ...customPromoVariants.filter((v) => v.tier === "liquid"),
              ...baseFiveTierData.byTier.liquid,
            ],
          },
          all: [...customPromoVariants, ...baseFiveTierData.all],
        }
      : baseFiveTierData;
  const nextLockedTier = null;

  const unlockedVariantsRaw = fiveTierData.all.filter((v) =>
    unlockedSet.has(classifyPressingTier(v)),
  );
  const unlockedVariants = unlockedVariantsRaw;

  const matchedEquippedCustomVariant = matchedAlbum
    ? customPromoVariants.find((v) =>
        isSamePressingSpec(pressingVariantToSpec(v), matchedAlbum.pressing),
      )
    : undefined;

  // Pick the equipped custom variant on the original album first, else highest-rarity unlocked variant
  const rarestUnlocked = unlockedVariants[0] ?? fiveTierData.byTier.black[0];
  let activeDefault: PressingVariant | undefined =
    matchedEquippedCustomVariant ?? rarestUnlocked;
  if (
    !matchedEquippedCustomVariant &&
    matchedAlbum &&
    rarestUnlocked &&
    getPressingRarityScore(matchedAlbum.pressing) >=
      getPressingRarityScore(rarestUnlocked)
  ) {
    const albumTier = classifyPressingTier(matchedAlbum.pressing);
    const discogsMatch = fiveTierData.byTier[albumTier].find(
      (v) =>
        v.label.toLowerCase() === matchedAlbum.pressing.editionLabel.toLowerCase() ||
        v.source === "discogs" ||
        v.source === "web-search" ||
        v.source === "musicbrainz",
    );
    activeDefault = discogsMatch ?? rarestUnlocked;
  }

  const effectiveDiscInfo: DiscArtMetadata = activeDefault
    ? {
        discArtUrl: activeDefault.artUrl ?? rawDiscInfo?.discArtUrl ?? null,
        pressingPhotoUrl:
          activeDefault.pressingPhotoUrl ?? rawDiscInfo?.pressingPhotoUrl ?? null,
        pictureDiscUrl: activeDefault.pictureDiscUrl ?? null,
        vinylColorHex: activeDefault.primaryHex,
        vinylSecondaryHex: activeDefault.secondaryHex,
        colors: activeDefault.colors ?? null,
        patternType: activeDefault.patternType ?? null,
        finish: activeDefault.finish ?? null,
        splatterColors: activeDefault.splatterColors ?? null,
        splatterStyle: activeDefault.splatterStyle ?? null,
        isTranslucent: activeDefault.isTranslucent,
        vinylColorLabel: activeDefault.label,
        pressingType: activeDefault.pressingType,
        pressingFormat: activeDefault.format,
        source:
          activeDefault.source === "musicbrainz" ||
          activeDefault.source === "web-search" ||
          activeDefault.source === "discogs"
            ? activeDefault.source
            : "discogs",
        variants: unlockedVariants,
      }
    : {
        discArtUrl: rawDiscInfo?.discArtUrl ?? null,
        pressingPhotoUrl: rawDiscInfo?.pressingPhotoUrl ?? null,
        pictureDiscUrl: null,
        vinylColorHex: CLASSIC_BLACK_PRESSING.primaryHex,
        vinylSecondaryHex: null,
        colors: CLASSIC_BLACK_PRESSING.colors ?? ["#16121F"],
        patternType: "solid",
        finish: "opaque",
        splatterColors: null,
        splatterStyle: null,
        isTranslucent: false,
        vinylColorLabel: CLASSIC_BLACK_PRESSING.editionLabel,
        pressingType: null,
        pressingFormat: '180g 12" Vinyl LP',
        source: "discogs",
        variants: unlockedVariants,
      };

  const effectiveFiveTierData = fiveTierData;

  return {
    matchedAlbum,
    isFullAlbum,
    unlockedTiers,
    nextLockedTier,
    fiveTierData: effectiveFiveTierData,
    effectiveDiscInfo,
  };
}

export function sanitizeCollectedAlbum(
  raw: Record<string, unknown>,
  fallbackId: string,
  fallbackUid: string,
): CollectedAlbum | null {
  const title = typeof raw.title === "string" ? raw.title.trim().slice(0, 160) : "";
  const artist = typeof raw.artist === "string" ? raw.artist.trim().slice(0, 160) : "";
  const collectionId =
    typeof raw.collectionId === "string" && raw.collectionId.trim()
      ? raw.collectionId.trim().slice(0, 64)
      : fallbackId;
  const isPlaylistDisc =
    fallbackId === PLAYLIST_2026_ALBUM_ID ||
    collectionId === PLAYLIST_2026_COLLECTION_ID;
  const maxTrackCap = isPlaylistDisc ? MAX_PLAYLIST_DISC_TRACKS : 50;
  const tracks = sanitizePortableTracks(raw.tracks, maxTrackCap);
  if (!title || !artist || tracks.length === 0) return null;

  const source: CollectedAlbum["source"] =
    raw.source === "wildcard" ||
    raw.source === "starter-playlist" ||
    raw.source === "single-tracks" ||
    raw.source === "streak-milestone" ||
    raw.source === "winter-gift" ||
    raw.source === "promo-custom"
      ? raw.source
      : "daily-pick";

  const isFullAlbum =
    typeof raw.isFullAlbum === "boolean"
      ? raw.isFullAlbum
      : source === "daily-pick" ||
        source === "wildcard" ||
        source === "streak-milestone" ||
        source === "winter-gift" ||
        source === "promo-custom";

  const rawTrackCount = Number(raw.trackCount ?? tracks.length);
  const trackCount = isPlaylistDisc
    ? Number.isFinite(rawTrackCount)
      ? Math.max(
          tracks.length,
          Math.min(MAX_PLAYLIST_DISC_TRACKS, Math.round(rawTrackCount)),
        )
      : tracks.length
    : tracks.length;
  const rawTotal = Number(raw.totalAlbumTracks ?? trackCount);
  const totalAlbumTracks = Number.isFinite(rawTotal)
    ? Math.max(trackCount, Math.min(maxTrackCap, Math.round(rawTotal)))
    : trackCount;

  const isFreeSource =
    source === "starter-playlist" ||
    source === "streak-milestone" ||
    source === "winter-gift" ||
    source === "promo-custom";

  const rawPrice = Number(raw.pricePaid ?? (isFreeSource ? 0 : 40));
  const pricePaid = Number.isFinite(rawPrice)
    ? Math.max(0, Math.min(500, Math.round(rawPrice)))
    : isFreeSource
      ? 0
      : 40;

  const unlockedPressingTiers = isFullAlbum
    ? [...PRESSING_TIER_ORDER]
    : sortUnlockedPressingTiers(raw.unlockedPressingTiers);

  const customPressings = sanitizeCustomPressingsList(raw.customPressings);

  return {
    id: fallbackId,
    uid: typeof raw.uid === "string" && raw.uid.trim() ? raw.uid.trim() : fallbackUid,
    collectionId,
    title,
    artist,
    year: typeof raw.year === "string" ? raw.year.trim().slice(0, 16) : "",
    genre: typeof raw.genre === "string" ? raw.genre.trim().slice(0, 64) : "Music",
    art:
      typeof raw.art === "string" && raw.art.trim()
        ? isPlaylistDisc
          ? sanitizePlaylistCoverArt(raw.art)
          : normalizeWinterGiftArt(raw.art.trim().slice(0, 512))
        : source === "winter-gift"
          ? WINTER_GIFT_SLEEVE_IMAGE
          : null,
    trackCount,
    totalAlbumTracks,
    tracks,
    pressing: sanitizeAlbumPressing(raw.pressing),
    ...(customPressings.length > 0 ? { customPressings } : {}),
    unlockedPressingTiers,
    isFullAlbum,
    pricePaid,
    source,
    isPinned: Boolean(raw.isPinned),
    shelfOrder:
      typeof raw.shelfOrder === "number" && Number.isFinite(raw.shelfOrder)
        ? Math.max(0, Math.floor(raw.shelfOrder))
        : 0,
    personalNote:
      typeof raw.personalNote === "string" ? raw.personalNote.slice(0, 500) : "",
    ...(Array.isArray(raw.milestoneStamps)
      ? { milestoneStamps: sanitizeMilestoneStamps(raw.milestoneStamps) }
      : {}),
    purchasedAtMs:
      typeof raw.purchasedAtMs === "number" && Number.isFinite(raw.purchasedAtMs)
        ? raw.purchasedAtMs
        : Date.now(),
  };
}

export function loadCachedDailyStore(
  dateKey: string,
  options?: { uid?: string; hasSignals?: boolean; tasteSignature?: string },
): RecordStoreOffer[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DAILY_STORE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      dateKey?: string;
      uid?: string;
      hasSignals?: boolean;
      tasteSignature?: string;
      offers?: RecordStoreOffer[];
      savedAt?: number;
    };
    if (
      parsed.dateKey !== dateKey ||
      !Array.isArray(parsed.offers) ||
      parsed.offers.length === 0
    ) {
      return null;
    }
    if (options?.uid && parsed.uid && parsed.uid !== options.uid) {
      return null;
    }
    if (options?.hasSignals && parsed.hasSignals === false) {
      return null;
    }
    if (
      options?.tasteSignature &&
      parsed.tasteSignature &&
      parsed.tasteSignature !== options.tasteSignature
    ) {
      return null;
    }
    return parsed.offers;
  } catch {
    return null;
  }
}

export function saveCachedDailyStore(
  dateKey: string,
  offers: RecordStoreOffer[],
  options?: { uid?: string; tasteSignature?: string; hasSignals?: boolean },
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      DAILY_STORE_CACHE_KEY,
      JSON.stringify({
        dateKey,
        uid: options?.uid || "guest",
        tasteSignature: options?.tasteSignature || "",
        hasSignals: Boolean(options?.hasSignals),
        offers,
        savedAt: Date.now(),
      }),
    );
  } catch {
    // Ignore storage quota issues
  }
}

export function clearCachedDailyStore(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(DAILY_STORE_CACHE_KEY);
    window.localStorage.removeItem("airroom-daily-store-v2");
  } catch {
    // Ignore storage issues
  }
}

function addWeightedEntry(
  map: Map<string, { label: string; score: number }>,
  rawLabel: string | undefined | null,
  weight: number,
  maxLen: number,
): void {
  const cleaned = (rawLabel || "").trim().slice(0, maxLen);
  if (!cleaned) return;
  const lower = cleaned.toLowerCase();
  if (
    lower === "unknown artist" ||
    lower === "independent artist" ||
    lower === "various artists" ||
    lower === "music" ||
    lower === "studio"
  ) {
    return;
  }
  const existing = map.get(lower);
  if (existing) {
    existing.score += weight;
  } else {
    map.set(lower, { label: cleaned, score: weight });
  }
}

export function buildDailyStorePersonalizationSignals(params: {
  collectedAlbums: readonly CollectedAlbum[];
  savedStations: readonly Pick<SavedStation, "tracks">[];
  boothTracks: readonly Track[];
  tasteProfile: StudentTasteProfile;
}): {
  ownedCollectionIds: string[];
  ownedAlbumKeys: string[];
  previousBuys: DailyStorePurchaseSignal[];
  librarySignals: DailyStoreLibrarySignal;
  effectiveTasteProfile: StudentTasteProfile;
  tasteSignature: string;
  hasSignals: boolean;
} {
  const ownedCollectionIdSet = new Set<string>();
  const ownedAlbumKeySet = new Set<string>();

  for (const album of params.collectedAlbums) {
    const excludeFromDaily =
      album.isFullAlbum ||
      album.source === "starter-playlist" ||
      album.source === "streak-milestone" ||
      album.source === "winter-gift";
    if (!excludeFromDaily) continue;
    if (album.collectionId?.trim()) {
      ownedCollectionIdSet.add(album.collectionId.trim());
    }
    const key = normalizeAlbumLookupKey(album.artist, album.title);
    if (key && key !== "::") {
      ownedAlbumKeySet.add(key);
    }
  }

  const buyAlbums = params.collectedAlbums
    .filter(
      (a) =>
        a.source === "daily-pick" ||
        a.source === "wildcard" ||
        a.source === "single-tracks" ||
        (a.pricePaid ?? 0) > 0,
    )
    .sort((a, b) => (b.purchasedAtMs || 0) - (a.purchasedAtMs || 0));

  const previousBuys: DailyStorePurchaseSignal[] = buyAlbums.slice(0, 24).map((a) => ({
    collectionId: a.collectionId,
    title: a.title.slice(0, 140),
    artist: a.artist.slice(0, 140),
    genre: a.genre?.slice(0, 64),
    year: a.year?.slice(0, 16),
    source: a.source,
    isFullAlbum: a.isFullAlbum,
    purchasedAtMs: a.purchasedAtMs,
  }));

  const artistScores = new Map<string, { label: string; score: number }>();
  const genreScores = new Map<string, { label: string; score: number }>();
  const decadeScores = new Map<string, { label: string; score: number }>();
  const libraryAlbums: Array<{ title: string; artist: string; genre?: string; year?: string }> = [];
  const seenLibAlbums = new Set<string>();
  const recentTracks: string[] = [];
  const seenRecentTracks = new Set<string>();

  const pushRecentSeed = (artist: string, title: string) => {
    const cleanArtist = artist.trim();
    const cleanTitle = title.trim();
    if (!cleanArtist || !cleanTitle) return;
    const seed = `${cleanArtist} - ${cleanTitle}`.slice(0, 120);
    const key = seed.toLowerCase();
    if (seenRecentTracks.has(key) || recentTracks.length >= 16) return;
    seenRecentTracks.add(key);
    recentTracks.push(seed);
  };

  for (const buy of buyAlbums) {
    const weight = buy.isFullAlbum ? 4 : 2.5;
    addWeightedEntry(artistScores, buy.artist, weight, 80);
    addWeightedEntry(genreScores, buy.genre, weight, 48);
    const y = Number.parseInt(buy.year || "", 10);
    if (Number.isFinite(y) && y >= 1950 && y <= 2030) {
      addWeightedEntry(decadeScores, `${Math.floor(y / 10) * 10}s`, weight, 16);
    }
  }

  for (const album of params.collectedAlbums) {
    const isBuy =
      album.source === "daily-pick" ||
      album.source === "wildcard" ||
      album.source === "single-tracks";
    if (!isBuy) {
      addWeightedEntry(artistScores, album.artist, 2.2, 80);
      addWeightedEntry(genreScores, album.genre, 2, 48);
      const y = Number.parseInt(album.year || "", 10);
      if (Number.isFinite(y) && y >= 1950 && y <= 2030) {
        addWeightedEntry(decadeScores, `${Math.floor(y / 10) * 10}s`, 1.5, 16);
      }
    }
    const albumKey = normalizeAlbumLookupKey(album.artist, album.title);
    if (albumKey && albumKey !== "::" && !seenLibAlbums.has(albumKey) && libraryAlbums.length < 24) {
      seenLibAlbums.add(albumKey);
      libraryAlbums.push({
        title: album.title.slice(0, 140),
        artist: album.artist.slice(0, 140),
        genre: album.genre?.slice(0, 48),
        year: album.year?.slice(0, 16),
      });
    }
    for (const tr of album.tracks.slice(0, 2)) {
      pushRecentSeed(tr.artist || album.artist, tr.title);
    }
  }

  for (const station of params.savedStations) {
    for (const tr of station.tracks) {
      addWeightedEntry(artistScores, tr.artist, 1.5, 80);
      addWeightedEntry(genreScores, tr.genre, 1.5, 48);
      const y = Number.parseInt(tr.year || "", 10);
      if (Number.isFinite(y) && y >= 1950 && y <= 2030) {
        addWeightedEntry(decadeScores, `${Math.floor(y / 10) * 10}s`, 1, 16);
      }
      if (tr.album?.trim() && !/^(single|unknown album)$/i.test(tr.album.trim())) {
        const key = normalizeAlbumLookupKey(tr.artist, tr.album);
        if (key && key !== "::" && !seenLibAlbums.has(key) && libraryAlbums.length < 24) {
          seenLibAlbums.add(key);
          libraryAlbums.push({
            title: tr.album.trim().slice(0, 140),
            artist: tr.artist.trim().slice(0, 140),
            genre: tr.genre?.slice(0, 48),
            year: tr.year?.slice(0, 16),
          });
        }
      }
      pushRecentSeed(tr.artist, tr.title);
    }
  }

  for (const tr of params.boothTracks) {
    addWeightedEntry(artistScores, tr.artist, 1.2, 80);
    addWeightedEntry(genreScores, tr.genre, 1.2, 48);
    const y = Number.parseInt(tr.year || "", 10);
    if (Number.isFinite(y) && y >= 1950 && y <= 2030) {
      addWeightedEntry(decadeScores, `${Math.floor(y / 10) * 10}s`, 1, 16);
    }
    pushRecentSeed(tr.artist, tr.title);
  }

  params.tasteProfile.topArtists.forEach((a, idx) =>
    addWeightedEntry(artistScores, a, Math.max(0.5, 1.4 - idx * 0.1), 80),
  );
  params.tasteProfile.topGenres.forEach((g, idx) =>
    addWeightedEntry(genreScores, g, Math.max(0.5, 1.4 - idx * 0.1), 48),
  );
  params.tasteProfile.preferredDecades.forEach((d, idx) =>
    addWeightedEntry(decadeScores, d, Math.max(0.4, 1 - idx * 0.1), 16),
  );
  for (const seed of params.tasteProfile.recentSeeds) {
    const cleaned = seed.trim().slice(0, 120);
    if (cleaned && !seenRecentTracks.has(cleaned.toLowerCase()) && recentTracks.length < 16) {
      seenRecentTracks.add(cleaned.toLowerCase());
      recentTracks.push(cleaned);
    }
  }

  const sortRanked = (map: Map<string, { label: string; score: number }>, max: number) =>
    Array.from(map.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, max)
      .map((entry) => entry.label);

  const rankedArtists = sortRanked(artistScores, 16);
  const rankedGenres = sortRanked(genreScores, 10);
  const rankedDecades = sortRanked(decadeScores, 5);

  const effectiveTasteProfile: StudentTasteProfile = {
    topGenres: rankedGenres.slice(0, 8),
    topArtists: rankedArtists.slice(0, 10),
    preferredDecades: rankedDecades.slice(0, 5),
    recentSeeds: recentTracks.slice(0, 10),
  };

  const librarySignals: DailyStoreLibrarySignal = {
    artists: rankedArtists,
    genres: rankedGenres,
    albums: libraryAlbums,
    recentTracks,
  };

  const hasSignals =
    previousBuys.length > 0 ||
    librarySignals.artists.length > 0 ||
    librarySignals.genres.length > 0 ||
    librarySignals.albums.length > 0 ||
    librarySignals.recentTracks.length > 0;

  const ownedAlbumKeys = Array.from(ownedAlbumKeySet);
  const ownedCollectionIds = Array.from(ownedCollectionIdSet);

  const sigRaw = [
    ...previousBuys.slice(0, 8).map((b) => `${b.artist}:${b.title}`),
    ...rankedArtists.slice(0, 8),
    ...rankedGenres.slice(0, 6),
    ...ownedAlbumKeys.slice(0, 12),
  ]
    .join("|")
    .toLowerCase();

  return {
    ownedCollectionIds,
    ownedAlbumKeys,
    previousBuys,
    librarySignals,
    effectiveTasteProfile,
    tasteSignature: hashSlug(sigRaw),
    hasSignals,
  };
}

export function reorderShelfAlbums(
  albums: CollectedAlbum[],
  albumId: string,
  direction: "earlier" | "later",
): { nextAlbums: CollectedAlbum[]; changedPairs: Array<{ id: string; shelfOrder: number }> } {
  const sorted = [...albums].sort((a, b) => a.shelfOrder - b.shelfOrder);
  const idx = sorted.findIndex((a) => a.id === albumId);
  if (idx === -1) return { nextAlbums: albums, changedPairs: [] };

  const targetIdx = direction === "earlier" ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= sorted.length) {
    return { nextAlbums: albums, changedPairs: [] };
  }

  const copy = [...sorted];
  const [moved] = copy.splice(idx, 1);
  copy.splice(targetIdx, 0, moved);

  const normalized = copy.map((item, i) => ({
    ...item,
    shelfOrder: i,
  }));

  const changedPairs = normalized
    .filter((item, i) => sorted[i]?.id !== item.id || albums.find((orig) => orig.id === item.id)?.shelfOrder !== item.shelfOrder)
    .map((item) => ({ id: item.id, shelfOrder: item.shelfOrder }));

  return { nextAlbums: normalized, changedPairs };
}

export function normalizeLibraryTrackKey(title: string, artist: string): string {
  const cleanTitle = normalizeTextSegment(title) || title.trim().toLowerCase();
  const cleanArtist = normalizeTextSegment(artist) || artist.trim().toLowerCase();
  return `${cleanTitle}::${cleanArtist}`;
}

export function extractOwnedLibraryTracks(
  collectedAlbums: readonly CollectedAlbum[],
): Track[] {
  const orderedAlbums = [...collectedAlbums].sort(
    (a, b) => a.shelfOrder - b.shelfOrder,
  );
  const indexByKey = new Map<string, number>();
  const list: Track[] = [];

  for (const album of orderedAlbums) {
    for (const rawTrack of album.tracks) {
      const title = rawTrack.title.trim();
      if (!title) continue;
      const artist = rawTrack.artist.trim() || album.artist.trim() || "Unknown Artist";
      const key = normalizeLibraryTrackKey(title, artist);
      const enriched: Track = {
        ...rawTrack,
        title,
        artist,
        album: rawTrack.album?.trim() || album.title,
        year: rawTrack.year?.trim() || album.year,
        genre: rawTrack.genre?.trim() || album.genre,
        art: rawTrack.art || album.art || null,
      };

      const existingIdx = indexByKey.get(key);
      if (existingIdx !== undefined) {
        const current = list[existingIdx];
        const currentPlayableScore =
          (current.youtubeId ? 2 : 0) + (current.preview ? 1 : 0);
        const nextPlayableScore =
          (enriched.youtubeId ? 2 : 0) + (enriched.preview ? 1 : 0);
        if (nextPlayableScore > currentPlayableScore) {
          list[existingIdx] = enriched;
        }
        continue;
      }

      indexByKey.set(key, list.length);
      list.push(enriched);
    }
  }

  return list;
}

export function isTrackOwnedInLibrary(
  collectedAlbums: readonly CollectedAlbum[],
  track: Pick<Track, "id" | "title" | "artist">,
): boolean {
  const targetTitle = normalizeTextSegment(track.title);
  const targetArtist = normalizeTextSegment(track.artist);
  if (!targetTitle && !track.id) return false;

  for (const album of collectedAlbums) {
    for (const owned of album.tracks) {
      if (track.id && owned.id === track.id) return true;
      const ownedTitle = normalizeTextSegment(owned.title);
      if (!targetTitle || ownedTitle !== targetTitle) continue;
      if (!targetArtist) return true;
      const ownedArtist = normalizeTextSegment(owned.artist || album.artist);
      if (ownedArtist === targetArtist) return true;
    }
  }
  return false;
}

export function searchOwnedLibraryTracks(
  collectedAlbums: readonly CollectedAlbum[],
  query: string,
  limit = 8,
): Track[] {
  const library = extractOwnedLibraryTracks(collectedAlbums);
  if (library.length === 0) return [];
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) {
    return library.slice(0, Math.max(1, limit));
  }

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const scored: Array<{ track: Track; score: number }> = [];

  for (const track of library) {
    const titleLower = track.title.toLowerCase();
    const artistLower = track.artist.toLowerCase();
    const albumLower = (track.album || "").toLowerCase();
    const combined = `${titleLower} ${artistLower} ${albumLower}`;

    let score = 0;
    if (titleLower === trimmed) score += 140;
    else if (titleLower.startsWith(trimmed)) score += 100;
    else if (titleLower.includes(trimmed)) score += 65;

    if (artistLower === trimmed) score += 90;
    else if (artistLower.startsWith(trimmed)) score += 55;
    else if (artistLower.includes(trimmed)) score += 35;

    if (albumLower.includes(trimmed)) score += 20;

    if (
      score === 0 &&
      tokens.length > 1 &&
      tokens.every((token) => combined.includes(token))
    ) {
      score += 25;
    }

    if (score > 0) {
      const playableBonus = track.youtubeId || track.preview ? 5 : 0;
      scored.push({ track, score: score + playableBonus });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, Math.max(1, limit)).map((entry) => entry.track);
}

export function pickAutoDjLibraryTracks(
  collectedAlbums: readonly CollectedAlbum[],
  currentQueueTracks: readonly Track[],
  options: {
    count?: number;
    useYoutube?: boolean;
    randomFn?: () => number;
  } = {},
): Track[] {
  const count = Math.max(1, Math.min(12, Math.floor(options.count ?? 4)));
  const useYoutube = options.useYoutube ?? true;
  const randomFn = options.randomFn ?? Math.random;

  const library = extractOwnedLibraryTracks(collectedAlbums);
  if (library.length === 0) return [];

  const existingKeys = new Set(
    currentQueueTracks.map((t) => normalizeLibraryTrackKey(t.title, t.artist)),
  );

  const candidates = library.filter((track) => {
    const key = normalizeLibraryTrackKey(track.title, track.artist);
    if (existingKeys.has(key)) return false;
    if (track.isLocalFile) return Boolean(track.preview);
    if (!useYoutube) return Boolean(track.preview);
    return true;
  });

  if (candidates.length === 0) return [];

  const recentWindow = currentQueueTracks.slice(-8);
  const recentGenres = new Set(
    recentWindow
      .map((t) => (t.genre || "").trim().toLowerCase())
      .filter(Boolean),
  );
  const lastArtist = normalizeTextSegment(
    recentWindow[recentWindow.length - 1]?.artist || "",
  );

  const scored = candidates.map((track) => {
    const trackGenre = (track.genre || "").trim().toLowerCase();
    const trackArtist = normalizeTextSegment(track.artist);
    let score = randomFn() * 3;
    if (trackGenre && recentGenres.has(trackGenre)) score += 2;
    if (lastArtist && trackArtist && trackArtist !== lastArtist) score += 1.5;
    if (track.preview || track.youtubeId) score += 1;
    return { track, score };
  });

  scored.sort((a, b) => b.score - a.score);

  // Interleave artists when possible so Auto-DJ doesn't stack identical artists back-to-back
  const picked: Track[] = [];
  const deferred: Track[] = [];
  let prevPickedArtist = lastArtist;

  for (const { track } of scored) {
    if (picked.length >= count) break;
    const artistNorm = normalizeTextSegment(track.artist);
    if (prevPickedArtist && artistNorm === prevPickedArtist) {
      deferred.push(track);
      continue;
    }
    picked.push(track);
    prevPickedArtist = artistNorm;
  }

  for (const track of deferred) {
    if (picked.length >= count) break;
    picked.push(track);
  }

  const stamp = Date.now();
  return picked.map((track, idx) => ({
    ...track,
    id: `autodj-${stamp}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
  }));
}

