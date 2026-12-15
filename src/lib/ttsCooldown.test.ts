import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  classifyGeminiTtsError,
  formatCooldownDuration,
  GeminiModelCooldownTracker,
  parseDurationToMs,
  RateLimitBackoffTracker,
} from "../../server/ttsCooldown.ts";

describe("ttsCooldown helpers", () => {
  it("parses seconds and compound durations to milliseconds", () => {
    assert.equal(parseDurationToMs("65576s"), 65_576_000);
    assert.equal(parseDurationToMs("1.135s"), 1_135);
    assert.equal(parseDurationToMs("18h12m56.5s"), (18 * 3600 + 12 * 60 + 56.5) * 1000);
    assert.equal(parseDurationToMs("5m"), 300_000);
    assert.equal(parseDurationToMs(""), null);
  });

  it("classifies daily Gemini quota exhaustion using RetryInfo retryDelay", () => {
    const dailyErr = new Error(
      JSON.stringify({
        error: {
          code: 429,
          message: "You exceeded your current quota. Please retry in 18h12m56.847532396s.",
          status: "RESOURCE_EXHAUSTED",
          details: [
            {
              quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier",
            },
            {
              retryDelay: "65576s",
            },
          ],
        },
      }),
    );
    const classified = classifyGeminiTtsError(dailyErr);
    assert.equal(classified.kind, "quota_day");
    assert.equal(classified.cooldownMs, 65_581_000);
  });

  it("classifies per-minute Gemini quota errors with safe >= 65s cooldown", () => {
    const minuteErr = new Error(
      JSON.stringify({
        error: {
          code: 429,
          message: "Please retry in 1.135529829s.",
          status: "RESOURCE_EXHAUSTED",
          details: [
            {
              quotaId: "GenerateRequestsPerMinutePerProjectPerModel-FreeTier",
            },
            {
              retryDelay: "1s",
            },
          ],
        },
      }),
    );
    const classified = classifyGeminiTtsError(minuteErr);
    assert.equal(classified.kind, "quota_minute");
    assert.equal(classified.cooldownMs, 65_000);
  });

  it("isolates per-model Gemini cooldowns and escalates timeout streaks", () => {
    const tracker = new GeminiModelCooldownTracker();
    const t0 = 1_000_000;

    const r1 = tracker.recordFailure("gemini-3.8-flash-tts", new Error("Gemini TTS timed out"), t0);
    assert.equal(r1.kind, "timeout");
    assert.equal(r1.cooldownMs, 60_000);
    assert.equal(r1.shouldLog, true);

    assert.equal(tracker.isCoolingDown("gemini-3.8-flash-tts", t0 + 10_000), true);
    assert.equal(tracker.isQuotaCoolingDown("gemini-3.8-flash-tts", t0 + 10_000), false);
    assert.equal(tracker.isCoolingDown("gemini-3.8-flash-lite-tts", t0 + 10_000), false);

    // After timeout expires, second consecutive timeout escalates to 3m
    const r2 = tracker.recordFailure(
      "gemini-3.8-flash-tts",
      new Error("Gemini TTS timed out"),
      t0 + 61_000,
    );
    assert.equal(r2.cooldownMs, 180_000);

    // Success clears timeout streak
    tracker.recordSuccess("gemini-3.8-flash-tts");
    assert.equal(tracker.isCoolingDown("gemini-3.8-flash-tts", t0 + 62_000), false);
  });

  it("applies exponential backoff for Edge/Translate 429s and resets on success", () => {
    const tracker = new RateLimitBackoffTracker();
    const t0 = 5_000_000;

    const first = tracker.recordRateLimit(t0);
    assert.equal(first.cooldownMs, 120_000);
    assert.equal(first.shouldLog, true);
    assert.equal(tracker.isCoolingDown(t0 + 30_000), true);

    // Duplicate 429 in same window does not re-log
    const dup = tracker.recordRateLimit(t0 + 30_000);
    assert.equal(dup.shouldLog, false);

    // Next window escalates to 5m
    const t1 = t0 + 120_001;
    assert.equal(tracker.isCoolingDown(t1), false);
    const second = tracker.recordRateLimit(t1);
    assert.equal(second.cooldownMs, 300_000);
    assert.equal(second.shouldLog, true);

    tracker.recordSuccess();
    assert.equal(tracker.isCoolingDown(t1 + 1000), false);
    assert.equal(formatCooldownDuration(65_581_000), "18h13m");
  });
});
