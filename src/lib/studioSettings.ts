import { DEFAULT_AMBIENT_PALETTE, type AlbumPalette } from "./albumPalette.ts";
import { readMigratedBrowserStorage } from "./storageMigration.ts";
import type {
  BanterLength,
  EqualizerStyle,
  HostFormat,
  PlayerDeckMode,
  StudioSettings,
  StudioThemePreset,
  VinylColorMode,
} from "../types";

export const LEGACY_STUDIO_SETTINGS_STORAGE_KEY = "pop-studio-settings-v1";
export const STUDIO_SETTINGS_STORAGE_KEY = "airroom-settings-v1";

export const DEFAULT_STUDIO_SETTINGS: StudioSettings = {
  stationName: "",
  stationFrequency: "98.4 FM",
  stationTagline: "Late Night Vinyl & Stories",
  deckMode: "vinyl",
  vinylColorMode: "auto",
  themePreset: "auto",
  customAccent: null,
  eqStyle: "bars",
  hostFormat: "duo",
  banterLength: "balanced",
  customVibePrompt: "",
  fadeSeconds: 2.8,
  musicVolume: 1.0,
  voiceVolume: 1.0,
  sfxIntroEnabled: true,
  sfxChimeEnabled: true,
  sfxNeedleEnabled: true,
  sfxAirhornEnabled: true,
  sfxScratchEnabled: true,
  sfxSweepEnabled: true,
  youtubeFullSongs: true,
  localWeatherInBreaks: true,
  headphoneSafetyEnabled: true,
  studyCheckInsInBreaks: true,
};

export const VINYL_COLOR_OPTIONS: Array<{
  id: VinylColorMode;
  label: string;
  swatch: string;
}> = [
  { id: "auto", label: "Auto (Special > Color > Cover)", swatch: "linear-gradient(135deg,#38BDF8 0%,#EC4899 48%,#F59E0B 100%)" },
  { id: "liquid", label: "Liquid-Filled", swatch: "radial-gradient(circle at 35% 35%,#E0F2FE 0%,#38BDF8 55%,#0284C7 100%)" },
  { id: "splatter", label: "Splatter Vinyl", swatch: "radial-gradient(circle,#DB2777 18%,#E2E8F0 20%,#E2E8F0 60%,#38BDF8 100%)" },
  { id: "album", label: "Cover-Matched", swatch: "linear-gradient(135deg,#FFC59E,#C4B5FD,#7CDAC0)" },
  { id: "black", label: "Classic Black", swatch: "#17131F" },
  { id: "ruby", label: "Ruby Red", swatch: "#9F1239" },
  { id: "cobalt", label: "Cobalt Blue", swatch: "#1D4ED8" },
  { id: "mint", label: "Emerald Mint", swatch: "#0F766E" },
  { id: "amber", label: "Gold Amber", swatch: "#B45309" },
  { id: "cream", label: "Bone Cream", swatch: "#EDE2CE" },
  { id: "clear", label: "Crystal Clear", swatch: "#DCE9F7" },
];

export interface StudioThemeOption {
  id: StudioThemePreset;
  label: string;
  description: string;
  swatches: [string, string, string];
  palette: AlbumPalette | null;
}

export const STUDIO_THEME_OPTIONS: StudioThemeOption[] = [
  {
    id: "auto",
    label: "Auto (Album)",
    description: "Warm desk paper adapting to cover tones",
    swatches: ["#2E6F5E", "#4E8B7A", "#C6822E"],
    palette: null,
  },
  {
    id: "pastel-glass",
    label: "Warm Campus Desk",
    description: "Warm linen paper, sage actions, espresso ink",
    swatches: ["#F6F3EC", "#EFECE3", "#2E6F5E"],
    palette: DEFAULT_AMBIENT_PALETTE,
  },
  {
    id: "midnight-booth",
    label: "Midnight Desk",
    description: "Low-glare dark mode for late-night study",
    swatches: ["#A998FA", "#64D2FF", "#1C1C20"],
    palette: {
      isDarkAmbient: true,
      canvas: "#0E0E11",
      cloud1: "rgba(169, 152, 250, 0.16)",
      cloud2: "rgba(100, 210, 255, 0.12)",
      cloud3: "rgba(248, 168, 245, 0.12)",
      ink: "#F5F5F7",
      muted: "#98989F",
      accent: "#A998FA",
      accentHover: "#BEB0FC",
      accentBorder: "rgba(255, 255, 255, 0.16)",
      accentInk: "#111318",
      accent2: "#2C2C32",
      accent2Border: "rgba(255, 255, 255, 0.12)",
      accent2Ink: "#F5F5F7",
      border: "rgba(255, 255, 255, 0.12)",
      glow: "rgba(169, 152, 250, 0.34)",
      shadow: "rgba(0, 0, 0, 0.52)",
      eqLow: "#A998FA",
      eqMid: "#78B7FA",
      eqHigh: "#F8A8F5",
      eqPeak: "#FFFFFF",
      progressFrom: "#A998FA",
      progressVia: "#78B7FA",
      progressTo: "#F8A8F5",
      swatches: ["#A998FA", "#64D2FF", "#1C1C20"],
    },
  },
  {
    id: "warm-analog",
    label: "Library Daylight",
    description: "Sunlit cream paper with warm amber",
    swatches: ["#C6822E", "#F9F4EA", "#2E6F5E"],
    palette: {
      isDarkAmbient: false,
      canvas: "#F9F4EA",
      cloud1: "rgba(255, 201, 110, 0.14)",
      cloud2: "rgba(46, 111, 94, 0.06)",
      cloud3: "rgba(174, 212, 252, 0.08)",
      ink: "#1B1E1B",
      muted: "#6B655E",
      accent: "#2E6F5E",
      accentHover: "#23584A",
      accentBorder: "rgba(27, 30, 27, 0.1)",
      accentInk: "#FCFBF8",
      accent2: "#F6EBD8",
      accent2Border: "rgba(27, 30, 27, 0.08)",
      accent2Ink: "#1B1E1B",
      border: "#E6DEC8",
      glow: "rgba(198, 130, 46, 0.24)",
      shadow: "rgba(40, 30, 20, 0.07)",
      eqLow: "#C6822E",
      eqMid: "#2E6F5E",
      eqHigh: "#D97706",
      eqPeak: "#FCFBF8",
      progressFrom: "#C6822E",
      progressVia: "#2E6F5E",
      progressTo: "#D97706",
      swatches: ["#C6822E", "#F9F4EA", "#2E6F5E"],
    },
  },
  {
    id: "mint-studio",
    label: "Sage & Sky",
    description: "Cool focus sky and sage reading tones",
    swatches: ["#AED4FC", "#2E6F5E", "#1B1E1B"],
    palette: {
      isDarkAmbient: false,
      canvas: "#EDF4F8",
      cloud1: "rgba(174, 212, 252, 0.18)",
      cloud2: "rgba(46, 111, 94, 0.1)",
      cloud3: "rgba(183, 168, 250, 0.08)",
      ink: "#151922",
      muted: "#5D6675",
      accent: "#2E6F5E",
      accentHover: "#23584A",
      accentBorder: "rgba(21, 25, 34, 0.1)",
      accentInk: "#FCFBF8",
      accent2: "#E1EEFC",
      accent2Border: "rgba(21, 25, 34, 0.08)",
      accent2Ink: "#151922",
      border: "#D5E3EE",
      glow: "rgba(46, 111, 94, 0.2)",
      shadow: "rgba(15, 25, 45, 0.07)",
      eqLow: "#2E6F5E",
      eqMid: "#2563EB",
      eqHigh: "#0D9488",
      eqPeak: "#FFFFFF",
      progressFrom: "#2E6F5E",
      progressVia: "#2563EB",
      progressTo: "#0D9488",
      swatches: ["#AED4FC", "#2E6F5E", "#1B1E1B"],
    },
  },
];

export const CUSTOM_ACCENT_SWATCHES: Array<{
  label: string;
  hex: string;
  hover: string;
  ink: string;
}> = [
  { label: "Campus Sage", hex: "#2E6F5E", hover: "#23584A", ink: "#FCFBF8" },
  { label: "Academic Slate", hex: "#25304A", hover: "#1A2338", ink: "#FFFFFF" },
  { label: "Indigo", hex: "#4F46E5", hover: "#4338CA", ink: "#FFFFFF" },
  { label: "Cobalt", hex: "#2563EB", hover: "#1D4ED8", ink: "#FFFFFF" },
  { label: "Amber", hex: "#C6822E", hover: "#A86B21", ink: "#FCFBF8" },
  { label: "Rose", hex: "#E11D48", hover: "#BE123C", ink: "#FFFFFF" },
];

export function resolveStudioPalette(
  albumPalette: AlbumPalette,
  themePreset: StudioThemePreset,
  customAccent: string | null,
): AlbumPalette {
  const preset = STUDIO_THEME_OPTIONS.find((item) => item.id === themePreset);
  const base = preset?.palette ?? albumPalette;
  if (!customAccent) return base;

  const swatch = CUSTOM_ACCENT_SWATCHES.find(
    (s) => s.hex.toLowerCase() === customAccent.toLowerCase(),
  );

  return {
    ...base,
    accent: swatch?.hex ?? customAccent,
    accentHover: swatch?.hover ?? customAccent,
    accentInk: swatch?.ink ?? base.accentInk,
    progressFrom: swatch?.hex ?? customAccent,
    progressVia: swatch?.hex ?? customAccent,
    progressTo: swatch?.hover ?? customAccent,
  };
}

const VALID_DECK_MODES = new Set<PlayerDeckMode>([
  "vinyl",
  "cassette",
  "cd",
]);
const VALID_VINYL_COLORS = new Set<VinylColorMode>([
  "auto",
  "black",
  "album",
  "liquid",
  "splatter",
  "ruby",
  "cobalt",
  "mint",
  "amber",
  "cream",
  "clear",
]);
const VALID_THEME_PRESETS = new Set<StudioThemePreset>([
  "auto",
  "pastel-glass",
  "midnight-booth",
  "warm-analog",
  "mint-studio",
]);
const VALID_EQ_STYLES = new Set<EqualizerStyle>(["bars", "mirrored", "minimal"]);
const VALID_HOST_FORMATS = new Set<HostFormat>(["duo", "solo"]);
const VALID_BANTER_LENGTHS = new Set<BanterLength>([
  "short",
  "balanced",
  "deep",
]);

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

export function sanitizeStudioSettings(raw: unknown): StudioSettings {
  const input = (raw && typeof raw === "object" ? raw : {}) as Partial<StudioSettings>;

  const stationName =
    typeof input.stationName === "string"
      ? input.stationName.replace(/[\r\n]/g, " ").trim().slice(0, 48)
      : DEFAULT_STUDIO_SETTINGS.stationName;

  const stationFrequency =
    typeof input.stationFrequency === "string"
      ? input.stationFrequency.replace(/[\r\n]/g, " ").trim().slice(0, 16)
      : DEFAULT_STUDIO_SETTINGS.stationFrequency;

  const stationTagline =
    typeof input.stationTagline === "string"
      ? input.stationTagline.replace(/[\r\n]/g, " ").trim().slice(0, 64)
      : DEFAULT_STUDIO_SETTINGS.stationTagline;

  const customVibePrompt =
    typeof input.customVibePrompt === "string"
      ? input.customVibePrompt.replace(/[\r\n]/g, " ").trim().slice(0, 160)
      : DEFAULT_STUDIO_SETTINGS.customVibePrompt;

  const customAccent =
    typeof input.customAccent === "string" && /^#[0-9a-fA-F]{6}$/.test(input.customAccent)
      ? input.customAccent
      : null;

  return {
    stationName,
    stationFrequency: stationFrequency || DEFAULT_STUDIO_SETTINGS.stationFrequency,
    stationTagline,
    deckMode: VALID_DECK_MODES.has(input.deckMode as PlayerDeckMode)
      ? (input.deckMode as PlayerDeckMode)
      : DEFAULT_STUDIO_SETTINGS.deckMode,
    vinylColorMode: VALID_VINYL_COLORS.has(input.vinylColorMode as VinylColorMode)
      ? (input.vinylColorMode as VinylColorMode)
      : DEFAULT_STUDIO_SETTINGS.vinylColorMode,
    themePreset: VALID_THEME_PRESETS.has(input.themePreset as StudioThemePreset)
      ? (input.themePreset as StudioThemePreset)
      : DEFAULT_STUDIO_SETTINGS.themePreset,
    customAccent,
    eqStyle: VALID_EQ_STYLES.has(input.eqStyle as EqualizerStyle)
      ? (input.eqStyle as EqualizerStyle)
      : DEFAULT_STUDIO_SETTINGS.eqStyle,
    hostFormat: VALID_HOST_FORMATS.has(input.hostFormat as HostFormat)
      ? (input.hostFormat as HostFormat)
      : DEFAULT_STUDIO_SETTINGS.hostFormat,
    banterLength: VALID_BANTER_LENGTHS.has(input.banterLength as BanterLength)
      ? (input.banterLength as BanterLength)
      : DEFAULT_STUDIO_SETTINGS.banterLength,
    customVibePrompt,
    fadeSeconds: Number(clampNum(input.fadeSeconds, 1, 6, DEFAULT_STUDIO_SETTINGS.fadeSeconds).toFixed(1)),
    musicVolume: Number(clampNum(input.musicVolume, 0.3, 1, DEFAULT_STUDIO_SETTINGS.musicVolume).toFixed(2)),
    voiceVolume: Number(clampNum(input.voiceVolume, 0.4, 1, DEFAULT_STUDIO_SETTINGS.voiceVolume).toFixed(2)),
    sfxIntroEnabled:
      typeof input.sfxIntroEnabled === "boolean"
        ? input.sfxIntroEnabled
        : DEFAULT_STUDIO_SETTINGS.sfxIntroEnabled,
    sfxChimeEnabled:
      typeof input.sfxChimeEnabled === "boolean"
        ? input.sfxChimeEnabled
        : DEFAULT_STUDIO_SETTINGS.sfxChimeEnabled,
    sfxNeedleEnabled:
      typeof input.sfxNeedleEnabled === "boolean"
        ? input.sfxNeedleEnabled
        : DEFAULT_STUDIO_SETTINGS.sfxNeedleEnabled,
    sfxAirhornEnabled:
      typeof input.sfxAirhornEnabled === "boolean"
        ? input.sfxAirhornEnabled
        : DEFAULT_STUDIO_SETTINGS.sfxAirhornEnabled,
    sfxScratchEnabled:
      typeof input.sfxScratchEnabled === "boolean"
        ? input.sfxScratchEnabled
        : DEFAULT_STUDIO_SETTINGS.sfxScratchEnabled,
    sfxSweepEnabled:
      typeof input.sfxSweepEnabled === "boolean"
        ? input.sfxSweepEnabled
        : DEFAULT_STUDIO_SETTINGS.sfxSweepEnabled,
    youtubeFullSongs:
      typeof input.youtubeFullSongs === "boolean"
        ? input.youtubeFullSongs
        : DEFAULT_STUDIO_SETTINGS.youtubeFullSongs,
    localWeatherInBreaks: true,
    headphoneSafetyEnabled:
      typeof input.headphoneSafetyEnabled === "boolean"
        ? input.headphoneSafetyEnabled
        : DEFAULT_STUDIO_SETTINGS.headphoneSafetyEnabled,
    studyCheckInsInBreaks:
      typeof input.studyCheckInsInBreaks === "boolean"
        ? input.studyCheckInsInBreaks
        : DEFAULT_STUDIO_SETTINGS.studyCheckInsInBreaks,
    ...(input.unlimitedCustomCrates === true
      ? { unlimitedCustomCrates: true }
      : {}),
  };
}

export function loadStudioSettings(): StudioSettings {
  if (typeof window === "undefined") return DEFAULT_STUDIO_SETTINGS;
  try {
    const raw = readMigratedBrowserStorage(STUDIO_SETTINGS_STORAGE_KEY, [
      LEGACY_STUDIO_SETTINGS_STORAGE_KEY,
    ]);
    if (!raw) return DEFAULT_STUDIO_SETTINGS;
    return sanitizeStudioSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_STUDIO_SETTINGS;
  }
}

export function saveStudioSettings(settings: StudioSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      STUDIO_SETTINGS_STORAGE_KEY,
      JSON.stringify(settings),
    );
  } catch {
    // Ignore storage errors
  }
}
