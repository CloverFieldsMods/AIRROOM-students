import { sanitizeHostDuo } from "./hosts";
import type {
  BanterLength,
  BanterTurn,
  BreakKind,
  BreakResponse,
  BreakSource,
  ClockWeatherContext,
  DailyStoreLibrarySignal,
  DailyStorePurchaseSignal,
  HostDuo,
  HostFormat,
  HostPersona,
  LiveRoomState,
  PlaylistResponse,
  RecordStoreArtistResult,
  RecordStoreOffer,
  RecordStoreSingleResult,
  ShareSnapshotPayload,
  ShowFormat,
  StudentTasteProfile,
  StudyBreakContext,
  Track,
  TransitionBridgeContext,
  WeeklyWrappedAiInsights,
  WeeklyWrappedSummary,
} from "../types";

function sanitizeApiBase(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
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

export function getApiBaseUrl(): string | null {
  const env = import.meta.env as {
    VITE_AIRROOM_API_URL?: string;
    VITE_POP_STUDIO_API_URL?: string;
  };
  return sanitizeApiBase(env.VITE_AIRROOM_API_URL || env.VITE_POP_STUDIO_API_URL);
}

export function isNativeApp(): boolean {
  return false;
}

export function hasBackendApi(): boolean {
  return true;
}

export function apiUrl(routePath: string): string {
  const base = getApiBaseUrl();
  if (!base) return routePath;
  return `${base}${routePath.startsWith("/") ? routePath : `/${routePath}`}`;
}

export function resolveExportFetchUrl(rawUrl: string): string {
  if (
    rawUrl.startsWith("blob:") ||
    rawUrl.startsWith("data:") ||
    rawUrl.startsWith("/")
  ) {
    return rawUrl;
  }
  if (hasBackendApi()) {
    return apiUrl(`/api/audio-proxy?url=${encodeURIComponent(rawUrl)}`);
  }
  return rawUrl;
}

interface ITunesSearchItem {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionId?: number;
  collectionName?: string;
  trackCount?: number;
  releaseDate?: string;
  primaryGenreName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
}

function upgradeArtworkUrl(url?: string): string | null {
  if (!url) return null;
  return url.replace(/\/\d+x\d+bb\./i, "/600x600bb.");
}

function parseSongLine(rawLine: string): {
  artist: string;
  title: string;
  query: string;
} {
  let cleaned = rawLine
    .trim()
    .replace(/^[•*▪▸►]+\s*/, "")
    .replace(/^(?:\[\d{1,3}\]|\d{1,3}[.)])\s+/, "")
    .trim();

  const dashMatch = cleaned.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (dashMatch) {
    const artist = dashMatch[1].replace(/^["']+|["']+$/g, "").trim();
    const title = dashMatch[2].replace(/^["']+|["']+$/g, "").trim();
    return { artist, title, query: `${artist} ${title}`.trim() };
  }

  const byMatch = cleaned.match(/^(.+?)\s+by\s+(.+)$/i);
  if (byMatch) {
    const title = byMatch[1].replace(/^["']+|["']+$/g, "").trim();
    const artist = byMatch[2].replace(/^["']+|["']+$/g, "").trim();
    return { artist, title, query: `${artist} ${title}`.trim() };
  }

  return {
    artist: "",
    title: cleaned,
    query: cleaned,
  };
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function scoreMatch(item: ITunesSearchItem, artist: string, title: string, query: string): number {
  const iTitle = normalizeText(item.trackName || "");
  const iArtist = normalizeText(item.artistName || "");
  const tTitle = normalizeText(title || query);
  const tArtist = normalizeText(artist);

  let score = item.previewUrl ? 3 : 0;
  if (tTitle && iTitle === tTitle) score += 12;
  else if (tTitle && (iTitle.includes(tTitle) || tTitle.includes(iTitle))) score += 7;

  if (tArtist && iArtist === tArtist) score += 12;
  else if (tArtist && (iArtist.includes(tArtist) || tArtist.includes(iArtist))) score += 7;

  const combined = `${iArtist} ${iTitle}`;
  for (const token of normalizeText(query).split(" ")) {
    if (token.length >= 2 && combined.includes(token)) score += 1.5;
  }
  return score;
}

async function queryItunesDirect(
  term: string,
  limit = 6,
  signal?: AbortSignal,
): Promise<ITunesSearchItem[]> {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
    term,
  )}&entity=song&media=music&limit=${Math.max(1, Math.min(25, limit))}&country=US`;
  const res = await fetch(url, { signal });
  if (!res.ok) return [];
  const data = (await res.json()) as { results?: ITunesSearchItem[] };
  return Array.isArray(data.results) ? data.results : [];
}

function mapItunesToTrack(
  item: ITunesSearchItem,
  idx: number,
  prefix = "itunes",
): Track {
  return {
    id: item.trackId
      ? `${prefix}-${item.trackId}-${idx}`
      : `${prefix}-${Date.now()}-${idx}`,
    title: item.trackName || "Untitled Track",
    artist: item.artistName || "Unknown Artist",
    album: item.collectionName || "Single",
    year: item.releaseDate ? item.releaseDate.slice(0, 4) : "",
    genre: item.primaryGenreName || "",
    art: upgradeArtworkUrl(item.artworkUrl100),
    preview: item.previewUrl ?? null,
    matched: true,
  };
}

export async function searchSongsSmart(
  query: string,
  limit = 6,
  signal?: AbortSignal,
): Promise<Track[]> {
  const trimmed = query.trim().slice(0, 140);
  if (!trimmed) return [];

  if (hasBackendApi()) {
    try {
      const res = await fetch(apiUrl("/api/search-songs"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: trimmed, limit }),
        signal,
      });
      if (res.ok) {
        const data = (await res.json()) as { tracks?: Track[] };
        if (Array.isArray(data.tracks)) return data.tracks;
      }
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") throw err;
    }
  }

  const results = await queryItunesDirect(trimmed, limit, signal);
  return results.map((item, idx) => mapItunesToTrack(item, idx, "search"));
}

async function resolveLineDirect(rawLine: string, idx: number): Promise<Track> {
  const parsed = parseSongLine(rawLine);
  try {
    const candidates = await queryItunesDirect(parsed.query, 8);
    if (candidates.length > 0) {
      const sorted = [...candidates].sort(
        (a, b) =>
          scoreMatch(b, parsed.artist, parsed.title, parsed.query) -
          scoreMatch(a, parsed.artist, parsed.title, parsed.query),
      );
      const best = sorted[0];
      if (best) {
        return mapItunesToTrack(best, idx, "track");
      }
    }
  } catch {
    // Fall back to parsed placeholder
  }
  return {
    id: `unmatched-${Date.now()}-${idx}`,
    title: parsed.title || rawLine.trim(),
    artist: parsed.artist || "Unknown Artist",
    album: "",
    year: "",
    genre: "",
    art: null,
    preview: null,
    matched: false,
  };
}

export async function lookupPlaylistSmart(
  text: string,
  options?: { maxTracks?: number },
): Promise<PlaylistResponse> {
  const maxTracks =
    typeof options?.maxTracks === "number" && Number.isFinite(options.maxTracks)
      ? Math.max(1, Math.min(1000, Math.floor(options.maxTracks)))
      : 50;

  if (hasBackendApi()) {
    try {
      const res = await fetch(apiUrl("/api/playlist"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          ...(maxTracks !== 50 ? { maxTracks } : {}),
        }),
      });
      const data = (await res.json()) as PlaylistResponse & { error?: string };
      if (res.ok && Array.isArray(data.tracks)) {
        return data;
      }
      if (!isNativeApp()) {
        throw new Error(data.error || "Could not load playlist.");
      }
    } catch (err) {
      if (!isNativeApp()) throw err;
    }
  }

  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, maxTracks);

  if (lines.length === 0) {
    throw new Error("Please enter at least one song or paste a playlist link.");
  }

  if (
    lines.length === 1 &&
    /^https?:\/\/open\.spotify\.com\//i.test(lines[0]) &&
    !getApiBaseUrl()
  ) {
    throw new Error(
      "Spotify link scraping needs a hosted AIRROOM API URL. Paste song titles ('Artist - Title') instead.",
    );
  }

  const rawTracks: Track[] = new Array(lines.length);
  const concurrency = lines.length > 50 ? 8 : 10;
  for (let start = 0; start < lines.length; start += concurrency) {
    const batch = lines.slice(start, start + concurrency);
    const resolved = await Promise.all(
      batch.map((line, offset) => resolveLineDirect(line, start + offset)),
    );
    for (let i = 0; i < resolved.length; i++) {
      rawTracks[start + i] = resolved[i];
    }
  }

  const firstMatched = rawTracks.find((t) => t.matched);
  const name = firstMatched?.genre
    ? `${firstMatched.genre} Broadcast`
    : "AIRROOM";

  return {
    name,
    tracks: rawTracks,
  };
}

async function fetchWikiSnippetDirect(track: Track | null): Promise<{
  fact: string;
  source: BreakSource;
} | null> {
  if (!track || !track.title) return null;
  try {
    const query =
      track.artist && track.artist !== "Unknown Artist"
        ? `${track.title} ${track.artist} song`
        : `${track.title} song`;
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      query,
    )}&srlimit=1&format=json&origin=*`;
    const searchRes = await fetch(searchUrl, {
      signal: AbortSignal.timeout(2500),
    });
    if (!searchRes.ok) return null;
    const searchJson = (await searchRes.json()) as {
      query?: { search?: Array<{ title?: string }> };
    };
    const pageTitle = searchJson.query?.search?.[0]?.title;
    if (!pageTitle) return null;

    const sumRes = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
        pageTitle,
      )}?origin=*`,
      { signal: AbortSignal.timeout(2500) },
    );
    if (!sumRes.ok) return null;
    const sumJson = (await sumRes.json()) as {
      title?: string;
      extract?: string;
      content_urls?: { desktop?: { page?: string } };
    };
    const extract = sumJson.extract?.trim();
    if (!extract) return null;
    const firstTwoSentences = extract
      .split(/(?<=[.!?])\s+/)
      .slice(0, 2)
      .join(" ")
      .slice(0, 240);
    return {
      fact: firstTwoSentences,
      source: {
        title: sumJson.title || pageTitle,
        url:
          sumJson.content_urls?.desktop?.page ||
          `https://en.wikipedia.org/wiki/${encodeURIComponent(pageTitle)}`,
      },
    };
  } catch {
    return null;
  }
}

function pickFreshClientEntry<T>(
  options: T[],
  getLeadText: (item: T) => string,
  recentBreaks: string[],
): T {
  const recentLower = recentBreaks.join(" ").toLowerCase();
  const filtered = options.filter((opt) => {
    const snippet = getLeadText(opt).toLowerCase().slice(0, 18);
    return !snippet || !recentLower.includes(snippet);
  });
  const pool = filtered.length > 0 ? filtered : options;
  return pool[Math.floor(Math.random() * pool.length)];
}

function escapeRegexLiteralClient(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function stripLeadingSpeakerPrefix(
  raw: string,
  hostNames: string[] = [],
): string {
  let current = raw.trim();
  const candidates = Array.from(
    new Set(
      hostNames
        .flatMap((name) => {
          const trimmed = name.trim();
          if (!trimmed) return [];
          const firstWord = trimmed.split(/\s+/)[0] ?? "";
          return firstWord.length >= 2 && firstWord.toLowerCase() !== trimmed.toLowerCase()
            ? [trimmed, firstWord]
            : [trimmed];
        })
        .concat(["Host A", "Host B", "Host", "Speaker 1", "Speaker 2", "Speaker A", "Speaker B", "DJ"]),
    ),
  )
    .filter((n) => n.length >= 2)
    .sort((a, b) => b.length - a.length);

  if (candidates.length === 0) return current;

  const namesAlt = candidates.map(escapeRegexLiteralClient).join("|");
  const prefixRegex = new RegExp(
    `^(?:\\*{1,2}|["'\\[]\\s*)?(?:DJ\\s+)?(?:${namesAlt})(?:\\s*\\])?\\*{0,2}\\s*(?::|(?:\\s*[—–-]\\s+))\\s*["']?`,
    "i",
  );

  for (let pass = 0; pass < 3; pass++) {
    const next = current.replace(prefixRegex, "").trim();
    if (next === current) break;
    current = next;
  }
  return current;
}

export interface InstantHostBreakParams {
  prev: Track | null;
  next: Track | null;
  upcomingTrack?: Track | null;
  recentBreaks?: string[];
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
  bridgeContext?: TransitionBridgeContext | null;
  listenerCount?: number;
  isPublicBooth?: boolean;
  studyContext?: StudyBreakContext | null;
  clockContext?: ClockWeatherContext | null;
}

export function buildInstantHostBreak(
  params: InstantHostBreakParams,
  wikiFact: { fact: string; source: BreakSource } | null = null,
): BreakResponse {
  const hosts = sanitizeHostDuo(params.hosts);
  const hostA = hosts[0];
  const hostB = hosts[1];
  const solo = params.hostFormat === "solo";
  const kind: BreakKind =
    params.kind ?? (params.next === null ? "outro" : params.prev === null ? "intro" : "break");
  const station = params.showName?.trim() || "AIRROOM";
  const freq = params.stationFrequency?.trim() || "98.4 FM";
  const tagline = params.stationTagline?.trim() || "";
  const recent = params.recentBreaks ?? [];
  const lastWords = (recent[recent.length - 1] ?? "").trim().split(/\s+/).filter(Boolean).length;
  const r = Math.random();
  const pacing: "short" | "medium" | "long" =
    params.banterLength === "short"
      ? "short"
      : params.banterLength === "deep" || params.deepDive
        ? "long"
        : kind === "intro"
          ? r < 0.7
            ? "medium"
            : "long"
          : lastWords >= 60
            ? r < 0.65
              ? "short"
              : "medium"
            : lastWords > 0 && lastWords <= 36
              ? r < 0.5
                ? "long"
                : "medium"
              : r < 0.35
                ? "short"
                : r < 0.68
                  ? "medium"
                  : "long";

  const turns: BanterTurn[] = [];
  const attendanceSnippet =
    typeof params.listenerCount === "number" &&
    params.listenerCount > 0 &&
    (params.isPublicBooth || params.listenerCount > 1)
      ? params.isPublicBooth
        ? params.listenerCount === 1
          ? " Today we have 1 listener tuned into the public booth kicking off the session."
          : ` Today we have ${params.listenerCount} listeners locked into the public booth studying together.`
        : ` Today we have ${params.listenerCount} listeners tuned into this booth right now.`
      : "";
  const examSuffix =
    typeof params.studyContext?.daysUntilExam === "number"
      ? params.studyContext.daysUntilExam === 0
        ? " — deadline day"
        : params.studyContext.daysUntilExam === 1
          ? " — exam tomorrow"
          : params.studyContext.daysUntilExam <= 7
            ? ` — ${params.studyContext.daysUntilExam} days until exam`
            : ""
      : "";
  const studySnippet = params.studyContext?.timerPhase === "completed"
    ? ` Congrats on wrapping that ${params.studyContext.totalMinutes ?? 25}-minute sprint${params.studyContext.courseTitle ? ` for ${params.studyContext.courseTitle}` : ""}.`
    : params.studyContext?.courseTitle
      ? ` Locking in for ${params.studyContext.courseTitle}${examSuffix}${
          typeof params.studyContext.remainingMinutes === "number" &&
          params.studyContext.timerPhase === "running" &&
          params.studyContext.remainingMinutes > 0
            ? ` — ${params.studyContext.remainingMinutes} min left on the timer`
            : ""
        }.`
      : params.studyContext?.timerPhase === "running" &&
          params.studyContext?.totalMinutes &&
          kind === "intro"
        ? ` Starting a fresh ${params.studyContext.totalMinutes}-minute study timer.`
        : "";
  const shelfSnippet = params.studyContext?.isOwnedAlbum
    ? params.studyContext.vinylPressingLabel
      ? ` Pulling your own ${params.studyContext.vinylPressingLabel} copy straight off the shelf.`
      : ` Pulling a record straight off your own shelf.`
    : params.studyContext?.vinylPressingLabel
      ? ` Spinning the ${params.studyContext.vinylPressingLabel} pressing on platter one.`
      : "";

  const daypart = params.clockContext?.daypart;
  const weatherNote = params.clockContext?.weatherSummary
    ? ` with ${params.clockContext.weatherSummary}`
    : "";
  const freqClause = freq ? ` at ${freq}` : "";
  const introScene =
    daypart === "late night"
      ? `Desk lamps low, campus quiet${weatherNote}—this is peak late-night study hours.`
      : daypart === "early morning"
        ? `Early morning shift${weatherNote}, first coffee poured while the rest of campus is still asleep.`
        : daypart === "morning"
          ? `Clean morning light hitting the study desk${weatherNote}.`
          : daypart === "afternoon"
            ? `Afternoon study sprint${weatherNote}—headphones on to tune out the crowd.`
            : daypart === "evening"
              ? `Evening study hours locked in${weatherNote}, notes open on the desk.`
              : `Booth lights warm and headphones on—time to settle into the desk.`;

  if (kind === "outro") {
    turns.push({
      host: hostA.name,
      slot: "A",
      text: `That closes out ${params.prev?.title ? `${params.prev.artist}'s "${params.prev.title}" and ` : ""}this study session on ${station}${freqClause}.${attendanceSnippet}`,
    });
    if (!solo) {
      turns.push({
        host: hostB.name,
        slot: "B",
        text: `Save your tabs and notes—thanks for studying with us.${tagline ? ` ${tagline}.` : ""} Catch you next session.`,
      });
    }
  } else if (kind === "intro" && params.next) {
    const t = params.next;
    const yearNote = t.year ? ` back from ${t.year}` : "";
    if (solo) {
      turns.push({
        host: hostA.name,
        slot: "A",
        text: `${introScene} Good to have you here on ${station}${freqClause}—${hostA.name} behind the faders.${attendanceSnippet}${studySnippet}${shelfSnippet} Opening this ${params.trackCount || "fresh"}-record study stack with "${t.title}" by ${t.artist}${yearNote}.`,
      });
      if (pacing !== "short") {
        turns.push({
          host: hostA.name,
          slot: "A",
          text: wikiFact
            ? wikiFact.fact
            : `Those opening bars clear out forty browser tabs in ten seconds flat—let's roll it.`,
        });
      }
    } else {
      turns.push({
        host: hostA.name,
        slot: "A",
        text: `${introScene} Good to have you at the study desk—I'm ${hostA.name} with ${hostB.name} on ${station}${freqClause}.${attendanceSnippet}${studySnippet}`,
      });
      turns.push({
        host: hostB.name,
        slot: "B",
        text: `We picked "${t.title}" by ${t.artist}${yearNote} to set the exact tone from bar one.${shelfSnippet}`,
      });
      if (pacing !== "short") {
        turns.push({
          host: hostA.name,
          slot: "A",
          text: wikiFact
            ? wikiFact.fact
            : `Notebooks open, coffee poured—let's lock into track one.`,
        });
      }
    }
  } else if (params.next) {
    const prev = params.prev;
    const next = params.next;

    if (params.bridgeContext) {
      const bc = params.bridgeContext;
      if (solo) {
        turns.push({
          host: hostA.name,
          slot: "A",
          text: `Listener-paired transition right here on ${station}: stepping cleanly from "${bc.fromTitle}" by ${bc.fromArtist} into "${bc.toTitle}" by ${bc.toArtist}.`,
        });
      } else {
        turns.push({
          host: hostA.name,
          slot: "A",
          text: `Love this intentional pairing straight out of the crate—going from ${bc.fromArtist}'s "${bc.fromTitle}" right into "${bc.toTitle}".`,
        });
        turns.push({
          host: hostB.name,
          slot: "B",
          text: wikiFact
            ? `Wait till you hear the handoff into ${bc.toArtist}. ${wikiFact.fact}`
            : `Look at how the mood shifts cleanly from "${bc.fromTitle}" into ${bc.toArtist}'s groove—rolling "${bc.toTitle}" next.`,
        });
      }
    } else if (solo) {
      const soloOptions: Array<Array<{ text: string }>> =
        pacing === "short"
          ? [
              [{ text: `${prev ? `From "${prev.title}" into ` : ""}"${next.title}" by ${next.artist}${next.year ? ` (${next.year})` : ""}.` }],
              [{ text: `Quick switch-up on ${station}: ${next.artist} with "${next.title}".` }],
            ]
          : [
              [
                { text: prev ? `Leaving "${prev.title}" behind—funny how much room ${prev.artist} leaves before the final hook.` : `Next record up on ${station}.` },
                { text: wikiFact ? `Fun backstory on ${next.artist}'s "${next.title}": ${wikiFact.fact}` : `Answering it with "${next.title}" by ${next.artist}${next.album ? ` off "${next.album}"` : ""}.` },
              ],
              [
                { text: prev ? `Always catch something new in "${prev.title}" when it plays loud.` : `Keeping the late-night stack moving.` },
                { text: `${next.artist}'s "${next.title}"${next.year ? ` out of ${next.year}` : ""} is up right now.` },
              ],
            ];
      const chosen = pickFreshClientEntry(soloOptions, (o) => o[0]?.text ?? "", recent);
      for (const item of chosen) {
        turns.push({ host: hostA.name, slot: "A", text: item.text });
      }
    } else if (pacing === "short") {
      const shortOptions: Array<Array<{ slot: "A" | "B"; text: string }>> = [
        [
          { slot: "B", text: prev ? `Tough act to follow after "${prev.title}".${attendanceSnippet}` : `Cueing up our next study record.${attendanceSnippet}` },
          { slot: "A", text: `Good thing "${next.title}" by ${next.artist} is ready right behind it.` },
        ],
        [
          { slot: "A", text: prev ? `Clean contrast out of ${prev.artist}.` : `Resetting the focus pace on ${station}.` },
          { slot: "B", text: `Rolling "${next.title}" from ${next.artist}${next.year ? ` (${next.year})` : ""}.` },
        ],
        [
          { slot: "B", text: `Late library lock-in energy next with "${next.title}".` },
          { slot: "A", text: `All yours, ${next.artist}.` },
        ],
      ];
      const chosen = pickFreshClientEntry(shortOptions, (o) => o[0]?.text ?? "", recent);
      for (const line of chosen) {
        turns.push({ host: line.slot === "A" ? hostA.name : hostB.name, slot: line.slot, text: line.text });
      }
    } else {
      const richOptions: Array<Array<{ slot: "A" | "B"; text: string }>> = [
        [
          { slot: "A", text: prev ? `Notice how "${prev.title}" clears out the whole arrangement right before the last chorus?` : `Checking the next sleeve in our crate.` },
          { slot: "B", text: wikiFact ? `Yes—and here's a cool note on "${next.title}": ${wikiFact.fact}` : `Pairing that with "${next.title}" by ${next.artist}${next.album ? ` off "${next.album}"` : ""} changes the whole room temperature.` },
          ...(pacing === "long"
            ? [{ slot: "A" as const, text: params.upcomingTrack ? `Stay tuned too—"${params.upcomingTrack.title}" by ${params.upcomingTrack.artist} is waiting right after.` : `Listen for how fast that rhythm locks in on "${next.title}".` }]
            : []),
        ],
        [
          { slot: "B", text: prev ? `Unpopular booth opinion: the outro of "${prev.title}" beats the main hook.` : `Taking a quick breather between sides.` },
          { slot: "A", text: `Bold take! Wait till you hear how ${next.artist}'s "${next.title}"${next.year ? ` (${next.year})` : ""} answers it.` },
          ...(pacing === "long"
            ? [{ slot: "B" as const, text: wikiFact ? wikiFact.fact : `Honestly, sequencing those back to back is the easiest win all night.` }]
            : []),
        ],
        [
          { slot: "A", text: prev ? `I used to mishear the second verse of "${prev.title}" completely until last year.` : `Pulling a favorite out of the stack.` },
          { slot: "B", text: `Haha, let's rescue you quickly with ${next.artist} and "${next.title}".` },
          ...(pacing === "long"
            ? [{ slot: "A" as const, text: wikiFact ? wikiFact.fact : `Put this one loud—"${next.title}" deserves full speakers.` }]
            : []),
        ],
      ];
      const chosen = pickFreshClientEntry(richOptions, (o) => o[0]?.text ?? "", recent);
      for (const line of chosen) {
        turns.push({ host: line.slot === "A" ? hostA.name : hostB.name, slot: line.slot, text: line.text });
      }
    }
  }

  return {
    turns,
    audio: null,
    mimeType: null,
    kind,
    deepDive: Boolean(params.deepDive),
    sources: wikiFact ? [wikiFact.source] : [],
  };
}

export async function prewarmBreakNotesSmart(tracks: Track[]): Promise<void> {
  if (!hasBackendApi()) return;
  const payloadTracks = tracks
    .filter((t) => Boolean(t?.title?.trim() && t?.artist?.trim()))
    .slice(0, 4)
    .map((t) => ({
      id: t.id,
      title: t.title,
      artist: t.artist,
      album: t.album,
      year: t.year,
      genre: t.genre,
    }));
  if (payloadTracks.length === 0) return;
  try {
    await fetch(apiUrl("/api/prewarm-notes"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tracks: payloadTracks }),
    });
  } catch {
    // Best-effort note warming
  }
}

export async function generateBreakSmart(
  payload: {
    prev: Track | null;
    next: Track | null;
    upcomingTrack?: Track | null;
    recentBreaks?: string[];
    deepDive?: boolean;
    kind?: BreakKind;
    showName?: string;
    trackCount?: number;
    trackIndex?: number;
    hosts: HostDuo;
    hostFormat: HostFormat;
    banterLength: BanterLength;
    showFormat?: ShowFormat;
    customVibe?: string;
    stationFrequency?: string;
    stationTagline?: string;
    nonce?: string;
    broadcastSeed?: string;
    earlierTracks?: Array<{ title: string; artist: string }>;
    bridgeContext?: TransitionBridgeContext | null;
    callInNote?: { callerName: string; transcript: string } | null;
    clockContext?: ClockWeatherContext | null;
    isStationId?: boolean;
    listenerCount?: number;
    isPublicBooth?: boolean;
    studyContext?: StudyBreakContext | null;
  },
  options?: {
    timeoutMs?: number;
    signal?: AbortSignal;
    fallbackOnFail?: boolean;
  },
): Promise<BreakResponse | null> {
  const activeHosts = sanitizeHostDuo(payload.hosts);
  const hostNames = [activeHosts[0].name, activeHosts[1].name];
  const timeoutMs =
    typeof options?.timeoutMs === "number" && options.timeoutMs > 0
      ? options.timeoutMs
      : 7200;
  const fallbackOnFail = options?.fallbackOnFail ?? true;

  if (hasBackendApi()) {
    const controller = new AbortController();
    let timedOut = false;
    const onExternalAbort = () => controller.abort();
    if (options?.signal) {
      if (options.signal.aborted) {
        return fallbackOnFail ? buildInstantHostBreak(payload, null) : null;
      }
      options.signal.addEventListener("abort", onExternalAbort, { once: true });
    }
    const timer = globalThis.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    try {
      const response = await fetch(apiUrl("/api/break"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const data = (await response.json()) as BreakResponse & { error?: string };
      if (response.ok && Array.isArray(data.turns) && data.turns.length > 0) {
        return {
          ...data,
          turns: data.turns.map((turn) => ({
            ...turn,
            text: stripLeadingSpeakerPrefix(turn.text, hostNames),
            ...(turn.speechText
              ? { speechText: stripLeadingSpeakerPrefix(turn.speechText, hostNames) }
              : {}),
          })),
        };
      }
      return fallbackOnFail ? buildInstantHostBreak(payload, null) : null;
    } catch {
      if (options?.signal?.aborted && !timedOut) {
        return fallbackOnFail ? buildInstantHostBreak(payload, null) : null;
      }
      return fallbackOnFail ? buildInstantHostBreak(payload, null) : null;
    } finally {
      globalThis.clearTimeout(timer);
      options?.signal?.removeEventListener("abort", onExternalAbort);
    }
  }

  const focusTrack = payload.kind === "outro" ? payload.prev : payload.next;
  const wikiFact = await Promise.race([
    fetchWikiSnippetDirect(focusTrack),
    new Promise<null>((resolve) =>
      globalThis.setTimeout(() => resolve(null), Math.min(timeoutMs, 1400)),
    ),
  ]);
  return buildInstantHostBreak(payload, wikiFact);
}

export async function synthesizeBreakAudioSmart(
  turns: BanterTurn[],
  hosts: HostDuo,
  hostFormat: HostFormat,
  timeoutMs = 4800,
): Promise<{ audio: string | null; mimeType: string | null; ttsError?: string }> {
  if (!hasBackendApi() || turns.length === 0) {
    return { audio: null, mimeType: null };
  }
  const startedAt = Date.now();
  const attemptOnce = async (budgetMs: number) => {
    const controller = new AbortController();
    const timer = globalThis.setTimeout(() => controller.abort(), budgetMs);
    try {
      const response = await fetch(apiUrl("/api/tts"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ turns, hosts, hostFormat }),
        signal: controller.signal,
      });
      if (!response.ok) {
        return null;
      }
      const data = (await response.json()) as {
        audio?: string | null;
        mimeType?: string | null;
        ttsError?: string;
      };
      return {
        audio: typeof data.audio === "string" && data.audio ? data.audio : null,
        mimeType: typeof data.mimeType === "string" ? data.mimeType : null,
        ...(data.ttsError ? { ttsError: data.ttsError } : {}),
      };
    } catch {
      return null;
    } finally {
      globalThis.clearTimeout(timer);
    }
  };

  const first = await attemptOnce(timeoutMs);
  if (first?.audio) {
    return first;
  }

  const remainingMs = timeoutMs - (Date.now() - startedAt);
  if (remainingMs >= 1600) {
    await new Promise((r) => globalThis.setTimeout(r, 150));
    const retry = await attemptOnce(Math.max(1200, remainingMs - 150));
    if (retry) {
      return retry;
    }
  }

  return first ?? { audio: null, mimeType: null };
}

export async function transcribeCallInSmart(
  audioBase64: string,
  mimeType: string,
): Promise<{ transcript: string; error?: string }> {
  if (!hasBackendApi()) {
    return { transcript: "" };
  }
  try {
    const res = await fetch(apiUrl("/api/transcribe-callin"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ audioBase64, mimeType }),
    });
    if (!res.ok) {
      return { transcript: "" };
    }
    const data = (await res.json()) as { transcript?: string; error?: string };
    return {
      transcript: typeof data.transcript === "string" ? data.transcript : "",
      ...(data.error ? { error: data.error } : {}),
    };
  } catch {
    return { transcript: "" };
  }
}

export async function createStationSnapshotSmart(
  payload: ShareSnapshotPayload,
): Promise<{ id: string } | null> {
  if (!hasBackendApi()) return null;
  try {
    const res = await fetch(apiUrl("/api/snapshots"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { id?: string };
    return typeof data.id === "string" && data.id ? { id: data.id } : null;
  } catch {
    return null;
  }
}

export async function fetchStationSnapshotSmart(
  id: string,
): Promise<ShareSnapshotPayload | null> {
  if (!hasBackendApi() || !id.trim()) return null;
  try {
    const res = await fetch(apiUrl(`/api/snapshots/${encodeURIComponent(id.trim())}`));
    if (!res.ok) return null;
    return (await res.json()) as ShareSnapshotPayload;
  } catch {
    return null;
  }
}

export async function createLiveRoomSmart(
  initialState: Omit<LiveRoomState, "roomId" | "listenerCount" | "updatedAt">,
): Promise<{ roomId: string; hostKey: string; state: LiveRoomState } | null> {
  if (!hasBackendApi()) return null;
  try {
    const res = await fetch(apiUrl("/api/rooms"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(initialState),
    });
    if (!res.ok) return null;
    return (await res.json()) as {
      roomId: string;
      hostKey: string;
      state: LiveRoomState;
    };
  } catch {
    return null;
  }
}

export async function fetchLiveRoomSmart(
  roomId: string,
): Promise<LiveRoomState | null> {
  if (!hasBackendApi() || !roomId.trim()) return null;
  try {
    const res = await fetch(apiUrl(`/api/rooms/${encodeURIComponent(roomId.trim())}`));
    if (!res.ok) return null;
    return (await res.json()) as LiveRoomState;
  } catch {
    return null;
  }
}

export async function fetchPublicRoomsSmart(): Promise<import("../types").PublicRoomSummary[]> {
  if (!hasBackendApi()) return [];
  try {
    const res = await fetch(apiUrl("/api/rooms/public"));
    if (!res.ok) return [];
    const data = (await res.json()) as {
      rooms?: import("../types").PublicRoomSummary[];
    };
    return Array.isArray(data.rooms) ? data.rooms : [];
  } catch {
    return [];
  }
}

export function resolveWebSocketUrl(wsPath = "/ws/room"): string {
  const configured = getApiBaseUrl();
  if (configured) {
    const url = new URL(configured);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    url.pathname = wsPath;
    url.search = "";
    return url.toString();
  }
  const loc = window.location;
  const proto = loc.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${loc.host}${wsPath}`;
}

export async function lookupYoutubeMatchSmart(
  title: string,
  artist: string,
  options?: { excludeIds?: string[]; fallback?: boolean },
): Promise<{ videoId?: string | null; candidates?: string[]; durationSec?: number | null } | null> {
  if (!hasBackendApi()) return null;
  try {
    const res = await fetch(apiUrl("/api/youtube-match"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        artist,
        ...(options?.excludeIds?.length ? { excludeIds: options.excludeIds } : {}),
        ...(options?.fallback ? { fallback: true } : {}),
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        videoId?: string | null;
        candidates?: string[];
        durationSec?: number | null;
      };
      if (data?.videoId) return data;
    }
    return null;
  } catch {
    return null;
  }
}

export async function fetchAutoDjSmart(payload: {
  recentTracks: Array<{
    title: string;
    artist: string;
    genre?: string;
    year?: string;
  }>;
  stationName?: string;
  customVibe?: string;
  count?: number;
}): Promise<Track[]> {
  if (!hasBackendApi()) return [];
  try {
    const res = await fetch(apiUrl("/api/autodj"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = (await res.json()) as { tracks?: Track[] };
      if (Array.isArray(data.tracks) && data.tracks.length > 0) {
        return data.tracks;
      }
    }
    return [];
  } catch {
    return [];
  }
}

export async function curateOrbSmart(payload: {
  favoriteSongs: string[];
  mood: string;
  mixFlavor?: string;
  tempoEnergy?: string;
  artistDiscovery?: string;
  count: number;
  stationName?: string;
  excludeTitles?: string[];
  matchPillars?: Array<"age" | "artist" | "genre" | "sound" | "tempo">;
}): Promise<{
  tracks: Track[];
  note: string;
  stationTitle: string;
  dnaSummary?: {
    ageLabel: string;
    artistLabel: string;
    genreLabel: string;
    soundLabel: string;
    tempoLabel?: string;
  };
  error?: string;
}> {
  if (hasBackendApi()) {
    try {
      const response = await fetch(apiUrl("/api/orb-curate"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json()) as {
        tracks?: Track[];
        note?: string;
        stationTitle?: string;
        dnaSummary?: {
          ageLabel: string;
          artistLabel: string;
          genreLabel: string;
          soundLabel: string;
          tempoLabel?: string;
        };
        error?: string;
      };
      if (response.ok && Array.isArray(data.tracks) && data.tracks.length > 0) {
        return {
          tracks: data.tracks,
          note: data.note || `Curated ${data.tracks.length} tracks around your picks.`,
          stationTitle: data.stationTitle || "Aurora Crate",
          dnaSummary: data.dnaSummary,
        };
      }
      if (!isNativeApp()) {
        throw new Error(
          data.error ||
            "No matching playable tracks turned up for that combo. Try adjusting your scene or direction.",
        );
      }
    } catch (err) {
      if (!isNativeApp()) throw err;
    }
  }

  const excluded = new Set(
    (payload.excludeTitles ?? []).map((s) => s.toLowerCase()),
  );
  const picked: Track[] = [];
  const seen = new Set<string>();

  for (const fav of payload.favoriteSongs) {
    const resolved = await resolveLineDirect(fav, picked.length);
    const key = `${resolved.title.toLowerCase()}::${resolved.artist.toLowerCase()}`;
    if (resolved.matched && !seen.has(key)) {
      seen.add(key);
      picked.push(resolved);
    }
  }

  const discoveryQueries = [
    ...payload.favoriteSongs.map((s) => parseSongLine(s).artist).filter(Boolean),
    `${payload.mood} ${payload.mixFlavor || ""}`.trim(),
    payload.mixFlavor || "indie pop classics",
  ].filter(Boolean);

  for (const q of discoveryQueries) {
    if (picked.length >= payload.count) break;
    const results = await queryItunesDirect(q, 10);
    for (const item of results) {
      const track = mapItunesToTrack(item, picked.length, "orb");
      const key = `${track.title.toLowerCase()}::${track.artist.toLowerCase()}`;
      const labelKey = `${track.artist} - ${track.title}`.toLowerCase();
      if (!track.preview || seen.has(key) || excluded.has(labelKey)) continue;
      seen.add(key);
      picked.push(track);
      if (picked.length >= payload.count) break;
    }
  }

  if (picked.length === 0) {
    throw new Error(
      "No matching playable tracks turned up for that combo. Try adjusting your scene or direction.",
    );
  }

  const slice = picked.slice(0, payload.count);

  return {
    tracks: slice,
    note: `Curated ${slice.length} playable tracks for your ${payload.mood || "custom"} mood.`,
    stationTitle: `${payload.mood || "Aurora"} Radio`,
  };
}

export async function previewHostVoiceSmart(
  host: HostPersona,
  stationName: string,
): Promise<{ audio: string | null; mimeType: string | null }> {
  if (!hasBackendApi()) {
    return { audio: null, mimeType: null };
  }
  const response = await fetch(apiUrl("/api/voice-preview"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      host,
      stationName: stationName.trim() || "AIRROOM",
    }),
  });
  if (!response.ok) {
    return { audio: null, mimeType: null };
  }
  const data = (await response.json()) as {
    audio?: string | null;
    mimeType?: string | null;
  };
  return {
    audio: data.audio ?? null,
    mimeType: data.mimeType ?? null,
  };
}

export async function lookupDiscArtSmart(params: {
  artist: string;
  title: string;
  album: string;
  fast?: boolean;
}): Promise<unknown | null> {
  if (!hasBackendApi()) return null;
  try {
    const qs = new URLSearchParams({
      artist: params.artist,
      title: params.title,
      album: params.album,
      ...(params.fast ? { fast: "1" } : {}),
    });
    const res = await fetch(apiUrl(`/api/disc-art?${qs.toString()}`));
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function fetchDesktopDownloadInfo(): Promise<{
  available?: boolean;
  url?: string;
  filename?: string;
  sizeBytes?: number;
} | null> {
  if (isNativeApp()) return null;
  try {
    const res = await fetch(apiUrl("/api/desktop-download"));
    if (!res.ok) return null;
    return (await res.json()) as {
      available?: boolean;
      url?: string;
      filename?: string;
      sizeBytes?: number;
    };
  } catch {
    return null;
  }
}

export async function fetchDailyRecordStoreSmart(payload: {
  dateKey: string;
  tasteProfile: StudentTasteProfile;
  ownedCollectionIds: string[];
  ownedAlbumKeys?: string[];
  previousBuys?: DailyStorePurchaseSignal[];
  librarySignals?: DailyStoreLibrarySignal;
  forceRefresh?: boolean;
  refreshCount?: number;
  excludeCollectionIds?: string[];
}): Promise<{ dateKey: string; offers: RecordStoreOffer[] }> {
  const res = await fetch(apiUrl("/api/record-store/daily"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as {
    dateKey?: string;
    offers?: RecordStoreOffer[];
    error?: string;
  };
  if (!res.ok || !Array.isArray(data.offers)) {
    throw new Error(data.error || "Could not load today's Record Store selection.");
  }
  return {
    dateKey: data.dateKey || payload.dateKey,
    offers: data.offers,
  };
}

export async function searchRecordStoreArtistsSmart(
  query: string,
  limit = 8,
  signal?: AbortSignal,
): Promise<RecordStoreArtistResult[]> {
  const cleaned = query.trim().slice(0, 120);
  if (!cleaned) return [];
  const res = await fetch(apiUrl("/api/record-store/artists"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: cleaned, limit }),
    signal,
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { artists?: RecordStoreArtistResult[] };
  return Array.isArray(data.artists) ? data.artists : [];
}

export async function fetchRecordStoreArtistCatalogSmart(params: {
  artistId?: string;
  artistName?: string;
  limit?: number;
  signal?: AbortSignal;
}): Promise<{ albums: RecordStoreOffer[]; singles: RecordStoreOffer[] }> {
  const res = await fetch(apiUrl("/api/record-store/artist-albums"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      artistId: params.artistId,
      artistName: params.artistName,
      limit: params.limit ?? 24,
    }),
    signal: params.signal,
  });
  if (!res.ok) return { albums: [], singles: [] };
  const data = (await res.json()) as {
    albums?: RecordStoreOffer[];
    singles?: RecordStoreOffer[];
  };
  return {
    albums: Array.isArray(data.albums) ? data.albums : [],
    singles: Array.isArray(data.singles) ? data.singles : [],
  };
}

export async function fetchRecordStoreArtistAlbumsSmart(params: {
  artistId?: string;
  artistName?: string;
  limit?: number;
  signal?: AbortSignal;
}): Promise<RecordStoreOffer[]> {
  const { albums } = await fetchRecordStoreArtistCatalogSmart(params);
  return albums;
}

export async function searchRecordStoreAlbumsSmart(
  query: string,
  limit = 8,
  signal?: AbortSignal,
): Promise<RecordStoreOffer[]> {
  const cleaned = query.trim().slice(0, 120);
  if (!cleaned) return [];
  const res = await fetch(apiUrl("/api/record-store/search"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: cleaned, limit }),
    signal,
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { albums?: RecordStoreOffer[] };
  return Array.isArray(data.albums) ? data.albums : [];
}

export async function searchRecordStoreSinglesSmart(
  query: string,
  limit = 8,
  signal?: AbortSignal,
): Promise<RecordStoreSingleResult[]> {
  const cleaned = query.trim().slice(0, 120);
  if (!cleaned) return [];
  if (hasBackendApi()) {
    try {
      const res = await fetch(apiUrl("/api/record-store/singles"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: cleaned, limit }),
        signal,
      });
      if (res.ok) {
        const data = (await res.json()) as { singles?: RecordStoreSingleResult[] };
        if (Array.isArray(data.singles)) return data.singles;
      }
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") throw err;
    }
  }

  const items = await queryItunesDirect(cleaned, Math.min(25, limit * 3), signal);
  const seen = new Set<string>();
  const out: RecordStoreSingleResult[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const title = item.trackName?.trim() || "";
    const artist = item.artistName?.trim() || "";
    if (!title || !artist) continue;
    const key = `${normalizeText(artist)}::${normalizeText(title)}`;
    if (!key || seen.has(key)) continue;
    seen.add(key);

    const cid = item.collectionId
      ? String(item.collectionId)
      : `single-${item.trackId || i}`;
    const tc =
      typeof item.trackCount === "number" && item.trackCount >= 1 && item.trackCount <= 50
        ? item.trackCount
        : 1;
    const track = mapItunesToTrack(item, i, `album-${cid}`);
    out.push({
      track,
      offer: {
        offerId: `wildcard-single-${cid}-${item.trackId || i}`,
        collectionId: cid,
        title: (item.collectionName || title).trim().slice(0, 160),
        artist: artist.slice(0, 160),
        year: track.year,
        genre: track.genre || "Music",
        art: track.art,
        trackCount: tc,
        tracks: tc === 1 ? [track] : [],
        pressing: {
          pressingType: null,
          primaryHex: "#16121F",
          secondaryHex: null,
          colors: ["#16121F"],
          patternType: "solid",
          finish: "opaque",
          splatterColors: null,
          splatterStyle: null,
          isTranslucent: false,
          editionLabel: "Classic Black 180g",
        },
        price: tc === 1 ? 5 : tc === 2 ? 10 : tc === 3 ? 15 : tc <= 8 ? 40 : tc >= 16 ? 50 : 45,
        rationale:
          tc <= 3 ? `Single release · ${artist}` : `Single track from "${item.collectionName || title}"`,
        isWildcardSlot: true,
      },
    });
    if (out.length >= limit) break;
  }
  return out;
}

export async function fetchAlbumEditionSmart(params: {
  collectionId?: string;
  title?: string;
  artist?: string;
  isWildcard?: boolean;
  enrichYoutube?: boolean;
}): Promise<RecordStoreOffer> {
  const res = await fetch(apiUrl("/api/record-store/album"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as { album?: RecordStoreOffer; error?: string };
  if (!res.ok || !data.album) {
    throw new Error(data.error || "Could not load full album tracklist.");
  }
  return data.album;
}

export async function fetchWeeklyWrappedInsightsSmart(
  summary: WeeklyWrappedSummary,
  signal?: AbortSignal,
): Promise<WeeklyWrappedAiInsights> {
  if (!hasBackendApi()) {
    throw new Error("Weekly Wrapped AI analytics require an active server connection.");
  }
  const res = await fetch(apiUrl("/api/weekly-wrapped"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ summary }),
    signal,
  });
  const data = (await res.json()) as {
    insights?: WeeklyWrappedAiInsights;
    error?: string;
  };
  if (!res.ok || !data.insights) {
    throw new Error(data.error || "Could not load AI study analytics.");
  }
  return data.insights;
}
