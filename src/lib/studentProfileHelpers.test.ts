import assert from "node:assert/strict";
import test from "node:test";
import { CLASSIC_BLACK_PRESSING } from "./recordStore.ts";
import {
  appendMilestoneStampBounded,
  buildFirestoreAlbumFields,
  buildFirestoreStationFields,
  buildFirestoreStudySessionFields,
  createDefaultStudentProfile,
  sanitizeDocId,
  sanitizeProfileRecord,
} from "./studentProfileHelpers.ts";
import { WINTER_GIFT_ALBUM_ID, buildWinterGiftAlbum } from "./winterGift.ts";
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
  assert.ok((fields.art as string).length > 0 && (fields.art as string).length <= 512);
  assert.equal(fields.isFullAlbum, true);
  assert.equal(fields.shelfOrder, 4);

  const pressing = fields.pressing as Record<string, unknown>;
  assert.equal(pressing.patternType, "snowflake");
  assert.equal(pressing.primaryHex, "#044497");
  assert.equal(pressing.isTranslucent, true);
  assert.ok(Object.keys(pressing).length <= 12);
});
