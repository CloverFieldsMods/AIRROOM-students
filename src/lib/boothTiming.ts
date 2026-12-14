import {
  buildInstantHostBreak,
  type InstantHostBreakParams,
} from "./apiClient";
import type { BanterTurn, BreakKind, BreakSource } from "../types";

export type BoothNoteScene = "coffee" | "vinyl";

export const BOOTH_BANTER_LIVE_BUDGET_MS = 2850;
export const BOOTH_BANTER_PREFETCH_BUDGET_MS = 8500;

export interface ResolvedBoothBreak {
  turns: BanterTurn[];
  audioUrl: string | null;
  kind?: BreakKind;
  deepDive?: boolean;
  sources?: BreakSource[];
  ttsError?: string;
}

export function pickRandomBoothNoteScene(randomFn = Math.random): BoothNoteScene {
  return randomFn() < 0.5 ? "coffee" : "vinyl";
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
): Promise<ResolvedBoothBreak> {
  const safeDeadline = Math.max(50, Math.min(3000, deadlineMs));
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
