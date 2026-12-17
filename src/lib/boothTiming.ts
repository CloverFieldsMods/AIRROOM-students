import {
  buildInstantHostBreak,
  type InstantHostBreakParams,
} from "./apiClient";
import type { BanterTurn, BreakKind, BreakSource } from "../types";

export type BoothNoteScene = "coffee" | "study" | "vinyl";

export const BOOTH_NOTE_SCENES: readonly BoothNoteScene[] = [
  "coffee",
  "study",
  "vinyl",
] as const;

export const BOOTH_BANTER_LIVE_BUDGET_MS = 7200;
export const BOOTH_BANTER_PREFETCH_BUDGET_MS = 13000;

export interface ResolvedBoothBreak {
  turns: BanterTurn[];
  audioUrl: string | null;
  kind?: BreakKind;
  deepDive?: boolean;
  sources?: BreakSource[];
  ttsError?: string;
}

export function pickRandomBoothNoteScene(
  randomFn = Math.random,
  avoidScene?: BoothNoteScene | null,
): BoothNoteScene {
  const pool = avoidScene
    ? BOOTH_NOTE_SCENES.filter((scene) => scene !== avoidScene)
    : BOOTH_NOTE_SCENES;
  const r = Math.min(0.999999, Math.max(0, randomFn()));
  const idx = Math.floor(r * pool.length);
  return pool[idx] ?? pool[0];
}

export function buildInstantCachedBreak(
  params: InstantHostBreakParams,
): ResolvedBoothBreak {
  const response = buildInstantHostBreak(params, null);
  return {
    turns: response.turns,
    audioUrl: null,
    kind: response.kind ?? params.kind,
    deepDive: Boolean(response.deepDive),
    sources: response.sources ?? [],
  };
}

export async function awaitBreakWithDeadline(
  pendingPromise: Promise<ResolvedBoothBreak | null>,
  fallbackParams: InstantHostBreakParams,
  deadlineMs = BOOTH_BANTER_LIVE_BUDGET_MS,
  maxCapMs = 22000,
): Promise<ResolvedBoothBreak> {
  const safeCap = Math.max(250, maxCapMs);
  const safeDeadline = Math.max(50, Math.min(safeCap, deadlineMs));
  let timer: ReturnType<typeof setTimeout> | null = null;

  try {
    const winner = await Promise.race([
      pendingPromise.then((resolved) => resolved ?? buildInstantCachedBreak(fallbackParams)),
      new Promise<ResolvedBoothBreak>((resolve) => {
        timer = globalThis.setTimeout(() => {
          resolve(buildInstantCachedBreak(fallbackParams));
        }, safeDeadline);
      }),
    ]);
    return winner;
  } catch {
    return buildInstantCachedBreak(fallbackParams);
  } finally {
    if (timer !== null) {
      globalThis.clearTimeout(timer);
    }
  }
}

export interface LiveCaptionCue {
  host: string;
  slot: "A" | "B" | null;
  text: string;
  index: number;
  total: number;
  key: string;
}

function balanceWrapChunk(chunk: string, maxChars: number): string[] {
  const words = chunk.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  if (chunk.length <= maxChars) return [words.join(" ")];

  const targetLineCount = Math.max(2, Math.ceil(chunk.length / maxChars));
  const targetLen = Math.min(maxChars, Math.ceil(chunk.length / targetLineCount));
  const lines: string[] = [];
  let current = "";

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (!current) {
      current = word;
      continue;
    }
    const candidate = `${current} ${word}`;
    const remainingWords = words.length - i;
    const mustKeepBuilding = lines.length + 1 >= targetLineCount;
    if (
      candidate.length <= maxChars &&
      (candidate.length <= targetLen + 4 || mustKeepBuilding || remainingWords <= 1)
    ) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) {
    lines.push(current);
  }
  return lines;
}

export function splitTextIntoCaptionLines(
  rawText: string,
  maxChars = 56,
): string[] {
  const cleaned = rawText.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  const safeMax = Math.max(24, Math.min(90, Math.floor(maxChars)));
  if (cleaned.length <= safeMax) return [cleaned];

  const sentences = (cleaned.match(/[^.!?…]+(?:[.!?…]+|$)/g) ?? [cleaned])
    .map((s) => s.trim())
    .filter(Boolean);

  const rawSegments: string[] = [];
  for (const sentence of sentences) {
    if (sentence.length <= safeMax) {
      rawSegments.push(sentence);
      continue;
    }

    // Split long sentences on natural clause punctuation when helpful
    const clauses = sentence
      .split(/(?<=[,;—–:])\s+/)
      .map((c) => c.trim())
      .filter(Boolean);

    if (clauses.length > 1) {
      let buffer = "";
      for (const clause of clauses) {
        if (!buffer) {
          buffer = clause;
        } else if (`${buffer} ${clause}`.length <= safeMax) {
          buffer = `${buffer} ${clause}`;
        } else {
          rawSegments.push(...balanceWrapChunk(buffer, safeMax));
          buffer = clause;
        }
      }
      if (buffer) {
        rawSegments.push(...balanceWrapChunk(buffer, safeMax));
      }
    } else {
      rawSegments.push(...balanceWrapChunk(sentence, safeMax));
    }
  }

  // Merge tiny trailing fragments (< 14 chars) into the previous line when within limit + small slack
  const merged: string[] = [];
  for (const seg of rawSegments) {
    if (
      merged.length > 0 &&
      seg.length < 14 &&
      `${merged[merged.length - 1]} ${seg}`.length <= safeMax + 6
    ) {
      merged[merged.length - 1] = `${merged[merged.length - 1]} ${seg}`;
    } else {
      merged.push(seg);
    }
  }

  return merged;
}

export function getActiveSingleLineCaption(
  turns: readonly BanterTurn[],
  activeTurnIndex: number,
  currentTime: number,
  duration: number,
  maxChars = 56,
): LiveCaptionCue | null {
  if (activeTurnIndex < 0 || activeTurnIndex >= turns.length) return null;
  const turn = turns[activeTurnIndex];
  if (!turn?.text) return null;

  const lines = splitTextIntoCaptionLines(turn.text, maxChars);
  if (lines.length === 0) return null;

  if (lines.length === 1 || !Number.isFinite(duration) || duration <= 0) {
    return {
      host: turn.host,
      slot: turn.slot ?? null,
      text: lines[0],
      index: 0,
      total: lines.length,
      key: `${activeTurnIndex}-0`,
    };
  }

  const totalChars = turns.reduce(
    (sum, item) => sum + Math.max(item.text.length, 1),
    0,
  );
  const charsBefore = turns
    .slice(0, activeTurnIndex)
    .reduce((sum, item) => sum + Math.max(item.text.length, 1), 0);
  const turnChars = Math.max(turn.text.length, 1);

  const overallProgress = Math.max(0, Math.min(0.9999, currentTime / duration));
  const turnStart = charsBefore / Math.max(totalChars, 1);
  const turnSpan = turnChars / Math.max(totalChars, 1);
  const progressInTurn = Math.max(
    0,
    Math.min(0.9999, (overallProgress - turnStart) / Math.max(turnSpan, 0.0001)),
  );

  const weights = lines.map((line) => line.length + 6);
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  let accumulated = 0;
  let pickedIndex = lines.length - 1;
  for (let i = 0; i < lines.length; i++) {
    accumulated += weights[i];
    if (progressInTurn < accumulated / Math.max(totalWeight, 1)) {
      pickedIndex = i;
      break;
    }
  }

  return {
    host: turn.host,
    slot: turn.slot ?? null,
    text: lines[pickedIndex],
    index: pickedIndex,
    total: lines.length,
    key: `${activeTurnIndex}-${pickedIndex}`,
  };
}

