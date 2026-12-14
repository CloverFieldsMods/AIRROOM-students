import crypto from "node:crypto";
import fs from "node:fs";
import type http from "node:http";
import path from "node:path";
import { WebSocket, WebSocketServer } from "ws";
import { sanitizeHostDuo } from "../src/lib/hosts.ts";
import { sanitizeStudioSettings } from "../src/lib/studioSettings.ts";
import { normalizeWinterGiftArt } from "../src/lib/winterGift.ts";
import { lookupPlaylist } from "./itunes.ts";
import { generateBanterScript } from "./llm.ts";
import { enrichTracksWithYoutube, lookupYoutubeMatch } from "./youtube.ts";
import type {
  BanterMode,
  BanterTurn,
  CoopParticipant,
  CoopTimerState,
  LiveRoomState,
  PlaybackPhase,
  PressingVariant,
  PublicRoomSummary,
  ShareSnapshotPayload,
  Track,
} from "../src/types.ts";

const LEGACY_CWD_DATA_DIR = path.resolve(process.cwd(), ".pop-studio-data");
const AIRROOM_CWD_DATA_DIR = path.resolve(process.cwd(), ".airroom-data");
const DATA_DIR =
  process.env.AIRROOM_DATA_DIR?.trim() ||
  process.env.POP_STUDIO_DATA_DIR?.trim() ||
  (fs.existsSync(LEGACY_CWD_DATA_DIR) && !fs.existsSync(AIRROOM_CWD_DATA_DIR)
    ? LEGACY_CWD_DATA_DIR
    : AIRROOM_CWD_DATA_DIR);
const SNAPSHOTS_FILE = path.join(DATA_DIR, "snapshots.json");
const MAX_SNAPSHOTS = 400;
const ROOM_IDLE_TTL_MS = 6 * 60 * 60 * 1000;
export const PUBLIC_COMMONS_ROOM_ID = "campus-study-booth";
const COMMONS_BREAK_MS = 10_000;
const FALLBACK_FULL_SONG_SEC = 210;
const FALLBACK_PREVIEW_SEC = 30;
const COMMONS_SEED_QUERY = [
  "Frank Ocean - Pink + White",
  "Clairo - Sofia",
  "Nujabes - Feather",
  "Steve Lacy - Bad Habit",
  "Faye Webster - Kingston",
  "Men I Trust - Show Me How",
  "Tame Impala - Borderline",
  "SZA - Snooze",
  "Mac DeMarco - Chamber of Reflection",
  "Mitski - My Love Mine All Mine",
  "Kaytranada - 10%",
  "Sabrina Carpenter - Espresso",
].join("\n");

interface StoredSnapshot extends ShareSnapshotPayload {
  id: string;
  createdAt: number;
}

const snapshotStore = new Map<string, StoredSnapshot>();
let snapshotsLoaded = false;

function loadSnapshotsFromDisk(): void {
  if (snapshotsLoaded) return;
  snapshotsLoaded = true;
  try {
    if (!fs.existsSync(SNAPSHOTS_FILE)) return;
    const raw = fs.readFileSync(SNAPSHOTS_FILE, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return;
    for (const item of parsed) {
      if (item && typeof item === "object" && typeof (item as StoredSnapshot).id === "string") {
        snapshotStore.set((item as StoredSnapshot).id, item as StoredSnapshot);
      }
    }
  } catch {
    // Ignore corrupt snapshot cache file on startup
  }
}

function persistSnapshotsToDisk(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const list = Array.from(snapshotStore.values()).slice(-MAX_SNAPSHOTS);
    fs.writeFileSync(SNAPSHOTS_FILE, JSON.stringify(list), "utf8");
  } catch {
    // Ignore disk persistence errors in read-only runtimes
  }
}

function sanitizeTrackList(rawTracks: unknown): Track[] {
  if (!Array.isArray(rawTracks)) return [];
  const clean: Track[] = [];
  for (let i = 0; i < Math.min(rawTracks.length, 50); i++) {
    const t = rawTracks[i] as Partial<Track> | null;
    if (!t || typeof t !== "object") continue;
    const title = typeof t.title === "string" ? t.title.trim().slice(0, 140) : "";
    const artist = typeof t.artist === "string" ? t.artist.trim().slice(0, 140) : "";
    if (!title || !artist) continue;
    const preview =
      typeof t.preview === "string" &&
      !t.preview.startsWith("blob:") &&
      /^https?:\/\//i.test(t.preview)
        ? t.preview
        : null;
    clean.push({
      id:
        typeof t.id === "string" && t.id.trim()
          ? t.id.trim().slice(0, 80)
          : `track-${i}-${Date.now()}`,
      title,
      artist,
      album: typeof t.album === "string" ? t.album.trim().slice(0, 140) : "",
      year: typeof t.year === "string" ? t.year.trim().slice(0, 12) : "",
      genre: typeof t.genre === "string" ? t.genre.trim().slice(0, 60) : "",
      art:
        typeof t.art === "string" &&
        ((t.art.startsWith("/assets/") && !t.art.includes("..")) ||
          /^https?:\/\//i.test(t.art))
          ? normalizeWinterGiftArt(t.art)
          : null,
      preview,
      youtubeId: typeof t.youtubeId === "string" ? t.youtubeId.slice(0, 20) : null,
      youtubeCandidates: Array.isArray(t.youtubeCandidates)
        ? t.youtubeCandidates
            .filter((c): c is string => typeof c === "string")
            .slice(0, 6)
        : undefined,
      matched: Boolean(preview || t.youtubeId),
      ...(typeof t.durationSec === "number" && Number.isFinite(t.durationSec) && t.durationSec > 0
        ? { durationSec: Math.min(3600, Math.round(t.durationSec)) }
        : {}),
      ...(typeof t.requestNote === "string" && t.requestNote.trim()
        ? { requestNote: t.requestNote.trim().slice(0, 140) }
        : {}),
    });
  }
  return clean;
}

function sanitizeSelectedPressings(
  raw: unknown,
): Record<string, PressingVariant> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const out: Record<string, PressingVariant> = {};
  const entries = Object.entries(raw as Record<string, unknown>).slice(0, 50);
  for (const [trackId, val] of entries) {
    if (!val || typeof val !== "object") continue;
    const v = val as Partial<PressingVariant>;
    if (typeof v.label !== "string" || typeof v.primaryHex !== "string") continue;
    out[trackId.slice(0, 80)] = {
      id: typeof v.id === "string" ? v.id.slice(0, 80) : `sel-${trackId}`,
      label: v.label.slice(0, 80),
      pressingType:
        v.pressingType === "liquid" ||
        v.pressingType === "splatter" ||
        v.pressingType === "color"
          ? v.pressingType
          : null,
      primaryHex: /^#[0-9a-fA-F]{6}$/.test(v.primaryHex) ? v.primaryHex : "#181422",
      secondaryHex:
        typeof v.secondaryHex === "string" ? v.secondaryHex.slice(0, 24) : null,
      format: typeof v.format === "string" ? v.format.slice(0, 80) : "Vinyl LP",
      vaultTag: typeof v.vaultTag === "string" ? v.vaultTag.slice(0, 48) : null,
      artUrl:
        typeof v.artUrl === "string" &&
        ((v.artUrl.startsWith("/assets/") && !v.artUrl.includes("..")) ||
          /^https?:\/\//i.test(v.artUrl))
          ? normalizeWinterGiftArt(v.artUrl)
          : null,
      source: typeof v.source === "string" ? v.source.slice(0, 32) : "manual",
    };
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function generateShortId(length = 8): string {
  return crypto.randomBytes(Math.ceil(length * 0.75)).toString("base64url").slice(0, length);
}

const TABLE_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateTableCode(length = 6): string {
  for (let attempt = 0; attempt < 24; attempt++) {
    const bytes = crypto.randomBytes(length);
    let code = "";
    for (let i = 0; i < length; i++) {
      code += TABLE_CODE_ALPHABET[bytes[i] % TABLE_CODE_ALPHABET.length];
    }
    if (!liveRooms.has(code)) return code;
  }
  return `${generateShortId(6).toUpperCase().replace(/[^A-Z0-9]/g, "K")}XXXXXX`.slice(0, 6);
}

function findRoomRecord(rawId: string): RoomRecord | undefined {
  const trimmed = rawId.trim();
  if (!trimmed) return undefined;
  return liveRooms.get(trimmed) ?? liveRooms.get(trimmed.toUpperCase());
}

export function saveSnapshot(payload: Partial<ShareSnapshotPayload>): {
  id: string;
  snapshot: StoredSnapshot;
} {
  loadSnapshotsFromDisk();
  const tracks = sanitizeTrackList(payload.tracks);
  if (tracks.length === 0) {
    throw new Error("At least one shareable track is required to save a snapshot.");
  }

  const id = generateShortId(8);
  const banterMode: BanterMode =
    payload.banterMode === "three" || payload.banterMode === "chill"
      ? payload.banterMode
      : "every";

  const snapshot: StoredSnapshot = {
    id,
    createdAt: Date.now(),
    showName:
      typeof payload.showName === "string" && payload.showName.trim()
        ? payload.showName.trim().slice(0, 64)
        : "AIRROOM Live Mix",
    banterMode,
    tracks,
    hosts: sanitizeHostDuo(payload.hosts),
    settings: sanitizeStudioSettings(payload.settings),
    selectedPressings: sanitizeSelectedPressings(payload.selectedPressings),
    ...(typeof payload.jCardNote === "string" && payload.jCardNote.trim()
      ? { jCardNote: payload.jCardNote.trim().slice(0, 120) }
      : {}),
  };

  if (snapshotStore.size >= MAX_SNAPSHOTS) {
    const oldest = snapshotStore.keys().next().value;
    if (oldest) snapshotStore.delete(oldest);
  }
  snapshotStore.set(id, snapshot);
  persistSnapshotsToDisk();
  return { id, snapshot };
}

export function getSnapshot(id: string): StoredSnapshot | null {
  loadSnapshotsFromDisk();
  return snapshotStore.get(id.trim()) ?? null;
}

interface RoomClient {
  ws: WebSocket;
  participantId: string;
  label: string;
  courseTag: string | null;
  status: "focusing" | "paused" | "idle";
  joinedAt: number;
  role: "host" | "listener";
  isAlive: boolean;
}

interface RoomRecord {
  roomId: string;
  hostKey: string;
  state: LiveRoomState;
  clients: Set<RoomClient>;
  lastActivityAt: number;
}

const liveRooms = new Map<string, RoomRecord>();

function sanitizeParticipantLabel(raw: unknown, fallbackRole: "host" | "listener"): string {
  if (typeof raw !== "string") {
    return fallbackRole === "host" ? "Host" : "Student";
  }
  const cleaned = raw.trim().replace(/\s+/g, " ").slice(0, 24);
  return cleaned || (fallbackRole === "host" ? "Host" : "Student");
}

function sanitizeCourseTag(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(/\s+/g, " ").slice(0, 28);
  return cleaned || null;
}

function sanitizeParticipantStatus(raw: unknown): "focusing" | "paused" | "idle" {
  if (raw === "focusing" || raw === "paused" || raw === "idle") return raw;
  return "idle";
}

function computeRoomParticipants(record: RoomRecord): CoopParticipant[] {
  const seen = new Set<string>();
  const list: CoopParticipant[] = [];
  for (const client of record.clients) {
    if (seen.has(client.participantId)) continue;
    seen.add(client.participantId);
    list.push({
      participantId: client.participantId,
      label: client.label,
      courseTag: client.courseTag,
      role: client.role,
      status: client.status,
      joinedAt: client.joinedAt,
    });
    if (list.length >= 24) break;
  }
  list.sort((a, b) => {
    if (a.role !== b.role) return a.role === "host" ? -1 : 1;
    return a.joinedAt - b.joinedAt;
  });
  return list;
}

function sanitizeCoopTimer(raw: unknown): CoopTimerState | null {
  if (!raw || typeof raw !== "object") return null;
  const t = raw as Partial<CoopTimerState>;
  const phase =
    t.phase === "running" ||
    t.phase === "paused" ||
    t.phase === "completed" ||
    t.phase === "idle"
      ? t.phase
      : "idle";
  const durationMinutes =
    typeof t.durationMinutes === "number" && Number.isFinite(t.durationMinutes)
      ? Math.max(5, Math.min(180, Math.round(t.durationMinutes)))
      : 25;
  const remainingSec =
    typeof t.remainingSec === "number" && Number.isFinite(t.remainingSec)
      ? Math.max(0, Math.min(180 * 60, Math.round(t.remainingSec)))
      : durationMinutes * 60;
  const endsAtMs =
    phase === "running" && typeof t.endsAtMs === "number" && Number.isFinite(t.endsAtMs)
      ? Math.round(t.endsAtMs)
      : phase === "running"
        ? Date.now() + remainingSec * 1000
        : null;
  return {
    phase,
    durationMinutes,
    remainingSec,
    endsAtMs,
    courseTitle: sanitizeCourseTag(t.courseTitle),
    updatedAt: Date.now(),
  };
}

function sanitizeTurnsList(raw: unknown): BanterTurn[] {
  if (!Array.isArray(raw)) return [];
  const out: BanterTurn[] = [];
  for (const item of raw.slice(0, 12)) {
    if (!item || typeof item !== "object") continue;
    const row = item as Partial<BanterTurn>;
    if (typeof row.host !== "string" || typeof row.text !== "string") continue;
    out.push({
      host: row.host.slice(0, 48),
      slot: row.slot === "B" ? "B" : "A",
      text: row.text.slice(0, 400),
    });
  }
  return out;
}

function sanitizeRoomPhase(raw: unknown): PlaybackPhase {
  if (
    raw === "loading-break" ||
    raw === "playing-break" ||
    raw === "playing-track"
  ) {
    return raw;
  }
  return "idle";
}

function buildSanitizedRoomState(
  roomId: string,
  prev: LiveRoomState | null,
  patch: Partial<LiveRoomState>,
  listenerCount: number,
): LiveRoomState {
  const tracks =
    patch.tracks !== undefined ? sanitizeTrackList(patch.tracks) : prev?.tracks ?? [];
  const rawIdx =
    typeof patch.currentIndex === "number" && Number.isFinite(patch.currentIndex)
      ? Math.floor(patch.currentIndex)
      : prev?.currentIndex ?? 0;
  const clampedIdx =
    tracks.length > 0 ? Math.max(0, Math.min(tracks.length - 1, rawIdx)) : 0;

  return {
    roomId,
    showName:
      typeof patch.showName === "string" && patch.showName.trim()
        ? patch.showName.trim().slice(0, 64)
        : prev?.showName ?? "AIRROOM Live",
    banterMode:
      patch.banterMode === "three" || patch.banterMode === "chill" || patch.banterMode === "every"
        ? patch.banterMode
        : prev?.banterMode ?? "every",
    tracks,
    currentIndex: clampedIdx,
    phase: patch.phase !== undefined ? sanitizeRoomPhase(patch.phase) : prev?.phase ?? "idle",
    isPlaying:
      typeof patch.isPlaying === "boolean"
        ? patch.isPlaying
        : prev?.isPlaying ?? false,
    currentTime:
      typeof patch.currentTime === "number" && Number.isFinite(patch.currentTime)
        ? Math.max(0, patch.currentTime)
        : prev?.currentTime ?? 0,
    duration:
      typeof patch.duration === "number" && Number.isFinite(patch.duration)
        ? Math.max(0, patch.duration)
        : prev?.duration ?? 0,
    turns:
      patch.turns !== undefined ? sanitizeTurnsList(patch.turns) : prev?.turns ?? [],
    activeTurnIndex:
      typeof patch.activeTurnIndex === "number" && Number.isFinite(patch.activeTurnIndex)
        ? Math.max(-1, Math.floor(patch.activeTurnIndex))
        : prev?.activeTurnIndex ?? -1,
    hosts:
      patch.hosts !== undefined
        ? sanitizeHostDuo(patch.hosts)
        : prev?.hosts ?? sanitizeHostDuo(undefined),
    settings:
      patch.settings !== undefined
        ? sanitizeStudioSettings(patch.settings)
        : prev?.settings ?? sanitizeStudioSettings({}),
    selectedPressings:
      patch.selectedPressings !== undefined
        ? sanitizeSelectedPressings(patch.selectedPressings)
        : prev?.selectedPressings,
    statusLine:
      typeof patch.statusLine === "string"
        ? patch.statusLine.slice(0, 120)
        : prev?.statusLine,
    isPublic:
      typeof patch.isPublic === "boolean" ? patch.isPublic : prev?.isPublic ?? false,
    isServerManaged: prev?.isServerManaged ?? Boolean(patch.isServerManaged),
    vibeTag:
      typeof patch.vibeTag === "string" && patch.vibeTag.trim()
        ? patch.vibeTag.trim().slice(0, 64)
        : prev?.vibeTag,
    trackStartedAt:
      typeof patch.trackStartedAt === "number" && Number.isFinite(patch.trackStartedAt)
        ? patch.trackStartedAt
        : prev?.trackStartedAt,
    coopTimer:
      patch.coopTimer !== undefined
        ? sanitizeCoopTimer(patch.coopTimer)
        : prev?.coopTimer ?? null,
    participants: patch.participants ?? prev?.participants ?? [],
    listenerCount,
    updatedAt: Date.now(),
  };
}

let commonsInitPromise: Promise<RoomRecord | null> | null = null;
let commonsCycleTimer: ReturnType<typeof setTimeout> | null = null;
let commonsCycleActive = false;

function stopCommonsBroadcastLoop(): void {
  commonsCycleActive = false;
  if (commonsCycleTimer) {
    clearTimeout(commonsCycleTimer);
    commonsCycleTimer = null;
  }
  const commons = liveRooms.get(PUBLIC_COMMONS_ROOM_ID);
  if (commons && commons.clients.size === 0) {
    commons.state = {
      ...commons.state,
      phase: "idle",
      isPlaying: false,
      activeTurnIndex: -1,
      listenerCount: 0,
      updatedAt: Date.now(),
    };
  }
}

async function runCommonsBroadcastStep(isInitialJoin = false): Promise<void> {
  const commons = liveRooms.get(PUBLIC_COMMONS_ROOM_ID);
  if (!commons || commons.clients.size === 0 || commons.state.tracks.length === 0) {
    stopCommonsBroadcastLoop();
    return;
  }

  commonsCycleActive = true;
  const tracks = commons.state.tracks;
  const prevIdx = (commons.state.currentIndex - 1 + tracks.length) % tracks.length;
  const nextTrack = tracks[commons.state.currentIndex] ?? tracks[0];
  const prevTrack = isInitialJoin ? null : tracks[prevIdx] ?? null;
  const upcomingTrack = tracks[(commons.state.currentIndex + 1) % tracks.length] ?? null;
  const activeCount = commons.clients.size;

  let turns = commons.state.turns;
  try {
    const script = await generateBanterScript(prevTrack, nextTrack, false, {
      kind: isInitialJoin ? "intro" : "break",
      showName: commons.state.showName,
      trackCount: tracks.length,
      trackIndex: commons.state.currentIndex,
      upcomingTrack,
      hosts: commons.state.hosts,
      hostFormat: commons.state.settings.hostFormat,
      banterLength: "short",
      customVibe: "Studying students 18-26 in the shared campus listening booth",
      stationFrequency: commons.state.settings.stationFrequency,
      stationTagline: commons.state.settings.stationTagline,
      listenerCount: activeCount,
      isPublicBooth: true,
    });
    if (script.turns.length > 0) {
      turns = script.turns;
    }
  } catch {
    // Keep previous turns if generator momentarily errors
  }

  // Re-check clients after async generation
  if (commons.clients.size === 0) {
    stopCommonsBroadcastLoop();
    return;
  }

  const liveCountAfterGen = commons.clients.size;
  const countLabel =
    liveCountAfterGen === 1
      ? "Today we have 1 listener tuned into the Public Booth"
      : `Today we have ${liveCountAfterGen} listeners tuned into the Public Booth`;

  commons.lastActivityAt = Date.now();
  commons.state = {
    ...commons.state,
    phase: "playing-break",
    isPlaying: true,
    turns,
    activeTurnIndex: turns.length > 0 ? 0 : -1,
    statusLine: countLabel,
    listenerCount: liveCountAfterGen,
    updatedAt: Date.now(),
  };
  broadcastRoomState(commons);

  if (commonsCycleTimer) clearTimeout(commonsCycleTimer);
  commonsCycleTimer = setTimeout(() => {
    const room = liveRooms.get(PUBLIC_COMMONS_ROOM_ID);
    if (!room || room.clients.size === 0) {
      stopCommonsBroadcastLoop();
      return;
    }
    const now = Date.now();
    const count = room.clients.size;
    const activeTrack = room.state.tracks[room.state.currentIndex] ?? room.state.tracks[0];
    const trackDurationSec = activeTrack?.youtubeId
      ? activeTrack.durationSec && activeTrack.durationSec > 45
        ? activeTrack.durationSec
        : FALLBACK_FULL_SONG_SEC
      : FALLBACK_PREVIEW_SEC;
    room.lastActivityAt = now;
    room.state = {
      ...room.state,
      phase: "playing-track",
      isPlaying: true,
      currentTime: 0,
      duration: trackDurationSec,
      trackStartedAt: now,
      activeTurnIndex: -1,
      statusLine:
        count === 1
          ? "Today we have 1 listener in the Public Booth"
          : `Today we have ${count} listeners in the Public Booth`,
      listenerCount: count,
      updatedAt: now,
    };
    broadcastRoomState(room);

    commonsCycleTimer = setTimeout(() => {
      const nextRoom = liveRooms.get(PUBLIC_COMMONS_ROOM_ID);
      if (!nextRoom || nextRoom.clients.size === 0 || nextRoom.state.tracks.length === 0) {
        stopCommonsBroadcastLoop();
        return;
      }
      nextRoom.state = {
        ...nextRoom.state,
        currentIndex: (nextRoom.state.currentIndex + 1) % nextRoom.state.tracks.length,
        updatedAt: Date.now(),
      };
      void runCommonsBroadcastStep(false);
    }, trackDurationSec * 1000 + 2500);
    commonsCycleTimer.unref?.();
  }, COMMONS_BREAK_MS);
  commonsCycleTimer.unref?.();
}

export async function ensureCampusPublicBoothReady(): Promise<RoomRecord | null> {
  const existing = liveRooms.get(PUBLIC_COMMONS_ROOM_ID);
  if (existing && existing.state.tracks.length > 0) {
    return existing;
  }
  if (commonsInitPromise) {
    return commonsInitPromise;
  }

  commonsInitPromise = (async () => {
    try {
      const playlist = await lookupPlaylist(COMMONS_SEED_QUERY);
      const baseTracks = sanitizeTrackList(playlist.tracks).filter(
        (t) => Boolean(t.preview || t.youtubeId),
      );
      if (baseTracks.length === 0) {
        return null;
      }
      const playableTracks = await enrichTracksWithYoutube(baseTracks, baseTracks.length);

      const hosts = sanitizeHostDuo(undefined);
      const settings = sanitizeStudioSettings({
        hostFormat: "duo",
        banterLength: "short",
        stationFrequency: "99.3 FM",
        stationTagline: "Campus Study Commons · Ages 18-26",
        customVibePrompt: "Late-night campus study sprint, warm synth & indie focus tracks",
        youtubeFullSongs: true,
      });

      let initialTurns: BanterTurn[] = [
        {
          host: hosts[0].name,
          slot: "A",
          text: "Welcome to AIRROOM Campus Commons — pull up a chair and lock in for this study block.",
        },
        {
          host: hosts[1].name,
          slot: "B",
          text: `First up on deck is "${playableTracks[0].title}" by ${playableTracks[0].artist}. Headphones on, tabs cleared, let's work.`,
        },
      ];
      try {
        const script = await generateBanterScript(null, playableTracks[0], false, {
          kind: "intro",
          showName: "AIRROOM Campus Commons",
          trackCount: playableTracks.length,
          trackIndex: 0,
          upcomingTrack: playableTracks[1] ?? null,
          hosts,
          hostFormat: "duo",
          banterLength: "short",
          customVibe: "Studying students 18-26 in the shared campus listening booth",
          stationFrequency: settings.stationFrequency,
          stationTagline: settings.stationTagline,
          listenerCount: 0,
          isPublicBooth: true,
        });
        if (script.turns.length > 0) {
          initialTurns = script.turns;
        }
      } catch {
        // Keep clean fallback intro
      }

      const state = buildSanitizedRoomState(
        PUBLIC_COMMONS_ROOM_ID,
        null,
        {
          showName: "AIRROOM Campus Commons",
          banterMode: "every",
          tracks: playableTracks,
          currentIndex: 0,
          phase: "idle",
          isPlaying: false,
          turns: initialTurns,
          activeTurnIndex: -1,
          hosts,
          settings,
          isPublic: true,
          isServerManaged: true,
          vibeTag: "Campus Study Commons · Ages 18–26",
          statusLine: "Open study booth · Join to tune in together",
        },
        0,
      );

      const record: RoomRecord = {
        roomId: PUBLIC_COMMONS_ROOM_ID,
        hostKey: generateShortId(24),
        state,
        clients: new Set(),
        lastActivityAt: Date.now(),
      };
      liveRooms.set(PUBLIC_COMMONS_ROOM_ID, record);
      return record;
    } catch {
      return null;
    } finally {
      commonsInitPromise = null;
    }
  })();

  return commonsInitPromise;
}

export function createLiveRoom(
  initialPatch: Partial<LiveRoomState>,
): { roomId: string; hostKey: string; state: LiveRoomState } {
  const roomId = generateTableCode(6);
  const hostKey = generateShortId(18);
  const state = buildSanitizedRoomState(
    roomId,
    null,
    { ...initialPatch, isPublic: false, isServerManaged: false },
    0,
  );

  liveRooms.set(roomId, {
    roomId,
    hostKey,
    state,
    clients: new Set(),
    lastActivityAt: Date.now(),
  });

  return { roomId, hostKey, state };
}

export function getLiveRoomState(roomId: string): LiveRoomState | null {
  const record = findRoomRecord(roomId);
  if (!record) return null;
  return {
    ...record.state,
    participants: computeRoomParticipants(record),
    listenerCount: record.clients.size,
  };
}

export function listPublicRooms(): PublicRoomSummary[] {
  const rooms: PublicRoomSummary[] = [];
  for (const room of liveRooms.values()) {
    if (!room.state.isPublic || room.state.tracks.length === 0) continue;
    // Only list student-hosted public rooms that currently have an active client or were very recently created
    if (!room.state.isServerManaged && room.clients.size === 0 && Date.now() - room.lastActivityAt > 30_000) {
      continue;
    }
    const currentTrack = room.state.tracks[room.state.currentIndex] ?? room.state.tracks[0] ?? null;
    rooms.push({
      roomId: room.roomId,
      showName: room.state.showName,
      hostLabel:
        room.state.settings.hostFormat === "solo"
          ? room.state.hosts[0].name
          : `${room.state.hosts[0].name} & ${room.state.hosts[1].name}`,
      currentTrack: currentTrack
        ? {
            title: currentTrack.title,
            artist: currentTrack.artist,
            art: currentTrack.art,
          }
        : null,
      listenerCount: room.clients.size,
      isServerManaged: Boolean(room.state.isServerManaged),
      vibeTag: room.state.vibeTag,
      updatedAt: room.state.updatedAt,
    });
  }

  rooms.sort((a, b) => {
    if (a.isServerManaged !== b.isServerManaged) {
      return a.isServerManaged ? -1 : 1;
    }
    if (b.listenerCount !== a.listenerCount) {
      return b.listenerCount - a.listenerCount;
    }
    return b.updatedAt - a.updatedAt;
  });

  return rooms;
}

function broadcastRoomState(record: RoomRecord, excludeSocket?: WebSocket): void {
  const payload = JSON.stringify({
    type: "room:state",
    state: record.state,
  });
  for (const client of record.clients) {
    if (excludeSocket && client.ws === excludeSocket) continue;
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

export function attachLiveRoomWebSocketServer(server: http.Server): WebSocketServer {
  const wss = new WebSocketServer({ server, path: "/ws/room" });

  const heartbeatTimer = setInterval(() => {
    const now = Date.now();
    for (const [id, room] of liveRooms.entries()) {
      for (const client of room.clients) {
        if (!client.isAlive) {
          room.clients.delete(client);
          try {
            client.ws.terminate();
          } catch {
            // Ignore
          }
          continue;
        }
        client.isAlive = false;
        try {
          client.ws.ping();
        } catch {
          room.clients.delete(client);
        }
      }
      if (id === PUBLIC_COMMONS_ROOM_ID) {
        if (room.clients.size === 0 && commonsCycleActive) {
          stopCommonsBroadcastLoop();
        }
        continue;
      }
      if (room.clients.size === 0 && now - room.lastActivityAt > ROOM_IDLE_TTL_MS) {
        liveRooms.delete(id);
      }
    }
  }, 25_000);
  heartbeatTimer.unref?.();

  wss.on("close", () => {
    clearInterval(heartbeatTimer);
    stopCommonsBroadcastLoop();
  });

  wss.on("connection", (ws: WebSocket) => {
    let joinedRoom: RoomRecord | null = null;
    let joinedClient: RoomClient | null = null;

    const handleLeave = () => {
      if (joinedRoom && joinedClient) {
        joinedRoom.clients.delete(joinedClient);
        const remainingCount = Math.max(0, joinedRoom.clients.size);
        joinedRoom.state = {
          ...joinedRoom.state,
          participants: computeRoomParticipants(joinedRoom),
          listenerCount: remainingCount,
          updatedAt: Date.now(),
        };
        if (joinedRoom.roomId === PUBLIC_COMMONS_ROOM_ID && remainingCount === 0) {
          stopCommonsBroadcastLoop();
        } else {
          broadcastRoomState(joinedRoom);
        }
      }
      joinedRoom = null;
      joinedClient = null;
    };

    ws.on("message", async (rawData) => {
      let msg: Record<string, unknown> | null = null;
      try {
        const text = typeof rawData === "string" ? rawData : rawData.toString("utf8");
        msg = JSON.parse(text) as Record<string, unknown>;
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== "string") return;

      if (msg.type === "room:join") {
        const roomId = typeof msg.roomId === "string" ? msg.roomId.trim() : "";
        let record = findRoomRecord(roomId);
        if (!record && roomId === PUBLIC_COMMONS_ROOM_ID) {
          record = (await ensureCampusPublicBoothReady()) ?? undefined;
        }
        if (!record) {
          ws.send(
            JSON.stringify({
              type: "room:error",
              message: "This Co-Op study table has ended or was not found.",
            }),
          );
          return;
        }

        if (joinedRoom) {
          handleLeave();
        }

        const requestedRole = msg.role === "host" ? "host" : "listener";
        const hostKey = typeof msg.hostKey === "string" ? msg.hostKey : "";
        const verifiedRole: "host" | "listener" =
          requestedRole === "host" && hostKey === record.hostKey
            ? "host"
            : "listener";

        const client: RoomClient = {
          ws,
          participantId:
            typeof msg.participantId === "string" && msg.participantId.trim()
              ? msg.participantId.trim().slice(0, 48)
              : generateShortId(8),
          label: sanitizeParticipantLabel(msg.label, verifiedRole),
          courseTag: sanitizeCourseTag(msg.courseTag),
          status: sanitizeParticipantStatus(msg.status),
          joinedAt: Date.now(),
          role: verifiedRole,
          isAlive: true,
        };
        record.clients.add(client);
        record.lastActivityAt = Date.now();
        const nextCount = record.clients.size;
        record.state = {
          ...record.state,
          participants: computeRoomParticipants(record),
          listenerCount: nextCount,
          ...(record.roomId === PUBLIC_COMMONS_ROOM_ID
            ? {
                statusLine:
                  nextCount === 1
                    ? "Today we have 1 listener tuned into Campus Commons"
                    : `Today we have ${nextCount} listeners tuned into Campus Commons`,
              }
            : {}),
          updatedAt: Date.now(),
        };

        joinedRoom = record;
        joinedClient = client;

        // Send full snapshot directly to joining client and broadcast updated count to peers
        ws.send(JSON.stringify({ type: "room:state", state: record.state }));
        broadcastRoomState(record, ws);

        if (record.roomId === PUBLIC_COMMONS_ROOM_ID && !commonsCycleActive) {
          void runCommonsBroadcastStep(true);
        }
        return;
      }

      if (msg.type === "room:presence-update") {
        if (!joinedRoom || !joinedClient) return;
        if (msg.label !== undefined) {
          joinedClient.label = sanitizeParticipantLabel(msg.label, joinedClient.role);
        }
        if (msg.courseTag !== undefined) {
          joinedClient.courseTag = sanitizeCourseTag(msg.courseTag);
        }
        if (msg.status !== undefined) {
          joinedClient.status = sanitizeParticipantStatus(msg.status);
        }
        joinedRoom.lastActivityAt = Date.now();
        joinedRoom.state = {
          ...joinedRoom.state,
          participants: computeRoomParticipants(joinedRoom),
          listenerCount: joinedRoom.clients.size,
          updatedAt: Date.now(),
        };
        broadcastRoomState(joinedRoom);
        return;
      }

      if (msg.type === "room:coop-timer") {
        const roomId = typeof msg.roomId === "string" ? msg.roomId.trim() : "";
        const hostKey = typeof msg.hostKey === "string" ? msg.hostKey : "";
        const record = findRoomRecord(roomId);
        if (!record || hostKey !== record.hostKey) {
          return;
        }
        record.lastActivityAt = Date.now();
        record.state = {
          ...record.state,
          coopTimer: sanitizeCoopTimer(msg.coopTimer),
          participants: computeRoomParticipants(record),
          listenerCount: record.clients.size,
          updatedAt: Date.now(),
        };
        broadcastRoomState(record, ws);
        return;
      }

      if (msg.type === "room:host-update") {
        const roomId = typeof msg.roomId === "string" ? msg.roomId.trim() : "";
        const hostKey = typeof msg.hostKey === "string" ? msg.hostKey : "";
        const record = findRoomRecord(roomId);
        if (!record || hostKey !== record.hostKey) {
          ws.send(
            JSON.stringify({
              type: "room:error",
              message: "Unauthorized host update.",
            }),
          );
          return;
        }
        const rawPatch =
          msg.patch && typeof msg.patch === "object"
            ? (msg.patch as Partial<LiveRoomState>)
            : msg.state && typeof msg.state === "object"
              ? (msg.state as Partial<LiveRoomState>)
              : {};
        record.lastActivityAt = Date.now();
        record.state = buildSanitizedRoomState(
          record.roomId,
          record.state,
          { ...rawPatch, participants: computeRoomParticipants(record) },
          record.clients.size,
        );
        broadcastRoomState(record, ws);
        return;
      }

      if (msg.type === "room:host-end") {
        const roomId = typeof msg.roomId === "string" ? msg.roomId.trim() : "";
        const hostKey = typeof msg.hostKey === "string" ? msg.hostKey : "";
        const record = findRoomRecord(roomId);
        if (!record || hostKey !== record.hostKey || record.state.isServerManaged) {
          return;
        }
        const endedPayload = JSON.stringify({
          type: "room:error",
          message: "The host wrapped this Co-Op study table.",
        });
        for (const client of record.clients) {
          if (client.ws !== ws && client.ws.readyState === WebSocket.OPEN) {
            client.ws.send(endedPayload);
          }
        }
        liveRooms.delete(record.roomId);
        return;
      }

      if (msg.type === "room:request-song") {
        if (!joinedRoom) return;
        const sanitized = sanitizeTrackList([msg.track])[0];
        if (!sanitized) return;

        let enrichedTrack: Track = sanitized;
        if (!enrichedTrack.youtubeId) {
          try {
            const yt = await lookupYoutubeMatch(sanitized.title, sanitized.artist);
            if (yt.videoId) {
              enrichedTrack = {
                ...sanitized,
                youtubeId: yt.videoId,
                youtubeCandidates: yt.candidates,
                durationSec: yt.durationSec ?? sanitized.durationSec ?? null,
                matched: true,
              };
            }
          } catch {
            // Keep preview fallback if YouTube lookup fails
          }
        }

        if (!joinedRoom) return;
        const prevTracks = joinedRoom.state.tracks;
        const insertIndex = Math.min(
          prevTracks.length,
          Math.max(0, joinedRoom.state.currentIndex + 1),
        );
        const nextTracks = [...prevTracks];
        nextTracks.splice(insertIndex, 0, enrichedTrack);
        const trimmedTracks = nextTracks.slice(0, 50);

        joinedRoom.lastActivityAt = Date.now();
        joinedRoom.state = {
          ...joinedRoom.state,
          tracks: trimmedTracks,
          statusLine: `Requested next: "${enrichedTrack.title}" by ${enrichedTrack.artist}`,
          listenerCount: joinedRoom.clients.size,
          updatedAt: Date.now(),
        };
        broadcastRoomState(joinedRoom);
        return;
      }
    });

    ws.on("pong", () => {
      if (joinedClient) {
        joinedClient.isAlive = true;
      }
    });

    ws.on("close", handleLeave);
    ws.on("error", handleLeave);
  });

  return wss;
}
