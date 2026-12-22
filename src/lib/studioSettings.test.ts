import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_STUDIO_SETTINGS,
  sanitizeShelfFinish,
  sanitizeShowFormat,
  sanitizeShowcaseMood,
  sanitizeStudioSettings,
} from "./studioSettings.ts";

test("sanitizeStudioSettings stays within Firestore settings map size limit (<= 32 keys)", () => {
  const full = sanitizeStudioSettings({
    ...DEFAULT_STUDIO_SETTINGS,
    unlimitedCustomCrates: true,
    showcaseMood: "vinyl-gold",
    showcaseDeskClock: false,
    showFormat: "crate-diggers",
    shelfFinish: "slate",
  });
  const keyCount = Object.keys(full).length;
  assert.ok(
    keyCount <= 32,
    `Expected <= 32 StudioSettings keys for firestore.rules compatibility, got ${keyCount}`,
  );
  assert.equal(full.showcaseMood, "vinyl-gold");
  assert.equal(full.showcaseDeskClock, false);
  assert.equal(full.showFormat, "crate-diggers");
  assert.equal(full.shelfFinish, "slate");
});

test("sanitize helpers fall back safely on unknown values", () => {
  assert.equal(sanitizeShowcaseMood("unknown"), "album");
  assert.equal(sanitizeShowcaseMood("listening-bar"), "listening-bar");
  assert.equal(sanitizeShowFormat("invalid"), "hangout");
  assert.equal(sanitizeShowFormat("midnight-lounge"), "midnight-lounge");
  assert.equal(sanitizeShelfFinish("pine"), "walnut");
  assert.equal(sanitizeShelfFinish("oak"), "oak");

  const upgradedLegacy = sanitizeStudioSettings({
    stationName: "Late Desk FM",
    deckMode: "vinyl",
  });
  assert.equal(upgradedLegacy.showcaseMood, "album");
  assert.equal(upgradedLegacy.showcaseDeskClock, true);
  assert.equal(upgradedLegacy.showFormat, "hangout");
  assert.equal(upgradedLegacy.shelfFinish, "walnut");
});
