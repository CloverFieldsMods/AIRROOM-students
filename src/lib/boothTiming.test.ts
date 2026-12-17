import assert from "node:assert/strict";
import test from "node:test";
import {
  awaitBreakWithDeadline,
  buildInstantCachedBreak,
  getActiveSingleLineCaption,
  pickRandomBoothNoteScene,
  splitTextIntoCaptionLines,
} from "./boothTiming";
import { getInstantClockWeatherContext } from "./clockWeather";

test("pickRandomBoothNoteScene selects evenly across coffee, study, and vinyl", () => {
  assert.equal(pickRandomBoothNoteScene(() => 0.0), "coffee");
  assert.equal(pickRandomBoothNoteScene(() => 0.32), "coffee");
  assert.equal(pickRandomBoothNoteScene(() => 0.34), "study");
  assert.equal(pickRandomBoothNoteScene(() => 0.65), "study");
  assert.equal(pickRandomBoothNoteScene(() => 0.67), "vinyl");
  assert.equal(pickRandomBoothNoteScene(() => 0.99), "vinyl");
  assert.equal(pickRandomBoothNoteScene(() => 0.1, "coffee"), "study");
  assert.equal(pickRandomBoothNoteScene(() => 0.9, "coffee"), "vinyl");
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
  const joinedText = result.turns.map((t) => t.text).join(" ");
  assert.ok(joinedText.includes("Dreams"));
  assert.ok(!joinedText.includes("focus block"));
});

test("awaitBreakWithDeadline falls back cleanly to instant break when backend hangs", async () => {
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
  assert.ok(res.turns.some((t) => t.text.includes("Pink + White")));
});

test("awaitBreakWithDeadline resolves resolved break data when backend finishes within live budget", async () => {
  const ready = Promise.resolve({
    turns: [{ host: "Maya", slot: "A" as const, text: "Custom studio take ready." }],
    audioUrl: "blob:test-audio",
    kind: "intro" as const,
  });
  const res = await awaitBreakWithDeadline(
    ready,
    {
      prev: null,
      next: {
        id: "t3",
        title: "Nights",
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
    7200,
  );
  assert.equal(res.audioUrl, "blob:test-audio");
  assert.equal(res.turns[0]?.text, "Custom studio take ready.");
});

test("splitTextIntoCaptionLines splits multi-sentence turns into clean single lines", () => {
  const lines = splitTextIntoCaptionLines(
    "Welcome back to the late-night study booth. We've got warm coffee on the desk, fresh lo-fi notes ready, and Frank Ocean spinning next.",
    48,
  );
  assert.ok(lines.length >= 3);
  for (const line of lines) {
    assert.ok(line.length <= 54, `Line unexpectedly long: ${line}`);
  }
  assert.equal(lines[0], "Welcome back to the late-night study booth.");
});

test("getActiveSingleLineCaption steps one line at a time across turn progress", () => {
  const turns = [
    {
      host: "Maya",
      slot: "A" as const,
      text: "First line stays focused and calm. Second line rolls right in next. Third line drops the needle.",
    },
    {
      host: "Leo",
      slot: "B" as const,
      text: "Here comes the chorus from the library shelf.",
    },
  ];

  const early = getActiveSingleLineCaption(turns, 0, 0.2, 12, 42);
  const middle = getActiveSingleLineCaption(turns, 0, 4.2, 12, 42);
  const late = getActiveSingleLineCaption(turns, 0, 7.6, 12, 42);
  const turnTwoPartA = getActiveSingleLineCaption(turns, 1, 9.5, 12, 42);
  const turnTwoPartB = getActiveSingleLineCaption(turns, 1, 11.2, 12, 42);

  assert.equal(early?.host, "Maya");
  assert.equal(early?.text, "First line stays focused and calm.");
  assert.equal(middle?.text, "Second line rolls right in next.");
  assert.equal(late?.text, "Third line drops the needle.");
  assert.equal(turnTwoPartA?.host, "Leo");
  assert.equal(turnTwoPartA?.text, "Here comes the chorus from");
  assert.equal(turnTwoPartB?.text, "the library shelf.");
  assert.equal(getActiveSingleLineCaption(turns, -1, 0, 12, 42), null);
});

