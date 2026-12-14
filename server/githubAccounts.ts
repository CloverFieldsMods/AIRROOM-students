import crypto from "node:crypto";
import { sanitizeCourseExamDate, sanitizeMilestoneStamps, sanitizeStudentCourses } from "../src/lib/courses.ts";
import { sanitizeHostDuo } from "../src/lib/hosts.ts";
import {
  CLASSIC_BLACK_PRESSING,
  PRESSING_TIER_ORDER,
  SINGLE_TRACK_PRICE,
  buildLockedWildcardFromOffer,
  createDefaultDailyStoreState,
  getLocalDateKey,
  isTrackOwnedInAlbum,
  mergeTracksIntoTasteProfile,
  sanitizeAlbumPressing,
  sanitizeCollectedAlbum,
  sanitizeDailyStoreState,
  sanitizeTasteProfile,
  sortUnlockedPressingTiers,
} from "../src/lib/recordStore.ts";
import { sanitizePortableTracks } from "../src/lib/savedStations.ts";
import { DEFAULT_STUDIO_SETTINGS, sanitizeStudioSettings } from "../src/lib/studioSettings.ts";
import {
  buildAutoEquipSettingsForItem,
  calculateCoopBonusCoins,
  calculateStudyCoins,
  clampStudyMinutes,
  getShopItemById,
  sanitizeSettingsForEntitlements,
  sanitizeUnlockedItems,
} from "../src/lib/studentShop.ts";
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
} from "../src/lib/studyStreaks.ts";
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
} from "../src/types.ts";

export class AccountVaultError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface AccountHydrationPayload {
  user: StudentAccountUser;
  profile: StudentProfile;
  studySessions: StudySessionRecord[];
  savedStations: SavedStation[];
  collectedAlbums: CollectedAlbum[];
}

interface StoredVaultAccount {
  uid: string;
  email: string;
  displayName: string;
  passwordSalt: string;
  passwordHash: string;
  createdAtMs: number;
  updatedAtMs: number;
  profile: StudentProfile;
  studySessions: StudySessionRecord[];
  savedStations: SavedStation[];
  collectedAlbums: CollectedAlbum[];
}

interface GitHubAccountsVaultFile {
  version: 1;
  updatedAtMs: number;
  accounts: Record<string, StoredVaultAccount>;
}

interface GitHubVaultConfig {
  token: string;
  owner: string;
  repo: string;
  filePath: string;
  branch: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const REPO_PATTERN = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/;
const BRANCH_PATTERN = /^[A-Za-z0-9._/-]{1,120}$/;
const PATH_SEGMENT_PATTERN = /^[A-Za-z0-9._-]{1,128}$/;

const VAULT_CACHE_TTL_MS = 4_000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_STORED_SESSIONS = 120;
const MAX_STORED_STATIONS = 24;
const MAX_STORED_ALBUMS = 200;

const RUNTIME_SESSION_SECRET = crypto.randomBytes(32).toString("hex");

function getSessionSigningSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  return configured || RUNTIME_SESSION_SECRET;
}

function sanitizeVaultPath(rawPath: string | undefined): string {
  const trimmed = (rawPath || "accounts.json").trim().replace(/^\/+/, "");
  if (!trimmed) {
    throw new AccountVaultError(503, "Invalid GitHub accounts file path.");
  }
  const segments = trimmed.split("/").filter(Boolean);
  if (segments.length === 0 || segments.length > 8) {
    throw new AccountVaultError(503, "Invalid GitHub accounts file path.");
  }
  for (const seg of segments) {
    if (seg === "." || seg === ".." || !PATH_SEGMENT_PATTERN.test(seg)) {
      throw new AccountVaultError(503, "Invalid GitHub accounts file path.");
    }
  }
  return segments.join("/");
}

function getGitHubVaultConfig(): GitHubVaultConfig {
  const token = process.env.GITHUB_ACCOUNTS_TOKEN?.trim() || "";
  const repoRaw = process.env.GITHUB_ACCOUNTS_REPO?.trim() || "";
  if (!token || !repoRaw) {
    throw new AccountVaultError(
      503,
      "GitHub account storage is not configured on this server yet. Set GITHUB_ACCOUNTS_TOKEN and GITHUB_ACCOUNTS_REPO in environment secrets.",
    );
  }
  const match = repoRaw.match(REPO_PATTERN);
  if (!match) {
    throw new AccountVaultError(
      503,
      "GITHUB_ACCOUNTS_REPO must be in owner/repo format.",
    );
  }
  const branch = (process.env.GITHUB_ACCOUNTS_BRANCH?.trim() || "main").replace(
    /^\/+|\/+$/g,
    "",
  );
  if (!BRANCH_PATTERN.test(branch) || branch.includes("..")) {
    throw new AccountVaultError(503, "Invalid GITHUB_ACCOUNTS_BRANCH value.");
  }
  const filePath = sanitizeVaultPath(process.env.GITHUB_ACCOUNTS_PATH);
  return {
    token,
    owner: match[1],
    repo: match[2],
    filePath,
    branch,
  };
}

export function isGitHubVaultConfigured(): boolean {
  try {
    getGitHubVaultConfig();
    return true;
  } catch {
    return false;
  }
}

let vaultQueueTail: Promise<void> = Promise.resolve();
let cachedVault: GitHubAccountsVaultFile | null = null;
let cachedVaultSha: string | null = null;
let cachedVaultAt = 0;

function enqueueVaultOp<T>(fn: () => Promise<T>): Promise<T> {
  const run = vaultQueueTail.then(fn, fn);
  vaultQueueTail = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function encodeContentsApiPath(cfg: GitHubVaultConfig): string {
  const encodedFile = cfg.filePath
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");
  return `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${encodedFile}`;
}

function githubHeaders(token: string): Record<string, string> {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "airroom-studio",
  };
}

function createEmptyVault(): GitHubAccountsVaultFile {
  return {
    version: 1,
    updatedAtMs: Date.now(),
    accounts: {},
  };
}

function parseVaultJson(rawText: string): GitHubAccountsVaultFile {
  if (!rawText.trim()) return createEmptyVault();
  const parsed = JSON.parse(rawText) as Partial<GitHubAccountsVaultFile>;
  if (!parsed || typeof parsed !== "object") {
    throw new AccountVaultError(502, "GitHub account file is corrupted.");
  }
  const rawAccounts =
    parsed.accounts && typeof parsed.accounts === "object"
      ? (parsed.accounts as Record<string, StoredVaultAccount>)
      : {};
  return {
    version: 1,
    updatedAtMs:
      typeof parsed.updatedAtMs === "number" && Number.isFinite(parsed.updatedAtMs)
        ? parsed.updatedAtMs
        : Date.now(),
    accounts: rawAccounts,
  };
}

async function fetchGitHubVault(
  cfg: GitHubVaultConfig,
  bypassCache = false,
): Promise<{ vault: GitHubAccountsVaultFile; sha: string | null }> {
  if (!bypassCache && cachedVault && Date.now() - cachedVaultAt < VAULT_CACHE_TTL_MS) {
    return {
      vault: structuredClone(cachedVault),
      sha: cachedVaultSha,
    };
  }

  const url = `${encodeContentsApiPath(cfg)}?ref=${encodeURIComponent(cfg.branch)}`;
  const res = await fetch(url, {
    headers: githubHeaders(cfg.token),
    signal: AbortSignal.timeout(12_000),
  });

  if (res.status === 404) {
    const empty = createEmptyVault();
    cachedVault = structuredClone(empty);
    cachedVaultSha = null;
    cachedVaultAt = Date.now();
    return { vault: empty, sha: null };
  }

  if (res.status === 401 || res.status === 403) {
    throw new AccountVaultError(
      503,
      "GitHub account token was rejected or lacks repository contents permissions.",
    );
  }

  if (!res.ok) {
    throw new AccountVaultError(
      502,
      `Failed to read GitHub account file (${res.status}).`,
    );
  }

  const data = (await res.json()) as {
    sha?: string;
    content?: string;
    encoding?: string;
  };
  const sha = typeof data.sha === "string" ? data.sha : null;

  let contentBase64 =
    typeof data.content === "string" ? data.content.replace(/\s+/g, "") : "";

  if ((!contentBase64 || data.encoding === "none") && sha) {
    const blobUrl = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/git/blobs/${encodeURIComponent(sha)}`;
    const blobRes = await fetch(blobUrl, {
      headers: githubHeaders(cfg.token),
      signal: AbortSignal.timeout(15_000),
    });
    if (!blobRes.ok) {
      throw new AccountVaultError(
        502,
        `Failed to read GitHub account blob (${blobRes.status}).`,
      );
    }
    const blobData = (await blobRes.json()) as { content?: string };
    contentBase64 =
      typeof blobData.content === "string"
        ? blobData.content.replace(/\s+/g, "")
        : "";
  }

  const decoded = contentBase64
    ? Buffer.from(contentBase64, "base64").toString("utf8")
    : "";
  const vault = parseVaultJson(decoded);
  cachedVault = structuredClone(vault);
  cachedVaultSha = sha;
  cachedVaultAt = Date.now();
  return { vault: structuredClone(vault), sha };
}

async function writeGitHubVault(
  cfg: GitHubVaultConfig,
  vault: GitHubAccountsVaultFile,
  expectedSha: string | null,
): Promise<{ sha: string | null; conflict: boolean }> {
  const payloadJson = JSON.stringify(vault, null, 2);
  const contentBase64 = Buffer.from(payloadJson, "utf8").toString("base64");

  const res = await fetch(encodeContentsApiPath(cfg), {
    method: "PUT",
    headers: {
      ...githubHeaders(cfg.token),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message: "Sync student studio accounts",
      content: contentBase64,
      branch: cfg.branch,
      ...(expectedSha ? { sha: expectedSha } : {}),
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (res.status === 409 || res.status === 422) {
    cachedVault = null;
    cachedVaultSha = null;
    cachedVaultAt = 0;
    return { sha: null, conflict: true };
  }

  if (res.status === 401 || res.status === 403) {
    throw new AccountVaultError(
      503,
      "GitHub account token was rejected or lacks write permissions.",
    );
  }

  if (!res.ok) {
    throw new AccountVaultError(
      502,
      `Failed to save GitHub account file (${res.status}).`,
    );
  }

  const data = (await res.json()) as { content?: { sha?: string } };
  const nextSha = typeof data?.content?.sha === "string" ? data.content.sha : null;
  cachedVault = structuredClone(vault);
  cachedVaultSha = nextSha;
  cachedVaultAt = Date.now();
  return { sha: nextSha, conflict: false };
}

async function withVaultRead<T>(
  reader: (vault: GitHubAccountsVaultFile) => T | Promise<T>,
  bypassCache = false,
): Promise<T> {
  return enqueueVaultOp(async () => {
    const cfg = getGitHubVaultConfig();
    const { vault } = await fetchGitHubVault(cfg, bypassCache);
    return reader(vault);
  });
}

async function withVaultMutation<T>(
  mutator: (vault: GitHubAccountsVaultFile) => Promise<T> | T,
): Promise<T> {
  return enqueueVaultOp(async () => {
    const cfg = getGitHubVaultConfig();
    for (let attempt = 0; attempt < 3; attempt++) {
      const { vault, sha } = await fetchGitHubVault(cfg, attempt > 0);
      const workingVault = structuredClone(vault);
      const result = await mutator(workingVault);
      workingVault.updatedAtMs = Date.now();
      const writeRes = await writeGitHubVault(cfg, workingVault, sha);
      if (!writeRes.conflict) {
        return result;
      }
    }
    throw new AccountVaultError(
      409,
      "Your account updated simultaneously elsewhere. Please try again.",
    );
  });
}

function normalizeEmail(raw: unknown): string {
  const email = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (!email || email.length > 160 || !EMAIL_PATTERN.test(email)) {
    throw new AccountVaultError(400, "Enter a valid email address.");
  }
  return email;
}

function normalizeDisplayName(raw: unknown, fallback = "Student"): string {
  const name =
    typeof raw === "string"
      ? raw.replace(/[\r\n]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80)
      : "";
  if (!name) {
    if (fallback) return fallback;
    throw new AccountVaultError(400, "Enter a display name.");
  }
  return name;
}

function validatePassword(raw: unknown, isSignup: boolean): string {
  if (typeof raw !== "string" || !raw) {
    throw new AccountVaultError(400, "Enter your password.");
  }
  if (raw.length > 128) {
    throw new AccountVaultError(400, "Password must be 128 characters or less.");
  }
  if (isSignup && raw.length < 8) {
    throw new AccountVaultError(400, "Password must be at least 8 characters.");
  }
  return raw;
}

function hashPasswordScrypt(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, hash };
}

function verifyPasswordScrypt(password: string, salt: string, expectedHash: string): boolean {
  try {
    const computed = crypto.scryptSync(password, salt, 64);
    const stored = Buffer.from(expectedHash, "hex");
    if (computed.length !== stored.length) return false;
    return crypto.timingSafeEqual(computed, stored);
  } catch {
    return false;
  }
}

export function issueSessionToken(user: StudentAccountUser): string {
  const payload = {
    uid: user.uid,
    email: user.email,
    iat: Date.now(),
    exp: Date.now() + SESSION_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSigningSecret())
    .update(payloadB64)
    .digest("base64url");
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(
  token: string | undefined,
): { uid: string; email: string } | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.trim().split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, providedSig] = parts;
  if (!payloadB64 || !providedSig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getSessionSigningSecret())
    .update(payloadB64)
    .digest("base64url");

  try {
    const a = Buffer.from(providedSig, "utf8");
    const b = Buffer.from(expectedSig, "utf8");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    const decoded = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8"),
    ) as { uid?: string; email?: string; exp?: number };
    if (
      typeof decoded.uid !== "string" ||
      !decoded.uid ||
      typeof decoded.email !== "string" ||
      typeof decoded.exp !== "number" ||
      Date.now() > decoded.exp
    ) {
      return null;
    }
    return { uid: decoded.uid, email: decoded.email };
  } catch {
    return null;
  }
}

function sanitizeStoredProfile(
  raw: Partial<StudentProfile> | undefined,
  uid: string,
  displayName: string,
): StudentProfile {
  const unlockedItems = sanitizeUnlockedItems(raw?.unlockedItems);
  const cleanSettings = sanitizeSettingsForEntitlements(
    sanitizeStudioSettings(raw?.settings ?? DEFAULT_STUDIO_SETTINGS),
    unlockedItems,
  );
  const cleanDaily = sanitizeDailyStoreState(raw?.dailyStoreState);
  return {
    uid,
    displayName:
      typeof raw?.displayName === "string" && raw.displayName.trim()
        ? raw.displayName.trim().slice(0, 80)
        : displayName,
    coins:
      typeof raw?.coins === "number" && Number.isFinite(raw.coins)
        ? Math.max(0, Math.min(1_000_000, Math.floor(raw.coins)))
        : 0,
    totalStudyMinutes:
      typeof raw?.totalStudyMinutes === "number" && Number.isFinite(raw.totalStudyMinutes)
        ? Math.max(0, Math.min(1_000_000, Math.floor(raw.totalStudyMinutes)))
        : 0,
    completedSessions:
      typeof raw?.completedSessions === "number" && Number.isFinite(raw.completedSessions)
        ? Math.max(0, Math.min(100_000, Math.floor(raw.completedSessions)))
        : 0,
    unlockedItems,
    settings: cleanSettings,
    tasteProfile: sanitizeTasteProfile(raw?.tasteProfile),
    dailyStoreState: cleanDaily,
    streakState: sanitizeStreakState(raw?.streakState),
    hasPickedStarterPlaylist: Boolean(raw?.hasPickedStarterPlaylist),
    courses: sanitizeStudentCourses(raw?.courses),
  };
}

function sanitizeStoredSessions(
  raw: unknown,
  uid: string,
): StudySessionRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: StudySessionRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Partial<StudySessionRecord>;
    if (typeof rec.id !== "string" || !rec.id.trim()) continue;
    out.push({
      id: rec.id.trim().slice(0, 96),
      uid,
      durationMinutes: clampStudyMinutes(Number(rec.durationMinutes ?? 25)),
      coinsEarned:
        typeof rec.coinsEarned === "number" && Number.isFinite(rec.coinsEarned)
          ? Math.max(0, Math.min(405, Math.floor(rec.coinsEarned)))
          : 0,
      status: rec.status === "abandoned" ? "abandoned" : "completed",
      completedAtMs:
        typeof rec.completedAtMs === "number" && Number.isFinite(rec.completedAtMs)
          ? rec.completedAtMs
          : Date.now(),
      ...(typeof rec.courseId === "string" && rec.courseId ? { courseId: rec.courseId.slice(0, 64) } : {}),
      ...(typeof rec.courseTitle === "string" && rec.courseTitle ? { courseTitle: rec.courseTitle.slice(0, 80) } : {}),
      ...(typeof rec.examDateIso === "string" && rec.examDateIso ? { examDateIso: rec.examDateIso.slice(0, 10) } : {}),
      ...(typeof rec.albumId === "string" && rec.albumId ? { albumId: rec.albumId.slice(0, 128) } : {}),
      ...(typeof rec.albumTitle === "string" && rec.albumTitle ? { albumTitle: rec.albumTitle.slice(0, 160) } : {}),
      ...(typeof rec.albumArtist === "string" && rec.albumArtist ? { albumArtist: rec.albumArtist.slice(0, 160) } : {}),
      ...(typeof rec.coopRoomId === "string" && rec.coopRoomId ? { coopRoomId: rec.coopRoomId.slice(0, 24) } : {}),
      ...(typeof rec.coopPeerCount === "number" ? { coopPeerCount: Math.max(0, Math.min(64, Math.floor(rec.coopPeerCount))) } : {}),
      ...(typeof rec.coopBonusCoins === "number" ? { coopBonusCoins: Math.max(0, Math.min(45, Math.floor(rec.coopBonusCoins))) } : {}),
      ...(typeof rec.startedHour === "number" ? { startedHour: Math.max(0, Math.min(23, Math.floor(rec.startedHour))) } : {}),
    });
    if (out.length >= MAX_STORED_SESSIONS) break;
  }
  return out.sort((a, b) => b.completedAtMs - a.completedAtMs);
}

function sanitizeStoredStations(raw: unknown): SavedStation[] {
  if (!Array.isArray(raw)) return [];
  const out: SavedStation[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Partial<SavedStation>;
    const tracks = sanitizePortableTracks(rec.tracks);
    if (tracks.length === 0) continue;
    out.push({
      id:
        typeof rec.id === "string" && rec.id.trim()
          ? rec.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80) || `station-${out.length}`
          : `station-${out.length}`,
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
          ? Math.max(1, Math.floor(rec.savedAt))
          : Date.now(),
    });
    if (out.length >= MAX_STORED_STATIONS) break;
  }
  return out.sort((a, b) => b.savedAt - a.savedAt);
}

function sanitizeStoredAlbums(raw: unknown, uid: string): CollectedAlbum[] {
  if (!Array.isArray(raw)) return [];
  const out: CollectedAlbum[] = [];
  for (let i = 0; i < raw.length && out.length < MAX_STORED_ALBUMS; i++) {
    const item = raw[i];
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const id =
      typeof rec.id === "string" && rec.id.trim()
        ? rec.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 128)
        : `album-${i}`;
    const clean = sanitizeCollectedAlbum(rec, id || `album-${i}`, uid);
    if (clean) out.push(clean);
  }
  return out.sort((a, b) => a.shelfOrder - b.shelfOrder);
}

function normalizeAccountRecord(account: StoredVaultAccount): StoredVaultAccount {
  const uid = account.uid;
  const displayName = normalizeDisplayName(account.displayName, "Student");
  return {
    ...account,
    displayName,
    profile: sanitizeStoredProfile(account.profile, uid, displayName),
    studySessions: sanitizeStoredSessions(account.studySessions, uid),
    savedStations: sanitizeStoredStations(account.savedStations),
    collectedAlbums: sanitizeStoredAlbums(account.collectedAlbums, uid),
  };
}

function toHydrationPayload(account: StoredVaultAccount): AccountHydrationPayload {
  const normalized = normalizeAccountRecord(account);
  return {
    user: {
      uid: normalized.uid,
      email: normalized.email,
      displayName: normalized.displayName,
    },
    profile: normalized.profile,
    studySessions: normalized.studySessions,
    savedStations: normalized.savedStations,
    collectedAlbums: normalized.collectedAlbums,
  };
}

export async function registerStudentAccount(params: {
  email?: unknown;
  displayName?: unknown;
  password?: unknown;
}): Promise<AccountHydrationPayload & { token: string }> {
  const email = normalizeEmail(params.email);
  const displayName = normalizeDisplayName(params.displayName, "");
  const password = validatePassword(params.password, true);

  return withVaultMutation((vault) => {
    const duplicate = Object.values(vault.accounts).find(
      (acct) => acct.email.toLowerCase() === email,
    );
    if (duplicate) {
      throw new AccountVaultError(
        409,
        "An account with this email already exists. Try signing in instead.",
      );
    }

    const uid = `stu_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
    const { salt, hash } = hashPasswordScrypt(password);
    const now = Date.now();
    const cleanSettings = sanitizeSettingsForEntitlements(
      DEFAULT_STUDIO_SETTINGS,
      [],
    );

    const record: StoredVaultAccount = {
      uid,
      email,
      displayName,
      passwordSalt: salt,
      passwordHash: hash,
      createdAtMs: now,
      updatedAtMs: now,
      profile: {
        uid,
        displayName,
        coins: 0,
        totalStudyMinutes: 0,
        completedSessions: 0,
        unlockedItems: [],
        settings: cleanSettings,
        tasteProfile: {
          topGenres: [],
          topArtists: [],
          preferredDecades: [],
          recentSeeds: [],
        },
        dailyStoreState: createDefaultDailyStoreState(),
        streakState: createDefaultStreakState(),
        hasPickedStarterPlaylist: false,
        courses: [],
      },
      studySessions: [],
      savedStations: [],
      collectedAlbums: [],
    };

    vault.accounts[uid] = record;
    const hydration = toHydrationPayload(record);
    const token = issueSessionToken(hydration.user);
    return { ...hydration, token };
  });
}

export async function loginStudentAccount(params: {
  email?: unknown;
  password?: unknown;
}): Promise<AccountHydrationPayload & { token: string }> {
  const email = normalizeEmail(params.email);
  const password = validatePassword(params.password, false);

  return withVaultRead((vault) => {
    const account = Object.values(vault.accounts).find(
      (acct) => acct.email.toLowerCase() === email,
    );
    if (
      !account ||
      !verifyPasswordScrypt(password, account.passwordSalt, account.passwordHash)
    ) {
      throw new AccountVaultError(401, "Invalid email or password.");
    }
    const hydration = toHydrationPayload(account);
    const token = issueSessionToken(hydration.user);
    return { ...hydration, token };
  }, true);
}

export async function getAccountHydration(
  uid: string,
): Promise<AccountHydrationPayload> {
  return withVaultRead((vault) => {
    const account = vault.accounts[uid];
    if (!account) {
      throw new AccountVaultError(401, "Student account session expired.");
    }
    return toHydrationPayload(account);
  }, true);
}

function getMutableAccount(
  vault: GitHubAccountsVaultFile,
  uid: string,
): StoredVaultAccount {
  const found = vault.accounts[uid];
  if (!found) {
    throw new AccountVaultError(401, "Student account not found.");
  }
  const normalized = normalizeAccountRecord(found);
  vault.accounts[uid] = normalized;
  return normalized;
}

export async function recordAccountStudyCompletion(
  uid: string,
  durationMinutes: number,
  meta?: {
    courseId?: string | null;
    courseTitle?: string | null;
    examDateIso?: string | null;
    albumId?: string | null;
    albumTitle?: string | null;
    albumArtist?: string | null;
    coopRoomId?: string | null;
    coopPeerCount?: number;
    startedHour?: number;
  },
): Promise<{
  baseCoins: number;
  coopBonusCoins: number;
  coinsEarned: number;
  session: StudySessionRecord;
  nextStreakState: StudyStreakState;
  profile: StudentProfile;
}> {
  return withVaultMutation((vault) => {
    const account = getMutableAccount(vault, uid);
    const cleanMinutes = clampStudyMinutes(durationMinutes);
    const baseCoins = calculateStudyCoins(cleanMinutes);
    const cleanPeerCount =
      typeof meta?.coopPeerCount === "number" && Number.isFinite(meta.coopPeerCount)
        ? Math.max(0, Math.min(64, Math.floor(meta.coopPeerCount)))
        : 0;
    const coopBonusCoins = calculateCoopBonusCoins(cleanMinutes, cleanPeerCount);
    const coinsEarned = baseCoins + coopBonusCoins;
    const sessionId = `session-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const nextStreakState = advanceStreakForStudyCompletion(account.profile.streakState);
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

    const session: StudySessionRecord = {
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
    };

    account.profile = {
      ...account.profile,
      coins: Math.min(1_000_000, account.profile.coins + coinsEarned),
      totalStudyMinutes: Math.min(1_000_000, account.profile.totalStudyMinutes + cleanMinutes),
      completedSessions: Math.min(100_000, account.profile.completedSessions + 1),
      streakState: nextStreakState,
    };
    account.studySessions = [session, ...account.studySessions].slice(0, MAX_STORED_SESSIONS);
    account.updatedAtMs = Date.now();

    return {
      baseCoins,
      coopBonusCoins,
      coinsEarned,
      session,
      nextStreakState,
      profile: account.profile,
    };
  });
}

export async function claimAccountStreakMilestone(
  uid: string,
  params: {
    milestoneId: string;
    bonusOffer?: RecordStoreOffer | null;
    existingPartialAlbumId?: string | null;
  },
): Promise<{
  updatedProfile: StudentProfile;
  collectedAlbum: CollectedAlbum | null;
  coinsAdded: number;
  unlockedFeatureId: ShopItemId | null;
}> {
  return withVaultMutation((vault) => {
    const account = getMutableAccount(vault, uid);
    const milestone = getMilestoneById(params.milestoneId);
    if (!milestone) {
      throw new AccountVaultError(400, "Milestone not found.");
    }

    const effectiveStreakSeed = mergeStreakWithSessionHistory(
      account.profile.streakState,
      account.studySessions,
    );
    const summary = computeEffectiveStreak(effectiveStreakSeed);
    if (!isMilestoneUnlocked(milestone, summary)) {
      throw new AccountVaultError(
        400,
        `Reach a ${milestone.requiredDays}-day study streak to claim this reward.`,
      );
    }
    if (isMilestoneClaimed(milestone, effectiveStreakSeed.claimedMilestoneIds)) {
      throw new AccountVaultError(400, "You have already claimed this milestone reward.");
    }

    const plan = resolveMilestoneRewardPlan(
      milestone,
      account.profile.unlockedItems,
      account.collectedAlbums,
    );

    const nextCoins = Math.min(1_000_000, account.profile.coins + plan.coinsToAward);
    const nextUnlocked =
      plan.unlockFeatureId && !account.profile.unlockedItems.includes(plan.unlockFeatureId)
        ? [...account.profile.unlockedItems, plan.unlockFeatureId]
        : account.profile.unlockedItems;
    const nextSettings = plan.unlockFeatureId
      ? sanitizeSettingsForEntitlements(
          buildAutoEquipSettingsForItem(account.profile.settings, plan.unlockFeatureId),
          nextUnlocked,
        )
      : account.profile.settings;
    const nextStreakState: StudyStreakState = {
      ...effectiveStreakSeed,
      claimedMilestoneIds: [...effectiveStreakSeed.claimedMilestoneIds, milestone.id],
    };

    let nextTasteProfile = account.profile.tasteProfile;
    let resultAlbum: CollectedAlbum | null = null;
    const bonusOffer = params.bonusOffer ?? null;
    const existingPartialAlbum = params.existingPartialAlbumId
      ? account.collectedAlbums.find((a) => a.id === params.existingPartialAlbumId) ?? null
      : null;

    if (plan.grantsAlbum && bonusOffer) {
      const cleanTracks = sanitizePortableTracks(bonusOffer.tracks);
      if (cleanTracks.length > 0) {
        nextTasteProfile = mergeTracksIntoTasteProfile(
          account.profile.tasteProfile,
          cleanTracks,
        ).profile;
        const safeCid = bonusOffer.collectionId
          .replace(/[^a-zA-Z0-9_-]/g, "")
          .slice(0, 48);
        const albumId = existingPartialAlbum
          ? existingPartialAlbum.id
          : `album-${safeCid || milestone.id}`;
        const cleanPressing = sanitizeAlbumPressing(bonusOffer.pressing);
        const cleanArt = bonusOffer.art
          ? bonusOffer.art.slice(0, 512)
          : existingPartialAlbum?.art?.slice(0, 512) || "";
        const unlockedPressingTiers = [...PRESSING_TIER_ORDER];
        const shelfOrder = existingPartialAlbum
          ? existingPartialAlbum.shelfOrder
          : account.collectedAlbums.length;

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
          isPinned: existingPartialAlbum?.isPinned ?? false,
          shelfOrder,
          personalNote:
            existingPartialAlbum?.personalNote ||
            milestone.albumReward?.editionNote.slice(0, 500) ||
            "",
          purchasedAtMs: existingPartialAlbum?.purchasedAtMs ?? Date.now(),
        };

        const idx = account.collectedAlbums.findIndex((a) => a.id === albumId);
        if (idx >= 0) {
          account.collectedAlbums[idx] = resultAlbum;
        } else {
          account.collectedAlbums.push(resultAlbum);
        }
      }
    }

    account.profile = {
      ...account.profile,
      coins: nextCoins,
      unlockedItems: nextUnlocked,
      settings: nextSettings,
      streakState: nextStreakState,
      tasteProfile: nextTasteProfile,
    };
    account.updatedAtMs = Date.now();

    return {
      updatedProfile: account.profile,
      collectedAlbum: resultAlbum,
      coinsAdded: plan.coinsToAward,
      unlockedFeatureId: plan.unlockFeatureId,
    };
  });
}

export async function grantAccountPromoCoins(
  uid: string,
  amount = 1000,
): Promise<{ coinsAdded: number; profile: StudentProfile }> {
  return withVaultMutation((vault) => {
    const account = getMutableAccount(vault, uid);
    const cleanAmount = Math.max(0, Math.min(10_000, Math.floor(amount)));
    if (cleanAmount <= 0) {
      return { coinsAdded: 0, profile: account.profile };
    }
    account.profile = {
      ...account.profile,
      coins: Math.min(1_000_000, account.profile.coins + cleanAmount),
    };
    account.updatedAtMs = Date.now();
    return { coinsAdded: cleanAmount, profile: account.profile };
  });
}

export async function purchaseAccountShopItem(
  uid: string,
  itemId: ShopItemId,
  nextSettings: StudioSettings,
): Promise<StudentProfile> {
  return withVaultMutation((vault) => {
    const account = getMutableAccount(vault, uid);
    const item = getShopItemById(itemId);
    if (!item) {
      throw new AccountVaultError(400, "Shop item not found.");
    }
    if (account.profile.unlockedItems.includes(itemId)) {
      return account.profile;
    }
    if (account.profile.coins < item.price) {
      throw new AccountVaultError(400, "Not enough study coins yet.");
    }
    const nextUnlocked = [...account.profile.unlockedItems, itemId];
    const cleanSettings = sanitizeSettingsForEntitlements(
      sanitizeStudioSettings(nextSettings),
      nextUnlocked,
    );
    account.profile = {
      ...account.profile,
      coins: account.profile.coins - item.price,
      unlockedItems: nextUnlocked,
      settings: cleanSettings,
    };
    account.updatedAtMs = Date.now();
    return account.profile;
  });
}

export async function updateAccountSettings(
  uid: string,
  displayName: string,
  settings: StudioSettings,
): Promise<{ displayName: string; settings: StudioSettings; user: StudentAccountUser }> {
  return withVaultMutation((vault) => {
    const account = getMutableAccount(vault, uid);
    const cleanName = normalizeDisplayName(displayName, account.displayName);
    const cleanSettings = sanitizeSettingsForEntitlements(
      sanitizeStudioSettings(settings),
      account.profile.unlockedItems,
    );
    account.displayName = cleanName;
    account.profile = {
      ...account.profile,
      displayName: cleanName,
      settings: cleanSettings,
    };
    account.updatedAtMs = Date.now();
    return {
      displayName: cleanName,
      settings: cleanSettings,
      user: { uid: account.uid, email: account.email, displayName: cleanName },
    };
  });
}

export async function saveAccountStation(
  uid: string,
  station: SavedStation,
): Promise<SavedStation[]> {
  return withVaultMutation((vault) => {
    const account = getMutableAccount(vault, uid);
    const cleanTracks = sanitizePortableTracks(station.tracks);
    if (cleanTracks.length === 0) {
      return account.savedStations;
    }
    const safeId =
      station.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80) ||
      `station-${Date.now()}`;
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
    const filtered = account.savedStations.filter((s) => s.id !== safeId);
    account.savedStations = [cleaned, ...filtered]
      .sort((a, b) => b.savedAt - a.savedAt)
      .slice(0, MAX_STORED_STATIONS);
    account.updatedAtMs = Date.now();
    return account.savedStations;
  });
}

export async function deleteAccountStation(
  uid: string,
  stationId: string,
): Promise<SavedStation[]> {
  return withVaultMutation((vault) => {
    const account = getMutableAccount(vault, uid);
    const safeId = stationId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
    if (!safeId) return account.savedStations;
    account.savedStations = account.savedStations.filter((s) => s.id !== safeId);
    account.updatedAtMs = Date.now();
    return account.savedStations;
  });
}

export async function updateAccountTasteProfile(
  uid: string,
  tasteProfile: StudentTasteProfile,
): Promise<StudentTasteProfile> {
  return withVaultMutation((vault) => {
    const account = getMutableAccount(vault, uid);
    const clean = sanitizeTasteProfile(tasteProfile);
    account.profile = {
      ...account.profile,
      tasteProfile: clean,
    };
    account.updatedAtMs = Date.now();
    return clean;
  });
}

export async function markAccountStarterPlaylistPicked(uid: string): Promise<void> {
  await withVaultMutation((vault) => {
    const account = getMutableAccount(vault, uid);
    account.profile = {
      ...account.profile,
      hasPickedStarterPlaylist: true,
    };
    account.updatedAtMs = Date.now();
  });
}

export async function syncAccountStarterAlbums(
  uid: string,
  starterAlbums: readonly CollectedAlbum[],
): Promise<CollectedAlbum[]> {
  return withVaultMutation((vault) => {
    const account = getMutableAccount(vault, uid);
    for (const album of starterAlbums) {
      const safeId = album.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
      if (!safeId) continue;
      if (account.collectedAlbums.some((existing) => existing.id === safeId)) continue;
      const cleanTracks = sanitizePortableTracks(album.tracks);
      if (cleanTracks.length === 0) continue;
      const cleaned: CollectedAlbum = {
        id: safeId,
        uid,
        collectionId: album.collectionId.slice(0, 64),
        title: album.title.slice(0, 160),
        artist: album.artist.slice(0, 160),
        year: (album.year || "").slice(0, 16),
        genre: (album.genre || "Pop").slice(0, 64),
        art: album.art ? album.art.slice(0, 512) : null,
        trackCount: cleanTracks.length,
        totalAlbumTracks: Math.max(
          cleanTracks.length,
          album.totalAlbumTracks || cleanTracks.length,
        ),
        tracks: cleanTracks,
        pressing: { ...CLASSIC_BLACK_PRESSING },
        unlockedPressingTiers: ["black"],
        isFullAlbum: false,
        pricePaid: 0,
        source: "starter-playlist",
        isPinned: false,
        shelfOrder: Math.max(0, Math.floor(album.shelfOrder)),
        personalNote: "",
        purchasedAtMs: Date.now(),
      };
      account.collectedAlbums.push(cleaned);
    }
    account.collectedAlbums = account.collectedAlbums
      .sort((a, b) => a.shelfOrder - b.shelfOrder)
      .slice(0, MAX_STORED_ALBUMS);
    account.updatedAtMs = Date.now();
    return account.collectedAlbums;
  });
}

export async function purchaseAccountAlbum(
  uid: string,
  offer: RecordStoreOffer,
  existingPartialAlbumId?: string | null,
): Promise<{ updatedProfile: StudentProfile; collectedAlbum: CollectedAlbum }> {
  return withVaultMutation((vault) => {
    const account = getMutableAccount(vault, uid);
    const spendCoins = Math.max(5, Math.min(50, Math.round(offer.price)));
    if (account.profile.coins < spendCoins) {
      throw new AccountVaultError(400, "Not enough study coins yet.");
    }
    const cleanTracks = sanitizePortableTracks(offer.tracks);
    if (cleanTracks.length === 0) {
      throw new AccountVaultError(400, "Album tracklist is empty.");
    }

    const existingPartialAlbum = existingPartialAlbumId
      ? account.collectedAlbums.find((a) => a.id === existingPartialAlbumId) ?? null
      : null;

    const safeCid = offer.collectionId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
    const albumId = existingPartialAlbum
      ? existingPartialAlbum.id
      : `album-${safeCid || Date.now()}`;
    const dateKey = getLocalDateKey();
    const currentDaily = sanitizeDailyStoreState(account.profile.dailyStoreState, dateKey);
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
      account.profile.tasteProfile,
      cleanTracks,
    );
    const cleanPressing = sanitizeAlbumPressing(offer.pressing);
    const nextCoins = account.profile.coins - spendCoins;
    const shelfOrder = existingPartialAlbum
      ? existingPartialAlbum.shelfOrder
      : account.collectedAlbums.length;
    const cleanArt = offer.art
      ? offer.art.slice(0, 512)
      : existingPartialAlbum?.art?.slice(0, 512) || "";
    const nextPricePaid = existingPartialAlbum
      ? existingPartialAlbum.pricePaid + spendCoins
      : spendCoins;
    const unlockedPressingTiers = [...PRESSING_TIER_ORDER];

    const collectedAlbum: CollectedAlbum = {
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
      isPinned: existingPartialAlbum?.isPinned ?? false,
      shelfOrder,
      personalNote: existingPartialAlbum?.personalNote ?? "",
      ...(existingPartialAlbum?.milestoneStamps
        ? { milestoneStamps: existingPartialAlbum.milestoneStamps }
        : {}),
      purchasedAtMs: existingPartialAlbum?.purchasedAtMs ?? Date.now(),
    };

    const existingIdx = account.collectedAlbums.findIndex((a) => a.id === albumId);
    if (existingIdx >= 0) {
      account.collectedAlbums[existingIdx] = collectedAlbum;
    } else {
      account.collectedAlbums.push(collectedAlbum);
    }

    account.profile = {
      ...account.profile,
      coins: nextCoins,
      dailyStoreState: nextDailyState,
      tasteProfile: nextTasteProfile,
    };
    account.updatedAtMs = Date.now();

    return {
      updatedProfile: account.profile,
      collectedAlbum,
    };
  });
}

export async function purchaseAccountSingleTrack(
  uid: string,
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
  return withVaultMutation((vault) => {
    const account = getMutableAccount(vault, uid);
    const spendCoins = SINGLE_TRACK_PRICE;
    if (account.profile.coins < spendCoins) {
      throw new AccountVaultError(400, "Not enough study coins yet.");
    }
    const cleanSingle = sanitizePortableTracks([track]);
    if (cleanSingle.length === 0) {
      throw new AccountVaultError(400, "Track unavailable.");
    }
    const purchasedTrack = cleanSingle[0];
    const existingAlbum = existingAlbumId
      ? account.collectedAlbums.find((a) => a.id === existingAlbumId) ?? null
      : null;

    const dateKey = getLocalDateKey();
    const currentDaily = sanitizeDailyStoreState(account.profile.dailyStoreState, dateKey);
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
      account.profile.tasteProfile,
      [purchasedTrack],
    );
    const nextCoins = account.profile.coins - spendCoins;

    const safeCid = albumMeta.collectionId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
    const albumId = existingAlbum ? existingAlbum.id : `album-${safeCid || Date.now()}`;
    const mergedTracks = existingAlbum
      ? isTrackOwnedInAlbum(existingAlbum, purchasedTrack)
        ? existingAlbum.tracks
        : [...existingAlbum.tracks, purchasedTrack].slice(0, 50)
      : [purchasedTrack];
    const totalAlbumTracks = Math.max(
      mergedTracks.length,
      Math.min(50, albumMeta.totalAlbumTracks || existingAlbum?.totalAlbumTracks || mergedTracks.length),
    );
    const becomesFull =
      mergedTracks.length >= totalAlbumTracks &&
      totalAlbumTracks > 0 &&
      (Boolean(existingAlbum) ? totalAlbumTracks > 1 : totalAlbumTracks === 1);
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

    const collectedAlbum: CollectedAlbum = {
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
      shelfOrder: existingAlbum?.shelfOrder ?? account.collectedAlbums.length,
      personalNote: existingAlbum?.personalNote ?? "",
      ...(existingAlbum?.milestoneStamps
        ? { milestoneStamps: existingAlbum.milestoneStamps }
        : {}),
      purchasedAtMs: existingAlbum?.purchasedAtMs ?? Date.now(),
    };

    const existingIdx = account.collectedAlbums.findIndex((a) => a.id === albumId);
    if (existingIdx >= 0) {
      account.collectedAlbums[existingIdx] = collectedAlbum;
    } else {
      account.collectedAlbums.push(collectedAlbum);
    }

    account.profile = {
      ...account.profile,
      coins: nextCoins,
      dailyStoreState: nextDailyState,
      tasteProfile: nextTasteProfile,
    };
    account.updatedAtMs = Date.now();

    return {
      updatedProfile: account.profile,
      collectedAlbum,
    };
  });
}

export async function unlockAccountAlbumPressingTier(
  uid: string,
  albumId: string,
  nextTier: VinylPressingTier,
  tierPrice: number,
  nextPressingSpec: AlbumPressingSpec,
): Promise<{ updatedProfile: StudentProfile; collectedAlbum: CollectedAlbum }> {
  return withVaultMutation((vault) => {
    const account = getMutableAccount(vault, uid);
    const spendCoins = Math.max(5, Math.min(50, Math.round(tierPrice)));
    if (account.profile.coins < spendCoins) {
      throw new AccountVaultError(400, "Not enough study coins yet.");
    }
    const idx = account.collectedAlbums.findIndex((a) => a.id === albumId);
    if (idx < 0) {
      throw new AccountVaultError(404, "Album not found on shelf.");
    }
    const album = account.collectedAlbums[idx];
    const nextCoins = account.profile.coins - spendCoins;
    const nextUnlockedTiers = sortUnlockedPressingTiers([
      ...album.unlockedPressingTiers,
      nextTier,
    ]);
    const cleanPressing = sanitizeAlbumPressing(nextPressingSpec);
    const nextPricePaid = album.pricePaid + spendCoins;
    const updatedAlbum: CollectedAlbum = {
      ...album,
      pressing: cleanPressing,
      unlockedPressingTiers: nextUnlockedTiers,
      pricePaid: nextPricePaid,
    };

    account.collectedAlbums[idx] = updatedAlbum;
    account.profile = {
      ...account.profile,
      coins: nextCoins,
    };
    account.updatedAtMs = Date.now();

    return {
      updatedProfile: account.profile,
      collectedAlbum: updatedAlbum,
    };
  });
}

export async function recordAccountDailyStoreRefresh(
  uid: string,
  nextRefreshCount: number,
  dateKey = getLocalDateKey(),
): Promise<StudentProfile> {
  return withVaultMutation((vault) => {
    const account = getMutableAccount(vault, uid);
    const currentDaily = sanitizeDailyStoreState(account.profile.dailyStoreState, dateKey);
    const clampedCount = Math.max(0, Math.min(2, Math.floor(nextRefreshCount)));
    const nextDailyState = {
      ...currentDaily,
      dateKey,
      manualRefreshCount: clampedCount,
    };
    account.profile = {
      ...account.profile,
      dailyStoreState: nextDailyState,
    };
    account.updatedAtMs = Date.now();
    return account.profile;
  });
}

export async function enrichAccountCollectedAlbumMeta(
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
  await withVaultMutation((vault) => {
    const account = getMutableAccount(vault, uid);
    const idx = account.collectedAlbums.findIndex((a) => a.id === albumId);
    if (idx < 0) return;
    const prev = account.collectedAlbums[idx];
    account.collectedAlbums[idx] = {
      ...prev,
      collectionId: meta.collectionId.slice(0, 64),
      totalAlbumTracks: Math.max(prev.trackCount, Math.min(50, Math.round(meta.totalAlbumTracks))),
      ...(typeof meta.art === "string" && meta.art.trim() ? { art: meta.art.trim().slice(0, 512) } : {}),
      ...(typeof meta.year === "string" && meta.year.trim() ? { year: meta.year.trim().slice(0, 16) } : {}),
      ...(typeof meta.genre === "string" && meta.genre.trim() ? { genre: meta.genre.trim().slice(0, 64) } : {}),
    };
    account.updatedAtMs = Date.now();
  });
}

export async function updateAccountCollectedAlbum(
  uid: string,
  albumId: string,
  patch: {
    isPinned?: boolean;
    shelfOrder?: number;
    personalNote?: string;
    pressing?: AlbumPressingSpec;
  },
): Promise<void> {
  await withVaultMutation((vault) => {
    const account = getMutableAccount(vault, uid);
    const idx = account.collectedAlbums.findIndex((a) => a.id === albumId);
    if (idx < 0) return;
    const prev = account.collectedAlbums[idx];
    account.collectedAlbums[idx] = {
      ...prev,
      ...(typeof patch.isPinned === "boolean" ? { isPinned: patch.isPinned } : {}),
      ...(typeof patch.shelfOrder === "number" && Number.isFinite(patch.shelfOrder)
        ? { shelfOrder: Math.max(0, Math.min(100_000, Math.floor(patch.shelfOrder))) }
        : {}),
      ...(typeof patch.personalNote === "string"
        ? { personalNote: patch.personalNote.slice(0, 500) }
        : {}),
      ...(patch.pressing ? { pressing: sanitizeAlbumPressing(patch.pressing) } : {}),
    };
    account.updatedAtMs = Date.now();
  });
}

export async function batchReorderAccountCollectedAlbums(
  uid: string,
  updates: Array<{ id: string; shelfOrder: number }>,
): Promise<void> {
  if (updates.length === 0) return;
  await withVaultMutation((vault) => {
    const account = getMutableAccount(vault, uid);
    const orderMap = new Map(
      updates.map((u) => [
        u.id,
        Math.max(0, Math.min(100_000, Math.floor(u.shelfOrder))),
      ]),
    );
    account.collectedAlbums = account.collectedAlbums
      .map((album) => {
        const nextOrder = orderMap.get(album.id);
        return typeof nextOrder === "number" ? { ...album, shelfOrder: nextOrder } : album;
      })
      .sort((a, b) => a.shelfOrder - b.shelfOrder);
    account.updatedAtMs = Date.now();
  });
}

export async function updateAccountCourses(
  uid: string,
  courses: readonly StudentCourse[],
): Promise<StudentCourse[]> {
  return withVaultMutation((vault) => {
    const account = getMutableAccount(vault, uid);
    const cleanCourses = sanitizeStudentCourses(courses);
    account.profile = {
      ...account.profile,
      courses: cleanCourses,
    };
    account.updatedAtMs = Date.now();
    return cleanCourses;
  });
}

export async function stampAccountAlbumMilestone(
  uid: string,
  albumId: string,
  stamp: SleeveMilestoneStamp,
): Promise<SleeveMilestoneStamp[]> {
  return withVaultMutation((vault) => {
    const account = getMutableAccount(vault, uid);
    const idx = account.collectedAlbums.findIndex((a) => a.id === albumId);
    if (idx < 0) return [];
    const prev = account.collectedAlbums[idx];
    const existing = sanitizeMilestoneStamps(prev.milestoneStamps);
    const nextStamps = sanitizeMilestoneStamps([stamp, ...existing]);
    account.collectedAlbums[idx] = {
      ...prev,
      milestoneStamps: nextStamps,
    };
    account.updatedAtMs = Date.now();
    return nextStamps;
  });
}
