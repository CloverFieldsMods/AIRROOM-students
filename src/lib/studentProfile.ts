import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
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
import { sanitizeHostDuo } from "./hosts";
import { sanitizePortableTracks } from "./savedStations";
import { DEFAULT_STUDIO_SETTINGS, sanitizeStudioSettings } from "./studioSettings";
import {
  calculateStudyCoins,
  clampStudyMinutes,
  getShopItemById,
  sanitizeSettingsForEntitlements,
  sanitizeUnlockedItems,
} from "./studentShop";
import type {
  SavedStation,
  ShopItemId,
  StudentProfile,
  StudioSettings,
  StudySessionRecord,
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
      .slice(0, 15);
  } catch {
    return [];
  }
}

export function saveGuestStudySessions(sessions: StudySessionRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      GUEST_SESSIONS_STORAGE_KEY,
      JSON.stringify(sessions.slice(0, 15)),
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

export async function ensureCloudStudentProfile(user: User): Promise<StudentProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);
  const fallbackName = (user.displayName || user.email?.split("@")[0] || "Student").slice(0, 80);

  try {
    const snap = await getDoc(ref);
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

    await setDoc(ref, {
      uid: user.uid,
      displayName: fallbackName,
      coins: 0,
      totalStudyMinutes: 0,
      completedSessions: 0,
      unlockedItems: [],
      settings: cleanSettings,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      uid: user.uid,
      displayName: fallbackName,
      coins: 0,
      totalStudyMinutes: 0,
      completedSessions: 0,
      unlockedItems: [],
      settings: cleanSettings,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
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

export async function fetchCloudStudySessions(
  uid: string,
): Promise<StudySessionRecord[]> {
  const path = `users/${uid}/studySessions`;
  try {
    const q = query(
      collection(db, "users", uid, "studySessions"),
      orderBy("completedAt", "desc"),
      limit(15),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const data = docSnap.data() as {
        uid?: string;
        durationMinutes?: number;
        coinsEarned?: number;
        status?: "completed" | "abandoned";
        completedAt?: Timestamp;
      };
      return {
        id: docSnap.id,
        uid: data.uid ?? uid,
        durationMinutes: Number(data.durationMinutes ?? 0),
        coinsEarned: Number(data.coinsEarned ?? 0),
        status: data.status === "abandoned" ? "abandoned" : "completed",
        completedAtMs: data.completedAt?.toMillis?.() ?? Date.now(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function recordCloudStudyCompletion(
  uid: string,
  durationMinutes: number,
): Promise<{ coinsEarned: number; session: StudySessionRecord }> {
  const cleanMinutes = clampStudyMinutes(durationMinutes);
  const coinsEarned = calculateStudyCoins(cleanMinutes);
  const sessionId = `session-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const profileRef = doc(db, "users", uid);
  const sessionRef = doc(db, "users", uid, "studySessions", sessionId);

  try {
    const batch = writeBatch(db);
    batch.update(profileRef, {
      coins: increment(coinsEarned),
      totalStudyMinutes: increment(cleanMinutes),
      completedSessions: increment(1),
      updatedAt: serverTimestamp(),
    });
    batch.set(sessionRef, {
      uid,
      durationMinutes: cleanMinutes,
      coinsEarned,
      status: "completed",
      completedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      coinsEarned,
      session: {
        id: sessionId,
        uid,
        durationMinutes: cleanMinutes,
        coinsEarned,
        status: "completed",
        completedAtMs: Date.now(),
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/studySessions/${sessionId}`);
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
    await updateDoc(doc(db, "users", uid), {
      coins: nextCoins,
      unlockedItems: nextUnlocked,
      settings: cleanSettings,
      updatedAt: serverTimestamp(),
    });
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
    await updateDoc(doc(db, "users", uid), {
      displayName: cleanName,
      settings: cleanSettings,
      updatedAt: serverTimestamp(),
    });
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
      orderBy("savedAt", "desc"),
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
    return stations;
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
    await setDoc(doc(db, "users", uid, "savedStations", safeId), {
      uid,
      name: (station.name.trim() || "Study Crate").slice(0, 64),
      showName: (station.showName.trim() || "AIRROOM Study").slice(0, 64),
      banterMode: station.banterMode,
      tracks: cleanTracks,
      hosts: sanitizeHostDuo(station.hosts),
      settings: sanitizeStudioSettings(station.settings),
      savedAt: Math.max(1, Math.floor(station.savedAt)),
      updatedAt: serverTimestamp(),
    });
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
