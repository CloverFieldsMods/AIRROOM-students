import { randomBytes } from "node:crypto";
import { GoogleGenAI } from "@google/genai";
import { EdgeTTS } from "node-edge-tts";
import {
  buildHostVoiceStyle,
  getVoiceOption,
  humanizeSpokenCueText,
  normalizeMusicPronunciationForSpeech,
  sanitizeHostDuo,
  type GeminiPrebuiltVoice,
} from "../src/lib/hosts.ts";
import {
  formatCooldownDuration,
  GeminiModelCooldownTracker,
  RateLimitBackoffTracker,
} from "./ttsCooldown.ts";
import type { BanterTurn, HostDuo, HostPersona } from "../src/types.ts";

const GEMINI_TTS_TIMEOUT_MS = 8_000;
const EDGE_TTS_TIMEOUT_MS = 5_500;
const EDGE_TTS_IDLE_CLOSE_MS = 22_000;
const EDGE_TTS_STALE_RECYCLE_MS = 18_000;
const EDGE_TTS_MIN_GAP_MS = 35;
const EDGE_OUTPUT_FORMAT = "audio-24khz-96kbitrate-mono-mp3";
const SYNTHESIS_CACHE_TTL_MS = 600_000;
const MAX_SYNTHESIS_CACHE_ENTRIES = 96;

const GEMINI_FLASH_TTS_MODEL = "gemini-3.8-flash-tts";
const GEMINI_FLASH_LITE_TTS_MODEL = "gemini-3.8-flash-lite-tts";

let cachedAudioAi: GoogleGenAI | null = null;
let cachedAudioKey: string | undefined;
const geminiModelCooldowns = new GeminiModelCooldownTracker();
const edgeRateLimitTracker = new RateLimitBackoffTracker();
const translateRateLimitTracker = new RateLimitBackoffTracker();

function getEdgeProxyUrl(): string | undefined {
  const candidates = [
    process.env.AIRROOM_EDGE_PROXY,
    process.env.HTTPS_PROXY,
    process.env.https_proxy,
    process.env.HTTP_PROXY,
    process.env.http_proxy,
  ];
  for (const raw of candidates) {
    const trimmed = raw?.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (
        parsed.protocol === "http:" ||
        parsed.protocol === "https:" ||
        parsed.protocol === "socks:" ||
        parsed.protocol === "socks5:" ||
        parsed.protocol === "socks4:"
      ) {
        return parsed.toString();
      }
    } catch {
      // Ignore invalid proxy URLs
    }
  }
  return undefined;
}

function getAudioAi(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return null;
  if (!cachedAudioAi || cachedAudioKey !== key) {
    cachedAudioKey = key;
    cachedAudioAi = new GoogleGenAI({
      apiKey: key,
      apiVersion: "v1beta",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return cachedAudioAi;
}

export interface SynthesizedBanterAudio {
  audio: string | null;
  mimeType: string | null;
  ttsNotice?: string;
  ttsQuotaExceeded?: boolean;
}

interface CachedSynthesisEntry {
  value: SynthesizedBanterAudio;
  expiresAt: number;
}

const synthesisAudioCache = new Map<string, CachedSynthesisEntry>();
const inFlightSynthesisJobs = new Map<string, Promise<SynthesizedBanterAudio>>();

function buildSynthesisCacheKey(
  turns: BanterTurn[],
  hostA: HostPersona,
  hostB: HostPersona,
  singleSpeaker: boolean,
): string {
  const turnsSig = turns
    .map((t) => `${t.slot ?? ""}:${t.host.trim()}:${(t.speechText || t.text).trim()}`)
    .join("|");
  return `${hostA.name}:${hostA.voice}:${hostA.speed ?? 1}:${hostA.pitch ?? 1}+${hostB.name}:${hostB.voice}:${hostB.speed ?? 1}:${hostB.pitch ?? 1}|${singleSpeaker ? "1" : "2"}|${turnsSig}`;
}

function resolveTurnPersona(
  turn: BanterTurn,
  hostA: HostPersona,
  hostB: HostPersona,
): HostPersona {
  if (turn.slot === "B") return hostB;
  if (turn.slot === "A") return hostA;
  return turn.host.trim().toLowerCase() === hostB.name.toLowerCase()
    ? hostB
    : hostA;
}

function isSingleSpeakerBreak(
  turns: BanterTurn[],
  hostA: HostPersona,
  hostB: HostPersona,
): boolean {
  if (turns.length <= 1) return true;
  const speakers = new Set<string>();
  for (const turn of turns) {
    const persona = resolveTurnPersona(turn, hostA, hostB);
    speakers.add(`${persona.name.toLowerCase()}::${persona.voice}`);
  }
  return speakers.size <= 1;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function formatEdgeRate(speed = 1.0, rateDeltaPct = 0): string {
  const basePct = Math.round((clamp(speed, 0.85, 1.2) - 1.0) * 100);
  const finalPct = clamp(basePct + rateDeltaPct, -25, 35);
  if (finalPct === 0) return "default";
  return `${finalPct > 0 ? "+" : ""}${finalPct}%`;
}

function formatEdgePitch(pitch = 1.0, extraHz = 0): string {
  const baseHz = Math.round((clamp(pitch, 0.85, 1.2) - 1.0) * 40);
  const finalHz = clamp(baseHz + extraHz, -28, 28);
  if (finalHz === 0) return "default";
  return `${finalHz > 0 ? "+" : ""}${finalHz}Hz`;
}

function stripXmlUnsafeChars(text: string): string {
  return text
    // Strip ASCII/Unicode control chars disallowed in XML 1.0 & surrogate fragments
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\uFFFE\uFFFF]/g, " ")
    // Strip pictographic emojis / dingbats that frequently trigger Edge SSML 1007 errors
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F\u200D]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function simplifyToUltraSafeSpeechText(text: string): string {
  return stripXmlUnsafeChars(text)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/[<>&"']/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeXml(unsafe: string): string {
  return stripXmlUnsafeChars(unsafe).replace(/[<>&"']/g, (c) => {
    switch (c) {
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case "&":
        return "&amp;";
      case '"':
        return "&quot;";
      case "'":
        return "&apos;";
      default:
        return c;
    }
  });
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

function stripExpressiveSpeechMarkup(
  text: string,
  hostNames: string[] = [],
): string {
  return stripXmlUnsafeChars(humanizeSpokenCueText(text, hostNames));
}

/**
 * Prepares a clean line for Gemini TTS: preserves supported vocal cues
 * (<laugh>, <gasp>, <breath>, |yeah|, |mhm|, |oh|) while scrubbing unsupported
 * markup, smart-quotes, leaked speaker prefixes, or awkward dash punctuation.
 */
function prepareGeminiSpeechText(
  text: string,
  allowExpressiveCues: boolean,
  hostNames: string[] = [],
): string {
  let cleaned = text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\[[^\]]*\]/g, "")
    .replace(/\*+/g, "")
    .replace(/\s*—\s*/g, ", ")
    .replace(/\s*\.\.\.\s*/g, ", ");

  if (allowExpressiveCues) {
    cleaned = cleaned
      .replace(/<(chuckle|sigh)>/gi, (_m, tag: string) =>
        tag.toLowerCase() === "chuckle" ? "<laugh>" : "<breath>",
      )
      .replace(/<(?!\/?(?:laugh|gasp|breath)\b)[^>]*>/gi, "")
      .replace(/\|([^|]{1,16})\|/g, (_m, tok: string) => {
        const lower = tok.trim().toLowerCase();
        return lower === "yeah" || lower === "mhm" || lower === "oh"
          ? `|${lower}|`
          : tok.trim();
      });

    const leadingCueMatch = cleaned.match(
      /^((?:<(?:laugh|gasp|breath)>|\|(?:yeah|mhm|oh)\|)\s*)+(.*)$/i,
    );
    if (leadingCueMatch && leadingCueMatch[2]) {
      const prefixEndIdx = cleaned.length - leadingCueMatch[2].length;
      const cuePrefix = cleaned.slice(0, prefixEndIdx).trim();
      const restStripped = stripLeadingSpeakerPrefix(leadingCueMatch[2], hostNames);
      cleaned = `${cuePrefix} ${restStripped}`.trim();
    } else {
      cleaned = stripLeadingSpeakerPrefix(cleaned, hostNames);
    }
    cleaned = normalizeMusicPronunciationForSpeech(cleaned);
  } else {
    cleaned = stripExpressiveSpeechMarkup(cleaned, hostNames);
  }

  return cleaned
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;!?])/g, "$1")
    .trim();
}

function buildSafeGeminiSpeakerTags(
  hostA: HostPersona,
  hostB: HostPersona,
): [string, string] {
  const extractToken = (raw: string, fallback: string): string => {
    const words = raw
      .replace(/[^A-Za-z\s]/g, " ")
      .trim()
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !/^(dj|mc|host|dr|prof)$/i.test(w));
    const picked = words[0] ?? fallback;
    const capped = picked.slice(0, 16);
    return capped.charAt(0).toUpperCase() + capped.slice(1).toLowerCase();
  };

  const tagA = extractToken(hostA.name, "Alex");
  let tagB = extractToken(hostB.name, "Sam");
  if (tagB.toLowerCase() === tagA.toLowerCase()) {
    tagB = tagA.toLowerCase() === "sam" ? "Jordan" : "Sam";
  }
  return [tagA, tagB];
}

function pickDistinctGeminiVoices(
  hostA: HostPersona,
  hostB: HostPersona,
): [GeminiPrebuiltVoice, GeminiPrebuiltVoice] {
  const optA = getVoiceOption(hostA.voice);
  const optB = getVoiceOption(hostB.voice);
  const voiceA = optA.geminiVoice;
  let voiceB = optB.geminiVoice;

  if (voiceB === voiceA) {
    const malePool: GeminiPrebuiltVoice[] = ["Charon", "Puck", "Fenrir"];
    const femalePool: GeminiPrebuiltVoice[] = ["Zephyr", "Kore"];
    const preferredPool = optB.gender === "female" ? femalePool : malePool;
    const alt = preferredPool.find((v) => v !== voiceA);
    voiceB =
      alt ??
      (["Zephyr", "Charon", "Kore", "Puck", "Fenrir"] as GeminiPrebuiltVoice[]).find(
        (v) => v !== voiceA,
      ) ??
      "Zephyr";
  }

  return [voiceA, voiceB];
}

interface GeminiTtsOutcome {
  result: { audio: string; mimeType: string } | null;
  quotaHit: boolean;
}

async function synthesizeWithGeminiTts(
  turns: BanterTurn[],
  hostA: HostPersona,
  hostB: HostPersona,
  singleSpeaker: boolean,
  isPreview = false,
): Promise<GeminiTtsOutcome> {
  const audioAi = getAudioAi();
  if (!audioAi) {
    return { result: null, quotaHit: false };
  }

  const hostNames = [hostA.name, hostB.name];
  const validTurns = turns.filter((turn) => {
    const clean = stripExpressiveSpeechMarkup(turn.speechText || turn.text, hostNames);
    return Boolean(clean && /[a-zA-Z0-9]/.test(clean));
  });
  if (validTurns.length === 0) {
    return { result: null, quotaHit: false };
  }

  const isMultiSpeaker = !singleSpeaker && validTurns.length > 1;
  const hasExpressiveCues = validTurns.some((turn) =>
    /<(?:laugh|gasp|breath)>|\|(?:yeah|mhm|oh)\|/i.test(turn.speechText || ""),
  );

  // Use gemini-3.8-flash-tts for multi-speaker dialogue & expressive cues;
  // use gemini-3.8-flash-lite-tts for fast clean single-speaker previews & solo lines.
  let model =
    isMultiSpeaker || (hasExpressiveCues && !isPreview)
      ? GEMINI_FLASH_TTS_MODEL
      : GEMINI_FLASH_LITE_TTS_MODEL;

  // If solo expressive line wanted flash-tts while flash-tts is cooling down,
  // gracefully use flash-lite-tts if flash-lite-tts still has quota.
  if (
    !isMultiSpeaker &&
    model === GEMINI_FLASH_TTS_MODEL &&
    geminiModelCooldowns.isCoolingDown(GEMINI_FLASH_TTS_MODEL) &&
    !geminiModelCooldowns.isCoolingDown(GEMINI_FLASH_LITE_TTS_MODEL)
  ) {
    model = GEMINI_FLASH_LITE_TTS_MODEL;
  }

  if (geminiModelCooldowns.isCoolingDown(model)) {
    return {
      result: null,
      quotaHit: geminiModelCooldowns.isQuotaCoolingDown(model),
    };
  }

  try {
    if (isMultiSpeaker) {
      const [voiceA, voiceB] = pickDistinctGeminiVoices(hostA, hostB);
      const [speakerTagA, speakerTagB] = buildSafeGeminiSpeakerTags(hostA, hostB);
      const styleA = buildHostVoiceStyle(hostA);
      const styleB = buildHostVoiceStyle(hostB);

      const inputBlocks = validTurns.map((turn) => {
        const persona = resolveTurnPersona(turn, hostA, hostB);
        const isB = persona.name.toLowerCase() === hostB.name.toLowerCase();
        const speakerTag = isB ? speakerTagB : speakerTagA;
        const rawLine = turn.speechText || turn.text;
        const spokenLine = prepareGeminiSpeechText(rawLine, true, hostNames);
        return {
          type: "text" as const,
          text: `${speakerTag}: ${spokenLine}`,
          annotations: [
            {
              type: "speech_metadata" as const,
              speaker: speakerTag,
              style: isB ? styleB : styleA,
            },
          ],
        };
      });

      const interaction = await audioAi.interactions.create(
        {
          model,
          input: inputBlocks,
          response_format: { type: "audio" },
          generation_config: {
            speech_config: {
              speakers: [
                { speaker: speakerTagA, voice: voiceA },
                { speaker: speakerTagB, voice: voiceB },
              ],
            },
          },
          store: false,
        },
        {
          timeout_ms: GEMINI_TTS_TIMEOUT_MS,
          retries: { strategy: "none" },
          signal: AbortSignal.timeout(GEMINI_TTS_TIMEOUT_MS),
        },
      );

      const outputAudio = interaction.output_audio;
      if (!outputAudio?.data || outputAudio.data.length <= 64) {
        throw new Error("Gemini multi-speaker TTS returned no audio.");
      }
      geminiModelCooldowns.recordSuccess(model);
      return {
        result: {
          audio: outputAudio.data,
          mimeType: outputAudio.mime_type || "audio/wav",
        },
        quotaHit: false,
      };
    }

    const soloHost = resolveTurnPersona(validTurns[0], hostA, hostB);
    const soloOpt = getVoiceOption(soloHost.voice);
    const soloStyle = buildHostVoiceStyle(soloHost);
    const allowCues = model === GEMINI_FLASH_TTS_MODEL;
    const mergedText = validTurns
      .map((turn) =>
        prepareGeminiSpeechText(turn.speechText || turn.text, allowCues, hostNames),
      )
      .filter(Boolean)
      .join(" ");

    if (!mergedText) {
      return { result: null, quotaHit: false };
    }

    const interaction = await audioAi.interactions.create(
      {
        model,
        input: [
          {
            type: "text" as const,
            text: mergedText,
            annotations: [
              {
                type: "speech_metadata" as const,
                style: soloStyle,
              },
            ],
          },
        ],
        response_format: { type: "audio" },
        generation_config: {
          speech_config: [
            {
              language: "en-US",
              voice: soloOpt.geminiVoice,
            },
          ],
        },
        store: false,
      },
      {
        timeout_ms: GEMINI_TTS_TIMEOUT_MS,
        retries: { strategy: "none" },
        signal: AbortSignal.timeout(GEMINI_TTS_TIMEOUT_MS),
      },
    );

    const outputAudio = interaction.output_audio;
    if (!outputAudio?.data || outputAudio.data.length <= 64) {
      throw new Error("Gemini solo TTS returned no audio.");
    }
    geminiModelCooldowns.recordSuccess(model);
    return {
      result: {
        audio: outputAudio.data,
        mimeType: outputAudio.mime_type || "audio/wav",
      },
      quotaHit: false,
    };
  } catch (err) {
    const recorded = geminiModelCooldowns.recordFailure(model, err);
    if (recorded.shouldLog) {
      console.info(
        `[tts] Gemini ${model} entering ${formatCooldownDuration(recorded.cooldownMs)} cooldown (${recorded.kind}); using neural backup voices.`,
      );
    }
    return {
      result: null,
      quotaHit: recorded.kind === "quota_day" || recorded.kind === "quota_minute",
    };
  }
}

function buildVoiceInnerSsml(
  rawText: string,
  baseSpeed: number,
  basePitch: number,
  pitchOffsetHz: number,
  rateDeltaPct = 0,
  hostNames: string[] = [],
  ultraSafe = false,
): string {
  const stripped = stripExpressiveSpeechMarkup(rawText, hostNames);
  const cleanLine = ultraSafe ? simplifyToUltraSafeSpeechText(stripped) : escapeXml(stripped);
  return `<prosody rate="${formatEdgeRate(baseSpeed, rateDeltaPct)}" pitch="${formatEdgePitch(basePitch, pitchOffsetHz)}" volume="default">${cleanLine}</prosody>`;
}

function stripMp3Id3Header(buf: Buffer): Buffer {
  if (
    buf.length >= 10 &&
    buf[0] === 0x49 &&
    buf[1] === 0x44 &&
    buf[2] === 0x33
  ) {
    const tagSize =
      ((buf[6] & 0x7f) << 21) |
      ((buf[7] & 0x7f) << 14) |
      ((buf[8] & 0x7f) << 7) |
      (buf[9] & 0x7f);
    const totalSkip = 10 + tagSize;
    if (totalSkip > 0 && totalSkip < buf.length - 64) {
      return buf.subarray(totalSkip);
    }
  }
  return buf;
}

type EdgeSocket = Awaited<ReturnType<EdgeTTS["_connectWebSocket"]>>;

let edgeTtsQueueTail: Promise<void> = Promise.resolve();
let lastEdgeTtsCallAt = 0;
let lastEdgeSocketActiveAt = 0;
let persistentEdgeSocket: EdgeSocket | null = null;
let socketConnectPromise: Promise<EdgeSocket> | null = null;
let persistentIdleTimer: ReturnType<typeof setTimeout> | null = null;

function clearIdleTimer() {
  if (persistentIdleTimer) {
    clearTimeout(persistentIdleTimer);
    persistentIdleTimer = null;
  }
}

function closePersistentSocket() {
  clearIdleTimer();
  lastEdgeSocketActiveAt = 0;
  if (persistentEdgeSocket) {
    try {
      persistentEdgeSocket.close();
    } catch {
      try {
        persistentEdgeSocket.terminate();
      } catch {
        // Ignore socket teardown errors
      }
    }
    persistentEdgeSocket = null;
  }
}

function scheduleSocketIdleClose() {
  clearIdleTimer();
  lastEdgeSocketActiveAt = Date.now();
  persistentIdleTimer = setTimeout(() => {
    closePersistentSocket();
  }, EDGE_TTS_IDLE_CLOSE_MS);
  if (typeof persistentIdleTimer.unref === "function") {
    persistentIdleTimer.unref();
  }
}

function enqueueEdgeTts<T>(fn: () => Promise<T>): Promise<T> {
  const run = edgeTtsQueueTail.then(async () => {
    const waitMs = Math.max(0, EDGE_TTS_MIN_GAP_MS - (Date.now() - lastEdgeTtsCallAt));
    if (waitMs > 0) {
      await new Promise((r) => setTimeout(r, waitMs));
    }
    try {
      return await fn();
    } finally {
      lastEdgeTtsCallAt = Date.now();
    }
  });
  edgeTtsQueueTail = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function isRateLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes("429") ||
    /too many/i.test(msg) ||
    (err as { status?: number })?.status === 429
  );
}

function handleEdgeRateLimit(): void {
  closePersistentSocket();
  const { cooldownMs, shouldLog } = edgeRateLimitTracker.recordRateLimit();
  if (shouldLog) {
    console.info(
      `[tts] Edge Neural TTS rate-limited (429); entering ${formatCooldownDuration(cooldownMs)} cooldown and using backup voices.`,
    );
  }
}

async function getOrCreateEdgeSocket(): Promise<EdgeSocket> {
  if (edgeRateLimitTracker.isCoolingDown()) {
    throw new Error("Edge Neural TTS rate-limited (cooldown active).");
  }

  if (persistentEdgeSocket) {
    const idleAgeMs =
      lastEdgeSocketActiveAt > 0 ? Date.now() - lastEdgeSocketActiveAt : Infinity;
    if (
      persistentEdgeSocket.readyState === 1 &&
      idleAgeMs < EDGE_TTS_STALE_RECYCLE_MS
    ) {
      scheduleSocketIdleClose();
      return persistentEdgeSocket;
    }
    closePersistentSocket();
  }

  if (socketConnectPromise) {
    return socketConnectPromise;
  }

  socketConnectPromise = (async () => {
    closePersistentSocket();

    if (edgeRateLimitTracker.isCoolingDown()) {
      throw new Error("Edge Neural TTS rate-limited (cooldown active).");
    }

    const proxy = getEdgeProxyUrl();
    let lastErr: unknown = null;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const connector = new EdgeTTS({
          timeout: EDGE_TTS_TIMEOUT_MS,
          ...(proxy ? { proxy } : {}),
        });
        const ws = await connector._connectWebSocket();

        ws.send(
          "Content-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n" +
            JSON.stringify({
              context: {
                synthesis: {
                  audio: {
                    metadataoptions: {
                      sentenceBoundaryEnabled: "false",
                      wordBoundaryEnabled: "false",
                    },
                    outputFormat: EDGE_OUTPUT_FORMAT,
                  },
                },
              },
            }),
        );

        ws.on("error", () => {
          if (persistentEdgeSocket === ws) {
            persistentEdgeSocket = null;
            lastEdgeSocketActiveAt = 0;
            clearIdleTimer();
          }
        });
        ws.once("close", () => {
          if (persistentEdgeSocket === ws) {
            persistentEdgeSocket = null;
            lastEdgeSocketActiveAt = 0;
            clearIdleTimer();
          }
        });

        persistentEdgeSocket = ws;
        scheduleSocketIdleClose();
        return ws;
      } catch (err) {
        lastErr = err;
        if (isRateLimitError(err)) {
          handleEdgeRateLimit();
          break;
        }
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 320));
        }
      }
    }

    throw lastErr ?? new Error("Failed to connect to Edge Neural TTS.");
  })();

  try {
    return await socketConnectPromise;
  } finally {
    socketConnectPromise = null;
  }
}

async function synthesizeSingleEdgeSsml(
  ssml: string,
  allowReconnectRetry = true,
): Promise<Buffer> {
  const socket = await getOrCreateEdgeSocket();
  const reqId = randomBytes(16).toString("hex");

  try {
    return await new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = [];
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error("Timed out waiting for Edge Neural TTS turn."));
      }, EDGE_TTS_TIMEOUT_MS);

      const onMsg = (data: Buffer, isBinary: boolean) => {
        if (isBinary) {
          if (data.length < 2) {
            cleanup();
            reject(new Error("Invalid Edge TTS frame."));
            return;
          }
          const offset = data.readUInt16BE(0) + 2;
          if (offset <= data.length) {
            const payload = data.subarray(offset);
            if (payload.length > 0) chunks.push(payload);
          }
        } else if (data.toString().includes("Path:turn.end")) {
          cleanup();
          scheduleSocketIdleClose();
          const buf = Buffer.concat(chunks);
          if (buf.length < 128) {
            reject(new Error("Neural voice service returned empty turn audio."));
          } else {
            resolve(buf);
          }
        }
      };

      const onErr = (err: Error) => {
        cleanup();
        reject(err);
      };

      const onClose = (code: number, reason?: Buffer) => {
        cleanup();
        const detail = reason?.toString()?.trim();
        reject(
          new Error(
            `Edge TTS WebSocket closed (${code}${detail ? `: ${detail}` : ""}).`,
          ),
        );
      };

      const cleanup = () => {
        clearTimeout(timer);
        socket.off("message", onMsg);
        socket.off("error", onErr);
        socket.off("close", onClose);
      };

      socket.on("message", onMsg);
      socket.once("error", onErr);
      socket.once("close", onClose);
      socket.send(
        `X-RequestId:${reqId}\r\nContent-Type:application/ssml+xml\r\nPath:ssml\r\n\r\n${ssml}`,
      );
    });
  } catch (err) {
    closePersistentSocket();
    if (isRateLimitError(err)) {
      handleEdgeRateLimit();
      throw err;
    }
    const msg = err instanceof Error ? err.message : String(err);
    if (allowReconnectRetry && !msg.includes("1007")) {
      return synthesizeSingleEdgeSsml(ssml, false);
    }
    throw err;
  }
}

interface EdgeTurnSpec {
  rawText: string;
  fallbackText?: string;
  candidates: Array<{ voice: string; lang: string }>;
  speed: number;
  pitch: number;
  pitchOffsetHz: number;
  rateOffsetPct?: number;
}

async function synthesizeOneEdgeSpec(
  item: EdgeTurnSpec,
  hostNames: string[],
  _turnLabel: string,
): Promise<Buffer> {
  let lastTurnErr: unknown = null;
  const textVariants: Array<{ text: string; ultraSafe: boolean }> = [
    { text: item.rawText, ultraSafe: false },
    ...(item.fallbackText && item.fallbackText !== item.rawText
      ? [{ text: item.fallbackText, ultraSafe: false }]
      : []),
    { text: item.fallbackText || item.rawText, ultraSafe: true },
  ];

  for (const candidate of item.candidates) {
    for (const variant of textVariants) {
      if (edgeRateLimitTracker.isCoolingDown()) {
        throw new Error("Edge Neural TTS rate-limited (cooldown active).");
      }

      const cleanLine = stripExpressiveSpeechMarkup(variant.text, hostNames);
      const effectiveLine = variant.ultraSafe
        ? simplifyToUltraSafeSpeechText(cleanLine)
        : cleanLine;
      if (!effectiveLine || !/[a-zA-Z0-9]/.test(effectiveLine)) {
        continue;
      }

      const inner = buildVoiceInnerSsml(
        variant.text,
        item.speed,
        item.pitch,
        item.pitchOffsetHz,
        item.rateOffsetPct ?? 0,
        hostNames,
        variant.ultraSafe,
      );
      const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${candidate.lang}"><voice name="${candidate.voice}">${inner}</voice></speak>`;

      try {
        return await synthesizeSingleEdgeSsml(ssml, true);
      } catch (err) {
        lastTurnErr = err;
        if (isRateLimitError(err) || edgeRateLimitTracker.isCoolingDown()) {
          handleEdgeRateLimit();
          throw err;
        }
      }
    }
  }

  throw lastTurnErr ?? new Error("Neural voice synthesis failed for turn.");
}

async function synthesizeCoalescedEdgeSpecs(
  group: EdgeTurnSpec[],
  hostNames: string[],
  label: string,
): Promise<Buffer> {
  const primary = group[0];
  const candidate = primary.candidates[0];
  const innerParts = group
    .map((item) =>
      buildVoiceInnerSsml(
        item.rawText,
        item.speed,
        item.pitch,
        item.pitchOffsetHz,
        item.rateOffsetPct ?? 0,
        hostNames,
        false,
      ),
    )
    .join(" ");

  const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${candidate.lang}"><voice name="${candidate.voice}">${innerParts}</voice></speak>`;
  try {
    return await synthesizeSingleEdgeSsml(ssml, true);
  } catch (err) {
    if (isRateLimitError(err) || edgeRateLimitTracker.isCoolingDown()) {
      handleEdgeRateLimit();
      throw err;
    }
    const parts: Buffer[] = [];
    for (let j = 0; j < group.length; j++) {
      const buf = await synthesizeOneEdgeSpec(
        group[j],
        hostNames,
        `${label}.${j + 1}`,
      );
      parts.push(stripMp3Id3Header(buf));
    }
    return Buffer.concat(parts);
  }
}

async function runEdgeTtsTurns(
  items: EdgeTurnSpec[],
  hostNames: string[],
): Promise<Buffer> {
  // Group consecutive turns that share the exact same primary voice into one SSML request
  // to eliminate extra WebSocket round-trips on Solo shows and consecutive beats.
  const groups: EdgeTurnSpec[][] = [];
  for (const item of items) {
    const prevGroup = groups[groups.length - 1];
    const voiceKey = item.candidates[0]?.voice ?? "";
    if (
      prevGroup &&
      prevGroup.length < 4 &&
      prevGroup[0].candidates[0]?.voice === voiceKey
    ) {
      prevGroup.push(item);
    } else {
      groups.push([item]);
    }
  }

  return enqueueEdgeTts(async () => {
    const mp3Parts: Buffer[] = [];

    for (let i = 0; i < groups.length; i++) {
      const group = groups[i];
      const turnBuf =
        group.length > 1
          ? await synthesizeCoalescedEdgeSpecs(
              group,
              hostNames,
              `group ${i + 1}/${groups.length}`,
            )
          : await synthesizeOneEdgeSpec(
              group[0],
              hostNames,
              `turn ${i + 1}/${groups.length}`,
            );

      // Concatenate clean MPEG streams directly (encoder silence padding + client crossfaded compaction
      // avoids zeroed-frame pops and creates tight natural conversational handoffs).
      mp3Parts.push(stripMp3Id3Header(turnBuf));
    }

    return Buffer.concat(mp3Parts);
  });
}

async function synthesizeWithEdgeNeuralTts(
  turns: BanterTurn[],
  hostA: HostPersona,
  hostB: HostPersona,
  singleSpeaker: boolean,
): Promise<string> {
  if (edgeRateLimitTracker.isCoolingDown()) {
    throw new Error("Edge Neural TTS rate-limited (cooldown active).");
  }

  const optA = getVoiceOption(hostA.voice);
  const optB = getVoiceOption(hostB.voice);

  const primaryA = optA.neuralVoices[0];
  const primaryB =
    optB.neuralVoices.find((c) => c.voice !== primaryA.voice) ??
    optB.neuralVoices[0];

  const candidatesA = [
    primaryA,
    ...optA.neuralVoices.filter((c) => c.voice !== primaryA.voice),
  ];
  const candidatesB = [
    primaryB,
    ...optB.neuralVoices.filter(
      (c) => c.voice !== primaryB.voice && c.voice !== primaryA.voice,
    ),
    ...optB.neuralVoices.filter((c) => c.voice !== primaryB.voice),
  ];

  // Keep pitch natural (0Hz DSP shift) whenever two distinct neural voices are available
  // so voices keep their pure, warm un-resampled timbre.
  const sameVoiceFallback = !singleSpeaker && primaryA.voice === primaryB.voice;
  const speedA = hostA.speed ?? 1.0;
  const pitchA = hostA.pitch ?? 1.0;
  const offsetA = sameVoiceFallback ? -3 : 0;

  const speedB = hostB.speed ?? 1.0;
  const pitchB = hostB.pitch ?? 1.0;
  const offsetB = sameVoiceFallback ? 3 : 0;

  const hostNames = [hostA.name, hostB.name];
  const items: EdgeTurnSpec[] = [];
  for (const turn of turns) {
    const isB =
      !singleSpeaker &&
      (turn.slot === "B" ||
        (turn.slot !== "A" &&
          turn.host.trim().toLowerCase() === hostB.name.toLowerCase()));
    const spokenRaw = (turn.speechText || turn.text).trim();
    const plainRaw = turn.text.trim();
    const chosenClean = stripExpressiveSpeechMarkup(spokenRaw, hostNames);
    const chosenRaw = /[a-zA-Z0-9]/.test(chosenClean) ? spokenRaw : plainRaw;
    const finalClean = stripExpressiveSpeechMarkup(chosenRaw, hostNames);
    if (!chosenRaw || !/[a-zA-Z0-9]/.test(finalClean)) {
      continue;
    }

    const wordCount = finalClean.split(/\s+/).filter(Boolean).length;
    // Conversational rate contour: snappy on quick reactions, unhurried & warm on longer thoughts
    const naturalRateOffset =
      wordCount <= 11 ? 0 : wordCount <= 24 ? -2 : -3;

    items.push({
      rawText: chosenRaw,
      ...(plainRaw &&
      plainRaw !== chosenRaw &&
      /[a-zA-Z0-9]/.test(stripExpressiveSpeechMarkup(plainRaw, hostNames))
        ? { fallbackText: plainRaw }
        : {}),
      candidates: isB ? candidatesB : candidatesA,
      speed: isB ? speedB : speedA,
      pitch: isB ? pitchB : pitchA,
      pitchOffsetHz: isB ? offsetB : offsetA,
      rateOffsetPct: naturalRateOffset,
    });
  }

  if (items.length === 0) {
    throw new Error("Empty speech break.");
  }

  const combined = await runEdgeTtsTurns(items, hostNames);
  edgeRateLimitTracker.recordSuccess();
  return combined.toString("base64");
}

function splitSpeechChunks(text: string, maxLen = 175): string[] {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return [];
  if (normalized.length <= maxLen) return [normalized];

  const sentences = normalized
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = "";

  const pushOversized = (segment: string) => {
    let remaining = segment;
    while (remaining.length > maxLen) {
      let sliceIdx = -1;
      for (const sep of [". ", "! ", "? ", "; ", ", ", " "]) {
        const idx = remaining.lastIndexOf(sep, maxLen);
        if (idx > 40) {
          sliceIdx = idx + (sep === " " ? 0 : 1);
          break;
        }
      }
      if (sliceIdx <= 0) sliceIdx = maxLen;
      const piece = remaining.slice(0, sliceIdx).trim();
      if (piece) chunks.push(piece);
      remaining = remaining.slice(sliceIdx).trim();
    }
    if (remaining) chunks.push(remaining);
  };

  for (const sentence of sentences) {
    if (sentence.length > maxLen) {
      if (current) {
        chunks.push(current);
        current = "";
      }
      pushOversized(sentence);
      continue;
    }
    if (!current) {
      current = sentence;
    } else if (current.length + 1 + sentence.length <= maxLen) {
      current = `${current} ${sentence}`;
    } else {
      chunks.push(current);
      current = sentence;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function mapHostToTranslateLang(host: HostPersona): string {
  const lang = getVoiceOption(host.voice).neuralVoices[0]?.lang ?? "en-US";
  if (lang === "en-GB" || lang === "en-AU") return lang;
  return "en-US";
}

async function fetchTranslateTtsChunk(
  text: string,
  tl: string,
  retriesRemaining = 1,
): Promise<Buffer> {
  if (translateRateLimitTracker.isCoolingDown()) {
    throw new Error("Backup TTS rate-limited (cooldown active).");
  }
  const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=${encodeURIComponent(
    tl,
  )}&client=tw-ob&q=${encodeURIComponent(text)}`;
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      if (res.status === 429) {
        const { cooldownMs, shouldLog } = translateRateLimitTracker.recordRateLimit();
        if (shouldLog) {
          console.info(
            `[tts] Backup TTS rate-limited (429); entering ${formatCooldownDuration(cooldownMs)} cooldown.`,
          );
        }
        throw new Error(`Backup TTS returned ${res.status}`);
      }
      if (res.status >= 500 && retriesRemaining > 0) {
        await new Promise((r) => setTimeout(r, 220));
        return fetchTranslateTtsChunk(text, tl, retriesRemaining - 1);
      }
      throw new Error(`Backup TTS returned ${res.status}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 128) {
      if (retriesRemaining > 0) {
        await new Promise((r) => setTimeout(r, 220));
        return fetchTranslateTtsChunk(text, tl, retriesRemaining - 1);
      }
      throw new Error("Backup TTS returned empty audio.");
    }
    return stripMp3Id3Header(buf);
  } catch (err) {
    if (
      retriesRemaining > 0 &&
      !translateRateLimitTracker.isCoolingDown() &&
      !(err instanceof Error && err.message.includes("429"))
    ) {
      await new Promise((r) => setTimeout(r, 220));
      return fetchTranslateTtsChunk(text, tl, retriesRemaining - 1);
    }
    throw err;
  }
}

async function synthesizeWithTranslateTts(
  turns: BanterTurn[],
  hostA: HostPersona,
  hostB: HostPersona,
  singleSpeaker: boolean,
): Promise<string> {
  if (translateRateLimitTracker.isCoolingDown()) {
    throw new Error("Backup TTS rate-limited (cooldown active).");
  }

  const hostNames = [hostA.name, hostB.name];
  const langA = mapHostToTranslateLang(hostA);
  let langB = mapHostToTranslateLang(hostB);
  if (!singleSpeaker && langB === langA) {
    langB = langA === "en-GB" ? "en-US" : "en-GB";
  }

  const chunkRequests: Array<{ chunk: string; tl: string }> = [];
  if (singleSpeaker) {
    const mergedText = turns
      .map((t) => stripExpressiveSpeechMarkup(t.speechText || t.text, hostNames))
      .filter(Boolean)
      .join(" ");
    for (const chunk of splitSpeechChunks(mergedText)) {
      chunkRequests.push({ chunk, tl: langA });
    }
  } else {
    for (const turn of turns) {
      const isB =
        turn.slot === "B" ||
        (turn.slot !== "A" &&
          turn.host.trim().toLowerCase() === hostB.name.toLowerCase());
      const cleanLine = stripExpressiveSpeechMarkup(
        turn.speechText || turn.text,
        hostNames,
      );
      if (!cleanLine || !/[a-zA-Z0-9]/.test(cleanLine)) continue;
      const tl = isB ? langB : langA;
      for (const chunk of splitSpeechChunks(cleanLine)) {
        chunkRequests.push({ chunk, tl });
      }
    }
  }

  if (chunkRequests.length === 0) {
    throw new Error("Backup TTS produced no audio.");
  }

  const mp3Buffers: Buffer[] = new Array(chunkRequests.length);
  const concurrency = Math.min(2, chunkRequests.length);
  let nextIdx = 0;

  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (nextIdx < chunkRequests.length) {
        const currentIdx = nextIdx;
        nextIdx += 1;
        const { chunk, tl } = chunkRequests[currentIdx];
        mp3Buffers[currentIdx] = await fetchTranslateTtsChunk(chunk, tl);
      }
    }),
  );
  translateRateLimitTracker.recordSuccess();
  return Buffer.concat(mp3Buffers).toString("base64");
}

export async function synthesizeBanterAudio(
  turns: BanterTurn[],
  rawHosts?: HostDuo,
  forceSingleSpeaker = false,
  options?: { isPreview?: boolean },
): Promise<SynthesizedBanterAudio> {
  const [hostA, hostB] = sanitizeHostDuo(rawHosts);
  const singleSpeaker =
    forceSingleSpeaker || isSingleSpeakerBreak(turns, hostA, hostB);

  const cacheKey = buildSynthesisCacheKey(turns, hostA, hostB, singleSpeaker);
  const now = Date.now();
  const cached = synthesisAudioCache.get(cacheKey);
  if (cached && cached.expiresAt > now && cached.value.audio) {
    return cached.value;
  }
  if (cached) {
    synthesisAudioCache.delete(cacheKey);
  }

  const inflight = inFlightSynthesisJobs.get(cacheKey);
  if (inflight) {
    return inflight;
  }

  const job = (async (): Promise<SynthesizedBanterAudio> => {
    let geminiQuotaHit = false;

    // 1. Primary Studio-Grade Gemini TTS (single-take multi-speaker WAV with Voice Design & backchanneling)
    if (process.env.GEMINI_API_KEY?.trim()) {
      const geminiOutcome = await synthesizeWithGeminiTts(
        turns,
        hostA,
        hostB,
        singleSpeaker,
        Boolean(options?.isPreview),
      );
      geminiQuotaHit = geminiOutcome.quotaHit;
      if (geminiOutcome.result) {
        const result: SynthesizedBanterAudio = {
          audio: geminiOutcome.result.audio,
          mimeType: geminiOutcome.result.mimeType,
        };
        setSynthesisCache(cacheKey, result);
        return result;
      }
    }

    // 2. Fallback Neural Voices (if Gemini TTS key unavailable or rate-limited)
    try {
      const neuralAudio = await synthesizeWithEdgeNeuralTts(
        turns,
        hostA,
        hostB,
        singleSpeaker,
      );
      const result: SynthesizedBanterAudio = {
        audio: neuralAudio,
        mimeType: "audio/mpeg",
        ...(geminiQuotaHit
          ? {
              ttsQuotaExceeded: true,
              ttsNotice: "Studio Gemini voice quota busy — playing neural backup voices.",
            }
          : {}),
      };
      setSynthesisCache(cacheKey, result);
      return result;
    } catch {
      // Fall through to backup broadcast voices
    }

    // 3. Server-side backup audio
    try {
      const backupAudio = await synthesizeWithTranslateTts(
        turns,
        hostA,
        hostB,
        singleSpeaker,
      );
      const result: SynthesizedBanterAudio = {
        audio: backupAudio,
        mimeType: "audio/mpeg",
        ttsNotice: "Studio voice service busy — playing backup broadcast voices.",
        ...(geminiQuotaHit ? { ttsQuotaExceeded: true } : {}),
      };
      setSynthesisCache(cacheKey, result);
      return result;
    } catch {
      // Fall through cleanly to device/browser voices if offline
    }

    // 4. Clean handoff to browser/system voices or live captions
    return {
      audio: null,
      mimeType: null,
      ...(geminiQuotaHit ? { ttsQuotaExceeded: true } : {}),
    };
  })();

  inFlightSynthesisJobs.set(cacheKey, job);
  try {
    return await job;
  } finally {
    inFlightSynthesisJobs.delete(cacheKey);
  }
}

function setSynthesisCache(key: string, value: SynthesizedBanterAudio): void {
  if (!value.audio) return;
  if (synthesisAudioCache.has(key)) {
    synthesisAudioCache.delete(key);
  }
  synthesisAudioCache.set(key, {
    value,
    expiresAt: Date.now() + SYNTHESIS_CACHE_TTL_MS,
  });
  while (synthesisAudioCache.size > MAX_SYNTHESIS_CACHE_ENTRIES) {
    const oldestKey = synthesisAudioCache.keys().next().value;
    if (!oldestKey) break;
    synthesisAudioCache.delete(oldestKey);
  }
}
