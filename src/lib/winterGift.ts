import type { CSSProperties } from "react";
import type {
  AlbumPressingSpec,
  CollectedAlbum,
  PressingVariant,
  Track,
  VinylPressingTier,
} from "../types.ts";

export const WINTER_GIFT_ALBUM_ID = "winter-gift-billie-eilish-come-out-and-play";
export const WINTER_GIFT_DISC_IMAGE = "/assets/aistudio/image_621efa40.png";
export const LEGACY_WINTER_GIFT_SLEEVE_IMAGE = "/assets/aistudio/image_edf8fe55.png";
export const WINTER_GIFT_SLEEVE_IMAGE = "/assets/come-out-and-play-cover.jpg";

/**
 * Legacy mockup crop style retained strictly for backwards-compatibility if any
 * cached state still references LEGACY_WINTER_GIFT_SLEEVE_IMAGE.
 */
export const WINTER_GIFT_JACKET_IMG_STYLE: CSSProperties = {
  position: "absolute",
  width: "215.6%",
  height: "215.6%",
  maxWidth: "none",
  left: "-73.8%",
  top: "-57.7%",
  objectFit: "cover",
};

export function normalizeWinterGiftArt(art: string | null | undefined): string | null {
  if (!art) return null;
  return art === LEGACY_WINTER_GIFT_SLEEVE_IMAGE ? WINTER_GIFT_SLEEVE_IMAGE : art;
}

export function isWinterGiftJacketImage(art: string | null | undefined): boolean {
  return art === LEGACY_WINTER_GIFT_SLEEVE_IMAGE;
}

export function isWinterGiftAlbum(
  album: Pick<CollectedAlbum, "id" | "collectionId" | "source"> | null | undefined,
): boolean {
  if (!album) return false;
  return (
    album.source === "winter-gift" ||
    album.id === WINTER_GIFT_ALBUM_ID ||
    album.collectionId === WINTER_GIFT_ALBUM_ID
  );
}

export function isWinterGiftEntry(
  matchedAlbum: Pick<CollectedAlbum, "id" | "collectionId" | "source"> | null | undefined,
  track: Pick<Track, "art"> | null | undefined,
): boolean {
  return (
    isWinterGiftAlbum(matchedAlbum) ||
    track?.art === WINTER_GIFT_SLEEVE_IMAGE ||
    track?.art === LEGACY_WINTER_GIFT_SLEEVE_IMAGE
  );
}

export const WINTER_GIFT_PRESSING: AlbumPressingSpec = {
  pressingType: "color",
  primaryHex: "#044497",
  secondaryHex: "#0052B6",
  colors: ["#044497", "#0052B6", "#30467E"],
  patternType: "snowflake",
  finish: "translucent",
  splatterColors: null,
  splatterStyle: null,
  isTranslucent: true,
  editionLabel: 'Snowflake Cobalt 7"',
};

export const WINTER_GIFT_WHITE_PRESSING: AlbumPressingSpec = {
  pressingType: "color",
  primaryHex: "#F4F3EF",
  secondaryHex: "#E3E1DA",
  colors: ["#F4F3EF", "#E3E1DA"],
  patternType: "solid",
  finish: "opaque",
  splatterColors: null,
  splatterStyle: null,
  isTranslucent: false,
  editionLabel: 'White 7"',
};

export function buildWinterGiftPressingVariants(
  artUrl?: string | null,
): PressingVariant[] {
  const resolvedArt = artUrl ?? WINTER_GIFT_SLEEVE_IMAGE;
  return [
    {
      id: "winter-gift-snowflake",
      label: WINTER_GIFT_PRESSING.editionLabel,
      pressingType: WINTER_GIFT_PRESSING.pressingType,
      tier: "translucent",
      primaryHex: WINTER_GIFT_PRESSING.primaryHex,
      secondaryHex: WINTER_GIFT_PRESSING.secondaryHex,
      colors: [...(WINTER_GIFT_PRESSING.colors ?? [])],
      patternType: WINTER_GIFT_PRESSING.patternType ?? "snowflake",
      finish: WINTER_GIFT_PRESSING.finish ?? "translucent",
      splatterColors: null,
      splatterStyle: null,
      isTranslucent: true,
      format: '7" Holiday Etched Single',
      vaultTag: "Winter Gift",
      artUrl: resolvedArt,
      pressingPhotoUrl: null,
      source: "winter-gift",
    },
    {
      id: "winter-gift-white",
      label: WINTER_GIFT_WHITE_PRESSING.editionLabel,
      pressingType: WINTER_GIFT_WHITE_PRESSING.pressingType,
      tier: "color",
      primaryHex: WINTER_GIFT_WHITE_PRESSING.primaryHex,
      secondaryHex: WINTER_GIFT_WHITE_PRESSING.secondaryHex,
      colors: [...(WINTER_GIFT_WHITE_PRESSING.colors ?? [])],
      patternType: WINTER_GIFT_WHITE_PRESSING.patternType ?? "solid",
      finish: WINTER_GIFT_WHITE_PRESSING.finish ?? "opaque",
      splatterColors: null,
      splatterStyle: null,
      isTranslucent: false,
      format: '7" White Vinyl Single',
      vaultTag: 'Holiday 7"',
      artUrl: resolvedArt,
      pressingPhotoUrl: null,
      source: "winter-gift",
    },
  ];
}

export function buildWinterGiftFiveTierData(artUrl?: string | null): {
  byTier: Record<VinylPressingTier, PressingVariant[]>;
  all: PressingVariant[];
} {
  const [giftVariant, whiteVariant] = buildWinterGiftPressingVariants(artUrl);
  return {
    byTier: {
      black: [],
      color: [whiteVariant],
      translucent: [giftVariant],
      splatter: [],
      liquid: [],
    },
    all: [giftVariant, whiteVariant],
  };
}

export const WINTER_GIFT_TRACK: Track = {
  id: "itunes-1442107933-0",
  title: "come out and play",
  artist: "Billie Eilish",
  album: "come out and play - Single",
  year: "2018",
  genre: "Alternative",
  art: WINTER_GIFT_SLEEVE_IMAGE,
  preview:
    "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/e2/c9/33/e2c933b2-6a6c-f0f6-7a75-eb567e40df84/mzaf_162583991867837719.plus.aac.p.m4a",
  youtubeId: "xXFdnHiGwos",
  youtubeCandidates: ["xXFdnHiGwos", "ym7_oefUhmM", "o3resbgWqlY"],
  matched: true,
  durationSec: 212,
};

export function buildWinterGiftAlbum(uid: string, shelfOrder = 0): CollectedAlbum {
  return {
    id: WINTER_GIFT_ALBUM_ID,
    uid,
    collectionId: WINTER_GIFT_ALBUM_ID,
    title: "come out and play",
    artist: "Billie Eilish",
    year: "2018",
    genre: "Alternative",
    art: WINTER_GIFT_SLEEVE_IMAGE,
    trackCount: 1,
    totalAlbumTracks: 1,
    tracks: [{ ...WINTER_GIFT_TRACK }],
    pressing: {
      ...WINTER_GIFT_PRESSING,
      colors: [...(WINTER_GIFT_PRESSING.colors ?? [])],
    },
    unlockedPressingTiers: ["color", "translucent"],
    isFullAlbum: true,
    pricePaid: 0,
    source: "winter-gift",
    isPinned: false,
    shelfOrder: Math.max(0, Math.min(100_000, Math.floor(shelfOrder || 0))),
    personalNote: "Winter Gift · Etched Snowflake Cobalt 7\"",
    purchasedAtMs: Date.now(),
  };
}
