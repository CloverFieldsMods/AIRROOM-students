import type { CSSProperties } from "react";
import type { AlbumPressingSpec, CollectedAlbum, Track } from "../types.ts";

export const WINTER_GIFT_ALBUM_ID = "winter-gift-billie-eilish-come-out-and-play";
export const WINTER_GIFT_DISC_IMAGE = "/assets/aistudio/image_621efa40.png";
export const WINTER_GIFT_SLEEVE_IMAGE = "/assets/aistudio/image_edf8fe55.png";

/**
 * In public/assets/aistudio/image_edf8fe55.png (1600x1600), the square jacket sits at
 * x: 548..1293 (w=746), y: 428..1171 (h=744). Cropping to that region renders ONLY
 * the night-sky winter town sleeve without surrounding white padding.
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

export function isWinterGiftJacketImage(art: string | null | undefined): boolean {
  return art === WINTER_GIFT_SLEEVE_IMAGE;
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
    unlockedPressingTiers: [
      "black",
      "color",
      "translucent",
      "splatter",
      "liquid",
    ],
    isFullAlbum: true,
    pricePaid: 0,
    source: "winter-gift",
    isPinned: false,
    shelfOrder: Math.max(0, Math.min(100_000, Math.floor(shelfOrder || 0))),
    personalNote: "Winter Gift · Etched Snowflake Cobalt 7\"",
    purchasedAtMs: Date.now(),
  };
}
