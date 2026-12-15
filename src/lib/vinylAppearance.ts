import type { AlbumPalette } from "./albumPalette";
import type {
  DiscArtMetadata,
  VinylColorMode,
  VinylFinishType,
  VinylPatternType,
  VinylSplatterStyle,
} from "../types";

export type ResolvedVinylKind =
  | "liquid"
  | "splatter"
  | "color"
  | "cover"
  | "black";

export interface ResolvedVinylAppearance {
  pressingKind: ResolvedVinylKind;
  patternType: VinylPatternType;
  finish: VinylFinishType;
  baseColor: string;
  secondaryColor: string | null;
  colors: string[];
  splatterColors: string[];
  splatterStyle: VinylSplatterStyle;
  label: string;
  isLight: boolean;
  isTranslucent: boolean;
  translucentAlpha: number;
  pressingPhotoUrl?: string | null;
  pictureDiscUrl?: string | null;
  seedKey: number;
}

export const RAINBOW_SPLATTER_HEXES = [
  "#EC4899",
  "#38BDF8",
  "#FBBF24",
  "#34D399",
  "#8B5CF6",
  "#FB7185",
];

export function isLightHexColor(hex: string): boolean {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return false;
  const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
  return luminance >= 165;
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "").trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (![r, g, b].some(Number.isNaN)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (![r, g, b].some(Number.isNaN)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  return `rgba(218, 236, 252, ${alpha})`;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createSeededRng(seed: number): () => number {
  let s = seed || 1337;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function looksTranslucentHexOrLabel(
  hex: string | null | undefined,
  label: string | null | undefined,
  explicit?: boolean,
): boolean {
  if (explicit === true) return true;
  const upper = (hex || "").toUpperCase();
  if (
    upper === "#CFE2F4" ||
    upper === "#C9DDF2" ||
    upper === "#DCE9F7" ||
    upper === "#E5ECF6" ||
    upper === "#9CE2CB" ||
    upper === "#86EFAC"
  ) {
    return true;
  }
  if (
    label &&
    /\b(clear|transparent|translucent|crystal|frosted|coke bottle|milky|see[- ]?through|smoky|smoke|smoked|ice|liquid|glacial)\b/i.test(
      label,
    )
  ) {
    return true;
  }
  return false;
}

function resolveFinish(
  explicitFinish: VinylFinishType | null | undefined,
  label: string | null | undefined,
  hex: string | null | undefined,
  isTranslucent: boolean,
): VinylFinishType {
  if (explicitFinish) return explicitFinish;
  const text = label || "";
  if (/\b(glitter|metallic|shimmer|sparkle|iridescent|pearl)\b/i.test(text)) {
    return "metallic";
  }
  if (/\b(frosted|matte|satin)\b/i.test(text)) {
    return "frosted";
  }
  if (/\b(milky|cloudy)\b/i.test(text)) {
    return "milky";
  }
  if (/\b(smok[ey]d?|haze)\b/i.test(text)) {
    return "smoke";
  }
  if (/\b(ultra\s*clear|crystal\s*clear)\b/i.test(text) || hex?.toUpperCase() === "#CFE2F4") {
    return "clear";
  }
  return isTranslucent ? "translucent" : "opaque";
}

function resolvePattern(
  explicitPattern: VinylPatternType | null | undefined,
  pressingType: "liquid" | "splatter" | "color" | null | undefined,
  label: string | null | undefined,
): VinylPatternType {
  if (explicitPattern) return explicitPattern;
  if (pressingType === "liquid") return "liquid";
  if (pressingType === "splatter") return "splatter";
  const text = label || "";
  if (/\b(pinwheel|quad(?:rant)?|pie\s*slice)\b/i.test(text)) return "pinwheel";
  if (/\b(half[-\s]*(?:and|&|\/)[-\s]*half|bi-?colou?r|tri-?colou?r|split|a-?side\s*\/?\s*b-?side)\b/i.test(text)) {
    return "split";
  }
  if (/\b(colou?r[-\s]*in[-\s]*colou?r|moon\s*phase|eclipse|blob)\b/i.test(text)) {
    return "color-in-color";
  }
  if (/\b(swirl|cornetto|tie[-\s]*dye|spiral|wave)\b/i.test(text)) return "swirl";
  if (/\b(marbl|galaxy|nebula|smok[ey]d?|wisps?|haze|tortoiseshell|ash)\b/i.test(text)) {
    return "marble";
  }
  return "solid";
}

function resolveTranslucentAlpha(
  finish: VinylFinishType,
  baseHex: string,
  isTranslucent: boolean,
): number {
  if (!isTranslucent) return 1;
  const upper = baseHex.toUpperCase();
  if (finish === "clear" || upper === "#CFE2F4" || upper === "#DCE9F7") return 0.42;
  if (finish === "frosted" || finish === "milky") return 0.72;
  if (finish === "smoke") return 0.62;
  return 0.58;
}

function resolveSplatterPalette(
  secondaryHex: string | null | undefined,
  splatterColors: string[] | null | undefined,
  fallbackHex: string,
): string[] {
  if (Array.isArray(splatterColors) && splatterColors.length > 0) {
    return splatterColors.slice(0, 6);
  }
  if (secondaryHex === "rainbow") {
    return RAINBOW_SPLATTER_HEXES;
  }
  if (secondaryHex) {
    return [secondaryHex];
  }
  return [fallbackHex];
}

function resolveColorList(
  baseHex: string,
  secondaryHex: string | null | undefined,
  explicitColors: string[] | null | undefined,
  patternType: VinylPatternType,
  label: string,
): string[] {
  if (Array.isArray(explicitColors) && explicitColors.length > 0) {
    return explicitColors.slice(0, 6);
  }
  if (secondaryHex && secondaryHex !== "rainbow") {
    return [baseHex, secondaryHex];
  }
  if (patternType === "marble" && /\bsmok/i.test(label) && baseHex !== "#181422") {
    return [baseHex, "#181422"];
  }
  if ((patternType === "marble" || patternType === "swirl") && baseHex !== "#F8FAFC") {
    return [baseHex, baseHex.toUpperCase() === "#181422" ? "#F1ECE1" : "#F8FAFC"];
  }
  return [baseHex];
}

export function resolveVinylAppearance(
  mode: VinylColorMode,
  discInfo: Partial<DiscArtMetadata> | null | undefined,
  palette: Pick<AlbumPalette, "eqMid" | "progressFrom" | "accent">,
): ResolvedVinylAppearance {
  const coverMatchHex =
    palette.eqMid || palette.progressFrom || palette.accent || "#8B5CF6";
  const makeSeed = (label: string, base: string, sec: string | null) =>
    hashSeed(`${label}|${base}|${sec ?? ""}`);

  if (mode === "black") {
    return {
      pressingKind: "black",
      patternType: "solid",
      finish: "opaque",
      baseColor: "#16121F",
      secondaryColor: null,
      colors: ["#16121F"],
      splatterColors: [],
      splatterStyle: "streaks",
      label: "Classic Black 180g",
      isLight: false,
      isTranslucent: false,
      translucentAlpha: 1,
      seedKey: 101,
    };
  }

  if (mode === "liquid") {
    const sec = discInfo?.vinylSecondaryHex || coverMatchHex || "#38BDF8";
    const label =
      discInfo?.pressingType === "liquid" && discInfo.vinylColorLabel
        ? discInfo.vinylColorLabel
        : "Liquid-Filled Vinyl";
    return {
      pressingKind: "liquid",
      patternType: "liquid",
      finish: "clear",
      baseColor: "#CFE2F4",
      secondaryColor: sec,
      colors: ["#CFE2F4", sec],
      splatterColors: [],
      splatterStyle: "streaks",
      label,
      isLight: true,
      isTranslucent: true,
      translucentAlpha: 0.44,
      pressingPhotoUrl: discInfo?.pressingPhotoUrl ?? null,
      seedKey: makeSeed(label, "#CFE2F4", sec),
    };
  }

  if (mode === "splatter") {
    const manualHasDiscogsSplatter = discInfo?.pressingType === "splatter";
    const base = manualHasDiscogsSplatter
      ? (discInfo?.vinylColorHex || "#E5ECF6").toUpperCase()
      : "#E8EFF8";
    const sec =
      manualHasDiscogsSplatter && discInfo?.vinylSecondaryHex
        ? discInfo.vinylSecondaryHex
        : isLightHexColor(coverMatchHex)
          ? "#EC4899"
          : coverMatchHex;
    const colors = manualHasDiscogsSplatter
      ? resolveSplatterPalette(sec, discInfo?.splatterColors, sec)
      : [sec, palette.accent || "#38BDF8"];
    const label =
      manualHasDiscogsSplatter && discInfo?.vinylColorLabel
        ? discInfo.vinylColorLabel
        : "Splatter Vinyl";
    const isTranslucent = manualHasDiscogsSplatter
      ? looksTranslucentHexOrLabel(base, label, discInfo?.isTranslucent)
      : true;
    const finish = resolveFinish(discInfo?.finish, label, base, isTranslucent);
    const style: VinylSplatterStyle =
      (manualHasDiscogsSplatter && discInfo?.splatterStyle) ||
      (colors.length >= 3 ? "multicolor" : "streaks");
    return {
      pressingKind: "splatter",
      patternType: "splatter",
      finish,
      baseColor: base,
      secondaryColor: sec,
      colors: [base, ...colors],
      splatterColors: colors,
      splatterStyle: style,
      label,
      isLight: isTranslucent || isLightHexColor(base),
      isTranslucent,
      translucentAlpha: resolveTranslucentAlpha(finish, base, isTranslucent),
      pressingPhotoUrl: discInfo?.pressingPhotoUrl ?? null,
      seedKey: makeSeed(label, base, sec),
    };
  }

  if (mode === "album") {
    return {
      pressingKind: "cover",
      patternType: "solid",
      finish: "opaque",
      baseColor: coverMatchHex,
      secondaryColor: null,
      colors: [coverMatchHex],
      splatterColors: [],
      splatterStyle: "streaks",
      label: "Cover-Matched Vinyl",
      isLight: isLightHexColor(coverMatchHex),
      isTranslucent: false,
      translucentAlpha: 1,
      seedKey: 202,
    };
  }
  if (mode === "ruby") {
    return {
      pressingKind: "color",
      patternType: "solid",
      finish: "opaque",
      baseColor: "#9F1239",
      secondaryColor: null,
      colors: ["#9F1239"],
      splatterColors: [],
      splatterStyle: "streaks",
      label: "Ruby Red Vinyl",
      isLight: false,
      isTranslucent: false,
      translucentAlpha: 1,
      seedKey: 203,
    };
  }
  if (mode === "cobalt") {
    return {
      pressingKind: "color",
      patternType: "solid",
      finish: "opaque",
      baseColor: "#1D4ED8",
      secondaryColor: null,
      colors: ["#1D4ED8"],
      splatterColors: [],
      splatterStyle: "streaks",
      label: "Cobalt Blue Vinyl",
      isLight: false,
      isTranslucent: false,
      translucentAlpha: 1,
      seedKey: 204,
    };
  }
  if (mode === "mint") {
    return {
      pressingKind: "color",
      patternType: "solid",
      finish: "opaque",
      baseColor: "#0F766E",
      secondaryColor: null,
      colors: ["#0F766E"],
      splatterColors: [],
      splatterStyle: "streaks",
      label: "Emerald Mint Vinyl",
      isLight: false,
      isTranslucent: false,
      translucentAlpha: 1,
      seedKey: 205,
    };
  }
  if (mode === "amber") {
    return {
      pressingKind: "color",
      patternType: "solid",
      finish: "opaque",
      baseColor: "#B45309",
      secondaryColor: null,
      colors: ["#B45309"],
      splatterColors: [],
      splatterStyle: "streaks",
      label: "Gold Amber Vinyl",
      isLight: false,
      isTranslucent: false,
      translucentAlpha: 1,
      seedKey: 206,
    };
  }
  if (mode === "cream") {
    return {
      pressingKind: "color",
      patternType: "solid",
      finish: "opaque",
      baseColor: "#EAE0CC",
      secondaryColor: null,
      colors: ["#EAE0CC"],
      splatterColors: [],
      splatterStyle: "streaks",
      label: "Bone Cream Vinyl",
      isLight: true,
      isTranslucent: false,
      translucentAlpha: 1,
      seedKey: 207,
    };
  }
  if (mode === "clear") {
    return {
      pressingKind: "color",
      patternType: "solid",
      finish: "clear",
      baseColor: "#CFE2F4",
      secondaryColor: null,
      colors: ["#CFE2F4"],
      splatterColors: [],
      splatterStyle: "streaks",
      label: "Crystal Clear Vinyl",
      isLight: true,
      isTranslucent: true,
      translucentAlpha: 0.42,
      seedKey: 208,
    };
  }

  // "auto" priority: liquid > splatter > patterned/colored Discogs/vault pressing > Classic Black 180g
  if (discInfo?.pressingType === "liquid") {
    const shell = discInfo.vinylColorHex || "#CFE2F4";
    const sec = discInfo.vinylSecondaryHex || "#38BDF8";
    const label = discInfo.vinylColorLabel || "Liquid-Filled Vinyl";
    return {
      pressingKind: "liquid",
      patternType: "liquid",
      finish: discInfo.finish ?? "clear",
      baseColor: shell,
      secondaryColor: sec,
      colors: discInfo.colors?.length ? discInfo.colors : [shell, sec],
      splatterColors: [],
      splatterStyle: "streaks",
      label,
      isLight: true,
      isTranslucent: true,
      translucentAlpha: 0.44,
      pressingPhotoUrl: discInfo.pressingPhotoUrl ?? null,
      seedKey: makeSeed(label, shell, sec),
    };
  }

  if (discInfo?.pressingType === "splatter") {
    const base = (discInfo.vinylColorHex || "#DCE9F7").toUpperCase();
    const label = discInfo.vinylColorLabel || "Splatter Vinyl";
    const sec = discInfo.vinylSecondaryHex || "#EC4899";
    const isTranslucent = looksTranslucentHexOrLabel(
      base,
      label,
      discInfo.isTranslucent,
    );
    const finish = resolveFinish(discInfo.finish, label, base, isTranslucent);
    const colors = resolveSplatterPalette(sec, discInfo.splatterColors, sec);
    const style: VinylSplatterStyle =
      discInfo.splatterStyle ??
      (sec === "rainbow" || colors.length >= 3
        ? "multicolor"
        : isTranslucent && base !== "#CFE2F4" && base !== "#F1ECE1"
          ? "speckled"
          : colors.includes("#181422") || base === "#24F03B"
            ? "starburst"
            : "streaks");

    return {
      pressingKind: "splatter",
      patternType: "splatter",
      finish,
      baseColor: base,
      secondaryColor: sec,
      colors: discInfo.colors?.length ? discInfo.colors : [base, ...colors],
      splatterColors: colors,
      splatterStyle: style,
      label,
      isLight: isTranslucent || isLightHexColor(base),
      isTranslucent,
      translucentAlpha: resolveTranslucentAlpha(finish, base, isTranslucent),
      pressingPhotoUrl: discInfo.pressingPhotoUrl ?? null,
      seedKey: makeSeed(label, base, sec),
    };
  }

  if (discInfo?.vinylColorHex || discInfo?.pictureDiscUrl) {
    const hex = (discInfo.vinylColorHex || "#16121F").toUpperCase();
    const label =
      discInfo.vinylColorLabel ||
      (discInfo.pictureDiscUrl ? "Picture Disc" : "Colored Pressing");
    if (
      !discInfo.pressingType &&
      !discInfo.pictureDiscUrl &&
      (!discInfo.patternType || discInfo.patternType === "solid") &&
      (hex === "#16121F" ||
        hex === "#181422" ||
        /\b(classic black|standard black|180g black)\b/i.test(label))
    ) {
      return {
        pressingKind: "black",
        patternType: "solid",
        finish: "opaque",
        baseColor: "#16121F",
        secondaryColor: null,
        colors: ["#16121F"],
        splatterColors: [],
        splatterStyle: "streaks",
        label: discInfo.vinylColorLabel || "Classic Black 180g",
        isLight: false,
        isTranslucent: false,
        translucentAlpha: 1,
        pressingPhotoUrl: discInfo.pressingPhotoUrl ?? null,
        pictureDiscUrl: null,
        seedKey: 101,
      };
    }
    const isTranslucent = looksTranslucentHexOrLabel(
      hex,
      label,
      discInfo.isTranslucent,
    );
    const finish = resolveFinish(discInfo.finish, label, hex, isTranslucent);
    const patternType = discInfo.pictureDiscUrl
      ? "picture-disc"
      : resolvePattern(discInfo.patternType, discInfo.pressingType, label);
    const colors = resolveColorList(
      hex,
      discInfo.vinylSecondaryHex,
      discInfo.colors,
      patternType,
      label,
    );
    const isLight = isTranslucent || isLightHexColor(hex);
    return {
      pressingKind: "color",
      patternType,
      finish,
      baseColor: hex,
      secondaryColor: discInfo.vinylSecondaryHex ?? colors[1] ?? null,
      colors,
      splatterColors: [],
      splatterStyle: "streaks",
      label,
      isLight,
      isTranslucent,
      translucentAlpha: resolveTranslucentAlpha(finish, hex, isTranslucent),
      pressingPhotoUrl: discInfo.pressingPhotoUrl ?? null,
      pictureDiscUrl: discInfo.pictureDiscUrl ?? null,
      seedKey: makeSeed(label, hex, discInfo.vinylSecondaryHex ?? null),
    };
  }

  // Exact-pressing rule: if no verified colored/special edition was found, spin authentic Classic Black 180g
  return {
    pressingKind: "black",
    patternType: "solid",
    finish: "opaque",
    baseColor: "#16121F",
    secondaryColor: null,
    colors: ["#16121F"],
    splatterColors: [],
    splatterStyle: "streaks",
    label: "Classic Black 180g",
    isLight: false,
    isTranslucent: false,
    translucentAlpha: 1,
    seedKey: 101,
  };
}

export interface SplatterFilament {
  id: string;
  d: string;
  color: string;
  opacity: number;
}

export interface SplatterBlob {
  id: string;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  rotate: number;
  color: string;
  opacity: number;
}

export interface SplatterVisualSet {
  filaments: SplatterFilament[];
  blobs: SplatterBlob[];
  hasCenterStarburstHalo: boolean;
  starburstHaloColor: string;
  secondaryHaloColor: string;
}

export function buildSplatterVisuals(
  colors: string[],
  style: VinylSplatterStyle,
  seedKey: number,
  compact = false,
): SplatterVisualSet {
  const palette = colors.length > 0 ? colors : ["#EC4899"];
  const rng = createSeededRng(seedKey ^ 0x9e3779b9);
  const filaments: SplatterFilament[] = [];
  const blobs: SplatterBlob[] = [];

  const streakCount = compact
    ? style === "starburst"
      ? 24
      : 18
    : style === "starburst"
      ? 52
      : style === "multicolor"
        ? 44
        : style === "speckled"
          ? 28
          : 38;

  for (let i = 0; i < streakCount; i++) {
    const baseAngle = (360 / streakCount) * i;
    const jitter = (rng() - 0.5) * (360 / streakCount) * 0.96;
    const angle = baseAngle + jitter;
    const rad = (angle * Math.PI) / 180;

    const color = palette[i % palette.length];
    const isDenseBurst = style === "starburst";
    const isSpeckled = style === "speckled";

    const startR = isDenseBurst
      ? 21 + rng() * 15
      : isSpeckled
        ? 30 + rng() * 24
        : 24 + rng() * 18;
    const lengthFactor = isDenseBurst
      ? 0.44 + rng() * 0.55
      : isSpeckled
        ? 0.2 + rng() * 0.48
        : 0.34 + rng() * 0.64;
    const endR = Math.min(98.5, startR + (97 - startR) * lengthFactor);

    const halfWidthDeg = isDenseBurst
      ? 2.0 + rng() * 5.8
      : isSpeckled
        ? 1.1 + rng() * 2.8
        : 1.5 + rng() * 4.4;
    const curveTwist = (rng() - 0.5) * 6.5;

    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const a1 = toRad(angle - halfWidthDeg);
    const a2 = toRad(angle + halfWidthDeg);
    const mid1R = startR + (endR - startR) * (0.32 + rng() * 0.16);
    const mid2R = startR + (endR - startR) * (0.68 + rng() * 0.14);
    const am1 = toRad(angle - halfWidthDeg * (0.24 + rng() * 0.28) + curveTwist * 0.5);
    const am2 = toRad(angle + halfWidthDeg * (0.24 + rng() * 0.28) + curveTwist * 0.5);
    const atip = toRad(angle + curveTwist);

    const p1x = (100 + Math.cos(a1) * startR).toFixed(2);
    const p1y = (100 + Math.sin(a1) * startR).toFixed(2);
    const m1x = (100 + Math.cos(am1) * mid1R).toFixed(2);
    const m1y = (100 + Math.sin(am1) * mid1R).toFixed(2);
    const tipX = (100 + Math.cos(atip) * endR).toFixed(2);
    const tipY = (100 + Math.sin(atip) * endR).toFixed(2);
    const m2x = (100 + Math.cos(am2) * mid2R).toFixed(2);
    const m2y = (100 + Math.sin(am2) * mid2R).toFixed(2);
    const p2x = (100 + Math.cos(a2) * startR).toFixed(2);
    const p2y = (100 + Math.sin(a2) * startR).toFixed(2);

    const d = `M ${p1x} ${p1y} Q ${m1x} ${m1y} ${tipX} ${tipY} Q ${m2x} ${m2y} ${p2x} ${p2y} Z`;
    const opacity = isSpeckled
      ? 0.52 + rng() * 0.36
      : isDenseBurst
        ? 0.68 + rng() * 0.28
        : 0.64 + rng() * 0.32;

    filaments.push({
      id: `f-${i}`,
      d,
      color,
      opacity,
    });

    if (rng() > 0.18 || isSpeckled) {
      const dropRDist = Math.min(96.5, endR * (0.85 + rng() * 0.16) + 2);
      const dropAng = rad + (rng() - 0.5) * 0.16;
      const rx = (isSpeckled ? 2.1 : 1.5) + rng() * (isSpeckled ? 4.2 : 3.2);
      const ry = rx * (0.58 + rng() * 0.72);
      blobs.push({
        id: `b-${i}`,
        cx: Number((100 + Math.cos(dropAng) * dropRDist).toFixed(2)),
        cy: Number((100 + Math.sin(dropAng) * dropRDist).toFixed(2)),
        rx: Number(rx.toFixed(2)),
        ry: Number(ry.toFixed(2)),
        rotate: Math.round(angle),
        color,
        opacity: isSpeckled ? 0.72 + rng() * 0.24 : 0.78 + rng() * 0.2,
      });
    }
  }

  // Signature center edge fleck clouds and outer rim droplets
  const extraSpecks = compact
    ? style === "speckled"
      ? 22
      : 12
    : style === "speckled"
      ? 68
      : 36;

  for (let j = 0; j < extraSpecks; j++) {
    const angDeg = rng() * 360;
    const rad = (angDeg * Math.PI) / 180;
    const dist = style === "speckled" ? 36 + rng() * 58 : 42 + rng() * 54;
    const color = palette[j % palette.length];
    const rx = style === "speckled" ? 1.4 + rng() * 4.8 : 1.0 + rng() * 2.6;
    const ry = rx * (0.52 + rng() * 0.68);
    blobs.push({
      id: `sp-${j}`,
      cx: Number((100 + Math.cos(rad) * dist).toFixed(2)),
      cy: Number((100 + Math.sin(rad) * dist).toFixed(2)),
      rx: Number(rx.toFixed(2)),
      ry: Number(ry.toFixed(2)),
      rotate: Math.round(angDeg),
      color,
      opacity: style === "speckled" ? 0.45 + rng() * 0.48 : 0.62 + rng() * 0.34,
    });
  }

  return {
    filaments,
    blobs,
    hasCenterStarburstHalo: style === "starburst" || style === "multicolor",
    starburstHaloColor: palette[0],
    secondaryHaloColor: palette[1] ?? palette[0],
  };
}
