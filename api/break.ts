import type { IncomingMessage, ServerResponse } from "node:http";
import { generateBanterScript } from "../server/llm.ts";
import { synthesizeBanterAudio } from "../server/tts.ts";
import { sanitizeHostDuo } from "../src/lib/hosts.ts";
import type {
  BanterLength,
  BreakKind,
  BreakResponse,
  ClockWeatherContext,
  HostDuo,
  HostFormat,
  ShowFormat,
  StudyBreakContext,
  Track,
  TransitionBridgeContext,
} from "../src/types.ts";

type JsonRequest = IncomingMessage & { body?: unknown };

const breakCache = new Map<string, BreakResponse>();

async function readJsonBody(req: JsonRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === "object") {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === "string" && req.body.trim()) {
    return JSON.parse(req.body) as Record<string, unknown>;
  }

  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.byteLength;
    if (total > 1024 * 1024) {
      throw new Error("Request body too large.");
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
}

export default async function handler(req: JsonRequest, res: ServerResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    sendJson(res, 405, { error: "Method not allowed." });
    return;
  }

  try {
    const body = (await readJsonBody(req)) as {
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
      showFormat?: ShowFormat;
      customVibe?: string;
      stationFrequency?: string;
      stationTagline?: string;
      nonce?: string;
      bridgeContext?: unknown;
      listenerCount?: unknown;
      isPublicBooth?: unknown;
      studyContext?: unknown;
      clockContext?: unknown;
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
    const deepDive = Boolean(body?.deepDive);
    const hosts = sanitizeHostDuo(body?.hosts);
    const hostFormat: HostFormat = body?.hostFormat === "solo" ? "solo" : "duo";
    const banterLength: BanterLength =
      body?.banterLength === "short" || body?.banterLength === "deep"
        ? body.banterLength
        : "balanced";
    const showFormat: ShowFormat =
      body?.showFormat === "crate-diggers" ||
      body?.showFormat === "midnight-lounge" ||
      body?.showFormat === "deep-cuts"
        ? body.showFormat
        : "hangout";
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
    const listenerCount =
      typeof body?.listenerCount === "number" && Number.isFinite(body.listenerCount)
        ? Math.max(0, Math.min(10000, Math.floor(body.listenerCount)))
        : undefined;
    const isPublicBooth = Boolean(body?.isPublicBooth);
    const rawClock =
      body?.clockContext && typeof body.clockContext === "object"
        ? (body.clockContext as Record<string, unknown>)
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
    const rawStudy =
      body?.studyContext && typeof body.studyContext === "object"
        ? (body.studyContext as Record<string, unknown>)
        : null;
    const parsedTimerPhase =
      rawStudy?.timerPhase === "idle" ||
      rawStudy?.timerPhase === "running" ||
      rawStudy?.timerPhase === "paused" ||
      rawStudy?.timerPhase === "completed"
        ? rawStudy.timerPhase
        : undefined;
    const hasActiveStudyTimer =
      parsedTimerPhase === "running" ||
      parsedTimerPhase === "paused" ||
      parsedTimerPhase === "completed";
    const studyContext: StudyBreakContext | null = rawStudy
      ? {
          ...(typeof rawStudy.courseTitle === "string" && rawStudy.courseTitle.trim()
            ? { courseTitle: rawStudy.courseTitle.trim().slice(0, 64) }
            : {}),
          ...(typeof rawStudy.daysUntilExam === "number" && Number.isFinite(rawStudy.daysUntilExam)
            ? { daysUntilExam: Math.max(0, Math.min(365, Math.round(rawStudy.daysUntilExam))) }
            : {}),
          ...(hasActiveStudyTimer ? { timerPhase: parsedTimerPhase } : {}),
          ...(hasActiveStudyTimer &&
          typeof rawStudy.elapsedMinutes === "number" &&
          Number.isFinite(rawStudy.elapsedMinutes)
            ? { elapsedMinutes: Math.max(0, Math.min(240, Math.round(rawStudy.elapsedMinutes))) }
            : {}),
          ...(hasActiveStudyTimer &&
          typeof rawStudy.remainingMinutes === "number" &&
          Number.isFinite(rawStudy.remainingMinutes)
            ? { remainingMinutes: Math.max(0, Math.min(240, Math.round(rawStudy.remainingMinutes))) }
            : {}),
          ...(hasActiveStudyTimer &&
          typeof rawStudy.totalMinutes === "number" &&
          Number.isFinite(rawStudy.totalMinutes)
            ? { totalMinutes: Math.max(1, Math.min(240, Math.round(rawStudy.totalMinutes))) }
            : {}),
          ...(hasActiveStudyTimer &&
          typeof rawStudy.completedBlocks === "number" &&
          Number.isFinite(rawStudy.completedBlocks)
            ? { completedBlocks: Math.max(0, Math.min(500, Math.floor(rawStudy.completedBlocks))) }
            : {}),
          ...(typeof rawStudy.currentStreak === "number" && Number.isFinite(rawStudy.currentStreak)
            ? { currentStreak: Math.max(0, Math.min(5000, Math.floor(rawStudy.currentStreak))) }
            : {}),
          ...(Array.isArray(rawStudy.favoriteArtists)
            ? {
                favoriteArtists: rawStudy.favoriteArtists
                  .filter((a): a is string => typeof a === "string" && a.trim().length > 0)
                  .map((a) => a.trim().slice(0, 48))
                  .slice(0, 3),
              }
            : {}),
          ...(Array.isArray(rawStudy.favoriteGenres)
            ? {
                favoriteGenres: rawStudy.favoriteGenres
                  .filter((g): g is string => typeof g === "string" && g.trim().length > 0)
                  .map((g) => g.trim().slice(0, 32))
                  .slice(0, 2),
              }
            : {}),
          ...(typeof rawStudy.isOwnedAlbum === "boolean"
            ? { isOwnedAlbum: rawStudy.isOwnedAlbum }
            : {}),
          ...(typeof rawStudy.vinylPressingLabel === "string" && rawStudy.vinylPressingLabel.trim()
            ? { vinylPressingLabel: rawStudy.vinylPressingLabel.trim().slice(0, 64) }
            : {}),
          ...(typeof rawStudy.sleeveNote === "string" && rawStudy.sleeveNote.trim()
            ? { sleeveNote: rawStudy.sleeveNote.trim().slice(0, 120) }
            : {}),
        }
      : null;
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
      sendJson(res, 400, {
        error: "A next track is required to generate radio banter.",
      });
      return;
    }

    const hostSig = `${hosts[0].name}:${hosts[0].voice}:${hosts[0].speed ?? 1}:${hosts[0].pitch ?? 1}:${hosts[0].persona}+${hosts[1].name}:${hosts[1].voice}:${hosts[1].speed ?? 1}:${hosts[1].pitch ?? 1}:${hosts[1].persona}|${hostFormat}|${banterLength}|${showFormat}|${customVibe ?? ""}|${stationFrequency ?? ""}|${stationTagline ?? ""}`;
    const bridgeSig = bridgeContext
      ? `${bridgeContext.mode}:${bridgeContext.fromTrackId}->${bridgeContext.toTrackId}`
      : "";
    const clockSig = clockContext ? `${clockContext.daypart ?? ""}:${clockContext.weatherSummary ?? ""}` : "";
    const audienceSig =
      listenerCount !== undefined || isPublicBooth
        ? `${isPublicBooth ? "pub" : "priv"}:${typeof listenerCount === "number" && listenerCount > 0 ? "crowd" : "solo"}`
        : "";
    const studySig = studyContext
      ? `${studyContext.courseTitle ?? ""}:${studyContext.isOwnedAlbum ? "own" : ""}:${studyContext.vinylPressingLabel ?? ""}:${studyContext.timerPhase === "completed" ? `done-${studyContext.completedBlocks ?? 0}` : studyContext.timerPhase ?? ""}`
      : "";
    const cacheKey = `${hostSig}|${kind}:${showName ?? ""}:${prev?.id ?? "start"}->${next?.id ?? "end"}:${prev?.title ?? ""}->${next?.title ?? ""}:${next?.requestNote ?? ""}:${bridgeSig}:${clockSig}:${audienceSig}:${studySig}:${deepDive ? "deep" : "std"}`;
    const cached = breakCache.get(cacheKey);
    if (cached && cached.audio) {
      sendJson(res, 200, cached);
      return;
    }

    const script = await generateBanterScript(prev, next, deepDive, {
      kind,
      showName,
      trackCount,
      trackIndex,
      upcomingTrack,
      recentBreaks,
      hosts,
      hostFormat,
      banterLength,
      showFormat,
      customVibe,
      stationFrequency,
      stationTagline,
      bridgeContext,
      clockContext,
      studyContext,
      listenerCount,
      isPublicBooth,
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
      sendJson(res, 200, payload);
    } catch (ttsErr) {
      const ttsError =
        ttsErr instanceof Error
          ? ttsErr.message
          : "Studio voice synthesis unavailable.";

      sendJson(res, 200, {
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
      typeof status === "number" && status >= 400 && status < 600 ? status : 500;
    const message =
      error instanceof Error ? error.message : "Failed to generate host banter.";
    sendJson(res, httpStatus, { error: message });
  }
}
