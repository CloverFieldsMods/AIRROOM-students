import { GoogleGenAI } from "@google/genai";
import express from "express";
import type { Express, Request, Response } from "express";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fetchAllowlistedPreviewAudio } from "./audioProxy.ts";
import { lookupDiscArtMetadata } from "./discogs.ts";
import { lookupPlaylist, lookupTrack, searchTracksCatalog } from "./itunes.ts";
import {
  generateAutoDjTrackQueries,
  generateBanterScript,
  generateWeeklyWrappedInsights,
  prewarmTrackDossiers,
} from "./llm.ts";
import { curateOrbCrate } from "./orbCurate.ts";
import {
  fetchAlbumEditionDetails,
  fetchRecordStoreArtistAlbums,
  generateDailyRecordStore,
  searchRecordStoreAlbums,
  searchRecordStoreArtists,
} from "./recordStore.ts";
import {
  attachLiveRoomWebSocketServer,
  createLiveRoom,
  ensureCampusPublicBoothReady,
  getLiveRoomState,
  getSnapshot,
  listPublicRooms,
  PUBLIC_COMMONS_ROOM_ID,
  saveSnapshot,
} from "./rooms.ts";
import { synthesizeBanterAudio } from "./tts.ts";
import { enrichTracksWithYoutube, lookupYoutubeMatch } from "./youtube.ts";
import { sanitizeHostDuo } from "../src/lib/hosts.ts";
import {
  AccountVaultError,
  batchReorderAccountCollectedAlbums,
  claimAccountStreakMilestone,
  deleteAccountStation,
  enrichAccountCollectedAlbumMeta,
  getAccountHydration,
  grantAccountPromoCoins,
  isGitHubVaultConfigured,
  loginStudentAccount,
  markAccountStarterPlaylistPicked,
  purchaseAccountAlbum,
  purchaseAccountShopItem,
  purchaseAccountSingleTrack,
  recordAccountDailyStoreRefresh,
  recordAccountStudyCompletion,
  registerStudentAccount,
  saveAccountStation,
  stampAccountAlbumMilestone,
  syncAccountStarterAlbums,
  unlockAccountAlbumPressingTier,
  updateAccountCollectedAlbum,
  updateAccountCourses,
  updateAccountSettings,
  updateAccountTasteProfile,
  verifySessionToken,
} from "./githubAccounts.ts";
import type {
  AlbumPressingSpec,
  BanterLength,
  BreakKind,
  BreakResponse,
  ClockWeatherContext,
  CollectedAlbum,
  HostDuo,
  HostFormat,
  HostPersona,
  LiveRoomState,
  RecordStoreOffer,
  SavedStation,
  ShareSnapshotPayload,
  ShopItemId,
  SleeveMilestoneStamp,
  StudentCourse,
  StudentTasteProfile,
  StudioSettings,
  StudyBreakContext,
  Track,
  TransitionBridgeContext,
  VinylPressingTier,
  WeeklyWrappedSummary,
} from "../src/types.ts";

export interface PopStudioServerOptions {
  port?: number;
  host?: string;
  distDir: string;
  enableViteDev?: boolean;
}

export interface PopStudioServerHandle {
  app: Express;
  server: http.Server;
  port: number;
  close: () => Promise<void>;
}

function getSafeRemoteApiBase(): string | null {
  const raw = process.env.POP_STUDIO_API_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    const isLocal =
      parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    if (parsed.protocol === "https:" || (parsed.protocol === "http:" && isLocal)) {
      return parsed.origin;
    }
    return null;
  } catch {
    return null;
  }
}

const DEFAULT_WINDOWS_EXE_URL =
  "https://github.com/CloverFieldsMods/POP-Studio-EXE/releases/download/POP/POP.Studio.exe";

function getSafeWindowsExeUrl(): string {
  const raw =
    process.env.WINDOWS_EXE_URL?.trim() ||
    process.env.VITE_WINDOWS_EXE_URL?.trim() ||
    DEFAULT_WINDOWS_EXE_URL;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return DEFAULT_WINDOWS_EXE_URL;
  } catch {
    return DEFAULT_WINDOWS_EXE_URL;
  }
}

function findReleaseExe(releaseDir: string): {
  filename: string;
  fullPath: string;
  sizeBytes: number;
} | null {
  if (!fs.existsSync(releaseDir)) return null;
  let entries: string[];
  try {
    entries = fs.readdirSync(releaseDir);
  } catch {
    return null;
  }
  const exeFiles = entries.filter((name) => /^[A-Za-z0-9._-]+\.exe$/i.test(name));
  if (exeFiles.length === 0) return null;

  exeFiles.sort((a, b) => {
    const rank = (name: string) =>
      /setup\.exe$/i.test(name) ? 0 : /portable\.exe$/i.test(name) ? 1 : 2;
    return rank(a) - rank(b) || a.localeCompare(b);
  });

  const chosen = exeFiles[0];
  const fullPath = path.join(releaseDir, chosen);
  try {
    const stat = fs.statSync(fullPath);
    if (!stat.isFile()) return null;
    return { filename: chosen, fullPath, sizeBytes: stat.size };
  } catch {
    return null;
  }
}

async function proxyJsonPost(
  remoteOrigin: string,
  routePath: string,
  body: unknown,
): Promise<{ status: number; data: unknown }> {
  const res = await fetch(`${remoteOrigin}${routePath}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  return { status: res.status, data };
}

export async function createPopStudioServer(
  options: PopStudioServerOptions,
): Promise<PopStudioServerHandle> {
  const {
    port = 3000,
    host = "0.0.0.0",
    distDir,
    enableViteDev = false,
  } = options;

  const breakCache = new Map<string, BreakResponse>();
  const app = express();
  app.use(express.json({ limit: "10mb" }));

  // Allow Capacitor Android WebView (https://localhost / capacitor://localhost)
  // and web embeds to talk to a hosted AIRROOM API backend.
  app.use("/api", (req: Request, res: Response, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
    } else {
      res.setHeader("Access-Control-Allow-Origin", "*");
    }
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  app.post("/api/playlist", async (req: Request, res: Response) => {
    try {
      const body = req.body as { text?: unknown };
      const text = typeof body?.text === "string" ? body.text : "";

      if (!text.trim()) {
        res.status(400).json({ error: "Please provide at least one song." });
        return;
      }

      const remoteOrigin = getSafeRemoteApiBase();
      if (remoteOrigin && !process.env.GEMINI_API_KEY) {
        const proxied = await proxyJsonPost(remoteOrigin, "/api/playlist", { text });
        res.status(proxied.status).json(proxied.data);
        return;
      }

      const playlist = await lookupPlaylist(text);
      res.json(playlist);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to look up playlist.";
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/youtube-match", async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        title?: unknown;
        artist?: unknown;
        excludeIds?: unknown;
        fallback?: unknown;
      };
      const title = typeof body?.title === "string" ? body.title.trim().slice(0, 140) : "";
      const artist = typeof body?.artist === "string" ? body.artist.trim().slice(0, 140) : "";
      const excludeIds = Array.isArray(body?.excludeIds)
        ? body.excludeIds
            .filter((id): id is string => typeof id === "string" && /^[A-Za-z0-9_-]{11}$/.test(id))
            .slice(0, 24)
        : undefined;
      const fallback = Boolean(body?.fallback);

      if (!title && !artist) {
        res.status(400).json({ error: "Track title or artist is required." });
        return;
      }

      const remoteOrigin = getSafeRemoteApiBase();
      if (remoteOrigin && !process.env.GEMINI_API_KEY) {
        const proxied = await proxyJsonPost(remoteOrigin, "/api/youtube-match", {
          title,
          artist,
          excludeIds,
          fallback,
        });
        res.status(proxied.status).json(proxied.data);
        return;
      }

      const result = await lookupYoutubeMatch(title, artist, {
        excludeIds,
        fallback,
      });
      res.json(result);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to match YouTube track.";
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/search-songs", async (req: Request, res: Response) => {
    try {
      const body = req.body as { query?: unknown; limit?: unknown };
      const query =
        typeof body?.query === "string" ? body.query.trim().slice(0, 140) : "";
      const limit =
        typeof body?.limit === "number" && Number.isFinite(body.limit)
          ? Math.max(1, Math.min(12, Math.floor(body.limit)))
          : 6;

      if (!query) {
        res.json({ tracks: [] });
        return;
      }

      const remoteOrigin = getSafeRemoteApiBase();
      if (remoteOrigin && !process.env.GEMINI_API_KEY) {
        const proxied = await proxyJsonPost(remoteOrigin, "/api/search-songs", {
          query,
          limit,
        });
        res.status(proxied.status).json(proxied.data);
        return;
      }

      const tracks = await searchTracksCatalog(query, limit);
      res.json({ tracks });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Song search failed.";
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/autodj", async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        recentTracks?: Array<{
          title?: unknown;
          artist?: unknown;
          genre?: unknown;
          year?: unknown;
        }>;
        stationName?: unknown;
        customVibe?: unknown;
        count?: unknown;
      };

      const rawRecent = Array.isArray(body?.recentTracks) ? body.recentTracks : [];
      const recentTracks = rawRecent
        .slice(-20)
        .map((item) => ({
          title: typeof item?.title === "string" ? item.title.trim().slice(0, 120) : "",
          artist:
            typeof item?.artist === "string" ? item.artist.trim().slice(0, 120) : "",
          genre: typeof item?.genre === "string" ? item.genre.trim().slice(0, 60) : "",
          year: typeof item?.year === "string" ? item.year.trim().slice(0, 12) : "",
        }))
        .filter((item) => Boolean(item.title));

      if (recentTracks.length === 0) {
        res.status(400).json({ error: "At least one track is required for Auto-DJ." });
        return;
      }

      const stationName =
        typeof body?.stationName === "string"
          ? body.stationName.trim().slice(0, 80)
          : undefined;
      const customVibe =
        typeof body?.customVibe === "string"
          ? body.customVibe.trim().slice(0, 160)
          : undefined;
      const count =
        typeof body?.count === "number" && Number.isFinite(body.count)
          ? Math.max(2, Math.min(6, Math.floor(body.count)))
          : 4;

      const remoteOrigin = getSafeRemoteApiBase();
      if (remoteOrigin && !process.env.GEMINI_API_KEY) {
        const proxied = await proxyJsonPost(remoteOrigin, "/api/autodj", {
          recentTracks,
          stationName,
          customVibe,
          count,
        });
        res.status(proxied.status).json(proxied.data);
        return;
      }

      const queries = await generateAutoDjTrackQueries({
        recentTracks,
        stationName,
        customVibe,
        count,
      });

      const resolved = await Promise.all(
        queries.map((q, idx) => lookupTrack(q, idx)),
      );

      const seenKeys = new Set(
        recentTracks.map(
          (t) => `${t.title.toLowerCase()}::${t.artist.toLowerCase()}`,
        ),
      );
      const uniqueTracks: Track[] = [];
      for (const track of resolved) {
        const key = `${track.title.toLowerCase()}::${track.artist.toLowerCase()}`;
        if (!track.matched && !track.preview) continue;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        uniqueTracks.push({
          ...track,
          id: `autodj-${Date.now()}-${uniqueTracks.length}-${Math.random().toString(36).slice(2, 6)}`,
        });
      }

      const enriched = await enrichTracksWithYoutube(uniqueTracks, uniqueTracks.length);
      res.json({ tracks: enriched });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Auto-DJ lookup failed.";
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/orb-curate", async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        favoriteSongs?: unknown;
        mood?: unknown;
        mixFlavor?: unknown;
        tempoEnergy?: unknown;
        artistDiscovery?: unknown;
        count?: unknown;
        stationName?: unknown;
        excludeTitles?: unknown;
        matchPillars?: unknown;
      };

      const favoriteSongs = Array.isArray(body?.favoriteSongs)
        ? body.favoriteSongs
            .filter((item): item is string => typeof item === "string")
            .map((item) => item.trim().slice(0, 120))
            .filter(Boolean)
            .slice(0, 5)
        : [];
      const mood =
        typeof body?.mood === "string" ? body.mood.trim().slice(0, 140) : "";
      const mixFlavor =
        typeof body?.mixFlavor === "string"
          ? body.mixFlavor.trim().slice(0, 120)
          : undefined;
      const tempoEnergy =
        body?.tempoEnergy === "slow" ||
        body?.tempoEnergy === "mid" ||
        body?.tempoEnergy === "upbeat" ||
        body?.tempoEnergy === "high" ||
        body?.tempoEnergy === "match"
          ? body.tempoEnergy
          : undefined;
      const artistDiscovery =
        body?.artistDiscovery === "close" ||
        body?.artistDiscovery === "balanced" ||
        body?.artistDiscovery === "discover"
          ? body.artistDiscovery
          : undefined;
      const count =
        typeof body?.count === "number" && Number.isFinite(body.count)
          ? Math.max(3, Math.min(25, Math.floor(body.count)))
          : 8;
      const stationName =
        typeof body?.stationName === "string"
          ? body.stationName.trim().slice(0, 80)
          : undefined;
      const excludeTitles = Array.isArray(body?.excludeTitles)
        ? body.excludeTitles
            .filter((item): item is string => typeof item === "string")
            .map((item) => item.trim().slice(0, 140))
            .filter(Boolean)
            .slice(0, 40)
        : [];
      const matchPillars = Array.isArray(body?.matchPillars)
        ? body.matchPillars.filter(
            (p): p is "age" | "artist" | "genre" | "sound" | "tempo" =>
              p === "age" ||
              p === "artist" ||
              p === "genre" ||
              p === "sound" ||
              p === "tempo",
          )
        : undefined;

      const remoteOrigin = getSafeRemoteApiBase();
      if (remoteOrigin && !process.env.GEMINI_API_KEY) {
        const proxied = await proxyJsonPost(remoteOrigin, "/api/orb-curate", {
          favoriteSongs,
          mood,
          mixFlavor,
          tempoEnergy,
          artistDiscovery,
          count,
          stationName,
          excludeTitles,
          matchPillars,
        });
        res.status(proxied.status).json(proxied.data);
        return;
      }

      const result = await curateOrbCrate({
        favoriteSongs,
        mood,
        mixFlavor,
        tempoEnergy,
        artistDiscovery,
        count,
        stationName,
        excludeTitles,
        matchPillars,
      });
      res.json(result);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Orb curation failed.";
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/break", async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        prev?: Track | null;
        next?: Track | null;
        upcomingTrack?: Track | null;
        recentBreaks?: unknown;
        deepDive?: boolean;
        kind?: BreakKind;
        showName?: string;
        trackCount?: number;
        trackIndex?: number;
        hosts?: HostDuo;
        hostFormat?: HostFormat;
        banterLength?: BanterLength;
        customVibe?: string;
        stationFrequency?: string;
        stationTagline?: string;
        nonce?: string;
        broadcastSeed?: string;
        earlierTracks?: unknown;
        bridgeContext?: unknown;
      };
      const prev = body?.prev ?? null;
      const next = body?.next ?? null;
      const upcomingTrack =
        body?.upcomingTrack && typeof body.upcomingTrack.title === "string"
          ? body.upcomingTrack
          : null;
      const recentBreaks = Array.isArray(body?.recentBreaks)
        ? body.recentBreaks
            .filter((item): item is string => typeof item === "string")
            .map((item) => item.trim().slice(0, 320))
            .filter(Boolean)
            .slice(-6)
        : [];
      const earlierTracks = Array.isArray(body?.earlierTracks)
        ? body.earlierTracks
            .filter(
              (item): item is { title: string; artist?: string } =>
                Boolean(item) &&
                typeof item === "object" &&
                typeof (item as { title?: unknown }).title === "string",
            )
            .map((item) => ({
              title: item.title.trim().slice(0, 100),
              artist:
                typeof item.artist === "string"
                  ? item.artist.trim().slice(0, 100)
                  : "",
            }))
            .filter((item) => item.title.length > 0)
            .slice(-5)
        : [];
      const deepDive = Boolean(body?.deepDive);
      const hosts = sanitizeHostDuo(body?.hosts);
      const hostFormat: HostFormat =
        body?.hostFormat === "solo" ? "solo" : "duo";
      const banterLength: BanterLength =
        body?.banterLength === "short" || body?.banterLength === "deep"
          ? body.banterLength
          : "balanced";
      const customVibe =
        typeof body?.customVibe === "string"
          ? body.customVibe.trim().slice(0, 160)
          : undefined;
      const stationFrequency =
        typeof body?.stationFrequency === "string"
          ? body.stationFrequency.trim().slice(0, 16)
          : undefined;
      const stationTagline =
        typeof body?.stationTagline === "string"
          ? body.stationTagline.trim().slice(0, 64)
          : undefined;
      const nonce =
        typeof body?.nonce === "string" && body.nonce.trim()
          ? body.nonce.trim().slice(0, 48)
          : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const broadcastSeed =
        typeof body?.broadcastSeed === "string" && body.broadcastSeed.trim()
          ? body.broadcastSeed.trim().slice(0, 48)
          : undefined;
      const rawBridge =
        body?.bridgeContext && typeof body.bridgeContext === "object"
          ? (body.bridgeContext as Record<string, unknown>)
          : null;
      const bridgeContext: TransitionBridgeContext | null =
        rawBridge &&
        typeof rawBridge.fromTitle === "string" &&
        typeof rawBridge.toTitle === "string"
          ? {
              mode: rawBridge.mode === "paired" ? "paired" : "now-playing",
              fromTrackId:
                typeof rawBridge.fromTrackId === "string"
                  ? rawBridge.fromTrackId.slice(0, 80)
                  : "",
              toTrackId:
                typeof rawBridge.toTrackId === "string"
                  ? rawBridge.toTrackId.slice(0, 80)
                  : "",
              fromTitle: rawBridge.fromTitle.trim().slice(0, 120),
              fromArtist:
                typeof rawBridge.fromArtist === "string"
                  ? rawBridge.fromArtist.trim().slice(0, 120)
                  : "",
              toTitle: rawBridge.toTitle.trim().slice(0, 120),
              toArtist:
                typeof rawBridge.toArtist === "string"
                  ? rawBridge.toArtist.trim().slice(0, 120)
                  : "",
            }
          : null;
      const rawBody = body as Record<string, unknown>;
      const rawCallIn =
        rawBody?.callInNote && typeof rawBody.callInNote === "object"
          ? (rawBody.callInNote as Record<string, unknown>)
          : null;
      const callInNote =
        rawCallIn && typeof rawCallIn.callerName === "string"
          ? {
              callerName: rawCallIn.callerName.trim().slice(0, 48) || "Caller",
              transcript:
                typeof rawCallIn.transcript === "string"
                  ? rawCallIn.transcript.trim().slice(0, 420)
                  : "",
            }
          : null;
      const rawClock =
        rawBody?.clockContext && typeof rawBody.clockContext === "object"
          ? (rawBody.clockContext as Record<string, unknown>)
          : null;
      const clockContext: ClockWeatherContext | null =
        rawClock && typeof rawClock.timeLabel === "string"
          ? {
              timeLabel: rawClock.timeLabel.trim().slice(0, 24),
              daypart:
                rawClock.daypart === "late night" ||
                rawClock.daypart === "early morning" ||
                rawClock.daypart === "morning" ||
                rawClock.daypart === "afternoon" ||
                rawClock.daypart === "evening"
                  ? rawClock.daypart
                  : "evening",
              ...(typeof rawClock.weatherSummary === "string" && rawClock.weatherSummary.trim()
                ? { weatherSummary: rawClock.weatherSummary.trim().slice(0, 80) }
                : {}),
              ...(typeof rawClock.temperatureLabel === "string" && rawClock.temperatureLabel.trim()
                ? { temperatureLabel: rawClock.temperatureLabel.trim().slice(0, 20) }
                : {}),
            }
          : null;
      const isStationId = Boolean(rawBody?.isStationId) || body?.kind === "station-id";
      const listenerCount =
        typeof rawBody?.listenerCount === "number" && Number.isFinite(rawBody.listenerCount)
          ? Math.max(0, Math.min(10_000, Math.floor(rawBody.listenerCount)))
          : undefined;
      const isPublicBooth = Boolean(rawBody?.isPublicBooth);
      const rawStudy =
        rawBody?.studyContext && typeof rawBody.studyContext === "object"
          ? (rawBody.studyContext as Record<string, unknown>)
          : null;
      const studyContext: StudyBreakContext | null = rawStudy
        ? {
            ...(typeof rawStudy.courseTitle === "string" && rawStudy.courseTitle.trim()
              ? { courseTitle: rawStudy.courseTitle.trim().slice(0, 64) }
              : {}),
            ...(typeof rawStudy.daysUntilExam === "number" && Number.isFinite(rawStudy.daysUntilExam)
              ? { daysUntilExam: Math.max(0, Math.min(365, Math.round(rawStudy.daysUntilExam))) }
              : {}),
            ...(rawStudy.timerPhase === "idle" ||
            rawStudy.timerPhase === "running" ||
            rawStudy.timerPhase === "paused" ||
            rawStudy.timerPhase === "completed"
              ? { timerPhase: rawStudy.timerPhase }
              : {}),
            ...(typeof rawStudy.elapsedMinutes === "number" && Number.isFinite(rawStudy.elapsedMinutes)
              ? { elapsedMinutes: Math.max(0, Math.min(240, Math.round(rawStudy.elapsedMinutes))) }
              : {}),
            ...(typeof rawStudy.remainingMinutes === "number" && Number.isFinite(rawStudy.remainingMinutes)
              ? { remainingMinutes: Math.max(0, Math.min(240, Math.round(rawStudy.remainingMinutes))) }
              : {}),
            ...(typeof rawStudy.totalMinutes === "number" && Number.isFinite(rawStudy.totalMinutes)
              ? { totalMinutes: Math.max(1, Math.min(240, Math.round(rawStudy.totalMinutes))) }
              : {}),
            ...(typeof rawStudy.completedBlocks === "number" && Number.isFinite(rawStudy.completedBlocks)
              ? { completedBlocks: Math.max(0, Math.min(500, Math.floor(rawStudy.completedBlocks))) }
              : {}),
            ...(typeof rawStudy.currentStreak === "number" && Number.isFinite(rawStudy.currentStreak)
              ? { currentStreak: Math.max(0, Math.min(5000, Math.floor(rawStudy.currentStreak))) }
              : {}),
          }
        : null;

      const kind: BreakKind =
        body?.kind === "intro" ||
        body?.kind === "outro" ||
        body?.kind === "break" ||
        body?.kind === "station-id"
          ? body.kind
          : next === null
            ? "outro"
            : prev === null
              ? "intro"
              : "break";
      const showName =
        typeof body?.showName === "string" ? body.showName.slice(0, 120) : undefined;
      const trackCount =
        typeof body?.trackCount === "number" && Number.isFinite(body.trackCount)
          ? Math.max(0, Math.min(50, Math.floor(body.trackCount)))
          : undefined;
      const trackIndex =
        typeof body?.trackIndex === "number" && Number.isFinite(body.trackIndex)
          ? Math.max(0, Math.min(200, Math.floor(body.trackIndex)))
          : undefined;

      if (kind !== "outro" && (!next || !next.title)) {
        res
          .status(400)
          .json({ error: "A next track is required to generate radio banter." });
        return;
      }

      const remoteOrigin = getSafeRemoteApiBase();
      if (remoteOrigin && !process.env.GEMINI_API_KEY) {
        const proxied = await proxyJsonPost(remoteOrigin, "/api/break", {
          prev,
          next,
          upcomingTrack,
          recentBreaks,
          earlierTracks,
          deepDive,
          kind,
          showName,
          trackCount,
          trackIndex,
          hosts,
          hostFormat,
          banterLength,
          customVibe,
          stationFrequency,
          stationTagline,
          nonce,
          broadcastSeed,
          bridgeContext,
          callInNote,
          clockContext,
          isStationId,
          listenerCount,
          isPublicBooth,
          studyContext,
        });
        res.status(proxied.status).json(proxied.data);
        return;
      }

      const hostSig = `${hosts[0].name}:${hosts[0].voice}:${hosts[0].speed ?? 1}:${hosts[0].pitch ?? 1}:${hosts[0].persona}+${hosts[1].name}:${hosts[1].voice}:${hosts[1].speed ?? 1}:${hosts[1].pitch ?? 1}:${hosts[1].persona}|${hostFormat}|${banterLength}|${customVibe ?? ""}|${stationFrequency ?? ""}|${stationTagline ?? ""}`;
      const bridgeSig = bridgeContext
        ? `${bridgeContext.mode}:${bridgeContext.fromTrackId}->${bridgeContext.toTrackId}`
        : "";
      const callInSig = callInNote ? `${callInNote.callerName}:${callInNote.transcript.slice(0, 40)}` : "";
      const clockSig = clockContext ? `${clockContext.daypart ?? ""}:${clockContext.weatherSummary ?? ""}` : "";
      const audienceSig =
        typeof listenerCount === "number" || isPublicBooth
          ? `${isPublicBooth ? "pub" : "live"}:${typeof listenerCount === "number" && listenerCount > 0 ? "crowd" : "solo"}`
          : "";
      const studySig = studyContext
        ? `${studyContext.courseTitle ?? ""}:${studyContext.timerPhase === "completed" ? `done-${studyContext.completedBlocks ?? 0}` : studyContext.timerPhase ?? ""}`
        : "";
      const cacheKey = `${broadcastSeed ?? ""}|${callInNote ? nonce : "std"}|${hostSig}|${kind}:${isStationId ? "sid" : ""}:${showName ?? ""}:${prev?.id ?? "start"}->${next?.id ?? "end"}:${prev?.title ?? ""}->${next?.title ?? ""}:${next?.requestNote ?? ""}:${bridgeSig}:${callInSig}:${clockSig}:${audienceSig}:${studySig}:${deepDive ? "deep" : "std"}`;
      const cached = callInNote ? undefined : breakCache.get(cacheKey);
      if (cached && cached.audio) {
        res.json(cached);
        return;
      }

      const script = await generateBanterScript(prev, next, deepDive, {
        kind,
        showName,
        trackCount,
        trackIndex,
        upcomingTrack,
        recentBreaks,
        earlierTracks,
        hosts,
        hostFormat,
        banterLength,
        customVibe,
        stationFrequency,
        stationTagline,
        broadcastSeed,
        bridgeContext,
        callInNote,
        clockContext,
        isStationId,
        listenerCount,
        isPublicBooth,
        studyContext,
      });

      try {
        const { audio, mimeType, ttsNotice, ttsQuotaExceeded } =
          await synthesizeBanterAudio(script.turns, hosts, hostFormat === "solo");
        const payload: BreakResponse = {
          turns: script.turns,
          audio,
          mimeType,
          kind: script.kind,
          deepDive: script.deepDive,
          sources: script.sources,
          ...(ttsNotice ? { ttsError: ttsNotice } : {}),
          ...(ttsQuotaExceeded ? { ttsQuotaExceeded } : {}),
        };
        if (breakCache.size > 40) {
          const oldestKey = breakCache.keys().next().value;
          if (oldestKey) breakCache.delete(oldestKey);
        }
        breakCache.set(cacheKey, payload);
        res.json(payload);
      } catch (ttsErr) {
        const ttsError =
          ttsErr instanceof Error
            ? ttsErr.message
            : "Studio voice synthesis unavailable.";

        res.json({
          turns: script.turns,
          audio: null,
          mimeType: null,
          kind: script.kind,
          deepDive: script.deepDive,
          sources: script.sources,
          ttsQuotaExceeded: false,
          ttsError,
        } satisfies BreakResponse);
      }
    } catch (error) {
      const status = (error as { status?: number })?.status;
      const httpStatus =
        typeof status === "number" && status >= 400 && status < 600
          ? status
          : 500;
      const message =
        error instanceof Error ? error.message : "Failed to generate host banter.";
      res.status(httpStatus).json({ error: message });
    }
  });

  app.post("/api/prewarm-notes", (req: Request, res: Response) => {
    try {
      const body = req.body as { tracks?: unknown };
      const rawTracks = Array.isArray(body?.tracks) ? body.tracks : [];
      const validTracks: Track[] = [];
      for (const item of rawTracks.slice(0, 4)) {
        if (!item || typeof item !== "object") continue;
        const rec = item as Partial<Track>;
        const title = typeof rec.title === "string" ? rec.title.trim().slice(0, 140) : "";
        const artist = typeof rec.artist === "string" ? rec.artist.trim().slice(0, 140) : "";
        if (!title || !artist) continue;
        validTracks.push({
          id: typeof rec.id === "string" ? rec.id : `prewarm-${validTracks.length}`,
          title,
          artist,
          album: typeof rec.album === "string" ? rec.album.trim().slice(0, 140) : "",
          year: typeof rec.year === "string" ? rec.year.trim().slice(0, 16) : "",
          genre: typeof rec.genre === "string" ? rec.genre.trim().slice(0, 64) : "",
          art: null,
          preview: null,
          matched: true,
        });
      }
      if (validTracks.length > 0 && process.env.GEMINI_API_KEY) {
        void prewarmTrackDossiers(validTracks, 3);
      }
      res.json({ ok: true, queued: validTracks.length });
    } catch {
      res.json({ ok: false, queued: 0 });
    }
  });

  app.post("/api/voice-preview", async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        host?: Partial<HostPersona>;
        stationName?: string;
      };
      const [host] = sanitizeHostDuo([body?.host, body?.host]);
      const station =
        typeof body?.stationName === "string" && body.stationName.trim()
          ? body.stationName.trim().slice(0, 48)
          : "AIRROOM";

      const sampleLine = `Hey, it's ${host.name} on ${station}. Drop a record and let's settle into a clean study flow.`;
      const result = await synthesizeBanterAudio(
        [{ host: host.name, slot: "A", text: sampleLine }],
        [host, host],
        true,
        { isPreview: true },
      );
      res.json({
        audio: result.audio,
        mimeType: result.mimeType,
        sampleLine,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Voice preview unavailable.";
      res.status(500).json({ error: message });
    }
  });

  app.get("/api/disc-art", async (req: Request, res: Response) => {
    try {
      const artist =
        typeof req.query?.artist === "string" ? req.query.artist : "";
      const title = typeof req.query?.title === "string" ? req.query.title : "";
      const album = typeof req.query?.album === "string" ? req.query.album : "";
      const fast = req.query?.fast === "1" || req.query?.fast === "true";

      const remoteOrigin = getSafeRemoteApiBase();
      if (
        remoteOrigin &&
        !process.env.GEMINI_API_KEY &&
        !process.env.DISCOGS_TOKEN
      ) {
        try {
          const qs = new URLSearchParams({
            artist,
            title,
            album,
            ...(fast ? { fast: "1" } : {}),
          });
          const remoteRes = await fetch(
            `${remoteOrigin}/api/disc-art?${qs.toString()}`,
          );
          if (remoteRes.ok) {
            const remoteData = (await remoteRes.json()) as {
              source?: string | null;
              discArtUrl?: string | null;
              vinylColorHex?: string | null;
            };
            const hasRemoteData = Boolean(
              remoteData?.source ||
                remoteData?.discArtUrl ||
                remoteData?.vinylColorHex,
            );
            res.setHeader(
              "Cache-Control",
              hasRemoteData ? "private, max-age=3600" : "no-store",
            );
            res.json(remoteData);
            return;
          }
        } catch {
          // Fall back to local pressing lookup when remote backend is unreachable
        }
      }

      const data = await lookupDiscArtMetadata({ artist, title, album, fast });
      const hasData = Boolean(
        data.source ||
          data.discArtUrl ||
          data.vinylColorHex ||
          (data.variants && data.variants.length > 0),
      );
      res.setHeader(
        "Cache-Control",
        hasData ? "private, max-age=3600" : "no-store",
      );
      res.json(data);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to look up disc art.";
      res.status(500).json({ error: message });
    }
  });

  app.get("/api/audio-proxy", async (req: Request, res: Response) => {
    try {
      const targetUrl =
        typeof req.query?.url === "string" ? req.query.url.trim() : "";
      if (!targetUrl) {
        res.status(400).json({ error: "Missing url parameter." });
        return;
      }
      const { buffer, contentType } =
        await fetchAllowlistedPreviewAudio(targetUrl);
      res.setHeader("Content-Type", contentType);
      res.setHeader("Cache-Control", "private, max-age=300");
      res.send(buffer);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to load preview audio.";
      res.status(400).json({ error: message });
    }
  });

  app.post("/api/transcribe-callin", async (req: Request, res: Response) => {
    try {
      const body = req.body as { audioBase64?: unknown; mimeType?: unknown };
      const rawAudio = typeof body?.audioBase64 === "string" ? body.audioBase64.trim() : "";
      if (!rawAudio) {
        res.status(400).json({ error: "Audio clip payload is required." });
        return;
      }
      const dataUrlMatch = rawAudio.match(/^data:([^;]+);base64,(.+)$/i);
      const base64 = dataUrlMatch ? dataUrlMatch[2] : rawAudio;
      const detectedMime =
        typeof body?.mimeType === "string" && /^audio\/[a-z0-9.+-]+$/i.test(body.mimeType.trim())
          ? body.mimeType.trim()
          : dataUrlMatch?.[1] || "audio/webm";

      if (base64.length > 9_500_000) {
        res.status(413).json({ error: "Voice note is too large (max ~7 MB)." });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.json({ transcript: "" });
        return;
      }

      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const result = await ai.models.generateContent({
        model: "gemini-3.5-transcribe",
        contents: {
          parts: [
            { inlineData: { mimeType: detectedMime, data: base64 } },
            {
              text: "Transcribe this radio listener call-in voice memo verbatim in plain text.",
            },
          ],
        },
      });

      const transcript = (result.text ?? "").trim().slice(0, 420);
      res.json({ transcript });
    } catch {
      // Allow recording to air even if transcription fails
      res.json({ transcript: "" });
    }
  });

  app.post("/api/snapshots", (req: Request, res: Response) => {
    try {
      const payload = (req.body ?? {}) as Partial<ShareSnapshotPayload>;
      const saved = saveSnapshot(payload);
      res.json({ id: saved.id, createdAt: saved.snapshot.createdAt });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to save station snapshot.";
      res.status(400).json({ error: message });
    }
  });

  app.get("/api/snapshots/:id", (req: Request, res: Response) => {
    const id = String(req.params.id ?? "");
    const snap = getSnapshot(id);
    if (!snap) {
      res.status(404).json({ error: "Station snapshot not found." });
      return;
    }
    res.json(snap);
  });

  app.post("/api/rooms", (req: Request, res: Response) => {
    try {
      const initial = (req.body ?? {}) as Partial<LiveRoomState>;
      const created = createLiveRoom(initial);
      res.json(created);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to start live room.";
      res.status(400).json({ error: message });
    }
  });

  app.get("/api/rooms/public", async (_req: Request, res: Response) => {
    try {
      await ensureCampusPublicBoothReady();
      res.json({ rooms: listPublicRooms() });
    } catch {
      res.json({ rooms: listPublicRooms() });
    }
  });

  app.get("/api/rooms/:id", async (req: Request, res: Response) => {
    const id = String(req.params.id ?? "").trim();
    if (id === PUBLIC_COMMONS_ROOM_ID) {
      await ensureCampusPublicBoothReady();
    }
    const state = getLiveRoomState(id);
    if (!state) {
      res.status(404).json({ error: "Live room not found or has ended." });
      return;
    }
    res.json(state);
  });

  app.post("/api/record-store/daily", async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        dateKey?: unknown;
        tasteProfile?: Partial<StudentTasteProfile>;
        ownedCollectionIds?: unknown;
        forceRefresh?: unknown;
        refreshCount?: unknown;
        excludeCollectionIds?: unknown;
      };
      const dateKey =
        typeof body.dateKey === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.dateKey)
          ? body.dateKey
          : new Date().toISOString().slice(0, 10);

      const rawTaste = body.tasteProfile ?? {};
      const cleanStrings = (arr: unknown, max: number) =>
        Array.isArray(arr)
          ? arr
              .filter((s): s is string => typeof s === "string" && Boolean(s.trim()))
              .map((s) => s.trim().slice(0, 80))
              .slice(0, max)
          : [];

      const tasteProfile: StudentTasteProfile = {
        topGenres: cleanStrings(rawTaste.topGenres, 8),
        topArtists: cleanStrings(rawTaste.topArtists, 10),
        preferredDecades: cleanStrings(rawTaste.preferredDecades, 5),
        recentSeeds: cleanStrings(rawTaste.recentSeeds, 10),
      };

      const ownedCollectionIds = cleanStrings(body.ownedCollectionIds, 200);
      const excludeCollectionIds = cleanStrings(body.excludeCollectionIds, 30);
      const forceRefresh = body.forceRefresh === true;
      const refreshCount =
        typeof body.refreshCount === "number" && Number.isFinite(body.refreshCount)
          ? Math.max(0, Math.min(2, Math.floor(body.refreshCount)))
          : 0;
      const offers = await generateDailyRecordStore({
        dateKey,
        tasteProfile,
        ownedCollectionIds,
        forceRefresh,
        refreshCount,
        excludeCollectionIds,
      });
      res.json({ dateKey, offers });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Could not load today's Record Store selection.";
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/record-store/artists", async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as { query?: unknown; limit?: unknown };
      const query = typeof body.query === "string" ? body.query.trim() : "";
      const limit = typeof body.limit === "number" ? body.limit : 8;
      if (!query) {
        res.json({ artists: [] });
        return;
      }
      const artists = await searchRecordStoreArtists(query, limit);
      res.json({ artists });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Artist search failed.";
      res.status(500).json({ error: message });
    }
  });

  app.post(
    "/api/record-store/artist-albums",
    async (req: Request, res: Response) => {
      try {
        const body = (req.body ?? {}) as {
          artistId?: unknown;
          artistName?: unknown;
          limit?: unknown;
        };
        const artistId =
          typeof body.artistId === "string" ? body.artistId.trim() : "";
        const artistName =
          typeof body.artistName === "string" ? body.artistName.trim() : "";
        const limit = typeof body.limit === "number" ? body.limit : 24;

        if (!artistId && !artistName) {
          res.status(400).json({ error: "Artist identifier is required." });
          return;
        }

        const albums = await fetchRecordStoreArtistAlbums({
          artistId,
          artistName,
          limit,
        });
        res.json({ albums });
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Could not load albums for this artist.";
        res.status(500).json({ error: message });
      }
    },
  );

  app.post("/api/record-store/search", async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as { query?: unknown; limit?: unknown };
      const query = typeof body.query === "string" ? body.query.trim() : "";
      const limit = typeof body.limit === "number" ? body.limit : 8;
      if (!query) {
        res.json({ albums: [] });
        return;
      }
      const albums = await searchRecordStoreAlbums(query, limit);
      res.json({ albums });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Album search failed.";
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/record-store/album", async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        collectionId?: unknown;
        title?: unknown;
        artist?: unknown;
        isWildcard?: unknown;
        enrichYoutube?: unknown;
      };
      const collectionId =
        typeof body.collectionId === "string" ? body.collectionId.trim() : "";
      const title = typeof body.title === "string" ? body.title.trim() : "";
      const artist = typeof body.artist === "string" ? body.artist.trim() : "";

      if (!collectionId && !title) {
        res.status(400).json({ error: "Album identifier is required." });
        return;
      }

      const album = await fetchAlbumEditionDetails({
        collectionId,
        title,
        artist,
        isWildcard: Boolean(body.isWildcard),
        enrichYoutube: body.enrichYoutube !== false,
      });
      if (!album) {
        res.status(404).json({ error: "Could not load tracks for this album." });
        return;
      }
      res.json({ album });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to load album edition.";
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/weekly-wrapped", async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as { summary?: WeeklyWrappedSummary };
      const summary = body.summary;
      if (
        !summary ||
        typeof summary !== "object" ||
        typeof summary.totalMinutes !== "number" ||
        typeof summary.totalSessions !== "number" ||
        !Array.isArray(summary.dailyBuckets)
      ) {
        res.status(400).json({ error: "Valid weekly study summary is required." });
        return;
      }
      const insights = await generateWeeklyWrappedInsights(summary);
      res.json({ insights });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Could not generate Weekly Wrapped AI insights.";
      const status = /not configured/i.test(message) ? 503 : 500;
      res.status(status).json({ error: message });
    }
  });

  function extractBearerToken(req: Request): string | undefined {
    const raw = req.headers.authorization;
    if (typeof raw !== "string") return undefined;
    const match = raw.match(/^Bearer\s+(.+)$/i);
    return match ? match[1].trim() : undefined;
  }

  function requireStudentAuth(
    req: Request,
    res: Response,
  ): { uid: string; email: string } | null {
    const token = extractBearerToken(req);
    const verified = verifySessionToken(token);
    if (!verified) {
      res.status(401).json({ error: "Please sign in to your student account." });
      return null;
    }
    return verified;
  }

  function handleVaultError(res: Response, error: unknown, fallback: string): void {
    if (error instanceof AccountVaultError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    const message = error instanceof Error ? error.message : fallback;
    res.status(500).json({ error: message });
  }

  app.get("/api/auth/status", (_req: Request, res: Response) => {
    res.json({ configured: isGitHubVaultConfigured() });
  });

  app.post("/api/auth/register", async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        email?: unknown;
        displayName?: unknown;
        password?: unknown;
      };
      const result = await registerStudentAccount({
        email: body.email,
        displayName: body.displayName,
        password: body.password,
      });
      res.status(201).json(result);
    } catch (error) {
      handleVaultError(res, error, "Could not create student account.");
    }
  });

  app.post("/api/auth/login", async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        email?: unknown;
        password?: unknown;
      };
      const result = await loginStudentAccount({
        email: body.email,
        password: body.password,
      });
      res.json(result);
    } catch (error) {
      handleVaultError(res, error, "Could not sign in to student account.");
    }
  });

  app.get("/api/auth/me", async (req: Request, res: Response) => {
    const auth = requireStudentAuth(req, res);
    if (!auth) return;
    try {
      const hydration = await getAccountHydration(auth.uid);
      res.json(hydration);
    } catch (error) {
      handleVaultError(res, error, "Could not load student account.");
    }
  });

  app.post("/api/account/study-complete", async (req: Request, res: Response) => {
    const auth = requireStudentAuth(req, res);
    if (!auth) return;
    try {
      const body = (req.body ?? {}) as {
        durationMinutes?: unknown;
        meta?: Record<string, unknown>;
      };
      const durationMinutes =
        typeof body.durationMinutes === "number" && Number.isFinite(body.durationMinutes)
          ? body.durationMinutes
          : 25;
      const rawMeta = body.meta && typeof body.meta === "object" ? body.meta : undefined;
      const result = await recordAccountStudyCompletion(auth.uid, durationMinutes, rawMeta
        ? {
            courseId: typeof rawMeta.courseId === "string" ? rawMeta.courseId : null,
            courseTitle: typeof rawMeta.courseTitle === "string" ? rawMeta.courseTitle : null,
            examDateIso: typeof rawMeta.examDateIso === "string" ? rawMeta.examDateIso : null,
            albumId: typeof rawMeta.albumId === "string" ? rawMeta.albumId : null,
            albumTitle: typeof rawMeta.albumTitle === "string" ? rawMeta.albumTitle : null,
            albumArtist: typeof rawMeta.albumArtist === "string" ? rawMeta.albumArtist : null,
            coopRoomId: typeof rawMeta.coopRoomId === "string" ? rawMeta.coopRoomId : null,
            coopPeerCount:
              typeof rawMeta.coopPeerCount === "number" ? rawMeta.coopPeerCount : undefined,
            startedHour:
              typeof rawMeta.startedHour === "number" ? rawMeta.startedHour : undefined,
          }
        : undefined);
      res.json(result);
    } catch (error) {
      handleVaultError(res, error, "Could not record completed study session.");
    }
  });

  app.post("/api/account/streak-claim", async (req: Request, res: Response) => {
    const auth = requireStudentAuth(req, res);
    if (!auth) return;
    try {
      const body = (req.body ?? {}) as {
        milestoneId?: unknown;
        bonusOffer?: RecordStoreOffer | null;
        existingPartialAlbumId?: unknown;
      };
      if (typeof body.milestoneId !== "string" || !body.milestoneId.trim()) {
        res.status(400).json({ error: "Milestone identifier is required." });
        return;
      }
      const result = await claimAccountStreakMilestone(auth.uid, {
        milestoneId: body.milestoneId.trim(),
        bonusOffer: body.bonusOffer ?? null,
        existingPartialAlbumId:
          typeof body.existingPartialAlbumId === "string"
            ? body.existingPartialAlbumId.trim()
            : null,
      });
      res.json(result);
    } catch (error) {
      handleVaultError(res, error, "Could not claim milestone reward.");
    }
  });

  app.post("/api/account/promo-coins", async (req: Request, res: Response) => {
    const auth = requireStudentAuth(req, res);
    if (!auth) return;
    try {
      const body = (req.body ?? {}) as { code?: unknown };
      const code = typeof body.code === "string" ? body.code.trim() : "";
      if (code !== "DBti-3530") {
        res.status(400).json({ error: "Invalid code." });
        return;
      }
      const result = await grantAccountPromoCoins(auth.uid, 1000);
      res.json(result);
    } catch (error) {
      handleVaultError(res, error, "Could not redeem coin code.");
    }
  });

  app.post("/api/account/shop-purchase", async (req: Request, res: Response) => {
    const auth = requireStudentAuth(req, res);
    if (!auth) return;
    try {
      const body = (req.body ?? {}) as {
        itemId?: ShopItemId;
        nextSettings?: StudioSettings;
      };
      if (!body.itemId || !body.nextSettings) {
        res.status(400).json({ error: "Shop item and settings are required." });
        return;
      }
      const profile = await purchaseAccountShopItem(
        auth.uid,
        body.itemId,
        body.nextSettings,
      );
      res.json({ profile });
    } catch (error) {
      handleVaultError(res, error, "Could not purchase shop item.");
    }
  });

  app.post("/api/account/settings", async (req: Request, res: Response) => {
    const auth = requireStudentAuth(req, res);
    if (!auth) return;
    try {
      const body = (req.body ?? {}) as {
        displayName?: unknown;
        settings?: StudioSettings;
      };
      if (!body.settings || typeof body.settings !== "object") {
        res.status(400).json({ error: "Studio settings payload is required." });
        return;
      }
      const result = await updateAccountSettings(
        auth.uid,
        typeof body.displayName === "string" ? body.displayName : "Student",
        body.settings,
      );
      res.json(result);
    } catch (error) {
      handleVaultError(res, error, "Could not save studio settings.");
    }
  });

  app.post("/api/account/stations/save", async (req: Request, res: Response) => {
    const auth = requireStudentAuth(req, res);
    if (!auth) return;
    try {
      const body = (req.body ?? {}) as { station?: SavedStation };
      if (!body.station || typeof body.station !== "object") {
        res.status(400).json({ error: "Station payload is required." });
        return;
      }
      const savedStations = await saveAccountStation(auth.uid, body.station);
      res.json({ savedStations });
    } catch (error) {
      handleVaultError(res, error, "Could not save station.");
    }
  });

  app.delete("/api/account/stations/:stationId", async (req: Request, res: Response) => {
    const auth = requireStudentAuth(req, res);
    if (!auth) return;
    try {
      const stationId = String(req.params.stationId ?? "").trim();
      const savedStations = await deleteAccountStation(auth.uid, stationId);
      res.json({ savedStations });
    } catch (error) {
      handleVaultError(res, error, "Could not delete station.");
    }
  });

  app.post("/api/account/taste-profile", async (req: Request, res: Response) => {
    const auth = requireStudentAuth(req, res);
    if (!auth) return;
    try {
      const body = (req.body ?? {}) as { tasteProfile?: StudentTasteProfile };
      if (!body.tasteProfile || typeof body.tasteProfile !== "object") {
        res.status(400).json({ error: "Taste profile is required." });
        return;
      }
      const tasteProfile = await updateAccountTasteProfile(
        auth.uid,
        body.tasteProfile,
      );
      res.json({ tasteProfile });
    } catch (error) {
      handleVaultError(res, error, "Could not update taste profile.");
    }
  });

  app.post("/api/account/starter-picked", async (req: Request, res: Response) => {
    const auth = requireStudentAuth(req, res);
    if (!auth) return;
    try {
      await markAccountStarterPlaylistPicked(auth.uid);
      res.json({ ok: true });
    } catch (error) {
      handleVaultError(res, error, "Could not mark starter playlist.");
    }
  });

  app.post("/api/account/starter-albums", async (req: Request, res: Response) => {
    const auth = requireStudentAuth(req, res);
    if (!auth) return;
    try {
      const body = (req.body ?? {}) as { albums?: CollectedAlbum[] };
      const albums = Array.isArray(body.albums) ? body.albums : [];
      const collectedAlbums = await syncAccountStarterAlbums(auth.uid, albums);
      res.json({ collectedAlbums });
    } catch (error) {
      handleVaultError(res, error, "Could not sync starter albums.");
    }
  });

  app.post("/api/account/store/buy-album", async (req: Request, res: Response) => {
    const auth = requireStudentAuth(req, res);
    if (!auth) return;
    try {
      const body = (req.body ?? {}) as {
        offer?: RecordStoreOffer;
        existingPartialAlbumId?: unknown;
      };
      if (!body.offer || typeof body.offer !== "object") {
        res.status(400).json({ error: "Album offer is required." });
        return;
      }
      const result = await purchaseAccountAlbum(
        auth.uid,
        body.offer,
        typeof body.existingPartialAlbumId === "string"
          ? body.existingPartialAlbumId
          : null,
      );
      res.json(result);
    } catch (error) {
      handleVaultError(res, error, "Could not purchase album.");
    }
  });

  app.post("/api/account/store/buy-track", async (req: Request, res: Response) => {
    const auth = requireStudentAuth(req, res);
    if (!auth) return;
    try {
      const body = (req.body ?? {}) as {
        track?: Track;
        albumMeta?: {
          collectionId: string;
          title: string;
          artist: string;
          year: string;
          genre: string;
          art: string | null;
          totalAlbumTracks: number;
          fullPressing?: AlbumPressingSpec;
          isWildcardSlot?: boolean;
        };
        existingAlbumId?: unknown;
      };
      if (!body.track || !body.albumMeta) {
        res.status(400).json({ error: "Track and album metadata are required." });
        return;
      }
      const result = await purchaseAccountSingleTrack(
        auth.uid,
        body.track,
        body.albumMeta,
        typeof body.existingAlbumId === "string" ? body.existingAlbumId : null,
      );
      res.json(result);
    } catch (error) {
      handleVaultError(res, error, "Could not purchase track.");
    }
  });

  app.post("/api/account/store/unlock-tier", async (req: Request, res: Response) => {
    const auth = requireStudentAuth(req, res);
    if (!auth) return;
    try {
      const body = (req.body ?? {}) as {
        albumId?: unknown;
        nextTier?: VinylPressingTier;
        tierPrice?: unknown;
        nextPressingSpec?: AlbumPressingSpec;
      };
      if (
        typeof body.albumId !== "string" ||
        !body.albumId.trim() ||
        !body.nextTier ||
        typeof body.tierPrice !== "number" ||
        !body.nextPressingSpec
      ) {
        res.status(400).json({ error: "Pressing tier unlock payload is invalid." });
        return;
      }
      const result = await unlockAccountAlbumPressingTier(
        auth.uid,
        body.albumId.trim(),
        body.nextTier,
        body.tierPrice,
        body.nextPressingSpec,
      );
      res.json(result);
    } catch (error) {
      handleVaultError(res, error, "Could not unlock pressing tier.");
    }
  });

  app.post("/api/account/store/refresh", async (req: Request, res: Response) => {
    const auth = requireStudentAuth(req, res);
    if (!auth) return;
    try {
      const body = (req.body ?? {}) as {
        nextRefreshCount?: unknown;
        dateKey?: unknown;
      };
      const count =
        typeof body.nextRefreshCount === "number" ? body.nextRefreshCount : 1;
      const dateKey =
        typeof body.dateKey === "string" && body.dateKey.trim()
          ? body.dateKey.trim()
          : undefined;
      const profile = await recordAccountDailyStoreRefresh(
        auth.uid,
        count,
        dateKey,
      );
      res.json({ profile });
    } catch (error) {
      handleVaultError(res, error, "Could not save store refresh count.");
    }
  });

  app.post("/api/account/albums/enrich", async (req: Request, res: Response) => {
    const auth = requireStudentAuth(req, res);
    if (!auth) return;
    try {
      const body = (req.body ?? {}) as {
        albumId?: unknown;
        meta?: {
          collectionId: string;
          art?: string | null;
          year?: string;
          genre?: string;
          totalAlbumTracks: number;
        };
      };
      if (typeof body.albumId !== "string" || !body.albumId.trim() || !body.meta) {
        res.status(400).json({ error: "Album metadata is required." });
        return;
      }
      await enrichAccountCollectedAlbumMeta(
        auth.uid,
        body.albumId.trim(),
        body.meta,
      );
      res.json({ ok: true });
    } catch (error) {
      handleVaultError(res, error, "Could not enrich album metadata.");
    }
  });

  app.patch("/api/account/albums/:albumId", async (req: Request, res: Response) => {
    const auth = requireStudentAuth(req, res);
    if (!auth) return;
    try {
      const albumId = String(req.params.albumId ?? "").trim();
      const body = (req.body ?? {}) as {
        isPinned?: boolean;
        shelfOrder?: number;
        personalNote?: string;
        pressing?: AlbumPressingSpec;
      };
      await updateAccountCollectedAlbum(auth.uid, albumId, body);
      res.json({ ok: true });
    } catch (error) {
      handleVaultError(res, error, "Could not update album.");
    }
  });

  app.post("/api/account/albums/reorder", async (req: Request, res: Response) => {
    const auth = requireStudentAuth(req, res);
    if (!auth) return;
    try {
      const body = (req.body ?? {}) as {
        updates?: Array<{ id: string; shelfOrder: number }>;
      };
      const updates = Array.isArray(body.updates) ? body.updates : [];
      await batchReorderAccountCollectedAlbums(auth.uid, updates);
      res.json({ ok: true });
    } catch (error) {
      handleVaultError(res, error, "Could not reorder shelf albums.");
    }
  });

  app.post("/api/account/courses", async (req: Request, res: Response) => {
    const auth = requireStudentAuth(req, res);
    if (!auth) return;
    try {
      const body = (req.body ?? {}) as { courses?: StudentCourse[] };
      const rawCourses = Array.isArray(body.courses) ? body.courses : [];
      const courses = await updateAccountCourses(auth.uid, rawCourses);
      res.json({ courses });
    } catch (error) {
      handleVaultError(res, error, "Could not update courses.");
    }
  });

  app.post("/api/account/albums/:albumId/milestone", async (req: Request, res: Response) => {
    const auth = requireStudentAuth(req, res);
    if (!auth) return;
    try {
      const albumId = String(req.params.albumId ?? "").trim();
      const body = (req.body ?? {}) as { stamp?: SleeveMilestoneStamp };
      if (!body.stamp || typeof body.stamp !== "object") {
        res.status(400).json({ error: "Milestone stamp is required." });
        return;
      }
      const milestoneStamps = await stampAccountAlbumMilestone(
        auth.uid,
        albumId,
        body.stamp,
      );
      res.json({ milestoneStamps });
    } catch (error) {
      handleVaultError(res, error, "Could not stamp album milestone.");
    }
  });

  const releaseDir = path.resolve(distDir, "..", "release");

  app.get("/api/desktop-download", (_req: Request, res: Response) => {
    const externalUrl = getSafeWindowsExeUrl();
    if (externalUrl) {
      let filename = "AIRROOM-Setup.exe";
      try {
        const lastSegment = path.posix.basename(new URL(externalUrl).pathname);
        if (/^[A-Za-z0-9._-]+\.exe$/i.test(lastSegment)) {
          filename = lastSegment;
        }
      } catch {
        // Keep default filename
      }
      res.json({ available: true, url: externalUrl, filename, external: true });
      return;
    }

    const localExe = findReleaseExe(releaseDir);
    if (localExe) {
      res.json({
        available: true,
        url: `/downloads/${encodeURIComponent(localExe.filename)}`,
        filename: localExe.filename,
        sizeBytes: localExe.sizeBytes,
        external: false,
      });
      return;
    }

    res.json({ available: false });
  });

  app.get("/downloads/:filename", (req: Request, res: Response) => {
    const rawName = String(req.params.filename ?? "");
    if (!/^[A-Za-z0-9._-]+\.exe$/i.test(rawName)) {
      res.status(400).json({ error: "Invalid executable filename." });
      return;
    }
    const targetPath = path.resolve(releaseDir, rawName);
    if (!targetPath.startsWith(releaseDir + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: "Installer file not found." });
      return;
    }
    res.download(targetPath, rawName);
  });

  if (enableViteDev) {
    const vitePkg = "vite";
    const { createServer: createViteServer } = (await import(
      /* @vite-ignore */ vitePkg
    )) as typeof import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get("*", (_req: Request, res: Response) => {
      const indexPath = path.join(distDir, "index.html");
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send("Build output not found.");
      }
    });
  }

  const server = http.createServer(app);
  attachLiveRoomWebSocketServer(server);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      server.removeListener("error", reject);
      resolve();
    });
  });

  // Pre-warm the canonical Campus Commons Public Booth in the background
  void ensureCampusPublicBoothReady();

  const address = server.address();
  const actualPort =
    typeof address === "object" && address !== null ? address.port : port;

  return {
    app,
    server,
    port: actualPort,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => {
          if (err) reject(err);
          else resolve();
        });
        server.closeAllConnections?.();
      }),
  };
}
