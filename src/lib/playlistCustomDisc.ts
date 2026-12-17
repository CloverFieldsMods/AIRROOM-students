import { compressSquareImageFile } from "./imageCompression.ts";
import { sanitizePortableTracks } from "./savedStations.ts";
import type {
  AlbumPressingSpec,
  CollectedAlbum,
  Track,
  VinylPressingTier,
} from "../types.ts";

export const PLAYLIST_2026_CODE = "PLAYLIST_2026";
export const PLAYLIST_2026_ALBUM_ID = "playlist-disc-2026";
export const PLAYLIST_2026_COLLECTION_ID = "playlist-disc-2026";
export const MAX_PLAYLIST_DISC_TRACKS = 1000;
export const TRACK_CHUNK_SIZE = 50;
export const OVERFLOW_TRACK_CHUNK_SIZE = 100;
export const MAX_PLAYLIST_COVER_DATA_URL_CHARS = 45_000;

const SAFE_COVER_DATA_URL_RE =
  /^data:image\/(?:webp|jpeg);base64,[A-Za-z0-9+/=]+$/i;

const ALL_PRESSING_TIERS: VinylPressingTier[] = [
  "black",
  "color",
  "translucent",
  "splatter",
  "liquid",
];

export function isPlaylist2026PromoCode(rawCode: string): boolean {
  return rawCode.trim().toUpperCase() === PLAYLIST_2026_CODE;
}

export function isPlaylistCustomDiscAlbum(
  album:
    | (Pick<CollectedAlbum, "id" | "collectionId"> & {
        source?: CollectedAlbum["source"];
      })
    | null
    | undefined,
): boolean {
  if (!album) return false;
  return (
    album.id === PLAYLIST_2026_ALBUM_ID ||
    album.collectionId === PLAYLIST_2026_COLLECTION_ID
  );
}

export function sanitizePlaylistCoverArt(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (SAFE_COVER_DATA_URL_RE.test(trimmed)) {
    return trimmed.length <= MAX_PLAYLIST_COVER_DATA_URL_CHARS ? trimmed : null;
  }
  if (trimmed.startsWith("/assets/") && !trimmed.includes("..") && trimmed.length <= 512) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      trimmed.length <= 512
    ) {
      return trimmed;
    }
  } catch {
    return null;
  }
  return null;
}

export async function compressPlaylistCoverImageFile(file: File): Promise<string> {
  return compressSquareImageFile(file, {
    maxChars: 36_000,
    label: "Playlist Disc covers",
  });
}

export function trackDedupeKey(track: Pick<Track, "title" | "artist">): string {
  return `${track.title.trim().toLowerCase()}::${track.artist.trim().toLowerCase()}`;
}

export function mergeTracksUnique(
  existing: readonly Track[],
  incoming: readonly Track[],
  maxTracks = MAX_PLAYLIST_DISC_TRACKS,
): { tracks: Track[]; addedCount: number; skippedDuplicates: number; truncatedByCap: number } {
  const cap = Math.max(1, Math.min(MAX_PLAYLIST_DISC_TRACKS, Math.floor(maxTracks)));
  const cleanExisting = sanitizePortableTracks(existing, cap);
  const cleanIncoming = sanitizePortableTracks(incoming, cap);

  const seen = new Set<string>();
  const merged: Track[] = [];

  for (const t of cleanExisting) {
    const key = trackDedupeKey(t);
    seen.add(key);
    merged.push(t);
    if (merged.length >= cap) break;
  }

  let addedCount = 0;
  let skippedDuplicates = 0;
  let truncatedByCap = 0;

  for (const t of cleanIncoming) {
    const key = trackDedupeKey(t);
    if (seen.has(key)) {
      skippedDuplicates += 1;
      continue;
    }
    if (merged.length >= cap) {
      truncatedByCap += 1;
      continue;
    }
    seen.add(key);
    merged.push(t);
    addedCount += 1;
  }

  return { tracks: merged, addedCount, skippedDuplicates, truncatedByCap };
}

export function dedupeTrackListPreserveOrder(
  tracks: readonly Track[],
  maxTracks = MAX_PLAYLIST_DISC_TRACKS,
): { tracks: Track[]; removedCount: number } {
  const clean = sanitizePortableTracks(tracks, maxTracks);
  const seen = new Set<string>();
  const out: Track[] = [];
  let removedCount = 0;
  for (const t of clean) {
    const key = trackDedupeKey(t);
    if (seen.has(key)) {
      removedCount += 1;
      continue;
    }
    seen.add(key);
    out.push(t);
  }
  return { tracks: out, removedCount };
}

export function extractUniquePlaylistArtwork(
  tracks: readonly Track[],
  maxItems = 24,
): Array<{ url: string; label: string }> {
  const seen = new Set<string>();
  const results: Array<{ url: string; label: string }> = [];
  for (const track of tracks) {
    const art = sanitizePlaylistCoverArt(track.art);
    if (!art || seen.has(art)) continue;
    seen.add(art);
    results.push({
      url: art,
      label: `${track.title}${track.artist ? ` — ${track.artist}` : ""}`,
    });
    if (results.length >= maxItems) break;
  }
  return results;
}

export function inferPlaylistGenre(tracks: readonly Track[]): string {
  const counts = new Map<string, number>();
  for (const track of tracks) {
    const genre = track.genre?.trim();
    if (!genre) continue;
    counts.set(genre, (counts.get(genre) ?? 0) + 1);
  }
  let topGenre = "Custom Mix";
  let topCount = 0;
  for (const [genre, count] of counts.entries()) {
    if (count > topCount) {
      topGenre = genre;
      topCount = count;
    }
  }
  return topGenre.slice(0, 64);
}

export function formatPlaylistTotalDuration(tracks: readonly Track[]): string {
  let totalSec = 0;
  let knownCount = 0;
  for (const track of tracks) {
    if (
      typeof track.durationSec === "number" &&
      Number.isFinite(track.durationSec) &&
      track.durationSec > 0
    ) {
      totalSec += Math.round(track.durationSec);
      knownCount += 1;
    }
  }
  // Estimate 3m20s for tracks without explicit duration metadata if some lack it
  const missingCount = Math.max(0, tracks.length - knownCount);
  const estimated = knownCount === 0 && tracks.length > 0;
  const grandTotalSec = totalSec + missingCount * 200;
  if (grandTotalSec <= 0) return "0m";

  const hours = Math.floor(grandTotalSec / 3600);
  const mins = Math.max(1, Math.round((grandTotalSec % 3600) / 60));
  const prefix = estimated ? "~" : "";
  if (hours > 0) {
    return `${prefix}${hours}h ${mins}m`;
  }
  return `${prefix}${mins}m`;
}

export interface PlaylistTrackChunkRecord {
  chunkId: string;
  chunkIndex: number;
  tracks: Track[];
}

export function splitTracksForFirestore(tracks: readonly Track[]): {
  inlineTracks: Track[];
  overflowChunks: PlaylistTrackChunkRecord[];
  totalTracks: number;
} {
  const cleanAll = sanitizePortableTracks(tracks, MAX_PLAYLIST_DISC_TRACKS);
  const inlineTracks = cleanAll.slice(0, TRACK_CHUNK_SIZE);
  const overflowChunks: PlaylistTrackChunkRecord[] = [];

  for (
    let offset = TRACK_CHUNK_SIZE, chunkIndex = 0;
    offset < cleanAll.length;
    offset += OVERFLOW_TRACK_CHUNK_SIZE, chunkIndex += 1
  ) {
    const chunkTracks = cleanAll.slice(offset, offset + OVERFLOW_TRACK_CHUNK_SIZE);
    if (chunkTracks.length === 0) break;
    overflowChunks.push({
      chunkId: `chunk-${String(chunkIndex).padStart(2, "0")}`,
      chunkIndex,
      tracks: chunkTracks,
    });
  }

  return {
    inlineTracks,
    overflowChunks,
    totalTracks: cleanAll.length,
  };
}

export function stitchAlbumTracks(
  inlineTracks: readonly Track[],
  chunkDocs: ReadonlyArray<{ chunkIndex?: unknown; tracks?: unknown }>,
): Track[] {
  const cleanInline = sanitizePortableTracks(inlineTracks, TRACK_CHUNK_SIZE);
  const sortedChunks = [...chunkDocs]
    .map((doc) => ({
      chunkIndex:
        typeof doc.chunkIndex === "number" && Number.isFinite(doc.chunkIndex)
          ? Math.max(0, Math.floor(doc.chunkIndex))
          : 0,
      tracks: sanitizePortableTracks(doc.tracks, OVERFLOW_TRACK_CHUNK_SIZE),
    }))
    .filter((chunk) => chunk.tracks.length > 0)
    .sort((a, b) => a.chunkIndex - b.chunkIndex);

  const stitched: Track[] = [...cleanInline];
  for (const chunk of sortedChunks) {
    for (const track of chunk.tracks) {
      if (stitched.length >= MAX_PLAYLIST_DISC_TRACKS) break;
      stitched.push(track);
    }
    if (stitched.length >= MAX_PLAYLIST_DISC_TRACKS) break;
  }
  return stitched;
}

export function buildPlaylistCustomAlbum(params: {
  uid: string;
  title: string;
  subtitle: string;
  art: string | null;
  tracks: readonly Track[];
  pressing: AlbumPressingSpec;
  shelfOrder: number;
  genre?: string;
}): CollectedAlbum {
  const cleanTracks = sanitizePortableTracks(
    params.tracks,
    MAX_PLAYLIST_DISC_TRACKS,
  );
  if (cleanTracks.length === 0) {
    throw new Error("Add at least 1 track before creating your playlist disc.");
  }

  const cleanTitle =
    params.title.trim().slice(0, 160) || "My 2026 Study Mix";
  const cleanSubtitle =
    params.subtitle.trim().slice(0, 160) || "Custom Playlist Disc";
  const cleanArt =
    sanitizePlaylistCoverArt(params.art) ??
    extractUniquePlaylistArtwork(cleanTracks, 1)[0]?.url ??
    null;
  const cleanGenre =
    params.genre?.trim().slice(0, 64) || inferPlaylistGenre(cleanTracks);

  return {
    id: PLAYLIST_2026_ALBUM_ID,
    uid: params.uid,
    collectionId: PLAYLIST_2026_COLLECTION_ID,
    title: cleanTitle,
    artist: cleanSubtitle,
    year: "2026",
    genre: cleanGenre,
    art: cleanArt,
    trackCount: cleanTracks.length,
    totalAlbumTracks: cleanTracks.length,
    tracks: cleanTracks,
    pressing: params.pressing,
    customPressings: [params.pressing],
    unlockedPressingTiers: [...ALL_PRESSING_TIERS],
    isFullAlbum: true,
    pricePaid: 0,
    source: "promo-custom",
    isPinned: false,
    shelfOrder: Math.max(0, Math.min(100_000, Math.floor(params.shelfOrder || 0))),
    personalNote: `PLAYLIST_2026 Exclusive · ${params.pressing.editionLabel} · ${cleanTracks.length} tracks`,
    purchasedAtMs: Date.now(),
  };
}

function isTrackOnPlaylistDisc(
  album: Pick<CollectedAlbum, "tracks">,
  track: Pick<Track, "id" | "title">,
): boolean {
  if (!Array.isArray(album.tracks) || album.tracks.length === 0) return true;
  const targetTitle = track.title.trim().toLowerCase();
  return album.tracks.some((owned) => {
    if (owned.id === track.id) return true;
    return targetTitle.length > 0 && owned.title.trim().toLowerCase() === targetTitle;
  });
}

export function resolvePlaylistDiscCoverForTrack(
  track: Track | null | undefined,
  album: Pick<CollectedAlbum, "id" | "collectionId" | "art" | "tracks"> | null | undefined,
): string | null {
  if (!track) return null;
  if (!album || !isPlaylistCustomDiscAlbum(album)) {
    return track.art ?? null;
  }
  const customCover = sanitizePlaylistCoverArt(album.art);
  if (!customCover) {
    return track.art ?? null;
  }
  if (!isTrackOnPlaylistDisc(album, track)) {
    return track.art ?? null;
  }
  return customCover;
}

export function applyPlaylistCustomCoverToTrack(
  track: Track | null | undefined,
  album: Pick<CollectedAlbum, "id" | "collectionId" | "art" | "tracks"> | null | undefined,
): Track | null {
  if (!track) return null;
  const resolvedArt = resolvePlaylistDiscCoverForTrack(track, album);
  if (resolvedArt === (track.art ?? null)) {
    return track;
  }
  return {
    ...track,
    art: resolvedArt,
  };
}

export function applyPlaylistCustomCoverToTracks(
  tracks: readonly Track[],
  album: Pick<CollectedAlbum, "id" | "collectionId" | "art" | "tracks"> | null | undefined,
): Track[] {
  if (!album || !isPlaylistCustomDiscAlbum(album) || !sanitizePlaylistCoverArt(album.art)) {
    return tracks as Track[];
  }
  let changed = false;
  const next = tracks.map((track) => {
    const updated = applyPlaylistCustomCoverToTrack(track, album) ?? track;
    if (updated !== track) changed = true;
    return updated;
  });
  return changed ? next : (tracks as Track[]);
}

