import { sanitizeStudentCourses } from "./courses.ts";
import { sanitizeHostDuo } from "./hosts.ts";
import {
  CLASSIC_BLACK_PRESSING,
  DEFAULT_TASTE_PROFILE,
  PRESSING_TIER_ORDER,
  createDefaultDailyStoreState,
  sanitizeAlbumPressing,
  sanitizeCollectedAlbum,
  sanitizeCustomPressingsList,
  sanitizeDailyStoreState,
  sanitizeTasteProfile,
  sortUnlockedPressingTiers,
} from "./recordStore.ts";
import {
  MAX_PLAYLIST_DISC_TRACKS,
  OVERFLOW_TRACK_CHUNK_SIZE,
  type PlaylistTrackChunkRecord,
  isPlaylistCustomDiscAlbum,
  sanitizePlaylistCoverArt,
  splitTracksForFirestore,
} from "./playlistCustomDisc.ts";
import { sanitizePortableTracks } from "./savedStations.ts";
import { DEFAULT_STUDIO_SETTINGS, sanitizeStudioSettings } from "./studioSettings.ts";
import {
  calculateCoopBonusCoins,
  calculateStudyCoins,
  clampStudyMinutes,
  sanitizeSettingsForEntitlements,
  sanitizeUnlockedItems,
} from "./studentShop.ts";
import {
  createDefaultStreakState,
  sanitizeStreakState,
} from "./studyStreaks.ts";
import {
  WINTER_GIFT_PRESSING,
  WINTER_GIFT_SLEEVE_IMAGE,
  WINTER_GIFT_WHITE_PRESSING,
  isWinterGiftAlbum,
  normalizeWinterGiftArt,
} from "./winterGift.ts";
import type {
  AlbumPressingSpec,
  CollectedAlbum,
  DailyStoreState,
  SavedStation,
  ShopItemId,
  SleeveMilestoneStamp,
  StudentProfile,
  StudentSecurityChallenge,
  StudySessionRecord,
  Track,
  VinylPressingTier,
} from "../types.ts";

export interface StudyCompletionMeta {
  courseId?: string | null;
  courseTitle?: string | null;
  examDateIso?: string | null;
  albumId?: string | null;
  albumTitle?: string | null;
  albumArtist?: string | null;
  coopRoomId?: string | null;
  coopPeerCount?: number;
  startedHour?: number;
}

export const GUEST_UID = "guest";

export const PRESET_SECURITY_QUESTIONS = [
  "What was the name of your favorite teacher?",
  "What is the first album or song you fell in love with?",
  "What city were you born in?",
  "What was your first pet's name?",
  "What is your favorite study cafe or library?",
] as const;

export function sanitizeSecurityChallenge(
  raw: unknown,
): StudentSecurityChallenge | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const question =
    typeof obj.question === "string" ? obj.question.trim().slice(0, 160) : "";
  const answerSalt =
    typeof obj.answerSalt === "string" ? obj.answerSalt.trim().slice(0, 64) : "";
  const answerHash =
    typeof obj.answerHash === "string"
      ? obj.answerHash.trim().toLowerCase()
      : "";
  if (
    question.length < 5 ||
    answerSalt.length < 16 ||
    !/^[a-f0-9]{64}$/.test(answerHash)
  ) {
    return null;
  }
  return { question, answerSalt, answerHash };
}

export function isGuestUid(uid: string | null | undefined): boolean {
  return !uid || uid === GUEST_UID;
}

export function sanitizeDocId(rawId: string, fallbackPrefix = "doc"): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 128);
  return cleaned || `${fallbackPrefix}-${Date.now()}`;
}

export function createDefaultStudentProfile(
  uid = "",
  displayName = "Student",
): StudentProfile {
  return {
    uid,
    displayName: (displayName || "Student").trim().slice(0, 80) || "Student",
    coins: 0,
    totalStudyMinutes: 0,
    completedSessions: 0,
    unlockedItems: [],
    settings: sanitizeSettingsForEntitlements(DEFAULT_STUDIO_SETTINGS, []),
    tasteProfile: { ...DEFAULT_TASTE_PROFILE },
    dailyStoreState: createDefaultDailyStoreState(),
    streakState: createDefaultStreakState(),
    hasPickedStarterPlaylist: false,
    courses: [],
    betaTesterUsed: false,
    playlist2026Used: false,
  };
}

export function sanitizeProfileRecord(
  raw: Partial<StudentProfile> | Record<string, unknown> | undefined,
  uid: string,
  fallbackDisplayName = "Student",
): StudentProfile {
  const rec = (raw ?? {}) as Partial<StudentProfile>;
  const unlockedItems = sanitizeUnlockedItems(rec.unlockedItems);
  const cleanSettings = sanitizeSettingsForEntitlements(
    sanitizeStudioSettings(rec.settings ?? DEFAULT_STUDIO_SETTINGS),
    unlockedItems,
  );
  const cleanDaily = sanitizeDailyStoreState(rec.dailyStoreState);
  const cleanName =
    typeof rec.displayName === "string" && rec.displayName.trim()
      ? rec.displayName.trim().slice(0, 80)
      : (fallbackDisplayName || "Student").trim().slice(0, 80) || "Student";
  const securityChallenge = sanitizeSecurityChallenge(rec.securityChallenge);

  return {
    uid,
    displayName: cleanName,
    coins:
      typeof rec.coins === "number" && Number.isFinite(rec.coins)
        ? Math.max(0, Math.min(1_000_000, Math.floor(rec.coins)))
        : 0,
    totalStudyMinutes:
      typeof rec.totalStudyMinutes === "number" && Number.isFinite(rec.totalStudyMinutes)
        ? Math.max(0, Math.min(1_000_000, Math.floor(rec.totalStudyMinutes)))
        : 0,
    completedSessions:
      typeof rec.completedSessions === "number" && Number.isFinite(rec.completedSessions)
        ? Math.max(0, Math.min(100_000, Math.floor(rec.completedSessions)))
        : 0,
    unlockedItems,
    settings: cleanSettings,
    tasteProfile: sanitizeTasteProfile(rec.tasteProfile),
    dailyStoreState: cleanDaily,
    streakState: sanitizeStreakState(rec.streakState),
    hasPickedStarterPlaylist: Boolean(rec.hasPickedStarterPlaylist),
    courses: sanitizeStudentCourses(rec.courses),
    betaTesterUsed: Boolean(rec.betaTesterUsed),
    playlist2026Used: Boolean(rec.playlist2026Used),
    ...(securityChallenge ? { securityChallenge } : {}),
  };
}

export function sanitizeDailyStoreForFirestore(
  store: DailyStoreState,
): DailyStoreState {
  const clean = sanitizeDailyStoreState(store);
  return {
    dateKey: clean.dateKey,
    purchasedOfferIds: clean.purchasedOfferIds.slice(-12),
    wildcardUsedDate:
      clean.wildcardUsedDate && clean.wildcardUsedDate.length === 10
        ? clean.wildcardUsedDate
        : null,
    lockedWildcard: clean.lockedWildcard
      ? {
          collectionId: clean.lockedWildcard.collectionId.slice(0, 64) || "album",
          title: clean.lockedWildcard.title.slice(0, 160) || "Album",
          artist: clean.lockedWildcard.artist.slice(0, 160) || "Artist",
          year: clean.lockedWildcard.year.slice(0, 16),
          genre: clean.lockedWildcard.genre.slice(0, 64),
          art: clean.lockedWildcard.art ? clean.lockedWildcard.art.slice(0, 512) : null,
          trackCount: Math.max(1, Math.min(50, Math.floor(clean.lockedWildcard.trackCount || 1))),
        }
      : null,
    manualRefreshCount: Math.max(
      0,
      Math.min(2, Math.floor(clean.manualRefreshCount ?? 0)),
    ),
  };
}

export function buildFirestoreStudySessionFields(
  uid: string,
  durationMinutes: number,
  meta?: StudyCompletionMeta,
): {
  cleanMinutes: number;
  baseCoins: number;
  coopBonusCoins: number;
  coinsEarned: number;
  docFields: Record<string, unknown>;
  record: StudySessionRecord;
} {
  const cleanMinutes = clampStudyMinutes(durationMinutes);
  const baseCoins = calculateStudyCoins(cleanMinutes);
  const cleanPeerCount =
    typeof meta?.coopPeerCount === "number" && Number.isFinite(meta.coopPeerCount)
      ? Math.max(0, Math.min(64, Math.floor(meta.coopPeerCount)))
      : 0;
  const coopBonusCoins = calculateCoopBonusCoins(cleanMinutes, cleanPeerCount);
  const coinsEarned = baseCoins + coopBonusCoins;
  const startedHour =
    typeof meta?.startedHour === "number" && Number.isFinite(meta.startedHour)
      ? Math.max(0, Math.min(23, Math.floor(meta.startedHour)))
      : new Date().getHours();

  const courseId = meta?.courseId?.trim().slice(0, 64) || null;
  const courseTitle = meta?.courseTitle?.trim().slice(0, 80) || null;
  const rawExam = meta?.examDateIso?.trim() || "";
  const examDateIso = /^\d{4}-\d{2}-\d{2}$/.test(rawExam) ? rawExam : null;
  const albumId = meta?.albumId?.trim().slice(0, 128) || null;
  const albumTitle = meta?.albumTitle?.trim().slice(0, 160) || null;
  const albumArtist = meta?.albumArtist?.trim().slice(0, 160) || null;
  const coopRoomId = meta?.coopRoomId?.trim().slice(0, 24) || null;

  const docFields: Record<string, unknown> = {
    uid,
    durationMinutes: cleanMinutes,
    coinsEarned,
    status: "completed",
    startedHour,
    ...(courseId ? { courseId } : {}),
    ...(courseTitle ? { courseTitle } : {}),
    ...(examDateIso ? { examDateIso } : {}),
    ...(albumId ? { albumId } : {}),
    ...(albumTitle ? { albumTitle } : {}),
    ...(albumArtist ? { albumArtist } : {}),
    ...(coopRoomId ? { coopRoomId } : {}),
    ...(coopBonusCoins > 0 && cleanPeerCount >= 1
      ? { coopPeerCount: cleanPeerCount, coopBonusCoins }
      : {}),
  };

  const record: StudySessionRecord = {
    id: `session-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    uid,
    durationMinutes: cleanMinutes,
    coinsEarned,
    status: "completed",
    completedAtMs: Date.now(),
    startedHour,
    ...(courseId ? { courseId } : {}),
    ...(courseTitle ? { courseTitle } : {}),
    ...(examDateIso ? { examDateIso } : {}),
    ...(albumId ? { albumId } : {}),
    ...(albumTitle ? { albumTitle } : {}),
    ...(albumArtist ? { albumArtist } : {}),
    ...(coopRoomId ? { coopRoomId } : {}),
    ...(coopBonusCoins > 0 && cleanPeerCount >= 1
      ? { coopPeerCount: cleanPeerCount, coopBonusCoins }
      : {}),
  };

  return {
    cleanMinutes,
    baseCoins,
    coopBonusCoins,
    coinsEarned,
    docFields,
    record,
  };
}

export function buildFirestoreAlbumFields(
  album: CollectedAlbum,
): Record<string, unknown> {
  const isPlaylistDisc = isPlaylistCustomDiscAlbum(album);
  const split = isPlaylistDisc ? splitTracksForFirestore(album.tracks) : null;
  const cleanTracks = split
    ? split.inlineTracks
    : sanitizePortableTracks(album.tracks).slice(0, 50);
  const trackCount = isPlaylistDisc
    ? Math.max(
        cleanTracks.length,
        Math.min(
          MAX_PLAYLIST_DISC_TRACKS,
          Math.floor(
            album.trackCount || split?.totalTracks || cleanTracks.length || 1,
          ),
        ),
      )
    : Math.max(1, cleanTracks.length);
  const totalAlbumTracks = isPlaylistDisc
    ? trackCount
    : Math.max(
        trackCount,
        Math.min(50, Math.floor(album.totalAlbumTracks || trackCount)),
      );
  const isWinterGift = isWinterGiftAlbum(album);
  const cleanTiers = isWinterGift
    ? (["color", "translucent"] as VinylPressingTier[])
    : sortUnlockedPressingTiers(album.unlockedPressingTiers);
  const unlockedPressingTiers: VinylPressingTier[] =
    cleanTiers.length > 0 ? cleanTiers.slice(0, 5) : ["black"];

  // Standard albums enforce `art <= 512`; playlist-disc-2026 may carry a bounded square compressed WebP/JPEG cover data URL (<= 45,000 chars)
  const art = isWinterGift
    ? WINTER_GIFT_SLEEVE_IMAGE
    : isPlaylistDisc
      ? (sanitizePlaylistCoverArt(album.art) ?? "")
      : typeof album.art === "string"
        ? (normalizeWinterGiftArt(album.art) ?? "").slice(0, 512)
        : "";
  const rawPressing = sanitizeAlbumPressing(album.pressing ?? CLASSIC_BLACK_PRESSING);
  const cleanPressing = isWinterGift
    ? rawPressing.editionLabel.toLowerCase() === WINTER_GIFT_WHITE_PRESSING.editionLabel.toLowerCase()
      ? { ...WINTER_GIFT_WHITE_PRESSING, colors: [...(WINTER_GIFT_WHITE_PRESSING.colors ?? [])] }
      : { ...WINTER_GIFT_PRESSING, colors: [...(WINTER_GIFT_PRESSING.colors ?? [])] }
    : rawPressing;

  const fields: Record<string, unknown> = {
    uid: album.uid,
    collectionId: (album.collectionId || album.id).trim().slice(0, 64) || "album",
    title: (album.title || "Untitled Album").trim().slice(0, 160) || "Untitled Album",
    artist: (album.artist || "Unknown Artist").trim().slice(0, 160) || "Unknown Artist",
    year: (album.year || "").slice(0, 16),
    genre: (album.genre || "Music").slice(0, 64),
    art,
    trackCount,
    totalAlbumTracks,
    tracks: cleanTracks,
    pressing: cleanPressing,
    unlockedPressingTiers,
    isFullAlbum: Boolean(album.isFullAlbum),
    pricePaid: Math.max(0, Math.min(500, Math.floor(album.pricePaid || 0))),
    source: album.source,
    isPinned: Boolean(album.isPinned),
    shelfOrder: Math.max(0, Math.min(100_000, Math.floor(album.shelfOrder || 0))),
    personalNote: (album.personalNote || "").slice(0, 500),
  };

  if (Array.isArray(album.customPressings) && album.customPressings.length > 0) {
    fields.customPressings = sanitizeCustomPressingsList(album.customPressings);
  }

  if (Array.isArray(album.milestoneStamps) && album.milestoneStamps.length > 0) {
    fields.milestoneStamps = album.milestoneStamps.slice(0, 30);
  }

  return fields;
}

export function buildFirestoreAlbumTrackChunkFields(
  uid: string,
  chunk: PlaylistTrackChunkRecord,
): Record<string, unknown> {
  return {
    uid,
    chunkIndex: Math.max(0, Math.min(19, Math.floor(chunk.chunkIndex))),
    tracks: sanitizePortableTracks(chunk.tracks, OVERFLOW_TRACK_CHUNK_SIZE).slice(
      0,
      OVERFLOW_TRACK_CHUNK_SIZE,
    ),
  };
}

export function buildFirestoreStationFields(
  uid: string,
  station: SavedStation,
): Record<string, unknown> | null {
  const cleanTracks = sanitizePortableTracks(station.tracks).slice(0, 50);
  if (cleanTracks.length === 0) return null;
  const hosts = sanitizeHostDuo(station.hosts);
  const cleanSettings = sanitizeStudioSettings(station.settings);
  return {
    uid,
    name: (station.name.trim() || "Study Crate").slice(0, 64),
    showName: (station.showName.trim() || "AIRROOM Study").slice(0, 64),
    banterMode:
      station.banterMode === "three" || station.banterMode === "chill"
        ? station.banterMode
        : "every",
    tracks: cleanTracks,
    hosts: [hosts[0], hosts[1]],
    settings: cleanSettings,
    savedAt: Math.max(1, Math.floor(station.savedAt || Date.now())),
  };
}

export function hydrateCollectedAlbumFromDoc(
  raw: Record<string, unknown>,
  docId: string,
  uid: string,
): CollectedAlbum | null {
  const sanitized = sanitizeCollectedAlbum(raw, docId, uid);
  if (!sanitized) return null;
  if (Array.isArray(raw.unlockedPressingTiers)) {
    const tiers = sortUnlockedPressingTiers(
      raw.unlockedPressingTiers as VinylPressingTier[],
    );
    if (tiers.length > 0) {
      sanitized.unlockedPressingTiers = tiers;
    }
  }
  if (isWinterGiftAlbum(sanitized)) {
    sanitized.art = WINTER_GIFT_SLEEVE_IMAGE;
    if (sanitized.tracks[0]) {
      sanitized.tracks[0] = {
        ...sanitized.tracks[0],
        art: WINTER_GIFT_SLEEVE_IMAGE,
      };
    }
    sanitized.unlockedPressingTiers = ["color", "translucent"];
    const isWhite =
      sanitized.pressing.editionLabel.toLowerCase() ===
        WINTER_GIFT_WHITE_PRESSING.editionLabel.toLowerCase() ||
      (sanitized.pressing.patternType === "solid" &&
        sanitized.pressing.primaryHex.toUpperCase() ===
          WINTER_GIFT_WHITE_PRESSING.primaryHex);
    sanitized.pressing = isWhite
      ? {
          ...WINTER_GIFT_WHITE_PRESSING,
          colors: [...(WINTER_GIFT_WHITE_PRESSING.colors ?? [])],
        }
      : {
          ...WINTER_GIFT_PRESSING,
          colors: [...(WINTER_GIFT_PRESSING.colors ?? [])],
        };
  } else if (sanitized.isFullAlbum) {
    sanitized.unlockedPressingTiers = [...PRESSING_TIER_ORDER];
  }
  return sanitized;
}

export function clampShelfOrder(order: number): number {
  return Math.max(0, Math.min(100_000, Math.floor(order || 0)));
}

export function appendMilestoneStampBounded(
  existing: readonly SleeveMilestoneStamp[] | undefined,
  nextStamp: SleeveMilestoneStamp,
): SleeveMilestoneStamp[] {
  const list = Array.isArray(existing) ? existing : [];
  return [...list, nextStamp].slice(-30);
}

export function buildCompactTrack(track: Track): Track {
  const clean = sanitizePortableTracks([track]);
  return clean[0] ?? track;
}

export function sanitizePressingSpecForDoc(spec: AlbumPressingSpec): AlbumPressingSpec {
  return sanitizeAlbumPressing(spec);
}

export function sanitizeUnlockedShopItems(items: unknown): ShopItemId[] {
  return sanitizeUnlockedItems(items);
}
