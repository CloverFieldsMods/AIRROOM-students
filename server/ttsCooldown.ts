export type GeminiTtsFailureKind =
  | "quota_day"
  | "quota_minute"
  | "timeout"
  | "other";

export interface GeminiFailureClassification {
  kind: GeminiTtsFailureKind;
  cooldownMs: number;
  retryDelayMs: number | null;
}

const ONE_MINUTE_MS = 60_000;
const ONE_HOUR_MS = 60 * ONE_MINUTE_MS;
const MAX_DAILY_COOLDOWN_MS = 24 * ONE_HOUR_MS;
const DEFAULT_DAILY_COOLDOWN_MS = 6 * ONE_HOUR_MS;
const MIN_MINUTE_COOLDOWN_MS = 65_000;

export function parseDurationToMs(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Plain seconds format used in RetryInfo.retryDelay, e.g. "65576s" or "1.135529s"
  const secondsOnly = trimmed.match(/^(\d+(?:\.\d+)?)s$/i);
  if (secondsOnly) {
    const secs = Number.parseFloat(secondsOnly[1]);
    return Number.isFinite(secs) && secs >= 0 ? Math.round(secs * 1000) : null;
  }

  // Compound human duration format, e.g. "18h12m56.847532396s" or "4m12s"
  const compound = trimmed.match(
    /^(?:(\d+(?:\.\d+)?)h)?(?:(\d+(?:\.\d+)?)m)?(?:(\d+(?:\.\d+)?)s)?$/i,
  );
  if (compound && (compound[1] || compound[2] || compound[3])) {
    const hours = compound[1] ? Number.parseFloat(compound[1]) : 0;
    const mins = compound[2] ? Number.parseFloat(compound[2]) : 0;
    const secs = compound[3] ? Number.parseFloat(compound[3]) : 0;
    const totalMs = (hours * 3600 + mins * 60 + secs) * 1000;
    return Number.isFinite(totalMs) && totalMs >= 0 ? Math.round(totalMs) : null;
  }

  return null;
}

function collectErrorText(err: unknown): string {
  if (err instanceof Error) {
    const extra = (err as { details?: unknown; cause?: unknown }).details;
    const detailsText = extra ? ` ${JSON.stringify(extra)}` : "";
    return `${err.name}: ${err.message}${detailsText}`;
  }
  if (typeof err === "string") return err;
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

export function extractGeminiRetryDelayMs(err: unknown): number | null {
  const text = collectErrorText(err);

  const retryFieldMatch = text.match(/"retryDelay"\s*:\s*"([^"]+)"/i);
  if (retryFieldMatch?.[1]) {
    const parsed = parseDurationToMs(retryFieldMatch[1]);
    if (parsed !== null) return parsed;
  }

  const pleaseRetryMatch = text.match(
    /Please retry in\s+([0-9hms.]+)/i,
  );
  if (pleaseRetryMatch?.[1]) {
    const parsed = parseDurationToMs(pleaseRetryMatch[1]);
    if (parsed !== null) return parsed;
  }

  return null;
}

export function isGeminiQuotaError(err: unknown): boolean {
  const status = (err as { status?: number; code?: number })?.status ??
    (err as { code?: number })?.code;
  if (status === 429) return true;
  const text = collectErrorText(err);
  return (
    /"code"\s*:\s*429\b/.test(text) ||
    /\b429\b.*(?:RESOURCE_EXHAUSTED|quota|rate)/i.test(text) ||
    /RESOURCE_EXHAUSTED|QuotaFailure|GenerateRequestsPerDay|GenerateRequestsPerMinute/i.test(
      text,
    )
  );
}

export function isGeminiTimeoutError(err: unknown): boolean {
  if (!err) return false;
  const name = err instanceof Error ? err.name : "";
  if (name === "RequestTimeoutError" || name === "AbortError" || name === "TimeoutError") {
    return true;
  }
  const text = collectErrorText(err);
  return /timed out|timeout|ETIMEDOUT|aborted due to timeout/i.test(text);
}

export function classifyGeminiTtsError(
  err: unknown,
  consecutiveTimeouts = 1,
): GeminiFailureClassification {
  const retryDelayMs = extractGeminiRetryDelayMs(err);

  if (isGeminiQuotaError(err)) {
    const text = collectErrorText(err);
    const isDailyQuota =
      /RequestsPerDay|PerDay/i.test(text) ||
      (retryDelayMs !== null && retryDelayMs > 120_000);

    if (isDailyQuota) {
      const baseMs =
        retryDelayMs !== null && retryDelayMs > 120_000
          ? retryDelayMs + 5_000
          : DEFAULT_DAILY_COOLDOWN_MS;
      return {
        kind: "quota_day",
        cooldownMs: Math.min(MAX_DAILY_COOLDOWN_MS, Math.max(15 * ONE_MINUTE_MS, baseMs)),
        retryDelayMs,
      };
    }

    const minuteMs = Math.max(
      MIN_MINUTE_COOLDOWN_MS,
      Math.min(10 * ONE_MINUTE_MS, (retryDelayMs ?? ONE_MINUTE_MS) + 2_000),
    );
    return {
      kind: "quota_minute",
      cooldownMs: minuteMs,
      retryDelayMs,
    };
  }

  if (isGeminiTimeoutError(err)) {
    const streak = Math.max(1, consecutiveTimeouts);
    const cooldownMs =
      streak === 1 ? ONE_MINUTE_MS : streak === 2 ? 3 * ONE_MINUTE_MS : 5 * ONE_MINUTE_MS;
    return {
      kind: "timeout",
      cooldownMs,
      retryDelayMs,
    };
  }

  return {
    kind: "other",
    cooldownMs: 20_000,
    retryDelayMs,
  };
}

interface ModelCooldownState {
  until: number;
  kind: GeminiTtsFailureKind;
  timeoutStreak: number;
  loggedForWindow: boolean;
}

export class GeminiModelCooldownTracker {
  private readonly states = new Map<string, ModelCooldownState>();

  isCoolingDown(model: string, now = Date.now()): boolean {
    const state = this.states.get(model);
    if (!state) return false;
    if (now >= state.until) {
      this.states.delete(model);
      return false;
    }
    return true;
  }

  isQuotaCoolingDown(model: string, now = Date.now()): boolean {
    const state = this.states.get(model);
    if (!state || now >= state.until) return false;
    return state.kind === "quota_day" || state.kind === "quota_minute";
  }

  getRemainingMs(model: string, now = Date.now()): number {
    const state = this.states.get(model);
    if (!state || now >= state.until) return 0;
    return state.until - now;
  }

  recordSuccess(model: string): void {
    this.states.delete(model);
  }

  recordFailure(
    model: string,
    err: unknown,
    now = Date.now(),
  ): GeminiFailureClassification & { shouldLog: boolean } {
    const prev = this.states.get(model);
    const nextTimeoutStreak = isGeminiTimeoutError(err)
      ? (prev?.timeoutStreak ?? 0) + 1
      : 0;
    const classified = classifyGeminiTtsError(err, nextTimeoutStreak);
    const newUntil = now + classified.cooldownMs;

    const sameKindStillActive =
      prev &&
      prev.until > now &&
      prev.kind === classified.kind &&
      prev.loggedForWindow;

    this.states.set(model, {
      until: Math.max(prev?.until ?? 0, newUntil),
      kind: classified.kind,
      timeoutStreak: nextTimeoutStreak,
      loggedForWindow: true,
    });

    return {
      ...classified,
      shouldLog: !sameKindStillActive,
    };
  }
}

export class RateLimitBackoffTracker {
  private cooldownUntil = 0;
  private streak = 0;
  private loggedForWindow = false;
  private readonly scheduleMs: number[];

  constructor(scheduleMs = [2 * ONE_MINUTE_MS, 5 * ONE_MINUTE_MS, 10 * ONE_MINUTE_MS]) {
    this.scheduleMs = scheduleMs;
  }

  isCoolingDown(now = Date.now()): boolean {
    if (now >= this.cooldownUntil) {
      this.loggedForWindow = false;
      return false;
    }
    return true;
  }

  getRemainingMs(now = Date.now()): number {
    return now < this.cooldownUntil ? this.cooldownUntil - now : 0;
  }

  recordSuccess(): void {
    this.cooldownUntil = 0;
    this.streak = 0;
    this.loggedForWindow = false;
  }

  recordRateLimit(now = Date.now()): { cooldownMs: number; shouldLog: boolean } {
    if (now < this.cooldownUntil) {
      const remaining = this.cooldownUntil - now;
      const shouldLog = !this.loggedForWindow;
      this.loggedForWindow = true;
      return { cooldownMs: remaining, shouldLog };
    }
    const idx = Math.min(this.streak, this.scheduleMs.length - 1);
    const cooldownMs = this.scheduleMs[idx] ?? 2 * ONE_MINUTE_MS;
    this.streak += 1;
    this.cooldownUntil = now + cooldownMs;
    const shouldLog = !this.loggedForWindow;
    this.loggedForWindow = true;
    return { cooldownMs, shouldLog };
  }
}

export function formatCooldownDuration(ms: number): string {
  const totalSec = Math.max(1, Math.round(ms / 1000));
  if (totalSec < 90) return `${totalSec}s`;
  const totalMin = Math.round(totalSec / 60);
  if (totalMin < 90) return `${totalMin}m`;
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  return mins > 0 ? `${hours}h${mins}m` : `${hours}h`;
}
