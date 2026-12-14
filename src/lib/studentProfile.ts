import { apiUrl } from "./apiClient";
import {
  DEFAULT_TASTE_PROFILE,
  createDefaultDailyStoreState,
  getLocalDateKey,
  saveLocalDailyRefreshCount,
} from "./recordStore";
import { DEFAULT_STUDIO_SETTINGS } from "./studioSettings";
import { sanitizeSettingsForEntitlements } from "./studentShop";
import { createDefaultStreakState } from "./studyStreaks";
import type {
  AlbumPressingSpec,
  CollectedAlbum,
  RecordStoreOffer,
  SavedStation,
  ShopItemId,
  SleeveMilestoneStamp,
  StudentAccountUser,
  StudentCourse,
  StudentProfile,
  StudentTasteProfile,
  StudioSettings,
  StudySessionRecord,
  StudyStreakState,
  Track,
  VinylPressingTier,
} from "../types";

export interface AccountHydrationPayload {
  user: StudentAccountUser;
  profile: StudentProfile;
  studySessions: StudySessionRecord[];
  savedStations: SavedStation[];
  collectedAlbums: CollectedAlbum[];
}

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

// Stored strictly in JS memory — never persisted to localStorage or sessionStorage.
let activeAuthToken: string | null = null;

export function setAccountAuthToken(token: string | null): void {
  activeAuthToken = typeof token === "string" && token.trim() ? token.trim() : null;
}

export function getAccountAuthToken(): string | null {
  return activeAuthToken;
}

export function clearAccountAuthToken(): void {
  activeAuthToken = null;
}

export function createDefaultStudentProfile(
  uid = "",
  displayName = "Student",
): StudentProfile {
  return {
    uid,
    displayName,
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
  };
}

async function accountFetchJson<T>(
  route: string,
  options: {
    method?: "GET" | "POST" | "PATCH" | "DELETE";
    body?: unknown;
    requireAuth?: boolean;
  } = {},
): Promise<T> {
  const { method = "GET", body, requireAuth = true } = options;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (requireAuth) {
    if (!activeAuthToken) {
      throw new Error("Please sign in to your student account.");
    }
    headers.Authorization = `Bearer ${activeAuthToken}`;
  } else if (activeAuthToken) {
    headers.Authorization = `Bearer ${activeAuthToken}`;
  }

  const res = await fetch(apiUrl(route), {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  let parsed: { error?: string } & Record<string, unknown> = {};
  try {
    parsed = (await res.json()) as { error?: string } & Record<string, unknown>;
  } catch {
    parsed = {};
  }

  if (!res.ok) {
    if (res.status === 401 && requireAuth) {
      activeAuthToken = null;
    }
    throw new Error(
      typeof parsed.error === "string" && parsed.error
        ? parsed.error
        : `Account request failed (${res.status}).`,
    );
  }

  return parsed as unknown as T;
}

export async function checkGitHubVaultStatus(): Promise<boolean> {
  try {
    const data = await accountFetchJson<{ configured?: boolean }>("/api/auth/status", {
      method: "GET",
      requireAuth: false,
    });
    return Boolean(data.configured);
  } catch {
    return true;
  }
}

export async function registerStudentAccountClient(params: {
  email: string;
  displayName: string;
  password: string;
}): Promise<AccountHydrationPayload & { token: string }> {
  const data = await accountFetchJson<AccountHydrationPayload & { token: string }>(
    "/api/auth/register",
    {
      method: "POST",
      body: params,
      requireAuth: false,
    },
  );
  setAccountAuthToken(data.token);
  return data;
}

export async function signInStudentAccountClient(params: {
  email: string;
  password: string;
}): Promise<AccountHydrationPayload & { token: string }> {
  const data = await accountFetchJson<AccountHydrationPayload & { token: string }>(
    "/api/auth/login",
    {
      method: "POST",
      body: params,
      requireAuth: false,
    },
  );
  setAccountAuthToken(data.token);
  return data;
}

export async function fetchCurrentStudentAccount(): Promise<AccountHydrationPayload> {
  return accountFetchJson<AccountHydrationPayload>("/api/auth/me", {
    method: "GET",
    requireAuth: true,
  });
}

export async function signOutStudent(): Promise<void> {
  clearAccountAuthToken();
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem("airroom-guest-mode-v1");
      window.localStorage.removeItem("airroom-student-guest-v1");
      window.localStorage.removeItem("airroom-student-guest-sessions-v1");
      window.localStorage.removeItem("airroom-collected-albums-v1");
    } catch {
      // Ignore storage cleanup errors
    }
  }
}

export async function recordCloudStudyCompletion(
  durationMinutes: number,
  meta?: StudyCompletionMeta,
): Promise<{
  baseCoins: number;
  coopBonusCoins: number;
  coinsEarned: number;
  session: StudySessionRecord;
  nextStreakState: StudyStreakState;
  profile: StudentProfile;
}> {
  return accountFetchJson("/api/account/study-complete", {
    method: "POST",
    body: { durationMinutes, meta },
  });
}

export async function claimCloudStreakMilestone(params: {
  milestoneId: string;
  bonusOffer: RecordStoreOffer | null;
  existingPartialAlbumId?: string | null;
}): Promise<{
  updatedProfile: StudentProfile;
  collectedAlbum: CollectedAlbum | null;
  coinsAdded: number;
  unlockedFeatureId: ShopItemId | null;
}> {
  return accountFetchJson("/api/account/streak-claim", {
    method: "POST",
    body: params,
  });
}

export async function grantCloudPromoCoins(
  code: string,
): Promise<{ coinsAdded: number; profile: StudentProfile }> {
  return accountFetchJson("/api/account/promo-coins", {
    method: "POST",
    body: { code },
  });
}

export async function purchaseCloudShopItem(
  itemId: ShopItemId,
  nextSettings: StudioSettings,
): Promise<StudentProfile> {
  const data = await accountFetchJson<{ profile: StudentProfile }>(
    "/api/account/shop-purchase",
    {
      method: "POST",
      body: { itemId, nextSettings },
    },
  );
  return data.profile;
}

export async function updateCloudStudentSettings(
  displayName: string,
  settings: StudioSettings,
): Promise<{
  displayName: string;
  settings: StudioSettings;
  user: StudentAccountUser;
}> {
  return accountFetchJson("/api/account/settings", {
    method: "POST",
    body: { displayName, settings },
  });
}

export async function saveCloudStation(
  station: SavedStation,
): Promise<SavedStation[]> {
  const data = await accountFetchJson<{ savedStations: SavedStation[] }>(
    "/api/account/stations/save",
    {
      method: "POST",
      body: { station },
    },
  );
  return data.savedStations;
}

export async function deleteCloudStation(
  stationId: string,
): Promise<SavedStation[]> {
  const data = await accountFetchJson<{ savedStations: SavedStation[] }>(
    `/api/account/stations/${encodeURIComponent(stationId)}`,
    {
      method: "DELETE",
    },
  );
  return data.savedStations;
}

export async function updateCloudTasteProfile(
  tasteProfile: StudentTasteProfile,
): Promise<StudentTasteProfile> {
  const data = await accountFetchJson<{ tasteProfile: StudentTasteProfile }>(
    "/api/account/taste-profile",
    {
      method: "POST",
      body: { tasteProfile },
    },
  );
  return data.tasteProfile;
}

export async function markCloudStarterPlaylistPicked(): Promise<void> {
  await accountFetchJson<{ ok: boolean }>("/api/account/starter-picked", {
    method: "POST",
    body: {},
  });
}

export async function syncStarterPlaylistAlbumsToCloud(
  starterAlbums: readonly CollectedAlbum[],
): Promise<CollectedAlbum[]> {
  if (starterAlbums.length === 0) return [];
  const data = await accountFetchJson<{ collectedAlbums: CollectedAlbum[] }>(
    "/api/account/starter-albums",
    {
      method: "POST",
      body: { albums: starterAlbums },
    },
  );
  return data.collectedAlbums;
}

export async function purchaseCloudAlbum(
  offer: RecordStoreOffer,
  existingPartialAlbumId?: string | null,
): Promise<{ updatedProfile: StudentProfile; collectedAlbum: CollectedAlbum }> {
  return accountFetchJson("/api/account/store/buy-album", {
    method: "POST",
    body: { offer, existingPartialAlbumId: existingPartialAlbumId ?? null },
  });
}

export async function purchaseCloudSingleTrack(
  track: Track,
  albumMeta: {
    collectionId: string;
    title: string;
    artist: string;
    year: string;
    genre: string;
    art: string | null;
    totalAlbumTracks: number;
    fullPressing?: AlbumPressingSpec;
    isWildcardSlot?: boolean;
  },
  existingAlbumId?: string | null,
): Promise<{ updatedProfile: StudentProfile; collectedAlbum: CollectedAlbum }> {
  return accountFetchJson("/api/account/store/buy-track", {
    method: "POST",
    body: {
      track,
      albumMeta,
      existingAlbumId: existingAlbumId ?? null,
    },
  });
}

export async function unlockCloudAlbumPressingTier(
  albumId: string,
  nextTier: VinylPressingTier,
  tierPrice: number,
  nextPressingSpec: AlbumPressingSpec,
): Promise<{ updatedProfile: StudentProfile; collectedAlbum: CollectedAlbum }> {
  return accountFetchJson("/api/account/store/unlock-tier", {
    method: "POST",
    body: { albumId, nextTier, tierPrice, nextPressingSpec },
  });
}

export async function recordCloudDailyStoreRefresh(
  uid: string,
  nextRefreshCount: number,
  dateKey = getLocalDateKey(),
): Promise<StudentProfile> {
  saveLocalDailyRefreshCount(uid, dateKey, Math.max(0, Math.min(2, Math.floor(nextRefreshCount))));
  const data = await accountFetchJson<{ profile: StudentProfile }>(
    "/api/account/store/refresh",
    {
      method: "POST",
      body: { nextRefreshCount, dateKey },
    },
  );
  return data.profile;
}

export async function enrichCloudCollectedAlbumMeta(
  albumId: string,
  meta: {
    collectionId: string;
    art?: string | null;
    year?: string;
    genre?: string;
    totalAlbumTracks: number;
  },
): Promise<void> {
  await accountFetchJson("/api/account/albums/enrich", {
    method: "POST",
    body: { albumId, meta },
  });
}

export async function updateCloudCollectedAlbum(
  albumId: string,
  patch: {
    isPinned?: boolean;
    shelfOrder?: number;
    personalNote?: string;
    pressing?: AlbumPressingSpec;
  },
): Promise<void> {
  await accountFetchJson(`/api/account/albums/${encodeURIComponent(albumId)}`, {
    method: "PATCH",
    body: patch,
  });
}

export async function batchReorderCloudCollectedAlbums(
  updates: Array<{ id: string; shelfOrder: number }>,
): Promise<void> {
  if (updates.length === 0) return;
  await accountFetchJson("/api/account/albums/reorder", {
    method: "POST",
    body: { updates },
  });
}

export async function updateCloudCourses(
  courses: readonly StudentCourse[],
): Promise<StudentCourse[]> {
  const data = await accountFetchJson<{ courses: StudentCourse[] }>(
    "/api/account/courses",
    {
      method: "POST",
      body: { courses },
    },
  );
  return data.courses;
}

export async function stampCloudAlbumMilestone(
  albumId: string,
  stamp: SleeveMilestoneStamp,
): Promise<SleeveMilestoneStamp[]> {
  const data = await accountFetchJson<{ milestoneStamps: SleeveMilestoneStamp[] }>(
    `/api/account/albums/${encodeURIComponent(albumId)}/milestone`,
    {
      method: "POST",
      body: { stamp },
    },
  );
  return data.milestoneStamps;
}
