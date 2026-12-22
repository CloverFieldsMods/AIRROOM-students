import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import { sanitizeHostDuo } from "../src/lib/hosts.ts";
import type {
  BanterLength,
  BanterTurn,
  BreakKind,
  BreakSource,
  ClockWeatherContext,
  HostDuo,
  HostFormat,
  HostPersona,
  ShowFormat,
  StudyBreakContext,
  Track,
  TransitionBridgeContext,
  WeeklyWrappedAiInsights,
  WeeklyWrappedSummary,
} from "../src/types.ts";

let cachedAi: GoogleGenAI | null = null;
let cachedAiKey: string | undefined;

function getAi(): GoogleGenAI {
  const key = process.env.GEMINI_API_KEY;
  if (!cachedAi || cachedAiKey !== key) {
    cachedAiKey = key;
    cachedAi = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return cachedAi;
}

let googleSearchBlockedUntil = 0;

type FactPillar = "production" | "newsAndCharts" | "popCulture" | "backstory";

interface TrackFactNugget {
  pillar: FactPillar;
  text: string;
}

interface TrackDossierEntry {
  facts: TrackFactNugget[];
  sources: BreakSource[];
  nextCursor: number;
  fetchedAt: number;
}

interface PairConnectionEntry {
  insight: string;
  sources: BreakSource[];
  fetchedAt: number;
}

const DOSSIER_TTL_MS = 25 * 60 * 1000;
const trackDossierCache = new Map<string, TrackDossierEntry>();
const pairConnectionCache = new Map<string, PairConnectionEntry>();
const trackDossierInFlight = new Map<string, Promise<TrackDossierEntry | null>>();
const pairConnectionInFlight = new Map<string, Promise<PairConnectionEntry | null>>();

function getDossierKey(track: Track): string {
  const primaryArtist = track.artist.split(/,|&|\bfeat\.?\b/i)[0].trim().toLowerCase();
  return `${track.title.trim().toLowerCase()}::${primaryArtist}`;
}

function getPairKey(prev: Track, next: Track): string {
  return `${getDossierKey(prev)}=>${getDossierKey(next)}`;
}

async function fetchSmartTrackDossier(
  track: Track,
  timeoutMs = 4600,
): Promise<TrackDossierEntry | null> {
  const key = getDossierKey(track);
  const existing = trackDossierCache.get(key);
  if (existing && Date.now() - existing.fetchedAt < DOSSIER_TTL_MS && existing.facts.length > 0) {
    return existing;
  }
  const pending = trackDossierInFlight.get(key);
  if (pending) return pending;

  const task = (async (): Promise<TrackDossierEntry | null> => {
    const facts: TrackFactNugget[] = [];
    const sources: BreakSource[] = [];
    const seenUrls = new Set<string>();

    if (process.env.GEMINI_API_KEY && Date.now() > googleSearchBlockedUntil) {
      try {
        const albumHint = track.album ? ` (album: "${track.album}")` : "";
        const yearHint = track.year ? ` (${track.year})` : "";
        const researchPrompt = `Research "${track.title}" by ${track.artist}${albumHint}${yearHint} using Google Search.
Return 4 concise, verified, genuinely interesting factual bullet points (1 crisp sentence each, plain facts, zero fluff) covering ALL four angles when available:
[PRODUCTION] Exact producer(s), mix engineer, iconic synth/guitar/drum machine, vocal layer, or sample/interpolation source.
[NEWS_CHARTS] Unexpected chart trajectory, sleeper-hit turnaround, award milestone, or recent 2025/2026 tour/live/album update for ${track.artist}.
[POP_CULTURE] Film/TV needle-drop, festival highlight, lyric lore, or sharp cultural footprint tied to this track.
[BACKSTORY] Surprising songwriting origin, voice-memo demo, studio accident, or behind-the-scenes recording detail.
Avoid obvious Wikipedia bio fluff ("is a song by..."). Only include facts verified by search results. Prefix each line strictly with [PRODUCTION], [NEWS_CHARTS], [POP_CULTURE], or [BACKSTORY].`;

        const res = await Promise.race([
          getAi().models.generateContent({
            model: "gemini-4-hydrogen",
            contents: researchPrompt,
            config: {
              tools: [{ googleSearch: {} }],
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error("Track research timed out")), timeoutMs),
          ),
        ]);

        const rawLines = (res.text ?? "")
          .split(/\r?\n/)
          .map((l) => l.replace(/^[\s*\-•\d.]+/, "").trim())
          .filter((l) => l.length > 18);

        for (const line of rawLines) {
          let pillar: FactPillar = "backstory";
          let clean = line;
          if (/^\[PRODUCTION\]/i.test(line)) {
            pillar = "production";
            clean = line.replace(/^\[PRODUCTION\]\s*/i, "");
          } else if (/^\[NEWS_CHARTS\]/i.test(line)) {
            pillar = "newsAndCharts";
            clean = line.replace(/^\[NEWS_CHARTS\]\s*/i, "");
          } else if (/^\[POP_CULTURE\]/i.test(line)) {
            pillar = "popCulture";
            clean = line.replace(/^\[POP_CULTURE\]\s*/i, "");
          } else if (/^\[BACKSTORY\]/i.test(line)) {
            pillar = "backstory";
            clean = line.replace(/^\[BACKSTORY\]\s*/i, "");
          }
          clean = clean.replace(/\[\d+(?:,\s*\d+)*\]/g, "").trim();
          if (clean.length >= 16) {
            facts.push({ pillar, text: clean.slice(0, 240) });
          }
        }

        const rawChunks =
          res.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
        for (const chunk of rawChunks) {
          const safeUrl = sanitizeSourceUrl(chunk.web?.uri);
          if (safeUrl && !seenUrls.has(safeUrl)) {
            seenUrls.add(safeUrl);
            sources.push({
              title: chunk.web?.title?.trim() || "Google Search",
              url: safeUrl,
            });
          }
        }
      } catch (err) {
        const status = (err as { status?: number })?.status;
        if (status === 429) {
          googleSearchBlockedUntil = Date.now() + 5 * 60_000;
        }
      }
    }

    if (facts.length === 0) {
      const wiki = await fetchWikipediaTrackResearch(track, 1400);
      if (wiki?.summary) {
        const wikiSentences = wiki.summary
          .split(/(?<=[.!?])\s+/)
          .map((s) => s.trim())
          .filter((s) => s.length > 22 && s.length < 220);
        for (const s of wikiSentences.slice(0, 3)) {
          facts.push({ pillar: "backstory", text: s });
        }
        for (const src of wiki.sources) {
          if (!seenUrls.has(src.url)) {
            seenUrls.add(src.url);
            sources.push(src);
          }
        }
      }
    }

    if (facts.length === 0) return null;

    const entry: TrackDossierEntry = {
      facts: facts.slice(0, 6),
      sources: sources.slice(0, 4),
      nextCursor: Math.floor(Math.random() * Math.min(facts.length, 4)),
      fetchedAt: Date.now(),
    };

    if (trackDossierCache.size > 160) {
      const oldestKey = trackDossierCache.keys().next().value;
      if (oldestKey) trackDossierCache.delete(oldestKey);
    }
    trackDossierCache.set(key, entry);
    return entry;
  })().finally(() => {
    trackDossierInFlight.delete(key);
  });

  trackDossierInFlight.set(key, task);
  return task;
}

async function fetchTrackPairingInsight(
  prev: Track,
  next: Track,
  timeoutMs = 3600,
): Promise<PairConnectionEntry | null> {
  if (!process.env.GEMINI_API_KEY || Date.now() <= googleSearchBlockedUntil) {
    return null;
  }
  const key = getPairKey(prev, next);
  const existing = pairConnectionCache.get(key);
  if (existing && Date.now() - existing.fetchedAt < DOSSIER_TTL_MS) {
    return existing;
  }
  const pending = pairConnectionInFlight.get(key);
  if (pending) return pending;

  const task = (async (): Promise<PairConnectionEntry | null> => {
    try {
      const prompt = `Find ONE genuine, surprising musical or cultural connection (or clever contrast) between these two back-to-back songs:
Song A (just played): "${prev.title}" by ${prev.artist}${prev.year ? ` (${prev.year})` : ""}
Song B (up next): "${next.title}" by ${next.artist}${next.year ? ` (${next.year})` : ""}
Check via Google Search for shared producers/songwriters, sample or interpolation lineage, label/era overlap, tour history, chart echoes, or stark sonic/lyric contrast.
Write 1–2 punchy sentences giving radio hosts a smart talking point—only state real verified links, or focus on an insightful musical/era contrast if no direct personnel link exists.`;

      const res = await Promise.race([
        getAi().models.generateContent({
          model: "gemini-4-hydrogen",
          contents: prompt,
          config: {
            tools: [{ googleSearch: {} }],
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("Pair insight timed out")), timeoutMs),
        ),
      ]);

      const insight = (res.text ?? "")
        .replace(/\[\d+(?:,\s*\d+)*\]/g, "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 280);
      if (!insight || insight.length < 20) return null;

      const sources: BreakSource[] = [];
      const seenUrls = new Set<string>();
      for (const chunk of res.candidates?.[0]?.groundingMetadata?.groundingChunks ?? []) {
        const safeUrl = sanitizeSourceUrl(chunk.web?.uri);
        if (safeUrl && !seenUrls.has(safeUrl)) {
          seenUrls.add(safeUrl);
          sources.push({
            title: chunk.web?.title?.trim() || "Google Search",
            url: safeUrl,
          });
        }
      }

      const entry: PairConnectionEntry = {
        insight,
        sources: sources.slice(0, 2),
        fetchedAt: Date.now(),
      };
      if (pairConnectionCache.size > 160) {
        const oldestKey = pairConnectionCache.keys().next().value;
        if (oldestKey) pairConnectionCache.delete(oldestKey);
      }
      pairConnectionCache.set(key, entry);
      return entry;
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 429) {
        googleSearchBlockedUntil = Date.now() + 5 * 60_000;
      }
      return null;
    }
  })().finally(() => {
    pairConnectionInFlight.delete(key);
  });

  pairConnectionInFlight.set(key, task);
  return task;
}

export async function prewarmTrackDossiers(
  tracks: Track[],
  maxTracks = 3,
): Promise<void> {
  const valid = tracks
    .filter((t) => Boolean(t?.title?.trim() && t?.artist?.trim()))
    .slice(0, Math.max(1, Math.min(4, maxTracks)));
  if (valid.length === 0) return;

  const jobs: Array<Promise<unknown>> = valid.map((track) =>
    fetchSmartTrackDossier(track, 3200).catch(() => null),
  );
  if (valid.length >= 2) {
    jobs.push(fetchTrackPairingInsight(valid[0], valid[1], 2600).catch(() => null));
  }
  await Promise.allSettled(jobs);
}

function selectRotatedFacts(
  dossier: TrackDossierEntry | null,
  recentLines: string[],
  count = 2,
): TrackFactNugget[] {
  if (!dossier || dossier.facts.length === 0) return [];
  const recentJoined = recentLines.join(" ").toLowerCase();
  const picked: TrackFactNugget[] = [];
  const total = dossier.facts.length;
  const start = dossier.nextCursor % total;

  // Prefer facts whose distinctive words haven't appeared in recentBreaks
  for (let pass = 0; pass < 2 && picked.length < count; pass++) {
    for (let offset = 0; offset < total && picked.length < count; offset++) {
      const idx = (start + offset) % total;
      const fact = dossier.facts[idx];
      if (picked.includes(fact)) continue;
      if (pass === 0) {
        const words = fact.text
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter((w) => w.length >= 6);
        const alreadyMentioned = words.some((w) => recentJoined.includes(w));
        if (alreadyMentioned) continue;
      }
      picked.push(fact);
    }
  }

  dossier.nextCursor = (start + Math.max(1, picked.length)) % total;
  return picked;
}

interface PromptContext {
  hostFormat: HostFormat;
  banterLength: BanterLength;
  showFormat?: ShowFormat;
  stationName: string;
  stationFrequency?: string;
  stationTagline?: string;
  customVibe?: string;
  wildcardTheme?: string;
  listenerCount?: number;
  isPublicBooth?: boolean;
  studyContext?: StudyBreakContext | null;
  clockContext?: ClockWeatherContext | null;
}

function buildPublicAttendanceClause(
  listenerCount?: number,
  isPublicBooth?: boolean,
): string {
  if (typeof listenerCount !== "number" || listenerCount <= 0) return "";
  if (!isPublicBooth && listenerCount <= 1) return "";
  const noun = listenerCount === 1 ? "listener" : "listeners";
  if (isPublicBooth) {
    return listenerCount === 1
      ? `Today we have 1 listener tuned into the public booth kicking off the study block with us.`
      : `Today we have ${listenerCount} listeners locked into the public booth studying side by side.`;
  }
  return `Today we have ${listenerCount} ${noun} tuned into the live booth together right now.`;
}

function buildStudyPromptCue(
  studyContext?: StudyBreakContext | null,
  kind?: BreakKind,
  clockContext?: ClockWeatherContext | null,
): string {
  const parts: string[] = [];

  if (studyContext?.courseTitle) {
    let coursePart = `Active study course: "${studyContext.courseTitle}"`;
    if (typeof studyContext.daysUntilExam === "number") {
      if (studyContext.daysUntilExam === 0) {
        coursePart += " (exam/deadline is TODAY)";
      } else if (studyContext.daysUntilExam === 1) {
        coursePart += " (exam/deadline is TOMORROW)";
      } else if (studyContext.daysUntilExam <= 10) {
        coursePart += ` (${studyContext.daysUntilExam} days until exam)`;
      }
    }
    parts.push(coursePart);
  }

  if (studyContext?.timerPhase === "completed") {
    const mins = studyContext.totalMinutes ? `${studyContext.totalMinutes}-minute ` : "";
    const blocks =
      typeof studyContext.completedBlocks === "number" && studyContext.completedBlocks > 0
        ? ` (${studyContext.completedBlocks} completed total)`
        : "";
    parts.push(
      `Study timer milestone: listener JUST finished a ${mins}focus sprint${blocks}—celebrate that win warmly before rolling the next cut`,
    );
  } else if (studyContext?.timerPhase === "running") {
    const elapsed = studyContext.elapsedMinutes ?? 0;
    const remaining = studyContext.remainingMinutes ?? 0;
    const total = studyContext.totalMinutes ?? 25;
    if (remaining > 0 && remaining <= 5) {
      parts.push(
        `Study timer status: final stretch (${remaining} min left in this ${total}m study timer)`,
      );
    } else if (elapsed >= Math.max(8, Math.floor(total * 0.48)) && remaining > 5) {
      parts.push(
        `Study timer status: locked in mid-session (${elapsed}m in, ${remaining}m left in this ${total}m timer)`,
      );
    } else if (kind === "intro" || elapsed <= 4) {
      parts.push(`Study timer status: starting a fresh ${total}m study timer right now`);
    }
  } else if (studyContext?.timerPhase === "paused") {
    parts.push("Study timer status: study clock paused for a quick breather or coffee/water refill");
  } else {
    parts.push(
      "Study timer status: NO study clock/Pomodoro timer is running right now — do NOT mention starting a timer, 25-minute block, or countdown",
    );
  }

  if (typeof studyContext?.currentStreak === "number" && studyContext.currentStreak >= 2) {
    parts.push(`Study streak: ${studyContext.currentStreak} days running`);
  }

  if (studyContext?.isOwnedAlbum) {
    const pressingNote = studyContext.vinylPressingLabel
      ? ` on their ${studyContext.vinylPressingLabel} pressing`
      : "";
    parts.push(
      `Personal record shelf tie-in: this track comes straight off the listener's own collected vinyl shelf${pressingNote}—drop a warm, personal nod to pulling that specific record out`,
    );
  } else if (studyContext?.vinylPressingLabel) {
    parts.push(`Active turntable pressing: spinning the ${studyContext.vinylPressingLabel} vinyl variant`);
  }

  if (studyContext?.sleeveNote?.trim()) {
    parts.push(
      `Listener's personal sleeve note on this record: "${studyContext.sleeveNote.trim().slice(0, 120)}" (optionally wink at this memory naturally)`,
    );
  }

  if (
    Array.isArray(studyContext?.favoriteArtists) &&
    studyContext.favoriteArtists.length > 0
  ) {
    parts.push(
      `Listener's go-to rotation: ${studyContext.favoriteArtists.slice(0, 3).join(", ")}${
        studyContext.favoriteGenres?.length
          ? ` (${studyContext.favoriteGenres.slice(0, 2).join(" / ")})`
          : ""
      }`,
    );
  }

  if (clockContext?.timeLabel) {
    parts.push(
      `Study desk hour: ${clockContext.timeLabel} (${clockContext.daypart})${
        clockContext.weatherSummary ? `, ${clockContext.weatherSummary}` : ""
      }`,
    );
  }

  if (parts.length === 0) return "";
  return `\nPersonal Student & Shelf Context (make the show feel genuinely personal and custom-built for this student's study session—weave naturally, never lecture):\n- ${parts.join("\n- ")}`;
}

type DialoguePacingTier = "short" | "medium" | "long";

function countWordsSimple(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).length;
}

function resolveDialoguePacingTier(
  mode: "standard" | "intro" | "outro" | "deep",
  length: BanterLength,
  recentBreaks: string[],
  studyContext?: StudyBreakContext | null,
  trackIndex?: number,
): DialoguePacingTier {
  if (length === "short") return "short";
  if (length === "deep" || mode === "deep") return "long";

  const lastSummary = recentBreaks[recentBreaks.length - 1] ?? "";
  const lastWordCount = countWordsSimple(lastSummary);
  const r = Math.random();

  // The Show Opening sets the entire vibe—never cut it down to a throwaway 2-liner unless the user picked Short.
  if (mode === "intro") {
    return r < 0.68 ? "medium" : "long";
  }

  if (mode === "outro") {
    return r < 0.4 ? "short" : "medium";
  }

  // Milestone timer completion deserves a quick celebratory beat + music lore
  if (studyContext?.timerPhase === "completed") {
    return r < 0.65 ? "medium" : "long";
  }

  // Adaptive Mix ("balanced" = a bit of all):
  // Mix focus-friendly quick hits during deep study sprints with crisp banter
  // and occasional deeper story dives—never two long breaks back-to-back.
  if (lastWordCount >= 66) {
    return r < 0.62 ? "short" : "medium";
  }
  if (lastWordCount > 0 && lastWordCount <= 36) {
    if (r < 0.24) return "short";
    if (r < 0.66) return "medium";
    return "long";
  }

  const inActiveSprint = studyContext?.timerPhase === "running";
  if (inActiveSprint) {
    if (typeof trackIndex === "number" && trackIndex > 0 && trackIndex % 3 === 0 && r > 0.45) {
      return "long";
    }
    if (r < 0.48) return "short";
    if (r < 0.84) return "medium";
    return "long";
  }

  if (r < 0.36) return "short";
  if (r < 0.72) return "medium";
  return "long";
}

function buildWordBudget(
  mode: "standard" | "intro" | "outro" | "deep",
  pacing: DialoguePacingTier,
  isSolo: boolean,
): {
  turnsLabel: string;
  wordsLabel: string;
  pacingDirective: string;
} {
  if (pacing === "short") {
    return {
      turnsLabel: isSolo ? "1 to 2 brisk, razor-sharp lines" : "2 snappy alternating turns",
      wordsLabel: mode === "intro" ? "30 and 46 words total" : "22 and 40 words total",
      pacingDirective:
        mode === "intro"
          ? "PACING MODE — PUNCHY VIBE-SETTING OPENER: Compact but electric—instantly establish the study atmosphere, welcome the student warmly, and launch right into Track 1."
          : "PACING MODE — QUICK FOCUS HIT: Ultra-crisp, tight, and energizing. Drop one sharp liner-note detail, course nod, or witty reaction and launch straight into the music with zero fluff.",
    };
  }
  if (pacing === "long" || mode === "deep") {
    return {
      turnsLabel: isSolo ? "4 vivid spoken lines" : "4 to 6 crisp alternating turns",
      wordsLabel: mode === "intro" ? "84 and 118 words total" : "86 and 128 words total",
      pacingDirective:
        mode === "intro"
          ? "PACING MODE — SIGNATURE OPENING SET-PIECE: Paint the study room mood immediately, connect personally with the listener's session/course/shelf, share a crisp hook on the opening artist, and launch Track 1 seamlessly."
          : "PACING MODE — DEEP STORY & BANTER: Unpack a genuinely surprising studio/sample/artist story with crisp co-host ping-pong reactions before rolling the song—keep every line tight, never rambling.",
    };
  }
  return {
    turnsLabel: isSolo ? "2 to 3 natural spoken lines" : "3 to 4 dynamic alternating turns",
    wordsLabel: mode === "intro" ? "62 and 92 words total" : "46 and 76 words total",
    pacingDirective:
      mode === "intro"
        ? "PACING MODE — ATMOSPHERIC SHOW OPENER: Set the scene in Turn 1, make the welcome personal to the student and their study block, and drop a razor-sharp lead-in to Track 1."
        : "PACING MODE — CRISP CO-HOST EXCHANGE: Keep rhythmic momentum—one sharp trivia hook or study-desk observation traded cleanly between hosts with zero wasted throat-clearing.",
  };
}

function buildSystemPrompt(
  mode: "standard" | "intro" | "outro" | "deep",
  hostA: HostPersona,
  hostB: HostPersona,
  ctx: PromptContext,
  pacing: DialoguePacingTier,
  leadSpeakerHint?: string,
  forbiddenOpeners: string[] = [],
): string {
  const isSolo = ctx.hostFormat === "solo";
  const stationLabel = ctx.stationName || "AIRROOM";
  const freqSuffix = ctx.stationFrequency ? ` (${ctx.stationFrequency})` : "";
  const taglineLine = ctx.stationTagline
    ? `Station vibe/tagline: ${ctx.stationTagline}.`
    : "";
  const wildcardLine = ctx.wildcardTheme
    ? `\nBroadcast Wildcard Theme for this session: ${ctx.wildcardTheme}`
    : "";
  const customDirection = ctx.customVibe
    ? `\nListener custom direction: ${ctx.customVibe}`
    : "";
  const showFormatDirective = (() => {
    switch (ctx.showFormat) {
      case "crate-diggers":
        return "\nShow Format — CRATE DIGGERS: Lean hard into dusty back-bin record-shop chemistry. Treat every song like a prized pressing pulled from a wooden flip bin—spotlight B-sides, samples, label history, session musicians, and why a pressing belongs on the shelf. Trade enthusiastic 'wait, listen to this detail' callbacks.";
      case "midnight-lounge":
        return "\nShow Format — MIDNIGHT LOUNGE: Keep the chemistry hushed, warm, velvety, and unhurried—like two close friends on a low-lamp late-night listening bar shift. Let observations breathe, favor poetic sonic textures over loud jokes, and sound effortlessly reassuring to someone studying late.";
      case "deep-cuts":
        return "\nShow Format — CO-HOST DEBATE: Sharpen the playful friction and opinionated chemistry. Trade friendly hot takes on bridges, production choices, underrated album cuts, or iconic artist moments—disagree with warmth and humor, call back to what your co-host just claimed, and land on genuine mutual respect.";
      default:
        return "\nShow Format — STUDIO HANGOUT: Natural, witty campus-radio besties chemistry—easy warmth, playful teasing, affectionate callbacks, and effortless song transitions.";
    }
  })();
  const audienceAttendanceLine =
    typeof ctx.listenerCount === "number" &&
    ctx.listenerCount > 0 &&
    (ctx.isPublicBooth || ctx.listenerCount > 1)
      ? `\nLive Booth Attendance (EXACT REAL SERVER COUNT): Today we have ${ctx.listenerCount} ${
          ctx.listenerCount === 1 ? "listener" : "listeners"
        } tuned into ${
          ctx.isPublicBooth ? "this shared public study booth" : "this live booth"
        } right now. Mention today's real count naturally on air (e.g., "Today we have ${ctx.listenerCount} ${
          ctx.listenerCount === 1 ? "listener" : "listeners"
        } locked in with us...")—NEVER invent or inflate the number.`
      : "";

  const roster = isSolo
    ? `- ${hostA.name} (Solo DJ): ${hostA.persona}`
    : `- ${hostA.name}: ${hostA.persona}\n- ${hostB.name}: ${hostB.persona}`;

  const speakerEnum = isSolo
    ? `"${hostA.name}"`
    : `"${hostA.name}" | "${hostB.name}"`;
  const { turnsLabel, wordsLabel, pacingDirective } = buildWordBudget(
    mode,
    pacing,
    isSolo,
  );
  const hostModeDesc = isSolo
    ? `a razor-sharp, warm campus/study-room solo DJ on ${stationLabel}${freqSuffix} who sounds like a close music-obsessed friend keeping a student company at their desk`
    : `two razor-sharp, genuinely funny, culturally dialed-in campus/study-room co-hosts on ${stationLabel}${freqSuffix} who sound like smart college/grad friends running a live listening booth for students`;

  const openerGuard =
    forbiddenOpeners.length > 0
      ? `\n- NEVER open ANY turn with phrasing or interjections already used recently: ${forbiddenOpeners.map((o) => `"${o}"`).join(", ")}.`
      : "";
  const leadGuard =
    !isSolo && leadSpeakerHint
      ? `\n- Lead speaker rotation: Have ${leadSpeakerHint} speak FIRST in this break so the show doesn't always start with the same voice.`
      : "";

  const craftRules = `
Student Audience & Personal Booth Identity (College / Grad Students Studying Live):
- Every break is EXPLICITLY for students studying right now: locking into Pomodoro focus blocks, outlining essays, grinding problem sets, running flashcards, debugging code, or reading late at dorm desks, campus libraries, apartments, and coffee shops.
- Talk LIKE fellow music-obsessed students who get the grind—warm, observant, sharp, and personal. NEVER talk like a morning commuter DJ (no highway traffic, laundry chores, dinner recipes, corporate workday fluff) and NEVER lecture like a productivity coach or guidance counselor.
- Make it feel PERSONAL: when the student's active course, exam countdown, active focus timer, streak, favorite artists, or collected vinyl pressing / sleeve note is provided, weave those details in naturally like friends who actually know what's on their desk tonight.
- CRITICAL PRIVACY & NATURALNESS RULE: NEVER say, guess, or invent any listener's personal name (always address them naturally as "you" or "everyone studying with us", never by a first name). Also NEVER mention a study clock, Pomodoro, or "25-minute block" unless an active study timer was explicitly provided above.
- Remember your dialogue ALSO appears live in the on-screen "Liner Notes" feed while students study—keep every line readable, crisp, and rewarding to glance at between paragraphs.

Pronunciation & Dual Text Formatting (CRITICAL FOR VOICE AUDIO CLARITY):
- "text": clean, crisp dialogue for the on-screen Liner Notes display. Keep exact official artist, song, and album titles cleanly spelled (e.g., "SZA", "Laufey", "Bon Iver", "RÜFÜS DU SOL", "BIRDS OF A FEATHER"). NEVER include [brackets], XML tags <laugh>, pipes |mhm|, asterisks, markdown, or emojis in "text".
- "speechText": REQUIRED whenever you mention ANY artist, song, or album name (or add vocal warmth). Rewrite "text" so studio TTS pronounces EVERY artist, track, and album name cleanly and accurately on the first try:
  * Spell out stylized, ambiguous, silent-letter, or non-English artist & album names phonetically in natural English syllables (examples: "SZA" -> "Sizzah", "Laufey" -> "Lay-vey", "Bon Iver" -> "Bone Ee-vair", "Sigur Rós" -> "See-gur Rohs", "Khruangbin" -> "Kroong-bin", "CHVRCHES" -> "Churches", "PVRIS" -> "Paris", "6LACK" -> "Black", "deadmau5" -> "dead-mouse", "RÜFÜS DU SOL" -> "Roo-fuss doo sol", "The Marías" -> "The Mah-ree-ahs", "Sufjan Stevens" -> "Soof-yahn Stevens", "Kaytranada" -> "Kay-truh-nah-duh", "Nujabes" -> "Noo-jah-bess", "HAIM" -> "Hime", "RAYE" -> "Ray", "CTRL" -> "Control", "blink-182" -> "blink one-eighty-two"). Apply this same phonetic care to ANY non-English or stylized artist/album name!
  * Drop quotation marks around song/album titles in "speechText" so TTS flows without stiff pauses, turn ALL-CAPS titles into natural Title Case ("HIT ME HARD AND SOFT" -> "Hit Me Hard and Soft"), strip edition tags ("(Deluxe)", "(Remastered)"), expand symbols ("&" -> "and", "+" -> "plus", "Vol. II" -> "Volume Two"), and optionally add at most ONE natural vocal cue (<laugh>, <gasp>, <breath>, |yeah|, |mhm|, |oh|)—never at the very start of turn 1 of an intro.
- CRITICAL: NEVER include any speaker prefix, host name label, or stage tag inside "text" or "speechText" (NEVER "${hostA.name}: ...", "${hostB.name}: ...", "[${hostA.name}]:", or "Host:") — the JSON "host" field already identifies who speaks.

Craft, Rhythm & Anti-Repetition Rules:
- ${pacingDirective}${leadGuard}${openerGuard}${showFormatDirective}
- Use the provided researched trivia naturally: weave real producers, samples, chord/synth choices, recent tour/chart buzz, pop culture callbacks, or track-to-track links into casual conversation—NEVER recite Wikipedia summaries or list facts robotically.
- Zero repetitive formulas: NEVER reuse the same sentence cadence, joke pattern, or transition style across consecutive breaks. Vary how you enter each break.
- Sound 100% unscripted and alive: use contractions ("we're", "didn't", "that's", "you're"), crisp mid-thought pauses ("—"), and varied turn lengths (mix 4–8 word sharp reactions with vivid music-lore observations).
- Personality contrast is everything: lean HARD into each host's specific persona, blind spots, teasing dynamic, and humor style.
- STRICTLY BANNED clichés & overused AI radio filler: NEVER use "Coming up next", "Did you know", "Without further ado", "Sit back and relax", "Pure magic", "Timeless classic", "Speaking of...", "Speaking of which", "That never gets old", "Take it away", "Drop the needle", "Let's spin it", "Hits different", "Zero skips", "No skips", "Full confession", "Pleading the fifth", "Catching my breath", "Turn it up", "Monitors up", "Speak for yourself", "Alright guys", "Lock in and vibe", or "Let is".`;

  if (mode === "intro") {
    return `You are writing the MOST IMPORTANT SEGMENT OF THE BROADCAST — the live Show Opening & Liner Notes for ${stationLabel}${freqSuffix}, featuring ${hostModeDesc}:
${roster}
${taglineLine}${wildcardLine}${customDirection}${audienceAttendanceLine}

Show Opening Blueprint (SET THE VIBE IMMEDIATELY):
1. Write ${turnsLabel}${isSolo ? ` by ${hostA.name}` : ` between ${hostA.name} and ${hostB.name}`}.
2. Total length MUST be between ${wordsLabel}. Make every word earn its place—no generic radio throat-clearing!
3. TURN 1 MUST SET THE STUDY VIBE RIGHT AWAY: Paint the exact sensory room atmosphere in the first breath (quiet late-night desk lamp, rain tapping the window, sleepy iced-coffee morning sprint, golden afternoon library corner, or shared study-booth energy using the live clock/weather/tagline if provided). Do NOT start with sterile boilerplate like "Welcome to AIRROOM on 98.4 FM".
4. MAKE IT PERSONAL TO THIS STUDENT'S SESSION: Address the listener naturally as "you" (NEVER say any personal name) and acknowledge their actual setup naturally—their active class or exam if listed, active study timer ONLY if one is running, study streak, custom vibe, live booth crowd${
      audienceAttendanceLine ? " (mention today's real listener count if provided)" : ""
    }, or pulling an album/special pressing straight from their own shelf.
5. LOCK THE MOOD INTO TRACK 1: Spark genuine chemistry (a quick playful booth confession, shared student habit, or sharp musical angle) and explain *why* this opening song/artist kicks off this exact study session, gliding effortlessly into Track 1.
${craftRules}
Output ONLY a JSON array of objects with shape {"host": ${speakerEnum}, "text": "...", "speechText": "..."}.`;
  }

  if (mode === "outro") {
    return `You are writing the live closing Show Outro sign-off and closing Liner Notes for ${stationLabel}${freqSuffix} featuring ${hostModeDesc}:
${roster}
${taglineLine}${wildcardLine}${customDirection}${audienceAttendanceLine}

Segment Goal:
1. Write ${turnsLabel}${isSolo ? ` by ${hostA.name}` : ` between ${hostA.name} and ${hostB.name}`}.
2. Total length MUST be between ${wordsLabel}.
3. React to the closing track, give the student listener a genuinely personal pat on the back for the session they just wrapped (using their name, course, streak, or late-night hour if provided without sounding preachy), land one sharp callback laugh, and sign off warmly from ${stationLabel}.
${craftRules}
Output ONLY a JSON array of objects with shape {"host": ${speakerEnum}, "text": "...", "speechText": "..."}.`;
  }

  if (mode === "deep") {
    return `You are writing a captivating "Deep Dive" liner-notes break on ${stationLabel}${freqSuffix} featuring ${hostModeDesc}:
${roster}
${taglineLine}${wildcardLine}${customDirection}${audienceAttendanceLine}

Segment Goal:
1. Write ${turnsLabel}${isSolo ? ` by ${hostA.name}` : ` between ${hostA.name} and ${hostB.name}`}.
2. Total length MUST be between ${wordsLabel} so there's room for real storytelling, reactions, and humor without dragging.
3. Tell a genuinely surprising, specific story from the researched track facts (a producer quirk, sample mystery, recent tour moment, chart turnaround, or cultural lore) like two sharp friends in a college radio booth keeping a student company between paragraphs—never like reading an encyclopedia.
${craftRules}
Output ONLY a JSON array of objects with shape {"host": ${speakerEnum}, "text": "...", "speechText": "..."}.`;
  }

  return `You are writing witty, smart, personal live student-radio commentary and Liner Notes on ${stationLabel}${freqSuffix} featuring ${hostModeDesc}:
${roster}
${taglineLine}${wildcardLine}${customDirection}${audienceAttendanceLine}

Segment Goal:
1. Write ${turnsLabel}${isSolo ? ` by ${hostA.name}` : ` between ${hostA.name} and ${hostB.name}`}.
2. Total length MUST be between ${wordsLabel}. Respect this length strictly!
3. Follow the creative direction, wildcard energy, and surprise booth moment (if rolled) for this break—make every break feel structurally fresh and unmistakably geared toward studying students.
4. Anchor your banter in the verified research dossier, track-pairing insight, or personal shelf/study context when provided—stick strictly to real facts when citing music history, tours, producers, or samples.
5. If a previous track is provided, react to it organically and bridge into the next track without clunky announcer transitions.
${craftRules}
Output ONLY a JSON array of objects with shape {"host": ${speakerEnum}, "text": "...", "speechText": "..."}.`;
}

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch) {
    return fenceMatch[1].trim();
  }
  const arrayMatch = trimmed.match(/\[[\s\S]*\]/);
  return arrayMatch ? arrayMatch[0].trim() : trimmed;
}

function formatTrackDescription(track: Track): string {
  const parts = [`"${track.title}" by ${track.artist}`];
  if (track.album) parts.push(`from ${track.album}`);
  if (track.year) parts.push(`(${track.year})`);
  if (track.genre) parts.push(`[${track.genre}]`);
  return parts.join(" ");
}

function sanitizeSourceUrl(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

const RADIO_CLICHE_PREFIX_REGEX =
  /^(?:(?:coming up next|without further ado|sit back and relax|let's spin it|drop the needle|take it away|alright guys|so anyway|well, honestly|speaking of which|did you know that|did you know)[:,\-—!\s]+)+/i;

const RADIO_CLICHE_PHRASE_REGEX =
  /\b(?:without further ado|sit back and relax|pure magic|timeless classic|drop the needle|let's spin it|hits different|no skips|zero skips|pleading the fifth)\b[,!\s]*/gi;

function scrubRadioClichesAndFiller(raw: string): string {
  let cleaned = raw
    .replace(RADIO_CLICHE_PREFIX_REGEX, "")
    .replace(RADIO_CLICHE_PHRASE_REGEX, " ")
    .replace(/\b(?:let is)\b/gi, "let's")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;!?])/g, "$1")
    .replace(/^[,.\-—\s]+/, "")
    .trim();

  if (cleaned && /^[a-z]/.test(cleaned)) {
    cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  }
  return cleaned || raw.trim();
}

function escapeRegexLiteral(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripLeadingSpeakerPrefix(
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

  const namesAlt = candidates.map(escapeRegexLiteral).join("|");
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

function cleanDisplayDialogueText(raw: string, hostNames: string[] = []): string {
  const withoutMarkup = raw
    .replace(/<(?:laugh|chuckle|gasp|breath|sigh)>/gi, "")
    .replace(/\|([a-zA-Z-]{1,12})\|/g, "$1")
    .replace(/\[[^\]]*\]/g, "")
    .replace(/\*[^*]*\*/g, "")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;!?])/g, "$1")
    .trim();
  const withoutSpeaker = stripLeadingSpeakerPrefix(withoutMarkup, hostNames);
  return scrubRadioClichesAndFiller(withoutSpeaker);
}

function cleanStudioSpeechText(
  raw: string,
  fallbackDisplay: string,
  hostNames: string[] = [],
): string | undefined {
  const source = raw.trim();
  if (!source) return undefined;

  let cleaned = source
    .replace(/\[[^\]]*\]/g, "")
    .replace(/\*[^*]*\*/g, "")
    .replace(/<(?!\/?(?:laugh|gasp|breath)\b)[^>]*>/gi, "")
    .replace(/<(chuckle|sigh)>/gi, "<breath>")
    .replace(/\|([^|]{1,18})\|/g, (_m, inner: string) => {
      const token = inner.trim().toLowerCase();
      return token === "yeah" ||
        token === "mhm" ||
        token === "oh" ||
        token === "uh-huh" ||
        token === "right"
        ? `|${token}|`
        : inner.trim();
    });

  // Strip speaker prefixes even if preceded by a leading vocal cue like "|oh| Maya: ..."
  const leadingCueMatch = cleaned.match(
    /^((?:<(?:laugh|gasp|breath)>|\|(?:yeah|mhm|oh|uh-huh|right)\|)\s*)+(.*)$/i,
  );
  if (leadingCueMatch && leadingCueMatch[2]) {
    const prefixEndIdx = cleaned.length - leadingCueMatch[2].length;
    const cuePrefix = cleaned.slice(0, prefixEndIdx).trim();
    const restStripped = stripLeadingSpeakerPrefix(leadingCueMatch[2], hostNames);
    cleaned = `${cuePrefix} ${restStripped}`.trim();
  } else {
    cleaned = stripLeadingSpeakerPrefix(cleaned, hostNames);
  }

  cleaned = cleaned
    .replace(RADIO_CLICHE_PREFIX_REGEX, "")
    .replace(RADIO_CLICHE_PHRASE_REGEX, " ")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;!?])/g, "$1")
    .trim();

  if (!cleaned || cleaned === fallbackDisplay) {
    return undefined;
  }
  return cleaned;
}

function sanitizeTurns(
  rawText: string,
  hostA: HostPersona,
  hostB: HostPersona,
  hostFormat: HostFormat = "duo",
): BanterTurn[] {
  const cleaned = stripCodeFences(rawText);
  const parsed = JSON.parse(cleaned) as unknown;

  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error("Host script returned an empty banter sequence.");
  }

  const hostNames = [hostA.name, hostB.name];
  const normA = hostA.name.toLowerCase();
  const normB = hostB.name.toLowerCase();
  const sanitized: BanterTurn[] = [];

  for (const item of parsed) {
    if (
      item &&
      typeof item === "object" &&
      "host" in item &&
      "text" in item &&
      typeof item.text === "string"
    ) {
      const cleanText = cleanDisplayDialogueText(item.text, hostNames);
      if (!cleanText) continue;

      const rawSpeech =
        "speechText" in item && typeof item.speechText === "string"
          ? item.speechText
          : "";
      const speechText = rawSpeech
        ? cleanStudioSpeechText(rawSpeech, cleanText, hostNames)
        : undefined;

      if (hostFormat === "solo") {
        sanitized.push({
          host: hostA.name,
          slot: "A",
          text: cleanText,
          ...(speechText ? { speechText } : {}),
        });
        continue;
      }

      const rawHost =
        typeof item.host === "string" ? item.host.trim().toLowerCase() : "";
      let slot: "A" | "B";
      if (rawHost === normB || (rawHost.includes(normB) && !rawHost.includes(normA))) {
        slot = "B";
      } else if (rawHost === normA || rawHost.includes(normA)) {
        slot = "A";
      } else {
        slot = sanitized.length % 2 === 0 ? "A" : "B";
      }

      sanitized.push({
        host: slot === "A" ? hostA.name : hostB.name,
        slot,
        text: cleanText,
        ...(speechText ? { speechText } : {}),
      });
    }
  }

  if (sanitized.length === 0) {
    throw new Error("Host script could not be parsed into spoken lines.");
  }

  return sanitized.slice(0, 6);
}

async function withRetry<T>(fn: () => Promise<T>, retries = 1): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const status = (error as { status?: number })?.status;
      if (status === 429 || status === 400 || status === 403) {
        throw error;
      }
      if (attempt < retries) {
        const delayMs = 300 * Math.pow(2, attempt);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  throw lastError;
}

const wikiResearchCache = new Map<
  string,
  { summary: string; sources: BreakSource[] } | null
>();

async function fetchWikipediaTrackResearch(
  track: Track,
  timeoutMs = 2400,
): Promise<{ summary: string; sources: BreakSource[] } | null> {
  const primaryArtist = track.artist.split(/,|&|\bfeat\.?\b/i)[0].trim();
  const cacheKey = `${track.title.toLowerCase()}::${primaryArtist.toLowerCase()}`;
  if (wikiResearchCache.has(cacheKey)) {
    return wikiResearchCache.get(cacheKey) ?? null;
  }

  try {
    const query = `${track.title} ${primaryArtist} song`;
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      query,
    )}&srlimit=2&format=json&origin=*`;

    const searchRes = await fetch(searchUrl, {
      headers: { "User-Agent": "AIRROOM/1.0" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!searchRes.ok) return null;

    const searchData = (await searchRes.json()) as {
      query?: { search?: Array<{ title?: string }> };
    };
    const chosen = searchData.query?.search?.[0]?.title;
    if (!chosen) {
      wikiResearchCache.set(cacheKey, null);
      return null;
    }

    const summaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
      chosen.replace(/ /g, "_"),
    )}`;
    const sumRes = await fetch(summaryUrl, {
      headers: { "User-Agent": "AIRROOM/1.0" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!sumRes.ok) return null;

    const sumData = (await sumRes.json()) as {
      title?: string;
      extract?: string;
      content_urls?: { desktop?: { page?: string } };
    };

    const extract = sumData.extract?.trim();
    const pageUrl = sanitizeSourceUrl(sumData.content_urls?.desktop?.page);
    if (!extract) {
      wikiResearchCache.set(cacheKey, null);
      return null;
    }

    const result = {
      summary: extract.slice(0, 850),
      sources: pageUrl
        ? [{ title: sumData.title || chosen, url: pageUrl }]
        : [],
    };
    if (wikiResearchCache.size > 120) {
      const oldest = wikiResearchCache.keys().next().value;
      if (oldest) wikiResearchCache.delete(oldest);
    }
    wikiResearchCache.set(cacheKey, result);
    return result;
  } catch {
    return null;
  }
}

function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

const CONVERSATION_ANGLES: Array<{ id: string; tagKeywords: string[]; prompt: string }> = [
  {
    id: "studio-lore",
    tagKeywords: ["studio", "backstory", "recorded", "accident", "liner"],
    prompt:
      "ARCHETYPE — STUDIO LORE & LINER NOTES: Tell a specific, surprising behind-the-scenes story or little-known origin detail about the track like sharing juicy booth trivia between study blocks. Have the co-host react with genuine surprise or a laugh.",
  },
  {
    id: "micro-story",
    tagKeywords: ["library", "campus", "headphone", "coffee", "dorm", "tabs"],
    prompt:
      "ARCHETYPE — CAMPUS MICRO-STORY: Spark a short, funny, hyper-specific slice-of-life moment familiar to 18–26 students (walking across campus in the rain with headphones on, losing track of 35 browser tabs, 11 PM coffee-shop lock-in, debating a song on the walk back from seminar) and riff off each other.",
  },
  {
    id: "playful-roast",
    tagKeywords: ["guilty", "air-drum", "confess", "tease", "off-air"],
    prompt:
      "ARCHETYPE — PLAYFUL ROAST & CHEMISTRY: Start with affectionate teasing or catching the co-host procrastinating on notes with a weird music habit, laugh together, and pivot cleanly into the song.",
  },
  {
    id: "sonic-whiplash",
    tagKeywords: ["tempo", "bassline", "chord", "key change", "transition"],
    prompt:
      "ARCHETYPE — SONIC THREAD OR WHIPLASH: Spot a clever musical contrast or connection between what just played and what's coming up—tempo shift, focus-reset energy, bassline lineage, or production trick—explained simply with wit.",
  },
  {
    id: "hot-take",
    tagKeywords: ["unpopular", "overrated", "underrated", "debate", "bridge"],
    prompt:
      "ARCHETYPE — FRIENDLY HOT TAKE: Drop a playful opinion about the artist, album tracklist, or bridge so the co-host pushes back with humor before agreeing to roll it.",
  },
  {
    id: "scene-setter",
    tagKeywords: ["library", "rain", "neon", "espresso", "desk"],
    prompt:
      "ARCHETYPE — LATE-NIGHT STUDY SCENE-SETTER: Paint one vivid mental frame where this exact track belongs (fourth-floor reading lamp, iced matcha condensation on a notebook, headphones cutting out café noise), trade a quick punchline, and launch the track.",
  },
  {
    id: "lyric-spotlight",
    tagKeywords: ["lyric", "verse", "chorus", "vocal", "synth", "snare"],
    prompt:
      "ARCHETYPE — LYRIC OR INSTRUMENT SPOTLIGHT: Zero in on one unforgettable lyric, vocal flip, synth swell, or drum fill that hits way harder through study headphones than people expect.",
  },
  {
    id: "cold-open",
    tagKeywords: ["off-air", "mics", "argument", "interrupt"],
    prompt:
      "ARCHETYPE — COLD-OPEN IN PROGRESS: Start mid-sentence or mid-thought as if the booth mics faded up on a friendly debate, then bring studying listeners back in smoothly.",
  },
  {
    id: "era-time-capsule",
    tagKeywords: ["year", "decade", "throwback", "era", "semester"],
    prompt:
      "ARCHETYPE — SEMESTER TIME CAPSULE: Anchor the song in the exact year or cultural moment it dropped—first-year dorm speakers, festival clips, or the album rollout everyone had on loop.",
  },
  {
    id: "guilty-confession",
    tagKeywords: ["repeat", "loop", "playlist", "procrastinat", "embarrassing"],
    prompt:
      "ARCHETYPE — CANDID STUDY-SESSION CONFESSION: Share an oddly specific habit tied to this artist or hook—like replaying one three-minute song six times just to finish one stubborn paragraph.",
  },
  {
    id: "minimal-cool",
    tagKeywords: ["breath", "quiet", "chill", "mood"],
    prompt:
      "ARCHETYPE — DRY & DEADPAN MINIMALISM: Underplay the moment with dry wit and zero hype—sometimes a quiet, deadpan liner-note observation hits way cooler than loud radio energy.",
  },
  {
    id: "listener-mood",
    tagKeywords: ["studying", "essay", "coding", "sprint", "finals", "headphones"],
    prompt:
      "ARCHETYPE — BOOTH TO STUDY-DESK CHECK-IN: Check in warmly on students ages 18–26 grinding through problem sets, essays, lab slides, or code reviews right now and frame why this track keeps the sprint moving.",
  },
  {
    id: "rapid-fire",
    tagKeywords: ["quick", "fast", "two seconds"],
    prompt:
      "ARCHETYPE — RAPID-FIRE HANDOFF: Trade brisk, ping-pong one-liners with razor timing and zero wasted words so students stay right in flow.",
  },
  {
    id: "unexpected-detail",
    tagKeywords: ["sample", "cover", "demo", "session", "producer"],
    prompt:
      "ARCHETYPE — PRODUCTION NERD DETAIL: Highlight a clever mix choice, unexpected sample, or arrangement twist that makes the track work as liner-note gold.",
  },
  {
    id: "tour-and-charts",
    tagKeywords: ["tour", "chart", "billboard", "festival", "arena", "grammy"],
    prompt:
      "ARCHETYPE — TOUR & CHART PULSE: Drop a sharp nod to a live tour moment, festival headline, or surprising chart plot twist around this artist and riff on why crowds lose their minds to it.",
  },
  {
    id: "sample-detective",
    tagKeywords: ["interpolat", "lineage", "flip", "influenced", "chord"],
    prompt:
      "ARCHETYPE — SAMPLE & LINEAGE DETECTIVE: Connect the dots like vinyl sleuths—trace an unexpected producer fingerprint, interpolation, or musical cousin.",
  },
  {
    id: "pop-culture-callback",
    tagKeywords: ["movie", "show", "viral", "awards", "soundtrack", "TikTok"],
    prompt:
      "ARCHETYPE — POP CULTURE FLASHBACK: Tie the song to an iconic indie film scene, festival chaos, viral edit, or internet lore with genuine twentysomething wit.",
  },
  {
    id: "booth-wager",
    tagKeywords: ["bet", "quiz", "guess", "trivia", "stump"],
    prompt:
      "ARCHETYPE — BOOTH TRIVIA CHECK: Have one host quiz or tease the other over a quirky liner-note detail in the track before revealing the real answer.",
  },
  {
    id: "sonic-mirror",
    tagKeywords: ["foil", "contrast", "sequel", "mirror", "pivot"],
    prompt:
      "ARCHETYPE — SEQUEL & CONTRAST: Treat the upcoming track as an intentional answer, mental palette cleanser, or complete mood shift after whatever just finished playing.",
  },
  {
    id: "late-night-philosophy",
    tagKeywords: ["honestly", "weirdly", "mood", "midnight", "radio"],
    prompt:
      "ARCHETYPE — UNFILTERED 1 AM BOOTH ASIDE: Start with a dry, candid late-night campus observation that somehow loops straight into why this song earns its spot in the study stack.",
  },
];

const WILDCARD_THEMES: string[] = [
  "MIDNIGHT LIBRARY LOCK-IN — Hosts keep low-key, smart late-night company for students deep in reading, code, or essays.",
  "SAMPLE & STUDIO DETECTIVE DESK — Hosts obsess over hidden producers, weird drum sounds, and liner-note lineage like true crate nerds.",
  "CAMPUS CULTURE COURTROOM — Playful lighthearted hot takes, friendly scoring, and sharp defense of bold hooks or album eras.",
  "GREEN-ROOM TOUR DIARY — Live gig energy: spotlight tour stories, festival sets, soundcheck chaos, and on-stage quirks.",
  "SOUNDTRACK & CINEMA BRAIN — Hosts frame tracks like scenes in an A24 montage, rainy campus quad walk, or late-night coffee run.",
  "CRATE-DIGGING RIVALRY — Sharp, affectionate one-upmanship over who clocked an artist, producer, or B-side first.",
  "CAMPUS COFFEE-SHOP WIT — Dry humor, subtle deadpan callbacks, iced espresso fuel, and bursts of genuine excitement when a great hook drops.",
  "SEMESTER TIME-TRAVELERS — Grounding tracks in vivid cultural flashbacks, dorm memories, and where listeners first heard them.",
  "WHIPLASH & PALETTE-CLEANSER HOUR — Celebrating unexpected pivots in tempo, mood, and back-to-back study-sprint resets.",
  "BEHIND THE BOARD SPOTLIGHT — Putting the limelight on unsung producers, backing vocalists, weird instruments, and final-chorus surprises.",
];

const SURPRISE_MOMENTS: Array<{ id: string; tagKeywords: string[]; prompt: string }> = [
  {
    id: "hot-take-duel",
    tagKeywords: ["disagree", "wrong", "hot take", "bold claim"],
    prompt:
      "SURPRISE STUDIO MOMENT — PLAYFUL HOT-TAKE DUEL: One host drops a spicy, slightly cheeky music opinion and the other challenges them on air before laughing it off.",
  },
  {
    id: "producer-quiz",
    tagKeywords: ["guess who", "quiz", "bet you"],
    prompt:
      "SURPRISE STUDIO MOMENT — POP-QUIZ CURVEBALL: One host playfully puts the other on the spot about a producer, sample, or chart fact from the research dossier.",
  },
  {
    id: "off-mic-fadeup",
    tagKeywords: ["mic", "light's on", "red light", "cut"],
    prompt:
      "SURPRISE STUDIO MOMENT — LIVE MIC FADE-UP: Open mid-banter as if the studio ON AIR light clicked on half a second early, catch yourselves laughing, and wave to everyone studying.",
  },
  {
    id: "ear-candy-check",
    tagKeywords: ["seconds", "headphones", "listen for", "intro"],
    prompt:
      "SURPRISE STUDIO MOMENT — EAR-CANDY HEADPHONE CUE: Tell listeners one exact sound, lyric, or mix detail to catch on headphones in the first 15 seconds of the upcoming track.",
  },
  {
    id: "chart-shock",
    tagKeywords: ["wild", "number", "wait really", "crazy"],
    prompt:
      "SURPRISE STUDIO MOMENT — DOUBLE-TAKE REACTION: Treat the coolest researched fact (tour milestone, studio accident, or chart quirk) as a genuine mid-break revelation.",
  },
  {
    id: "lyric-confession",
    tagKeywords: ["misheard", "headphones", "lyrics", "library"],
    prompt:
      "SURPRISE STUDIO MOMENT — HYPER-SPECIFIC CONFESSION: Slip in a hilarious, hyper-specific confession about mouthing a lyric silently in a crowded quiet study floor.",
  },
];

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pickWildcardTheme(broadcastSeed?: string): string {
  if (!broadcastSeed) {
    return pickRandom(WILDCARD_THEMES);
  }
  const idx = hashSeed(broadcastSeed) % WILDCARD_THEMES.length;
  return WILDCARD_THEMES[idx];
}

function maybeRollSurpriseMoment(
  recentBreaks: string[],
  kind: BreakKind,
  hasSpecialDirective: boolean,
): string | null {
  if (hasSpecialDirective || kind === "station-id" || kind === "outro") return null;
  if (Math.random() > 0.36) return null;
  const recentJoined = recentBreaks.slice(-2).join(" ").toLowerCase();
  const fresh = SURPRISE_MOMENTS.filter(
    (m) => !m.tagKeywords.some((kw) => recentJoined.includes(kw)),
  );
  const pool = fresh.length > 0 ? fresh : SURPRISE_MOMENTS;
  return pickRandom(pool).prompt;
}

function pickNonRepetitiveAngle(
  recentBreaks: string[],
  pacing: DialoguePacingTier,
  trackIndex?: number,
): string {
  const recentJoined = recentBreaks.join(" ").toLowerCase();
  const pool =
    pacing === "short"
      ? CONVERSATION_ANGLES.filter((a) =>
          ["rapid-fire", "minimal-cool", "hot-take", "lyric-spotlight", "scene-setter", "playful-roast", "sonic-mirror", "tour-and-charts"].includes(a.id),
        )
      : pacing === "long"
        ? CONVERSATION_ANGLES.filter((a) =>
            ["studio-lore", "micro-story", "era-time-capsule", "unexpected-detail", "guilty-confession", "sonic-whiplash", "playful-roast", "sample-detective", "pop-culture-callback", "tour-and-charts"].includes(a.id),
          )
        : CONVERSATION_ANGLES;

  const freshPool = pool.filter(
    (angle) => !angle.tagKeywords.some((kw) => recentJoined.includes(kw)),
  );
  const candidates = freshPool.length > 0 ? freshPool : pool;
  if (typeof trackIndex === "number" && candidates.length > 2) {
    const offset = (trackIndex + Math.floor(Math.random() * candidates.length)) % candidates.length;
    return candidates[offset].prompt;
  }
  return pickRandom(candidates).prompt;
}

function cleanWikiTriviaSnippet(
  wikiSummary: string | undefined,
  trackTitle?: string,
): string | null {
  if (!wikiSummary) return null;
  const sentences = wikiSummary
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 22 && s.length < 185);
  if (sentences.length === 0) return null;

  const detailSentence =
    sentences.find(
      (s, idx) =>
        idx > 0 &&
        !/is a song by|was released as|reached number/i.test(s),
    ) ??
    sentences.find((s, idx) => idx > 0 && !/is a song by/i.test(s)) ??
    sentences[0];

  const conversationalDetail = detailSentence
    .replace(/^The song was /i, "apparently it was ")
    .replace(/^It was /i, "it was ")
    .replace(/^The track was /i, "the track was ");

  const titlePrefix = trackTitle ? ` on "${trackTitle}"` : "";
  const leadIns = [
    `Fun detail${titlePrefix}:`,
    `Liner-note gem${titlePrefix}:`,
    `Backstory worth knowing:`,
    `Odd little trivia${titlePrefix}:`,
  ];
  return `${pickRandom(leadIns)} ${conversationalDetail}`;
}

function extractRecentOpeningStarters(recentBreaks: string[]): string[] {
  const starters: string[] = [];
  const seen = new Set<string>();
  for (const summary of recentBreaks) {
    // Summaries look like "Alex: First few words... Sam: ..."
    const afterSpeaker = summary.replace(/^[^:]{1,28}:\s*/, "").trim();
    const words = afterSpeaker.split(/\s+/).slice(0, 3).join(" ").replace(/[.,!?;:"']+$/g, "");
    const norm = words.toLowerCase();
    if (norm && norm.length >= 4 && !seen.has(norm)) {
      seen.add(norm);
      starters.push(words);
    }
  }
  return starters;
}

function detectLastLeadSpeaker(
  recentBreaks: string[],
  hostA: HostPersona,
  hostB: HostPersona,
): "A" | "B" | null {
  const last = recentBreaks[recentBreaks.length - 1]?.trim();
  if (!last) return null;
  const colonIdx = last.indexOf(":");
  if (colonIdx <= 0 || colonIdx > 28) return null;
  const speaker = last.slice(0, colonIdx).trim().toLowerCase();
  if (speaker === hostA.name.toLowerCase()) return "A";
  if (speaker === hostB.name.toLowerCase()) return "B";
  return null;
}

function pickFreshTemplate<T extends Array<{ slot: "A" | "B"; text: string }>>(
  templates: T[],
  recentBreaks: string[],
): T {
  const recentLower = recentBreaks.join(" ").toLowerCase();
  const nonRepeating = templates.filter((tpl) => {
    const firstLine = (tpl[0]?.text ?? "").toLowerCase();
    const prefix = firstLine.slice(0, 22).trim();
    const midSlice = firstLine.slice(12, 34).trim();
    return (
      (!prefix || !recentLower.includes(prefix)) &&
      (!midSlice || midSlice.length < 10 || !recentLower.includes(midSlice))
    );
  });
  const pool = nonRepeating.length > 0 ? nonRepeating : templates;
  return pickRandom(pool);
}

type FallbackTemplateLine = { slot: "A" | "B"; text: string; speechText?: string };

function buildPersonalStudyIntroDetails(ctx: PromptContext): {
  vibeScene: string;
  studyBeat: string;
  shelfBeat: string;
} {
  const daypart = ctx.clockContext?.daypart;
  const weather = ctx.clockContext?.weatherSummary;
  const timeLabel = ctx.clockContext?.timeLabel;
  let vibeScene = "Desk lamp glow, headphones on, and zero distractions.";
  if (daypart === "late night") {
    vibeScene = `${timeLabel ? `${timeLabel} and ` : ""}quiet late-night study hours${
      weather ? ` with ${weather}` : ""
    }—the exact golden window when the rest of campus finally logs off.`;
  } else if (daypart === "early morning") {
    vibeScene = `${timeLabel ? `${timeLabel} ` : ""}early bird shift${
      weather ? ` with ${weather}` : ""
    }—first coffee poured before the lecture halls even wake up.`;
  } else if (daypart === "morning") {
    vibeScene = `Morning light${weather ? ` and ${weather}` : ""} hitting the desk—clean slate for knocking out today's readings.`;
  } else if (daypart === "afternoon") {
    vibeScene = `Afternoon study sprint${weather ? ` with ${weather}` : ""}—music loud enough to drown out the campus café chatter.`;
  } else if (daypart === "evening") {
    vibeScene = `Evening study hours${weather ? ` with ${weather}` : ""}—notebooks open and a fresh stack ready on the platter.`;
  }

  let studyBeat = "";
  const sc = ctx.studyContext;
  if (sc?.courseTitle) {
    const examTag =
      sc.daysUntilExam === 0
        ? " with that deadline landing today"
        : sc.daysUntilExam === 1
          ? " ahead of tomorrow's exam"
          : typeof sc.daysUntilExam === "number" && sc.daysUntilExam <= 7
            ? ` with ${sc.daysUntilExam} days on the exam clock`
            : "";
    studyBeat = ` Keeping ${sc.courseTitle}${examTag} moving cleanly.`;
  } else if (sc?.timerPhase === "running" && sc?.totalMinutes) {
    studyBeat = ` Locking into a fresh ${sc.totalMinutes}-minute study timer.`;
  }

  let shelfBeat = "";
  if (sc?.isOwnedAlbum) {
    shelfBeat = sc.vinylPressingLabel
      ? ` Pulling your own ${sc.vinylPressingLabel} copy straight off the shelf to kick things off.`
      : ` Spinning a record straight off your own shelf to kick things off.`;
  } else if (sc?.vinylPressingLabel) {
    shelfBeat = ` Cueing up the ${sc.vinylPressingLabel} pressing on platter one.`;
  }

  return { vibeScene, studyBeat, shelfBeat };
}

function buildFallbackBanterTurns(
  prev: Track | null,
  next: Track,
  hostA: HostPersona,
  hostB: HostPersona,
  ctx: PromptContext,
  pacing: DialoguePacingTier,
  recentBreaks: string[] = [],
  wikiSummary?: string,
  bridgeContext?: TransitionBridgeContext | null,
  trackIndex?: number,
): BanterTurn[] {
  const yearNote = next.year ? ` (${next.year})` : "";
  const yearPhrase = next.year ? ` out of ${next.year}` : "";
  const albumNote = next.album ? ` off "${next.album}"` : "";
  const genreWord = next.genre ? next.genre.toLowerCase() : "late-night";
  const requestShoutout = next.requestNote
    ? ` Shoutout to our listener request—"${next.requestNote}".`
    : "";
  const station = ctx.stationName || "AIRROOM";
  const freqNote = ctx.stationFrequency ? ` on ${ctx.stationFrequency}` : "";
  const triviaLine = pacing === "short" ? null : cleanWikiTriviaSnippet(wikiSummary, next.title);
  const attendanceCallout = buildPublicAttendanceClause(ctx.listenerCount, ctx.isPublicBooth);
  const attendanceSnippet = attendanceCallout ? ` ${attendanceCallout}` : "";
  const trackPos = typeof trackIndex === "number" && trackIndex >= 0 ? trackIndex : prev ? 1 : 0;
  const personal = buildPersonalStudyIntroDetails(ctx);

  if (ctx.hostFormat === "solo") {
    if (!prev) {
      const soloOpeners = [
        `${personal.vibeScene} Good to have you back at the study desk—I'm ${hostA.name} on ${station}${freqNote}.${attendanceSnippet}${personal.studyBeat}${personal.shelfBeat} Opening with "${next.title}" by ${next.artist}${yearPhrase}.${requestShoutout}`,
        `Mics are warm at ${station}${freqNote}, ${hostA.name} here behind the faders. ${personal.vibeScene}${attendanceSnippet}${personal.studyBeat} First cut on the desk is ${next.artist}'s "${next.title}"${yearNote}.${requestShoutout}`,
        `${personal.vibeScene} Welcome back to ${station}${freqNote}—${hostA.name} keeping this booth rolling.${attendanceSnippet}${personal.shelfBeat} Starting this study stack strong with "${next.title}" by ${next.artist}${albumNote}.${requestShoutout}`,
        `Red light's glowing in the ${station} booth. ${personal.vibeScene}${attendanceSnippet}${personal.studyBeat} Opening bold with "${next.title}" from ${next.artist}${yearNote}.${requestShoutout}`,
      ];
      const soloFollowups = [
        `That ${genreWord} pocket${albumNote} clears out forty browser tabs' worth of noise in ten seconds flat.`,
        `Headphones on, notes open—let this opening groove carry you right into the work.`,
        `Clean pressing, zero warm-up needed. Let's settle in and roll it.`,
      ];
      const opener = pickRandom(soloOpeners);
      if (pacing === "short") {
        return [{ host: hostA.name, slot: "A", text: opener }];
      }
      return [
        { host: hostA.name, slot: "A", text: opener },
        {
          host: hostA.name,
          slot: "A",
          text: triviaLine || pickRandom(soloFollowups),
        },
      ];
    }

    if (bridgeContext) {
      const pairFrom = `"${bridgeContext.fromTitle}" by ${bridgeContext.fromArtist}`;
      const pairTo = `"${bridgeContext.toTitle}" by ${bridgeContext.toArtist}`;
      const soloBridges = [
        `Listener-paired transition right here on ${station}: connecting ${pairFrom} directly into ${pairTo}.${requestShoutout}`,
        `Hand-stitched changeover in the booth—leaving ${pairFrom} behind to drop straight into ${pairTo}.${requestShoutout}`,
        `Love when two sleeves belong side by side: ${pairFrom} handing the mic straight to ${pairTo}.${requestShoutout}`,
        `No shuffle button could plan this segue—moving from ${pairFrom} into ${pairTo}.${requestShoutout}`,
      ];
      return [
        {
          host: hostA.name,
          slot: "A",
          text: pickRandom(soloBridges),
        },
        ...(pacing === "short"
          ? []
          : [
              {
                host: hostA.name,
                slot: "A" as const,
                text:
                  triviaLine ||
                  `Notice how the texture from ${bridgeContext.fromArtist} opens the door cleanly for ${next.artist}'s ${genreWord} groove.`,
              },
            ]),
      ];
    }

    const soloByPosition: string[][] = [
      // Track 2 (index 1)
      [
        `Stepping out of ${prev.artist}'s "${prev.title}" and locking straight into "${next.title}" by ${next.artist}${yearPhrase}.${requestShoutout}`,
        `Track two in the crate—trading "${prev.title}" for ${next.artist}'s "${next.title}"${albumNote}.${requestShoutout}`,
        `I still hum the tail end of "${prev.title}" for an hour, so let's reset the room with "${next.title}" by ${next.artist}.${requestShoutout}`,
        `That "${prev.title}" outro sits nicely right before ${next.artist} kicks off "${next.title}"${yearNote}.${requestShoutout}`,
      ],
      // Track 3 (index 2)
      [
        `Two records down, momentum building—after "${prev.title}", here's "${next.title}" by ${next.artist}${yearPhrase}.${requestShoutout}`,
        `Pivoting off ${prev.artist}'s "${prev.title}" into something with a totally different pulse: "${next.title}" from ${next.artist}.${requestShoutout}`,
        `If you caught every drum hit on "${prev.title}", wait till "${next.title}" by ${next.artist}${albumNote} opens up.${requestShoutout}`,
        `Keeping the crate moving on ${station}: out of "${prev.title}" and straight into ${next.artist}'s "${next.title}".${requestShoutout}`,
      ],
      // Track 4 (index 3)
      [
        `Mid-set shift coming up—leaving "${prev.title}" behind for ${next.artist} and "${next.title}"${yearNote}.${requestShoutout}`,
        `Always love slotting "${next.title}" by ${next.artist}${albumNote} right after a track like "${prev.title}".${requestShoutout}`,
        `Turning the page from ${prev.artist}'s "${prev.title}" to "${next.title}" by ${next.artist}${yearPhrase}.${requestShoutout}`,
        `Listen to how "${prev.title}" fades out just in time for ${next.artist}'s "${next.title}" to take the spotlight.${requestShoutout}`,
      ],
      // Track 5+ (index >= 4)
      [
        `Deep in the groove now on ${station}—following "${prev.title}" with "${next.title}" by ${next.artist}${yearNote}.${requestShoutout}`,
        `Whoever packed "${next.title}" by ${next.artist}${albumNote} behind "${prev.title}" knew exactly what they were doing.${requestShoutout}`,
        `From ${prev.artist}'s "${prev.title}" straight into a standout ${genreWord} cut: "${next.title}" by ${next.artist}.${requestShoutout}`,
        `Wrapping "${prev.title}" up cleanly and cueing "${next.title}" from ${next.artist}${yearPhrase}.${requestShoutout}`,
      ],
    ];
    const soloBucket = soloByPosition[Math.min(Math.max(0, trackPos - 1), soloByPosition.length - 1)];
    const soloLead = pickRandom(soloBucket);
    if (pacing === "short") {
      return [{ host: hostA.name, slot: "A", text: soloLead }];
    }
    const soloSecondLines = [
      `Listen for how quickly the ${genreWord} groove locks in during the opening twenty seconds.`,
      `Keep your ears on the low end once ${next.artist} hits that first pre-chorus.`,
      `Recorded with the kind of punch that still cuts right through late-night speakers.`,
      `Take a breath between records—now let's roll "${next.title}" on ${station}.`,
    ];
    return [
      { host: hostA.name, slot: "A", text: soloLead },
      { host: hostA.name, slot: "A", text: triviaLine || pickRandom(soloSecondLines) },
    ];
  }

  // Duo Intro (Track 1 / index 0) — Rich, student-centered, vibe-first openings
  if (!prev) {
    const duoOpeners: FallbackTemplateLine[][] = [
      [
        {
          slot: "A",
          text: `${personal.vibeScene} Good to have you at the study desk—I'm ${hostA.name} with ${hostB.name} on ${station}${freqNote}.${attendanceSnippet}${personal.studyBeat}`,
        },
        {
          slot: "B",
          text: `We spent five minutes before the red light debating how to open this stack—and "${next.title}" by ${next.artist}${yearPhrase} won easily.${personal.shelfBeat}${requestShoutout}`,
        },
        ...(pacing === "short"
          ? []
          : [
              {
                slot: "A" as const,
                text: triviaLine || `That ${genreWord} arrangement${albumNote} clears mental clutter before your first paragraph even starts.`,
              },
              {
                slot: "B" as const,
                text: `Coffee's poured, headphones on—let's settle into track one.`,
              },
            ]),
      ],
      [
        {
          slot: "B",
          text: `${personal.vibeScene} Mics are live on ${station}${freqNote} with ${hostB.name} and ${hostA.name}.${attendanceSnippet}`,
        },
        {
          slot: "A",
          text: `Starting a study session with "${next.title}" by ${next.artist}${yearNote} feels like snagging the best quiet corner table before anyone else gets there.${personal.studyBeat}${personal.shelfBeat}${requestShoutout}`,
        },
        ...(pacing === "short"
          ? []
          : [
              {
                slot: "B" as const,
                text: triviaLine || `Honestly, that ${genreWord} pulse settles the whole room down in eight bars flat.`,
              },
              {
                slot: "A" as const,
                text: `Notebooks open, faders up—rolling "${next.title}" first.`,
              },
            ]),
      ],
      [
        {
          slot: "A",
          text: `Booth lights are low at ${station}${freqNote}—${hostA.name} and ${hostB.name} clocking in with you.${personal.vibeScene}${attendanceSnippet}`,
        },
        {
          slot: "B",
          text: `${personal.studyBeat ? `${personal.studyBeat.trim()} ` : ""}First sleeve off the pile is "${next.title}" from ${next.artist}${yearNote}.${personal.shelfBeat}${requestShoutout}`,
        },
        ...(pacing === "short"
          ? []
          : [
              {
                slot: "A" as const,
                text: triviaLine || `Remember humming this on the walk back from lecture and forgetting the title till midnight?`,
              },
              {
                slot: "B" as const,
                text: `Haha, never forgetting it again. Let's roll ${next.artist} right now.`,
                speechText: `<laugh> Never forgetting it again. Let's roll ${next.artist} right now.`,
              },
            ]),
      ],
      [
        {
          slot: "B",
          text: `${hostA.name}, tell the truth—did you reorder track one while I grabbed iced coffee for the booth?`,
        },
        {
          slot: "A",
          text: `Only because tonight's study stack deserved "${next.title}" by ${next.artist}${yearPhrase} right out of the gate on ${station}${freqNote}.${attendanceSnippet}${personal.studyBeat}${personal.shelfBeat}${requestShoutout}`,
        },
        ...(pacing === "short"
          ? []
          : [
              {
                slot: "B" as const,
                text: triviaLine || `Fair—hard to argue when the opening bassline locks the whole desk in like that.`,
              },
              {
                slot: "A" as const,
                text: `Settle in, close those extra tabs—here we go.`,
              },
            ]),
      ],
    ];
    const chosen = pickFreshTemplate(duoOpeners, recentBreaks);
    return chosen.map((turn) => ({
      host: turn.slot === "A" ? hostA.name : hostB.name,
      slot: turn.slot,
      text: turn.text,
      ...(turn.speechText ? { speechText: turn.speechText } : {}),
    }));
  }

  if (bridgeContext) {
    const pairFrom = `"${bridgeContext.fromTitle}"`;
    const pairTo = `"${bridgeContext.toTitle}" by ${bridgeContext.toArtist}`;
    const bridgePool: FallbackTemplateLine[][] = [
      [
        {
          slot: "A",
          text: `Okay, I love this back-to-back pairing straight out of the crate—going from ${bridgeContext.fromArtist}'s ${pairFrom} right into ${pairTo}.`,
        },
        {
          slot: "B",
          text:
            triviaLine ||
            `Right? On paper it sounds like a sharp turn, but wait till you hear how the groove from ${pairFrom} hands the baton straight to ${next.artist}.${requestShoutout}`,
        },
      ],
      [
        {
          slot: "B",
          text: `Whoever paired ${pairFrom} directly into ${pairTo} just pulled off a sneaky bit of booth magic.`,
        },
        {
          slot: "A",
          text:
            triviaLine ||
            `Seriously—you wouldn't expect ${bridgeContext.fromArtist} and ${next.artist} to lock together this cleanly until both sleeves spin back to back.${requestShoutout}`,
        },
      ],
      [
        {
          slot: "A",
          text: `Hand-stitched listener bridge coming up: slipping out of ${pairFrom} straight into ${pairTo}.${requestShoutout}`,
        },
        {
          slot: "B",
          text: triviaLine || `Keep your headphones on—the contrast between these two makes both hooks hit twice as hard.`,
        },
      ],
      [
        {
          slot: "B",
          text: `That's how you sequence a record set—${bridgeContext.fromArtist}'s ${pairFrom} setting up ${pairTo} without missing a beat.`,
        },
        {
          slot: "A",
          text: triviaLine || `Cueing the next sleeve right on time on ${station}.${requestShoutout}`,
        },
      ],
    ];
    const chosenBridge = pickFreshTemplate(bridgePool, recentBreaks);
    return chosenBridge.map((turn) => ({
      host: turn.slot === "A" ? hostA.name : hostB.name,
      slot: turn.slot,
      text: turn.text,
      ...(turn.speechText ? { speechText: turn.speechText } : {}),
    }));
  }

  // Short-mode pools: 4 ALL-DIFFERENT riffs per track position bucket (Track 2, Track 3, Track 4, Track 5+)
  const shortRiffBuckets: FallbackTemplateLine[][][] = [
    // Track 2 short riffs
    [
      [
        { slot: "B", text: `Tough act to follow after ${prev.artist}'s "${prev.title}".` },
        { slot: "A", text: `That's why ${next.artist}'s "${next.title}"${yearNote} is queued right behind it.${requestShoutout}` },
      ],
      [
        { slot: "A", text: `Wait—did "${prev.title}" fly by in thirty seconds, or am I losing track of time?` },
        { slot: "B", text: `Pure momentum—"${next.title}" by ${next.artist} keeps the pace rolling.${requestShoutout}` },
      ],
      [
        { slot: "B", text: `Clean curtain-closer from ${prev.artist} on "${prev.title}".` },
        { slot: "A", text: `Sliding straight into "${next.title}" by ${next.artist}${yearPhrase}.${requestShoutout}` },
      ],
      [
        { slot: "A", text: `That opener definitely woke the room up—shoutout to "${prev.title}".` },
        { slot: "B", text: `Now let's switch lanes cleanly with ${next.artist}'s "${next.title}".${requestShoutout}` },
      ],
    ],
    // Track 3 short riffs
    [
      [
        { slot: "A", text: `Always forget how weird and brilliant the bridge on "${prev.title}" is until it plays loud on headphones.` },
        { slot: "B", text: `Same—watch how smoothly "${next.title}" from ${next.artist}${albumNote} answers it.${requestShoutout}` },
      ],
      [
        { slot: "B", text: `Anyone locking into a late library sprint just got an instant momentum boost after "${prev.title}".` },
        { slot: "A", text: `Rolling "${next.title}" by ${next.artist}${yearNote} right on cue.${attendanceSnippet}${requestShoutout}` },
      ],
      [
        { slot: "A", text: `Okay, two killer records down and the study pace feels effortless.${attendanceSnippet}` },
        { slot: "B", text: `Track three on ${station}: "${next.title}" from ${next.artist}.${requestShoutout}` },
      ],
      [
        { slot: "B", text: `Notice how ${prev.artist} left "${prev.title}" hovering on that last chord?` },
        { slot: "A", text: `${next.artist} picks that thread right up with "${next.title}".${requestShoutout}` },
      ],
    ],
    // Track 4 short riffs
    [
      [
        { slot: "B", text: `Had to stop myself from air-drumming on my desk during "${prev.title}".` },
        { slot: "A", text: `Wait till the beat drops on "${next.title}" by ${next.artist}${yearNote}.${requestShoutout}` },
      ],
      [
        { slot: "A", text: `Leaving ${prev.artist}'s "${prev.title}" behind for a crisp mental reset.${attendanceSnippet}` },
        { slot: "B", text: `Here's "${next.title}" by ${next.artist}${albumNote} on ${station}.${requestShoutout}` },
      ],
      [
        { slot: "B", text: `Quick breather between paragraphs after "${prev.title}"—though not for long.` },
        { slot: "A", text: `${next.artist}'s "${next.title}"${yearPhrase} is locked and ready.${requestShoutout}` },
      ],
      [
        { slot: "A", text: `Wait—did you catch that vocal harmony tucked at the end of "${prev.title}"?` },
        { slot: "B", text: `Sure did, and "${next.title}" by ${next.artist} matches that sheen nicely.${requestShoutout}` },
      ],
    ],
    // Track 5+ short riffs
    [
      [
        { slot: "A", text: `Still riding steady off "${prev.title}"—that ${genreWord} groove doesn't quit.` },
        { slot: "B", text: `Doubling down with "${next.title}" by ${next.artist}${yearNote}.${attendanceSnippet}${requestShoutout}` },
      ],
      [
        { slot: "B", text: `Deep in the study block now and ${prev.artist} just kept everyone awake.` },
        { slot: "A", text: `See if ${next.artist}'s "${next.title}"${albumNote} tops it.${requestShoutout}` },
      ],
      [
        { slot: "A", text: `Every time "${prev.title}" ends, I check the sleeve like there's a hidden extra verse.` },
        { slot: "B", text: `No hidden verse, just "${next.title}" by ${next.artist} up next.${requestShoutout}` },
      ],
      [
        { slot: "B", text: `Clean fade from ${prev.artist} right into the pocket of "${next.title}".` },
        { slot: "A", text: `Here's ${next.artist} on ${station}.${requestShoutout}` },
      ],
    ],
  ];

  if (pacing === "short") {
    const bucketIdx = Math.min(Math.max(0, trackPos - 1), shortRiffBuckets.length - 1);
    const chosen = pickFreshTemplate(shortRiffBuckets[bucketIdx], recentBreaks);
    return chosen.map((turn) => ({
      host: turn.slot === "A" ? hostA.name : hostB.name,
      slot: turn.slot,
      text: turn.text,
      ...(turn.speechText ? { speechText: turn.speechText } : {}),
    }));
  }

  // Standard / Long pools — 4 to 5 ALL-DIFFERENT banter scripts per track number!
  const trackPositionBanterBuckets: FallbackTemplateLine[][][] = [
    // =========================
    // TRACK 2 (index 1) — 5 ALL-DIFFERENT randomized banter scripts
    // =========================
    [
      [
        {
          slot: "B",
          text: `I used to think ${prev.artist} was singing something completely wild in the second verse of "${prev.title}".`,
        },
        {
          slot: "A",
          text: `Haha, please tell me you didn't write that misheard lyric in the margin of your notebook.`,
          speechText: `<laugh> Please tell me you didn't write that misheard lyric in the margin of your notebook.`,
        },
        {
          slot: "B",
          text: triviaLine || `I'm changing the subject with "${next.title}" by ${next.artist}${yearPhrase}.${attendanceSnippet}${requestShoutout}`,
        },
        ...(pacing === "long"
          ? [
              {
                slot: "A" as const,
                text: `Smart distraction. Listen closely to how ${next.artist} builds the hook right out of verse one.`,
              },
              {
                slot: "B" as const,
                text: `Headphones check—here comes "${next.title}" on ${station}.`,
              },
            ]
          : []),
      ],
      [
        {
          slot: "A",
          text: `Can we talk about how "${prev.title}" clears your head in under three minutes?${attendanceSnippet}`,
        },
        {
          slot: "B",
          text: `Wait until you hear the contrast—we're pivoting straight from ${prev.artist} into "${next.title}" by ${next.artist}${yearPhrase}.${requestShoutout}`,
        },
        {
          slot: "A",
          text: triviaLine || `That ${genreWord} texture${albumNote} flips the energy around your study desk instantaneously.`,
        },
        ...(pacing === "long"
          ? [
              {
                slot: "B" as const,
                text: `Exactly the kind of sharp left turn that makes track two wake up the whole crate.`,
              },
            ]
          : []),
      ],
      [
        {
          slot: "B",
          text: `Wait—were you quietly conducting the chorus of "${prev.title}" across the library table while the mic was off?`,
        },
        {
          slot: "A",
          text: `Haha, blame ${prev.artist} for writing a pre-chorus with zero chill.`,
          speechText: `<laugh> Blame ${prev.artist} for writing a pre-chorus with zero chill.`,
        },
        {
          slot: "B",
          text: triviaLine || `Keep that momentum rolling—"${next.title}" by ${next.artist}${yearNote} is queued up next.${attendanceSnippet}${requestShoutout}`,
        },
        ...(pacing === "long"
          ? [
              {
                slot: "A" as const,
                text: `Back to the screen, let's let ${next.artist} carry this sprint on ${station}.`,
              },
            ]
          : []),
      ],
      [
        {
          slot: "A",
          text: `Fun confession right after "${prev.title}": that opening riff carried me through two whole semesters of late-night papers.`,
        },
        {
          slot: "B",
          text: triviaLine || `Meanwhile, "${next.title}" by ${next.artist}${albumNote} is the sleeve I reach for whenever a session needs instant spark.${requestShoutout}`,
        },
        {
          slot: "A",
          text: `Both picks belong side by side.${attendanceSnippet} Cueing ${next.artist}.`,
        },
        ...(pacing === "long"
          ? [
              {
                slot: "B" as const,
                text: `Listen for how clean that snare sounds right as the first bar lands.`,
              },
            ]
          : []),
      ],
      [
        {
          slot: "B",
          text: `If "${prev.title}" is chapter one of tonight's study stack, what scene are we walking into right now?`,
        },
        {
          slot: "A",
          text: `Fourth-floor campus library at 11 PM, rain on the glass—because "${next.title}" by ${next.artist}${yearNote} owns that exact mood.${requestShoutout}`,
        },
        {
          slot: "B",
          text: triviaLine || `Visuals on point. Let's roll ${next.artist} on ${station}.`,
        },
        ...(pacing === "long"
          ? [
              {
                slot: "A" as const,
                text: `Wait for the middle eight—it sneaks right up on you.`,
              },
            ]
          : []),
      ],
    ],

    // =========================
    // TRACK 3 (index 2) — 4 ALL-DIFFERENT randomized banter scripts
    // =========================
    [
      [
        {
          slot: "A",
          text: `Notice how "${prev.title}" strips almost everything out of the mix right before that final chorus?`,
        },
        {
          slot: "B",
          text: `Pairing that with "${next.title}" by ${next.artist}${albumNote} feels like stepping out of a packed lecture hall into cool night air.${requestShoutout}`,
        },
        {
          slot: "A",
          text: triviaLine || `Wait for how quickly that ${genreWord} rhythm locks in once the beat arrives.${attendanceSnippet}`,
        },
        ...(pacing === "long"
          ? [
              {
                slot: "B" as const,
                text: `Honestly, whoever sequenced those two back to back deserves extra credit.`,
              },
            ]
          : []),
      ],
      [
        {
          slot: "B",
          text: `Quick studio quiz off "${prev.title}"—guess how many times that track got replayed on my headphones during finals week.`,
        },
        {
          slot: "A",
          text: `At least twelve, and I guarantee "${next.title}" by ${next.artist}${yearPhrase} is right next to it in your recent history.${requestShoutout}`,
        },
        {
          slot: "B",
          text: triviaLine || `Exposed on live radio—though ${next.artist} makes zero apologies for a hook this sticky.`,
        },
        ...(pacing === "long"
          ? [
              {
                slot: "A" as const,
                text: `Consider this track-three fuel for anyone staring down a blank doc right now.`,
              },
            ]
          : []),
      ],
      [
        {
          slot: "A",
          text: `Crazy how "${prev.title}" still sounds fresh next to records made twenty years later.`,
        },
        {
          slot: "B",
          text: triviaLine || `Right? And putting ${next.artist}'s "${next.title}"${yearNote} after it connects the dots effortlessly.${requestShoutout}`,
        },
        {
          slot: "A",
          text: `Haha, I can see you tapping your pen on the desk like you produced the session.`,
          speechText: `<laugh> I can see you tapping your pen on the desk like you produced the session.`,
        },
        ...(pacing === "long"
          ? [
              {
                slot: "B" as const,
                text: `Every studio nerd has one track that does that—"${next.title}" happens to be mine.`,
              },
            ]
          : []),
      ],
      [
        {
          slot: "B",
          text: `Anybody tuning into ${station} mid-Pomodoro just hit the sweet spot of the crate.${attendanceSnippet}`,
        },
        {
          slot: "A",
          text: triviaLine || `Out of ${prev.artist}'s "${prev.title}" and straight into "${next.title}" by ${next.artist}${albumNote}.${requestShoutout}`,
        },
        {
          slot: "B",
          text: `Keep your volume right where it is—the opening synth line on this one cuts straight through.`,
        },
        ...(pacing === "long"
          ? [
              {
                slot: "A" as const,
                text: `Plus that tempo shift gives the whole third track slot a serious lift.`,
              },
            ]
          : []),
      ],
    ],

    // =========================
    // TRACK 4 (index 3) — 4 ALL-DIFFERENT randomized banter scripts
    // =========================
    [
      [
        {
          slot: "A",
          text: `Unpopular opinion after "${prev.title}": the outro is secretly better than the main hook.`,
        },
        {
          slot: "B",
          text: `Bold call! Next you're gonna tell me you only listen to "${next.title}" by ${next.artist} for the bassline.${requestShoutout}`,
        },
        {
          slot: "A",
          text: triviaLine || `Wait—have you actually listened to the low end on ${next.artist}'s mix? It carries the whole track.`,
        },
        ...(pacing === "long"
          ? [
              {
                slot: "B" as const,
                text: `Okay, I'll let everyone in the booth judge for themselves—rolling "${next.title}"${yearNote}.`,
              },
            ]
          : []),
      ],
      [
        {
          slot: "B",
          text: `Track four check-in on ${station}${freqNote}—if you've got forty tabs open and an iced coffee that ran dry an hour ago, we see you.${attendanceSnippet}`,
        },
        {
          slot: "A",
          text: triviaLine || `Also "${prev.title}" just got you through one more section, and "${next.title}" by ${next.artist}${yearNote} is built for the next page.${requestShoutout}`,
        },
        {
          slot: "B",
          text: `Honestly, editing slides to ${next.artist} feels way more cinematic than it has any right to.`,
        },
        ...(pacing === "long"
          ? [
              {
                slot: "A" as const,
                text: `Cueing up "${next.title}"—study soundtrack officially upgraded.`,
              },
            ]
          : []),
      ],
      [
        {
          slot: "A",
          text: `Love when two back-to-back songs share zero obvious genre DNA on paper, yet "${prev.title}" makes "${next.title}" hit harder.`,
        },
        {
          slot: "B",
          text: `That's the trick with ${next.artist}'s "${next.title}"${albumNote}—it carries a whole different ${genreWord} tension into the room.${requestShoutout}`,
        },
        {
          slot: "A",
          text: triviaLine || `Wait till the percussion kicks in around bar eight—it locks the whole transition down.`,
        },
        ...(pacing === "long"
          ? [
              {
                slot: "B" as const,
                text: `Pure booth whiplash in the best possible way.`,
              },
            ]
          : []),
      ],
      [
        {
          slot: "B",
          text: `Deadpan observation: ${prev.artist} made "${prev.title}" sound effortless, which is always a trap when you try mouthing the chorus in a quiet library.`,
        },
        {
          slot: "A",
          text: `Haha, don't act like you didn't silently lip-sync "${next.title}" by ${next.artist} on the third floor last week too.${requestShoutout}`,
          speechText: `<laugh> Don't act like you didn't silently lip-sync "${next.title}" by ${next.artist} on the third floor last week too.${requestShoutout}`,
        },
        {
          slot: "B",
          text: triviaLine || `Headphones stayed on for a reason.${attendanceSnippet} Here comes ${next.artist} on ${station}.`,
        },
        ...(pacing === "long"
          ? [
              {
                slot: "A" as const,
                text: `If you're studying solo in your dorm, go ahead and sing the chorus—nobody's grading that.`,
              },
            ]
          : []),
      ],
    ],

    // =========================
    // TRACK 5+ (index >= 4) — 4 ALL-DIFFERENT randomized banter scripts
    // =========================
    [
      [
        {
          slot: "B",
          text: `Five tracks deep on ${station} and "${prev.title}" still has me grinning like the first spin.`,
        },
        {
          slot: "A",
          text: triviaLine || `Wait till "${next.title}" by ${next.artist}${yearPhrase} slides in behind it—this ${genreWord} stretch is stacked.${requestShoutout}`,
        },
        {
          slot: "B",
          text: `Zero dead air tonight. Let's hear what ${next.artist} brought to the table.`,
        },
        ...(pacing === "long"
          ? [
              {
                slot: "A" as const,
                text: `Listen closely to the background harmonies tucked behind that second chorus.`,
              },
            ]
          : []),
      ],
      [
        {
          slot: "A",
          text: `Between ${prev.artist}'s "${prev.title}" and what's sitting on platter two, tonight's crate refuses to miss a beat.`,
        },
        {
          slot: "B",
          text: `Up next: "${next.title}" from ${next.artist}${albumNote}.${requestShoutout}`,
        },
        {
          slot: "A",
          text: triviaLine || `There's a gritty live-room warmth to how ${next.artist} recorded this one that cuts right through headphones.`,
        },
        ...(pacing === "long"
          ? [
              {
                slot: "B" as const,
                text: `Rolling track five-plus energy straight through the glass.`,
              },
            ]
          : []),
      ],
      [
        {
          slot: "B",
          text: `Honestly, if a crowd heard "${prev.title}" followed by "${next.title}" at a tiny club, the floor would lose its mind.`,
        },
        {
          slot: "A",
          text: triviaLine || `Wait—${next.artist}'s "${next.title}"${yearNote} actually has that exact midnight-encore bounce.${requestShoutout}`,
        },
        {
          slot: "B",
          text: `Haha, you're already reaching for the fader before I can finish the sentence.`,
          speechText: `<laugh> You're already reaching for the fader before I can finish the sentence.`,
        },
        ...(pacing === "long"
          ? [
              {
                slot: "A" as const,
                text: `Can't waste a good intro—let's drop ${next.artist} right now.`,
              },
            ]
          : []),
      ],
      [
        {
          slot: "A",
          text: `One detail I always appreciate late in a set: how a track like "${prev.title}" clears space for a bold opener like "${next.title}".`,
        },
        {
          slot: "B",
          text: triviaLine || `Especially when it's ${next.artist}${yearPhrase}${albumNote}—the opening texture hits completely clean.${requestShoutout}`,
        },
        {
          slot: "A",
          text: `Settling back in for "${next.title}" right here on ${station}.`,
        },
        ...(pacing === "long"
          ? [
              {
                slot: "B" as const,
                text: `Keep locked in—still plenty more records waiting in this stack.`,
              },
            ]
          : []),
      ],
    ],
  ];

  const bucketIdx = Math.min(Math.max(0, trackPos - 1), trackPositionBanterBuckets.length - 1);
  const chosen = pickFreshTemplate(trackPositionBanterBuckets[bucketIdx], recentBreaks);
  const mapped: BanterTurn[] = chosen.map((turn) => ({
    host: turn.slot === "A" ? hostA.name : hostB.name,
    slot: turn.slot,
    text: turn.text,
    ...(turn.speechText ? { speechText: turn.speechText } : {}),
  }));
  return pacing === "medium" && mapped.length > 3 ? mapped.slice(0, 3) : mapped;
}

function buildFallbackOutroTurns(
  prev: Track | null,
  hostA: HostPersona,
  hostB: HostPersona,
  ctx: PromptContext,
  trackCount?: number,
): BanterTurn[] {
  const station = ctx.stationName || "AIRROOM";
  const freqNote = ctx.stationFrequency ? ` on ${ctx.stationFrequency}` : "";
  const countNote =
    trackCount && trackCount > 1 ? ` across ${trackCount} tracks` : "";
  const attendanceCallout = buildPublicAttendanceClause(ctx.listenerCount, ctx.isPublicBooth);
  const attendanceNote = attendanceCallout ? ` ${attendanceCallout}` : "";
  const courseTag = ctx.studyContext?.courseTitle
    ? ` on ${ctx.studyContext.courseTitle}`
    : "";
  const closingLine = prev
    ? `Letting ${prev.artist}'s "${prev.title}" wrap up this ${station} study run${courseTag} felt weirdly cinematic.`
    : `That wraps up another focused set${courseTag} in the ${station} booth.`;

  if (ctx.hostFormat === "solo") {
    const soloOutros: BanterTurn[][] = [
      [
        {
          host: hostA.name,
          slot: "A",
          text: `${closingLine} Hard to believe we flew through that whole set${countNote}.${attendanceNote}`,
        },
        {
          host: hostA.name,
          slot: "A",
          text: `I'm ${hostA.name}—hope you crushed what was on your screen on ${station}${freqNote}. Same study desk next session.`,
        },
      ],
      [
        {
          host: hostA.name,
          slot: "A",
          text: `That brings this study spin${countNote} to a clean close${prev ? ` after "${prev.title}" by ${prev.artist}` : ""}.${attendanceNote}`,
        },
        {
          host: hostA.name,
          slot: "A",
          text: `${hostA.name} signing off from ${station}${freqNote}—close out those extra tabs and rest up.`,
        },
      ],
      [
        {
          host: hostA.name,
          slot: "A",
          text: `${prev ? `"${prev.title}" from ${prev.artist}` : "That final sleeve"} was the exact right final note to close the notebook on.${attendanceNote}`,
        },
        {
          host: hostA.name,
          slot: "A",
          text: `Thanks for locking in on ${station}${freqNote}. I'm ${hostA.name}—catch you on the next spin.`,
        },
      ],
      [
        {
          host: hostA.name,
          slot: "A",
          text: `Crate's empty, red light's fading down on ${station}${freqNote}.${attendanceNote}`,
        },
        {
          host: hostA.name,
          slot: "A",
          text: `Appreciate every minute you studied alongside me${countNote}—rest up and see you next spin.`,
        },
      ],
    ];
    return pickRandom(soloOutros);
  }

  const duoOutros: BanterTurn[][] = [
    [
      {
        host: hostA.name,
        slot: "A",
        text: `${closingLine} Honestly, that whole study set${countNote} flew by way too fast.${attendanceNote}`,
      },
      {
        host: hostB.name,
        slot: "B",
        text: `Haha, I barely survived resisting a three-hour tangent on that bridge while people were trying to focus.`,
        speechText: `<laugh> I barely survived resisting a three-hour tangent on that bridge while people were trying to focus.`,
      },
      {
        host: hostA.name,
        slot: "A",
        text: `Thanks for locking in with ${hostB.name} and me on ${station}${freqNote}.`,
      },
      {
        host: hostB.name,
        slot: "B",
        text: `Save your notes, hydrate, and we'll catch you next session.`,
      },
    ],
    [
      {
        host: hostB.name,
        slot: "B",
        text: `Closing out the crate${countNote}${prev ? ` with ${prev.artist}'s "${prev.title}"` : ""} hits way sweeter than finishing an essay at 1 AM.${attendanceNote}`,
      },
      {
        host: hostA.name,
        slot: "A",
        text: `Not bad for two hosts who disagreed on the opener five minutes before going live.`,
      },
      {
        host: hostB.name,
        slot: "B",
        text: `Thanks for keeping ${station}${freqNote} company tonight—we'll stack a fresh study crate soon.`,
      },
    ],
    [
      {
        host: hostA.name,
        slot: "A",
        text: `${prev ? `"${prev.title}"` : "That closer"} is fading into quiet-floor silence—always the bittersweet minute in the ${station} booth.${attendanceNote}`,
      },
      {
        host: hostB.name,
        slot: "B",
        text: `Already eyeing which records missed the cut so we can sneak them into tomorrow's session.`,
      },
      {
        host: hostA.name,
        slot: "A",
        text: `From ${hostB.name} and ${hostA.name} on ${station}${freqNote}: goodnight and good luck with the rest of your week.`,
      },
    ],
    [
      {
        host: hostB.name,
        slot: "B",
        text: `That's a wrap on ${station}${freqNote}${countNote}! Zero skips, solid focus, plenty of good grooves.${attendanceNote}`,
      },
      {
        host: hostA.name,
        slot: "A",
        text: `Big love to everyone studying from a dorm desk, campus library, or late-night coffee table tonight.`,
      },
      {
        host: hostB.name,
        slot: "B",
        text: `Tucking the sleeves away—catch you next time on ${station}.`,
      },
    ],
  ];
  return pickRandom(duoOutros);
}

function createTurnSchema(
  hostA: HostPersona,
  hostB: HostPersona,
  hostFormat: HostFormat,
) {
  return {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        host: {
          type: Type.STRING,
          enum: hostFormat === "solo" ? [hostA.name] : [hostA.name, hostB.name],
        },
        text: {
          type: Type.STRING,
          description: "Clean spoken dialogue line without brackets or XML tags.",
        },
        speechText: {
          type: Type.STRING,
          description:
            "Optional studio TTS variant using <laugh>, <gasp>, <breath>, |yeah|, or |mhm| sparingly where natural.",
        },
      },
      required: ["host", "text"],
    },
  };
}

export interface BanterScriptOptions {
  kind?: BreakKind;
  showName?: string;
  trackCount?: number;
  trackIndex?: number;
  upcomingTrack?: Track | null;
  earlierTracks?: Array<{ title: string; artist: string }>;
  recentBreaks?: string[];
  hosts?: HostDuo;
  hostFormat?: HostFormat;
  banterLength?: BanterLength;
  showFormat?: ShowFormat;
  customVibe?: string;
  stationFrequency?: string;
  stationTagline?: string;
  broadcastSeed?: string;
  bridgeContext?: TransitionBridgeContext | null;
  callInNote?: { callerName: string; transcript: string } | null;
  clockContext?: ClockWeatherContext | null;
  studyContext?: StudyBreakContext | null;
  isStationId?: boolean;
  listenerCount?: number;
  isPublicBooth?: boolean;
}

export async function generateBanterScript(
  prev: Track | null,
  next: Track | null,
  deepDive = false,
  options: BanterScriptOptions = {},
): Promise<{
  turns: BanterTurn[];
  deepDive: boolean;
  sources: BreakSource[];
  kind: BreakKind;
}> {
  const [hostA, hostB] = sanitizeHostDuo(options.hosts);
  const hostFormat: HostFormat = options.hostFormat === "solo" ? "solo" : "duo";
  const banterLength: BanterLength =
    options.banterLength === "short" || options.banterLength === "deep"
      ? options.banterLength
      : "balanced";
  const effectiveDeepDive =
    banterLength === "deep" ? true : banterLength === "short" ? false : deepDive;

  const showLabel = options.showName?.trim() || "AIRROOM";
  const wildcardTheme = pickWildcardTheme(options.broadcastSeed);
  const listenerCount =
    typeof options.listenerCount === "number" && Number.isFinite(options.listenerCount)
      ? Math.max(0, Math.floor(options.listenerCount))
      : undefined;
  const isPublicBooth = Boolean(options.isPublicBooth);
  const showFormat: ShowFormat =
    options.showFormat === "crate-diggers" ||
    options.showFormat === "midnight-lounge" ||
    options.showFormat === "deep-cuts"
      ? options.showFormat
      : "hangout";
  const promptCtx: PromptContext = {
    hostFormat,
    banterLength,
    showFormat,
    stationName: showLabel,
    stationFrequency: options.stationFrequency?.trim().slice(0, 16),
    stationTagline: options.stationTagline?.trim().slice(0, 64),
    customVibe: options.customVibe?.trim().slice(0, 160),
    wildcardTheme,
    listenerCount,
    isPublicBooth,
    studyContext: options.studyContext ?? null,
    clockContext: options.clockContext ?? null,
  };

  const recentLines = (options.recentBreaks ?? [])
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(-6);
  const resolvedKind: BreakKind =
    options.kind ?? (next === null ? "outro" : prev === null ? "intro" : "break");
  const countLabel =
    options.trackCount && options.trackCount > 0
      ? `${options.trackCount}-track crate`
      : "vinyl crate";
  const speakerLabel =
    hostFormat === "solo" ? hostA.name : `${hostA.name} and ${hostB.name}`;
  const promptMode: "standard" | "intro" | "outro" | "deep" =
    resolvedKind === "outro"
      ? "outro"
      : resolvedKind === "intro"
        ? "intro"
        : effectiveDeepDive
          ? "deep"
          : "standard";
  const pacingTier = resolveDialoguePacingTier(
    promptMode,
    banterLength,
    recentLines,
    options.studyContext,
    options.trackIndex,
  );
  const forbiddenOpeners = extractRecentOpeningStarters(recentLines);
  const lastLead = detectLastLeadSpeaker(recentLines, hostA, hostB);
  const leadSpeakerHint =
    hostFormat === "duo" && resolvedKind === "break" && lastLead
      ? lastLead === "A"
        ? hostB.name
        : hostA.name
      : undefined;

  const continuityBlock =
    recentLines.length > 0
      ? `\nEarlier in this same broadcast (DO NOT repeat these topics, jokes, sentence openings, or phrasing):\n${recentLines
          .map((line, i) => `- Break ${i + 1}: ${line}`)
          .join("\n")}`
      : "";

  const angleCue = pickNonRepetitiveAngle(
    recentLines,
    pacingTier,
    options.trackIndex,
  );

  const clockLine = options.clockContext?.timeLabel
    ? `\nLive station clock & local weather context: It is currently ${options.clockContext.timeLabel} (${options.clockContext.daypart})${
        options.clockContext.weatherSummary
          ? ` with ${options.clockContext.weatherSummary} outside`
          : ""
      }. Use this to anchor the room's real-time study atmosphere smoothly.`
    : "";

  const isStationId = resolvedKind === "station-id" || Boolean(options.isStationId);
  const studyCueLine = isStationId
    ? ""
    : buildStudyPromptCue(options.studyContext, resolvedKind, options.clockContext);

  if (resolvedKind === "outro") {
    const outroDossier = prev
      ? await Promise.race([
          fetchSmartTrackDossier(prev, 2800),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 1700)),
        ])
      : null;
    const outroFacts = selectRotatedFacts(outroDossier, recentLines, 1);
    const outroResearchLine =
      outroFacts.length > 0
        ? `\nVerified closing track note: ${outroFacts[0].text}`
        : "";
    const outroCallback =
      options.earlierTracks && options.earlierTracks.length > 0
        ? `\nOptional earlier-set callback: We also played "${pickRandom(options.earlierTracks).title}" earlier in this show.`
        : "";

    const attendancePromptHint =
      typeof listenerCount === "number" &&
      listenerCount > 0 &&
      (isPublicBooth || listenerCount > 1)
        ? `\nLive booth attendance: Today we have ${listenerCount} ${
            listenerCount === 1 ? "listener" : "listeners"
          } tuned in.`
        : "";

    const outroPrompt = prev
      ? `Closing song that just finished: ${formatTrackDescription(prev)}.\nStation / show name: ${showLabel} (${countLabel}).${clockLine}${studyCueLine}${attendancePromptHint}${outroResearchLine}${outroCallback}${continuityBlock}\nCreative direction: ${angleCue}\nWrite the closing Show Outro with ${speakerLabel} giving the student listener a warm, personal send-off after their session, landing one sharp final laugh or callback, and signing off.`
      : `Station / show name: ${showLabel} (${countLabel}).${clockLine}${studyCueLine}${attendancePromptHint}${continuityBlock}\nCreative direction: Vary your closing wording freshly.\nWrite the closing Show Outro with ${speakerLabel} giving the student listener a warm, personal send-off and signing off.`;

    if (!process.env.GEMINI_API_KEY) {
      return {
        turns: buildFallbackOutroTurns(
          prev,
          hostA,
          hostB,
          promptCtx,
          options.trackCount,
        ),
        deepDive: false,
        sources: outroDossier?.sources ?? [],
        kind: "outro",
      };
    }

    try {
      const response = await withRetry(() =>
        getAi().models.generateContent({
          model: "gemini-4-hydrogen",
          contents: outroPrompt,
          config: {
            systemInstruction: buildSystemPrompt(
              "outro",
              hostA,
              hostB,
              promptCtx,
              pacingTier,
              undefined,
              forbiddenOpeners,
            ),
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: "application/json",
            responseSchema: createTurnSchema(hostA, hostB, hostFormat),
          },
        }),
      );

      const turns = sanitizeTurns(response.text ?? "", hostA, hostB, hostFormat);
      return {
        turns,
        deepDive: false,
        sources: (outroDossier?.sources ?? []).slice(0, 3),
        kind: "outro",
      };
    } catch {
      return {
        turns: buildFallbackOutroTurns(
          prev,
          hostA,
          hostB,
          promptCtx,
          options.trackCount,
        ),
        deepDive: false,
        sources: (outroDossier?.sources ?? []).slice(0, 3),
        kind: "outro",
      };
    }
  }

  if (!next) {
    throw new Error("A next track is required to generate radio banter.");
  }

  const requestLine = next.requestNote?.trim()
    ? `\nListener Request / Dedication note for this upcoming song: "${next.requestNote.trim().slice(0, 140)}". Shout out this listener request with warmth or humor as you introduce "${next.title}".`
    : "";
  const positionCue =
    typeof options.trackIndex === "number" &&
    typeof options.trackCount === "number" &&
    options.trackCount > 1
      ? ` (Track ${options.trackIndex + 1} of ${options.trackCount})`
      : "";
  const upcomingHint =
    pacingTier !== "short" && options.upcomingTrack?.title
      ? `\nTease later if natural (optional): "${options.upcomingTrack.title}" by ${options.upcomingTrack.artist} is waiting further down the crate.`
      : "";
  const bridgeDirective =
    options.bridgeContext && resolvedKind !== "intro"
      ? `\nLISTENER TRANSITION WEAVER CUE (${
          options.bridgeContext.mode === "paired"
            ? "Listener-Paired Back-to-Back Sleeves"
            : "Listener Bridged with Current Record"
        }): The listener deliberately paired "${options.bridgeContext.fromTitle}" by ${options.bridgeContext.fromArtist} directly into "${options.bridgeContext.toTitle}" by ${options.bridgeContext.toArtist}. Make this intentional two-track bridge the centerpiece of the break—highlight what connects them musically (shared era, sample DNA, tempo curve, production palette, or emotional plot twist) and land the handoff smoothly!`
      : "";

  const callInDirective = options.callInNote
    ? `\nLIVE LISTENER CALL-IN VOICE MEMO JUST AIRED: A listener named "${options.callInNote.callerName || "a caller"}" just left this voice memo on air right before you speak: "${
        options.callInNote.transcript || "(caller dropped a quick voice shoutout for the booth)"
      }". React directly and warmly to ${options.callInNote.callerName || "our caller"}'s voice note first with real humor or appreciation, THEN cue up "${next.title}" by ${next.artist}.`
    : "";

  // Smart research on most breaks (intro, standard breaks, deep dives, bridges);
  // keep Station IDs fast and cap live research wait tightly while pre-warm finishes in the background.
  let nextDossier: TrackDossierEntry | null = null;
  let pairInsight: PairConnectionEntry | null = null;
  if (isStationId) {
    nextDossier = trackDossierCache.get(getDossierKey(next)) ?? null;
  } else {
    const dossierBudgetMs = effectiveDeepDive
      ? 2200
      : resolvedKind === "intro"
        ? 1100
        : 1000;
    const pairBudgetMs = effectiveDeepDive ? 1600 : 900;
    const shouldCheckPair = Boolean(
      prev && (resolvedKind === "break" || Boolean(options.bridgeContext)),
    );
    const [dossierRes, pairRes] = await Promise.all([
      Promise.race([
        fetchSmartTrackDossier(next, effectiveDeepDive ? 3200 : 2400),
        new Promise<null>((resolve) =>
          setTimeout(() => resolve(null), dossierBudgetMs),
        ),
      ]),
      shouldCheckPair && prev
        ? Promise.race([
            fetchTrackPairingInsight(prev, next, effectiveDeepDive ? 2600 : 2000),
            new Promise<null>((resolve) =>
              setTimeout(() => resolve(null), pairBudgetMs),
            ),
          ])
        : Promise.resolve(null),
    ]);
    nextDossier = dossierRes;
    pairInsight = pairRes;
  }

  const rotatedFacts = selectRotatedFacts(
    nextDossier,
    recentLines,
    isStationId ? 1 : effectiveDeepDive ? 3 : 2,
  );

  const pillarNames: Record<FactPillar, string> = {
    production: "Producer / Samples / Studio",
    newsAndCharts: "Recent News / Tours / Charts",
    popCulture: "Pop Culture / Cultural Hook",
    backstory: "Origin / Studio Lore",
  };

  const dossierBlock =
    rotatedFacts.length > 0
      ? `\nVerified Google Search Research Dossier for "${next.title}" (pick the sharpest detail naturally—never read it like a list):\n${rotatedFacts
          .map((f) => `- [${pillarNames[f.pillar]}] ${f.text}`)
          .join("\n")}`
      : "";

  const pairBlock = pairInsight?.insight
    ? `\nBack-to-Back Connection / Contrast (${prev?.artist ?? "prev"} → ${next.artist}): ${pairInsight.insight}`
    : "";

  const earlierCallback =
    !isStationId &&
    options.earlierTracks &&
    options.earlierTracks.length > 0 &&
    Math.random() < 0.35
      ? (() => {
          const past = pickRandom(options.earlierTracks);
          return `\nOptional Set Callback: Earlier in this broadcast you played "${past.title}" by ${past.artist}—feel free to drop a quick playful callback if it sparks a contrast or joke.`;
        })()
      : "";

  const surpriseMoment = maybeRollSurpriseMoment(
    recentLines,
    resolvedKind,
    Boolean(options.callInNote || options.bridgeContext),
  );
  const surpriseLine = surpriseMoment ? `\n${surpriseMoment}` : "";

  const combinedSourcesMap = new Map<string, BreakSource>();
  for (const s of [...(nextDossier?.sources ?? []), ...(pairInsight?.sources ?? [])]) {
    if (!combinedSourcesMap.has(s.url)) {
      combinedSourcesMap.set(s.url, s);
    }
  }
  const collectedSources = Array.from(combinedSourcesMap.values()).slice(0, 3);

  const attendancePromptLine =
    typeof listenerCount === "number" &&
    listenerCount > 0 &&
    (isPublicBooth || listenerCount > 1)
      ? `\nLive Public Booth Attendance: Today we have ${listenerCount} ${
          listenerCount === 1 ? "listener" : "listeners"
        } tuned into this booth right now—mention today's listener count naturally on air (e.g., "Today we have ${listenerCount} ${
          listenerCount === 1 ? "listener" : "listeners"
        } locked in with us...").`
      : "";

  const stationIdDirective = isStationId
    ? `\nSTATION ID SWEEPER BREAK: Write a crisp, punchy 2-turn radio Station ID break celebrating "${showLabel}"${
        promptCtx.stationFrequency ? ` on ${promptCtx.stationFrequency}` : ""
      }${
        options.clockContext?.timeLabel
          ? `, calling out ${options.clockContext.timeLabel}${
              options.clockContext.weatherSummary
                ? ` and ${options.clockContext.weatherSummary}`
                : ""
            }`
          : ""
      }${
        typeof listenerCount === "number" &&
        listenerCount > 0 &&
        (isPublicBooth || listenerCount > 1)
          ? `, noting that today we have ${listenerCount} ${
              listenerCount === 1 ? "listener" : "listeners"
            } in the booth`
          : ""
      }${
        rotatedFacts[0] ? ` (optionally tease: ${rotatedFacts[0].text})` : ""
      }, and welcoming studying students (ages 18–26) back into "${next.title}" by ${next.artist}.`
    : "";

  const basePrompt =
    resolvedKind === "intro" || !prev
      ? `Opening the "${showLabel}" study broadcast (${countLabel}) for a student listener.${
          options.broadcastSeed ? ` [Session Variety Key: ${options.broadcastSeed}]` : ""
        }\nFirst track up next: ${formatTrackDescription(next)}.${requestLine}${clockLine}${studyCueLine}${attendancePromptLine}${callInDirective}${stationIdDirective}${dossierBlock}${upcomingHint}${continuityBlock}\nCreative direction: ${angleCue}${surpriseLine}\nThis Opening is the tone-setter for their entire study block: set the study atmosphere immediately, make it genuinely personal to them, and glide into "${next.title}" by ${next.artist}. Remember to put clean official typography in "text" and phonetic TTS-friendly spelling in "speechText".`
      : `Station: "${showLabel}"${positionCue} (explicitly for a studying college/grad student).${
          options.broadcastSeed ? ` [Session Variety Key: ${options.broadcastSeed}]` : ""
        }\nJust played: ${formatTrackDescription(prev)}.\nUp next: ${formatTrackDescription(next)}.${requestLine}${bridgeDirective}${clockLine}${studyCueLine}${attendancePromptLine}${callInDirective}${stationIdDirective}${dossierBlock}${pairBlock}${earlierCallback}${upcomingHint}${continuityBlock}\nCreative direction: ${angleCue}${surpriseLine}\nWrite a sharp, personal, student-relatable radio break & Liner Notes between these two tracks with ${speakerLabel}—keep official spellings in "text" and phonetic TTS-friendly spellings in "speechText", matching the pacing directive and avoiding repeating earlier breaks.`;

  if (!process.env.GEMINI_API_KEY) {
    if (options.callInNote) {
      const caller = options.callInNote.callerName || "our caller";
      const snippet = options.callInNote.transcript
        ? ` Love hearing "${options.callInNote.transcript.slice(0, 80)}"`
        : "";
      const turns: BanterTurn[] =
        hostFormat === "solo"
          ? [
              {
                host: hostA.name,
                slot: "A",
                text: `Big shoutout to ${caller} calling right into the ${showLabel} booth!${snippet} Dropping "${next.title}" by ${next.artist} right now.`,
              },
            ]
          : [
              {
                host: hostA.name,
                slot: "A",
                text: `That voice note from ${caller} just made my study shift.${snippet}`,
              },
              {
                host: hostB.name,
                slot: "B",
                text: `Seriously, thanks for phoning the booth, ${caller}—here comes "${next.title}" by ${next.artist} on ${showLabel}.`,
              },
            ];
      return { turns, deepDive: false, sources: [], kind: resolvedKind };
    }

    if (isStationId) {
      const timeTag = options.clockContext?.timeLabel
        ? ` It's ${options.clockContext.timeLabel}${
            options.clockContext.weatherSummary
              ? ` with ${options.clockContext.weatherSummary}`
              : ""
          }.`
        : "";
      const attendanceCallout = buildPublicAttendanceClause(listenerCount, isPublicBooth);
      const attendanceTag = attendanceCallout ? ` ${attendanceCallout}` : "";
      const freqTag = promptCtx.stationFrequency ? ` on ${promptCtx.stationFrequency}` : "";
      if (hostFormat === "solo") {
        const soloStationIds: BanterTurn[][] = [
          [{ host: hostA.name, slot: "A", text: `Quick station check—you're locked into ${showLabel}${freqTag}.${timeTag}${attendanceTag} Back into "${next.title}" by ${next.artist}.` }],
          [{ host: hostA.name, slot: "A", text: `${showLabel}${freqTag} rolling steady for your study block.${timeTag}${attendanceTag} Next sleeve up: "${next.title}" from ${next.artist}.` }],
          [{ host: hostA.name, slot: "A", text: `Stay locked in—${hostA.name} keeping the booth warm on ${showLabel}${freqTag}.${timeTag}${attendanceTag} Here's ${next.artist} with "${next.title}".` }],
          [{ host: hostA.name, slot: "A", text: `Booth check on ${showLabel}${freqTag}.${timeTag}${attendanceTag} Rolling straight into "${next.title}" by ${next.artist}.` }],
        ];
        return { turns: pickRandom(soloStationIds), deepDive: false, sources: [], kind: "station-id" };
      }
      const duoStationIds: FallbackTemplateLine[][] = [
        [
          { slot: "A", text: `You're locked into ${showLabel}${freqTag}.${timeTag}${attendanceTag}` },
          { slot: "B", text: `Keeping the study crate turning with "${next.title}" from ${next.artist}.` },
        ],
        [
          { slot: "B", text: `Quick station ID on ${showLabel}${freqTag}—${hostB.name} and ${hostA.name} in the booth.${timeTag}${attendanceTag}` },
          { slot: "A", text: `Sliding straight into "${next.title}" by ${next.artist}.` },
        ],
        [
          { slot: "A", text: `Stay locked right here on ${showLabel}${freqTag}.${timeTag}${attendanceTag}` },
          { slot: "B", text: `Cueing up ${next.artist}'s "${next.title}" right now.` },
        ],
        [
          { slot: "B", text: `Fresh needle, clean levels on ${showLabel}${freqTag}.${timeTag}${attendanceTag}` },
          { slot: "A", text: `Back into focus with "${next.title}" by ${next.artist}.` },
        ],
      ];
      const chosenId = pickFreshTemplate(duoStationIds, recentLines);
      const turns: BanterTurn[] = chosenId.map((t) => ({
        host: t.slot === "A" ? hostA.name : hostB.name,
        slot: t.slot,
        text: t.text,
      }));
      return { turns, deepDive: false, sources: [], kind: "station-id" };
    }

    const wiki =
      effectiveDeepDive || pacingTier === "long"
        ? await fetchWikipediaTrackResearch(next, 1800)
        : null;
    return {
      turns: buildFallbackBanterTurns(
        prev,
        next,
        hostA,
        hostB,
        promptCtx,
        pacingTier,
        recentLines,
        wiki?.summary,
        options.bridgeContext,
        options.trackIndex,
      ),
      deepDive: effectiveDeepDive,
      sources: wiki?.sources ?? collectedSources,
      kind: resolvedKind,
    };
  }

  const targetMode: "standard" | "intro" | "deep" =
    effectiveDeepDive ? "deep" : resolvedKind === "intro" ? "intro" : "standard";
  const targetPacing: DialoguePacingTier =
    isStationId ? "short" : effectiveDeepDive ? "long" : pacingTier;
  const scriptSystemPrompt = buildSystemPrompt(
    targetMode,
    hostA,
    hostB,
    promptCtx,
    targetPacing,
    leadSpeakerHint,
    forbiddenOpeners,
  );

  try {
    const response = await withRetry(() =>
      getAi().models.generateContent({
        model: "gemini-4-hydrogen",
        contents: basePrompt,
        config: {
          systemInstruction: scriptSystemPrompt,
          thinkingConfig: {
            thinkingLevel: effectiveDeepDive ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW,
          },
          responseMimeType: "application/json",
          responseSchema: createTurnSchema(hostA, hostB, hostFormat),
        },
      }),
    );

    const turns = sanitizeTurns(response.text ?? "", hostA, hostB, hostFormat);
    return {
      turns,
      deepDive: effectiveDeepDive,
      sources: collectedSources,
      kind: isStationId ? "station-id" : resolvedKind,
    };
  } catch {
    return {
      turns: buildFallbackBanterTurns(
        prev,
        next,
        hostA,
        hostB,
        promptCtx,
        targetPacing,
        recentLines,
        rotatedFacts[0]?.text,
        options.bridgeContext,
        options.trackIndex,
      ),
      deepDive: effectiveDeepDive,
      sources: collectedSources,
      kind: isStationId ? "station-id" : resolvedKind,
    };
  }
}

export async function generateAutoDjTrackQueries(options: {
  recentTracks: Array<{ title: string; artist: string; genre?: string; year?: string }>;
  stationName?: string;
  customVibe?: string;
  count?: number;
}): Promise<string[]> {
  const recent = options.recentTracks.slice(-14);
  const count = Math.max(2, Math.min(6, options.count ?? 4));
  const recentKeys = new Set(
    recent.map((t) => `${t.title.toLowerCase()}::${t.artist.toLowerCase()}`),
  );

  const recentListText = recent
    .map(
      (t, idx) =>
        `${idx + 1}. "${t.title}" by ${t.artist}${t.genre ? ` [${t.genre}]` : ""}${t.year ? ` (${t.year})` : ""}`,
    )
    .join("\n");

  if (process.env.GEMINI_API_KEY && recent.length > 0) {
    const vibeAndCrate = `${options.customVibe ?? ""} ${recentListText}`.toLowerCase();
    const allowsLiveOrCover =
      /\b(?:live|cover|unplugged|acoustic|remix|tribute)\b/.test(vibeAndCrate);
    try {
      const prompt = `You are the Music Director for radio station "${options.stationName || "AIRROOM"}".${
        options.customVibe ? `\nStation vibe: ${options.customVibe}` : ""
      }\nRecent songs in the broadcast crate:\n${recentListText}\n\nPick ${count} well-known real songs that naturally continue this crate's sound, tempo, and mood without repeating ANY song or artist already listed above.${
        allowsLiveOrCover
          ? ""
          : "\nPick ONLY original studio recordings by the original artist — never suggest live versions, cover versions, tribute recordings, karaoke, acoustic sessions, or remixes."
      }\nReturn ONLY a JSON array of objects: [{"artist": "...", "title": "..."}].`;

      const response = await withRetry(() =>
        getAi().models.generateContent({
          model: "gemini-4-hydrogen",
          contents: prompt,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  artist: { type: Type.STRING },
                  title: { type: Type.STRING },
                },
                required: ["artist", "title"],
              },
            },
          },
        }),
      );

      const cleaned = stripCodeFences(response.text ?? "[]");
      const parsed = JSON.parse(cleaned) as unknown;
      if (Array.isArray(parsed)) {
        const queries: string[] = [];
        for (const row of parsed) {
          if (
            row &&
            typeof row === "object" &&
            "artist" in row &&
            "title" in row &&
            typeof row.artist === "string" &&
            typeof row.title === "string"
          ) {
            const artist = row.artist.trim();
            const title = row.title.trim();
            if (!artist || !title) continue;
            if (
              !allowsLiveOrCover &&
              /(?:\(|\[|-\s*)(?:live\b|cover\b|tribute\b|karaoke\b|remix\b|acoustic\b|unplugged\b)/i.test(
                `${title} ${artist}`,
              )
            ) {
              continue;
            }
            const key = `${title.toLowerCase()}::${artist.toLowerCase()}`;
            if (recentKeys.has(key)) continue;
            recentKeys.add(key);
            queries.push(`${artist} - ${title}`);
          }
        }
        if (queries.length > 0) {
          return queries.slice(0, count);
        }
      }
    } catch {
      // Fall through to genre/artist seed fallback
    }
  }

  const genreRaw = (recent.find((t) => t.genre)?.genre || "pop").toLowerCase();
  const FALLBACK_CATALOG: Record<string, string[]> = {
    pop: [
      "Dua Lipa - Levitating",
      "The Weeknd - Blinding Lights",
      "Carly Rae Jepsen - Run Away with Me",
      "Robyn - Dancing On My Own",
      "Harry Styles - As It Was",
      "Tears for Fears - Everybody Wants to Rule the World",
      "Madonna - Into the Groove",
      "Charli XCX - 360",
    ],
    rnb: [
      "Sade - Smooth Operator",
      "Frank Ocean - Pink + White",
      "SZA - Snooze",
      "Ginuwine - Pony",
      "TLC - No Scrubs",
      "Anderson .Paak - Come Down",
      "Usher - You Make Me Wanna...",
      "D'Angelo - Brown Sugar",
    ],
    rock: [
      "Fleetwood Mac - Dreams",
      "Tame Impala - The Less I Know the Better",
      "Arctic Monkeys - Do I Wanna Know?",
      "Talking Heads - This Must Be the Place",
      "The Strokes - Last Nite",
      "Queen - Another One Bites the Dust",
      "Paramore - Ain't It Fun",
      "David Bowie - Let's Dance",
    ],
    electronic: [
      "Daft Punk - Instant Crush",
      "Kaytranada - 10%",
      "Disclosure - Latch",
      "RÜFÜS DU SOL - Innerbloom",
      "Justice - D.A.N.C.E.",
      "Chromeo - Jealous (I Ain't With It)",
      "Empire of the Sun - Walking on a Dream",
      "Jungle - Back On 74",
    ],
    hiphop: [
      "OutKast - Ms. Jackson",
      "A Tribe Called Quest - Electric Relaxation",
      "Kendrick Lamar - Luther",
      "Tyler, The Creator - See You Again",
      "Mac Miller - What's the Use?",
      "Childish Gambino - Redbone",
      "De La Soul - Me Myself and I",
      "Lauryn Hill - Doo Wop (That Thing)",
    ],
  };

  let bucket = FALLBACK_CATALOG.pop;
  if (/r&b|soul|funk|motown/.test(genreRaw)) bucket = FALLBACK_CATALOG.rnb;
  else if (/rock|alt|indie|punk/.test(genreRaw)) bucket = FALLBACK_CATALOG.rock;
  else if (/elec|dance|house|synth|disco/.test(genreRaw)) bucket = FALLBACK_CATALOG.electronic;
  else if (/hip|rap/.test(genreRaw)) bucket = FALLBACK_CATALOG.hiphop;

  const candidates = bucket.filter((entry) => {
    const [artist, title] = entry.split(" - ");
    if (!artist || !title) return false;
    return !recentKeys.has(`${title.toLowerCase()}::${artist.toLowerCase()}`);
  });
  const pool = candidates.length >= count ? candidates : [...bucket, ...FALLBACK_CATALOG.pop];
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

export type OrbMatchPillar = "age" | "artist" | "genre" | "sound" | "tempo";
export type OrbTempoEnergy = "match" | "slow" | "mid" | "upbeat" | "high";
export type OrbArtistDiscovery = "close" | "balanced" | "discover";

export interface OrbDnaProfile {
  eraLabel: string;
  targetMinYear: number | null;
  targetMaxYear: number | null;
  medianYear: number | null;
  medianBpm: number | null;
  artists: string[];
  relatedArtists: string[];
  genres: string[];
  soundSignature: string;
}

export interface OrbCuratedPlan {
  queries: string[];
  moodDirectTracks: string[];
  searchSeeds: string[];
  note: string;
  stationTitle: string;
  soundSignature: string;
  usedAi: boolean;
}

export interface OrbFavoriteMeta {
  title: string;
  artist: string;
  genre?: string;
  year?: string;
  bpm?: number | null;
}

export interface MoodIntent {
  playlistQueries: string[];
  directTracks: string[];
  seeds: string[];
  moodNoun: string;
  soundHints: string[];
}

export function interpretMoodIntent(mood: string): MoodIntent {
  const m = mood.toLowerCase();
  const playlistQueries: string[] = [];
  const directTracks: string[] = [];
  const seeds: string[] = [];
  const soundHints: string[] = [];
  let moodNoun = "";

  // 1. Bold / Baddie / Anti-ex / Main Character / Empowerment
  if (
    /fuck men|hate men|\bmen\b|anti[- ]?ex|baddie|bad bitch|girl power|main character|boss|confident|petty|villain|revenge|independent|hot girl|savage|toxic/.test(
      m,
    )
  ) {
    moodNoun = "Main Character";
    playlistQueries.push("baddie pop", "female empowerment pop", "confident pop");
    directTracks.push(
      "RAYE - Escapism.",
      "Miley Cyrus - Flowers",
      "Sabrina Carpenter - Espresso",
      "Sabrina Carpenter - Please Please Please",
      "Chappell Roan - Good Luck, Babe!",
      "Olivia Rodrigo - good 4 u",
      "Dua Lipa - New Rules",
      "Dua Lipa - IDGAF",
      "Tate McRae - greedy",
      "Lola Young - Messy",
      "Ariana Grande - thank u, next",
      "Maisie Peters - Lost The Breakup",
      "Renee Rapp - Poison Poison",
      "FLETCHER - Becky's So Hot",
      "Zara Larsson - Can't Tame Her",
      "Little Mix - Shout Out to My Ex",
    );
    seeds.push("RAYE", "Sabrina Carpenter", "Chappell Roan", "Tate McRae", "Lola Young");
    soundHints.push("Punchy hooks & fearless pop attitude");
  }

  // 2. Nail salon / Getting ready / Glam / Brunch / Shopping
  if (
    /nail salon|salon|\bnails\b|getting ready|makeup|grwm|brunch|shopping|boutique|glam|clean girl|girls night/.test(
      m,
    )
  ) {
    if (!moodNoun) moodNoun = "Glow Up";
    playlistQueries.push("nail salon", "getting ready pop", "clean girl aesthetic");
    directTracks.push(
      "Sabrina Carpenter - Feather",
      "Tyla - Water",
      "PinkPantheress - Boy's a liar Pt. 2",
      "Victoria Monet - On My Mama",
      "Kali Uchis - Moonlight",
      "Ariana Grande - 7 rings",
      "Doja Cat - Paint The Town Red",
      "Olivia Dean - Dive",
      "Dua Lipa - Training Season",
      "Chloe - Have Mercy",
      "Charli XCX - 360",
      "Flo - Walk Like This",
    );
    seeds.push("Victoria Monet", "Tyla", "PinkPantheress", "Olivia Dean", "Dua Lipa");
    soundHints.push("Glossy pop & effortless confidence");
  }

  // 3. Upbeat & Sunny
  if (/upbeat|sunny|happy|bright|energetic|morning|good vibes|feel[- ]?good/.test(m)) {
    if (!moodNoun) moodNoun = "Sunlit";
    playlistQueries.push("feel good pop", "sunny indie pop");
    directTracks.push(
      "Dua Lipa - Levitating",
      "Jungle - Back On 74",
      "Harry Styles - As It Was",
      "Sabrina Carpenter - Espresso",
      "Kylie Minogue - Padam Padam",
      "Carly Rae Jepsen - Cut To The Feeling",
      "Kaytranada - 10%",
      "Parcels - Tieduprightnow",
      "Remi Wolf - Cinderella",
      "Olivia Dean - Dive",
    );
    seeds.push("Jungle", "Dua Lipa", "Kaytranada", "Parcels", "Remi Wolf");
    soundHints.push("Bright hooks & buoyant rhythm");
  }

  // 4. Chill & Cozy
  if (/chill|cozy|warm|relax|calm|easy|sunday|lofi|tea|coffee/.test(m)) {
    if (!moodNoun) moodNoun = "Cozy";
    playlistQueries.push("chill indie pop", "cozy coffee shop");
    directTracks.push(
      "Frank Ocean - Pink + White",
      "Olivia Dean - The Hardest Part",
      "Men I Trust - Show Me How",
      "Clairo - Sexy to Someone",
      "The Marias - No One Noticed",
      "SZA - Snooze",
      "Leon Bridges - Beyond",
      "Tom Misch - Movie",
      "Faye Webster - Kingston",
      "Sade - Smooth Operator",
    );
    seeds.push("Clairo", "Olivia Dean", "Men I Trust", "The Marias", "Tom Misch");
    soundHints.push("Warm acoustic & unhurried groove");
  }

  // 5. Late-Night Focus / Drive
  if (/focus|late|night|midnight|study|drive|neon|ambient|after[- ]?hours/.test(m)) {
    if (!moodNoun) moodNoun = "After-Hours";
    playlistQueries.push("late night drive pop", "midnight synthwave chill");
    directTracks.push(
      "The Weeknd - After Hours",
      "Disclosure - Latch",
      "Fred again.. - Delilah (pull me out of this)",
      "The xx - Intro",
      "RUFUS DU SOL - Innerbloom",
      "Tame Impala - Let It Happen",
      "Billie Eilish - Chihiro",
      "PinkPantheress - Pain",
      "Magdalena Bay - Image",
      "Kaytranada - Witchy",
    );
    seeds.push("Disclosure", "The Weeknd", "Fred again..", "Magdalena Bay", "Kaytranada");
    soundHints.push("Late-night glow & steady pulse");
  }

  // 6. Nostalgic / Retro
  if (/nostalgic|retro|classic|throwback|old school|90s|80s|70s/.test(m)) {
    if (!moodNoun) moodNoun = "Nostalgia";
    playlistQueries.push("90s 80s throwback hits", "nostalgic classics");
    directTracks.push(
      "Fleetwood Mac - Dreams",
      "Tears for Fears - Everybody Wants To Rule The World",
      "Talking Heads - This Must Be the Place",
      "Stevie Wonder - Sir Duke",
      "Prince - Kiss",
      "TLC - Waterfalls",
      "OutKast - Ms. Jackson",
      "Lauryn Hill - Doo Wop (That Thing)",
      "a-ha - Take On Me",
      "Blondie - Heart of Glass",
    );
    seeds.push("Fleetwood Mac", "Tears for Fears", "Prince", "OutKast", "TLC");
    soundHints.push("Warm vintage analog & timeless hooks");
  }

  // 7. Moody / Heartbreak
  if (/sad|moody|heartbreak|blue|rain|melancholy|cry|tired|breakup/.test(m)) {
    if (!moodNoun) moodNoun = "Blue Hour";
    playlistQueries.push("sad pop heartbreak", "moody alternative pop");
    directTracks.push(
      "SZA - Kill Bill",
      "Billie Eilish - BIRDS OF A FEATHER",
      "Olivia Rodrigo - vampire",
      "Gracie Abrams - That's So True",
      "Lana Del Rey - Video Games",
      "Phoebe Bridgers - Motion Sickness",
      "Mitski - My Love Mine All Mine",
      "Frank Ocean - Self Control",
      "RAYE - Worth It.",
      "Lorde - Liability",
    );
    seeds.push("Gracie Abrams", "Billie Eilish", "Olivia Rodrigo", "SZA", "Lorde");
    soundHints.push("Velvet vocals & bittersweet chords");
  }

  // 8. Dance / Party / Workout
  if (/dance|party|hype|club|gym|workout|fun|friday|pregame/.test(m)) {
    if (!moodNoun) moodNoun = "Pulse";
    playlistQueries.push("dance pop club hits", "party pop 2020s");
    directTracks.push(
      "Charli XCX - 360",
      "Dua Lipa - Houdini",
      "Peggy Gou - (It Goes Like) Nanana",
      "Calvin Harris - Miracle",
      "Rihanna - Don't Stop the Music",
      "Kylie Minogue - Padam Padam",
      "Tate McRae - It's ok I'm ok",
      "Disclosure - White Noise",
      "Robyn - Dancing On My Own",
      "Fred again.. - turn on the lights again..",
    );
    seeds.push("Charli XCX", "Dua Lipa", "Peggy Gou", "Disclosure", "Calvin Harris");
    soundHints.push("Crisp synths & four-on-the-floor pulse");
  }

  // Always include sanitized custom words from user mood in Deezer playlist search so any niche phrase works!
  const cleanedTokens = mood
    .toLowerCase()
    .replace(/\b(?:fuck|shit|damn|music|vibe|vibes|mood|playlist|mix|songs|tracks)\b/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (cleanedTokens.length >= 3 && !playlistQueries.includes(cleanedTokens)) {
    playlistQueries.unshift(cleanedTokens);
  }

  if (directTracks.length === 0) {
    moodNoun = moodNoun || "Aurora";
    if (playlistQueries.length === 0) {
      playlistQueries.push("modern pop hits", "indie pop mix");
    }
    directTracks.push(
      "Sabrina Carpenter - Espresso",
      "Dua Lipa - Training Season",
      "Billie Eilish - BIRDS OF A FEATHER",
      "Jungle - Back On 74",
      "Olivia Dean - Dive",
      "SZA - Snooze",
      "Chappell Roan - Good Luck, Babe!",
      "Tame Impala - The Less I Know the Better",
      "Frank Ocean - Pink + White",
      "Clairo - Sexy to Someone",
    );
    seeds.push("Dua Lipa", "Sabrina Carpenter", "Jungle", "Olivia Dean", "Clairo");
  }

  return {
    playlistQueries: Array.from(new Set(playlistQueries)).slice(0, 4),
    directTracks: Array.from(new Set(directTracks)),
    seeds: Array.from(new Set(seeds)),
    moodNoun: moodNoun || "Aurora",
    soundHints,
  };
}

function buildFlavorTrackPool(mixFlavor: string): {
  queries: string[];
  seeds: string[];
  titleAdj: string;
} {
  const f = mixFlavor.toLowerCase();
  if (/same sound|same scene|same vibe|match|stay close/.test(f)) {
    return {
      queries: [],
      seeds: [],
      titleAdj: "Radar",
    };
  }
  if (/modern|fresh|new|current|202|today|recent/.test(f)) {
    return {
      queries: [
        "Sabrina Carpenter - Espresso",
        "Chappell Roan - Good Luck, Babe!",
        "Jungle - Back On 74",
        "Charli XCX - 360",
        "Billie Eilish - BIRDS OF A FEATHER",
        "Fred again.. - Delilah (pull me out of this)",
        "SZA - Snooze",
        "Olivia Dean - Dive",
        "Kaytranada - Witchy",
        "Remi Wolf - Cinderella",
        "Magdalena Bay - Image",
        "The Marias - No One Noticed",
        "Tyla - Water",
        "Lola Young - Messy",
      ],
      seeds: ["Sabrina Carpenter", "Jungle", "Kaytranada", "The Marias", "Olivia Dean"],
      titleAdj: "Fresh",
    };
  }
  if (/throwback|gold|retro|classic|old|80s|90s|70s/.test(f)) {
    return {
      queries: [
        "Fleetwood Mac - Dreams",
        "Tears for Fears - Everybody Wants To Rule The World",
        "Stevie Wonder - Sir Duke",
        "Prince - Kiss",
        "Sade - Cherish the Day",
        "TLC - Waterfalls",
        "OutKast - Ms. Jackson",
        "Marvin Gaye - Got To Give It Up",
        "Hall & Oates - You Make My Dreams",
        "Lauryn Hill - Ex-Factor",
        "Talking Heads - This Must Be the Place",
        "Depeche Mode - Enjoy the Silence",
        "George Michael - Fastlove",
        "Earth, Wind & Fire - Fantasy",
      ],
      seeds: ["Fleetwood Mac", "Stevie Wonder", "Sade", "Prince", "Tears for Fears"],
      titleAdj: "Golden",
    };
  }
  if (/hidden|gem|deep|crate|indie find|underground|obscure|discover/.test(f)) {
    return {
      queries: [
        "Men I Trust - Show Me How",
        "Parcels - Tieduprightnow",
        "SAULT - Wildfires",
        "L'Imperatrice - Agitations tropicales",
        "Tom Misch - South of the River",
        "Jordan Rakei - Mind's Eye",
        "Biig Piig - Sunny",
        "Cleo Sol - When I'm in Your Arms",
        "Rachel Chinouriri - Never Need Me",
        "Olivia Dean - Dive",
        "Bakar - Hell N Back",
        "Ravyn Lenae - Love Me Not",
      ],
      seeds: ["Men I Trust", "Cleo Sol", "Rachel Chinouriri", "Parcels", "Biig Piig"],
      titleAdj: "Hidden Gem",
    };
  }
  if (/dream|indie|alt|synth|guitar|shoegaze/.test(f)) {
    return {
      queries: [
        "Tame Impala - Let It Happen",
        "Beach House - Space Song",
        "Alvvays - Archie, Marry Me",
        "Clairo - Sexy to Someone",
        "Japanese Breakfast - Be Sweet",
        "The Marias - Hush",
        "Remi Wolf - Photo ID",
        "Faye Webster - Kingston",
        "Wet Leg - Chaise Longue",
        "Magdalena Bay - Secrets (Your Fire)",
        "Maisie Peters - Body Better",
        "Suki Waterhouse - Good Looking",
      ],
      seeds: ["Beach House", "Tame Impala", "Clairo", "Japanese Breakfast", "Suki Waterhouse"],
      titleAdj: "Dreamwave",
    };
  }
  if (/r&b|soul|velvet|groove|smooth|jazz/.test(f)) {
    return {
      queries: [
        "Frank Ocean - Pink + White",
        "SZA - Snooze",
        "Olivia Dean - The Hardest Part",
        "Victoria Monet - On My Mama",
        "Leon Bridges - Coming Home",
        "Anderson .Paak - Heart Don't Stand a Chance",
        "Daniel Caesar - Get You",
        "Solange - Cranes in the Sky",
        "Blood Orange - Charcoal Baby",
        "Ravyn Lenae - Love Me Not",
        "Steve Lacy - Bad Habit",
        "Cleo Sol - Self",
      ],
      seeds: ["Frank Ocean", "Olivia Dean", "Cleo Sol", "Daniel Caesar", "Victoria Monet"],
      titleAdj: "Velvet Soul",
    };
  }
  return {
    queries: [
      "Dua Lipa - Levitating",
      "Harry Styles - As It Was",
      "The Weeknd - Blinding Lights",
      "SZA - Kill Bill",
      "Sabrina Carpenter - Espresso",
      "Billie Eilish - BIRDS OF A FEATHER",
      "RAYE - Escapism.",
      "Tate McRae - greedy",
      "Calvin Harris - Miracle",
      "Disclosure - Latch",
      "Chappell Roan - Good Luck, Babe!",
      "Miley Cyrus - Flowers",
    ],
    seeds: ["Dua Lipa", "The Weeknd", "Sabrina Carpenter", "Disclosure", "RAYE"],
    titleAdj: "Spotlight",
  };
}

function shuffleWithBias<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function describeTempoGoal(tempoEnergy: OrbTempoEnergy, medianBpm: number | null): string {
  switch (tempoEnergy) {
    case "slow":
      return "Slow & Soft (60-95 BPM ballads, mellow grooves)";
    case "mid":
      return "Mid-Tempo Groove (95-116 BPM steady sway)";
    case "upbeat":
      return "Upbeat Bounce (114-132 BPM crisp strut & dance-pop pulse)";
    case "high":
      return "High-Energy Rush (128-160 BPM driving dance & club tempo)";
    default:
      return medianBpm
        ? `Match reference tracks (~${medianBpm} BPM)`
        : "Match reference tracks' natural tempo";
  }
}

function describeDiscoveryGoal(artistDiscovery: OrbArtistDiscovery): string {
  switch (artistDiscovery) {
    case "close":
      return "Stay close to anchor artists & their closest collaborators/peers (allow up to 3 tracks per artist)";
    case "discover":
      return "Discover fresh artists in the same scene — minimize repeating the exact picked artists (max 1 per artist, prioritize scene neighbors)";
    default:
      return "Balanced blend of scene peers, related artists, and select deep cuts (max 2 per artist)";
  }
}

export async function generateOrbCuratedPlan(options: {
  favoriteSongs: string[];
  mood: string;
  mixFlavor?: string;
  tempoEnergy?: OrbTempoEnergy;
  artistDiscovery?: OrbArtistDiscovery;
  count: number;
  stationName?: string;
  excludeTitles?: string[];
  favoriteMetadata?: OrbFavoriteMeta[];
  dnaProfile?: OrbDnaProfile;
  matchPillars?: OrbMatchPillar[];
}): Promise<OrbCuratedPlan> {
  const favorites = options.favoriteSongs
    .map((s) => s.trim().slice(0, 120))
    .filter(Boolean)
    .slice(0, 5);
  const mood = options.mood.trim().slice(0, 140) || "Easygoing mix";
  const mixFlavor = (options.mixFlavor ?? "").trim().slice(0, 120) || "Same Sound & Scene";
  const tempoEnergy: OrbTempoEnergy = options.tempoEnergy ?? "match";
  const artistDiscovery: OrbArtistDiscovery = options.artistDiscovery ?? "balanced";
  const count = Math.max(3, Math.min(25, Math.floor(options.count || 8)));
  const requestedTarget = Math.min(34, count + 8);
  const excludeTitles = (options.excludeTitles ?? [])
    .map((s) => s.trim().slice(0, 140))
    .filter(Boolean)
    .slice(0, 40);
  const favoriteMeta = (options.favoriteMetadata ?? []).slice(0, 5);
  const pillars: OrbMatchPillar[] =
    options.matchPillars && options.matchPillars.length > 0
      ? options.matchPillars
      : ["age", "artist", "genre", "sound", "tempo"];
  const dna = options.dnaProfile;

  const moodIntent = interpretMoodIntent(mood);
  const flavorPlan = buildFlavorTrackPool(mixFlavor);

  if (process.env.GEMINI_API_KEY) {
    const allowsLiveOrCover =
      /\b(?:live|cover|unplugged|acoustic|remix|tribute)\b/.test(
        `${mood} ${mixFlavor} ${favorites.join(" ")}`.toLowerCase(),
      );
    try {
      const favBlock =
        favoriteMeta.length > 0
          ? `Listener's reference tracks:\n${favoriteMeta
              .map(
                (f, i) =>
                  `${i + 1}. ${f.artist} - ${f.title}${
                    f.genre || f.year || f.bpm
                      ? ` [${[f.genre, f.year, f.bpm ? `${f.bpm} BPM` : null]
                          .filter(Boolean)
                          .join(", ")}]`
                      : ""
                  }`,
              )
              .join("\n")}`
          : favorites.length > 0
            ? `Listener's reference tracks:\n${favorites.map((s, i) => `${i + 1}. ${s}`).join("\n")}`
            : "Listener skipped reference tracks — build purely from mood, tempo, style, and sound.";

      const dnaBlock = dna
        ? `\nExtracted Track DNA to match (active pillars: ${pillars.join(", ")}):
- Track Age / Era: ${dna.eraLabel}${
            dna.targetMinYear && dna.targetMaxYear
              ? ` (STRICTLY prioritize ${dna.targetMinYear}-${dna.targetMaxYear})`
              : ""
          }
- Anchor Artists: ${dna.artists.length > 0 ? dna.artists.join(", ") : "Open"}
- Related Scene Peers: ${
            dna.relatedArtists.length > 0
              ? dna.relatedArtists.slice(0, 10).join(", ")
              : "Open"
          }
- Genres: ${dna.genres.length > 0 ? dna.genres.join(", ") : "Open"}
- Tempo & Energy Goal: ${describeTempoGoal(tempoEnergy, dna.medianBpm)}
- Artist Discovery Mode: ${describeDiscoveryGoal(artistDiscovery)}
- Sound Profile: ${dna.soundSignature}`
        : "";

      const excludeBlock =
        excludeTitles.length > 0
          ? `\nDo NOT repeat any of these previously suggested tracks:\n- ${excludeTitles.slice(0, 25).join("\n- ")}`
          : "";

      const prompt = `You are the Aurora Music Director AI inside radio station "${options.stationName || "AIRROOM"}".
${favBlock}${dnaBlock}
How the listener feels / setting: "${mood}"
Preferred mix style: "${mixFlavor}"
${excludeBlock}

Curate ${requestedTarget} real, well-known ORIGINAL studio recordings matching every active pillar (${pillars.join(", ")}):
- When "age" is active: stay strictly inside ${dna?.eraLabel || "the same musical era"} as their tracks (${dna?.targetMinYear ?? "contemporary"}–${dna?.targetMaxYear ?? "present"}). Do NOT pull random older decade hits unless they explicitly chose Throwback.
- When "artist" is active: lean heavily into their scene peers (${dna?.relatedArtists.slice(0, 8).join(", ") || "similar vocal & production peers"}) following the Artist Discovery Mode.
- When "genre" is active: stay cohesive with ${dna?.genres.join(", ") || mixFlavor}.
- When "tempo" is active: lock onto ${describeTempoGoal(tempoEnergy, dna?.medianBpm ?? null)}.
- When "sound" is active: match BOTH the sonic palette of their reference tracks AND the exact attitude/setting of "${mood}".

Rules:
1. Do NOT fill the crate with unrelated 2010s/1980s generic hits if the user gave 2020s pop/alt-pop tracks!
2. ALWAYS include ALL of the listener's exact reference songs they picked, anchored across the playlist, and fill the remaining slots with fresh matching discoveries!
3. Sequence deliberately like a radio DJ set: strong opener -> momentum build -> peak -> sleek closer.
4. ${allowsLiveOrCover ? "Live or acoustic cuts are okay if they fit." : "Pick ONLY original studio recordings — NO live versions, cover versions, tribute recordings, karaoke, or remixes."}
Also return:
- "soundSignature": 3-6 words describing the sonic texture of this crate.
- "searchSeeds": 4 short clean artist or genre strings (NEVER include bare decade numbers like "2020s").
- "note": one crisp, personal DJ sentence (<= 24 words) explaining why these songs fit their mood, tracks, and tempo.
- "stationTitle": a vivid 2-4 word radio show title.
Return ONLY JSON.`;

      const response = await withRetry(() =>
        getAi().models.generateContent({
          model: "gemini-4-hydrogen",
          contents: prompt,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                note: { type: Type.STRING },
                stationTitle: { type: Type.STRING },
                soundSignature: { type: Type.STRING },
                searchSeeds: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                tracks: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      artist: { type: Type.STRING },
                      title: { type: Type.STRING },
                    },
                    required: ["artist", "title"],
                  },
                },
              },
              required: ["note", "stationTitle", "tracks"],
            },
          },
        }),
      );

      const cleaned = stripCodeFences(response.text ?? "{}");
      const parsed = JSON.parse(cleaned) as {
        note?: unknown;
        stationTitle?: unknown;
        soundSignature?: unknown;
        searchSeeds?: unknown;
        tracks?: Array<{ artist?: unknown; title?: unknown }>;
      };

      const excludeSet = new Set(excludeTitles.map((t) => t.toLowerCase()));
      const seen = new Set<string>();
      const queries: string[] = [];
      if (Array.isArray(parsed.tracks)) {
        for (const row of parsed.tracks) {
          if (
            row &&
            typeof row.artist === "string" &&
            typeof row.title === "string"
          ) {
            const artist = row.artist.trim();
            const title = row.title.trim();
            if (!artist || !title) continue;
            if (
              !allowsLiveOrCover &&
              /(?:\(|\[|-\s*)(?:live\b|cover\b|tribute\b|karaoke\b|remix\b|acoustic\b|unplugged\b)/i.test(
                `${title} ${artist}`,
              )
            ) {
              continue;
            }
            const combinedLower = `${artist} - ${title}`.toLowerCase();
            if (
              excludeSet.has(title.toLowerCase()) ||
              excludeSet.has(combinedLower)
            ) {
              continue;
            }
            const key = `${title.toLowerCase()}::${artist.toLowerCase()}`;
            if (seen.has(key)) continue;
            seen.add(key);
            queries.push(`${artist} - ${title}`);
          }
        }
      }

      const searchSeeds = Array.isArray(parsed.searchSeeds)
        ? parsed.searchSeeds
            .filter((s): s is string => typeof s === "string")
            .map((s) => s.replace(/\b(?:19|20)\d0s\b/gi, "").trim())
            .filter((s) => s.length >= 2)
            .slice(0, 6)
        : [];

      if (queries.length > 0) {
        const note =
          typeof parsed.note === "string" && parsed.note.trim()
            ? parsed.note.trim().slice(0, 180)
            : `Curated ${count} tracks matched by track age, artist, genre, tempo, and sound.`;
        const stationTitle =
          typeof parsed.stationTitle === "string" && parsed.stationTitle.trim()
            ? parsed.stationTitle.trim().slice(0, 60)
            : `${moodIntent.moodNoun} Aurora FM`;
        const soundSignature =
          typeof parsed.soundSignature === "string" && parsed.soundSignature.trim()
            ? parsed.soundSignature.trim().slice(0, 80)
            : dna?.soundSignature || `${mood} · ${mixFlavor}`;
        return {
          queries,
          moodDirectTracks: moodIntent.directTracks,
          searchSeeds,
          note,
          stationTitle,
          soundSignature,
          usedAi: true,
        };
      }
    } catch {
      // Fall through to live Deezer + iTunes DNA scoring engine
    }
  }

  const excludeSet = new Set(excludeTitles.map((t) => t.toLowerCase()));
  const filterExcluded = (list: string[]) =>
    list.filter((q) => {
      const qLower = q.toLowerCase();
      const parts = q.split(" - ");
      const titleOnly = (parts.slice(1).join(" - ") || q).toLowerCase();
      return !excludeSet.has(qLower) && !excludeSet.has(titleOnly);
    });

  const moodDirectTracks = shuffleWithBias(filterExcluded(moodIntent.directTracks));
  const flavorFallback = shuffleWithBias(filterExcluded(flavorPlan.queries));

  // Keep searchSeeds clean — strictly artist/genre names, never bare decade strings like "2020s"
  const dnaSeeds: string[] = [];
  if (dna) {
    if (pillars.includes("artist")) {
      for (const artist of dna.relatedArtists.slice(0, 4)) {
        dnaSeeds.push(artist);
      }
      for (const artist of dna.artists.slice(0, 2)) {
        dnaSeeds.push(artist);
      }
    }
  }

  const customGenreHint =
    !/same sound|familiar hits|fresh & modern|throwback gold|hidden gems|dreamy & indie|smooth r&b/i.test(
      mixFlavor,
    )
      ? [mixFlavor.replace(/\b(?:19|20)\d0s\b/gi, "").trim()].filter(Boolean)
      : [];

  const searchSeeds = Array.from(
    new Set([
      ...dnaSeeds,
      ...customGenreHint,
      ...moodIntent.seeds,
      ...flavorPlan.seeds,
    ]),
  ).slice(0, 10);

  const favArtistSummary =
    favoriteMeta.length > 0
      ? favoriteMeta
          .map((m) => m.artist)
          .filter(Boolean)
          .slice(0, 2)
          .join(" & ")
      : favorites.slice(0, 2).join(" & ");

  const eraSnippet =
    dna && dna.eraLabel && dna.eraLabel !== "Multi-era mix"
      ? ` from the ${dna.eraLabel}`
      : "";
  const genreSnippet =
    dna && dna.genres.length > 0 ? `${dna.genres[0]} ` : "";
  const tempoSnippet =
    tempoEnergy !== "match" ? `${tempoEnergy}-energy ` : "";

  const note = favArtistSummary
    ? `Curated ${count} ${tempoSnippet}${genreSnippet}tracks${eraSnippet} matching ${favArtistSummary}'s scene and your ${mood.toLowerCase()} mood.`
    : `Curated ${count} ${tempoSnippet}${mixFlavor.toLowerCase()} tracks tuned for your ${mood.toLowerCase()} mood.`;

  const stationTitle = `${moodIntent.moodNoun} ${flavorPlan.titleAdj} FM`;
  const soundSignature =
    moodIntent.soundHints[0] ||
    dna?.soundSignature ||
    `${mood} · ${mixFlavor}`;

  return {
    queries: flavorFallback,
    moodDirectTracks,
    searchSeeds,
    note,
    stationTitle,
    soundSignature,
    usedAi: false,
  };
}

export async function generateWeeklyWrappedInsights(
  summary: WeeklyWrappedSummary,
): Promise<WeeklyWrappedAiInsights> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("Gemini API key is not configured for Weekly Wrapped analytics.");
  }

  const promptPayload = {
    weekRangeLabel: summary.weekRangeLabel,
    totalMinutes: summary.totalMinutes,
    previousWeekMinutes: summary.previousWeekMinutes,
    totalSessions: summary.totalSessions,
    coinsEarned: summary.coinsEarned,
    coopMinutes: summary.coopMinutes,
    coopSessions: summary.coopSessions,
    currentStreak: summary.currentStreak,
    peakWindowLabel: summary.peakWindowLabel,
    topCourse: summary.topCourse,
    courses: summary.courses.slice(0, 6),
    topAlbum: summary.topAlbum
      ? {
          title: summary.topAlbum.title,
          artist: summary.topAlbum.artist,
          minutes: summary.topAlbum.minutes,
        }
      : null,
    dailyBuckets: summary.dailyBuckets.map((d) => ({
      day: d.dayLabel,
      minutes: d.minutes,
      sessions: d.sessions,
    })),
    upcomingExams: summary.upcomingExams.slice(0, 4),
  };

  const prompt = `Analyze this student's real 7-day AIRROOM study record and write crisp, warm, insightful editorial copy for their Weekly Wrapped deck.
Keep every field grounded strictly in the provided numbers—never invent courses, albums, or metrics not in the JSON.
Tone: thoughtful campus radio liner notes—warm, concise, motivating, never corporate or overly hype.

Study summary JSON:
${JSON.stringify(promptPayload)}

Field requirements:
- headline: max 9 words summarizing their week.
- archetypeTitle: 2–3 words naming their study style (e.g. "Night Owl Archivist", "Steady Vinyl Scholar", "Exam Week Sprinter").
- archetypeTagline: 1 short crisp sentence (max 16 words) describing why that fits their pattern.
- momentumNote: 1–2 short sentences interpreting their minutes vs last week, streak, or Co-Op blocks.
- examStrategyTip: 1 concrete next-step suggestion based on their upcomingExams or course mix.
- soundtrackReflection: 1 short sentence linking their top spinning vinyl/soundtrack (or quiet deck if none) to their study rhythm.
- nextWeekGoal: 1 actionable numeric target for next week (max 14 words).`;

  const response = await getAi().models.generateContent({
    model: "gemini-4-hydrogen",
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          headline: { type: Type.STRING },
          archetypeTitle: { type: Type.STRING },
          archetypeTagline: { type: Type.STRING },
          momentumNote: { type: Type.STRING },
          examStrategyTip: { type: Type.STRING },
          soundtrackReflection: { type: Type.STRING },
          nextWeekGoal: { type: Type.STRING },
        },
        required: [
          "headline",
          "archetypeTitle",
          "archetypeTagline",
          "momentumNote",
          "examStrategyTip",
          "soundtrackReflection",
          "nextWeekGoal",
        ],
      },
    },
  });

  const text = (response.text ?? "").trim();
  if (!text) {
    throw new Error("Empty response from AI study analytics.");
  }

  let parsed: Partial<WeeklyWrappedAiInsights>;
  try {
    parsed = JSON.parse(text) as Partial<WeeklyWrappedAiInsights>;
  } catch {
    throw new Error("Could not parse Weekly Wrapped AI response.");
  }

  const clean = (val: unknown, max: number, label: string): string => {
    if (typeof val !== "string" || !val.trim()) {
      throw new Error(`Missing ${label} in Weekly Wrapped AI response.`);
    }
    return val.trim().replace(/\s+/g, " ").slice(0, max);
  };

  return {
    headline: clean(parsed.headline, 96, "headline"),
    archetypeTitle: clean(parsed.archetypeTitle, 48, "archetypeTitle"),
    archetypeTagline: clean(parsed.archetypeTagline, 120, "archetypeTagline"),
    momentumNote: clean(parsed.momentumNote, 220, "momentumNote"),
    examStrategyTip: clean(parsed.examStrategyTip, 200, "examStrategyTip"),
    soundtrackReflection: clean(parsed.soundtrackReflection, 180, "soundtrackReflection"),
    nextWeekGoal: clean(parsed.nextWeekGoal, 110, "nextWeekGoal"),
  };
}
