import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from "firebase/auth";
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { sanitizeCourseExamDate, sanitizeMilestoneStamps, sanitizeStudentCourses } from "./courses";
import {
  OperationType,
  auth,
  authPersistenceReady,
  db,
  handleFirestoreError,
  testFirestoreConnection,
} from "./firebase";
import { sanitizeHostDuo } from "./hosts";
import {
  CLASSIC_BLACK_PRESSING,
  PRESSING_TIER_ORDER,
  SINGLE_TRACK_PRICE,
  buildLockedWildcardFromOffer,
  getLocalDateKey,
  mergeTracksIntoTasteProfile,
  sanitizeAlbumPressing,
  sanitizeDailyStoreState,
  sanitizeTasteProfile,
  saveLocalDailyRefreshCount,
  sortUnlockedPressingTiers,
} from "./recordStore";
import { sanitizePortableTracks } from "./savedStations";
import {
  GUEST_UID,
  PRESET_SECURITY_QUESTIONS,
  appendMilestoneStampBounded,
  buildFirestoreAlbumFields,
  buildFirestoreAlbumTrackChunkFields,
  buildFirestoreStationFields,
  buildFirestoreStudySessionFields,
  clampShelfOrder,
  createDefaultStudentProfile,
  hydrateCollectedAlbumFromDoc,
  isGuestUid,
  sanitizeDailyStoreForFirestore,
  sanitizeDocId,
  sanitizeProfileRecord,
} from "./studentProfileHelpers";
import {
  buildAutoEquipSettingsForItem,
  calculateCoopBonusCoins,
  calculateStudyCoins,
  clampStudyMinutes,
  getShopItemById,
  sanitizeSettingsForEntitlements,
} from "./studentShop";
import { DEFAULT_STUDIO_SETTINGS, sanitizeStudioSettings } from "./studioSettings";
import {
  advanceStreakForStudyCompletion,
  computeEffectiveStreak,
  getMilestoneById,
  isMilestoneClaimed,
  isMilestoneUnlocked,
  mergeStreakWithSessionHistory,
  resolveMilestoneRewardPlan,
} from "./studyStreaks";
import {
  WINTER_GIFT_ALBUM_ID,
  buildWinterGiftAlbum,
  isWinterGiftAlbum,
} from "./winterGift";
import {
  BETA_BEA_ORIGINAL_ALBUM_ID,
  type BetaVinylPromoMode,
  buildBetaCustomAlbum,
  findExistingBeaAlbum,
  mergeBetaCustomPressingIntoAlbum,
} from "./betaCustomVinyl";
import {
  PLAYLIST_2026_ALBUM_ID,
  buildPlaylistCustomAlbum,
  isPlaylistCustomDiscAlbum,
  splitTracksForFirestore,
  stitchAlbumTracks,
} from "./playlistCustomDisc";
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
  StudentSecurityChallenge,
  StudentTasteProfile,
  StudioSettings,
  StudySessionRecord,
  StudyStreakState,
  Track,
  VinylPressingTier,
} from "../types";

export { PRESET_SECURITY_QUESTIONS, createDefaultStudentProfile, isGuestUid };
export type { StudyCompletionMeta } from "./studentProfileHelpers";

import type { StudyCompletionMeta } from "./studentProfileHelpers";

export interface AccountHydrationPayload {
  user: StudentAccountUser;
  profile: StudentProfile;
  studySessions: StudySessionRecord[];
  savedStations: SavedStation[];
  collectedAlbums: CollectedAlbum[];
}

const GUEST_MODE_KEY = "airroom-guest-mode-v1";
const GUEST_PROFILE_KEY = "airroom-student-guest-v1";
const GUEST_SESSIONS_KEY = "airroom-student-guest-sessions-v1";
const GUEST_STATIONS_KEY = "airroom-student-guest-stations-v1";
const GUEST_ALBUMS_KEY = "airroom-collected-albums-v1";
const SECURITY_VERIFIED_UIDS_KEY = "airroom-security-verified-uids-v1";

const MAX_STORED_SESSIONS = 120;
const MAX_STORED_STATIONS = 24;
const MAX_STORED_ALBUMS = 200;

function toEpochMs(value: unknown, fallback = Date.now()): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (value && typeof value === "object" && typeof (value as Timestamp).toMillis === "function") {
    return (value as Timestamp).toMillis();
  }
  return fallback;
}

function getActiveCloudUid(): string | null {
  const uid = auth.currentUser?.uid;
  return uid && !isGuestUid(uid) ? uid : null;
}

function shouldUseGuestStorage(): boolean {
  return !getActiveCloudUid();
}

export function isGuestModeEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(GUEST_MODE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setGuestModeEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (enabled) {
      window.localStorage.setItem(GUEST_MODE_KEY, "1");
    } else {
      window.localStorage.removeItem(GUEST_MODE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function loadGuestJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveGuestJson(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function loadGuestProfile(): StudentProfile {
  const raw = loadGuestJson<Partial<StudentProfile> | undefined>(
    GUEST_PROFILE_KEY,
    undefined,
  );
  return sanitizeProfileRecord(raw, GUEST_UID, "Guest Student");
}

function saveGuestProfile(profile: StudentProfile): StudentProfile {
  const clean = sanitizeProfileRecord(profile, GUEST_UID, "Guest Student");
  saveGuestJson(GUEST_PROFILE_KEY, clean);
  return clean;
}

function loadGuestSessions(): StudySessionRecord[] {
  const raw = loadGuestJson<StudySessionRecord[]>(GUEST_SESSIONS_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && typeof item === "object" && typeof item.id === "string")
    .slice(0, MAX_STORED_SESSIONS)
    .sort((a, b) => b.completedAtMs - a.completedAtMs);
}

function saveGuestSessions(sessions: StudySessionRecord[]): void {
  saveGuestJson(GUEST_SESSIONS_KEY, sessions.slice(0, MAX_STORED_SESSIONS));
}

function loadGuestStations(): SavedStation[] {
  const raw = loadGuestJson<SavedStation[]>(GUEST_STATIONS_KEY, []);
  if (!Array.isArray(raw)) return [];
  const out: SavedStation[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const tracks = sanitizePortableTracks(item.tracks);
    if (tracks.length === 0) continue;
    out.push({
      id: sanitizeDocId(item.id || `station-${out.length}`, "station"),
      name: (item.name?.trim() || "Study Crate").slice(0, 64),
      showName: (item.showName?.trim() || "AIRROOM Study").slice(0, 64),
      banterMode:
        item.banterMode === "three" || item.banterMode === "chill"
          ? item.banterMode
          : "every",
      tracks,
      hosts: sanitizeHostDuo(item.hosts),
      settings: sanitizeStudioSettings(item.settings),
      savedAt: Math.max(1, Math.floor(item.savedAt || Date.now())),
    });
    if (out.length >= MAX_STORED_STATIONS) break;
  }
  return out.sort((a, b) => b.savedAt - a.savedAt);
}

function saveGuestStations(stations: SavedStation[]): void {
  saveGuestJson(GUEST_STATIONS_KEY, stations.slice(0, MAX_STORED_STATIONS));
}

function loadGuestAlbums(): CollectedAlbum[] {
  const raw = loadGuestJson<Record<string, unknown>[]>(GUEST_ALBUMS_KEY, []);
  if (!Array.isArray(raw)) return [];
  const out: CollectedAlbum[] = [];
  let strippedWinterGift = false;
  for (let i = 0; i < raw.length && out.length < MAX_STORED_ALBUMS; i++) {
    const item = raw[i];
    if (!item || typeof item !== "object") continue;
    const id = sanitizeDocId(String(item.id || `album-${i}`), "album");
    const hydrated = hydrateCollectedAlbumFromDoc(item, id, GUEST_UID);
    if (!hydrated) continue;
    if (isWinterGiftAlbum(hydrated)) {
      strippedWinterGift = true;
      continue;
    }
    out.push(hydrated);
  }
  const sorted = out.sort((a, b) => a.shelfOrder - b.shelfOrder);
  if (strippedWinterGift) {
    saveGuestAlbums(sorted);
  }
  return sorted;
}

function saveGuestAlbums(albums: CollectedAlbum[]): void {
  saveGuestJson(GUEST_ALBUMS_KEY, albums.slice(0, MAX_STORED_ALBUMS));
}

export function hydrateGuestStudentAccount(): AccountHydrationPayload {
  setGuestModeEnabled(true);
  const profile = loadGuestProfile();
  return {
    user: {
      uid: GUEST_UID,
      email: "local@airroom.study",
      displayName: profile.displayName || "Guest Student",
    },
    profile,
    studySessions: loadGuestSessions(),
    savedStations: loadGuestStations(),
    collectedAlbums: loadGuestAlbums(),
  };
}

let authFlowInProgress = false;

function readVerifiedUidSet(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(SECURITY_VERIFIED_UIDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((v): v is string => typeof v === "string" && v.length > 0).slice(-20);
  } catch {
    return [];
  }
}

export function isSecurityQuestionVerifiedOnDevice(uid: string | null | undefined): boolean {
  if (!uid || isGuestUid(uid)) return false;
  return readVerifiedUidSet().includes(uid);
}

export function markSecurityQuestionVerifiedOnDevice(uid: string): void {
  if (typeof window === "undefined" || !uid || isGuestUid(uid)) return;
  try {
    const next = [...readVerifiedUidSet().filter((item) => item !== uid), uid].slice(-20);
    window.localStorage.setItem(SECURITY_VERIFIED_UIDS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

export function clearSecurityQuestionVerifiedOnDevice(uid: string | null | undefined): void {
  if (typeof window === "undefined" || !uid || isGuestUid(uid)) return;
  try {
    const next = readVerifiedUidSet().filter((item) => item !== uid);
    window.localStorage.setItem(SECURITY_VERIFIED_UIDS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

function normalizeSecurityAnswer(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, " ");
}

function generateSaltHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(value: string): Promise<string> {
  const encoded = new TextEncoder().encode(value);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function constantTimeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function createSecurityChallengeForUid(
  uid: string,
  question: string,
  answer: string,
): Promise<StudentSecurityChallenge> {
  const cleanQuestion = question.trim().slice(0, 160);
  const normalizedAnswer = normalizeSecurityAnswer(answer);
  if (cleanQuestion.length < 5) {
    throw new Error("Security question must be at least 5 characters.");
  }
  if (normalizedAnswer.length < 2) {
    throw new Error("Security answer must be at least 2 characters.");
  }
  const answerSalt = generateSaltHex(16);
  const answerHash = await sha256Hex(`${uid}:${answerSalt}:${normalizedAnswer}`);
  return {
    question: cleanQuestion,
    answerSalt,
    answerHash,
  };
}

export async function verifySecurityChallengeAnswer(
  uid: string,
  challenge: StudentSecurityChallenge,
  answer: string,
): Promise<boolean> {
  const normalizedAnswer = normalizeSecurityAnswer(answer);
  if (!normalizedAnswer) return false;
  const computed = await sha256Hex(
    `${uid}:${challenge.answerSalt}:${normalizedAnswer}`,
  );
  return constantTimeHexEqual(computed, challenge.answerHash.toLowerCase());
}

export function subscribeToStudentAuth(
  onUserChanged: (user: User | null) => void,
): () => void {
  void testFirestoreConnection();
  return onAuthStateChanged(auth, (user) => {
    if (authFlowInProgress) return;
    if (user) {
      setGuestModeEnabled(false);
    }
    onUserChanged(user);
  });
}

function mapEmailAuthError(error: unknown, fallback: string): Error {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code ?? "")
      : "";
  if (code === "auth/invalid-email") {
    return new Error("Please enter a valid email address.");
  }
  if (code === "auth/user-disabled") {
    return new Error("This account has been disabled.");
  }
  if (
    code === "auth/invalid-credential" ||
    code === "auth/user-not-found" ||
    code === "auth/wrong-password"
  ) {
    return new Error("Incorrect email or password.");
  }
  if (code === "auth/email-already-in-use") {
    return new Error("An account with that email already exists. Try signing in instead.");
  }
  if (code === "auth/weak-password") {
    return new Error("Password must be at least 6 characters.");
  }
  if (code === "auth/too-many-requests") {
    return new Error("Too many attempts. Please wait a moment and try again.");
  }
  if (code === "auth/operation-not-allowed") {
    return new Error(
      "Email & Password sign-in is not enabled in Firebase Authentication yet.",
    );
  }
  if (code === "auth/network-request-failed") {
    return new Error(
      "Sign-in needs an internet connection. Check your connection or continue in Local Guest Mode below.",
    );
  }
  return error instanceof Error ? error : new Error(fallback);
}

export async function signInWithEmailStudent(
  email: string,
  password: string,
): Promise<{ user: User; securityChallenge: StudentSecurityChallenge | null }> {
  const trimmedEmail = email.trim();
  if (!trimmedEmail || !password) {
    throw new Error("Enter both your email and password.");
  }
  authFlowInProgress = true;
  try {
    await authPersistenceReady;
    const result = await signInWithEmailAndPassword(auth, trimmedEmail, password);
    const activeUser = auth.currentUser ?? result.user;
    clearSecurityQuestionVerifiedOnDevice(activeUser.uid);
    const profile = await ensureCloudStudentProfileDoc(activeUser);
    return {
      user: activeUser,
      securityChallenge: profile.securityChallenge ?? null,
    };
  } catch (error) {
    throw mapEmailAuthError(error, "Could not sign in with email and password.");
  } finally {
    authFlowInProgress = false;
  }
}

export async function signUpWithEmailStudent(
  email: string,
  password: string,
  securityQuestion: string,
  securityAnswer: string,
  displayName?: string,
): Promise<User> {
  const trimmedEmail = email.trim();
  const trimmedName = displayName?.trim() || "";
  const cleanQuestion = securityQuestion.trim().slice(0, 160);
  const normalizedAnswer = normalizeSecurityAnswer(securityAnswer);

  if (!trimmedEmail) {
    throw new Error("Enter your email address.");
  }
  if (password.length < 6) {
    throw new Error("Password must be at least 6 characters.");
  }
  if (cleanQuestion.length < 5) {
    throw new Error("Choose or write a security question (at least 5 characters).");
  }
  if (normalizedAnswer.length < 2) {
    throw new Error("Enter a security answer (at least 2 characters).");
  }

  authFlowInProgress = true;
  try {
    await authPersistenceReady;
    const result = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
    const activeUser = auth.currentUser ?? result.user;
    if (trimmedName) {
      await updateProfile(activeUser, { displayName: trimmedName.slice(0, 60) }).catch(
        () => {},
      );
    }
    const challenge = await createSecurityChallengeForUid(
      activeUser.uid,
      cleanQuestion,
      securityAnswer,
    );
    await ensureCloudStudentProfileDoc(activeUser, challenge);
    markSecurityQuestionVerifiedOnDevice(activeUser.uid);
    setGuestModeEnabled(false);
    return activeUser;
  } catch (error) {
    throw mapEmailAuthError(error, "Could not create your student account.");
  } finally {
    authFlowInProgress = false;
  }
}

export async function fetchCloudSecurityChallenge(
  firebaseUser: User,
): Promise<StudentSecurityChallenge | null> {
  const profile = await ensureCloudStudentProfileDoc(firebaseUser);
  return profile.securityChallenge ?? null;
}

export async function verifyStudentSecurityAnswer(
  challenge: StudentSecurityChallenge,
  answer: string,
): Promise<User> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error("Please sign in again first.");
  }
  const ok = await verifySecurityChallengeAnswer(user.uid, challenge, answer);
  if (!ok) {
    throw new Error("Incorrect security answer. Check your answer and try again.");
  }
  markSecurityQuestionVerifiedOnDevice(user.uid);
  setGuestModeEnabled(false);
  return user;
}

export async function saveStudentSecurityChallenge(
  question: string,
  answer: string,
): Promise<User> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error("Please sign in again first.");
  }
  const challenge = await createSecurityChallengeForUid(user.uid, question, answer);
  const profilePath = `users/${user.uid}`;
  try {
    await updateDoc(doc(db, "users", user.uid), {
      securityChallenge: challenge,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, profilePath);
  }
  markSecurityQuestionVerifiedOnDevice(user.uid);
  setGuestModeEnabled(false);
  return user;
}

export async function sendStudentPasswordReset(email: string): Promise<void> {
  const trimmedEmail = email.trim();
  if (!trimmedEmail) {
    throw new Error("Enter your email address first to reset your password.");
  }
  try {
    await sendPasswordResetEmail(auth, trimmedEmail);
  } catch (error) {
    throw mapEmailAuthError(error, "Could not send password reset email.");
  }
}

export async function signOutStudent(): Promise<void> {
  setGuestModeEnabled(false);
  if (auth.currentUser) {
    clearSecurityQuestionVerifiedOnDevice(auth.currentUser.uid);
    await signOut(auth);
  }
}

async function ensureCloudStudentProfileDoc(
  firebaseUser: User,
  initialSecurityChallenge?: StudentSecurityChallenge | null,
): Promise<StudentProfile> {
  const uid = firebaseUser.uid;
  const fallbackName =
    firebaseUser.displayName?.trim() ||
    firebaseUser.email?.split("@")[0] ||
    "Student";
  const profilePath = `users/${uid}`;
  const profileRef = doc(db, "users", uid);

  let snap;
  try {
    snap = await getDoc(profileRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }

  if (snap.exists()) {
    return sanitizeProfileRecord(
      snap.data() as Record<string, unknown>,
      uid,
      fallbackName,
    );
  }

  const fresh = createDefaultStudentProfile(uid, fallbackName);
  if (initialSecurityChallenge) {
    fresh.securityChallenge = initialSecurityChallenge;
  }
  const createPayload = {
    uid: fresh.uid,
    displayName: fresh.displayName,
    coins: 0,
    totalStudyMinutes: 0,
    completedSessions: 0,
    unlockedItems: [] as ShopItemId[],
    settings: fresh.settings,
    tasteProfile: fresh.tasteProfile,
    dailyStoreState: sanitizeDailyStoreForFirestore(fresh.dailyStoreState),
    streakState: fresh.streakState,
    courses: [] as StudentCourse[],
    hasPickedStarterPlaylist: false,
    ...(initialSecurityChallenge ? { securityChallenge: initialSecurityChallenge } : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    return await runTransaction(db, async (tx) => {
      const existingSnap = await tx.get(profileRef);
      if (existingSnap.exists()) {
        return sanitizeProfileRecord(
          existingSnap.data() as Record<string, unknown>,
          uid,
          fallbackName,
        );
      }
      tx.set(profileRef, createPayload);
      return fresh;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, profilePath);
  }
}

const inFlightHydrationsByUid = new Map<string, Promise<AccountHydrationPayload>>();

async function executeHydrateFirebaseStudentAccount(
  firebaseUser: User,
): Promise<AccountHydrationPayload> {
  const uid = firebaseUser.uid;
  const profile = await ensureCloudStudentProfileDoc(firebaseUser);

  const sessionsPath = `users/${uid}/studySessions`;
  const stationsPath = `users/${uid}/savedStations`;
  const albumsPath = `users/${uid}/collectedAlbums`;

  let studySessions: StudySessionRecord[] = [];
  try {
    const q = query(
      collection(db, "users", uid, "studySessions"),
      where("uid", "==", uid),
      limit(MAX_STORED_SESSIONS),
    );
    const snap = await getDocs(q);
    studySessions = snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          uid,
          durationMinutes: clampStudyMinutes(Number(data.durationMinutes ?? 25)),
          coinsEarned:
            typeof data.coinsEarned === "number" && Number.isFinite(data.coinsEarned)
              ? Math.max(0, Math.min(405, Math.floor(data.coinsEarned)))
              : 0,
          status: data.status === "abandoned" ? "abandoned" : "completed",
          completedAtMs: toEpochMs(data.completedAt, Date.now()),
          ...(typeof data.courseId === "string" ? { courseId: data.courseId } : {}),
          ...(typeof data.courseTitle === "string" ? { courseTitle: data.courseTitle } : {}),
          ...(typeof data.examDateIso === "string" ? { examDateIso: data.examDateIso } : {}),
          ...(typeof data.albumId === "string" ? { albumId: data.albumId } : {}),
          ...(typeof data.albumTitle === "string" ? { albumTitle: data.albumTitle } : {}),
          ...(typeof data.albumArtist === "string" ? { albumArtist: data.albumArtist } : {}),
          ...(typeof data.coopRoomId === "string" ? { coopRoomId: data.coopRoomId } : {}),
          ...(typeof data.coopPeerCount === "number" ? { coopPeerCount: data.coopPeerCount } : {}),
          ...(typeof data.coopBonusCoins === "number" ? { coopBonusCoins: data.coopBonusCoins } : {}),
          ...(typeof data.startedHour === "number" ? { startedHour: data.startedHour } : {}),
        } satisfies StudySessionRecord;
      })
      .sort((a, b) => b.completedAtMs - a.completedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, sessionsPath);
  }

  let savedStations: SavedStation[] = [];
  try {
    const q = query(
      collection(db, "users", uid, "savedStations"),
      where("uid", "==", uid),
      limit(MAX_STORED_STATIONS),
    );
    const snap = await getDocs(q);
    savedStations = snap.docs
      .map((d) => {
        const data = d.data() as Partial<SavedStation>;
        const tracks = sanitizePortableTracks(data.tracks);
        if (tracks.length === 0) return null;
        return {
          id: d.id,
          name: (data.name?.trim() || "Study Crate").slice(0, 64),
          showName: (data.showName?.trim() || "AIRROOM Study").slice(0, 64),
          banterMode:
            data.banterMode === "three" || data.banterMode === "chill"
              ? data.banterMode
              : "every",
          tracks,
          hosts: sanitizeHostDuo(data.hosts),
          settings: sanitizeStudioSettings(data.settings),
          savedAt:
            typeof data.savedAt === "number" && Number.isFinite(data.savedAt)
              ? Math.max(1, Math.floor(data.savedAt))
              : Date.now(),
        } satisfies SavedStation;
      })
      .filter((s): s is SavedStation => s !== null)
      .sort((a, b) => b.savedAt - a.savedAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, stationsPath);
  }

  let collectedAlbums: CollectedAlbum[] = [];
  try {
    const q = query(
      collection(db, "users", uid, "collectedAlbums"),
      where("uid", "==", uid),
      limit(MAX_STORED_ALBUMS),
    );
    const snap = await getDocs(q);
    collectedAlbums = snap.docs
      .map((d) =>
        hydrateCollectedAlbumFromDoc(
          d.data() as Record<string, unknown>,
          d.id,
          uid,
        ),
      )
      .filter((a): a is CollectedAlbum => a !== null)
      .sort((a, b) => a.shelfOrder - b.shelfOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, albumsPath);
  }

  for (let i = 0; i < collectedAlbums.length; i += 1) {
    const album = collectedAlbums[i];
    if (
      album &&
      isPlaylistCustomDiscAlbum(album) &&
      album.trackCount > album.tracks.length
    ) {
      const chunksPath = `users/${uid}/collectedAlbums/${album.id}/trackChunks`;
      try {
        const chunkSnap = await getDocs(
          query(
            collection(db, "users", uid, "collectedAlbums", album.id, "trackChunks"),
            where("uid", "==", uid),
            limit(20),
          ),
        );
        const stitched = stitchAlbumTracks(
          album.tracks,
          chunkSnap.docs.map((d) => d.data() as { chunkIndex?: unknown; tracks?: unknown }),
        );
        if (stitched.length > album.tracks.length) {
          collectedAlbums[i] = {
            ...album,
            tracks: stitched,
            trackCount: stitched.length,
            totalAlbumTracks: Math.max(stitched.length, album.totalAlbumTracks || 0),
          };
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, chunksPath);
      }
    }
  }

  return {
    user: {
      uid,
      email: firebaseUser.email || "",
      displayName: profile.displayName,
    },
    profile,
    studySessions,
    savedStations,
    collectedAlbums,
  };
}

export async function hydrateFirebaseStudentAccount(
  firebaseUser: User,
): Promise<AccountHydrationPayload> {
  const uid = firebaseUser.uid;
  const existing = inFlightHydrationsByUid.get(uid);
  if (existing) {
    return existing;
  }
  const promise = executeHydrateFirebaseStudentAccount(firebaseUser).finally(() => {
    if (inFlightHydrationsByUid.get(uid) === promise) {
      inFlightHydrationsByUid.delete(uid);
    }
  });
  inFlightHydrationsByUid.set(uid, promise);
  return promise;
}

export function subscribeToCloudStudentProfile(
  uid: string,
  fallbackDisplayName: string,
  onProfile: (profile: StudentProfile) => void,
): () => void {
  if (isGuestUid(uid) || auth.currentUser?.uid !== uid) {
    return () => {};
  }
  const path = `users/${uid}`;
  const ref = doc(db, "users", uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      onProfile(
        sanitizeProfileRecord(
          snap.data() as Record<string, unknown>,
          uid,
          fallbackDisplayName,
        ),
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    },
  );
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
  if (shouldUseGuestStorage()) {
    const profile = loadGuestProfile();
    const { cleanMinutes, baseCoins, coopBonusCoins, coinsEarned, record } =
      buildFirestoreStudySessionFields(GUEST_UID, durationMinutes, meta);
    const nextStreakState = advanceStreakForStudyCompletion(profile.streakState);
    const updated = saveGuestProfile({
      ...profile,
      coins: Math.min(1_000_000, profile.coins + coinsEarned),
      totalStudyMinutes: Math.min(1_000_000, profile.totalStudyMinutes + cleanMinutes),
      completedSessions: Math.min(100_000, profile.completedSessions + 1),
      streakState: nextStreakState,
    });
    const nextSessions = [record, ...loadGuestSessions()].slice(0, MAX_STORED_SESSIONS);
    saveGuestSessions(nextSessions);
    return {
      baseCoins,
      coopBonusCoins,
      coinsEarned,
      session: record,
      nextStreakState,
      profile: updated,
    };
  }

  const uid = getActiveCloudUid()!;
  const built = buildFirestoreStudySessionFields(uid, durationMinutes, meta);
  const sessionId = sanitizeDocId(built.record.id, "session");
  const profilePath = `users/${uid}`;
  const profileRef = doc(db, "users", uid);
  const sessionRef = doc(db, "users", uid, "studySessions", sessionId);

  try {
    const resultProfile = await runTransaction(db, async (tx) => {
      const snap = await tx.get(profileRef);
      if (!snap.exists()) {
        throw new Error("Student profile not found.");
      }
      const existing = sanitizeProfileRecord(
        snap.data() as Record<string, unknown>,
        uid,
      );
      const nextStreakState = advanceStreakForStudyCompletion(existing.streakState);
      const nextProfile: StudentProfile = {
        ...existing,
        coins: Math.min(1_000_000, existing.coins + built.coinsEarned),
        totalStudyMinutes: Math.min(
          1_000_000,
          existing.totalStudyMinutes + built.cleanMinutes,
        ),
        completedSessions: Math.min(100_000, existing.completedSessions + 1),
        streakState: nextStreakState,
      };

      tx.update(profileRef, {
        coins: nextProfile.coins,
        totalStudyMinutes: nextProfile.totalStudyMinutes,
        completedSessions: nextProfile.completedSessions,
        streakState: nextStreakState,
        updatedAt: serverTimestamp(),
      });
      tx.set(sessionRef, {
        ...built.docFields,
        completedAt: serverTimestamp(),
      });
      return nextProfile;
    });

    return {
      baseCoins: built.baseCoins,
      coopBonusCoins: built.coopBonusCoins,
      coinsEarned: built.coinsEarned,
      session: { ...built.record, id: sessionId },
      nextStreakState: resultProfile.streakState,
      profile: resultProfile,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }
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
  const milestone = getMilestoneById(params.milestoneId);
  if (!milestone) {
    throw new Error("Milestone not found.");
  }

  if (shouldUseGuestStorage()) {
    const profile = loadGuestProfile();
    const sessions = loadGuestSessions();
    const albums = loadGuestAlbums();
    const seed = mergeStreakWithSessionHistory(profile.streakState, sessions);
    const summary = computeEffectiveStreak(seed);
    if (!isMilestoneUnlocked(milestone, summary)) {
      throw new Error(`Reach a ${milestone.requiredDays}-day study streak to claim this reward.`);
    }
    if (isMilestoneClaimed(milestone, seed.claimedMilestoneIds)) {
      throw new Error("You have already claimed this milestone reward.");
    }
    const plan = resolveMilestoneRewardPlan(milestone, profile.unlockedItems, albums);
    const nextCoins = Math.min(1_000_000, profile.coins + plan.coinsToAward);
    const nextUnlocked =
      plan.unlockFeatureId && !profile.unlockedItems.includes(plan.unlockFeatureId)
        ? [...profile.unlockedItems, plan.unlockFeatureId]
        : profile.unlockedItems;
    const nextSettings = plan.unlockFeatureId
      ? sanitizeSettingsForEntitlements(
          buildAutoEquipSettingsForItem(profile.settings, plan.unlockFeatureId),
          nextUnlocked,
        )
      : profile.settings;
    const nextStreakState: StudyStreakState = {
      ...seed,
      claimedMilestoneIds: [...seed.claimedMilestoneIds, milestone.id],
    };

    let nextTasteProfile = profile.tasteProfile;
    let resultAlbum: CollectedAlbum | null = null;
    const existingPartialAlbum = params.existingPartialAlbumId
      ? albums.find((a) => a.id === params.existingPartialAlbumId) ?? null
      : null;

    if (plan.grantsAlbum && params.bonusOffer) {
      const cleanTracks = sanitizePortableTracks(params.bonusOffer.tracks);
      if (cleanTracks.length > 0) {
        nextTasteProfile = mergeTracksIntoTasteProfile(
          profile.tasteProfile,
          cleanTracks,
        ).profile;
        const safeCid = sanitizeDocId(params.bonusOffer.collectionId, "milestone");
        const albumId = existingPartialAlbum
          ? existingPartialAlbum.id
          : sanitizeDocId(`album-${safeCid || milestone.id}`, "album");
        resultAlbum = {
          id: albumId,
          uid: GUEST_UID,
          collectionId: params.bonusOffer.collectionId.slice(0, 64),
          title: params.bonusOffer.title.slice(0, 160),
          artist: params.bonusOffer.artist.slice(0, 160),
          year: (params.bonusOffer.year || existingPartialAlbum?.year || "").slice(0, 16),
          genre: (params.bonusOffer.genre || existingPartialAlbum?.genre || "Music").slice(0, 64),
          art: params.bonusOffer.art
            ? params.bonusOffer.art.slice(0, 512)
            : existingPartialAlbum?.art?.slice(0, 512) || null,
          trackCount: cleanTracks.length,
          totalAlbumTracks: cleanTracks.length,
          tracks: cleanTracks,
          pressing: sanitizeAlbumPressing(params.bonusOffer.pressing),
          unlockedPressingTiers: [...PRESSING_TIER_ORDER],
          isFullAlbum: true,
          pricePaid: existingPartialAlbum?.pricePaid ?? 0,
          source: existingPartialAlbum ? existingPartialAlbum.source : "streak-milestone",
          isPinned: existingPartialAlbum?.isPinned ?? false,
          shelfOrder: existingPartialAlbum
            ? existingPartialAlbum.shelfOrder
            : albums.length,
          personalNote:
            existingPartialAlbum?.personalNote ||
            milestone.albumReward?.editionNote.slice(0, 500) ||
            "",
          ...(existingPartialAlbum?.milestoneStamps
            ? { milestoneStamps: existingPartialAlbum.milestoneStamps }
            : {}),
          purchasedAtMs: existingPartialAlbum?.purchasedAtMs ?? Date.now(),
        };
        const nextAlbums = existingPartialAlbum
          ? albums.map((a) => (a.id === albumId ? resultAlbum! : a))
          : [...albums, resultAlbum];
        saveGuestAlbums(nextAlbums);
      }
    }

    const updatedProfile = saveGuestProfile({
      ...profile,
      coins: nextCoins,
      unlockedItems: nextUnlocked,
      settings: nextSettings,
      streakState: nextStreakState,
      tasteProfile: nextTasteProfile,
    });
    return {
      updatedProfile,
      collectedAlbum: resultAlbum,
      coinsAdded: plan.coinsToAward,
      unlockedFeatureId: plan.unlockFeatureId,
    };
  }

  const uid = getActiveCloudUid()!;
  const profilePath = `users/${uid}`;
  const profileRef = doc(db, "users", uid);

  let sessions: StudySessionRecord[] = [];
  let albums: CollectedAlbum[] = [];
  try {
    const [sessSnap, albSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, "users", uid, "studySessions"),
          where("uid", "==", uid),
          limit(MAX_STORED_SESSIONS),
        ),
      ),
      getDocs(
        query(
          collection(db, "users", uid, "collectedAlbums"),
          where("uid", "==", uid),
          limit(MAX_STORED_ALBUMS),
        ),
      ),
    ]);
    sessions = sessSnap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        uid,
        durationMinutes: clampStudyMinutes(Number(data.durationMinutes ?? 25)),
        coinsEarned: Number(data.coinsEarned ?? 0),
        status: data.status === "abandoned" ? "abandoned" : "completed",
        completedAtMs: toEpochMs(data.completedAt, Date.now()),
      };
    });
    albums = albSnap.docs
      .map((d) =>
        hydrateCollectedAlbumFromDoc(
          d.data() as Record<string, unknown>,
          d.id,
          uid,
        ),
      )
      .filter((a): a is CollectedAlbum => a !== null);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, profilePath);
  }

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(profileRef);
      if (!snap.exists()) {
        throw new Error("Student profile not found.");
      }
      const existing = sanitizeProfileRecord(
        snap.data() as Record<string, unknown>,
        uid,
      );
      const effectiveSeed = mergeStreakWithSessionHistory(existing.streakState, sessions);
      const summary = computeEffectiveStreak(effectiveSeed);
      if (!isMilestoneUnlocked(milestone, summary)) {
        throw new Error(
          `Reach a ${milestone.requiredDays}-day study streak to claim this reward.`,
        );
      }
      if (isMilestoneClaimed(milestone, effectiveSeed.claimedMilestoneIds)) {
        throw new Error("You have already claimed this milestone reward.");
      }

      const plan = resolveMilestoneRewardPlan(
        milestone,
        existing.unlockedItems,
        albums,
      );
      const nextCoins = Math.min(1_000_000, existing.coins + plan.coinsToAward);
      const nextUnlocked =
        plan.unlockFeatureId && !existing.unlockedItems.includes(plan.unlockFeatureId)
          ? [...existing.unlockedItems, plan.unlockFeatureId]
          : existing.unlockedItems;
      const nextSettings = plan.unlockFeatureId
        ? sanitizeSettingsForEntitlements(
            buildAutoEquipSettingsForItem(existing.settings, plan.unlockFeatureId),
            nextUnlocked,
          )
        : existing.settings;
      const nextStreakState: StudyStreakState = {
        ...effectiveSeed,
        claimedMilestoneIds: [...effectiveSeed.claimedMilestoneIds, milestone.id],
      };

      let nextTasteProfile = existing.tasteProfile;
      let resultAlbum: CollectedAlbum | null = null;
      const existingPartialAlbum = params.existingPartialAlbumId
        ? albums.find((a) => a.id === params.existingPartialAlbumId) ?? null
        : null;

      if (plan.grantsAlbum && params.bonusOffer) {
        const cleanTracks = sanitizePortableTracks(params.bonusOffer.tracks);
        if (cleanTracks.length > 0) {
          nextTasteProfile = mergeTracksIntoTasteProfile(
            existing.tasteProfile,
            cleanTracks,
          ).profile;
          const safeCid = sanitizeDocId(params.bonusOffer.collectionId, "milestone");
          const albumId = existingPartialAlbum
            ? existingPartialAlbum.id
            : sanitizeDocId(`album-${safeCid || milestone.id}`, "album");
          const albumRef = doc(db, "users", uid, "collectedAlbums", albumId);

          resultAlbum = {
            id: albumId,
            uid,
            collectionId: params.bonusOffer.collectionId.slice(0, 64),
            title: params.bonusOffer.title.slice(0, 160),
            artist: params.bonusOffer.artist.slice(0, 160),
            year: (params.bonusOffer.year || existingPartialAlbum?.year || "").slice(0, 16),
            genre: (params.bonusOffer.genre || existingPartialAlbum?.genre || "Music").slice(0, 64),
            art: params.bonusOffer.art
              ? params.bonusOffer.art.slice(0, 512)
              : existingPartialAlbum?.art?.slice(0, 512) || null,
            trackCount: cleanTracks.length,
            totalAlbumTracks: cleanTracks.length,
            tracks: cleanTracks,
            pressing: sanitizeAlbumPressing(params.bonusOffer.pressing),
            unlockedPressingTiers: [...PRESSING_TIER_ORDER],
            isFullAlbum: true,
            pricePaid: existingPartialAlbum?.pricePaid ?? 0,
            source: existingPartialAlbum ? existingPartialAlbum.source : "streak-milestone",
            isPinned: existingPartialAlbum?.isPinned ?? false,
            shelfOrder: existingPartialAlbum
              ? existingPartialAlbum.shelfOrder
              : albums.length,
            personalNote:
              existingPartialAlbum?.personalNote ||
              milestone.albumReward?.editionNote.slice(0, 500) ||
              "",
            ...(existingPartialAlbum?.milestoneStamps
              ? { milestoneStamps: existingPartialAlbum.milestoneStamps }
              : {}),
            purchasedAtMs: existingPartialAlbum?.purchasedAtMs ?? Date.now(),
          };

          const albumFields = buildFirestoreAlbumFields(resultAlbum);
          if (existingPartialAlbum) {
            tx.update(albumRef, {
              collectionId: albumFields.collectionId,
              title: albumFields.title,
              artist: albumFields.artist,
              year: albumFields.year,
              genre: albumFields.genre,
              art: albumFields.art,
              trackCount: albumFields.trackCount,
              totalAlbumTracks: albumFields.totalAlbumTracks,
              tracks: albumFields.tracks,
              pressing: albumFields.pressing,
              unlockedPressingTiers: albumFields.unlockedPressingTiers,
              isFullAlbum: true,
              updatedAt: serverTimestamp(),
            });
          } else {
            tx.set(albumRef, {
              ...albumFields,
              purchasedAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      tx.update(profileRef, {
        coins: nextCoins,
        unlockedItems: nextUnlocked,
        settings: nextSettings,
        streakState: nextStreakState,
        tasteProfile: nextTasteProfile,
        updatedAt: serverTimestamp(),
      });

      return {
        updatedProfile: {
          ...existing,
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
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }
}

export async function grantCloudPromoCoins(
  code: string,
): Promise<{ coinsAdded: number; profile: StudentProfile }> {
  if (code.trim() !== "DBti-3530") {
    throw new Error("Invalid code.");
  }

  if (shouldUseGuestStorage()) {
    const profile = loadGuestProfile();
    const updated = saveGuestProfile({
      ...profile,
      coins: Math.min(1_000_000, profile.coins + 1000),
    });
    return { coinsAdded: 1000, profile: updated };
  }

  const uid = getActiveCloudUid()!;
  const path = `users/${uid}`;
  const ref = doc(db, "users", uid);
  try {
    const profile = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error("Student profile not found.");
      const existing = sanitizeProfileRecord(
        snap.data() as Record<string, unknown>,
        uid,
      );
      const nextCoins = existing.coins + 1000;
      if (nextCoins > 1_000_000) {
        throw new Error("Coin balance limit reached.");
      }
      tx.update(ref, {
        coins: nextCoins,
        updatedAt: serverTimestamp(),
      });
      return { ...existing, coins: nextCoins };
    });
    return { coinsAdded: 1000, profile };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function grantCloudUnlimitedCustomCrates(
  code: string,
): Promise<{ alreadyUnlocked: boolean; profile: StudentProfile }> {
  if (code.trim().toUpperCase() !== "DBTI-2009") {
    throw new Error("Invalid code.");
  }

  if (shouldUseGuestStorage()) {
    const profile = loadGuestProfile();
    const alreadyUnlocked = Boolean(profile.settings.unlimitedCustomCrates);
    const currentDaily = sanitizeDailyStoreState(profile.dailyStoreState);
    const nextSettings = sanitizeStudioSettings({
      ...profile.settings,
      unlimitedCustomCrates: true,
    });
    const updated = saveGuestProfile({
      ...profile,
      settings: nextSettings,
      dailyStoreState: sanitizeDailyStoreForFirestore({
        ...currentDaily,
        wildcardUsedDate: null,
        lockedWildcard: null,
      }),
    });
    return { alreadyUnlocked, profile: updated };
  }

  const uid = getActiveCloudUid()!;
  const path = `users/${uid}`;
  const ref = doc(db, "users", uid);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error("Student profile not found.");
      const existing = sanitizeProfileRecord(
        snap.data() as Record<string, unknown>,
        uid,
      );
      if (existing.settings.unlimitedCustomCrates) {
        return { alreadyUnlocked: true, profile: existing };
      }
      const nextSettings = sanitizeStudioSettings({
        ...existing.settings,
        unlimitedCustomCrates: true,
      });
      tx.update(ref, {
        settings: nextSettings,
        updatedAt: serverTimestamp(),
      });
      return {
        alreadyUnlocked: false,
        profile: { ...existing, settings: nextSettings },
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function purchaseCloudShopItem(
  itemId: ShopItemId,
  nextSettings: StudioSettings,
): Promise<StudentProfile> {
  const item = getShopItemById(itemId);
  if (!item) throw new Error("Shop item not found.");

  if (shouldUseGuestStorage()) {
    const profile = loadGuestProfile();
    if (profile.unlockedItems.includes(itemId)) return profile;
    if (profile.coins < item.price) throw new Error("Not enough study coins yet.");
    const nextUnlocked = [...profile.unlockedItems, itemId];
    const cleanSettings = sanitizeSettingsForEntitlements(
      sanitizeStudioSettings({
        ...nextSettings,
        unlimitedCustomCrates: Boolean(
          profile.settings.unlimitedCustomCrates || nextSettings.unlimitedCustomCrates,
        ),
      }),
      nextUnlocked,
    );
    return saveGuestProfile({
      ...profile,
      coins: profile.coins - item.price,
      unlockedItems: nextUnlocked,
      settings: cleanSettings,
    });
  }

  const uid = getActiveCloudUid()!;
  const path = `users/${uid}`;
  const ref = doc(db, "users", uid);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error("Student profile not found.");
      const existing = sanitizeProfileRecord(
        snap.data() as Record<string, unknown>,
        uid,
      );
      if (existing.unlockedItems.includes(itemId)) return existing;
      if (existing.coins < item.price) {
        throw new Error("Not enough study coins yet.");
      }
      const nextUnlocked = [...existing.unlockedItems, itemId];
      const cleanSettings = sanitizeSettingsForEntitlements(
        sanitizeStudioSettings({
          ...nextSettings,
          unlimitedCustomCrates: Boolean(
            existing.settings.unlimitedCustomCrates || nextSettings.unlimitedCustomCrates,
          ),
        }),
        nextUnlocked,
      );
      tx.update(ref, {
        coins: existing.coins - item.price,
        unlockedItems: nextUnlocked,
        settings: cleanSettings,
        updatedAt: serverTimestamp(),
      });
      return {
        ...existing,
        coins: existing.coins - item.price,
        unlockedItems: nextUnlocked,
        settings: cleanSettings,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudStudentSettings(
  displayName: string,
  settings: StudioSettings,
): Promise<{
  displayName: string;
  settings: StudioSettings;
  user: StudentAccountUser;
}> {
  const cleanName = (displayName || "Student").trim().slice(0, 80) || "Student";

  if (shouldUseGuestStorage()) {
    const profile = loadGuestProfile();
    const cleanSettings = sanitizeSettingsForEntitlements(
      sanitizeStudioSettings({
        ...settings,
        unlimitedCustomCrates: Boolean(
          profile.settings.unlimitedCustomCrates || settings.unlimitedCustomCrates,
        ),
      }),
      profile.unlockedItems,
    );
    saveGuestProfile({
      ...profile,
      displayName: cleanName,
      settings: cleanSettings,
    });
    return {
      displayName: cleanName,
      settings: cleanSettings,
      user: {
        uid: GUEST_UID,
        email: "local@airroom.study",
        displayName: cleanName,
      },
    };
  }

  const uid = getActiveCloudUid()!;
  const path = `users/${uid}`;
  const ref = doc(db, "users", uid);
  try {
    const snap = await getDoc(ref);
    const existing = snap.exists()
      ? sanitizeProfileRecord(snap.data() as Record<string, unknown>, uid, cleanName)
      : createDefaultStudentProfile(uid, cleanName);
    const cleanSettings = sanitizeSettingsForEntitlements(
      sanitizeStudioSettings({
        ...settings,
        unlimitedCustomCrates: Boolean(
          existing.settings.unlimitedCustomCrates || settings.unlimitedCustomCrates,
        ),
      }),
      existing.unlockedItems,
    );
    await updateDoc(ref, {
      displayName: cleanName,
      settings: cleanSettings,
      updatedAt: serverTimestamp(),
    });
    return {
      displayName: cleanName,
      settings: cleanSettings,
      user: {
        uid,
        email: auth.currentUser?.email || "",
        displayName: cleanName,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveCloudStation(
  station: SavedStation,
): Promise<SavedStation[]> {
  if (shouldUseGuestStorage()) {
    const cleanTracks = sanitizePortableTracks(station.tracks);
    if (cleanTracks.length === 0) return loadGuestStations();
    const safeId = sanitizeDocId(station.id || `station-${Date.now()}`, "station");
    const cleaned: SavedStation = {
      id: safeId,
      name: (station.name.trim() || "Study Crate").slice(0, 64),
      showName: (station.showName.trim() || "AIRROOM Study").slice(0, 64),
      banterMode:
        station.banterMode === "three" || station.banterMode === "chill"
          ? station.banterMode
          : "every",
      tracks: cleanTracks,
      hosts: sanitizeHostDuo(station.hosts),
      settings: sanitizeStudioSettings(station.settings),
      savedAt: Math.max(1, Math.floor(station.savedAt || Date.now())),
    };
    const next = [
      cleaned,
      ...loadGuestStations().filter((s) => s.id !== safeId),
    ]
      .sort((a, b) => b.savedAt - a.savedAt)
      .slice(0, MAX_STORED_STATIONS);
    saveGuestStations(next);
    return next;
  }

  const uid = getActiveCloudUid()!;
  const fields = buildFirestoreStationFields(uid, station);
  if (!fields) return [];
  const safeId = sanitizeDocId(station.id || `station-${Date.now()}`, "station");
  const stationPath = `users/${uid}/savedStations/${safeId}`;
  try {
    await setDoc(doc(db, "users", uid, "savedStations", safeId), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
    const snap = await getDocs(
      query(
        collection(db, "users", uid, "savedStations"),
        where("uid", "==", uid),
        limit(MAX_STORED_STATIONS),
      ),
    );
    return snap.docs
      .map((d) => {
        const data = d.data() as Partial<SavedStation>;
        const tracks = sanitizePortableTracks(data.tracks);
        if (tracks.length === 0) return null;
        return {
          id: d.id,
          name: (data.name?.trim() || "Study Crate").slice(0, 64),
          showName: (data.showName?.trim() || "AIRROOM Study").slice(0, 64),
          banterMode:
            data.banterMode === "three" || data.banterMode === "chill"
              ? data.banterMode
              : "every",
          tracks,
          hosts: sanitizeHostDuo(data.hosts),
          settings: sanitizeStudioSettings(data.settings),
          savedAt:
            typeof data.savedAt === "number" && Number.isFinite(data.savedAt)
              ? Math.max(1, Math.floor(data.savedAt))
              : Date.now(),
        } satisfies SavedStation;
      })
      .filter((s): s is SavedStation => s !== null)
      .sort((a, b) => b.savedAt - a.savedAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, stationPath);
  }
}

export async function deleteCloudStation(
  stationId: string,
): Promise<SavedStation[]> {
  const safeId = sanitizeDocId(stationId, "station");
  if (shouldUseGuestStorage()) {
    const next = loadGuestStations().filter((s) => s.id !== safeId);
    saveGuestStations(next);
    return next;
  }

  const uid = getActiveCloudUid()!;
  const path = `users/${uid}/savedStations/${safeId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "savedStations", safeId));
    const snap = await getDocs(
      query(
        collection(db, "users", uid, "savedStations"),
        where("uid", "==", uid),
        limit(MAX_STORED_STATIONS),
      ),
    );
    return snap.docs
      .map((d) => {
        const data = d.data() as Partial<SavedStation>;
        const tracks = sanitizePortableTracks(data.tracks);
        if (tracks.length === 0) return null;
        return {
          id: d.id,
          name: (data.name?.trim() || "Study Crate").slice(0, 64),
          showName: (data.showName?.trim() || "AIRROOM Study").slice(0, 64),
          banterMode:
            data.banterMode === "three" || data.banterMode === "chill"
              ? data.banterMode
              : "every",
          tracks,
          hosts: sanitizeHostDuo(data.hosts),
          settings: sanitizeStudioSettings(data.settings),
          savedAt:
            typeof data.savedAt === "number" && Number.isFinite(data.savedAt)
              ? Math.max(1, Math.floor(data.savedAt))
              : Date.now(),
        } satisfies SavedStation;
      })
      .filter((s): s is SavedStation => s !== null)
      .sort((a, b) => b.savedAt - a.savedAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateCloudTasteProfile(
  tasteProfile: StudentTasteProfile,
): Promise<StudentTasteProfile> {
  const clean = sanitizeTasteProfile(tasteProfile);
  if (shouldUseGuestStorage()) {
    const profile = loadGuestProfile();
    saveGuestProfile({ ...profile, tasteProfile: clean });
    return clean;
  }

  const uid = getActiveCloudUid()!;
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, "users", uid), {
      tasteProfile: clean,
      updatedAt: serverTimestamp(),
    });
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markCloudStarterPlaylistPicked(): Promise<void> {
  if (shouldUseGuestStorage()) {
    const profile = loadGuestProfile();
    saveGuestProfile({ ...profile, hasPickedStarterPlaylist: true });
    return;
  }

  const uid = getActiveCloudUid()!;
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

export async function syncStarterPlaylistAlbumsToCloud(
  starterAlbums: readonly CollectedAlbum[],
): Promise<CollectedAlbum[]> {
  if (starterAlbums.length === 0) return [];

  if (shouldUseGuestStorage()) {
    const existing = loadGuestAlbums();
    const out = [...existing];
    for (const album of starterAlbums) {
      const safeId = sanitizeDocId(album.id, "album");
      if (out.some((a) => a.id === safeId)) continue;
      const cleanTracks = sanitizePortableTracks(album.tracks);
      if (cleanTracks.length === 0) continue;
      out.push({
        ...album,
        id: safeId,
        uid: GUEST_UID,
        tracks: cleanTracks,
        trackCount: cleanTracks.length,
        totalAlbumTracks: Math.max(
          cleanTracks.length,
          album.totalAlbumTracks || cleanTracks.length,
        ),
        pressing: { ...CLASSIC_BLACK_PRESSING },
        unlockedPressingTiers: ["black"],
        isFullAlbum: false,
        pricePaid: 0,
        source: "starter-playlist",
        isPinned: false,
        shelfOrder: clampShelfOrder(album.shelfOrder),
        personalNote: "",
        purchasedAtMs: Date.now(),
      });
    }
    const sorted = out
      .sort((a, b) => a.shelfOrder - b.shelfOrder)
      .slice(0, MAX_STORED_ALBUMS);
    saveGuestAlbums(sorted);
    return sorted;
  }

  const uid = getActiveCloudUid()!;
  const albumsPath = `users/${uid}/collectedAlbums`;
  try {
    const existingSnap = await getDocs(
      query(
        collection(db, "users", uid, "collectedAlbums"),
        where("uid", "==", uid),
        limit(MAX_STORED_ALBUMS),
      ),
    );
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));
    const batch = writeBatch(db);
    let wroteAny = false;

    for (const album of starterAlbums) {
      const safeId = sanitizeDocId(album.id, "album");
      if (existingIds.has(safeId)) continue;
      const cleanTracks = sanitizePortableTracks(album.tracks);
      if (cleanTracks.length === 0) continue;
      const candidate: CollectedAlbum = {
        ...album,
        id: safeId,
        uid,
        tracks: cleanTracks,
        trackCount: cleanTracks.length,
        totalAlbumTracks: Math.max(
          cleanTracks.length,
          album.totalAlbumTracks || cleanTracks.length,
        ),
        pressing: { ...CLASSIC_BLACK_PRESSING },
        unlockedPressingTiers: ["black"],
        isFullAlbum: false,
        pricePaid: 0,
        source: "starter-playlist",
        isPinned: false,
        shelfOrder: clampShelfOrder(album.shelfOrder),
        personalNote: "",
        purchasedAtMs: Date.now(),
      };
      batch.set(doc(db, "users", uid, "collectedAlbums", safeId), {
        ...buildFirestoreAlbumFields(candidate),
        purchasedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      wroteAny = true;
    }

    if (wroteAny) {
      await batch.commit();
    }

    const refreshed = await getDocs(
      query(
        collection(db, "users", uid, "collectedAlbums"),
        where("uid", "==", uid),
        limit(MAX_STORED_ALBUMS),
      ),
    );
    return refreshed.docs
      .map((d) =>
        hydrateCollectedAlbumFromDoc(
          d.data() as Record<string, unknown>,
          d.id,
          uid,
        ),
      )
      .filter((a): a is CollectedAlbum => a !== null)
      .sort((a, b) => a.shelfOrder - b.shelfOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, albumsPath);
  }
}

export async function purchaseCloudAlbum(
  offer: RecordStoreOffer,
  existingPartialAlbumId?: string | null,
): Promise<{ updatedProfile: StudentProfile; collectedAlbum: CollectedAlbum }> {
  const spendCoins = Math.max(5, Math.min(50, Math.round(offer.price)));
  const cleanTracks = sanitizePortableTracks(offer.tracks);
  if (cleanTracks.length === 0) {
    throw new Error("Album tracklist is empty.");
  }
  const dateKey = getLocalDateKey();

  if (shouldUseGuestStorage()) {
    const profile = loadGuestProfile();
    if (profile.coins < spendCoins) throw new Error("Not enough study coins yet.");
    const albums = loadGuestAlbums();
    const existingPartial = existingPartialAlbumId
      ? albums.find((a) => a.id === existingPartialAlbumId) ?? null
      : null;
    const safeCid = sanitizeDocId(offer.collectionId, "album");
    const albumId = existingPartial
      ? existingPartial.id
      : sanitizeDocId(`album-${safeCid}`, "album");
    const currentDaily = sanitizeDailyStoreState(profile.dailyStoreState, dateKey);
    const hasUnlimitedCrates = Boolean(profile.settings.unlimitedCustomCrates);
    const lockWildcard = offer.isWildcardSlot && !hasUnlimitedCrates;
    const nextDailyState = sanitizeDailyStoreForFirestore({
      dateKey,
      purchasedOfferIds: currentDaily.purchasedOfferIds.includes(offer.offerId)
        ? currentDaily.purchasedOfferIds
        : [...currentDaily.purchasedOfferIds, offer.offerId].slice(-12),
      wildcardUsedDate: hasUnlimitedCrates
        ? null
        : lockWildcard
          ? dateKey
          : currentDaily.wildcardUsedDate,
      lockedWildcard: hasUnlimitedCrates
        ? null
        : lockWildcard
          ? buildLockedWildcardFromOffer(offer)
          : currentDaily.lockedWildcard ?? null,
      manualRefreshCount: currentDaily.manualRefreshCount ?? 0,
    });
    const { profile: nextTaste } = mergeTracksIntoTasteProfile(
      profile.tasteProfile,
      cleanTracks,
    );
    const collectedAlbum: CollectedAlbum = {
      id: albumId,
      uid: GUEST_UID,
      collectionId: offer.collectionId.slice(0, 64),
      title: offer.title.slice(0, 160),
      artist: offer.artist.slice(0, 160),
      year: (offer.year || existingPartial?.year || "").slice(0, 16),
      genre: (offer.genre || existingPartial?.genre || "Music").slice(0, 64),
      art: offer.art
        ? offer.art.slice(0, 512)
        : existingPartial?.art?.slice(0, 512) || null,
      trackCount: cleanTracks.length,
      totalAlbumTracks: cleanTracks.length,
      tracks: cleanTracks,
      pressing: sanitizeAlbumPressing(offer.pressing),
      unlockedPressingTiers: [...PRESSING_TIER_ORDER],
      isFullAlbum: true,
      pricePaid: existingPartial ? existingPartial.pricePaid + spendCoins : spendCoins,
      source: existingPartial
        ? existingPartial.source
        : offer.isWildcardSlot
          ? "wildcard"
          : "daily-pick",
      isPinned: existingPartial?.isPinned ?? false,
      shelfOrder: existingPartial ? existingPartial.shelfOrder : albums.length,
      personalNote: existingPartial?.personalNote ?? "",
      ...(existingPartial?.milestoneStamps
        ? { milestoneStamps: existingPartial.milestoneStamps }
        : {}),
      purchasedAtMs: existingPartial?.purchasedAtMs ?? Date.now(),
    };
    const nextAlbums = existingPartial
      ? albums.map((a) => (a.id === albumId ? collectedAlbum : a))
      : [...albums, collectedAlbum];
    saveGuestAlbums(nextAlbums);
    const updatedProfile = saveGuestProfile({
      ...profile,
      coins: profile.coins - spendCoins,
      dailyStoreState: nextDailyState,
      tasteProfile: nextTaste,
    });
    return { updatedProfile, collectedAlbum };
  }

  const uid = getActiveCloudUid()!;
  const profilePath = `users/${uid}`;
  const profileRef = doc(db, "users", uid);
  const currentAlbumsSnap = await getDocs(
    query(
      collection(db, "users", uid, "collectedAlbums"),
      where("uid", "==", uid),
      limit(MAX_STORED_ALBUMS),
    ),
  );
  const currentCount = currentAlbumsSnap.size;
  const safeCid = sanitizeDocId(offer.collectionId, "album");
  const albumId = existingPartialAlbumId
    ? sanitizeDocId(existingPartialAlbumId, "album")
    : sanitizeDocId(`album-${safeCid}`, "album");
  const albumRef = doc(db, "users", uid, "collectedAlbums", albumId);

  try {
    return await runTransaction(db, async (tx) => {
      const [profileSnap, existingAlbumSnap] = await Promise.all([
        tx.get(profileRef),
        tx.get(albumRef),
      ]);
      if (!profileSnap.exists()) throw new Error("Student profile not found.");
      const existingProfile = sanitizeProfileRecord(
        profileSnap.data() as Record<string, unknown>,
        uid,
      );
      if (existingProfile.coins < spendCoins) {
        throw new Error("Not enough study coins yet.");
      }

      const existingPartial = existingAlbumSnap.exists()
        ? hydrateCollectedAlbumFromDoc(
            existingAlbumSnap.data() as Record<string, unknown>,
            albumId,
            uid,
          )
        : null;

      const currentDaily = sanitizeDailyStoreState(
        existingProfile.dailyStoreState,
        dateKey,
      );
      const hasUnlimitedCrates = Boolean(
        existingProfile.settings.unlimitedCustomCrates,
      );
      const lockWildcard = offer.isWildcardSlot && !hasUnlimitedCrates;
      const nextDailyState = sanitizeDailyStoreForFirestore({
        dateKey,
        purchasedOfferIds: currentDaily.purchasedOfferIds.includes(offer.offerId)
          ? currentDaily.purchasedOfferIds
          : [...currentDaily.purchasedOfferIds, offer.offerId].slice(-12),
        wildcardUsedDate: hasUnlimitedCrates
          ? null
          : lockWildcard
            ? dateKey
            : currentDaily.wildcardUsedDate,
        lockedWildcard: hasUnlimitedCrates
          ? null
          : lockWildcard
            ? buildLockedWildcardFromOffer(offer)
            : currentDaily.lockedWildcard ?? null,
        manualRefreshCount: currentDaily.manualRefreshCount ?? 0,
      });

      const { profile: nextTasteProfile } = mergeTracksIntoTasteProfile(
        existingProfile.tasteProfile,
        cleanTracks,
      );
      const nextCoins = existingProfile.coins - spendCoins;
      const collectedAlbum: CollectedAlbum = {
        id: albumId,
        uid,
        collectionId: offer.collectionId.slice(0, 64),
        title: offer.title.slice(0, 160),
        artist: offer.artist.slice(0, 160),
        year: (offer.year || existingPartial?.year || "").slice(0, 16),
        genre: (offer.genre || existingPartial?.genre || "Music").slice(0, 64),
        art: offer.art
          ? offer.art.slice(0, 512)
          : existingPartial?.art?.slice(0, 512) || null,
        trackCount: cleanTracks.length,
        totalAlbumTracks: cleanTracks.length,
        tracks: cleanTracks,
        pressing: sanitizeAlbumPressing(offer.pressing),
        unlockedPressingTiers: [...PRESSING_TIER_ORDER],
        isFullAlbum: true,
        pricePaid: existingPartial ? existingPartial.pricePaid + spendCoins : spendCoins,
        source: existingPartial
          ? existingPartial.source
          : offer.isWildcardSlot
            ? "wildcard"
            : "daily-pick",
        isPinned: existingPartial?.isPinned ?? false,
        shelfOrder: existingPartial ? existingPartial.shelfOrder : currentCount,
        personalNote: existingPartial?.personalNote ?? "",
        ...(existingPartial?.milestoneStamps
          ? { milestoneStamps: existingPartial.milestoneStamps }
          : {}),
        purchasedAtMs: existingPartial?.purchasedAtMs ?? Date.now(),
      };

      const fields = buildFirestoreAlbumFields(collectedAlbum);
      tx.update(profileRef, {
        coins: nextCoins,
        dailyStoreState: nextDailyState,
        tasteProfile: nextTasteProfile,
        updatedAt: serverTimestamp(),
      });

      if (existingPartial) {
        tx.update(albumRef, {
          collectionId: fields.collectionId,
          title: fields.title,
          artist: fields.artist,
          year: fields.year,
          genre: fields.genre,
          art: fields.art,
          trackCount: fields.trackCount,
          totalAlbumTracks: fields.totalAlbumTracks,
          tracks: fields.tracks,
          pressing: fields.pressing,
          unlockedPressingTiers: fields.unlockedPressingTiers,
          isFullAlbum: true,
          pricePaid: fields.pricePaid,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(albumRef, {
          ...fields,
          purchasedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      return {
        updatedProfile: {
          ...existingProfile,
          coins: nextCoins,
          dailyStoreState: nextDailyState,
          tasteProfile: nextTasteProfile,
        },
        collectedAlbum,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }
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
  const spendCoins = SINGLE_TRACK_PRICE;
  const cleanSingle = sanitizePortableTracks([track]);
  if (cleanSingle.length === 0) throw new Error("Track unavailable.");
  const boughtTrack = cleanSingle[0];
  const dateKey = getLocalDateKey();

  const mergeAlbumPayload = (
    uid: string,
    existingAlbum: CollectedAlbum | null,
    fallbackShelfOrder: number,
  ): { collectedAlbum: CollectedAlbum; albumId: string } => {
    const safeCid = sanitizeDocId(albumMeta.collectionId, "album");
    const albumId = existingAlbum
      ? existingAlbum.id
      : sanitizeDocId(`album-${safeCid}`, "album");
    const mergedTracks = existingAlbum
      ? [...existingAlbum.tracks, boughtTrack].slice(0, 50)
      : [boughtTrack];
    const totalAlbumTracks = Math.max(
      mergedTracks.length,
      Math.min(50, Math.floor(albumMeta.totalAlbumTracks || mergedTracks.length)),
    );
    const becomesFull = mergedTracks.length >= totalAlbumTracks;
    const unlockedTiers = becomesFull
      ? [...PRESSING_TIER_ORDER]
      : sortUnlockedPressingTiers(existingAlbum?.unlockedPressingTiers ?? ["black"]);
    const pressing =
      becomesFull && albumMeta.fullPressing
        ? sanitizeAlbumPressing(albumMeta.fullPressing)
        : existingAlbum?.pressing ?? { ...CLASSIC_BLACK_PRESSING };

    const collectedAlbum: CollectedAlbum = {
      id: albumId,
      uid,
      collectionId: albumMeta.collectionId.slice(0, 64),
      title: albumMeta.title.slice(0, 160),
      artist: albumMeta.artist.slice(0, 160),
      year: (albumMeta.year || existingAlbum?.year || "").slice(0, 16),
      genre: (albumMeta.genre || existingAlbum?.genre || "Music").slice(0, 64),
      art: albumMeta.art
        ? albumMeta.art.slice(0, 512)
        : existingAlbum?.art?.slice(0, 512) || null,
      trackCount: mergedTracks.length,
      totalAlbumTracks,
      tracks: mergedTracks,
      pressing,
      unlockedPressingTiers: unlockedTiers,
      isFullAlbum: becomesFull,
      pricePaid: (existingAlbum?.pricePaid ?? 0) + spendCoins,
      source: existingAlbum ? existingAlbum.source : "single-tracks",
      isPinned: existingAlbum?.isPinned ?? false,
      shelfOrder: existingAlbum ? existingAlbum.shelfOrder : fallbackShelfOrder,
      personalNote: existingAlbum?.personalNote ?? "",
      ...(existingAlbum?.milestoneStamps
        ? { milestoneStamps: existingAlbum.milestoneStamps }
        : {}),
      purchasedAtMs: existingAlbum?.purchasedAtMs ?? Date.now(),
    };
    return { collectedAlbum, albumId };
  };

  if (shouldUseGuestStorage()) {
    const profile = loadGuestProfile();
    if (profile.coins < spendCoins) throw new Error("Not enough study coins yet.");
    const albums = loadGuestAlbums();
    const existingAlbum = existingAlbumId
      ? albums.find((a) => a.id === existingAlbumId) ?? null
      : null;
    const { collectedAlbum, albumId } = mergeAlbumPayload(
      GUEST_UID,
      existingAlbum,
      albums.length,
    );
    const currentDaily = sanitizeDailyStoreState(profile.dailyStoreState, dateKey);
    const hasUnlimitedCrates = Boolean(profile.settings.unlimitedCustomCrates);
    const lockWildcard = albumMeta.isWildcardSlot && !hasUnlimitedCrates;
    const nextDailyState = sanitizeDailyStoreForFirestore({
      dateKey,
      purchasedOfferIds: currentDaily.purchasedOfferIds,
      wildcardUsedDate: hasUnlimitedCrates
        ? null
        : lockWildcard
          ? dateKey
          : currentDaily.wildcardUsedDate,
      lockedWildcard: hasUnlimitedCrates
        ? null
        : lockWildcard
          ? currentDaily.lockedWildcard ??
            buildLockedWildcardFromOffer({
              collectionId: albumMeta.collectionId,
              title: albumMeta.title,
              artist: albumMeta.artist,
              year: albumMeta.year,
              genre: albumMeta.genre,
              art: albumMeta.art,
              trackCount: albumMeta.totalAlbumTracks,
              tracks: [boughtTrack],
            })
          : currentDaily.lockedWildcard ?? null,
      manualRefreshCount: currentDaily.manualRefreshCount ?? 0,
    });
    const { profile: nextTaste } = mergeTracksIntoTasteProfile(
      profile.tasteProfile,
      [boughtTrack],
    );
    const nextAlbums = existingAlbum
      ? albums.map((a) => (a.id === albumId ? collectedAlbum : a))
      : [...albums, collectedAlbum];
    saveGuestAlbums(nextAlbums);
    const updatedProfile = saveGuestProfile({
      ...profile,
      coins: profile.coins - spendCoins,
      dailyStoreState: nextDailyState,
      tasteProfile: nextTaste,
    });
    return { updatedProfile, collectedAlbum };
  }

  const uid = getActiveCloudUid()!;
  const profilePath = `users/${uid}`;
  const profileRef = doc(db, "users", uid);
  const currentAlbumsSnap = await getDocs(
    query(
      collection(db, "users", uid, "collectedAlbums"),
      where("uid", "==", uid),
      limit(MAX_STORED_ALBUMS),
    ),
  );
  const currentCount = currentAlbumsSnap.size;
  const safeCid = sanitizeDocId(albumMeta.collectionId, "album");
  const albumId = existingAlbumId
    ? sanitizeDocId(existingAlbumId, "album")
    : sanitizeDocId(`album-${safeCid}`, "album");
  const albumRef = doc(db, "users", uid, "collectedAlbums", albumId);

  try {
    return await runTransaction(db, async (tx) => {
      const [profileSnap, existingAlbumSnap] = await Promise.all([
        tx.get(profileRef),
        tx.get(albumRef),
      ]);
      if (!profileSnap.exists()) throw new Error("Student profile not found.");
      const existingProfile = sanitizeProfileRecord(
        profileSnap.data() as Record<string, unknown>,
        uid,
      );
      if (existingProfile.coins < spendCoins) {
        throw new Error("Not enough study coins yet.");
      }

      const existingAlbum = existingAlbumSnap.exists()
        ? hydrateCollectedAlbumFromDoc(
            existingAlbumSnap.data() as Record<string, unknown>,
            albumId,
            uid,
          )
        : null;

      const { collectedAlbum } = mergeAlbumPayload(
        uid,
        existingAlbum,
        currentCount,
      );
      const currentDaily = sanitizeDailyStoreState(
        existingProfile.dailyStoreState,
        dateKey,
      );
      const hasUnlimitedCrates = Boolean(
        existingProfile.settings.unlimitedCustomCrates,
      );
      const lockWildcard = albumMeta.isWildcardSlot && !hasUnlimitedCrates;
      const nextDailyState = sanitizeDailyStoreForFirestore({
        dateKey,
        purchasedOfferIds: currentDaily.purchasedOfferIds,
        wildcardUsedDate: hasUnlimitedCrates
          ? null
          : lockWildcard
            ? dateKey
            : currentDaily.wildcardUsedDate,
        lockedWildcard: hasUnlimitedCrates
          ? null
          : lockWildcard
            ? currentDaily.lockedWildcard ??
              buildLockedWildcardFromOffer({
                collectionId: albumMeta.collectionId,
                title: albumMeta.title,
                artist: albumMeta.artist,
                year: albumMeta.year,
                genre: albumMeta.genre,
                art: albumMeta.art,
                trackCount: albumMeta.totalAlbumTracks,
                tracks: [boughtTrack],
              })
            : currentDaily.lockedWildcard ?? null,
        manualRefreshCount: currentDaily.manualRefreshCount ?? 0,
      });
      const { profile: nextTasteProfile } = mergeTracksIntoTasteProfile(
        existingProfile.tasteProfile,
        [boughtTrack],
      );
      const nextCoins = existingProfile.coins - spendCoins;
      const fields = buildFirestoreAlbumFields(collectedAlbum);

      tx.update(profileRef, {
        coins: nextCoins,
        dailyStoreState: nextDailyState,
        tasteProfile: nextTasteProfile,
        updatedAt: serverTimestamp(),
      });

      if (existingAlbum) {
        tx.update(albumRef, {
          collectionId: fields.collectionId,
          title: fields.title,
          artist: fields.artist,
          year: fields.year,
          genre: fields.genre,
          art: fields.art,
          trackCount: fields.trackCount,
          totalAlbumTracks: fields.totalAlbumTracks,
          tracks: fields.tracks,
          pressing: fields.pressing,
          unlockedPressingTiers: fields.unlockedPressingTiers,
          isFullAlbum: fields.isFullAlbum,
          pricePaid: fields.pricePaid,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(albumRef, {
          ...fields,
          purchasedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      return {
        updatedProfile: {
          ...existingProfile,
          coins: nextCoins,
          dailyStoreState: nextDailyState,
          tasteProfile: nextTasteProfile,
        },
        collectedAlbum,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }
}

export async function unlockCloudAlbumPressingTier(
  albumId: string,
  nextTier: VinylPressingTier,
  tierPrice: number,
  nextPressingSpec: AlbumPressingSpec,
): Promise<{ updatedProfile: StudentProfile; collectedAlbum: CollectedAlbum }> {
  const cleanPrice = Math.max(5, Math.min(50, Math.round(tierPrice)));
  const cleanSpec = sanitizeAlbumPressing(nextPressingSpec);

  if (shouldUseGuestStorage()) {
    const profile = loadGuestProfile();
    if (profile.coins < cleanPrice) throw new Error("Not enough study coins yet.");
    const albums = loadGuestAlbums();
    const target = albums.find((a) => a.id === albumId);
    if (!target) throw new Error("Album not found on your shelf.");
    const unlockedTiers = sortUnlockedPressingTiers([
      ...target.unlockedPressingTiers,
      nextTier,
    ]);
    const updatedAlbum: CollectedAlbum = {
      ...target,
      pressing: cleanSpec,
      unlockedPressingTiers: unlockedTiers,
      pricePaid: target.pricePaid + cleanPrice,
    };
    saveGuestAlbums(albums.map((a) => (a.id === albumId ? updatedAlbum : a)));
    const updatedProfile = saveGuestProfile({
      ...profile,
      coins: profile.coins - cleanPrice,
    });
    return { updatedProfile, collectedAlbum: updatedAlbum };
  }

  const uid = getActiveCloudUid()!;
  const safeAlbumId = sanitizeDocId(albumId, "album");
  const profilePath = `users/${uid}`;
  const profileRef = doc(db, "users", uid);
  const albumRef = doc(db, "users", uid, "collectedAlbums", safeAlbumId);

  try {
    return await runTransaction(db, async (tx) => {
      const [profileSnap, albumSnap] = await Promise.all([
        tx.get(profileRef),
        tx.get(albumRef),
      ]);
      if (!profileSnap.exists()) throw new Error("Student profile not found.");
      if (!albumSnap.exists()) throw new Error("Album not found on your shelf.");

      const existingProfile = sanitizeProfileRecord(
        profileSnap.data() as Record<string, unknown>,
        uid,
      );
      if (existingProfile.coins < cleanPrice) {
        throw new Error("Not enough study coins yet.");
      }

      const existingAlbum = hydrateCollectedAlbumFromDoc(
        albumSnap.data() as Record<string, unknown>,
        safeAlbumId,
        uid,
      );
      if (!existingAlbum) throw new Error("Album record invalid.");

      const unlockedTiers = sortUnlockedPressingTiers([
        ...existingAlbum.unlockedPressingTiers,
        nextTier,
      ]);
      const updatedAlbum: CollectedAlbum = {
        ...existingAlbum,
        pressing: cleanSpec,
        unlockedPressingTiers: unlockedTiers,
        pricePaid: existingAlbum.pricePaid + cleanPrice,
      };
      const fields = buildFirestoreAlbumFields(updatedAlbum);
      const nextCoins = existingProfile.coins - cleanPrice;

      tx.update(profileRef, {
        coins: nextCoins,
        updatedAt: serverTimestamp(),
      });
      tx.update(albumRef, {
        collectionId: fields.collectionId,
        title: fields.title,
        artist: fields.artist,
        year: fields.year,
        genre: fields.genre,
        art: fields.art,
        trackCount: fields.trackCount,
        totalAlbumTracks: fields.totalAlbumTracks,
        tracks: fields.tracks,
        pressing: fields.pressing,
        unlockedPressingTiers: fields.unlockedPressingTiers,
        isFullAlbum: fields.isFullAlbum,
        pricePaid: fields.pricePaid,
        updatedAt: serverTimestamp(),
      });

      return {
        updatedProfile: { ...existingProfile, coins: nextCoins },
        collectedAlbum: updatedAlbum,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }
}

export async function recordCloudDailyStoreRefresh(
  uid: string,
  nextRefreshCount: number,
  dateKey = getLocalDateKey(),
): Promise<StudentProfile> {
  const clampedCount = Math.max(0, Math.min(2, Math.floor(nextRefreshCount)));
  saveLocalDailyRefreshCount(uid, dateKey, clampedCount);

  if (shouldUseGuestStorage()) {
    const profile = loadGuestProfile();
    const currentDaily = sanitizeDailyStoreState(profile.dailyStoreState, dateKey);
    const nextDailyState = sanitizeDailyStoreForFirestore({
      ...currentDaily,
      dateKey,
      manualRefreshCount: clampedCount,
    });
    return saveGuestProfile({
      ...profile,
      dailyStoreState: nextDailyState,
    });
  }

  const cloudUid = getActiveCloudUid()!;
  const path = `users/${cloudUid}`;
  const ref = doc(db, "users", cloudUid);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error("Student profile not found.");
      const existing = sanitizeProfileRecord(
        snap.data() as Record<string, unknown>,
        cloudUid,
      );
      const currentDaily = sanitizeDailyStoreState(existing.dailyStoreState, dateKey);
      const nextDailyState = sanitizeDailyStoreForFirestore({
        ...currentDaily,
        dateKey,
        manualRefreshCount: clampedCount,
      });
      tx.update(ref, {
        dailyStoreState: nextDailyState,
        updatedAt: serverTimestamp(),
      });
      return { ...existing, dailyStoreState: nextDailyState };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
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
  if (shouldUseGuestStorage()) {
    const albums = loadGuestAlbums();
    saveGuestAlbums(
      albums.map((a) =>
        a.id === albumId
          ? {
              ...a,
              collectionId: meta.collectionId || a.collectionId,
              art: meta.art || a.art || null,
              year: meta.year || a.year,
              genre: meta.genre || a.genre,
              totalAlbumTracks: Math.max(
                a.tracks.length,
                Math.min(50, meta.totalAlbumTracks || a.totalAlbumTracks),
              ),
            }
          : a,
      ),
    );
    return;
  }

  const uid = getActiveCloudUid()!;
  const safeId = sanitizeDocId(albumId, "album");
  const path = `users/${uid}/collectedAlbums/${safeId}`;
  try {
    await updateDoc(doc(db, "users", uid, "collectedAlbums", safeId), {
      collectionId: meta.collectionId.slice(0, 64),
      art: typeof meta.art === "string" ? meta.art.slice(0, 512) : "",
      year: (meta.year || "").slice(0, 16),
      genre: (meta.genre || "Music").slice(0, 64),
      totalAlbumTracks: Math.max(1, Math.min(50, Math.floor(meta.totalAlbumTracks || 1))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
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
  if (shouldUseGuestStorage()) {
    const albums = loadGuestAlbums();
    saveGuestAlbums(
      albums.map((a) =>
        a.id === albumId
          ? {
              ...a,
              ...(typeof patch.isPinned === "boolean"
                ? { isPinned: patch.isPinned }
                : {}),
              ...(typeof patch.shelfOrder === "number"
                ? { shelfOrder: clampShelfOrder(patch.shelfOrder) }
                : {}),
              ...(typeof patch.personalNote === "string"
                ? { personalNote: patch.personalNote.slice(0, 500) }
                : {}),
              ...(patch.pressing
                ? { pressing: sanitizeAlbumPressing(patch.pressing) }
                : {}),
            }
          : a,
      ),
    );
    return;
  }

  const uid = getActiveCloudUid()!;
  const safeId = sanitizeDocId(albumId, "album");
  const path = `users/${uid}/collectedAlbums/${safeId}`;
  const updatePayload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof patch.isPinned === "boolean") updatePayload.isPinned = patch.isPinned;
  if (typeof patch.shelfOrder === "number") {
    updatePayload.shelfOrder = clampShelfOrder(patch.shelfOrder);
  }
  if (typeof patch.personalNote === "string") {
    updatePayload.personalNote = patch.personalNote.slice(0, 500);
  }
  if (patch.pressing) {
    updatePayload.pressing = sanitizeAlbumPressing(patch.pressing);
  }

  try {
    await updateDoc(doc(db, "users", uid, "collectedAlbums", safeId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function batchReorderCloudCollectedAlbums(
  updates: Array<{ id: string; shelfOrder: number }>,
): Promise<void> {
  if (updates.length === 0) return;

  if (shouldUseGuestStorage()) {
    const map = new Map(updates.map((u) => [u.id, clampShelfOrder(u.shelfOrder)]));
    const next = loadGuestAlbums()
      .map((a) => (map.has(a.id) ? { ...a, shelfOrder: map.get(a.id)! } : a))
      .sort((a, b) => a.shelfOrder - b.shelfOrder);
    saveGuestAlbums(next);
    return;
  }

  const uid = getActiveCloudUid()!;
  const path = `users/${uid}/collectedAlbums`;
  try {
    const batch = writeBatch(db);
    for (const item of updates) {
      const safeId = sanitizeDocId(item.id, "album");
      batch.update(doc(db, "users", uid, "collectedAlbums", safeId), {
        shelfOrder: clampShelfOrder(item.shelfOrder),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudCourses(
  courses: readonly StudentCourse[],
): Promise<StudentCourse[]> {
  const cleanCourses = sanitizeStudentCourses(courses);

  if (shouldUseGuestStorage()) {
    const profile = loadGuestProfile();
    saveGuestProfile({ ...profile, courses: cleanCourses });
    return cleanCourses;
  }

  const uid = getActiveCloudUid()!;
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, "users", uid), {
      courses: cleanCourses,
      updatedAt: serverTimestamp(),
    });
    return cleanCourses;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function stampCloudAlbumMilestone(
  albumId: string,
  stamp: SleeveMilestoneStamp,
): Promise<SleeveMilestoneStamp[]> {
  const cleanStamp: SleeveMilestoneStamp = {
    id: sanitizeDocId(stamp.id || `stamp-${Date.now()}`, "stamp").slice(0, 64),
    stampedAtMs:
      typeof stamp.stampedAtMs === "number" && Number.isFinite(stamp.stampedAtMs)
        ? stamp.stampedAtMs
        : Date.now(),
    durationMinutes: clampStudyMinutes(stamp.durationMinutes),
    courseTitle: (stamp.courseTitle?.trim() || "Study Session").slice(0, 80),
    examDateIso: sanitizeCourseExamDate(stamp.examDateIso),
    ...(stamp.isCoOp ? { isCoOp: true } : {}),
  };

  if (shouldUseGuestStorage()) {
    const albums = loadGuestAlbums();
    let updatedStamps: SleeveMilestoneStamp[] = [];
    const next = albums.map((a) => {
      if (a.id !== albumId) return a;
      updatedStamps = sanitizeMilestoneStamps(
        appendMilestoneStampBounded(a.milestoneStamps, cleanStamp),
      );
      return { ...a, milestoneStamps: updatedStamps };
    });
    saveGuestAlbums(next);
    return updatedStamps;
  }

  const uid = getActiveCloudUid()!;
  const safeId = sanitizeDocId(albumId, "album");
  const path = `users/${uid}/collectedAlbums/${safeId}`;
  const ref = doc(db, "users", uid, "collectedAlbums", safeId);

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error("Album not found.");
      const existing = hydrateCollectedAlbumFromDoc(
        snap.data() as Record<string, unknown>,
        safeId,
        uid,
      );
      const nextStamps = sanitizeMilestoneStamps(
        appendMilestoneStampBounded(existing?.milestoneStamps, cleanStamp),
      );
      tx.update(ref, {
        milestoneStamps: nextStamps,
        updatedAt: serverTimestamp(),
      });
      return nextStamps;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function claimCloudWinterGift(
  currentShelfCount: number,
): Promise<CollectedAlbum | null> {
  if (shouldUseGuestStorage()) {
    return null;
  }

  const uid = getActiveCloudUid();
  if (!uid || isGuestUid(uid)) {
    return null;
  }
  const albumId = WINTER_GIFT_ALBUM_ID;
  const albumPath = `users/${uid}/collectedAlbums/${albumId}`;
  const albumRef = doc(db, "users", uid, "collectedAlbums", albumId);

  try {
    return await runTransaction(db, async (tx) => {
      const existingSnap = await tx.get(albumRef);
      if (existingSnap.exists()) {
        return null;
      }
      const gift = buildWinterGiftAlbum(uid, Math.max(0, currentShelfCount));
      const fields = buildFirestoreAlbumFields(gift);
      tx.set(albumRef, {
        ...fields,
        purchasedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return gift;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, albumPath);
  }
}

export async function mintCloudBetaCustomVinyl(params: {
  mode: BetaVinylPromoMode;
  offer: RecordStoreOffer;
  pressing: AlbumPressingSpec;
  currentShelfCount: number;
  existingAlbumId?: string | null;
}): Promise<{ album: CollectedAlbum; profile: StudentProfile }> {
  if (shouldUseGuestStorage()) {
    const profile = loadGuestProfile();
    const existingAlbums = loadGuestAlbums();
    if (params.mode === "single" && profile.betaTesterUsed) {
      throw new Error(
        "Your account has already created its one-time BE(T)A_TESTER exclusive vinyl.",
      );
    }

    const matchedById = params.existingAlbumId
      ? existingAlbums.find((a) => a.id === params.existingAlbumId)
      : undefined;
    const matchedExisting = matchedById ?? findExistingBeaAlbum(existingAlbums);

    const album = matchedExisting
      ? mergeBetaCustomPressingIntoAlbum({
          existingAlbum: matchedExisting,
          offer: params.offer,
          pressing: params.pressing,
        })
      : buildBetaCustomAlbum({
          uid: GUEST_UID,
          mode: params.mode,
          offer: params.offer,
          pressing: params.pressing,
          shelfOrder: Math.max(0, existingAlbums.length, params.currentShelfCount),
          albumId: BETA_BEA_ORIGINAL_ALBUM_ID,
        });

    const nextAlbums = matchedExisting
      ? existingAlbums.map((a) => (a.id === matchedExisting.id ? album : a))
      : [...existingAlbums, album];
    saveGuestAlbums(nextAlbums);
    const updatedProfile =
      params.mode === "single"
        ? saveGuestProfile({ ...profile, betaTesterUsed: true })
        : profile;
    return { album, profile: updatedProfile };
  }

  const uid = getActiveCloudUid()!;
  const userRef = doc(db, "users", uid);
  const safeAlbumId = sanitizeDocId(
    params.existingAlbumId || BETA_BEA_ORIGINAL_ALBUM_ID,
    "album",
  );
  const albumRef = doc(db, "users", uid, "collectedAlbums", safeAlbumId);
  const albumPath = `users/${uid}/collectedAlbums/${safeAlbumId}`;

  try {
    return await runTransaction(db, async (tx) => {
      const [userSnap, existingAlbumSnap] = await Promise.all([
        tx.get(userRef),
        tx.get(albumRef),
      ]);
      if (!userSnap.exists()) {
        throw new Error("Student profile not found.");
      }
      const existingProfile = sanitizeProfileRecord(
        userSnap.data() as Record<string, unknown>,
        uid,
      );

      if (params.mode === "single" && existingProfile.betaTesterUsed) {
        throw new Error(
          "Your account has already created its one-time BE(T)A_TESTER exclusive vinyl.",
        );
      }

      const hydratedExisting = existingAlbumSnap.exists()
        ? hydrateCollectedAlbumFromDoc(
            existingAlbumSnap.data() as Record<string, unknown>,
            safeAlbumId,
            uid,
          )
        : null;

      const resultAlbum = hydratedExisting
        ? mergeBetaCustomPressingIntoAlbum({
            existingAlbum: hydratedExisting,
            offer: params.offer,
            pressing: params.pressing,
          })
        : buildBetaCustomAlbum({
            uid,
            mode: params.mode,
            offer: params.offer,
            pressing: params.pressing,
            shelfOrder: Math.max(0, params.currentShelfCount),
            albumId: safeAlbumId,
          });

      const fields = buildFirestoreAlbumFields(resultAlbum);
      if (hydratedExisting) {
        tx.update(albumRef, {
          collectionId: fields.collectionId,
          title: fields.title,
          artist: fields.artist,
          art: fields.art,
          year: fields.year,
          genre: fields.genre,
          trackCount: fields.trackCount,
          totalAlbumTracks: fields.totalAlbumTracks,
          tracks: fields.tracks,
          pressing: fields.pressing,
          customPressings: fields.customPressings,
          unlockedPressingTiers: fields.unlockedPressingTiers,
          isFullAlbum: true,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(albumRef, {
          ...fields,
          purchasedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (params.mode === "single") {
        tx.update(userRef, {
          betaTesterUsed: true,
          updatedAt: serverTimestamp(),
        });
      }

      return {
        album: resultAlbum,
        profile:
          params.mode === "single"
            ? { ...existingProfile, betaTesterUsed: true }
            : existingProfile,
      };
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("already created its one-time BE(T)A_TESTER")
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, albumPath);
  }
}

export async function mintCloudPlaylistDisc(params: {
  title: string;
  subtitle: string;
  genre?: string;
  art: string | null;
  tracks: readonly Track[];
  pressing: AlbumPressingSpec;
  currentShelfCount: number;
}): Promise<{ album: CollectedAlbum; profile: StudentProfile }> {
  if (shouldUseGuestStorage()) {
    const profile = loadGuestProfile();
    const existingAlbums = loadGuestAlbums();
    if (
      profile.playlist2026Used ||
      existingAlbums.some((a) => isPlaylistCustomDiscAlbum(a))
    ) {
      throw new Error(
        "Your exclusive PLAYLIST_2026 disc is already in your collection.",
      );
    }

    const album = buildPlaylistCustomAlbum({
      uid: GUEST_UID,
      title: params.title,
      subtitle: params.subtitle,
      genre: params.genre,
      art: params.art,
      tracks: params.tracks,
      pressing: params.pressing,
      shelfOrder: Math.max(0, existingAlbums.length, params.currentShelfCount),
    });

    saveGuestAlbums([...existingAlbums, album]);
    const updatedProfile = saveGuestProfile({
      ...profile,
      playlist2026Used: true,
    });
    return { album, profile: updatedProfile };
  }

  const uid = getActiveCloudUid()!;
  const userRef = doc(db, "users", uid);
  const albumRef = doc(db, "users", uid, "collectedAlbums", PLAYLIST_2026_ALBUM_ID);
  const albumPath = `users/${uid}/collectedAlbums/${PLAYLIST_2026_ALBUM_ID}`;

  try {
    return await runTransaction(db, async (tx) => {
      const [userSnap, existingAlbumSnap] = await Promise.all([
        tx.get(userRef),
        tx.get(albumRef),
      ]);
      if (!userSnap.exists()) {
        throw new Error("Student profile not found.");
      }
      const existingProfile = sanitizeProfileRecord(
        userSnap.data() as Record<string, unknown>,
        uid,
      );

      if (existingProfile.playlist2026Used || existingAlbumSnap.exists()) {
        throw new Error(
          "Your exclusive PLAYLIST_2026 disc is already in your collection.",
        );
      }

      const resultAlbum = buildPlaylistCustomAlbum({
        uid,
        title: params.title,
        subtitle: params.subtitle,
        genre: params.genre,
        art: params.art,
        tracks: params.tracks,
        pressing: params.pressing,
        shelfOrder: Math.max(0, params.currentShelfCount),
      });

      const fields = buildFirestoreAlbumFields(resultAlbum);
      const split = splitTracksForFirestore(resultAlbum.tracks);

      tx.set(albumRef, {
        ...fields,
        purchasedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (const chunk of split.overflowChunks) {
        const chunkRef = doc(
          db,
          "users",
          uid,
          "collectedAlbums",
          PLAYLIST_2026_ALBUM_ID,
          "trackChunks",
          chunk.chunkId,
        );
        tx.set(chunkRef, {
          ...buildFirestoreAlbumTrackChunkFields(uid, chunk),
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(userRef, {
        playlist2026Used: true,
        updatedAt: serverTimestamp(),
      });

      return {
        album: resultAlbum,
        profile: { ...existingProfile, playlist2026Used: true },
      };
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("already in your collection")
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, albumPath);
  }
}
