import assert from "node:assert/strict";
import test from "node:test";
import {
  computeLoadingProgress,
  getLoadingStageSummary,
  getNextQuoteIndex,
  INSPIRATIONAL_QUOTES,
  pickRandomQuoteIndex,
  preloadImageUrl,
  updateLoadingTask,
  type LoadingTaskItem,
} from "./loadingScreen";

test("INSPIRATIONAL_QUOTES provides rich grounded student quotes", () => {
  assert.ok(INSPIRATIONAL_QUOTES.length >= 12);
  for (const quote of INSPIRATIONAL_QUOTES) {
    assert.ok(quote.text.trim().length >= 12);
    assert.ok(!quote.text.includes("undefined"));
  }
});

test("pickRandomQuoteIndex and getNextQuoteIndex stay strictly within bounds", () => {
  assert.equal(pickRandomQuoteIndex(() => 0, 10), 0);
  assert.equal(pickRandomQuoteIndex(() => 0.9999, 10), 9);
  assert.equal(pickRandomQuoteIndex(() => -0.5, 10), 0);
  assert.equal(getNextQuoteIndex(0, 5), 1);
  assert.equal(getNextQuoteIndex(4, 5), 0);
  assert.equal(getNextQuoteIndex(-1, 5), 0);
});

test("computeLoadingProgress never hits 100 until every task is done", () => {
  const initial: LoadingTaskItem[] = [
    { id: "session", label: "Loading profile", status: "pending", weight: 2 },
    { id: "art", label: "Loading album art", status: "pending", weight: 1 },
    { id: "hosts", label: "Voicing hosts", status: "pending", weight: 2 },
  ];
  assert.equal(computeLoadingProgress([]), 0);
  assert.equal(computeLoadingProgress(initial), 0);

  const step1 = updateLoadingTask(initial, "session", "active");
  assert.ok(computeLoadingProgress(step1) > 0 && computeLoadingProgress(step1) < 35);

  const step2 = updateLoadingTask(
    updateLoadingTask(step1, "session", "done"),
    "art",
    "done",
  );
  const partialDone = updateLoadingTask(step2, "hosts", "active", "Warming mics");
  const partialPercent = computeLoadingProgress(partialDone);
  assert.ok(partialPercent > 60 && partialPercent <= 99);

  // Even overwhelmingly weighted done tasks cannot report 100 while one tiny task is active
  const ninetyNineCheck: LoadingTaskItem[] = [
    { id: "big", label: "Big", status: "done", weight: 100 },
    { id: "tiny", label: "Tiny", status: "active", weight: 0.1 },
  ];
  assert.equal(computeLoadingProgress(ninetyNineCheck), 99);

  const allDone = updateLoadingTask(partialDone, "hosts", "done");
  assert.equal(computeLoadingProgress(allDone), 100);
});

test("getLoadingStageSummary exposes active label, counts, and completion state", () => {
  const tasks: LoadingTaskItem[] = [
    { id: "a", label: "Profile", status: "done" },
    { id: "b", label: "Vinyl pressings", status: "active", detail: "Checking Discogs variants" },
    { id: "c", label: "Host intro", status: "pending" },
  ];

  const mid = getLoadingStageSummary(tasks);
  assert.equal(mid.completedCount, 1);
  assert.equal(mid.totalCount, 3);
  assert.equal(mid.allDone, false);
  assert.equal(mid.activeLabel, "Checking Discogs variants");
  assert.ok(mid.percent > 33 && mid.percent < 67);

  const done = getLoadingStageSummary(
    updateLoadingTask(updateLoadingTask(tasks, "b", "done"), "c", "done"),
  );
  assert.equal(done.completedCount, 3);
  assert.equal(done.allDone, true);
  assert.equal(done.percent, 100);
  assert.equal(done.activeLabel, null);
});

test("preloadImageUrl returns false safely in non-browser Node environment", async () => {
  assert.equal(await preloadImageUrl(null), false);
  assert.equal(await preloadImageUrl("https://example.com/cover.jpg", 250), false);
});
