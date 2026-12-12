import { DEFAULT_STUDIO_SETTINGS, sanitizeStudioSettings } from "./studioSettings";
import type {
  EqualizerStyle,
  PlayerDeckMode,
  ShopCategory,
  ShopItem,
  ShopItemId,
  StudioSettings,
  StudioThemePreset,
  VinylColorMode,
} from "../types";

export const COINS_PER_STUDY_MINUTE = 2;
export const MIN_STUDY_MINUTES = 5;
export const MAX_STUDY_MINUTES = 180;

export const STUDY_TIMER_PRESETS: Array<{
  minutes: number;
  label: string;
  subtitle: string;
}> = [
  { minutes: 15, label: "15m", subtitle: "Quick Sprint" },
  { minutes: 25, label: "25m", subtitle: "Pomodoro" },
  { minutes: 45, label: "45m", subtitle: "Deep Focus" },
  { minutes: 60, label: "60m", subtitle: "Lecture Hour" },
];

export const SHOP_CATEGORY_LABELS: Array<{
  id: ShopCategory;
  label: string;
  description: string;
}> = [
  {
    id: "decks",
    label: "Decks & Vinyl",
    description: "Physical music players and collector vinyl pressings",
  },
  {
    id: "themes",
    label: "Themes & Visuals",
    description: "Booth lighting, accent palettes, and equalizer styles",
  },
  {
    id: "ai",
    label: "AI Radio & Discovery",
    description: "Co-host commentary, smart crate curation, and Auto-DJ",
  },
];

export const STUDENT_SHOP_CATALOG: ShopItem[] = [
  {
    id: "vinyl-colors",
    category: "decks",
    title: "Colored Vinyl Crate",
    description: "Unlock Ruby, Cobalt, Mint, Amber, Cream, and Crystal Clear vinyl pressings.",
    price: 60,
    previewSwatches: ["#9F1239", "#1D4ED8", "#0F766E", "#B45309"],
  },
  {
    id: "vinyl-special",
    category: "decks",
    title: "Liquid & Splatter Pressings",
    description: "Unlock custom liquid-filled discs, splatter vinyl, and the Pressing Picker.",
    price: 80,
    previewSwatches: ["#38BDF8", "#DB2777", "#F59E0B"],
  },
  {
    id: "deck-cassette",
    category: "decks",
    title: "Cassette Tape Deck",
    description: "Switch your player to a chrome dual-spool cassette deck with Side A/B tracking.",
    price: 120,
    previewSwatches: ["#BFE0FE", "#111318"],
  },
  {
    id: "deck-cd",
    category: "decks",
    title: "CD Transport Deck",
    description: "Unlock the brushed-aluminum top-loading CD player for crisp study sessions.",
    price: 150,
    previewSwatches: ["#BFF0B6", "#9CA3AF"],
  },
  {
    id: "visual-eq",
    category: "themes",
    title: "Mirrored & Minimal EQ",
    description: "Unlock Mirrored waveform and Minimal studio visualizer styles.",
    price: 45,
    previewSwatches: ["#9E8CF9", "#78B7FA"],
  },
  {
    id: "visual-accents",
    category: "themes",
    title: "Custom Accent Swatches",
    description: "Personalize studio buttons and progress bars with 6 signature accent colors.",
    price: 50,
    previewSwatches: ["#7C66F5", "#2563EB", "#0D9488", "#FA2D48"],
  },
  {
    id: "theme-daylight",
    category: "themes",
    title: "Honey Daylight & Sky Mint",
    description: "Unlock warm cream Honey Daylight and airy powder-blue Sky & Mint studio themes.",
    price: 90,
    previewSwatches: ["#F9F4EA", "#FFC96E", "#EDF4FD"],
  },
  {
    id: "theme-midnight",
    category: "themes",
    title: "Midnight Studio Dark Mode",
    description: "Deep OLED graphite dark theme built for calm late-night study sessions.",
    price: 100,
    previewSwatches: ["#0E0E11", "#A998FA", "#64D2FF"],
  },
  {
    id: "ai-voices",
    category: "ai",
    title: "Host Duos & 12 Voices",
    description: "Unlock all 6 radio host pairings and 12 studio voice personas.",
    price: 90,
    previewSwatches: ["#F59E0B", "#0D9488"],
  },
  {
    id: "ai-orb",
    category: "ai",
    title: "Crate Orb AI Curator",
    description: "Unlock the interactive Crate Orb to build custom study playlists from 3 favorite tracks.",
    price: 110,
    previewSwatches: ["#CFC4FE", "#A998FA"],
  },
  {
    id: "ai-autodj",
    category: "ai",
    title: "Endless Auto-DJ",
    description: "Automatically queue matching study tracks so your music never stops mid-session.",
    price: 120,
    previewSwatches: ["#78B7FA", "#A3E499"],
  },
  {
    id: "ai-banter",
    category: "ai",
    title: "AI Co-Host Banter",
    description: "Unlock live AI radio host commentary breaks between songs and host customization.",
    price: 140,
    previewSwatches: ["#FFD482", "#FBC2F9"],
  },
];

export const VALID_SHOP_ITEM_IDS = new Set<ShopItemId>(
  STUDENT_SHOP_CATALOG.map((item) => item.id),
);

export function clampStudyMinutes(raw: number): number {
  if (!Number.isFinite(raw)) return 25;
  return Math.max(MIN_STUDY_MINUTES, Math.min(MAX_STUDY_MINUTES, Math.round(raw)));
}

export function calculateStudyCoins(durationMinutes: number): number {
  return clampStudyMinutes(durationMinutes) * COINS_PER_STUDY_MINUTE;
}

export function getShopItemById(id: ShopItemId): ShopItem | undefined {
  return STUDENT_SHOP_CATALOG.find((item) => item.id === id);
}

export function sanitizeUnlockedItems(raw: unknown): ShopItemId[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<ShopItemId>();
  const cleaned: ShopItemId[] = [];
  for (const item of raw) {
    if (
      typeof item === "string" &&
      VALID_SHOP_ITEM_IDS.has(item as ShopItemId) &&
      !seen.has(item as ShopItemId)
    ) {
      seen.add(item as ShopItemId);
      cleaned.push(item as ShopItemId);
    }
    if (cleaned.length >= 64) break;
  }
  return cleaned;
}

export function isFeatureUnlocked(
  unlockedItems: readonly ShopItemId[],
  itemId: ShopItemId,
): boolean {
  return unlockedItems.includes(itemId);
}

export function isDeckUnlocked(
  deck: PlayerDeckMode,
  unlockedItems: readonly ShopItemId[],
): boolean {
  if (deck === "vinyl") return true;
  if (deck === "cassette") return isFeatureUnlocked(unlockedItems, "deck-cassette");
  if (deck === "cd") return isFeatureUnlocked(unlockedItems, "deck-cd");
  return false;
}

export function isVinylColorUnlocked(
  color: VinylColorMode,
  unlockedItems: readonly ShopItemId[],
): boolean {
  if (color === "auto" || color === "black" || color === "album") return true;
  if (color === "liquid" || color === "splatter") {
    return isFeatureUnlocked(unlockedItems, "vinyl-special");
  }
  return isFeatureUnlocked(unlockedItems, "vinyl-colors");
}

export function isThemeUnlocked(
  theme: StudioThemePreset,
  unlockedItems: readonly ShopItemId[],
): boolean {
  if (theme === "auto" || theme === "pastel-glass") return true;
  if (theme === "midnight-booth") {
    return isFeatureUnlocked(unlockedItems, "theme-midnight");
  }
  if (theme === "warm-analog" || theme === "mint-studio") {
    return isFeatureUnlocked(unlockedItems, "theme-daylight");
  }
  return false;
}

export function isEqStyleUnlocked(
  eq: EqualizerStyle,
  unlockedItems: readonly ShopItemId[],
): boolean {
  if (eq === "bars") return true;
  return isFeatureUnlocked(unlockedItems, "visual-eq");
}

export function sanitizeSettingsForEntitlements(
  settings: StudioSettings,
  unlockedItems: readonly ShopItemId[],
): StudioSettings {
  const clean = sanitizeStudioSettings(settings);
  return {
    ...clean,
    deckMode: isDeckUnlocked(clean.deckMode, unlockedItems)
      ? clean.deckMode
      : DEFAULT_STUDIO_SETTINGS.deckMode,
    vinylColorMode: isVinylColorUnlocked(clean.vinylColorMode, unlockedItems)
      ? clean.vinylColorMode
      : DEFAULT_STUDIO_SETTINGS.vinylColorMode,
    themePreset: isThemeUnlocked(clean.themePreset, unlockedItems)
      ? clean.themePreset
      : DEFAULT_STUDIO_SETTINGS.themePreset,
    customAccent: isFeatureUnlocked(unlockedItems, "visual-accents")
      ? clean.customAccent
      : null,
    eqStyle: isEqStyleUnlocked(clean.eqStyle, unlockedItems)
      ? clean.eqStyle
      : DEFAULT_STUDIO_SETTINGS.eqStyle,
  };
}

export function buildAutoEquipSettingsForItem(
  current: StudioSettings,
  itemId: ShopItemId,
): StudioSettings {
  switch (itemId) {
    case "deck-cassette":
      return { ...current, deckMode: "cassette" };
    case "deck-cd":
      return { ...current, deckMode: "cd" };
    case "vinyl-special":
      return { ...current, deckMode: "vinyl", vinylColorMode: "liquid" };
    case "vinyl-colors":
      return { ...current, deckMode: "vinyl", vinylColorMode: "cobalt" };
    case "theme-midnight":
      return { ...current, themePreset: "midnight-booth" };
    case "theme-daylight":
      return { ...current, themePreset: "warm-analog" };
    case "visual-accents":
      return { ...current, customAccent: "#7C66F5" };
    case "visual-eq":
      return { ...current, eqStyle: "mirrored" };
    default:
      return current;
  }
}
