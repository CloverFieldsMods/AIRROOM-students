import assert from "node:assert/strict";
import test from "node:test";
import {
  BETA_BEA_COLLECTION_ID,
  BETA_BEA_COVER_URL,
  BETA_BEA_ORIGINAL_ALBUM_ID,
  BETA_BEA_TITLE,
  DEFAULT_BETA_VINYL_DRAFT,
  buildBetaCustomAlbum,
  buildCanonicalBeaOffer,
  buildCustomPressingSpec,
  findExistingBeaAlbum,
  isBetaCustomAlbum,
  mergeBetaCustomPressingIntoAlbum,
  parseBetaVinylPromoCode,
} from "./betaCustomVinyl";
import {
  CLASSIC_BLACK_PRESSING,
  buildCustomPressingVariantsForAlbum,
  resolveTrackPressingAccess,
  sanitizePictureDiscUrl,
} from "./recordStore";

test("parseBetaVinylPromoCode recognizes BE(T)A_TESTER and BE(T)A_TESTER_DEV", () => {
  assert.equal(parseBetaVinylPromoCode("BE(T)A_TESTER"), "single");
  assert.equal(parseBetaVinylPromoCode("  be(t)a_tester "), "single");
  assert.equal(parseBetaVinylPromoCode("BE(T)A_TESTER_DEV"), "dev");
  assert.equal(parseBetaVinylPromoCode("be(t)a_tester_dev"), "dev");
  assert.equal(parseBetaVinylPromoCode("DBti-3530"), null);
  assert.equal(parseBetaVinylPromoCode("RANDOM_CODE"), null);
});

test("buildCustomPressingSpec formats splatter, liquid, and picture-disc pressings safely", () => {
  const splatterSpec = buildCustomPressingSpec({
    ...DEFAULT_BETA_VINYL_DRAFT,
    patternType: "splatter",
    finish: "clear",
    primaryHex: "#CFE2F4",
    splatterColors: ["#EC4899", "#38BDF8"],
    splatterStyle: "starburst",
    editionLabel: "  Frost Starburst Test  ",
  });
  assert.equal(splatterSpec.pressingType, "splatter");
  assert.equal(splatterSpec.patternType, "splatter");
  assert.equal(splatterSpec.finish, "clear");
  assert.equal(splatterSpec.isTranslucent, true);
  assert.equal(splatterSpec.editionLabel, "Frost Starburst Test");
  assert.deepEqual(splatterSpec.splatterColors, ["#EC4899", "#38BDF8"]);

  const liquidSpec = buildCustomPressingSpec({
    ...DEFAULT_BETA_VINYL_DRAFT,
    patternType: "liquid",
    finish: "opaque",
    primaryHex: "#38BDF8",
    secondaryHex: "#7C3AED",
    editionLabel: "",
  });
  assert.equal(liquidSpec.pressingType, "liquid");
  assert.equal(liquidSpec.finish, "clear");
  assert.equal(liquidSpec.isTranslucent, true);
  assert.ok(liquidSpec.editionLabel.length > 0);

  const validPngUrl = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==";
  const pictureSpec = buildCustomPressingSpec({
    ...DEFAULT_BETA_VINYL_DRAFT,
    patternType: "picture-disc",
    finish: "opaque",
    primaryHex: "#16121F",
    editionLabel: "Custom Photo Disc",
    pictureDiscUrl: validPngUrl,
  });
  assert.equal(pictureSpec.patternType, "picture-disc");
  assert.equal(pictureSpec.pictureDiscUrl, validPngUrl);

  assert.equal(
    sanitizePictureDiscUrl("data:image/svg+xml;base64,PHN2Zz4="),
    null,
  );
  assert.equal(
    sanitizePictureDiscUrl("data:image/png;base64," + "A".repeat(50_000)),
    null,
  );
});

test("buildBetaCustomAlbum and mergeBetaCustomPressingIntoAlbum attach variants onto the single original album", () => {
  const offer = buildCanonicalBeaOffer();
  const validPhoto = "data:image/webp;base64,UklGRh4AAABXRUJQVlA4";

  const baseOwnedAlbum = {
    ...buildBetaCustomAlbum({
      uid: "user-1",
      mode: "single",
      offer,
      pressing: { ...CLASSIC_BLACK_PRESSING },
      shelfOrder: 0,
      albumId: BETA_BEA_ORIGINAL_ALBUM_ID,
    }),
    source: "daily-pick" as const,
    customPressings: undefined,
  };

  assert.equal(findExistingBeaAlbum([baseOwnedAlbum])?.id, BETA_BEA_ORIGINAL_ALBUM_ID);

  const devPressingA = buildCustomPressingSpec({
    ...DEFAULT_BETA_VINYL_DRAFT,
    patternType: "marble",
    primaryHex: "#1D4ED8",
    secondaryHex: "#38BDF8",
    editionLabel: "Cobalt Marble Variant",
  });
  const devPressingB = buildCustomPressingSpec({
    ...DEFAULT_BETA_VINYL_DRAFT,
    patternType: "picture-disc",
    finish: "opaque",
    primaryHex: "#16121F",
    editionLabel: "Photo Picture Disc",
    pictureDiscUrl: validPhoto,
  });

  const afterFirst = mergeBetaCustomPressingIntoAlbum({
    existingAlbum: baseOwnedAlbum,
    offer,
    pressing: devPressingA,
  });
  assert.equal(afterFirst.id, BETA_BEA_ORIGINAL_ALBUM_ID);
  assert.equal(afterFirst.collectionId, BETA_BEA_COLLECTION_ID);
  assert.equal(afterFirst.title, BETA_BEA_TITLE);
  assert.equal(afterFirst.art, BETA_BEA_COVER_URL);
  assert.equal(afterFirst.source, "daily-pick");
  assert.equal(afterFirst.customPressings?.length, 1);
  assert.equal(isBetaCustomAlbum(afterFirst), true);

  const afterSecond = mergeBetaCustomPressingIntoAlbum({
    existingAlbum: afterFirst,
    offer,
    pressing: devPressingB,
  });
  assert.equal(afterSecond.id, BETA_BEA_ORIGINAL_ALBUM_ID);
  assert.equal(afterSecond.customPressings?.length, 2);
  assert.equal(afterSecond.pressing.editionLabel, "Photo Picture Disc");
  assert.equal(afterSecond.pressing.pictureDiscUrl, validPhoto);
});

test("resolveTrackPressingAccess keeps Discogs pressings alongside custom variants and respects active picture disc", () => {
  const offer = buildCanonicalBeaOffer();
  const track = offer.tracks[0];
  const validPhoto = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==";

  const pressingA = buildCustomPressingSpec({
    ...DEFAULT_BETA_VINYL_DRAFT,
    primaryHex: "#1D4ED8",
    editionLabel: "Cobalt Variant",
  });
  const pressingB = buildCustomPressingSpec({
    ...DEFAULT_BETA_VINYL_DRAFT,
    patternType: "picture-disc",
    finish: "opaque",
    primaryHex: "#16121F",
    editionLabel: "Polaroid Picture Disc",
    pictureDiscUrl: validPhoto,
  });

  const initialAlbum = buildBetaCustomAlbum({
    uid: "user-1",
    mode: "dev",
    offer,
    pressing: pressingA,
    shelfOrder: 0,
  });
  const updatedAlbum = mergeBetaCustomPressingIntoAlbum({
    existingAlbum: initialAlbum,
    offer,
    pressing: pressingB,
  });

  const customVariants = buildCustomPressingVariantsForAlbum(
    updatedAlbum,
    updatedAlbum.art,
  );
  assert.equal(customVariants.length, 2);

  const discogsStub = {
    discArtUrl: null,
    vinylColorHex: "#E11D48",
    vinylColorLabel: "Official Pink LP",
    pressingType: "color" as const,
    pressingFormat: '12" Vinyl LP',
    source: "discogs" as const,
  };

  const resolved = resolveTrackPressingAccess(
    track,
    [updatedAlbum],
    discogsStub,
    updatedAlbum.id,
  );

  assert.equal(resolved.matchedAlbum?.id, updatedAlbum.id);
  assert.equal(resolved.effectiveDiscInfo?.vinylColorLabel, "Polaroid Picture Disc");
  assert.equal(resolved.effectiveDiscInfo?.patternType, "picture-disc");
  assert.equal(resolved.effectiveDiscInfo?.pictureDiscUrl, validPhoto);

  // Official Discogs pressing remains selectable alongside both custom variants
  const allLabels = resolved.fiveTierData.all.map((v) => v.label);
  assert.ok(allLabels.includes("Official Pink LP"));
  assert.ok(allLabels.includes("Cobalt Variant"));
  assert.ok(allLabels.includes("Polaroid Picture Disc"));
});
