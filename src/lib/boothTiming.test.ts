import assert from "node:assert/strict";
import test from "node:test";
import {
  awaitBreakWithDeadline,
  buildInstantCachedBreak,
  pickRandomBoothNoteScene,
} from "./boothTiming";
import { getInstantClockWeatherContext } from "./clockWeather";

test("pickRandomBoothNoteScene selects either coffee or vinyl", () => {
  assert.equal(pickRandomBoothNoteScene(() => 0.1), "coffee");
  assert.equal(pickRandomBoothNoteScene(() => 0.49), "coffee");
  assert.equal(pickRandomBoothNoteScene(() => 0.5), "vinyl");
  assert.equal(pickRandomBoothNoteScene(() => 0.99), "vinyl");
});

test("getInstantClockWeatherContext returns synchronously with valid daypart and label", () => {
  const ctx = getInstantClockWeatherContext(new Date(2026, 11, 14, 21, 15));
  assert.equal(ctx.daypart, "evening");
  assert.ok(ctx.timeLabel.length > 0);
});

test("buildInstantCachedBreak builds curated turns immediately without audioUrl", () => {
  const result = buildInstantCachedBreak({
    prev: null,
    next: {
      id: "t1",
      title: "Dreams",
      artist: "Fleetwood Mac",
      album: "Rumours",
      year: "1977",
      genre: "Rock",
      art: null,
      preview: null,
      matched: true,
    },
    kind: "intro",
    showName: "AIRROOM",
  });
  assert.equal(result.audioUrl, null);
  assert.equal(result.kind, "intro");
  assert.ok(result.turns.length >= 1);
  assert.ok(result.turns[0].text.includes("Dreams"));
});

test("awaitBreakWithDeadline enforces <= 3000ms ceiling and falls back to instant break when backend hangs", async () => {
  const hangingPromise = new Promise<null>(() => {
    // intentionally never resolves
  });
  const start = performance.now();
  const res = await awaitBreakWithDeadline(
    hangingPromise,
    {
      prev: null,
      next: {
        id: "t2",
        title: "Pink + White",
        artist: "Frank Ocean",
        album: "Blonde",
        year: "2016",
        genre: "R&B",
        art: null,
        preview: null,
        matched: true,
      },
      kind: "intro",
      showName: "AIRROOM",
    },
    120,
  );
  const elapsed = performance.now() - start;
  assert.ok(elapsed < 1000, `Expected fast fallback, took ${elapsed}ms`);
  assert.equal(res.audioUrl, null);
  assert.ok(res.turns.length >= 1);
  assert.ok(res.turns[0].text.includes("Pink + White"));
});
