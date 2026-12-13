import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from "firebase/firestore";
import { signInWithPopup, signOut, type User } from "firebase/auth";
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from "./firebase";
import {
  CLASSIC_BLACK_PRESSING,
  DEFAULT_TASTE_PROFILE,
  PRESSING_TIER_ORDER,
  SINGLE_TRACK_PRICE,
  buildLockedWildcardFromOffer,
  createDefaultDailyStoreState,
  getLocalDateKey,
  isTrackOwnedInAlbum,
  loadLocalDailyRefreshCount,
  mergeTracksIntoTasteProfile,
  sanitizeAlbumPressing,
  sanitizeCollectedAlbum,
  sanitizeDailyStoreState,
  sanitizeTasteProfile,
  saveLocalDailyRefreshCount,
  sortUnlockedPressingTiers,
} from "./recordStore";
import { sanitizeHostDuo } from "./hosts";
import {
  sanitizeCourseExamDate,
  sanitizeMilestoneStamps,
  sanitizeStudentCourses,
} from "./courses";
import { sanitizePortableTracks } from "./savedStations";
import { DEFAULT_STUDIO_SETTINGS, sanitizeStudioSettings } from "./studioSettings";
import {
  buildAutoEquipSettingsForItem,
  calculateCoopBonusCoins,
  calculateStudyCoins,
  clampStudyMinutes,
  getShopItemById,
  sanitizeSettingsForEntitlements,
  sanitizeUnlockedItems,
} from "./studentShop";
import {
  advanceStreakForStudyCompletion,
  computeEffectiveStreak,
  createDefaultStreakState,
  getMilestoneById,
  isMilestoneClaimed,
  isMilestoneUnlocked,
  mergeStreakWithSessionHistory,
  resolveMilestoneRewardPlan,
  sanitizeStreakState,
} from "./studyStreaks";
import type {
  AlbumPressingSpec,
  CollectedAlbum,
  RecordStoreOffer,
  SavedStation,
  ShopItemId,
  SleeveMilestoneStamp,
  StudentCourse,
  StudentProfile,
  StudentTasteProfile,
  StudioSettings,
  StudySessionRecord,
  StudyStreakState,
  Track,
  VinylPressingTier,
} from "../types";

const GUEST_PROFILE_STORAGE_KEY = "airroom-student-guest-v1";
const GUEST_SESSIONS_STORAGE_KEY = "airroom-student-guest-sessions-v1";

export function createDefaultStudentProfile(
  uid = "guest",
  displayName = "Guest Student",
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

function sanitizeProfileData(
  raw: Record<string, unknown> | undefined,
  fallbackUid: string,
  fallbackName: string,
): StudentProfile {
  const unlockedItems = sanitizeUnlockedItems(raw?.unlockedItems);
  const coins =
    typeof raw?.coins === "number" && Number.isFinite(raw.coins)
      ? Math.max(0, Math.min(1000000, Math.floor(raw.coins)))
      : 0;
  const totalStudyMinutes =
    typeof raw?.totalStudyMinutes === "number" &&
    Number.isFinite(raw.totalStudyMinutes)
      ? Math.max(0, Math.min(1000000, Math.floor(raw.totalStudyMinutes)))
      : 0;
  const completedSessions =
    typeof raw?.completedSessions === "number" &&
    Number.isFinite(raw.completedSessions)
      ? Math.max(0, Math.min(100000, Math.floor(raw.completedSessions)))
      : 0;
  const displayName =
    typeof raw?.displayName === "string" && raw.displayName.trim()
      ? raw.displayName.trim().slice(0, 80)
      : fallbackName.slice(0, 80);

  const baseDaily = sanitizeDailyStoreState(raw?.dailyStoreState);
  const localRefreshCount = loadLocalDailyRefreshCount(
    fallbackUid,
    baseDaily.dateKey,
  );
  const mergedDaily =
    localRefreshCount > (baseDaily.manualRefreshCount ?? 0)
      ? { ...baseDaily, manualRefreshCount: localRefreshCount }
      : baseDaily;

  return {
    uid: fallbackUid,
    displayName,
    coins,
    totalStudyMinutes,
    completedSessions,
    unlockedItems,
    settings: sanitizeSettingsForEntitlements(
      sanitizeStudioSettings(raw?.settings),
      unlockedItems,
    ),
    tasteProfile: sanitizeTasteProfile(raw?.tasteProfile),
    dailyStoreState: mergedDaily,
    streakState: sanitizeStreakState(raw?.streakState),
    hasPickedStarterPlaylist: Boolean(raw?.hasPickedStarterPlaylist),
    courses: sanitizeStudentCourses(raw?.courses),
  };
}

export function loadGuestStudentProfile(): StudentProfile {
  if (typeof window === "undefined") return createDefaultStudentProfile();
  try {
    const raw = window.localStorage.getItem(GUEST_PROFILE_STORAGE_KEY);
    if (!raw) return createDefaultStudentProfile();
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return sanitizeProfileData(parsed, "guest", "Guest Student");
  } catch {
    return createDefaultStudentProfile();
  }
}

export function saveGuestStudentProfile(profile: StudentProfile): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      GUEST_PROFILE_STORAGE_KEY,
      JSON.stringify(profile),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadGuestStudySessions(): StudySessionRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(GUEST_SESSIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is StudySessionRecord => Boolean(item && typeof item === "object"))
      .slice(0, 120);
  } catch {
    return [];
  }
}

export function saveGuestStudySessions(sessions: StudySessionRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      GUEST_SESSIONS_STORAGE_KEY,
      JSON.stringify(sessions.slice(0, 120)),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export async function signInStudentWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutStudent(): Promise<void> {
  await signOut(auth);
}

function stripUndefinedForFirestore<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedForFirestore(item)) as unknown as T;
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    // Preserve Firestore FieldValue sentinels (serverTimestamp, increment) and Date instances
    return value;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v !== undefined) {
      out[k] = stripUndefinedForFirestore(v);
    }
  }
  return out as T;
}

export async function ensureCloudStudentProfile(user: User): Promise<StudentProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);
  const fallbackName = (user.displayName || user.email?.split("@")[0] || "Student").slice(0, 80);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (snap.exists()) {
    return sanitizeProfileData(
      snap.data() as Record<string, unknown>,
      user.uid,
      fallbackName,
    );
  }

  const cleanSettings = sanitizeSettingsForEntitlements(
    DEFAULT_STUDIO_SETTINGS,
    [],
  );
  const defaultTaste = { ...DEFAULT_TASTE_PROFILE };
  const defaultDaily = createDefaultDailyStoreState();
  const defaultStreak = createDefaultStreakState();

  try {
    const firestoreDefaultDaily = {
      dateKey: defaultDaily.dateKey,
      purchasedOfferIds: defaultDaily.purchasedOfferIds,
      wildcardUsedDate: defaultDaily.wildcardUsedDate,
      lockedWildcard: defaultDaily.lockedWildcard ?? null,
    };
    await setDoc(
      ref,
      stripUndefinedForFirestore({
        uid: user.uid,
        displayName: fallbackName,
        coins: 0,
        totalStudyMinutes: 0,
        completedSessions: 0,
        unlockedItems: [],
        settings: cleanSettings,
        tasteProfile: defaultTaste,
        dailyStoreState: firestoreDefaultDaily,
        streakState: defaultStreak,
        courses: [],
        hasPickedStarterPlaylist: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    return {
      uid: user.uid,
      displayName: fallbackName,
      coins: 0,
      totalStudyMinutes: 0,
      completedSessions: 0,
      unlockedItems: [],
      settings: cleanSettings,
      tasteProfile: defaultTaste,
      dailyStoreState: defaultDaily,
      streakState: defaultStreak,
      hasPickedStarterPlaylist: false,
      courses: [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeToCloudStudentProfile(
  user: User,
  onProfile: (profile: StudentProfile) => void,
): () => void {
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);
  const fallbackName = (user.displayName || user.email?.split("@")[0] || "Student").slice(0, 80);

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      onProfile(
        sanitizeProfileData(
          snap.data() as Record<string, unknown>,
          user.uid,
          fallbackName,
        ),
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    },
  );
}

export async function fetchCloudStudentProfile(
  user: User,
): Promise<StudentProfile | null> {
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);
  const fallbackName = (user.displayName || user.email?.split("@")[0] || "Student").slice(0, 80);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    return sanitizeProfileData(
      snap.data() as Record<string, unknown>,
      user.uid,
      fallbackName,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchCloudStudySessions(
  uid: string,
): Promise<StudySessionRecord[]> {
  const path = `users/${uid}/studySessions`;
  try {
    const q = query(
      collection(db, "users", uid, "studySessions"),
      where("uid", "==", uid),
      limit(120),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => {
        const data = docSnap.data() as {
          uid?: string;
          durationMinutes?: number;
          coinsEarned?: number;
          status?: "completed" | "abandoned";
          completedAt?: Timestamp;
          courseId?: string | null;
          courseTitle?: string | null;
          examDateIso?: string | null;
          albumId?: string | null;
          albumTitle?: string | null;
          albumArtist?: string | null;
          coopRoomId?: string | null;
          coopPeerCount?: number | null;
          coopBonusCoins?: number | null;
          startedHour?: number | null;
        };
        return {
          id: docSnap.id,
          uid: data.uid ?? uid,
          durationMinutes: Number(data.durationMinutes ?? 0),
          coinsEarned: Number(data.coinsEarned ?? 0),
          status: (data.status === "abandoned" ? "abandoned" : "completed") as
            | "completed"
            | "abandoned",
          completedAtMs: data.completedAt?.toMillis?.() ?? Date.now(),
          ...(typeof data.courseId === "string" && data.courseId ? { courseId: data.courseId } : {}),
          ...(typeof data.courseTitle === "string" && data.courseTitle ? { courseTitle: data.courseTitle } : {}),
          ...(typeof data.examDateIso === "string" && data.examDateIso ? { examDateIso: data.examDateIso } : {}),
          ...(typeof data.albumId === "string" && data.albumId ? { albumId: data.albumId } : {}),
          ...(typeof data.albumTitle === "string" && data.albumTitle ? { albumTitle: data.albumTitle } : {}),
          ...(typeof data.albumArtist === "string" && data.albumArtist ? { albumArtist: data.albumArtist } : {}),
          ...(typeof data.coopRoomId === "string" && data.coopRoomId ? { coopRoomId: data.coopRoomId } : {}),
          ...(typeof data.coopPeerCount === "number" ? { coopPeerCount: data.coopPeerCount } : {}),
          ...(typeof data.coopBonusCoins === "number" ? { coopBonusCoins: data.coopBonusCoins } : {}),
          ...(typeof data.startedHour === "number" ? { startedHour: data.startedHour } : {}),
        };
      })
      .sort((a, b) => b.completedAtMs - a.completedAtMs)
      .slice(0, 120);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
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

export async function recordCloudStudyCompletion(
  uid: string,
  durationMinutes: number,
  currentStreakState?: StudyStreakState,
  meta?: StudyCompletionMeta,
): Promise<{
  baseCoins: number;
  coopBonusCoins: number;
  coinsEarned: number;
  session: StudySessionRecord;
  nextStreakState: StudyStreakState;
}> {
  const cleanMinutes = clampStudyMinutes(durationMinutes);
  const baseCoins = calculateStudyCoins(cleanMinutes);
  const cleanPeerCount =
    typeof meta?.coopPeerCount === "number" && Number.isFinite(meta.coopPeerCount)
      ? Math.max(0, Math.min(64, Math.floor(meta.coopPeerCount)))
      : 0;
  const coopBonusCoins = calculateCoopBonusCoins(cleanMinutes, cleanPeerCount);
  const coinsEarned = baseCoins + coopBonusCoins;

  const sessionId = `session-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const profileRef = doc(db, "users", uid);
  const sessionRef = doc(db, "users", uid, "studySessions", sessionId);
  const nextStreakState = advanceStreakForStudyCompletion(
    currentStreakState ?? createDefaultStreakState(),
  );

  const cleanCourseId = meta?.courseId?.trim().slice(0, 64) || null;
  const cleanCourseTitle = meta?.courseTitle?.trim().slice(0, 80) || null;
  const cleanExamDate = sanitizeCourseExamDate(meta?.examDateIso);
  const cleanAlbumId = meta?.albumId?.trim().slice(0, 128) || null;
  const cleanAlbumTitle = meta?.albumTitle?.trim().slice(0, 160) || null;
  const cleanAlbumArtist = meta?.albumArtist?.trim().slice(0, 160) || null;
  const cleanCoopRoomId = meta?.coopRoomId?.trim().slice(0, 24) || null;
  const cleanStartedHour =
    typeof meta?.startedHour === "number" && Number.isFinite(meta.startedHour)
      ? Math.max(0, Math.min(23, Math.floor(meta.startedHour)))
      : new Date().getHours();

  const firestoreSessionPayload: Record<string, unknown> = {
    uid,
    durationMinutes: cleanMinutes,
    coinsEarned,
    status: "completed",
    completedAt: serverTimestamp(),
    startedHour: cleanStartedHour,
  };
  if (cleanCourseId) firestoreSessionPayload.courseId = cleanCourseId;
  if (cleanCourseTitle) firestoreSessionPayload.courseTitle = cleanCourseTitle;
  if (cleanExamDate) firestoreSessionPayload.examDateIso = cleanExamDate;
  if (cleanAlbumId) firestoreSessionPayload.albumId = cleanAlbumId;
  if (cleanAlbumTitle) firestoreSessionPayload.albumTitle = cleanAlbumTitle;
  if (cleanAlbumArtist) firestoreSessionPayload.albumArtist = cleanAlbumArtist;
  if (cleanCoopRoomId) firestoreSessionPayload.coopRoomId = cleanCoopRoomId;
  if (coopBonusCoins > 0 && cleanPeerCount >= 1) {
    firestoreSessionPayload.coopPeerCount = cleanPeerCount;
    firestoreSessionPayload.coopBonusCoins = coopBonusCoins;
  }

  try {
    const batch = writeBatch(db);
    batch.update(
      profileRef,
      stripUndefinedForFirestore({
        coins: increment(coinsEarned),
        totalStudyMinutes: increment(cleanMinutes),
        completedSessions: increment(1),
        streakState: nextStreakState,
        updatedAt: serverTimestamp(),
      }),
    );
    batch.set(sessionRef, firestoreSessionPayload);
    await batch.commit();

    return {
      baseCoins,
      coopBonusCoins,
      coinsEarned,
      nextStreakState,
      session: {
        id: sessionId,
        uid,
        durationMinutes: cleanMinutes,
        coinsEarned,
        status: "completed",
        completedAtMs: Date.now(),
        ...(cleanCourseId ? { courseId: cleanCourseId } : {}),
        ...(cleanCourseTitle ? { courseTitle: cleanCourseTitle } : {}),
        ...(cleanExamDate ? { examDateIso: cleanExamDate } : {}),
        ...(cleanAlbumId ? { albumId: cleanAlbumId } : {}),
        ...(cleanAlbumTitle ? { albumTitle: cleanAlbumTitle } : {}),
        ...(cleanAlbumArtist ? { albumArtist: cleanAlbumArtist } : {}),
        ...(cleanCoopRoomId ? { coopRoomId: cleanCoopRoomId } : {}),
        ...(coopBonusCoins > 0 && cleanPeerCount >= 1
          ? { coopPeerCount: cleanPeerCount, coopBonusCoins }
          : {}),
        startedHour: cleanStartedHour,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/studySessions/${sessionId}`);
  }
}

export async function claimCloudStreakMilestone(params: {
  uid: string;
  currentProfile: StudentProfile;
  sessions: readonly StudySessionRecord[];
  collectedAlbums: readonly CollectedAlbum[];
  milestoneId: string;
  bonusOffer: RecordStoreOffer | null;
  existingPartialAlbum: CollectedAlbum | null;
  pinnedCount: number;
}): Promise<{
  updatedProfile: StudentProfile;
  collectedAlbum: CollectedAlbum | null;
  coinsAdded: number;
  unlockedFeatureId: ShopItemId | null;
}> {
  const {
    uid,
    currentProfile,
    sessions,
    collectedAlbums,
    milestoneId,
    bonusOffer,
    existingPartialAlbum,
  } = params;

  const milestone = getMilestoneById(milestoneId);
  if (!milestone) {
    throw new Error("Milestone not found.");
  }

  const effectiveStreakSeed = mergeStreakWithSessionHistory(
    currentProfile.streakState,
    sessions,
  );
  const summary = computeEffectiveStreak(effectiveStreakSeed);
  if (!isMilestoneUnlocked(milestone, summary)) {
    throw new Error(`Reach a ${milestone.requiredDays}-day study streak to claim this reward.`);
  }
  if (isMilestoneClaimed(milestone, effectiveStreakSeed.claimedMilestoneIds)) {
    throw new Error("You have already claimed this milestone reward.");
  }

  const plan = resolveMilestoneRewardPlan(
    milestone,
    currentProfile.unlockedItems,
    collectedAlbums,
  );

  const nextCoins = Math.min(1000000, currentProfile.coins + plan.coinsToAward);
  const nextUnlocked =
    plan.unlockFeatureId && !currentProfile.unlockedItems.includes(plan.unlockFeatureId)
      ? [...currentProfile.unlockedItems, plan.unlockFeatureId]
      : currentProfile.unlockedItems;
  const nextSettings = plan.unlockFeatureId
    ? sanitizeSettingsForEntitlements(
        buildAutoEquipSettingsForItem(currentProfile.settings, plan.unlockFeatureId),
        nextUnlocked,
      )
    : currentProfile.settings;

  const nextStreakState: StudyStreakState = {
    ...effectiveStreakSeed,
    claimedMilestoneIds: [...effectiveStreakSeed.claimedMilestoneIds, milestone.id],
  };

  let nextTasteProfile = currentProfile.tasteProfile;
  let resultAlbum: CollectedAlbum | null = null;
  let albumId: string | null = null;

  const batch = writeBatch(db);

  if (plan.grantsAlbum && bonusOffer) {
    const cleanTracks = sanitizePortableTracks(bonusOffer.tracks);
    if (cleanTracks.length > 0) {
      nextTasteProfile = mergeTracksIntoTasteProfile(
        currentProfile.tasteProfile,
        cleanTracks,
      ).profile;

      const safeCid = bonusOffer.collectionId
        .replace(/[^a-zA-Z0-9_-]/g, "")
        .slice(0, 48);
      albumId = existingPartialAlbum
        ? existingPartialAlbum.id
        : `album-${safeCid || milestone.id}`;
      const cleanPressing = sanitizeAlbumPressing(bonusOffer.pressing);
      const cleanArt = bonusOffer.art
        ? bonusOffer.art.slice(0, 512)
        : existingPartialAlbum?.art?.slice(0, 512) || "";
      const unlockedPressingTiers = [...PRESSING_TIER_ORDER];
      const shouldAutoPin = existingPartialAlbum ? existingPartialAlbum.isPinned : false;
      const shelfOrder = existingPartialAlbum
        ? existingPartialAlbum.shelfOrder
        : Math.max(0, Math.floor(collectedAlbums.length));

      if (existingPartialAlbum) {
        batch.update(
          doc(db, "users", uid, "collectedAlbums", albumId),
          stripUndefinedForFirestore({
            collectionId: bonusOffer.collectionId.slice(0, 64),
            title: bonusOffer.title.slice(0, 160),
            artist: bonusOffer.artist.slice(0, 160),
            year: (bonusOffer.year || existingPartialAlbum.year || "").slice(0, 16),
            genre: (bonusOffer.genre || existingPartialAlbum.genre || "Music").slice(0, 64),
            art: cleanArt,
            trackCount: cleanTracks.length,
            totalAlbumTracks: cleanTracks.length,
            tracks: cleanTracks,
            pressing: cleanPressing,
            unlockedPressingTiers,
            isFullAlbum: true,
            updatedAt: serverTimestamp(),
          }),
        );
      } else {
        batch.set(
          doc(db, "users", uid, "collectedAlbums", albumId),
          stripUndefinedForFirestore({
            uid,
            collectionId: bonusOffer.collectionId.slice(0, 64),
            title: bonusOffer.title.slice(0, 160),
            artist: bonusOffer.artist.slice(0, 160),
            year: (bonusOffer.year || "").slice(0, 16),
            genre: (bonusOffer.genre || "Music").slice(0, 64),
            art: cleanArt,
            trackCount: cleanTracks.length,
            totalAlbumTracks: cleanTracks.length,
            tracks: cleanTracks,
            pressing: cleanPressing,
            unlockedPressingTiers,
            isFullAlbum: true,
            pricePaid: 0,
            source: "streak-milestone",
            isPinned: shouldAutoPin,
            shelfOrder,
            personalNote: milestone.albumReward?.editionNote.slice(0, 500) ?? "",
            purchasedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        );
      }

      resultAlbum = {
        id: albumId,
        uid,
        collectionId: bonusOffer.collectionId.slice(0, 64),
        title: bonusOffer.title.slice(0, 160),
        artist: bonusOffer.artist.slice(0, 160),
        year: (bonusOffer.year || existingPartialAlbum?.year || "").slice(0, 16),
        genre: (bonusOffer.genre || existingPartialAlbum?.genre || "Music").slice(0, 64),
        art: cleanArt || null,
        trackCount: cleanTracks.length,
        totalAlbumTracks: cleanTracks.length,
        tracks: cleanTracks,
        pressing: cleanPressing,
        unlockedPressingTiers,
        isFullAlbum: true,
        pricePaid: existingPartialAlbum?.pricePaid ?? 0,
        source: existingPartialAlbum ? existingPartialAlbum.source : "streak-milestone",
        isPinned: shouldAutoPin,
        shelfOrder,
        personalNote:
          existingPartialAlbum?.personalNote ||
          milestone.albumReward?.editionNote.slice(0, 500) ||
          "",
        purchasedAtMs: existingPartialAlbum?.purchasedAtMs ?? Date.now(),
      };
    }
  }

  batch.update(
    doc(db, "users", uid),
    stripUndefinedForFirestore({
      coins: nextCoins,
      unlockedItems: nextUnlocked,
      settings: nextSettings,
      streakState: nextStreakState,
      tasteProfile: nextTasteProfile,
      updatedAt: serverTimestamp(),
    }),
  );

  const path = albumId ? `users/${uid}/collectedAlbums/${albumId}` : `users/${uid}`;
  try {
    await batch.commit();
    return {
      updatedProfile: {
        ...currentProfile,
        coins: nextCoins,
        unlockedItems: nextUnlocked,
        settings: nextSettings,
        streakState: nextStreakState,
        tasteProfile: nextTasteProfile,
      },
      collectedAlbum: resultAlbum,
      coinsAdded: plan.coinsToAward,
      unlockedFeatureId: plan.unlockFeatureId,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function grantCloudPromoCoins(
  uid: string,
  amount = 1000,
): Promise<number> {
  const cleanAmount = Math.max(0, Math.min(100000, Math.floor(amount)));
  if (cleanAmount <= 0) return 0;
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, "users", uid), {
      coins: increment(cleanAmount),
      updatedAt: serverTimestamp(),
    });
    return cleanAmount;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function purchaseCloudShopItem(
  uid: string,
  itemId: ShopItemId,
  currentProfile: StudentProfile,
  nextSettings: StudioSettings,
): Promise<StudentProfile> {
  const item = getShopItemById(itemId);
  if (!item) {
    throw new Error("Shop item not found.");
  }
  if (currentProfile.unlockedItems.includes(itemId)) {
    return currentProfile;
  }
  if (currentProfile.coins < item.price) {
    throw new Error("Not enough study coins yet.");
  }

  const nextCoins = currentProfile.coins - item.price;
  const nextUnlocked = [...currentProfile.unlockedItems, itemId];
  const cleanSettings = sanitizeSettingsForEntitlements(nextSettings, nextUnlocked);
  const path = `users/${uid}`;

  try {
    await updateDoc(
      doc(db, "users", uid),
      stripUndefinedForFirestore({
        coins: nextCoins,
        unlockedItems: nextUnlocked,
        settings: cleanSettings,
        updatedAt: serverTimestamp(),
      }),
    );
    return {
      ...currentProfile,
      coins: nextCoins,
      unlockedItems: nextUnlocked,
      settings: cleanSettings,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudStudentSettings(
  uid: string,
  displayName: string,
  settings: StudioSettings,
  unlockedItems: readonly ShopItemId[],
): Promise<StudioSettings> {
  const cleanSettings = sanitizeSettingsForEntitlements(settings, unlockedItems);
  const cleanName = displayName.trim().slice(0, 80) || "Student";
  const path = `users/${uid}`;

  try {
    await updateDoc(
      doc(db, "users", uid),
      stripUndefinedForFirestore({
        displayName: cleanName,
        settings: cleanSettings,
        updatedAt: serverTimestamp(),
      }),
    );
    return cleanSettings;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchCloudSavedStations(uid: string): Promise<SavedStation[]> {
  const path = `users/${uid}/savedStations`;
  try {
    const q = query(
      collection(db, "users", uid, "savedStations"),
      where("uid", "==", uid),
      limit(24),
    );
    const snap = await getDocs(q);
    const stations: SavedStation[] = [];
    for (const docSnap of snap.docs) {
      const rec = docSnap.data() as Partial<SavedStation>;
      const tracks = sanitizePortableTracks(rec.tracks);
      if (tracks.length === 0) continue;
      stations.push({
        id: docSnap.id,
        name:
          typeof rec.name === "string" && rec.name.trim()
            ? rec.name.trim().slice(0, 64)
            : "Study Crate",
        showName:
          typeof rec.showName === "string" && rec.showName.trim()
            ? rec.showName.trim().slice(0, 64)
            : "AIRROOM Study",
        banterMode:
          rec.banterMode === "three" || rec.banterMode === "chill"
            ? rec.banterMode
            : "every",
        tracks,
        hosts: sanitizeHostDuo(rec.hosts),
        settings: sanitizeStudioSettings(rec.settings),
        savedAt:
          typeof rec.savedAt === "number" && Number.isFinite(rec.savedAt)
            ? rec.savedAt
            : Date.now(),
      });
    }
    return stations.sort((a, b) => b.savedAt - a.savedAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudStation(
  uid: string,
  station: SavedStation,
): Promise<void> {
  const safeId = station.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80) || `station-${Date.now()}`;
  const path = `users/${uid}/savedStations/${safeId}`;
  const cleanTracks = sanitizePortableTracks(station.tracks);
  if (cleanTracks.length === 0) return;

  try {
    await setDoc(
      doc(db, "users", uid, "savedStations", safeId),
      stripUndefinedForFirestore({
        uid,
        name: (station.name.trim() || "Study Crate").slice(0, 64),
        showName: (station.showName.trim() || "AIRROOM Study").slice(0, 64),
        banterMode: station.banterMode,
        tracks: cleanTracks,
        hosts: sanitizeHostDuo(station.hosts),
        settings: sanitizeStudioSettings(station.settings),
        savedAt: Math.max(1, Math.floor(station.savedAt)),
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudStation(
  uid: string,
  stationId: string,
): Promise<void> {
  const safeId = stationId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
  if (!safeId) return;
  const path = `users/${uid}/savedStations/${safeId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "savedStations", safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateCloudTasteProfile(
  uid: string,
  tasteProfile: StudentTasteProfile,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(
      doc(db, "users", uid),
      stripUndefinedForFirestore({
        tasteProfile: sanitizeTasteProfile(tasteProfile),
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markCloudStarterPlaylistPicked(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, "users", uid), {
      hasPickedStarterPlaylist: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchCloudCollectedAlbums(
  uid: string,
): Promise<CollectedAlbum[]> {
  const path = `users/${uid}/collectedAlbums`;
  try {
    const q = query(
      collection(db, "users", uid, "collectedAlbums"),
      where("uid", "==", uid),
      limit(200),
    );
    const snap = await getDocs(q);
    const albums: CollectedAlbum[] = [];
    for (const docSnap of snap.docs) {
      const data = docSnap.data() as Record<string, unknown> & {
        purchasedAt?: Timestamp;
      };
      const clean = sanitizeCollectedAlbum(
        {
          ...data,
          purchasedAtMs: data.purchasedAt?.toMillis?.() ?? Date.now(),
        },
        docSnap.id,
        uid,
      );
      if (clean) albums.push(clean);
    }
    return albums.sort((a, b) => a.shelfOrder - b.shelfOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function syncStarterPlaylistAlbumsToCloud(
  uid: string,
  starterAlbums: readonly CollectedAlbum[],
): Promise<void> {
  if (starterAlbums.length === 0) return;
  const path = `users/${uid}/collectedAlbums`;
  try {
    const batch = writeBatch(db);
    for (const album of starterAlbums) {
      const safeId = album.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
      if (!safeId) continue;
      const cleanTracks = sanitizePortableTracks(album.tracks);
      if (cleanTracks.length === 0) continue;
      batch.set(
        doc(db, "users", uid, "collectedAlbums", safeId),
        stripUndefinedForFirestore({
          uid,
          collectionId: album.collectionId.slice(0, 64),
          title: album.title.slice(0, 160),
          artist: album.artist.slice(0, 160),
          year: (album.year || "").slice(0, 16),
          genre: (album.genre || "Pop").slice(0, 64),
          art: album.art ? album.art.slice(0, 512) : "",
          trackCount: cleanTracks.length,
          totalAlbumTracks: Math.max(cleanTracks.length, album.totalAlbumTracks || cleanTracks.length),
          tracks: cleanTracks,
          pressing: { ...CLASSIC_BLACK_PRESSING },
          unlockedPressingTiers: ["black"],
          isFullAlbum: false,
          pricePaid: 0,
          source: "starter-playlist",
          isPinned: false,
          shelfOrder: Math.max(0, Math.floor(album.shelfOrder)),
          personalNote: "",
          purchasedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function purchaseCloudAlbum(
  uid: string,
  currentProfile: StudentProfile,
  offer: RecordStoreOffer,
  currentAlbumCount: number,
  _pinnedCount: number,
  existingPartialAlbum?: CollectedAlbum | null,
): Promise<{ updatedProfile: StudentProfile; collectedAlbum: CollectedAlbum }> {
  const spendCoins = Math.max(5, Math.min(50, Math.round(offer.price)));
  if (currentProfile.coins < spendCoins) {
    throw new Error("Not enough study coins yet.");
  }
  const cleanTracks = sanitizePortableTracks(offer.tracks);
  if (cleanTracks.length === 0) {
    throw new Error("Album tracklist is empty.");
  }

  const safeCid = offer.collectionId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
  const albumId = existingPartialAlbum
    ? existingPartialAlbum.id
    : `album-${safeCid || Date.now()}`;
  const path = `users/${uid}/collectedAlbums/${albumId}`;
  const dateKey = getLocalDateKey();

  const currentDaily = sanitizeDailyStoreState(currentProfile.dailyStoreState, dateKey);
  const nextDailyState = {
    dateKey,
    purchasedOfferIds: currentDaily.purchasedOfferIds.includes(offer.offerId)
      ? currentDaily.purchasedOfferIds
      : [...currentDaily.purchasedOfferIds, offer.offerId].slice(-12),
    wildcardUsedDate: offer.isWildcardSlot ? dateKey : currentDaily.wildcardUsedDate,
    lockedWildcard: offer.isWildcardSlot
      ? buildLockedWildcardFromOffer(offer)
      : currentDaily.lockedWildcard ?? null,
    manualRefreshCount: currentDaily.manualRefreshCount ?? 0,
  };

  const { profile: nextTasteProfile } = mergeTracksIntoTasteProfile(
    currentProfile.tasteProfile,
    cleanTracks,
  );
  const cleanPressing = sanitizeAlbumPressing(offer.pressing);
  const nextCoins = currentProfile.coins - spendCoins;
  const shouldAutoPin = existingPartialAlbum ? existingPartialAlbum.isPinned : false;
  const shelfOrder = existingPartialAlbum
    ? existingPartialAlbum.shelfOrder
    : Math.max(0, Math.floor(currentAlbumCount));
  const cleanArt = offer.art
    ? offer.art.slice(0, 512)
    : existingPartialAlbum?.art?.slice(0, 512) || "";
  const nextPricePaid = existingPartialAlbum
    ? existingPartialAlbum.pricePaid + spendCoins
    : spendCoins;
  const unlockedPressingTiers = [...PRESSING_TIER_ORDER];

  try {
    const batch = writeBatch(db);
    const firestoreDailyState = {
      dateKey: nextDailyState.dateKey,
      purchasedOfferIds: nextDailyState.purchasedOfferIds,
      wildcardUsedDate: nextDailyState.wildcardUsedDate,
      lockedWildcard: nextDailyState.lockedWildcard ?? null,
    };
    batch.update(
      doc(db, "users", uid),
      stripUndefinedForFirestore({
        coins: nextCoins,
        dailyStoreState: firestoreDailyState,
        tasteProfile: nextTasteProfile,
        updatedAt: serverTimestamp(),
      }),
    );

    if (existingPartialAlbum) {
      batch.update(
        doc(db, "users", uid, "collectedAlbums", albumId),
        stripUndefinedForFirestore({
          collectionId: offer.collectionId.slice(0, 64),
          title: offer.title.slice(0, 160),
          artist: offer.artist.slice(0, 160),
          year: (offer.year || existingPartialAlbum.year || "").slice(0, 16),
          genre: (offer.genre || existingPartialAlbum.genre || "Music").slice(0, 64),
          art: cleanArt,
          trackCount: cleanTracks.length,
          totalAlbumTracks: cleanTracks.length,
          tracks: cleanTracks,
          pressing: cleanPressing,
          unlockedPressingTiers,
          isFullAlbum: true,
          pricePaid: nextPricePaid,
          updatedAt: serverTimestamp(),
        }),
      );
    } else {
      batch.set(
        doc(db, "users", uid, "collectedAlbums", albumId),
        stripUndefinedForFirestore({
          uid,
          collectionId: offer.collectionId.slice(0, 64),
          title: offer.title.slice(0, 160),
          artist: offer.artist.slice(0, 160),
          year: (offer.year || "").slice(0, 16),
          genre: (offer.genre || "Music").slice(0, 64),
          art: cleanArt,
          trackCount: cleanTracks.length,
          totalAlbumTracks: cleanTracks.length,
          tracks: cleanTracks,
          pressing: cleanPressing,
          unlockedPressingTiers,
          isFullAlbum: true,
          pricePaid: nextPricePaid,
          source: offer.isWildcardSlot ? "wildcard" : "daily-pick",
          isPinned: shouldAutoPin,
          shelfOrder,
          personalNote: "",
          purchasedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    }

    await batch.commit();

    return {
      updatedProfile: {
        ...currentProfile,
        coins: nextCoins,
        dailyStoreState: nextDailyState,
        tasteProfile: nextTasteProfile,
      },
      collectedAlbum: {
        id: albumId,
        uid,
        collectionId: offer.collectionId.slice(0, 64),
        title: offer.title.slice(0, 160),
        artist: offer.artist.slice(0, 160),
        year: (offer.year || existingPartialAlbum?.year || "").slice(0, 16),
        genre: (offer.genre || existingPartialAlbum?.genre || "Music").slice(0, 64),
        art: cleanArt || null,
        trackCount: cleanTracks.length,
        totalAlbumTracks: cleanTracks.length,
        tracks: cleanTracks,
        pressing: cleanPressing,
        unlockedPressingTiers,
        isFullAlbum: true,
        pricePaid: nextPricePaid,
        source: existingPartialAlbum
          ? existingPartialAlbum.source
          : offer.isWildcardSlot
            ? "wildcard"
            : "daily-pick",
        isPinned: shouldAutoPin,
        shelfOrder,
        personalNote: existingPartialAlbum?.personalNote ?? "",
        purchasedAtMs: existingPartialAlbum?.purchasedAtMs ?? Date.now(),
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function purchaseCloudSingleTrack(
  uid: string,
  currentProfile: StudentProfile,
  existingAlbum: CollectedAlbum | null,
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
  currentAlbumCount: number,
): Promise<{ updatedProfile: StudentProfile; collectedAlbum: CollectedAlbum }> {
  const spendCoins = SINGLE_TRACK_PRICE;
  if (currentProfile.coins < spendCoins) {
    throw new Error("Not enough study coins yet.");
  }
  const cleanSingle = sanitizePortableTracks([track]);
  if (cleanSingle.length === 0) {
    throw new Error("Track unavailable.");
  }
  const purchasedTrack = cleanSingle[0];

  const dateKey = getLocalDateKey();
  const currentDaily = sanitizeDailyStoreState(currentProfile.dailyStoreState, dateKey);
  const nextDailyState = {
    dateKey,
    purchasedOfferIds: currentDaily.purchasedOfferIds,
    wildcardUsedDate: albumMeta.isWildcardSlot
      ? dateKey
      : currentDaily.wildcardUsedDate,
    lockedWildcard: albumMeta.isWildcardSlot
      ? currentDaily.lockedWildcard ??
        buildLockedWildcardFromOffer({
          collectionId: albumMeta.collectionId,
          title: albumMeta.title,
          artist: albumMeta.artist,
          year: albumMeta.year,
          genre: albumMeta.genre,
          art: albumMeta.art,
          trackCount: albumMeta.totalAlbumTracks,
        })
      : currentDaily.lockedWildcard ?? null,
    manualRefreshCount: currentDaily.manualRefreshCount ?? 0,
  };
  const { profile: nextTasteProfile } = mergeTracksIntoTasteProfile(
    currentProfile.tasteProfile,
    [purchasedTrack],
  );
  const nextCoins = currentProfile.coins - spendCoins;

  const safeCid = albumMeta.collectionId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
  const albumId = existingAlbum ? existingAlbum.id : `album-${safeCid || Date.now()}`;
  const path = `users/${uid}/collectedAlbums/${albumId}`;

  const mergedTracks = existingAlbum
    ? isTrackOwnedInAlbum(existingAlbum, purchasedTrack)
      ? existingAlbum.tracks
      : [...existingAlbum.tracks, purchasedTrack].slice(0, 50)
    : [purchasedTrack];
  const totalAlbumTracks = Math.max(
    mergedTracks.length,
    Math.min(50, albumMeta.totalAlbumTracks || existingAlbum?.totalAlbumTracks || mergedTracks.length),
  );
  const becomesFull = mergedTracks.length >= totalAlbumTracks && totalAlbumTracks > 0 && (Boolean(existingAlbum) ? totalAlbumTracks > 1 : totalAlbumTracks === 1);
  const nextUnlockedTiers: VinylPressingTier[] = becomesFull
    ? [...PRESSING_TIER_ORDER]
    : existingAlbum
      ? sortUnlockedPressingTiers(existingAlbum.unlockedPressingTiers)
      : ["black"];
  const nextPressing =
    becomesFull && albumMeta.fullPressing
      ? sanitizeAlbumPressing(albumMeta.fullPressing)
      : existingAlbum
        ? existingAlbum.pressing
        : { ...CLASSIC_BLACK_PRESSING };
  const nextPricePaid = (existingAlbum?.pricePaid ?? 0) + spendCoins;
  const cleanArt =
    (albumMeta.art || existingAlbum?.art || purchasedTrack.art || "").slice(0, 512);

  try {
    const batch = writeBatch(db);
    const firestoreDailyState = {
      dateKey: nextDailyState.dateKey,
      purchasedOfferIds: nextDailyState.purchasedOfferIds,
      wildcardUsedDate: nextDailyState.wildcardUsedDate,
      lockedWildcard: nextDailyState.lockedWildcard ?? null,
    };
    batch.update(
      doc(db, "users", uid),
      stripUndefinedForFirestore({
        coins: nextCoins,
        dailyStoreState: firestoreDailyState,
        tasteProfile: nextTasteProfile,
        updatedAt: serverTimestamp(),
      }),
    );

    if (existingAlbum) {
      batch.update(
        doc(db, "users", uid, "collectedAlbums", albumId),
        stripUndefinedForFirestore({
          collectionId: albumMeta.collectionId.slice(0, 64),
          title: albumMeta.title.slice(0, 160),
          artist: albumMeta.artist.slice(0, 160),
          year: (albumMeta.year || existingAlbum.year || "").slice(0, 16),
          genre: (albumMeta.genre || existingAlbum.genre || "Music").slice(0, 64),
          art: cleanArt,
          trackCount: mergedTracks.length,
          totalAlbumTracks,
          tracks: mergedTracks,
          pressing: nextPressing,
          unlockedPressingTiers: nextUnlockedTiers,
          isFullAlbum: becomesFull || existingAlbum.isFullAlbum,
          pricePaid: nextPricePaid,
          updatedAt: serverTimestamp(),
        }),
      );
    } else {
      batch.set(
        doc(db, "users", uid, "collectedAlbums", albumId),
        stripUndefinedForFirestore({
          uid,
          collectionId: albumMeta.collectionId.slice(0, 64),
          title: albumMeta.title.slice(0, 160),
          artist: albumMeta.artist.slice(0, 160),
          year: (albumMeta.year || "").slice(0, 16),
          genre: (albumMeta.genre || "Music").slice(0, 64),
          art: cleanArt,
          trackCount: mergedTracks.length,
          totalAlbumTracks,
          tracks: mergedTracks,
          pressing: nextPressing,
          unlockedPressingTiers: nextUnlockedTiers,
          isFullAlbum: becomesFull,
          pricePaid: nextPricePaid,
          source: albumMeta.isWildcardSlot ? "wildcard" : "single-tracks",
          isPinned: false,
          shelfOrder: Math.max(0, Math.floor(currentAlbumCount)),
          personalNote: "",
          purchasedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    }

    await batch.commit();

    return {
      updatedProfile: {
        ...currentProfile,
        coins: nextCoins,
        dailyStoreState: nextDailyState,
        tasteProfile: nextTasteProfile,
      },
      collectedAlbum: {
        id: albumId,
        uid,
        collectionId: albumMeta.collectionId.slice(0, 64),
        title: albumMeta.title.slice(0, 160),
        artist: albumMeta.artist.slice(0, 160),
        year: (albumMeta.year || existingAlbum?.year || "").slice(0, 16),
        genre: (albumMeta.genre || existingAlbum?.genre || "Music").slice(0, 64),
        art: cleanArt || null,
        trackCount: mergedTracks.length,
        totalAlbumTracks,
        tracks: mergedTracks,
        pressing: nextPressing,
        unlockedPressingTiers: nextUnlockedTiers,
        isFullAlbum: becomesFull || Boolean(existingAlbum?.isFullAlbum),
        pricePaid: nextPricePaid,
        source: existingAlbum
          ? existingAlbum.source
          : albumMeta.isWildcardSlot
            ? "wildcard"
            : "single-tracks",
        isPinned: existingAlbum?.isPinned ?? false,
        shelfOrder: existingAlbum?.shelfOrder ?? Math.max(0, Math.floor(currentAlbumCount)),
        personalNote: existingAlbum?.personalNote ?? "",
        purchasedAtMs: existingAlbum?.purchasedAtMs ?? Date.now(),
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function unlockCloudAlbumPressingTier(
  uid: string,
  currentProfile: StudentProfile,
  album: CollectedAlbum,
  nextTier: VinylPressingTier,
  tierPrice: number,
  nextPressingSpec: AlbumPressingSpec,
): Promise<{ updatedProfile: StudentProfile; collectedAlbum: CollectedAlbum }> {
  const spendCoins = Math.max(5, Math.min(50, Math.round(tierPrice)));
  if (currentProfile.coins < spendCoins) {
    throw new Error("Not enough study coins yet.");
  }

  const dateKey = getLocalDateKey();
  const currentDaily = sanitizeDailyStoreState(currentProfile.dailyStoreState, dateKey);
  const nextCoins = currentProfile.coins - spendCoins;
  const nextUnlockedTiers = sortUnlockedPressingTiers([
    ...album.unlockedPressingTiers,
    nextTier,
  ]);
  const cleanPressing = sanitizeAlbumPressing(nextPressingSpec);
  const nextPricePaid = album.pricePaid + spendCoins;
  const path = `users/${uid}/collectedAlbums/${album.id}`;

  try {
    const batch = writeBatch(db);
    const firestoreDailyState = {
      dateKey: currentDaily.dateKey,
      purchasedOfferIds: currentDaily.purchasedOfferIds,
      wildcardUsedDate: currentDaily.wildcardUsedDate,
      lockedWildcard: currentDaily.lockedWildcard ?? null,
    };
    batch.update(
      doc(db, "users", uid),
      stripUndefinedForFirestore({
        coins: nextCoins,
        dailyStoreState: firestoreDailyState,
        tasteProfile: currentProfile.tasteProfile,
        updatedAt: serverTimestamp(),
      }),
    );
    batch.update(
      doc(db, "users", uid, "collectedAlbums", album.id),
      stripUndefinedForFirestore({
        pressing: cleanPressing,
        unlockedPressingTiers: nextUnlockedTiers,
        pricePaid: nextPricePaid,
        updatedAt: serverTimestamp(),
      }),
    );
    await batch.commit();

    return {
      updatedProfile: {
        ...currentProfile,
        coins: nextCoins,
        dailyStoreState: currentDaily,
      },
      collectedAlbum: {
        ...album,
        pressing: cleanPressing,
        unlockedPressingTiers: nextUnlockedTiers,
        pricePaid: nextPricePaid,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordCloudDailyStoreRefresh(
  uid: string,
  currentProfile: StudentProfile,
  nextRefreshCount: number,
  dateKey = getLocalDateKey(),
): Promise<StudentProfile> {
  const currentDaily = sanitizeDailyStoreState(currentProfile.dailyStoreState, dateKey);
  const clampedCount = Math.max(0, Math.min(2, Math.floor(nextRefreshCount)));
  saveLocalDailyRefreshCount(uid, dateKey, clampedCount);
  const nextDailyState = {
    ...currentDaily,
    dateKey,
    manualRefreshCount: clampedCount,
  };
  const path = `users/${uid}`;
  try {
    await updateDoc(
      doc(db, "users", uid),
      stripUndefinedForFirestore({
        dailyStoreState: nextDailyState,
        updatedAt: serverTimestamp(),
      }),
    );
    return {
      ...currentProfile,
      dailyStoreState: nextDailyState,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function enrichCloudCollectedAlbumMeta(
  uid: string,
  albumId: string,
  meta: {
    collectionId: string;
    art?: string | null;
    year?: string;
    genre?: string;
    totalAlbumTracks: number;
  },
): Promise<void> {
  const safeId = albumId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 128);
  if (!safeId) return;
  const path = `users/${uid}/collectedAlbums/${safeId}`;
  const payload: Record<string, unknown> = {
    collectionId: meta.collectionId.slice(0, 64),
    totalAlbumTracks: Math.max(1, Math.min(50, Math.round(meta.totalAlbumTracks))),
    updatedAt: serverTimestamp(),
  };
  if (typeof meta.art === "string" && meta.art.trim()) {
    payload.art = meta.art.trim().slice(0, 512);
  }
  if (typeof meta.year === "string" && meta.year.trim()) {
    payload.year = meta.year.trim().slice(0, 16);
  }
  if (typeof meta.genre === "string" && meta.genre.trim()) {
    payload.genre = meta.genre.trim().slice(0, 64);
  }
  try {
    await updateDoc(doc(db, "users", uid, "collectedAlbums", safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudCollectedAlbum(
  uid: string,
  albumId: string,
  patch: {
    isPinned?: boolean;
    shelfOrder?: number;
    personalNote?: string;
    pressing?: AlbumPressingSpec;
  },
): Promise<void> {
  const safeId = albumId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 128);
  if (!safeId) return;
  const path = `users/${uid}/collectedAlbums/${safeId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof patch.isPinned === "boolean") {
    payload.isPinned = patch.isPinned;
  }
  if (typeof patch.shelfOrder === "number" && Number.isFinite(patch.shelfOrder)) {
    payload.shelfOrder = Math.max(0, Math.min(100000, Math.floor(patch.shelfOrder)));
  }
  if (typeof patch.personalNote === "string") {
    payload.personalNote = patch.personalNote.slice(0, 500);
  }
  if (patch.pressing) {
    payload.pressing = sanitizeAlbumPressing(patch.pressing);
  }

  try {
    await updateDoc(doc(db, "users", uid, "collectedAlbums", safeId), stripUndefinedForFirestore(payload));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function batchReorderCloudCollectedAlbums(
  uid: string,
  updates: Array<{ id: string; shelfOrder: number }>,
): Promise<void> {
  if (updates.length === 0) return;
  const path = `users/${uid}/collectedAlbums`;
  try {
    const batch = writeBatch(db);
    for (const item of updates) {
      const safeId = item.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 128);
      if (!safeId) continue;
      batch.update(doc(db, "users", uid, "collectedAlbums", safeId), {
        shelfOrder: Math.max(0, Math.min(100000, Math.floor(item.shelfOrder))),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudCourses(
  uid: string,
  courses: readonly StudentCourse[],
): Promise<StudentCourse[]> {
  const cleanCourses = sanitizeStudentCourses(courses);
  const path = `users/${uid}`;
  try {
    await updateDoc(
      doc(db, "users", uid),
      stripUndefinedForFirestore({
        courses: cleanCourses,
        updatedAt: serverTimestamp(),
      }),
    );
    return cleanCourses;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function stampCloudAlbumMilestone(
  uid: string,
  album: CollectedAlbum,
  stamp: SleeveMilestoneStamp,
): Promise<SleeveMilestoneStamp[]> {
  const safeId = album.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 128);
  const existing = sanitizeMilestoneStamps(album.milestoneStamps);
  const nextStamps = sanitizeMilestoneStamps([stamp, ...existing]);
  if (!safeId) return nextStamps;

  const path = `users/${uid}/collectedAlbums/${safeId}`;
  try {
    await updateDoc(
      doc(db, "users", uid, "collectedAlbums", safeId),
      stripUndefinedForFirestore({
        milestoneStamps: nextStamps,
        updatedAt: serverTimestamp(),
      }),
    );
    return nextStamps;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
