import assert from "node:assert/strict";
import test from "node:test";
import {
  CLASSIC_BLACK_PRESSING,
  extractOwnedLibraryTracks,
  isTrackOwnedInLibrary,
  pickAutoDjLibraryTracks,
  resolveTrackPressingAccess,
  searchOwnedLibraryTracks,
} from "./recordStore.ts";
import {
  PLAYLIST_2026_ALBUM_ID,
  buildPlaylistCustomAlbum,
  splitTracksForFirestore,
  stitchAlbumTracks,
} from "./playlistCustomDisc.ts";
import {
  appendMilestoneStampBounded,
  buildFirestoreAlbumFields,
  buildFirestoreAlbumTrackChunkFields,
  buildFirestoreStationFields,
  buildFirestoreStudySessionFields,
  createDefaultStudentProfile,
  hydrateCollectedAlbumFromDoc,
  sanitizeDocId,
  sanitizeProfileRecord,
} from "./studentProfileHelpers.ts";
import { readMigratedStorageItem, type StorageLike } from "./storageMigration.ts";
import {
  LEGACY_WINTER_GIFT_SLEEVE_IMAGE,
  WINTER_GIFT_ALBUM_ID,
  WINTER_GIFT_SLEEVE_IMAGE,
  buildWinterGiftAlbum,
  buildWinterGiftFiveTierData,
} from "./winterGift.ts";
import type { CollectedAlbum, SavedStation } from "../types.ts";

test("buildFirestoreStudySessionFields enforces rules invariants for solo and co-op sessions", () => {
  const solo = buildFirestoreStudySessionFields("user123", 25, {
    courseId: "c1",
    courseTitle: "Organic Chemistry",
    examDateIso: "2026-05-12",
    startedHour: 14,
  });

  assert.equal(solo.cleanMinutes, 25);
  assert.equal(solo.baseCoins, 50);
  assert.equal(solo.coopBonusCoins, 0);
  assert.equal(solo.coinsEarned, 50);
  assert.equal(solo.docFields.courseTitle, "Organic Chemistry");
  assert.equal(solo.docFields.examDateIso, "2026-05-12");
  assert.equal("coopBonusCoins" in solo.docFields, false);

  const coop = buildFirestoreStudySessionFields("user123", 30, {
    coopRoomId: "ABC123",
    coopPeerCount: 2,
  });
  assert.equal(coop.baseCoins, 60);
  assert.ok(coop.coopBonusCoins > 0);
  assert.equal(coop.coinsEarned, 60 + coop.coopBonusCoins);
  assert.equal(coop.docFields.coopPeerCount, 2);
});

test("buildFirestoreAlbumFields converts null art to empty string and enforces bounds", () => {
  const album: CollectedAlbum = {
    id: "album-123",
    uid: "user123",
    collectionId: "123",
    title: "Discovery",
    artist: "Daft Punk",
    year: "2001",
    genre: "Electronic",
    art: null,
    trackCount: 1,
    totalAlbumTracks: 14,
    tracks: [
      {
        id: "t1",
        title: "One More Time",
        artist: "Daft Punk",
        album: "Discovery",
        year: "2001",
        genre: "Electronic",
        art: null,
        preview: null,
        youtubeId: "FGBhQbmPwH8",
      },
    ],
    pressing: { ...CLASSIC_BLACK_PRESSING },
    unlockedPressingTiers: ["black"],
    isFullAlbum: false,
    pricePaid: 5,
    source: "single-tracks",
    isPinned: false,
    shelfOrder: 0,
    personalNote: "",
    purchasedAtMs: Date.now(),
  };

  const fields = buildFirestoreAlbumFields(album);
  assert.equal(fields.art, "");
  assert.equal(fields.trackCount, 1);
  assert.equal(fields.totalAlbumTracks, 14);
  assert.equal(typeof fields.pressing, "object");
  assert.ok(Object.keys(fields.pressing as Record<string, unknown>).length <= 12);

  const pictureDiscUrl = "data:image/webp;base64,UklGRh4AAABXRUJQVlA4";
  const albumWithCustom = {
    ...album,
    customPressings: [
      {
        ...CLASSIC_BLACK_PRESSING,
        patternType: "picture-disc" as const,
        editionLabel: "Custom Photo",
        pictureDiscUrl,
      },
    ],
  };
  const customFields = buildFirestoreAlbumFields(albumWithCustom);
  assert.equal(Array.isArray(customFields.customPressings), true);
  const rehydrated = hydrateCollectedAlbumFromDoc(customFields, album.id, "user123");
  assert.equal(rehydrated?.customPressings?.length, 1);
  assert.equal(rehydrated?.customPressings?.[0]?.pictureDiscUrl, pictureDiscUrl);
});

test("buildFirestoreStationFields produces 2 hosts and valid station bounds", () => {
  const station: SavedStation = {
    id: "station-1",
    name: "Late Night Cram",
    showName: "AIRROOM FM",
    banterMode: "every",
    savedAt: Date.now(),
    tracks: [
      {
        id: "t1",
        title: "Dreams",
        artist: "Fleetwood Mac",
        album: "Rumours",
        year: "1977",
        genre: "Rock",
        art: null,
        preview: null,
      },
    ],
    hosts: [
      { name: "Maya", persona: "Warm curator", voice: "Kore" },
      { name: "Leo", persona: "Calm co-host", voice: "Charon" },
    ],
    settings: createDefaultStudentProfile("u1").settings,
  };

  const fields = buildFirestoreStationFields("u1", station);
  assert.ok(fields);
  assert.equal((fields.hosts as unknown[]).length, 2);
  assert.ok(Object.keys(fields.settings as Record<string, unknown>).length <= 32);
});

test("appendMilestoneStampBounded caps sleeve stamps at 30 and sanitizeDocId strips invalid chars", () => {
  const existing = Array.from({ length: 32 }, (_, idx) => ({
    id: `s-${idx}`,
    stampedAtMs: idx,
    durationMinutes: 25,
    courseTitle: "Math",
    examDateIso: null,
  }));
  const next = appendMilestoneStampBounded(existing, {
    id: "s-new",
    stampedAtMs: 999,
    durationMinutes: 25,
    courseTitle: "Physics",
    examDateIso: null,
  });
  assert.equal(next.length, 30);
  assert.equal(next[next.length - 1]?.id, "s-new");
  assert.equal(sanitizeDocId("album/123?abc!"), "album123abc");

  const sanitized = sanitizeProfileRecord(
    { coins: -50, displayName: "   Alex   " },
    "uid-1",
  );
  assert.equal(sanitized.coins, 0);
  assert.equal(sanitized.displayName, "Alex");
});

test("buildWinterGiftAlbum satisfies Firestore rules bounds and snowflake pressing schema", () => {
  const gift = buildWinterGiftAlbum("user123", 4);
  const fields = buildFirestoreAlbumFields(gift);

  assert.equal(gift.id, WINTER_GIFT_ALBUM_ID);
  assert.equal(fields.collectionId, WINTER_GIFT_ALBUM_ID);
  assert.equal(fields.source, "winter-gift");
  assert.equal(fields.pricePaid, 0);
  assert.equal(fields.trackCount, 1);
  assert.equal(fields.totalAlbumTracks, 1);
  assert.equal((fields.tracks as unknown[]).length, 1);
  assert.equal(typeof fields.art, "string");
  assert.equal(fields.art, "/assets/come-out-and-play-cover.jpg");
  assert.equal(fields.isFullAlbum, true);
  assert.equal(fields.shelfOrder, 4);

  const pressing = fields.pressing as Record<string, unknown>;
  assert.equal(pressing.patternType, "snowflake");
  assert.equal(pressing.primaryHex, "#044497");
  assert.equal(pressing.isTranslucent, true);
  assert.ok(Object.keys(pressing).length <= 12);

  assert.deepEqual(fields.unlockedPressingTiers, ["color", "translucent"]);

  const fiveTier = buildWinterGiftFiveTierData(gift.art);
  assert.equal(fiveTier.all.length, 2);
  assert.deepEqual(
    fiveTier.all.map((v) => v.label),
    ['Snowflake Cobalt 7"', 'White 7"'],
  );

  const legacyHydrated = hydrateCollectedAlbumFromDoc(
    {
      ...fields,
      art: LEGACY_WINTER_GIFT_SLEEVE_IMAGE,
      tracks: [{ ...gift.tracks[0], art: LEGACY_WINTER_GIFT_SLEEVE_IMAGE }],
    },
    gift.id,
    "user123",
  );
  assert.ok(legacyHydrated);
  assert.equal(legacyHydrated.art, WINTER_GIFT_SLEEVE_IMAGE);
  assert.equal(legacyHydrated.tracks[0]?.art, WINTER_GIFT_SLEEVE_IMAGE);

  const hydrated = hydrateCollectedAlbumFromDoc(fields, gift.id, "user123");
  assert.ok(hydrated);
  assert.deepEqual(hydrated.unlockedPressingTiers, ["color", "translucent"]);

  const access = resolveTrackPressingAccess(gift.tracks[0], [hydrated], {
    discArtUrl: null,
    vinylColorHex: "#16121F",
    vinylColorLabel: "Classic Black 180g",
    pressingType: null,
    pressingFormat: '12" Vinyl LP',
    source: "discogs",
  });
  assert.deepEqual(
    access.fiveTierData.all.map((v) => v.label),
    ['Snowflake Cobalt 7"', 'White 7"'],
  );
  assert.deepEqual(access.unlockedTiers, ["color", "translucent"]);
});

test("readMigratedStorageItem migrates legacy keys forward without overwriting existing AIRROOM data", () => {
  const backing = new Map<string, string>([
    ["pop-studio-settings-v1", '{"themePreset":"midnight-booth"}'],
  ]);
  const fakeStorage: StorageLike = {
    getItem: (key) => backing.get(key) ?? null,
    setItem: (key, value) => {
      backing.set(key, value);
    },
  };

  const migrated = readMigratedStorageItem(fakeStorage, "airroom-settings-v1", [
    "pop-studio-settings-v1",
  ]);
  assert.equal(migrated, '{"themePreset":"midnight-booth"}');
  assert.equal(backing.get("airroom-settings-v1"), '{"themePreset":"midnight-booth"}');

  backing.set("airroom-settings-v1", '{"themePreset":"warm-analog"}');
  const existing = readMigratedStorageItem(fakeStorage, "airroom-settings-v1", [
    "pop-studio-settings-v1",
  ]);
  assert.equal(existing, '{"themePreset":"warm-analog"}');
});

test("Auto-DJ and song requests strictly pull only from owned library albums", () => {
  const albumA: CollectedAlbum = {
    id: "alb-a",
    uid: "u1",
    collectionId: "c-a",
    title: "Channel Orange",
    artist: "Frank Ocean",
    year: "2012",
    genre: "R&B",
    art: "https://example.com/orange.jpg",
    trackCount: 2,
    totalAlbumTracks: 17,
    tracks: [
      {
        id: "t-thinkin",
        title: "Thinkin Bout You",
        artist: "Frank Ocean",
        album: "",
        year: "",
        genre: "",
        art: null,
        preview: "https://example.com/thinkin.mp3",
        youtubeId: "yt1",
      },
      {
        id: "t-pyramids",
        title: "Pyramids",
        artist: "Frank Ocean",
        album: "Channel Orange",
        year: "2012",
        genre: "R&B",
        art: null,
        preview: null,
        youtubeId: "yt2",
      },
    ],
    pressing: { ...CLASSIC_BLACK_PRESSING },
    unlockedPressingTiers: ["black"],
    isFullAlbum: false,
    pricePaid: 10,
    source: "single-tracks",
    isPinned: false,
    shelfOrder: 0,
    personalNote: "",
    purchasedAtMs: 1,
  };

  const albumB: CollectedAlbum = {
    ...albumA,
    id: "alb-b",
    collectionId: "c-b",
    title: "Discovery",
    artist: "Daft Punk",
    year: "2001",
    genre: "Electronic",
    art: "https://example.com/discovery.jpg",
    shelfOrder: 1,
    tracks: [
      {
        id: "t-digital",
        title: "Digital Love",
        artist: "Daft Punk",
        album: "Discovery",
        year: "2001",
        genre: "Electronic",
        art: null,
        preview: "https://example.com/digital.mp3",
      },
    ],
  };

  const library = extractOwnedLibraryTracks([albumB, albumA]);
  assert.equal(library.length, 3);
  assert.equal(library[0]?.album, "Channel Orange");
  assert.equal(library[0]?.art, "https://example.com/orange.jpg");

  // Search only matches library tracks
  const rnbMatches = searchOwnedLibraryTracks([albumA, albumB], "pyramids", 5);
  assert.equal(rnbMatches.length, 1);
  assert.equal(rnbMatches[0]?.title, "Pyramids");

  const unownedMatches = searchOwnedLibraryTracks([albumA, albumB], "Bohemian Rhapsody", 5);
  assert.equal(unownedMatches.length, 0);

  assert.equal(
    isTrackOwnedInLibrary([albumA, albumB], {
      id: "ext-1",
      title: "Thinkin Bout You",
      artist: "Frank Ocean",
    }),
    true,
  );
  assert.equal(
    isTrackOwnedInLibrary([albumA, albumB], {
      id: "ext-2",
      title: "Bohemian Rhapsody",
      artist: "Queen",
    }),
    false,
  );

  // Auto-DJ picks only unqueued library tracks
  const autoPicked = pickAutoDjLibraryTracks(
    [albumA, albumB],
    [albumA.tracks[0]],
    { count: 4, useYoutube: true, randomFn: () => 0.5 },
  );
  assert.equal(autoPicked.length, 2);
  assert.equal(
    autoPicked.every((t) => isTrackOwnedInLibrary([albumA, albumB], t)),
    true,
  );
  assert.equal(
    autoPicked.some((t) => t.title === "Thinkin Bout You"),
    false,
  );

  // When useYoutube is false, Auto-DJ skips tracks without preview audio
  const previewOnlyPicked = pickAutoDjLibraryTracks(
    [albumA, albumB],
    [albumA.tracks[0]],
    { count: 4, useYoutube: false, randomFn: () => 0.5 },
  );
  assert.deepEqual(
    previewOnlyPicked.map((t) => t.title),
    ["Digital Love"],
  );

  // Exhausted or empty library returns empty
  assert.equal(pickAutoDjLibraryTracks([], [albumA.tracks[0]]).length, 0);
  assert.equal(
    pickAutoDjLibraryTracks([albumA, albumB], library).length,
    0,
  );
});

test("playlist-disc-2026 profile flag, parent doc split, and track chunk serialization satisfy Firestore rules", () => {
  const defaultProfile = createDefaultStudentProfile("u1", "Alex");
  assert.equal(defaultProfile.playlist2026Used, false);

  const sanitizedTrue = sanitizeProfileRecord({ playlist2026Used: true }, "u1", "Alex");
  assert.equal(sanitizedTrue.playlist2026Used, true);

  const tracks = Array.from({ length: 135 }, (_, i) => ({
    id: `pl-${i}`,
    title: `Song ${i}`,
    artist: `Artist ${i % 12}`,
    album: "Mixtape",
    year: "2026",
    genre: "Indie",
    art: "https://example.com/art.jpg",
    preview: null,
    durationSec: 195,
  }));

  const album = buildPlaylistCustomAlbum({
    uid: "u1",
    title: "Thesis Sprint",
    subtitle: "Alex Curated",
    art: "data:image/webp;base64,UklGRh4AAABXRUJQVlA4",
    tracks,
    pressing: { ...CLASSIC_BLACK_PRESSING, editionLabel: "Frost Clear" },
    shelfOrder: 1,
  });

  const parentFields = buildFirestoreAlbumFields(album);
  assert.equal(parentFields.collectionId, PLAYLIST_2026_ALBUM_ID);
  assert.equal(parentFields.source, "promo-custom");
  assert.equal(parentFields.pricePaid, 0);
  assert.equal(parentFields.isFullAlbum, true);
  assert.equal(parentFields.trackCount, 135);
  assert.equal(parentFields.totalAlbumTracks, 135);
  assert.equal((parentFields.tracks as unknown[]).length, 50);

  const split = splitTracksForFirestore(album.tracks);
  assert.equal(split.overflowChunks.length, 1);

  const chunkDocs = split.overflowChunks.map((chunk) =>
    buildFirestoreAlbumTrackChunkFields("u1", chunk),
  );
  assert.equal(chunkDocs[0]?.chunkIndex, 0);
  assert.equal((chunkDocs[0]?.tracks as unknown[]).length, 85);

  const hydratedParent = hydrateCollectedAlbumFromDoc(
    parentFields,
    PLAYLIST_2026_ALBUM_ID,
    "u1",
  );
  assert.ok(hydratedParent);
  const fullTracks = stitchAlbumTracks(
    hydratedParent.tracks,
    chunkDocs as Array<{ chunkIndex?: unknown; tracks?: unknown }>,
  );
  assert.equal(fullTracks.length, 135);
  assert.equal(fullTracks[134]?.id, "pl-134");

  const full1000 = Array.from({ length: 1000 }, (_, i) => ({
    ...tracks[0]!,
    id: `pl1000-${i}`,
    title: `Song ${i}`,
  }));
  const split1000 = splitTracksForFirestore(full1000);
  assert.equal(split1000.overflowChunks.length, 10);
});


