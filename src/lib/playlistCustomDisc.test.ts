import assert from "node:assert/strict";
import test from "node:test";
import { isBetaCustomAlbum } from "./betaCustomVinyl.ts";
import {
  MAX_PLAYLIST_DISC_TRACKS,
  OVERFLOW_TRACK_CHUNK_SIZE,
  PLAYLIST_2026_ALBUM_ID,
  PLAYLIST_2026_COLLECTION_ID,
  TRACK_CHUNK_SIZE,
  applyPlaylistCustomCoverToTrack,
  applyPlaylistCustomCoverToTracks,
  buildPlaylistCustomAlbum,
  dedupeTrackListPreserveOrder,
  extractUniquePlaylistArtwork,
  formatPlaylistTotalDuration,
  inferPlaylistGenre,
  isPlaylist2026PromoCode,
  isPlaylistCustomDiscAlbum,
  mergeTracksUnique,
  resolvePlaylistDiscCoverForTrack,
  sanitizePlaylistCoverArt,
  splitTracksForFirestore,
  stitchAlbumTracks,
} from "./playlistCustomDisc.ts";
import {
  CLASSIC_BLACK_PRESSING,
  sanitizeCollectedAlbum,
} from "./recordStore.ts";
import { sanitizePortableTracks } from "./savedStations.ts";
import type { Track } from "../types.ts";

function makeTrack(index: number, overrides: Partial<Track> = {}): Track {
  return {
    id: `trk-${index}`,
    title: `Track ${index}`,
    artist: `Artist ${index % 25}`,
    album: `Album ${index % 10}`,
    year: "2025",
    genre: index % 2 === 0 ? "Indie Pop" : "Lo-Fi Beats",
    art: `https://example.com/art-${index % 5}.jpg`,
    preview: `https://example.com/prev-${index}.mp3`,
    durationSec: 180,
    ...overrides,
  };
}

test("isPlaylist2026PromoCode recognizes PLAYLIST_2026 case-insensitively", () => {
  assert.equal(isPlaylist2026PromoCode("PLAYLIST_2026"), true);
  assert.equal(isPlaylist2026PromoCode("  playlist_2026 "), true);
  assert.equal(isPlaylist2026PromoCode("Playlist_2026"), true);
  assert.equal(isPlaylist2026PromoCode("PLAYLIST_2025"), false);
  assert.equal(isPlaylist2026PromoCode("BE(T)A_TESTER"), false);
});

test("sanitizePortableTracks keeps 50-track default cap while allowing 1000 explicitly", () => {
  const many = Array.from({ length: 120 }, (_, i) => makeTrack(i));
  assert.equal(sanitizePortableTracks(many).length, 50);
  assert.equal(sanitizePortableTracks(many, MAX_PLAYLIST_DISC_TRACKS).length, 120);

  const overLimit = Array.from({ length: 1100 }, (_, i) => makeTrack(i));
  assert.equal(sanitizePortableTracks(overLimit, MAX_PLAYLIST_DISC_TRACKS).length, 1000);
});

test("mergeTracksUnique and dedupeTrackListPreserveOrder deduplicate without breaking order or cap", () => {
  const existing = [
    makeTrack(1, { title: "Alpha", artist: "Maya" }),
    makeTrack(2, { title: "Beta", artist: "Leo" }),
  ];
  const incoming = [
    makeTrack(3, { title: "alpha", artist: "maya" }), // dup
    makeTrack(4, { title: "Gamma", artist: "Noa" }),
    makeTrack(5, { title: "Delta", artist: "Sol" }),
  ];

  const merged = mergeTracksUnique(existing, incoming, 3);
  assert.equal(merged.tracks.length, 3);
  assert.deepEqual(
    merged.tracks.map((t) => t.title),
    ["Alpha", "Beta", "Gamma"],
  );
  assert.equal(merged.addedCount, 1);
  assert.equal(merged.skippedDuplicates, 1);
  assert.equal(merged.truncatedByCap, 1);

  const deduped = dedupeTrackListPreserveOrder([...existing, ...incoming], 10);
  assert.deepEqual(
    deduped.tracks.map((t) => t.title),
    ["Alpha", "Beta", "Gamma", "Delta"],
  );
  assert.equal(deduped.removedCount, 1);
});

test("extractUniquePlaylistArtwork, inferPlaylistGenre, and formatPlaylistTotalDuration work accurately", () => {
  const list = [
    makeTrack(1, { genre: "Dream Pop", art: "https://example.com/a.jpg", durationSec: 210 }),
    makeTrack(2, { genre: "Synthpop", art: "https://example.com/a.jpg", durationSec: 150 }),
    makeTrack(3, { genre: "Dream Pop", art: "https://example.com/b.jpg", durationSec: 3600 }),
  ];

  const artworks = extractUniquePlaylistArtwork(list);
  assert.deepEqual(
    artworks.map((a) => a.url),
    ["https://example.com/a.jpg", "https://example.com/b.jpg"],
  );
  assert.equal(inferPlaylistGenre(list), "Dream Pop");
  assert.equal(formatPlaylistTotalDuration(list), "1h 6m");
  assert.equal(formatPlaylistTotalDuration([]), "0m");
});

test("splitTracksForFirestore and stitchAlbumTracks handle 50, 51, 135, and 1000 tracks in exact order", () => {
  for (const total of [1, 50, 51, 135, 1000]) {
    const source = Array.from({ length: total }, (_, i) => makeTrack(i));
    const split = splitTracksForFirestore(source);
    assert.equal(split.totalTracks, total);
    assert.equal(split.inlineTracks.length, Math.min(TRACK_CHUNK_SIZE, total));

    const expectedOverflowChunks =
      total <= TRACK_CHUNK_SIZE
        ? 0
        : Math.ceil((total - TRACK_CHUNK_SIZE) / OVERFLOW_TRACK_CHUNK_SIZE);
    assert.equal(split.overflowChunks.length, expectedOverflowChunks);

    // Shuffle chunks out of order to ensure stitchAlbumTracks sorts by chunkIndex
    const reversedChunks = [...split.overflowChunks].reverse();
    const stitched = stitchAlbumTracks(split.inlineTracks, reversedChunks);
    assert.equal(stitched.length, total);
    assert.equal(stitched[0]?.id, "trk-0");
    assert.equal(stitched[total - 1]?.id, `trk-${total - 1}`);
  }
});

test("sanitizePlaylistCoverArt allows bounded compressed WebP/JPEG data URLs and HTTPS URLs", () => {
  const validWebp = "data:image/webp;base64,UklGRh4AAABXRUJQVlA4";
  assert.equal(sanitizePlaylistCoverArt(validWebp), validWebp);
  assert.equal(
    sanitizePlaylistCoverArt("https://cdn.example.com/cover.jpg"),
    "https://cdn.example.com/cover.jpg",
  );
  assert.equal(sanitizePlaylistCoverArt("data:image/svg+xml;base64,abc"), null);
  assert.equal(
    sanitizePlaylistCoverArt(`data:image/webp;base64,${"A".repeat(46_000)}`),
    null,
  );
});

test("buildPlaylistCustomAlbum and sanitizeCollectedAlbum protect normal 50-track limits while lifting PLAYLIST_2026 to 1000", () => {
  const tracks120 = Array.from({ length: 120 }, (_, i) => makeTrack(i));
  const dataUrlCover = "data:image/webp;base64,UklGRh4AAABXRUJQVlA4";

  const customAlbum = buildPlaylistCustomAlbum({
    uid: "user-abc",
    title: "Finals Marathon",
    subtitle: "Alex's Crate",
    art: dataUrlCover,
    tracks: tracks120,
    pressing: { ...CLASSIC_BLACK_PRESSING, editionLabel: "Frost Swirl" },
    shelfOrder: 2,
  });

  assert.equal(customAlbum.id, PLAYLIST_2026_ALBUM_ID);
  assert.equal(customAlbum.collectionId, PLAYLIST_2026_COLLECTION_ID);
  assert.equal(customAlbum.trackCount, 120);
  assert.equal(customAlbum.totalAlbumTracks, 120);
  assert.equal(customAlbum.art, dataUrlCover);
  assert.equal(isPlaylistCustomDiscAlbum(customAlbum), true);
  assert.equal(isBetaCustomAlbum(customAlbum), false);

  const sanitizedCustom = sanitizeCollectedAlbum(
    customAlbum as unknown as Record<string, unknown>,
    PLAYLIST_2026_ALBUM_ID,
    "user-abc",
  );
  assert.ok(sanitizedCustom);
  assert.equal(sanitizedCustom.tracks.length, 120);
  assert.equal(sanitizedCustom.trackCount, 120);
  assert.equal(sanitizedCustom.art, dataUrlCover);

  // Normal album still capped at 50 and strips huge data URL covers
  const sanitizedNormal = sanitizeCollectedAlbum(
    {
      ...customAlbum,
      id: "album-standard",
      collectionId: "123456",
      source: "daily-pick",
      art: dataUrlCover,
    },
    "album-standard",
    "user-abc",
  );
  assert.ok(sanitizedNormal);
  assert.equal(sanitizedNormal.tracks.length, 50);
  assert.equal(sanitizedNormal.trackCount, 50);
  assert.equal(sanitizedNormal.totalAlbumTracks, 50);
});

test("PLAYLIST_2026 custom vinyl cover overrides per-song covers in the Booth without mutating stored tracks", () => {
  const song1 = makeTrack(1, { art: "https://example.com/song-1.jpg" });
  const song2 = makeTrack(2, { art: "https://example.com/song-2.jpg" });
  const autoDjOutsideTrack = makeTrack(99, { art: "https://example.com/outside-dj.jpg" });
  const customCover = "data:image/webp;base64,UklGRh4AAABXRUJQVlA4";

  const customAlbum = buildPlaylistCustomAlbum({
    uid: "user-abc",
    title: "Late Night Focus",
    subtitle: "Custom LP",
    art: customCover,
    tracks: [song1, song2],
    pressing: CLASSIC_BLACK_PRESSING,
    shelfOrder: 0,
  });

  // Stored tracks retain their original song art
  assert.equal(customAlbum.tracks[0]?.art, "https://example.com/song-1.jpg");
  assert.equal(customAlbum.tracks[1]?.art, "https://example.com/song-2.jpg");

  // Booth resolution applies the custom vinyl cover to tracks on the disc
  assert.equal(resolvePlaylistDiscCoverForTrack(song1, customAlbum), customCover);
  const boothTrack1 = applyPlaylistCustomCoverToTrack(song1, customAlbum);
  assert.equal(boothTrack1?.art, customCover);
  assert.equal(boothTrack1?.title, song1.title);
  assert.equal(song1.art, "https://example.com/song-1.jpg");

  const boothQueue = applyPlaylistCustomCoverToTracks(
    [song1, song2, autoDjOutsideTrack],
    customAlbum,
  );
  assert.equal(boothQueue[0]?.art, customCover);
  assert.equal(boothQueue[1]?.art, customCover);
  // Later Auto-DJ songs outside PLAYLIST_2026 keep their own cover art
  assert.equal(boothQueue[2]?.art, "https://example.com/outside-dj.jpg");

  // Standard shelf albums are unchanged
  const standardAlbum = { ...customAlbum, id: "album-regular", collectionId: "999" };
  assert.equal(resolvePlaylistDiscCoverForTrack(song1, standardAlbum), song1.art);
});

