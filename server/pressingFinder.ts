import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

export type PressingType = "liquid" | "splatter" | "color";

export type SplatterStyle = "starburst" | "streaks" | "speckled" | "multicolor";

export type PatternType =
  | "solid"
  | "marble"
  | "swirl"
  | "split"
  | "pinwheel"
  | "color-in-color"
  | "splatter"
  | "liquid";

export type FinishType =
  | "opaque"
  | "translucent"
  | "clear"
  | "smoke"
  | "frosted"
  | "milky"
  | "metallic";

export interface PressingVariant {
  id: string;
  label: string;
  pressingType: PressingType | null;
  primaryHex: string;
  secondaryHex: string | null;
  colors?: string[] | null;
  patternType?: PatternType | null;
  finish?: FinishType | null;
  splatterColors?: string[] | null;
  splatterStyle?: SplatterStyle | null;
  isTranslucent?: boolean;
  format: string;
  vaultTag: string | null;
  artUrl: string | null;
  pressingPhotoUrl?: string | null;
  source: string;
}

export interface DiscArtMetadata {
  discArtUrl: string | null;
  pressingPhotoUrl?: string | null;
  vinylColorHex: string | null;
  vinylSecondaryHex?: string | null;
  colors?: string[] | null;
  patternType?: PatternType | null;
  finish?: FinishType | null;
  splatterColors?: string[] | null;
  splatterStyle?: SplatterStyle | null;
  isTranslucent?: boolean;
  vinylColorLabel: string | null;
  pressingType: PressingType | null;
  pressingFormat: string | null;
  source: "discogs" | "musicbrainz" | "web-search" | null;
  variants?: PressingVariant[];
}

const PRESSING_TIER_PRIORITY: Record<PressingType, number> = {
  liquid: 3,
  splatter: 2,
  color: 1,
};

const COLOR_KEYWORDS: Array<{
  pattern: RegExp;
  hex: string;
  label: string;
  isFinishModifier?: boolean;
}> = [
  {
    pattern: /\b(coke\s*bottle(?:\s+clear)?|bottle\s+green)\b/i,
    hex: "#86EFAC",
    label: "Coke Bottle Clear",
  },
  {
    pattern: /\b(seafoam|sea\s*glass)\b/i,
    hex: "#5EEAD4",
    label: "Seafoam",
  },
  {
    pattern: /\b(mint(?:\s+green)?)\b/i,
    hex: "#34D399",
    label: "Mint Green",
  },
  {
    pattern: /\b(pistachio|matcha)\b/i,
    hex: "#A3E635",
    label: "Matcha Green",
  },
  {
    pattern: /\b(neon green|brat green|lime green|slime green|acid green|electric green|lime)\b/i,
    hex: "#24F03B",
    label: "Neon Green",
  },
  {
    pattern: /\b(sage|olive|moss)\b/i,
    hex: "#65A30D",
    label: "Olive Green",
  },
  {
    pattern: /\b(emerald|forest(?:\s+green)?|kelly\s+green|green)\b/i,
    hex: "#16A34A",
    label: "Emerald Green",
  },
  {
    pattern: /\b(ice blue|glacier blue|frost blue|light blue|sky blue|sea blue|baby blue|powder blue)\b/i,
    hex: "#38BDF8",
    label: "Sky Blue",
  },
  {
    pattern: /\b(aqua|turquoise|cyan)\b/i,
    hex: "#06B6D4",
    label: "Turquoise",
  },
  {
    pattern: /\b(teal|peacock)\b/i,
    hex: "#0D9488",
    label: "Teal",
  },
  {
    pattern: /\b(periwinkle|cornflower)\b/i,
    hex: "#818CF8",
    label: "Periwinkle",
  },
  {
    pattern: /\b(navy|midnight blue)\b/i,
    hex: "#1E3A8A",
    label: "Navy Blue",
  },
  {
    pattern: /\b(deep blue|cobalt|sapphire|royal blue|electric blue|ocean blue|blue)\b/i,
    hex: "#1D4ED8",
    label: "Cobalt Blue",
  },
  {
    pattern: /\b(oxblood|burgundy|maroon|wine|merlot)\b/i,
    hex: "#7F1D1D",
    label: "Oxblood",
  },
  {
    pattern: /\b(blood|ruby|crimson|cherry|scarlet|red)\b/i,
    hex: "#B91C1C",
    label: "Ruby Red",
  },
  {
    pattern: /\b(coral|watermelon|salmon)\b/i,
    hex: "#FB7185",
    label: "Coral",
  },
  {
    pattern: /\b(peach|apricot)\b/i,
    hex: "#FDBA74",
    label: "Peach",
  },
  {
    pattern: /\b(terracotta|rust|burnt orange)\b/i,
    hex: "#C2410C",
    label: "Terracotta",
  },
  {
    pattern: /\b(tangerine|flame orange|neon orange|orange)\b/i,
    hex: "#EA580C",
    label: "Flame Orange",
  },
  {
    pattern: /\b(buttercream|lemonade|pastel yellow|pale yellow|cream yellow)\b/i,
    hex: "#FDE68A",
    label: "Buttercream",
  },
  {
    pattern: /\b(canary|lemon|neon yellow|yellow)\b/i,
    hex: "#EAB308",
    label: "Canary Yellow",
  },
  {
    pattern: /\b(gold|amber|honey|ochre|mustard|sunburst|champagne)\b/i,
    hex: "#D97706",
    label: "Gold Amber",
  },
  {
    pattern: /\b(copper|bronze)\b/i,
    hex: "#B45309",
    label: "Copper",
  },
  {
    pattern: /\b(bubblegum|baby pink|pastel pink|cotton candy|light pink|blush)\b/i,
    hex: "#F9A8D4",
    label: "Bubblegum Pink",
  },
  {
    pattern: /\b(berry|raspberry)\b/i,
    hex: "#9D174D",
    label: "Berry",
  },
  {
    pattern: /\b(hot pink|neon pink|magenta|fuchsia|pink|rose|flamingo)\b/i,
    hex: "#EC4899",
    label: "Hot Pink",
  },
  {
    pattern: /\b(lilac|lavender)\b/i,
    hex: "#A78BFA",
    label: "Lavender",
  },
  {
    pattern: /\b(orchid)\b/i,
    hex: "#C084FC",
    label: "Orchid",
  },
  {
    pattern: /\b(indigo)\b/i,
    hex: "#4F46E5",
    label: "Indigo",
  },
  {
    pattern: /\b(purple|violet|plum|grape|amethyst)\b/i,
    hex: "#7C3AED",
    label: "Violet",
  },
  {
    pattern: /\b(espresso|coffee|chocolate|chestnut|mahogany|brown)\b/i,
    hex: "#78350F",
    label: "Espresso Brown",
  },
  {
    pattern: /\b(sand|tan|beige|taupe|khaki)\b/i,
    hex: "#D6B88D",
    label: "Warm Sand",
  },
  {
    pattern: /\b(bone|cream|ivory|off-white|alabaster)\b/i,
    hex: "#F1ECE1",
    label: "Bone Cream",
    isFinishModifier: true,
  },
  {
    pattern: /\b(white|milky white|chalk)\b/i,
    hex: "#F8FAFC",
    label: "Pure White",
    isFinishModifier: true,
  },
  {
    pattern: /\b(charcoal|slate|graphite)\b/i,
    hex: "#475569",
    label: "Charcoal",
    isFinishModifier: true,
  },
  {
    pattern: /\b(silver|platinum|pewter)\b/i,
    hex: "#CBD5E1",
    label: "Silver",
    isFinishModifier: true,
  },
  {
    pattern: /\b(grey|gray|smoke|smoky)\b/i,
    hex: "#64748B",
    label: "Smoky Grey",
    isFinishModifier: true,
  },
  {
    pattern: /\b(clear|transparent|translucent|crystal|frosted|ultra clear|ice)\b/i,
    hex: "#CFE2F4",
    label: "Crystal Clear",
    isFinishModifier: true,
  },
];

const BLACK_PRESSING_PATTERN =
  /\b(black vinyl|180g black|standard black|black|blk)\b/i;
const GENERIC_COLORED_PATTERN =
  /\b(colou?red|marbled?|swirl|bi-?colo?r|tri-?colo?r|split-?colou?r|half[-\s]*(?:and|&|\/)[-\s]*half|rainbow|neon|pinwheel|galaxy|nebula|cornetto|moonphase)\b/i;
const TRANSLUCENT_FINISH_PATTERN =
  /\b(clear|transparent|translucent|crystal|frosted|coke bottle|milky(?:\s+clear)?|see[- ]?through|smoky|smoke|smoked|cloudy|ice|glacial)\b/i;
const LIQUID_PATTERN =
  /\b((?:liquid|water|blood|oil|fluid|aqua|gel|tears|honey|milk(?:shake)?|wine|whisky|whiskey|champagne|soda|espresso|coffee|slime|marmalade)[\s-]?fill(?:ed)?|filled\s+(?:with|w\/)\s+(?:[a-z0-9'’"\s-]{0,30}\s+)?(?:liquid|water|blood|oil|slime|milk(?:shake)?|juice|wine|whisky|whiskey|champagne|soda|espresso|coffee|honey|gel|tears)|liquid[\s-]+(?:vinyl|lp|disc|edition)|(?:quad|red|blue|black|pink|green|orange|purple|clear|yellow|silver|magenta|pond\s+water|espresso|coffee|blood|water|slime|milkshake|champagne|wine|oil|honey|amber)[\s'’"]+(?:edition\s+)?liquid\b|['’"]?strawberry\s+milkshake['’"]?\s*filled\s+(?:vinyl|lp|disc)|['’"]?bath\s+water['’"]?\s*filled\s+(?:vinyl|lp|disc)|['’"]?pink\s+champagne['’"]?\s+(?:edition\s+)?liquid\b)/i;
const PICTURE_EXCLUDED_PATTERN =
  /\b(picture\s*disc|pic\s*disc|pic\.?\s*disc|shaped\s*pic(?:ture)?|zoetrope(?:\s*(?:vinyl|picture|disc))?|pd\s*vinyl)\b/i;
const SPLATTER_PATTERN =
  /\b(splatter(?:ed)?|paint[\s-]?splatter|rainbow[\s-]?splatter|multi-?colou?r[\s-]?splatter|confetti)\b/i;
const STORE_EXCLUSIVE_PATTERN =
  /\b(exclusive|amazon|target|urban outfitters|rough trade|indie|spotify fans first|webstore|store exclusive|d2c|bad world|blood records|walmart|barnes|hmv|newbury|turntable lab|assai|vinyl me please|vmp|record store day|rsd)\b/i;
const LIMITED_EDITION_PATTERN =
  /\b(limited|ltd|numbered|deluxe|special edition|collector'?s)\b/i;

export interface ParsedPressing {
  pressingType: PressingType;
  primaryHex: string;
  secondaryHex: string | null;
  colors?: string[] | null;
  patternType?: PatternType | null;
  finish?: FinishType | null;
  splatterColors?: string[] | null;
  splatterStyle?: SplatterStyle | null;
  isTranslucent?: boolean;
  label: string;
  isSpecific: boolean;
}

function detectNamedColor(
  text: string,
  allowBlack = false,
): { hex: string; label: string; isSpecific: boolean } | null {
  if (!text) return null;

  // Prefer explicit vibrant hues over finish modifiers, and specific compound hues (e.g. "Baby Blue") over generic ("Blue")
  let bestHue: { index: number; isCompound: boolean; hex: string; label: string } | null = null;
  let earliestModifier: { index: number; hex: string; label: string } | null = null;

  for (const entry of COLOR_KEYWORDS) {
    const match = entry.pattern.exec(text);
    if (!match) continue;
    if (entry.isFinishModifier) {
      if (earliestModifier === null || match.index < earliestModifier.index) {
        earliestModifier = {
          index: match.index,
          hex: entry.hex,
          label: entry.label,
        };
      }
    } else {
      const isCompound = match[0].includes(" ");
      if (
        bestHue === null ||
        (isCompound && !bestHue.isCompound) ||
        (isCompound === bestHue.isCompound && match.index < bestHue.index)
      ) {
        bestHue = {
          index: match.index,
          isCompound,
          hex: entry.hex,
          label: entry.label,
        };
      }
    }
  }

  const picked = bestHue ?? earliestModifier;
  if (picked) {
    return {
      hex: picked.hex,
      label: picked.label,
      isSpecific: true,
    };
  }

  if (allowBlack && /\b(black|blk)\b/i.test(text)) {
    return { hex: "#181422", label: "Black", isSpecific: true };
  }

  return null;
}

function extractAllNamedColors(
  text: string,
  allowBlack = true,
  excludeHex?: string | null,
): Array<{ index: number; hex: string; label: string; isSpecific: boolean }> {
  if (!text) return [];
  let workingText = text;
  const matches: Array<{ index: number; hex: string; label: string; isSpecific: boolean }> = [];
  const seenHex = new Set<string>();
  if (excludeHex) seenHex.add(excludeHex.toUpperCase());

  for (const entry of COLOR_KEYWORDS) {
    // Skip generic clear modifier inside splatter ink list unless nothing else matches
    if (entry.hex === "#CFE2F4") continue;
    const match = entry.pattern.exec(workingText);
    if (!match) continue;
    const upper = entry.hex.toUpperCase();
    workingText =
      workingText.slice(0, match.index) +
      " ".repeat(match[0].length) +
      workingText.slice(match.index + match[0].length);
    if (!seenHex.has(upper)) {
      seenHex.add(upper);
      matches.push({
        index: match.index,
        hex: entry.hex,
        label: entry.label,
        isSpecific: true,
      });
    }
  }

  if (allowBlack) {
    const blkMatch = /\b(black|blk)\b/i.exec(workingText);
    if (blkMatch && !seenHex.has("#181422")) {
      seenHex.add("#181422");
      matches.push({
        index: blkMatch.index,
        hex: "#181422",
        label: "Black",
        isSpecific: true,
      });
    }
  }

  return matches.sort((a, b) => a.index - b.index).slice(0, 5);
}

function detectFinishType(text: string, primaryHex?: string | null): FinishType {
  if (/\b(glitter|metallic|shimmer|sparkle|iridescent|pearl(?:escent)?)\b/i.test(text)) {
    return "metallic";
  }
  if (/\b(frosted|matte|satin)\b/i.test(text)) {
    return "frosted";
  }
  if (/\b(milky|cloudy|cream clear)\b/i.test(text)) {
    return "milky";
  }
  if (/\b(smok[ey]d?|haze)\b/i.test(text)) {
    return "smoke";
  }
  if (/\b(ultra\s*clear|crystal\s*clear)\b/i.test(text) || primaryHex?.toUpperCase() === "#CFE2F4") {
    return "clear";
  }
  if (TRANSLUCENT_FINISH_PATTERN.test(text)) {
    return "translucent";
  }
  return "opaque";
}

function extractOrderedPatternColors(
  text: string,
  includeClear = true,
  includeBlack = true,
): Array<{ index: number; hex: string; label: string }> {
  if (!text) return [];
  let workingText = text;
  const matches: Array<{ index: number; hex: string; label: string }> = [];
  const seenHex = new Set<string>();

  for (const entry of COLOR_KEYWORDS) {
    if (!includeClear && entry.hex === "#CFE2F4") continue;
    const match = entry.pattern.exec(workingText);
    if (!match) continue;
    const upper = entry.hex.toUpperCase();
    workingText =
      workingText.slice(0, match.index) +
      " ".repeat(match[0].length) +
      workingText.slice(match.index + match[0].length);
    if (!seenHex.has(upper)) {
      seenHex.add(upper);
      matches.push({
        index: match.index,
        hex: entry.hex,
        label: entry.label,
      });
    }
  }

  if (includeBlack) {
    const blkMatch = /\b(black|blk)\b/i.exec(workingText);
    if (blkMatch && !seenHex.has("#181422")) {
      seenHex.add("#181422");
      matches.push({
        index: blkMatch.index,
        hex: "#181422",
        label: "Black",
      });
    }
  }

  return matches.sort((a, b) => a.index - b.index).slice(0, 6);
}

function parseLiquidPressing(text: string): ParsedPressing | null {
  if (!LIQUID_PATTERN.test(text)) return null;

  let fluidHex = "#38BDF8";
  let fluidLabel = "Liquid-Filled Vinyl";

  if (/\bblood[\s-]?fill(?:ed)?\b/i.test(text)) {
    fluidHex = "#B91C1C";
    fluidLabel = "Blood-Filled Liquid Vinyl";
  } else if (/\bstrawberry\s+milkshake\b/i.test(text)) {
    fluidHex = "#F472B6";
    fluidLabel = "Strawberry Milkshake Liquid Vinyl";
  } else if (/\b(espresso|coffee)[\s-]?fill(?:ed)?\b/i.test(text)) {
    fluidHex = "#78350F";
    fluidLabel = "Espresso Liquid Vinyl";
  } else if (/\b(pink\s+champagne|champagne)[\s-]?(?:edition\s+)?liquid\b/i.test(text)) {
    fluidHex = "#F472B6";
    fluidLabel = "Pink Champagne Liquid Vinyl";
  } else if (/\b(water|tears|aqua)[\s-]?fill(?:ed)?\b/i.test(text)) {
    fluidHex = "#38BDF8";
    fluidLabel = "Water-Filled Liquid Vinyl";
  } else if (/\b(honey|gold|amber|whisky|whiskey|marmalade)[\s-]?fill(?:ed)?\b/i.test(text)) {
    fluidHex = "#F59E0B";
    fluidLabel = "Amber Liquid-Filled Vinyl";
  } else if (/\bslime[\s-]?fill(?:ed)?\b/i.test(text)) {
    fluidHex = "#24F03B";
    fluidLabel = "Slime Green Liquid Vinyl";
  } else if (/\bwine[\s-]?fill(?:ed)?\b/i.test(text)) {
    fluidHex = "#9F1239";
    fluidLabel = "Wine Liquid Vinyl";
  } else if (/\boil[\s-]?fill(?:ed)?\b/i.test(text)) {
    fluidHex = "#6366F1";
    fluidLabel = "Oil-Slick Liquid Vinyl";
  } else {
    const named = detectNamedColor(
      text.replace(/\b(clear|transparent|translucent|crystal)\b/gi, " "),
      true,
    );
    if (named) {
      fluidHex = named.hex;
      fluidLabel = `${named.label} Liquid Vinyl`;
    }
  }

  return {
    pressingType: "liquid",
    primaryHex: "#CFE2F4",
    secondaryHex: fluidHex,
    colors: ["#CFE2F4", fluidHex],
    patternType: "liquid",
    finish: "clear",
    splatterColors: null,
    splatterStyle: null,
    isTranslucent: true,
    label: fluidLabel,
    isSpecific: true,
  };
}

function isPictureDiscText(
  text: string,
  includeDiscogsPicToken = false,
): boolean {
  return (
    PICTURE_EXCLUDED_PATTERN.test(text) ||
    (includeDiscogsPicToken && /(?:^|[\s,|/])pic(?:$|[\s,|/])/i.test(text))
  );
}

function stripPackagingColorPhrases(text: string): string {
  if (!text) return "";
  return text
    .replace(
      /\b(?:white|black|cream|bone|ivory|silver|gold|pink|red|blue|green|clear|orange|yellow|purple|alternative|alt|exclusive|custom|glitter(?:-board)?|foiled?)\s+(?:outer\s+|inner\s+|gatefold\s+|glitter-board\s+|variant\s+){0,2}(?:sleeve|jacket|cover|gatefold|obi|sticker|foil(?:ed)?|insert|poster|booklet|box|board)\b/gi,
      " ",
    )
    .replace(/\b(?:silver|gold)\s+foiled?\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseSplatterPressing(text: string): ParsedPressing | null {
  if (!SPLATTER_PATTERN.test(text)) return null;

  const isRainbow = /\b(rainbow|multi-?colou?r)\b/i.test(text);
  const withMatch = text.match(
    /(.+?)\s+(?:with|w\/)\s+([^;()]{2,80}?)\s+(?:splatter|confetti)/i,
  );
  const onMatch = !withMatch
    ? text.match(
        /(?:^|[;,(]|\bpressed\s+to\b|\bpressed\s+on\b|\bon\b)\s*([^;()]{2,56}?)\s+\bon\b\s+([^;()]{2,80}?)\s+(?:splatter|confetti)/i,
      ) ??
      text.match(
        /(?!\bpressed\b)([^;()]{2,56}?)\s+\bon\b\s+([^;()]{2,80}?)\s+(?:splatter|confetti)/i,
      )
    : null;
  const splitMatch = withMatch ?? onMatch;

  const rawBaseSegment = splitMatch ? splitMatch[1] : "";
  const baseSegment = rawBaseSegment
    .replace(/^.*\b(?:pressed|pressing|issued|comes)\s+(?:exclusively\s+)?(?:to|on)\s+/i, "")
    .trim();
  const splatterSegment = splitMatch
    ? splitMatch[2]
    : text.match(/([a-z0-9\s,&+\/-]{2,54})\s+(?:splatter|confetti)/i)?.[1] ?? text;

  let baseColor = baseSegment ? detectNamedColor(baseSegment, true) : null;
  let splatterHits = extractAllNamedColors(
    splatterSegment,
    true,
    baseColor?.hex ?? null,
  );

  if (splatterHits.length === 0 && !splitMatch) {
    splatterHits = extractAllNamedColors(text, true, baseColor?.hex ?? null);
  }

  const primarySplatter = isRainbow
    ? { hex: "rainbow", label: "Rainbow", isSpecific: true }
    : splatterHits[0] ?? detectNamedColor(text, true);

  if (!baseColor) {
    const remainingText = splatterSegment
      ? text.replace(splatterSegment, " ")
      : primarySplatter
        ? text.replace(new RegExp(primarySplatter.label, "gi"), " ")
        : text;
    baseColor = detectNamedColor(remainingText, false) ?? {
      hex: "#CFE2F4",
      label: "Crystal Clear",
      isSpecific: false,
    };
  }

  const finish = detectFinishType(baseSegment || text, baseColor.hex);
  const isTranslucent =
    baseColor.hex === "#CFE2F4" ||
    finish === "clear" ||
    finish === "translucent" ||
    finish === "smoke" ||
    finish === "frosted" ||
    finish === "milky" ||
    TRANSLUCENT_FINISH_PATTERN.test(baseSegment || text);

  const splatterColors: string[] = isRainbow
    ? ["#EC4899", "#38BDF8", "#FBBF24", "#34D399", "#8B5CF6"]
    : splatterHits.length > 0
      ? splatterHits.map((c) => c.hex)
      : [primarySplatter?.hex ?? "#EC4899"];

  let splatterStyle: SplatterStyle = "streaks";
  if (/\b(starburst|sunburst|burst|corona)\b/i.test(text)) {
    splatterStyle = "starburst";
  } else if (isRainbow || splatterColors.length >= 3) {
    splatterStyle = "multicolor";
  } else if (
    /\b(speckle|speckled|confetti|dot|spatter)\b/i.test(text) ||
    (isTranslucent &&
      baseColor.hex !== "#CFE2F4" &&
      baseColor.hex !== "#F1ECE1" &&
      baseColor.hex !== "#64748B")
  ) {
    splatterStyle = "speckled";
  } else if (
    splatterColors.includes("#181422") ||
    baseColor.hex === "#24F03B" ||
    baseColor.hex === "#64748B"
  ) {
    splatterStyle = "starburst";
  }

  const secondaryHex = isRainbow ? "rainbow" : splatterColors[0] ?? "#EC4899";
  const splatterSummaryLabel = isRainbow
    ? "Rainbow"
    : splatterHits.length > 1
      ? splatterHits.map((c) => c.label).slice(0, 3).join(" & ")
      : primarySplatter?.label ?? "";

  const basePrefix =
    finish === "smoke" && !/smok/i.test(baseColor.label)
      ? `Smoky ${baseColor.label}`
      : finish === "frosted" && !/frost/i.test(baseColor.label)
        ? `Frosted ${baseColor.label}`
        : isTranslucent &&
            baseColor.label !== "Crystal Clear" &&
            baseColor.label !== "Smoky Grey" &&
            !/translucent|clear|coke bottle/i.test(baseColor.label)
          ? `Translucent ${baseColor.label}`
          : baseColor.label;

  const label =
    splatterSummaryLabel && baseColor.isSpecific
      ? `${basePrefix} w/ ${splatterSummaryLabel} Splatter`
      : splatterSummaryLabel
        ? `${splatterSummaryLabel} Splatter Vinyl`
        : "Splatter Vinyl";

  return {
    pressingType: "splatter",
    primaryHex: baseColor.hex,
    secondaryHex,
    colors: [baseColor.hex, ...splatterColors],
    patternType: "splatter",
    finish,
    splatterColors,
    splatterStyle,
    isTranslucent,
    label,
    isSpecific: Boolean(primarySplatter?.isSpecific),
  };
}

function parsePatternedPressing(text: string): ParsedPressing | null {
  let patternType: PatternType | null = null;
  let patternSuffix = "";

  if (/\b(pinwheel|quad(?:rant)?|pie\s*slice)\b/i.test(text)) {
    patternType = "pinwheel";
    patternSuffix = "Pinwheel Vinyl";
  } else if (
    /\b(half[-\s]*(?:and|&|\/)[-\s]*half|bi-?colou?r|tri-?colou?r|split[-\s]*(?:colou?r|vinyl)?|a-?side\s*\/?\s*b-?side)\b/i.test(
      text,
    )
  ) {
    patternType = "split";
    patternSuffix = /\btri-?colou?r\b/i.test(text)
      ? "Tri-Color Split Vinyl"
      : "Half & Half Split Vinyl";
  } else if (
    /\b(colou?r[-\s]*in[-\s]*colou?r|moon\s*phase|eclipse|blob)\b/i.test(text)
  ) {
    patternType = "color-in-color";
    patternSuffix = "Color-in-Color Vinyl";
  } else if (/\b(swirl(?:ed)?|cornetto|tie[-\s]*dye|spiral|wave)\b/i.test(text)) {
    patternType = "swirl";
    patternSuffix = /\bcornetto\b/i.test(text) ? "Cornetto Swirl Vinyl" : "Swirl Vinyl";
  } else if (
    /\b(marbl(?:e|ed|ing)|galaxy|nebula|smok[ey]d?|wisps?|haze|tortoiseshell|ash)\b/i.test(
      text,
    )
  ) {
    patternType = "marble";
    patternSuffix = /\bgalaxy|nebula\b/i.test(text)
      ? "Galaxy Marble Vinyl"
      : /\bsmok[ey]d?|wisps?|haze\b/i.test(text)
        ? "Smoke Marble Vinyl"
        : "Marbled Vinyl";
  }

  if (!patternType) return null;

  const isRainbow = /\b(rainbow|multi-?colou?r)\b/i.test(text);
  const foundColors = isRainbow
    ? [
        { index: 0, hex: "#EC4899", label: "Hot Pink" },
        { index: 1, hex: "#38BDF8", label: "Sky Blue" },
        { index: 2, hex: "#FBBF24", label: "Canary Yellow" },
        { index: 3, hex: "#34D399", label: "Mint Green" },
        { index: 4, hex: "#8B5CF6", label: "Violet" },
      ]
    : extractOrderedPatternColors(text, true, true);

  if (foundColors.length === 0) {
    return null;
  }

  const palette = foundColors.map((c) => c.hex);
  // If single color with smoke/marble/swirl modifier, synthesize authentic contrasting vein tone
  if (palette.length === 1) {
    if (patternType === "marble" && /\bsmok[ey]d?|ash|black\b/i.test(text)) {
      palette.push("#181422");
    } else if (patternType === "marble" || patternType === "swirl") {
      palette.push(palette[0].toUpperCase() === "#181422" ? "#F1ECE1" : "#F8FAFC");
    } else if (patternType === "split" || patternType === "pinwheel") {
      palette.push("#181422");
    }
  }

  const finish = detectFinishType(text, palette[0]);
  const isTranslucent =
    palette[0].toUpperCase() === "#CFE2F4" ||
    finish === "clear" ||
    finish === "translucent" ||
    finish === "smoke" ||
    finish === "frosted" ||
    finish === "milky" ||
    TRANSLUCENT_FINISH_PATTERN.test(text);

  const colorNames = isRainbow
    ? "Rainbow"
    : foundColors
        .slice(0, 3)
        .map((c) => c.label)
        .join(" & ");

  const label = colorNames ? `${colorNames} ${patternSuffix}` : patternSuffix;

  return {
    pressingType: "color",
    primaryHex: palette[0],
    secondaryHex: palette[1] ?? null,
    colors: palette,
    patternType,
    finish,
    splatterColors: null,
    splatterStyle: null,
    isTranslucent,
    label,
    isSpecific: true,
  };
}

export function detectSpecialPressing(
  rawText: string,
  options?: { includeDiscogsPicToken?: boolean },
): ParsedPressing | null {
  const text = stripPackagingColorPhrases(rawText);
  if (!text) return null;

  // Priority order: liquid > splatter > patterned multi-color (pinwheel/split/swirl/marble/color-in-color) > solid/translucent color
  const liquid = parseLiquidPressing(text);
  if (liquid) return liquid;

  const splatter = parseSplatterPressing(text);
  if (splatter) return splatter;

  if (isPictureDiscText(text, Boolean(options?.includeDiscogsPicToken))) {
    return null;
  }

  const patterned = parsePatternedPressing(text);
  if (patterned) return patterned;

  const finish = detectFinishType(text);
  const isTranslucent =
    finish === "clear" ||
    finish === "translucent" ||
    finish === "smoke" ||
    finish === "frosted" ||
    finish === "milky" ||
    TRANSLUCENT_FINISH_PATTERN.test(text);
  const color = detectNamedColor(text, false);
  if (color) {
    const resolvedFinish =
      color.hex === "#CFE2F4" && finish === "opaque" ? "clear" : finish;
    const labelPrefix =
      resolvedFinish === "frosted" && !/frost/i.test(color.label)
        ? `Frosted ${color.label}`
        : resolvedFinish === "milky" && !/milk/i.test(color.label)
          ? `Milky ${color.label}`
          : resolvedFinish === "smoke" && !/smok/i.test(color.label)
            ? `Smoky ${color.label}`
            : isTranslucent &&
                color.label !== "Crystal Clear" &&
                color.label !== "Smoky Grey" &&
                !/translucent|clear|coke bottle/i.test(color.label)
              ? `Translucent ${color.label}`
              : color.label;
    return {
      pressingType: "color",
      primaryHex: color.hex,
      secondaryHex: null,
      colors: [color.hex],
      patternType: "solid",
      finish: resolvedFinish,
      splatterColors: null,
      splatterStyle: null,
      isTranslucent: isTranslucent || color.hex === "#CFE2F4",
      label: `${labelPrefix} Vinyl`,
      isSpecific: true,
    };
  }

  if (GENERIC_COLORED_PATTERN.test(text)) {
    return {
      pressingType: "color",
      primaryHex: "#7C3AED",
      secondaryHex: null,
      colors: ["#7C3AED"],
      patternType: "solid",
      finish,
      splatterColors: null,
      splatterStyle: null,
      isTranslucent,
      label: isTranslucent ? "Translucent Colored Vinyl" : "Colored Edition Vinyl",
      isSpecific: false,
    };
  }

  return null;
}

function isBlackOnlyPressing(text: string): boolean {
  if (!text) return false;
  return BLACK_PRESSING_PATTERN.test(text) && !detectSpecialPressing(text);
}

const PATTERN_RARITY_BONUS: Record<PatternType, number> = {
  liquid: 5000,
  splatter: 3000,
  pinwheel: 2200,
  split: 1900,
  swirl: 1600,
  "color-in-color": 1300,
  marble: 1000,
  solid: 0,
};

function getPressingRarityBand(item: {
  pressingType?: PressingType | null;
  patternType?: PatternType | null;
  finish?: FinishType | null;
  isTranslucent?: boolean;
  primaryHex?: string | null;
  label?: string | null;
}): number {
  if (item.pressingType === "liquid" || item.patternType === "liquid") return 5;
  if (item.pressingType === "splatter" || item.patternType === "splatter") return 4;
  if (
    item.patternType === "pinwheel" ||
    item.patternType === "split" ||
    item.patternType === "swirl" ||
    item.patternType === "color-in-color" ||
    item.patternType === "marble"
  ) {
    return 4;
  }
  const hex = (item.primaryHex ?? "").toUpperCase();
  const label = item.label ?? "";
  const isBlack =
    !item.pressingType &&
    (hex === "#16121F" ||
      hex === "#181422" ||
      /\b(classic black|180g black|standard black|black vinyl)\b/i.test(label));
  if (isBlack) return 1;
  if (
    item.isTranslucent === true ||
    item.finish === "clear" ||
    item.finish === "translucent" ||
    item.finish === "smoke" ||
    item.finish === "frosted" ||
    item.finish === "milky"
  ) {
    return 3;
  }
  if (item.pressingType === "color" || (hex && hex !== "#16121F" && hex !== "#181422")) {
    return 2;
  }
  return 1;
}

function getPressingSubScore(item: {
  pressingType?: PressingType | null;
  patternType?: PatternType | null;
  finish?: FinishType | null;
  isTranslucent?: boolean;
  primaryHex?: string | null;
  label?: string | null;
  colors?: string[] | null;
  splatterColors?: string[] | null;
}): number {
  const band = getPressingRarityBand(item);
  const patternBonus = item.patternType ? PATTERN_RARITY_BONUS[item.patternType] ?? 0 : 0;
  const finishBonus =
    item.finish === "clear"
      ? 240
      : item.finish === "smoke"
        ? 210
        : item.finish === "frosted"
          ? 180
          : item.finish === "milky"
            ? 150
            : item.finish === "translucent" || item.isTranslucent
              ? 120
              : item.finish === "metallic"
                ? 90
                : 0;
  const multiColorBonus =
    Math.max(item.colors?.length ?? 0, item.splatterColors?.length ?? 0) * 35;
  return band * 10000 + patternBonus + finishBonus + multiColorBonus;
}

function scorePressingCandidate(
  pressing: ParsedPressing | null,
  rawText: string,
  hasArt: boolean,
  preferAlbumFormat = false,
): number {
  let score = 0;
  if (pressing) {
    // Strictly enforce rarity priority: liquid > splatter & patterns > translucent > solid color > black
    score += getPressingSubScore(pressing);
    if (pressing.isSpecific) score += 120;
    if (
      pressing.pressingType === "color" &&
      pressing.patternType === "solid" &&
      (pressing.label === "Crystal Clear Vinyl" || pressing.label === "Bone Cream Vinyl")
    ) {
      score -= 25;
    }
  } else if (isPictureDiscText(rawText, true)) {
    score -= 250;
  } else if (isBlackOnlyPressing(rawText)) {
    score -= 200;
  }

  if (/\bunofficial\b/i.test(rawText)) score -= 400;
  if (preferAlbumFormat && /\b(lp|album)\b/i.test(rawText)) score += 45;
  if (preferAlbumFormat && /\b(7"|single)\b/i.test(rawText)) score -= 30;
  if (STORE_EXCLUSIVE_PATTERN.test(rawText)) {
    score += 320;
  }
  if (LIMITED_EDITION_PATTERN.test(rawText)) {
    score += 150;
  }
  if (/\bvinyl\b|\blp\b/i.test(rawText)) score += 15;
  if (hasArt) score += 16;
  return score;
}

function extractVaultTag(rawText: string): string | null {
  if (!rawText) return null;
  if (/\bbad\s+world\b/i.test(rawText)) return "Bad World";
  if (/\bblood\s+records\b/i.test(rawText)) return "Blood Records";
  if (/\brough\s+trade\b/i.test(rawText)) return "Rough Trade";
  if (/\burban\s+outfitters\b/i.test(rawText)) return "Urban Outfitters";
  if (/\btarget\b/i.test(rawText)) return "Target Exclusive";
  if (/\bamazon\b/i.test(rawText)) return "Amazon Exclusive";
  if (/\bwalmart\b/i.test(rawText)) return "Walmart Exclusive";
  if (/\bhmv\b/i.test(rawText)) return "HMV Exclusive";
  if (/\bassai\b/i.test(rawText)) return "Assai Records";
  if (/\bturntable\s+lab\b/i.test(rawText)) return "Turntable Lab";
  if (/\bvinyl\s+me,?\s*please\b|\bvmp\b/i.test(rawText)) return "Vinyl Me, Please";
  if (/\brecord\s+store\s+day\b|\brsd\b/i.test(rawText)) return "Record Store Day";
  if (/\bspotify\s+fans\s+first\b/i.test(rawText)) return "Spotify Fans First";
  if (/\bnewbury\b/i.test(rawText)) return "Newbury Comics";
  if (/\bindie\s*(?:exclusive|record\s*store)?\b/i.test(rawText)) return "Indie Exclusive";
  if (/\b(artist\s*(?:web)?store|official\s*(?:web)?store|webstore|d2c)\b/i.test(rawText)) return "Artist Webstore";
  if (STORE_EXCLUSIVE_PATTERN.test(rawText)) return "Exclusive Edition";
  if (LIMITED_EDITION_PATTERN.test(rawText)) return "Limited Edition";
  return null;
}

function normalizeVariantLabelForKey(label: string, pressingType: PressingType | null | undefined): string {
  if (!pressingType && /\bblack\b/i.test(label)) {
    return "classic-black";
  }
  return label
    .toLowerCase()
    .replace(/\b(vinyl|lp|12"|7"|10"|180g|edition|pressing|limited|exclusive|record|disc|coloured|colored|colour|color)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function buildVariantKey(
  v: Pick<
    PressingVariant,
    "label" | "pressingType" | "primaryHex" | "isTranslucent" | "patternType" | "finish"
  >,
): string {
  const tierKey =
    v.pressingType === "liquid"
      ? "liquid"
      : v.pressingType === "splatter"
        ? "splatter"
        : v.isTranslucent
          ? "translucent"
          : v.pressingType === "color"
            ? "color"
            : "black";
  const labelNorm = normalizeVariantLabelForKey(v.label, v.pressingType);
  if (tierKey === "black") return "black|classic";
  return [
    tierKey,
    v.patternType ?? "solid",
    v.finish ?? "opaque",
    labelNorm || v.label.toLowerCase().trim(),
    v.primaryHex.toLowerCase(),
  ].join("|");
}

function mergePressingVariants(
  ...lists: Array<PressingVariant[] | undefined>
): PressingVariant[] {
  const map = new Map<string, PressingVariant>();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const v of list) {
      if (!v || !v.label) continue;
      const key = buildVariantKey(v);
      const existing = map.get(key);
      if (!existing) {
        map.set(key, v);
      } else {
        const existingRichness =
          (existing.vaultTag ? 2 : 0) +
          (existing.patternType && existing.patternType !== "solid" ? 2 : 0) +
          ((existing.colors?.length ?? 0) > 1 ? 1 : 0) +
          (existing.pressingPhotoUrl ? 1 : 0) +
          (existing.artUrl ? 1 : 0);
        const nextRichness =
          (v.vaultTag ? 2 : 0) +
          (v.patternType && v.patternType !== "solid" ? 2 : 0) +
          ((v.colors?.length ?? 0) > 1 ? 1 : 0) +
          (v.pressingPhotoUrl ? 1 : 0) +
          (v.artUrl ? 1 : 0);
        if (nextRichness > existingRichness) {
          map.set(key, {
            ...v,
            colors: v.colors?.length ? v.colors : existing.colors,
            patternType: v.patternType ?? existing.patternType,
            finish: v.finish ?? existing.finish,
            pressingPhotoUrl: v.pressingPhotoUrl ?? existing.pressingPhotoUrl,
            artUrl: v.artUrl ?? existing.artUrl,
            vaultTag: v.vaultTag ?? existing.vaultTag,
          });
        } else {
          map.set(key, {
            ...existing,
            colors: existing.colors?.length ? existing.colors : v.colors,
            patternType: existing.patternType ?? v.patternType,
            finish: existing.finish ?? v.finish,
            pressingPhotoUrl: existing.pressingPhotoUrl ?? v.pressingPhotoUrl,
            artUrl: existing.artUrl ?? v.artUrl,
            vaultTag: existing.vaultTag ?? v.vaultTag,
          });
        }
      }
    }
  }
  return Array.from(map.values())
    .sort((a, b) => {
      const sd = getPressingSubScore(b) - getPressingSubScore(a);
      if (sd !== 0) return sd;
      const va = a.vaultTag ? 1 : 0;
      const vb = b.vaultTag ? 1 : 0;
      if (vb !== va) return vb - va;
      return (b.pressingPhotoUrl || b.artUrl ? 1 : 0) - (a.pressingPhotoUrl || a.artUrl ? 1 : 0);
    })
    .slice(0, 18);
}

function makeVariantId(label: string, source: string, idx: number): string {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 28);
  return `${source}-${slug || "pressing"}-${idx}`;
}

function pickHigherPriorityResult(
  a: DiscArtMetadata | null,
  b: DiscArtMetadata | null,
): DiscArtMetadata | null {
  if (!a) return b;
  if (!b) return a;
  const mergedVariants = mergePressingVariants(a.variants, b.variants);
  const rankA = getPressingSubScore({
    pressingType: a.pressingType,
    patternType: a.patternType,
    finish: a.finish,
    isTranslucent: a.isTranslucent,
    primaryHex: a.vinylColorHex,
    label: a.vinylColorLabel,
    colors: a.colors,
    splatterColors: a.splatterColors,
  });
  const rankB = getPressingSubScore({
    pressingType: b.pressingType,
    patternType: b.patternType,
    finish: b.finish,
    isTranslucent: b.isTranslucent,
    primaryHex: b.vinylColorHex,
    label: b.vinylColorLabel,
    colors: b.colors,
    splatterColors: b.splatterColors,
  });
  const preferB =
    rankB > rankA ||
    (rankA === rankB && !a.discArtUrl && Boolean(b.discArtUrl));

  const primary = preferB ? b : a;
  const secondary = preferB ? a : b;
  return {
    ...primary,
    discArtUrl: primary.discArtUrl ?? secondary.discArtUrl,
    pressingPhotoUrl: primary.pressingPhotoUrl ?? secondary.pressingPhotoUrl ?? null,
    colors: primary.colors?.length ? primary.colors : secondary.colors,
    patternType: primary.patternType ?? secondary.patternType,
    finish: primary.finish ?? secondary.finish,
    variants: mergedVariants,
  };
}

function toHttpsUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("http://")) {
    return `https://${trimmed.slice("http://".length)}`;
  }
  if (trimmed.startsWith("https://")) {
    return trimmed;
  }
  return null;
}

async function fetchJsonWithTimeout(
  url: string,
  headers: Record<string, string>,
  timeoutMs = 5500,
): Promise<{ status: number; data: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      headers,
      signal: controller.signal,
    });
    if (!response.ok) {
      return { status: response.status, data: null };
    }
    const data = await response.json();
    return { status: response.status, data };
  } catch {
    return { status: 0, data: null };
  } finally {
    clearTimeout(timer);
  }
}

// Strict 1 req/sec queue for MusicBrainz so burst requests don't trigger 503 busy responses
let mbQueueTail: Promise<void> = Promise.resolve();
let lastMbRequestAt = 0;

function enqueueMusicBrainz<T>(fn: () => Promise<T>): Promise<T> {
  const run = mbQueueTail.then(async () => {
    const elapsed = Date.now() - lastMbRequestAt;
    if (elapsed < 1150) {
      await new Promise((resolve) => setTimeout(resolve, 1150 - elapsed));
    }
    try {
      return await fn();
    } finally {
      lastMbRequestAt = Date.now();
    }
  });
  mbQueueTail = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function cleanReleaseTarget(raw: string): string {
  return raw
    .replace(/[\u2018\u2019\u201A\u201B\u2032\u2035]/g, "'")
    .replace(
      /\s*[\[(](?:(?:\d+\s*(?:year|yr)s?\s*)?(?:deluxe|expanded|complete|anniversary|remaster(?:ed)?|explicit|clean|bonus\s*tracks?|edition|version|single|ep|lp|album|amazon|target|indie|exclusive|vinyl|drop\s*#?\d+|blood\s*records|bad\s*world|record\s*store\s*day|rsd)|(?:\d{1,2}["”']?\s*(?:single|vinyl|lp|inch)))[^\])]*[\])]/gi,
      "",
    )
    .replace(/\s*-\s*(?:single|ep|deluxe edition|remastered|explicit|clean)\s*$/i, "")
    .trim();
}

function primaryArtist(raw: string): string {
  return raw.split(/,|&|\bfeat\.?\b|\bft\.?\b/i)[0].trim();
}

const CENSOR_QUERY_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bf\*+ck/gi, "fuck"],
  [/\bf\*+k/gi, "fuck"],
  [/\bs\*+t/gi, "shit"],
  [/\bb\*+ch/gi, "bitch"],
  [/\ba\*+s?\b/gi, "ass"],
];

function expandReleaseSearchVariants(raw: string): string[] {
  const cleaned = cleanReleaseTarget(raw);
  if (!cleaned) return [];
  const variants = new Set<string>([cleaned]);

  let uncensored = cleaned;
  for (const [pattern, replacement] of CENSOR_QUERY_REPLACEMENTS) {
    uncensored = uncensored.replace(pattern, replacement);
  }
  if (uncensored !== cleaned) {
    variants.add(uncensored);
  }
  // Also try single-star variant if double-star is used, and vice versa
  if (/\*{2,}/.test(cleaned)) {
    variants.add(cleaned.replace(/\*{2,}/g, "*"));
  }
  if (/\bfuck/i.test(cleaned)) {
    variants.add(cleaned.replace(/\bfuck/gi, "f*ck"));
    variants.add(cleaned.replace(/\bfuck/gi, "f**k"));
  }
  return Array.from(variants);
}

function normalizeComparableText(raw: string): string {
  return cleanReleaseTarget(raw)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\(\d+\)\s*$/g, "")
    .replace(/[^a-z0-9*\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeTitleTokens(raw: string): string[] {
  return normalizeComparableText(raw)
    .split(" ")
    .map((t) => t.replace(/^\*+|\*+$/g, (m) => m))
    .filter((t) => t.replace(/\*/g, "").length > 0);
}

function censorTokensMatch(a: string, b: string): boolean {
  if (a === b) return true;
  const aHasStar = a.includes("*");
  const bHasStar = b.includes("*");
  if (!aHasStar && !bHasStar) return false;

  const matchesMask = (masked: string, candidate: string): boolean => {
    const cleanCand = candidate.replace(/\*/g, "");
    if (!cleanCand) return false;
    const escaped = masked
      .split(/\*+/)
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("[a-z0-9*]*");
    return new RegExp(`^${escaped}$`, "i").test(candidate);
  };

  return (aHasStar && matchesMask(a, b)) || (bHasStar && matchesMask(b, a));
}

function stripDiscogsDisambiguation(raw: string): string {
  return raw.replace(/\s*\(\d+\)\s*/g, " ").replace(/\s+/g, " ").trim();
}

const VARIOUS_ARTIST_PATTERN =
  /^(various(?:\s+artists)?|original\s+(?:motion\s+picture\s+)?soundtrack|soundtrack|ost|cast)$/i;

function isCompilationCredit(artist: string): boolean {
  return VARIOUS_ARTIST_PATTERN.test(normalizeComparableText(stripDiscogsDisambiguation(artist)));
}

function artistsRoughlyMatch(expectedArtist: string, actualArtist: string): boolean {
  const exp = normalizeComparableText(stripDiscogsDisambiguation(primaryArtist(expectedArtist))).replace(/\*/g, "");
  const act = normalizeComparableText(stripDiscogsDisambiguation(actualArtist)).replace(/\*/g, "");
  if (!exp) return true;
  if (!act) return false;
  if (exp === act || act.includes(exp) || exp.includes(act)) return true;

  const expTokens = exp.split(" ").filter((t) => t.length >= 2);
  if (expTokens.length === 0) return false;
  const actSet = new Set(act.split(" ").filter(Boolean));
  const matched = expTokens.filter((t) => actSet.has(t)).length;
  return matched / expTokens.length >= 0.8;
}

function strictTitleMatch(expected: string, actual: string): boolean {
  const normExp = normalizeComparableText(expected);
  const normAct = normalizeComparableText(actual);
  if (!normExp || !normAct) return false;
  if (normExp === normAct) return true;

  const expTokens = normalizeTitleTokens(expected);
  const actTokens = normalizeTitleTokens(actual);
  if (expTokens.length === 0 || actTokens.length === 0) return false;

  const expInAct = expTokens.filter((et) =>
    actTokens.some((at) => censorTokensMatch(et, at)),
  ).length;
  const actInExp = actTokens.filter((at) =>
    expTokens.some((et) => censorTokensMatch(at, et)),
  ).length;

  // Both directions must strongly align while bridging censored asterisk tokens (f**king <-> fucking)
  return expInAct / expTokens.length >= 0.85 && actInExp / actTokens.length >= 0.6;
}

function splitDiscogsSearchTitle(rawTitle: string): {
  artistPart: string;
  releasePart: string;
} {
  const idx = rawTitle.indexOf(" - ");
  if (idx === -1) {
    return { artistPart: "", releasePart: rawTitle };
  }
  return {
    artistPart: rawTitle.slice(0, idx),
    releasePart: rawTitle.slice(idx + 3),
  };
}

function discogsReleaseMatchesTarget(
  rawTitle: string | undefined,
  artistTarget: string,
  albumTarget: string,
  trackTarget: string,
  explicitArtists?: string[],
): { matched: boolean; isAlbumMatch: boolean } {
  if (!rawTitle && (!explicitArtists || explicitArtists.length === 0)) {
    return { matched: false, isAlbumMatch: false };
  }

  const { artistPart, releasePart } = splitDiscogsSearchTitle(rawTitle ?? "");
  const artistCandidate =
    explicitArtists && explicitArtists.length > 0
      ? explicitArtists.join(" ")
      : artistPart || rawTitle || "";
  const titleCandidate = explicitArtists ? rawTitle ?? "" : releasePart;

  const isAlbumExact = Boolean(albumTarget && strictTitleMatch(albumTarget, titleCandidate));
  const compilationAllowed = isAlbumExact && isCompilationCredit(artistCandidate);

  if (artistTarget && !compilationAllowed && !artistsRoughlyMatch(artistTarget, artistCandidate)) {
    return { matched: false, isAlbumMatch: false };
  }

  if (isAlbumExact) {
    return { matched: true, isAlbumMatch: true };
  }
  if (trackTarget && strictTitleMatch(trackTarget, titleCandidate)) {
    return { matched: true, isAlbumMatch: false };
  }

  return { matched: false, isAlbumMatch: false };
}

interface DiscogsSearchItem {
  id?: number;
  type?: string;
  master_id?: number;
  cover_image?: string;
  thumb?: string;
  format?: string[];
  label?: string[];
  title?: string;
}

interface DiscogsReleaseDetails {
  title?: string;
  artists?: Array<{ name?: string }>;
  labels?: Array<{ name?: string }>;
  formats?: Array<{ name?: string; text?: string; descriptions?: string[] }>;
  images?: Array<{ type?: string; uri?: string; uri150?: string }>;
  notes?: string;
}

function sanitizeLabelTextForColor(labelText: string): string {
  // Keep Bad World / Rough Trade / indie store context while stripping "Blood Records" so "Blood" doesn't false-tint non-red discs red
  return labelText.replace(/\bblood\s+records\b/gi, "SpecialtyRecords");
}

async function inspectDiscogsRelease(
  releaseId: number,
  headers: Record<string, string>,
  stripPhrase = "",
  expectedMatch?: { artist: string; album: string; title: string },
): Promise<{
  pressing: ParsedPressing | null;
  art: string | null;
  pressingPhotoUrl: string | null;
  formatLabel: string | null;
  score: number;
  matched: boolean;
}> {
  const rel = await fetchJsonWithTimeout(
    `https://api.discogs.com/releases/${releaseId}`,
    headers,
  );
  const relData = rel.data as DiscogsReleaseDetails | null;
  if (!relData) {
    return {
      pressing: null,
      art: null,
      pressingPhotoUrl: null,
      formatLabel: null,
      score: -1000,
      matched: false,
    };
  }

  if (expectedMatch) {
    const artistNames = (relData.artists ?? [])
      .map((a) => stripDiscogsDisambiguation(a.name ?? ""))
      .filter(Boolean);
    const ver = discogsReleaseMatchesTarget(
      relData.title,
      expectedMatch.artist,
      expectedMatch.album,
      expectedMatch.title,
      artistNames,
    );
    if (!ver.matched) {
      return {
        pressing: null,
        art: null,
        pressingPhotoUrl: null,
        formatLabel: null,
        score: -1000,
        matched: false,
      };
    }
  }

  const fmtParts = (relData.formats ?? []).map((f) =>
    [f.name, f.text, ...(f.descriptions ?? [])].filter(Boolean).join(" "),
  );
  const fmtDetails = fmtParts.join(" ");
  const isVinyl = /\b(vinyl|lp|12"|7"|10")\b/i.test(fmtDetails);
  const labelNames = (relData.labels ?? []).map((l) => l.name ?? "").filter(Boolean).join(" ");
  const notesSafe = stripPhrase
    ? (relData.notes ?? "").replace(new RegExp(stripPhrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), " ")
    : relData.notes ?? "";
  const colorSafeNotes = sanitizeLabelTextForColor(notesSafe);
  const colorInput = `${fmtDetails} ${colorSafeNotes}`.trim();
  const scoreInput = `${fmtDetails} ${labelNames} ${notesSafe}`.trim();

  const pressing = isVinyl
    ? detectSpecialPressing(colorInput, { includeDiscogsPicToken: true })
    : null;

  const primaryImg =
    relData.images?.find((img) => img.type === "primary") ?? relData.images?.[0];
  const imgUrl = toHttpsUrl(primaryImg?.uri) ?? toHttpsUrl(primaryImg?.uri150);
  const validArt = imgUrl && !imgUrl.includes("spacer.gif") ? imgUrl : null;

  const secondaryImg = relData.images?.find((img) => img.type === "secondary");
  const secondaryUrl = toHttpsUrl(secondaryImg?.uri) ?? toHttpsUrl(secondaryImg?.uri150);
  const pressingPhotoUrl =
    secondaryUrl && !secondaryUrl.includes("spacer.gif") ? secondaryUrl : null;

  const formatLabel = fmtParts[0]?.trim() || null;
  const score = scorePressingCandidate(
    pressing,
    scoreInput,
    Boolean(validArt || pressingPhotoUrl),
    Boolean(expectedMatch?.album),
  );

  return { pressing, art: validArt, pressingPhotoUrl, formatLabel, score, matched: true };
}

async function lookupViaDiscogsApi(
  artist: string,
  title: string,
  album: string,
  fast = false,
): Promise<DiscArtMetadata | null> {
  const token = process.env.DISCOGS_TOKEN?.trim();
  if (!token) return null;

  const artistTarget = primaryArtist(artist);
  const cleanAlbum = cleanReleaseTarget(album);
  const cleanTitle = cleanReleaseTarget(title);
  const targetRelease = cleanAlbum || cleanTitle;
  const titleVariants = expandReleaseSearchVariants(targetRelease);
  const query = [artistTarget, titleVariants[0] ?? targetRelease].filter(Boolean).join(" ");
  if (!query) return null;

  const reqTimeout = fast ? 3400 : 4200;
  const headers = {
    Authorization: `Discogs token=${token}`,
    "User-Agent": "AIRROOM/1.0 (+https://github.com/CloverFieldsMods)",
  };

  // Query structured artist + release_title across primary & uncensored variants, plus master releases
  const primarySearchUrls: string[] = [];
  for (const variant of titleVariants.slice(0, fast ? 1 : 2)) {
    primarySearchUrls.push(
      artistTarget
        ? `https://api.discogs.com/database/search?artist=${encodeURIComponent(artistTarget)}&release_title=${encodeURIComponent(variant)}&type=release&format=Vinyl&per_page=50`
        : `https://api.discogs.com/database/search?release_title=${encodeURIComponent(variant)}&type=release&format=Vinyl&per_page=50`,
    );
  }
  const masterSearchUrl = artistTarget
    ? `https://api.discogs.com/database/search?artist=${encodeURIComponent(artistTarget)}&release_title=${encodeURIComponent(titleVariants[0] ?? targetRelease)}&type=master&per_page=15`
    : `https://api.discogs.com/database/search?release_title=${encodeURIComponent(titleVariants[0] ?? targetRelease)}&type=master&per_page=15`;

  const [primaryResponses, masterRes] = await Promise.all([
    Promise.all(primarySearchUrls.map((u) => fetchJsonWithTimeout(u, headers, reqTimeout))),
    fetchJsonWithTimeout(masterSearchUrl, headers, reqTimeout),
  ]);

  const seenReleaseIds = new Set<number>();
  const collectedReleases: DiscogsSearchItem[] = [];
  const pushItems = (items: DiscogsSearchItem[] | undefined) => {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      if (typeof item.id === "number") {
        if (seenReleaseIds.has(item.id)) continue;
        seenReleaseIds.add(item.id);
      }
      collectedReleases.push(item);
    }
  };

  for (const r of primaryResponses) {
    pushItems((r.data as { results?: DiscogsSearchItem[] } | null)?.results);
  }
  const masterItems =
    (masterRes.data as { results?: DiscogsSearchItem[] } | null)?.results ?? [];

  const filterVerified = (items: DiscogsSearchItem[]) =>
    items
      .map((item) => ({
        item,
        match: discogsReleaseMatchesTarget(
          item.title,
          artistTarget,
          cleanAlbum,
          cleanTitle,
        ),
      }))
      .filter((entry) => entry.match.matched);

  let verifiedReleases = filterVerified(collectedReleases);
  const hasTier4InInitial = verifiedReleases.some((entry) => {
    const fmt = [...(entry.item.format ?? [])].join(" ");
    return detectSpecialPressing(fmt, { includeDiscogsPicToken: true })?.pressingType === "liquid";
  });
  const hasSplatterInInitial = verifiedReleases.some((entry) => {
    const fmt = [...(entry.item.format ?? [])].join(" ");
    return detectSpecialPressing(fmt, { includeDiscogsPicToken: true })?.pressingType === "splatter";
  });

  // Pass 2: If no liquid or splatter pressing was found yet (or initial search missed censored/punctuation titles),
  // query Discogs artist vinyl catalog, liquid, and splatter endpoints while respecting Discogs rate limits
  const splatterCandidateItems: DiscogsSearchItem[] = [];
  if (
    (!fast || (verifiedReleases.length === 0 && !masterItems.length)) &&
    (verifiedReleases.length === 0 || !hasTier4InInitial || !hasSplatterInInitial)
  ) {
    const specialtyQueryTitle = titleVariants[titleVariants.length - 1] ?? targetRelease;
    const specialtyRequests: Array<{ url: string; isSplatterQuery?: boolean }> = [];
    if (artistTarget && !fast) {
      specialtyRequests.push({
        url: `https://api.discogs.com/database/search?artist=${encodeURIComponent(artistTarget)}&type=release&format=Vinyl&per_page=50`,
      });
    }
    if (verifiedReleases.length === 0) {
      specialtyRequests.push({
        url: `https://api.discogs.com/database/search?q=${encodeURIComponent(`${artistTarget} ${specialtyQueryTitle}`)}&type=release&format=Vinyl&per_page=50`,
      });
    } else if (!fast) {
      if (!hasTier4InInitial) {
        specialtyRequests.push({
          url: `https://api.discogs.com/database/search?q=${encodeURIComponent(`${artistTarget} ${specialtyQueryTitle} liquid`)}&type=release&format=Vinyl&per_page=25`,
        });
      }
      if (!hasSplatterInInitial) {
        specialtyRequests.push({
          url: `https://api.discogs.com/database/search?q=${encodeURIComponent(`${artistTarget} ${specialtyQueryTitle} splatter`)}&type=release&format=Vinyl&per_page=25`,
          isSplatterQuery: true,
        });
      }
    }

    if (specialtyRequests.length > 0) {
      const specialtyResponses = await Promise.all(
        specialtyRequests.map(async (req) => ({
          isSplatterQuery: Boolean(req.isSplatterQuery),
          res: await fetchJsonWithTimeout(req.url, headers, reqTimeout),
        })),
      );
      for (const { isSplatterQuery, res: sr } of specialtyResponses) {
        const items = (sr.data as { results?: DiscogsSearchItem[] } | null)?.results;
        pushItems(items);
        if (isSplatterQuery && Array.isArray(items)) {
          for (const entry of filterVerified(items)) {
            splatterCandidateItems.push(entry.item);
          }
        }
      }
      verifiedReleases = filterVerified(collectedReleases);
    }
  }

  const verifiedMasters = filterVerified(masterItems);
  if (verifiedReleases.length === 0 && verifiedMasters.length === 0) {
    return null;
  }

  const preferAlbum = Boolean(cleanAlbum);
  const stripSafe = `${artist} ${title} ${album}`.trim();

  const itemScoreText = (item: DiscogsSearchItem) =>
    [...(item.format ?? []), ...(item.label ?? [])].join(" ");

  const ranked = [...verifiedReleases]
    .sort((a, b) => {
      if (a.match.isAlbumMatch !== b.match.isAlbumMatch) {
        return a.match.isAlbumMatch ? -1 : 1;
      }
      const aFormatText = [...(a.item.format ?? [])].join(" ");
      const bFormatText = [...(b.item.format ?? [])].join(" ");
      const aArt = Boolean(
        (toHttpsUrl(a.item.cover_image) ?? toHttpsUrl(a.item.thumb))?.includes("spacer.gif") === false,
      );
      const bArt = Boolean(
        (toHttpsUrl(b.item.cover_image) ?? toHttpsUrl(b.item.thumb))?.includes("spacer.gif") === false,
      );
      const aPressing = detectSpecialPressing(aFormatText, { includeDiscogsPicToken: true });
      const bPressing = detectSpecialPressing(bFormatText, { includeDiscogsPicToken: true });
      return (
        scorePressingCandidate(bPressing, itemScoreText(b.item), bArt, preferAlbum) -
        scorePressingCandidate(aPressing, itemScoreText(a.item), aArt, preferAlbum)
      );
    })
    .map((entry) => entry.item);

  let bestPressing: ParsedPressing | null = null;
  let bestScore = -1;
  let bestArt: string | null = null;
  let bestPhoto: string | null = null;
  let bestFormat: string | null = null;
  let masterId: number | undefined;

  for (const m of verifiedMasters) {
    const candidateId =
      typeof m.item.master_id === "number" && m.item.master_id > 0
        ? m.item.master_id
        : typeof m.item.id === "number" && m.item.id > 0
          ? m.item.id
          : undefined;
    if (candidateId) {
      masterId = candidateId;
      break;
    }
  }

  const discogsVariants: PressingVariant[] = [];
  let varSeq = 0;

  const pushDetectedVariant = (
    pressing: ParsedPressing,
    sourceTag: string,
    format: string,
    vaultTag: string | null,
    artUrl: string | null,
    pressingPhotoUrl: string | null = null,
  ) => {
    discogsVariants.push({
      id: makeVariantId(pressing.label, sourceTag, varSeq++),
      label: pressing.label,
      pressingType: pressing.pressingType,
      primaryHex: pressing.primaryHex,
      secondaryHex: pressing.secondaryHex,
      ...(pressing.colors ? { colors: pressing.colors } : {}),
      ...(pressing.patternType ? { patternType: pressing.patternType } : {}),
      ...(pressing.finish ? { finish: pressing.finish } : {}),
      ...(pressing.splatterColors ? { splatterColors: pressing.splatterColors } : {}),
      ...(pressing.splatterStyle ? { splatterStyle: pressing.splatterStyle } : {}),
      ...(typeof pressing.isTranslucent === "boolean"
        ? { isTranslucent: pressing.isTranslucent }
        : {}),
      format,
      vaultTag,
      artUrl,
      ...(pressingPhotoUrl ? { pressingPhotoUrl } : {}),
      source: "discogs",
    });
  };

  for (const item of ranked) {
    if (!masterId && typeof item.master_id === "number" && item.master_id > 0) {
      masterId = item.master_id;
    }
    const formatText = [...(item.format ?? [])].join(" ");
    const detected = detectSpecialPressing(formatText, {
      includeDiscogsPicToken: true,
    });
    const cover = toHttpsUrl(item.cover_image) ?? toHttpsUrl(item.thumb);
    const validCover = cover && !cover.includes("spacer.gif") ? cover : null;

    if (!bestArt && validCover) {
      bestArt = validCover;
      bestFormat = Array.isArray(item.format) ? item.format.slice(0, 3).join(" · ") : null;
    }

    const scoreRaw = itemScoreText(item);
    const candidateScore = scorePressingCandidate(
      detected,
      scoreRaw,
      Boolean(validCover),
      preferAlbum,
    );

    if (detected) {
      pushDetectedVariant(
        detected,
        "discogs",
        Array.isArray(item.format) && item.format.length > 0
          ? item.format.slice(0, 3).join(" · ")
          : "Vinyl LP",
        extractVaultTag(scoreRaw),
        validCover,
      );
    } else if (
      isBlackOnlyPressing(formatText) ||
      (/\b(vinyl|lp)\b/i.test(formatText) && !isPictureDiscText(formatText, true))
    ) {
      discogsVariants.push({
        id: makeVariantId("classic-black-180g", "discogs", varSeq++),
        label: /\b180g\b/i.test(formatText) ? "180g Black Vinyl" : "Classic Black Vinyl",
        pressingType: null,
        primaryHex: "#16121F",
        secondaryHex: null,
        colors: ["#16121F"],
        patternType: "solid",
        finish: "opaque",
        isTranslucent: false,
        format: Array.isArray(item.format) && item.format.length > 0
          ? item.format.slice(0, 3).join(" · ")
          : "Vinyl LP",
        vaultTag: extractVaultTag(scoreRaw),
        artUrl: validCover,
        source: "discogs",
      });
    }

    if (detected && candidateScore > bestScore) {
      bestPressing = detected;
      bestScore = candidateScore;
      if (validCover) bestArt = validCover;
      bestFormat = Array.isArray(item.format) ? item.format.slice(0, 3).join(" · ") : null;
    }
  }

  // Inspect verified Master Versions (up to 100) where special & store-exclusive pressings are listed
  if (masterId && (!bestPressing || bestPressing.pressingType !== "liquid")) {
    const versionsRes = await fetchJsonWithTimeout(
      `https://api.discogs.com/masters/${masterId}/versions?format=Vinyl&per_page=100`,
      headers,
      reqTimeout,
    );
    const versions = (
      versionsRes.data as {
        versions?: Array<{
          id?: number;
          format?: string;
          label?: string;
          title?: string;
          thumb?: string;
        }>;
      } | null
    )?.versions;

    if (Array.isArray(versions) && versions.length > 0) {
      const matchingVersions = versions.filter(
        (v) =>
          !v.title ||
          strictTitleMatch(targetRelease, v.title) ||
          (cleanTitle && strictTitleMatch(cleanTitle, v.title)),
      );
      const scoredVersions = matchingVersions
        .map((v) => {
          const text = `${v.format ?? ""}`;
          const pressing = detectSpecialPressing(text, {
            includeDiscogsPicToken: true,
          });
          return {
            v,
            pressing,
            score: scorePressingCandidate(
              pressing,
              `${text} ${v.label ?? ""}`,
              Boolean(v.thumb),
              preferAlbum,
            ),
          };
        })
        .filter((entry) => entry.pressing !== null)
        .sort((a, b) => b.score - a.score);

      for (const mv of scoredVersions.slice(0, 14)) {
        if (!mv.pressing) continue;
        const thumbUrl = toHttpsUrl(mv.v.thumb);
        pushDetectedVariant(
          mv.pressing,
          "discogs-mv",
          mv.v.format?.trim() || "Vinyl LP",
          extractVaultTag(`${mv.v.format ?? ""} ${mv.v.label ?? ""}`),
          thumbUrl && !thumbUrl.includes("spacer.gif") ? thumbUrl : null,
        );
      }

      if (!fast) {
        // Also inspect master versions tagged Limited Edition / Exclusive / Deluxe even when summary omits color text
        const deepNoteCandidates = matchingVersions
          .filter((v) => {
            if (!v.id) return false;
            const summaryText = `${v.format ?? ""} ${v.label ?? ""}`;
            return (
              LIMITED_EDITION_PATTERN.test(summaryText) ||
              STORE_EXCLUSIVE_PATTERN.test(summaryText) ||
              GENERIC_COLORED_PATTERN.test(summaryText)
            );
          })
          .slice(0, 4);

        const combinedToInspect: Array<{ id: number; format?: string; label?: string; pressing: ParsedPressing | null; score: number }> = [];
        const seenVersionIds = new Set<number>();
        for (const sv of scoredVersions.slice(0, 3)) {
          if (sv.v.id && !seenVersionIds.has(sv.v.id)) {
            seenVersionIds.add(sv.v.id);
            combinedToInspect.push({
              id: sv.v.id,
              format: sv.v.format,
              label: sv.v.label,
              pressing: sv.pressing,
              score: sv.score,
            });
          }
        }
        for (const dv of deepNoteCandidates) {
          if (dv.id && !seenVersionIds.has(dv.id) && combinedToInspect.length < 5) {
            seenVersionIds.add(dv.id);
            combinedToInspect.push({
              id: dv.id,
              format: dv.format,
              label: dv.label,
              pressing: null,
              score: 0,
            });
          }
        }

        if (combinedToInspect.length > 0) {
          const versionInspections = await Promise.all(
            combinedToInspect.map(async (candidate) => {
              const details = await inspectDiscogsRelease(
                candidate.id,
                headers,
                stripSafe,
                { artist: artistTarget, album: cleanAlbum, title: cleanTitle },
              );
              return { candidate, details };
            }),
          );
          for (const row of versionInspections) {
            if (!row || !row.details.matched) continue;
            const { candidate, details } = row;
            const resolvedPressing = details.pressing ?? candidate.pressing;
            const resolvedScore = Math.max(details.score, candidate.score);
            if (details.pressingPhotoUrl && !bestPhoto) {
              bestPhoto = details.pressingPhotoUrl;
            }
            if (resolvedPressing) {
              pushDetectedVariant(
                resolvedPressing,
                "discogs-rel",
                details.formatLabel || candidate.format || "Vinyl LP",
                extractVaultTag(`${details.formatLabel ?? ""} ${candidate.label ?? ""}`),
                details.art,
                details.pressingPhotoUrl,
              );
            }
            if (resolvedPressing && resolvedScore > bestScore) {
              bestPressing = resolvedPressing;
              bestScore = resolvedScore;
              if (details.art) bestArt = details.art;
              if (details.pressingPhotoUrl) bestPhoto = details.pressingPhotoUrl;
              if (details.formatLabel) bestFormat = details.formatLabel;
            }
          }
        }
      }
    }
  }

  // Inspect top verified splatter-search or ranked releases in parallel for notes/labels like liquid-fill or splatter
  if (!fast && (!bestPressing || (bestPressing.pressingType !== "liquid" && bestPressing.pressingType !== "splatter"))) {
    const inspectCandidates: DiscogsSearchItem[] = [];
    const seenInspectIds = new Set<number>();
    for (const cand of [...splatterCandidateItems, ...ranked]) {
      if (!cand.id || seenInspectIds.has(cand.id)) continue;
      seenInspectIds.add(cand.id);
      inspectCandidates.push(cand);
      if (inspectCandidates.length >= 3) break;
    }

    const inspectedRows = await Promise.all(
      inspectCandidates.map(async (candidate) => {
        if (!candidate.id) return null;
        const details = await inspectDiscogsRelease(
          candidate.id,
          headers,
          stripSafe,
          { artist: artistTarget, album: cleanAlbum, title: cleanTitle },
        );
        return { candidate, details };
      }),
    );

    for (const row of inspectedRows) {
      if (!row || !row.details.matched) continue;
      const { candidate, details } = row;
      if (details.art && !bestArt) bestArt = details.art;
      if (details.pressingPhotoUrl && !bestPhoto) bestPhoto = details.pressingPhotoUrl;
      if (details.pressing) {
        pushDetectedVariant(
          details.pressing,
          "discogs-det",
          details.formatLabel || "Vinyl LP",
          extractVaultTag(`${details.formatLabel ?? ""} ${(candidate.label ?? []).join(" ")}`),
          details.art,
          details.pressingPhotoUrl,
        );
      }
      if (details.pressing && details.score > bestScore) {
        bestPressing = details.pressing;
        bestScore = details.score;
        if (details.art) bestArt = details.art;
        if (details.pressingPhotoUrl) bestPhoto = details.pressingPhotoUrl;
        if (details.formatLabel) bestFormat = details.formatLabel;
      }
    }
  }

  if (!bestArt && !bestPressing) return null;

  const variants = mergePressingVariants(discogsVariants);
  return {
    discArtUrl: bestArt,
    ...(bestPhoto ? { pressingPhotoUrl: bestPhoto } : {}),
    vinylColorHex: bestPressing?.primaryHex ?? null,
    vinylSecondaryHex: bestPressing?.secondaryHex ?? null,
    ...(bestPressing?.colors ? { colors: bestPressing.colors } : {}),
    ...(bestPressing?.patternType ? { patternType: bestPressing.patternType } : {}),
    ...(bestPressing?.finish ? { finish: bestPressing.finish } : {}),
    ...(bestPressing?.splatterColors ? { splatterColors: bestPressing.splatterColors } : {}),
    ...(bestPressing?.splatterStyle ? { splatterStyle: bestPressing.splatterStyle } : {}),
    ...(typeof bestPressing?.isTranslucent === "boolean"
      ? { isTranslucent: bestPressing.isTranslucent }
      : {}),
    vinylColorLabel: bestPressing?.label ?? null,
    pressingType: bestPressing?.pressingType ?? null,
    pressingFormat: bestFormat,
    source: "discogs",
    ...(variants.length > 0 ? { variants } : {}),
  };
}

const MB_USER_AGENT = "AIRROOMRadio/1.2 (https://airroom.app; contact@airroom.app)";

interface MusicBrainzRelease {
  id?: string;
  disambiguation?: string;
  title?: string;
  "artist-credit"?: Array<{ name?: string; artist?: { name?: string } }>;
  media?: Array<{ format?: string }>;
  "label-info"?: Array<{ label?: { name?: string } }>;
}

async function queryMusicBrainzReleases(
  luceneQuery: string,
  limit = 100,
): Promise<MusicBrainzRelease[]> {
  const headers = {
    "User-Agent": MB_USER_AGENT,
    Accept: "application/json",
  };
  const mbUrl = `https://musicbrainz.org/ws/2/release/?query=${encodeURIComponent(
    luceneQuery,
  )}&fmt=json&limit=${limit}`;

  const retryDelays = [1600, 3000];
  for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
    const mbRes = await enqueueMusicBrainz(() =>
      fetchJsonWithTimeout(mbUrl, headers, 7000),
    );
    if (mbRes.status === 200) {
      const releases = (mbRes.data as { releases?: MusicBrainzRelease[] } | null)
        ?.releases;
      return Array.isArray(releases) ? releases : [];
    }
    if ((mbRes.status === 503 || mbRes.status === 429) && attempt < retryDelays.length) {
      await new Promise((resolve) => setTimeout(resolve, retryDelays[attempt]));
      continue;
    }
    return [];
  }
  return [];
}

async function lookupViaMusicBrainz(
  artist: string,
  title: string,
  album: string,
): Promise<DiscArtMetadata | null> {
  const cleanArtist = primaryArtist(artist);
  const cleanAlbum = cleanReleaseTarget(album);
  const cleanTitle = cleanReleaseTarget(title);
  const releaseTarget = cleanAlbum || cleanTitle;
  if (!releaseTarget) return null;

  const mbTitleQueries = expandReleaseSearchVariants(releaseTarget).map((v) =>
    `"${v.replace(/"/g, '\\"')}"`,
  );
  const queryParts: string[] = [];
  if (cleanArtist) queryParts.push(`artist:"${cleanArtist.replace(/"/g, '\\"')}"`);
  queryParts.push(
    mbTitleQueries.length > 1
      ? `release:(${mbTitleQueries.join(" OR ")})`
      : `release:${mbTitleQueries[0]}`,
  );

  const mbMatchesTarget = (rel: MusicBrainzRelease, target: string): boolean => {
    if (!rel.title || !strictTitleMatch(target, rel.title)) return false;
    const credits = (rel["artist-credit"] ?? [])
      .map((c) => c.name || c.artist?.name || "")
      .filter(Boolean)
      .join(" ");
    const compilationAllowed = Boolean(cleanAlbum && strictTitleMatch(cleanAlbum, rel.title) && isCompilationCredit(credits));
    if (cleanArtist && credits && !compilationAllowed && !artistsRoughlyMatch(cleanArtist, credits)) {
      return false;
    }
    return true;
  };

  const releases = (await queryMusicBrainzReleases(queryParts.join(" AND "), 100)).filter((r) =>
    mbMatchesTarget(r, releaseTarget),
  );

  const scoreRelease = (rel: MusicBrainzRelease) => {
    const formats = (rel.media ?? []).map((m) => m.format ?? "");
    const vinylFormats = formats.filter((f) => /vinyl|lp|12"|7"|10"/i.test(f));
    const formatText = vinylFormats.join(" ");
    const disamb = (rel.disambiguation ?? "").replace(/\bblu-?ray\b/gi, " ");
    const labels = (rel["label-info"] ?? [])
      .map((l) => l.label?.name ?? "")
      .filter(Boolean)
      .join(" ");
    // Never include record label names in color detection (labels like "Cherrytree" or "Blue Note" are not vinyl colors)
    const colorSafeInput = sanitizeLabelTextForColor(`${disamb} ${formatText}`);
    const isVinyl =
      vinylFormats.length > 0 ||
      /\b(vinyl|splatter|liquid[\s-]?fill(?:ed)?)\b/i.test(disamb);
    const isMedium = formats.some((f) => /cd|vinyl/i.test(f));

    // Only inspect disambiguation + vinyl formatText (never release title or record label) so words like "Liquid" or "Cherrytree" don't false-trigger
    const pressing = isVinyl ? detectSpecialPressing(colorSafeInput) : null;
    const isBlack = isVinyl && !pressing && isBlackOnlyPressing(disamb);

    let priority = 0;
    if (pressing) {
      priority += scorePressingCandidate(pressing, `${disamb} ${formatText} ${labels}`, false, Boolean(cleanAlbum));
    } else if (isVinyl && !isBlack) {
      priority += 55;
    } else if (isBlack) {
      priority += 15;
    } else if (isMedium) {
      priority += 25;
    }

    return {
      rel,
      isVinyl,
      pressing,
      priority,
      primaryFormat: vinylFormats[0] ?? formats.find(Boolean) ?? null,
    };
  };

  let scoredReleases = releases.map(scoreRelease).sort((a, b) => b.priority - a.priority);
  const topTierAfterAlbum = scoredReleases[0]?.pressing?.pressingType ?? null;

  // If album had no liquid/splatter pressing and track title differs, also check the single release
  if (
    topTierAfterAlbum !== "liquid" &&
    topTierAfterAlbum !== "splatter" &&
    cleanTitle &&
    cleanTitle.toLowerCase() !== releaseTarget.toLowerCase()
  ) {
    const titleParts: string[] = [];
    if (cleanArtist) titleParts.push(`artist:"${cleanArtist}"`);
    titleParts.push(`release:"${cleanTitle}"`);
    const singleReleases = (
      await queryMusicBrainzReleases(titleParts.join(" AND "), 50)
    ).filter((r) => mbMatchesTarget(r, cleanTitle));
    if (singleReleases.length > 0) {
      const existingIds = new Set(releases.map((r) => r.id));
      for (const sr of singleReleases) {
        if (sr.id && !existingIds.has(sr.id)) {
          releases.push(sr);
        }
      }
      scoredReleases = releases.map(scoreRelease).sort((a, b) => b.priority - a.priority);
    }
  }

  const topTierBeforeSpecialQuery = scoredReleases[0]?.pressing?.pressingType ?? null;

  // Targeted special-pressing query in case the album has 100+ editions and special pressings sat past page 1
  if (
    cleanArtist &&
    topTierBeforeSpecialQuery !== "liquid" &&
    topTierBeforeSpecialQuery !== "splatter"
  ) {
    const specialQuery = `artist:"${cleanArtist}" AND comment:(liquid OR "liquid-filled" OR "blood-filled" OR "water-filled" OR splatter)`;
    const specialReleases = await queryMusicBrainzReleases(specialQuery, 50);
    const matchingSpecials = specialReleases.filter(
      (r) =>
        mbMatchesTarget(r, releaseTarget) ||
        (Boolean(cleanTitle) && mbMatchesTarget(r, cleanTitle)),
    );
    if (matchingSpecials.length > 0) {
      const existingIds = new Set(releases.map((r) => r.id));
      for (const sp of matchingSpecials) {
        if (sp.id && !existingIds.has(sp.id)) {
          releases.push(sp);
        }
      }
      scoredReleases = releases.map(scoreRelease).sort((a, b) => b.priority - a.priority);
    }
  }

  if (scoredReleases.length === 0) return null;

  const topSpecial = scoredReleases.find((item) => item.pressing !== null);
  const detectedPressing = topSpecial?.pressing ?? null;
  const pressingFormat =
    topSpecial?.primaryFormat ??
    scoredReleases.find((item) => item.primaryFormat)?.primaryFormat ??
    null;

  // Fetch Cover Art Archive for top candidates in parallel (preferring Medium scan for picture discs)
  const headers = {
    "User-Agent": MB_USER_AGENT,
  };
  let discArtUrl: string | null = null;
  const caaResults = await Promise.all(
    scoredReleases.slice(0, 3).map(async (item) => {
      const relId = item.rel.id;
      if (!relId) return null;
      const caaRes = await fetchJsonWithTimeout(
        `https://coverartarchive.org/release/${encodeURIComponent(relId)}`,
        headers,
        3400,
      );
      const images = (
        caaRes.data as {
          images?: Array<{
            types?: string[];
            image?: string;
            thumbnails?: {
              large?: string;
              small?: string;
              "500"?: string;
              "250"?: string;
            };
          }>;
        } | null
      )?.images;

      if (!Array.isArray(images) || images.length === 0) return null;

      const mediumImg = images.find((img) =>
        (img.types ?? []).some((t) => /medium/i.test(t)),
      );
      const frontImg =
        images.find((img) => (img.types ?? []).some((t) => /front/i.test(t))) ??
        images[0];
      const picked = mediumImg ?? frontImg;
      return (
        toHttpsUrl(picked?.thumbnails?.["500"]) ??
        toHttpsUrl(picked?.thumbnails?.large) ??
        toHttpsUrl(picked?.image) ??
        toHttpsUrl(picked?.thumbnails?.small)
      );
    }),
  );
  discArtUrl = caaResults.find((u) => Boolean(u)) ?? null;

  if (!discArtUrl && !detectedPressing) return null;

  const mbVariants: PressingVariant[] = [];
  let mbIdx = 0;
  for (const sr of scoredReleases.slice(0, 14)) {
    if (!sr.pressing) continue;
    const rawContext = `${sr.rel.disambiguation ?? ""} ${(sr.rel["label-info"] ?? []).map((l) => l.label?.name ?? "").join(" ")}`;
    mbVariants.push({
      id: makeVariantId(sr.pressing.label, "mb", mbIdx++),
      label: sr.pressing.label,
      pressingType: sr.pressing.pressingType,
      primaryHex: sr.pressing.primaryHex,
      secondaryHex: sr.pressing.secondaryHex,
      ...(sr.pressing.colors ? { colors: sr.pressing.colors } : {}),
      ...(sr.pressing.patternType ? { patternType: sr.pressing.patternType } : {}),
      ...(sr.pressing.finish ? { finish: sr.pressing.finish } : {}),
      ...(sr.pressing.splatterColors ? { splatterColors: sr.pressing.splatterColors } : {}),
      ...(sr.pressing.splatterStyle ? { splatterStyle: sr.pressing.splatterStyle } : {}),
      ...(typeof sr.pressing.isTranslucent === "boolean"
        ? { isTranslucent: sr.pressing.isTranslucent }
        : {}),
      format: sr.primaryFormat ?? "Vinyl LP",
      vaultTag: extractVaultTag(rawContext),
      artUrl: discArtUrl,
      source: "musicbrainz",
    });
  }
  const mergedMbVariants = mergePressingVariants(mbVariants);

  return {
    discArtUrl,
    vinylColorHex: detectedPressing?.primaryHex ?? null,
    vinylSecondaryHex: detectedPressing?.secondaryHex ?? null,
    ...(detectedPressing?.colors ? { colors: detectedPressing.colors } : {}),
    ...(detectedPressing?.patternType ? { patternType: detectedPressing.patternType } : {}),
    ...(detectedPressing?.finish ? { finish: detectedPressing.finish } : {}),
    ...(detectedPressing?.splatterColors ? { splatterColors: detectedPressing.splatterColors } : {}),
    ...(detectedPressing?.splatterStyle ? { splatterStyle: detectedPressing.splatterStyle } : {}),
    ...(typeof detectedPressing?.isTranslucent === "boolean"
      ? { isTranslucent: detectedPressing.isTranslucent }
      : {}),
    vinylColorLabel: detectedPressing?.label ?? null,
    pressingType: detectedPressing?.pressingType ?? null,
    pressingFormat,
    source: "musicbrainz",
    ...(mergedMbVariants.length > 0 ? { variants: mergedMbVariants } : {}),
  };
}

let cachedAi: GoogleGenAI | null = null;
let cachedAiKey: string | undefined;
let webSearchBlockedUntil = 0;

function getAi(): GoogleGenAI {
  const key = process.env.GEMINI_API_KEY;
  if (!cachedAi || cachedAiKey !== key) {
    cachedAiKey = key;
    cachedAi = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: { "User-Agent": "aistudio-build" },
      },
    });
  }
  return cachedAi;
}

function mapGroundedPressingCandidate(item: {
  editionName?: string;
  pressingType?: string;
  patternType?: string;
  finish?: string;
  colors?: string[];
  description?: string;
}): { pressing: ParsedPressing; vaultTag: string | null } | null {
  const descText = [item.editionName, item.description].filter(Boolean).join(" ").trim();
  const rawColorText = Array.isArray(item.colors) ? item.colors.join(" & ") : "";
  const combinedText = `${descText} ${rawColorText}`.trim();
  if (!combinedText) return null;

  const detected = detectSpecialPressing(combinedText);
  const resolvedColors = rawColorText
    ? extractOrderedPatternColors(rawColorText, true, true).map((c) => c.hex)
    : [];

  const validPattern: PatternType | null =
    item.patternType === "solid" ||
    item.patternType === "marble" ||
    item.patternType === "swirl" ||
    item.patternType === "split" ||
    item.patternType === "pinwheel" ||
    item.patternType === "color-in-color" ||
    item.patternType === "splatter" ||
    item.patternType === "liquid"
      ? item.patternType
      : null;

  const validFinish: FinishType | null =
    item.finish === "opaque" ||
    item.finish === "translucent" ||
    item.finish === "clear" ||
    item.finish === "smoke" ||
    item.finish === "frosted" ||
    item.finish === "milky" ||
    item.finish === "metallic"
      ? item.finish
      : null;

  const pressingType: PressingType | null =
    detected?.pressingType ??
    (item.pressingType === "liquid" ||
    item.pressingType === "splatter" ||
    item.pressingType === "color"
      ? item.pressingType
      : null);

  if (!pressingType) return null;

  const colors =
    detected?.colors && detected.colors.length >= resolvedColors.length
      ? detected.colors
      : resolvedColors.length > 0
        ? resolvedColors
        : detected?.primaryHex
          ? [detected.primaryHex]
          : [];

  if (colors.length === 0 && !detected?.primaryHex) return null;

  const patternType: PatternType =
    detected?.patternType && detected.patternType !== "solid"
      ? detected.patternType
      : validPattern ??
        (pressingType === "liquid"
          ? "liquid"
          : pressingType === "splatter"
            ? "splatter"
            : "solid");

  const finish: FinishType =
    validFinish ?? detected?.finish ?? detectFinishType(combinedText, colors[0] ?? detected?.primaryHex);

  const isTranslucent =
    detected?.isTranslucent ||
    finish === "clear" ||
    finish === "translucent" ||
    finish === "smoke" ||
    finish === "frosted" ||
    finish === "milky" ||
    (colors[0]?.toUpperCase() === "#CFE2F4");

  const label =
    item.description?.trim().slice(0, 80) ||
    detected?.label ||
    "Official Colored Vinyl";

  const splatterColors =
    pressingType === "splatter"
      ? detected?.splatterColors ?? (colors.length > 1 ? colors.slice(1) : colors)
      : null;

  const pressing: ParsedPressing = {
    pressingType,
    primaryHex: detected?.primaryHex ?? colors[0],
    secondaryHex: detected?.secondaryHex ?? colors[1] ?? null,
    colors: colors.length > 0 ? colors : [detected?.primaryHex ?? "#7C3AED"],
    patternType,
    finish,
    splatterColors,
    splatterStyle: detected?.splatterStyle ?? (pressingType === "splatter" ? "streaks" : null),
    isTranslucent,
    label,
    isSpecific: true,
  };

  return {
    pressing,
    vaultTag: extractVaultTag(`${item.editionName ?? ""} ${combinedText}`),
  };
}

async function lookupSpecialPressingViaWebSearch(
  artist: string,
  title: string,
  album: string,
): Promise<DiscArtMetadata | null> {
  if (!process.env.GEMINI_API_KEY || Date.now() < webSearchBlockedUntil) {
    return null;
  }

  const releaseTarget = cleanReleaseTarget(album) || cleanReleaseTarget(title);
  const trackTarget = cleanReleaseTarget(title);
  const artistTarget = primaryArtist(artist);
  if (!artistTarget || !releaseTarget) return null;

  const searchVariants = expandReleaseSearchVariants(releaseTarget);
  const searchLabelNames = searchVariants.map((v) => `"${v}"`).join(" OR ");

  try {
    const prompt = `Search for official special vinyl record pressings SPECIFICALLY for ${searchLabelNames} by ${artistTarget} (do NOT return pressings from any other album or release by ${artistTarget}, and do NOT return fan-made, Etsy, bootleg, or custom editions).
Check Bad World (bad-world.co.uk), Blood Records (blood-records.co.uk), Target, Urban Outfitters, Rough Trade, Newbury Comics, Turntable Lab, Assai Records, HMV, Walmart, Amazon, official artist webstores, record label webstores, and Discogs.
Return up to 5 verified official vinyl editions actually found for ${searchLabelNames} ONLY (exclude picture discs, zoetropes, and standard black vinyl), ordered by priority:
1. "liquid" (liquid-filled, blood-filled, water-filled, milkshake-filled, honey-filled, etc.)
2. "splatter" (multi-color splatter, rainbow splatter, starburst, confetti splatter)
3. "color" (pinwheel, half & half split, tri-color, swirl / cornetto, galaxy marble, color-in-color, translucent, smoke, crystal, frosted, or solid colored vinyl)

For each pressing provide:
- "editionName": store or vault name if applicable (e.g. "Target Exclusive", "Urban Outfitters", "Bad World", "Rough Trade", "Artist Webstore")
- "pressingType": "liquid" | "splatter" | "color"
- "patternType": "solid" | "marble" | "swirl" | "split" | "pinwheel" | "color-in-color" | "splatter" | "liquid"
- "finish": "opaque" | "translucent" | "clear" | "smoke" | "frosted" | "milky" | "metallic"
- "colors": exact base + accent color names in order (e.g. ["Crystal Clear", "Hot Pink", "Cobalt Blue"])
- "description": concise faithful vinyl label (e.g. "Translucent Cobalt Blue & Neon Pink Galaxy Marble Vinyl")

If no verified official colored/special vinyl pressing is found for that release, set found to false.`;

    const res = await Promise.race([
      getAi().models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              found: { type: Type.BOOLEAN },
              matchedArtist: { type: Type.STRING },
              matchedReleaseTitle: { type: Type.STRING },
              pressingType: {
                type: Type.STRING,
                enum: ["liquid", "splatter", "color"],
              },
              patternType: {
                type: Type.STRING,
                enum: ["solid", "marble", "swirl", "split", "pinwheel", "color-in-color", "splatter", "liquid"],
              },
              finish: {
                type: Type.STRING,
                enum: ["opaque", "translucent", "clear", "smoke", "frosted", "milky", "metallic"],
              },
              colors: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              editionName: { type: Type.STRING },
              description: {
                type: Type.STRING,
                description:
                  "Concise pressing description e.g. 'Ruby Red Liquid-Filled Vinyl', 'Clear with Pink & Purple Splatter Vinyl', or 'Target Exclusive Magenta Vinyl'.",
              },
              pressings: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    editionName: { type: Type.STRING },
                    pressingType: {
                      type: Type.STRING,
                      enum: ["liquid", "splatter", "color"],
                    },
                    patternType: {
                      type: Type.STRING,
                      enum: ["solid", "marble", "swirl", "split", "pinwheel", "color-in-color", "splatter", "liquid"],
                    },
                    finish: {
                      type: Type.STRING,
                      enum: ["opaque", "translucent", "clear", "smoke", "frosted", "milky", "metallic"],
                    },
                    colors: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    description: { type: Type.STRING },
                  },
                  required: ["pressingType", "description"],
                },
              },
            },
            required: ["found"],
          },
        },
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Web pressing search timed out")), 7000),
      ),
    ]);

    const groundingChunks =
      res.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    if (groundingChunks.length === 0) return null;

    const parsed = JSON.parse((res.text ?? "{}").trim()) as {
      found?: boolean;
      matchedArtist?: string;
      matchedReleaseTitle?: string;
      editionName?: string;
      pressingType?: string;
      patternType?: string;
      finish?: string;
      colors?: string[];
      description?: string;
      pressings?: Array<{
        editionName?: string;
        pressingType?: string;
        patternType?: string;
        finish?: string;
        colors?: string[];
        description?: string;
      }>;
    };
    if (!parsed.found) return null;

    const compilationAllowed =
      Boolean(album && parsed.matchedReleaseTitle && strictTitleMatch(album, parsed.matchedReleaseTitle)) &&
      isCompilationCredit(parsed.matchedArtist ?? "");

    if (
      parsed.matchedArtist &&
      !compilationAllowed &&
      !artistsRoughlyMatch(artistTarget, parsed.matchedArtist)
    ) {
      return null;
    }
    if (
      parsed.matchedReleaseTitle &&
      !strictTitleMatch(releaseTarget, parsed.matchedReleaseTitle) &&
      !(trackTarget && strictTitleMatch(trackTarget, parsed.matchedReleaseTitle))
    ) {
      return null;
    }

    const candidates: Array<{
      editionName?: string;
      pressingType?: string;
      patternType?: string;
      finish?: string;
      colors?: string[];
      description?: string;
    }> = [];
    if (parsed.description?.trim()) {
      candidates.push({
        editionName: parsed.editionName,
        pressingType: parsed.pressingType,
        patternType: parsed.patternType,
        finish: parsed.finish,
        colors: parsed.colors,
        description: parsed.description,
      });
    }
    if (Array.isArray(parsed.pressings)) {
      for (const p of parsed.pressings) {
        if (p?.description?.trim()) candidates.push(p);
      }
    }
    if (candidates.length === 0) return null;

    const webVariants: PressingVariant[] = [];
    let bestDetected: ParsedPressing | null = null;
    let bestScore = -1;
    let webSeq = 0;

    for (const cand of candidates) {
      const mapped = mapGroundedPressingCandidate(cand);
      if (!mapped) continue;
      const { pressing, vaultTag } = mapped;
      webVariants.push({
        id: makeVariantId(pressing.label, "web", webSeq++),
        label: pressing.label,
        pressingType: pressing.pressingType,
        primaryHex: pressing.primaryHex,
        secondaryHex: pressing.secondaryHex,
        ...(pressing.colors ? { colors: pressing.colors } : {}),
        ...(pressing.patternType ? { patternType: pressing.patternType } : {}),
        ...(pressing.finish ? { finish: pressing.finish } : {}),
        ...(pressing.splatterColors ? { splatterColors: pressing.splatterColors } : {}),
        ...(pressing.splatterStyle ? { splatterStyle: pressing.splatterStyle } : {}),
        ...(typeof pressing.isTranslucent === "boolean"
          ? { isTranslucent: pressing.isTranslucent }
          : {}),
        format: vaultTag ? `${vaultTag} · 12" Vinyl` : '12" Vinyl',
        vaultTag,
        artUrl: null,
        source: "web-search",
      });
      const candScore = scorePressingCandidate(
        pressing,
        `${cand.editionName ?? ""} ${cand.description ?? ""}`,
        false,
        Boolean(album),
      );
      if (!bestDetected || candScore > bestScore) {
        bestDetected = pressing;
        bestScore = candScore;
      }
    }

    if (!bestDetected) return null;
    const mergedWebVariants = mergePressingVariants(webVariants);

    return {
      discArtUrl: null,
      vinylColorHex: bestDetected.primaryHex,
      vinylSecondaryHex: bestDetected.secondaryHex,
      ...(bestDetected.colors ? { colors: bestDetected.colors } : {}),
      ...(bestDetected.patternType ? { patternType: bestDetected.patternType } : {}),
      ...(bestDetected.finish ? { finish: bestDetected.finish } : {}),
      ...(bestDetected.splatterColors ? { splatterColors: bestDetected.splatterColors } : {}),
      ...(bestDetected.splatterStyle ? { splatterStyle: bestDetected.splatterStyle } : {}),
      ...(typeof bestDetected.isTranslucent === "boolean"
        ? { isTranslucent: bestDetected.isTranslucent }
        : {}),
      vinylColorLabel: bestDetected.label,
      pressingType: bestDetected.pressingType,
      pressingFormat: '12" Vinyl',
      source: "web-search",
      variants: mergedWebVariants,
    };
  } catch (err) {
    const status = (err as { status?: number })?.status;
    if (status === 429) {
      webSearchBlockedUntil = Date.now() + 5 * 60_000;
    }
    return null;
  }
}

interface ShopifySuggestProduct {
  title?: string;
  body?: string;
  image?: string;
  vendor?: string;
  url?: string;
}

function stripHtmlTags(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function lookupViaSpecialtyVaults(
  artist: string,
  title: string,
  album: string,
  fast = false,
): Promise<DiscArtMetadata | null> {
  const artistTarget = primaryArtist(artist);
  const cleanAlbum = cleanReleaseTarget(album);
  const cleanTitle = cleanReleaseTarget(title);
  const releaseTarget = cleanAlbum || cleanTitle;
  if (!artistTarget || !releaseTarget) return null;

  const variants = expandReleaseSearchVariants(releaseTarget);
  const searchQuery = [artistTarget, variants[variants.length - 1] ?? releaseTarget]
    .filter(Boolean)
    .join(" ");

  const vaultHosts = [
    { host: "bad-world.co.uk", vendorLabel: "Bad World" },
    { host: "blood-records.co.uk", vendorLabel: "Blood Records" },
    { host: "www.newburycomics.com", vendorLabel: "Newbury Comics" },
    { host: "www.turntablelab.com", vendorLabel: "Turntable Lab" },
    { host: "assai.co.uk", vendorLabel: "Assai Records" },
  ];
  const vaultTimeout = fast ? 2800 : 3600;

  const responses = await Promise.all(
    vaultHosts.map(async (vault) => {
      const url = `https://${vault.host}/search/suggest.json?q=${encodeURIComponent(
        searchQuery,
      )}&resources[type]=product&resources[limit]=10`;
      const res = await fetchJsonWithTimeout(
        url,
        {
          "User-Agent": MB_USER_AGENT,
          Accept: "application/json",
        },
        vaultTimeout,
      );
      const products = (
        res.data as {
          resources?: { results?: { products?: ShopifySuggestProduct[] } };
        } | null
      )?.resources?.results?.products;
      return {
        vault,
        products: Array.isArray(products) ? products : [],
      };
    }),
  );

  const matchingProductExists = (items: Array<{ vault: { host: string; vendorLabel: string }; products: ShopifySuggestProduct[] }>) => {
    const normExpArtist = normalizeComparableText(artistTarget).replace(/\*/g, "");
    const escArtist = normExpArtist.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    for (const { products } of items) {
      for (const product of products) {
        const rawTitle = cleanReleaseTarget(product.title ?? "");
        if (!rawTitle) continue;
        const { artistPart, releasePart } = splitDiscogsSearchTitle(rawTitle);
        const bodyLead = stripHtmlTags(product.body ?? "").slice(0, 260);
        const normBodyLead = normalizeComparableText(bodyLead).replace(/\*/g, "");
        const releaseCandidate = artistPart ? releasePart : rawTitle;
        const isAlbumExact = Boolean(cleanAlbum && strictTitleMatch(cleanAlbum, releaseCandidate));
        const compilationAllowed = isAlbumExact && artistPart && isCompilationCredit(artistPart);
        const artistMatched = compilationAllowed
          ? true
          : artistPart
            ? artistsRoughlyMatch(artistTarget, artistPart)
            : Boolean(
                normExpArtist &&
                  new RegExp(`(?:^|\\s)${escArtist}(?:\\s|$)`).test(normBodyLead),
              );
        if (!artistMatched) continue;
        const titleMatched =
          isAlbumExact ||
          (cleanTitle && strictTitleMatch(cleanTitle, releaseCandidate));
        if (titleMatched) return true;
      }
    }
    return false;
  };

  // Also query by artist only (and single title if different from album) when no matching release was found yet
  if (!fast && !matchingProductExists(responses) && (artistTarget || (cleanTitle && cleanTitle !== cleanAlbum))) {
    const extraQueries = [
      ...(cleanTitle && cleanTitle.toLowerCase() !== releaseTarget.toLowerCase()
        ? [`${artistTarget} ${cleanTitle}`.trim()]
        : []),
      ...(artistTarget ? [artistTarget] : []),
    ];
    for (const extraQuery of extraQueries) {
      const artistResponses = await Promise.all(
        vaultHosts.map(async (vault) => {
          const url = `https://${vault.host}/search/suggest.json?q=${encodeURIComponent(
            extraQuery,
          )}&resources[type]=product&resources[limit]=10`;
          const res = await fetchJsonWithTimeout(
            url,
            {
              "User-Agent": MB_USER_AGENT,
              Accept: "application/json",
            },
            4200,
          );
          const products = (
            res.data as {
              resources?: { results?: { products?: ShopifySuggestProduct[] } };
            } | null
          )?.resources?.results?.products;
          return {
            vault,
            products: Array.isArray(products) ? products : [],
          };
        }),
      );
      responses.push(...artistResponses);
      if (matchingProductExists(responses)) break;
    }
  }

  let bestPressing: ParsedPressing | null = null;
  let bestScore = -1;
  let bestArt: string | null = null;
  let bestPhoto: string | null = null;
  let bestFormat: string | null = null;
  const vaultVariants: PressingVariant[] = [];
  const seenVaultKeys = new Set<string>();
  let vIdx = 0;

  const normExpectedArtist = normalizeComparableText(artistTarget).replace(/\*/g, "");

  for (const { vault, products } of responses) {
    for (const product of products) {
      const rawTitle = cleanReleaseTarget(product.title ?? "");
      if (!rawTitle) continue;
      const dedupeKey = `${vault.host}|${(product.url ?? product.title ?? "").toLowerCase()}`;
      if (seenVaultKeys.has(dedupeKey)) continue;
      seenVaultKeys.add(dedupeKey);

      const { artistPart, releasePart } = splitDiscogsSearchTitle(rawTitle);
      const bodyText = stripHtmlTags(product.body ?? "");
      const bodyLead = bodyText.slice(0, 260);
      const normBodyLead = normalizeComparableText(bodyLead).replace(/\*/g, "");
      const releaseCandidate = artistPart ? releasePart : rawTitle;
      const isAlbumExact = Boolean(cleanAlbum && strictTitleMatch(cleanAlbum, releaseCandidate));
      const compilationAllowed = Boolean(isAlbumExact && artistPart && isCompilationCredit(artistPart));

      // Verify artist matches either title prefix ("Artist - Album") or word-bounded opening description
      const escapedNormArtist = normExpectedArtist.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const artistMatched = compilationAllowed
        ? true
        : artistPart
          ? artistsRoughlyMatch(artistTarget, artistPart)
          : Boolean(
              normExpectedArtist &&
                new RegExp(`(?:^|\\s)${escapedNormArtist}(?:\\s|$)`).test(normBodyLead),
            );
      if (!artistMatched) continue;

      // Verify release title matches (preferring album target when available)
      const titleMatched =
        isAlbumExact ||
        (!cleanAlbum && cleanTitle && strictTitleMatch(cleanTitle, releaseCandidate)) ||
        (cleanTitle && strictTitleMatch(cleanTitle, releaseCandidate));
      if (!titleMatched) continue;

      // Extract pressing spec from first two sentences while stripping artist/title/"Blood Records"
      const firstTwoSentences = bodyText.split(/(?<=[.!?])\s+/).slice(0, 2).join(" ");
      let pressingSpec = `${rawTitle} ${firstTwoSentences}`;
      for (const phrase of [artistTarget, cleanAlbum, cleanTitle, rawTitle]) {
        if (!phrase) continue;
        pressingSpec = pressingSpec.replace(
          new RegExp(
            `${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\s*-?\\s*(?:filled|liquid))`,
            "gi",
          ),
          " ",
        );
      }
      pressingSpec = sanitizeLabelTextForColor(pressingSpec);

      const pressing = detectSpecialPressing(pressingSpec, {
        includeDiscogsPicToken: true,
      });
      if (!pressing) continue;

      const artUrl = toHttpsUrl(product.image);
      const score = scorePressingCandidate(
        pressing,
        `${vault.vendorLabel} Exclusive ${pressingSpec}`,
        Boolean(artUrl),
        Boolean(cleanAlbum),
      );

      vaultVariants.push({
        id: makeVariantId(pressing.label, "vault", vIdx++),
        label: pressing.label,
        pressingType: pressing.pressingType,
        primaryHex: pressing.primaryHex,
        secondaryHex: pressing.secondaryHex,
        ...(pressing.colors ? { colors: pressing.colors } : {}),
        ...(pressing.patternType ? { patternType: pressing.patternType } : {}),
        ...(pressing.finish ? { finish: pressing.finish } : {}),
        ...(pressing.splatterColors ? { splatterColors: pressing.splatterColors } : {}),
        ...(pressing.splatterStyle ? { splatterStyle: pressing.splatterStyle } : {}),
        ...(typeof pressing.isTranslucent === "boolean"
          ? { isTranslucent: pressing.isTranslucent }
          : {}),
        format: `${vault.vendorLabel} Exclusive · Vinyl LP`,
        vaultTag: vault.vendorLabel,
        artUrl,
        ...(artUrl ? { pressingPhotoUrl: artUrl } : {}),
        source: "web-search",
      });

      if (score > bestScore) {
        bestPressing = pressing;
        bestScore = score;
        bestArt = artUrl;
        bestPhoto = artUrl;
        bestFormat = `${vault.vendorLabel} Exclusive · Vinyl LP`;
      }
    }
  }

  if (!bestPressing) return null;

  const mergedVaultVariants = mergePressingVariants(vaultVariants);
  return {
    discArtUrl: bestArt,
    ...(bestPhoto ? { pressingPhotoUrl: bestPhoto } : {}),
    vinylColorHex: bestPressing.primaryHex,
    vinylSecondaryHex: bestPressing.secondaryHex,
    ...(bestPressing.colors ? { colors: bestPressing.colors } : {}),
    ...(bestPressing.patternType ? { patternType: bestPressing.patternType } : {}),
    ...(bestPressing.finish ? { finish: bestPressing.finish } : {}),
    ...(bestPressing.splatterColors ? { splatterColors: bestPressing.splatterColors } : {}),
    ...(bestPressing.splatterStyle ? { splatterStyle: bestPressing.splatterStyle } : {}),
    ...(typeof bestPressing.isTranslucent === "boolean"
      ? { isTranslucent: bestPressing.isTranslucent }
      : {}),
    vinylColorLabel: bestPressing.label,
    pressingType: bestPressing.pressingType,
    pressingFormat: bestFormat,
    source: "web-search",
    ...(mergedVaultVariants.length > 0 ? { variants: mergedVaultVariants } : {}),
  };
}

const pressingLookupCache = new Map<
  string,
  { expiresAt: number; data: DiscArtMetadata; isFull: boolean }
>();
const inflightPressingLookups = new Map<string, Promise<DiscArtMetadata>>();

export async function findSpecialPressing(params: {
  artist: string;
  title: string;
  album: string;
  fast?: boolean;
}): Promise<DiscArtMetadata> {
  const artist = params.artist.trim().slice(0, 120);
  const title = params.title.trim().slice(0, 120);
  const album = params.album.trim().slice(0, 120);
  const fast = Boolean(params.fast);

  const empty: DiscArtMetadata = {
    discArtUrl: null,
    vinylColorHex: null,
    vinylSecondaryHex: null,
    vinylColorLabel: null,
    pressingType: null,
    pressingFormat: null,
    source: null,
  };

  if (!artist && !title && !album) return empty;

  const baseKey = `${artist.toLowerCase()}|${album.toLowerCase() || title.toLowerCase()}`;
  const cached = pressingLookupCache.get(baseKey);
  if (cached && cached.expiresAt > Date.now() && (cached.isFull || fast)) {
    return cached.data;
  }

  const inflightKey = `${baseKey}|${fast ? "fast" : "full"}`;
  const existingInflight = inflightPressingLookups.get(inflightKey);
  if (existingInflight) {
    return existingInflight;
  }

  const runPromise = (async (): Promise<DiscArtMetadata> => {
    // Query Discogs and Blood Records / Bad World specialty vaults in parallel
    const [fromDiscogs, fromVaults] = await Promise.all([
      lookupViaDiscogsApi(artist, title, album, fast),
      lookupViaSpecialtyVaults(artist, title, album, fast),
    ]);

    let best = pickHigherPriorityResult(fromDiscogs, fromVaults);
    if (fast || best?.pressingType === "liquid") {
      return best ?? empty;
    }

    // Run MusicBrainz & grounded Web Search in parallel when not yet liquid
    const variantTypes = new Set((best?.variants ?? []).map((v) => v.pressingType));
    const hasRichVariants =
      variantTypes.has("splatter") && variantTypes.has("color") && Boolean(best?.discArtUrl);
    const [fromMb, fromWeb] = await Promise.all([
      hasRichVariants
        ? Promise.resolve(null)
        : lookupViaMusicBrainz(artist, title, album),
      lookupSpecialPressingViaWebSearch(artist, title, album),
    ]);
    best = pickHigherPriorityResult(best, fromMb);
    best = pickHigherPriorityResult(best, fromWeb);

    return best ?? empty;
  })();

  inflightPressingLookups.set(inflightKey, runPromise);
  try {
    const resolved = await runPromise;
    const prevCached = pressingLookupCache.get(baseKey);
    if (!prevCached || !prevCached.isFull || !fast) {
      pressingLookupCache.set(baseKey, {
        expiresAt: Date.now() + 1000 * 60 * 15,
        data: resolved,
        isFull: !fast,
      });
      if (pressingLookupCache.size > 240) {
        const oldest = pressingLookupCache.keys().next().value;
        if (oldest) pressingLookupCache.delete(oldest);
      }
    }
    return resolved;
  } finally {
    inflightPressingLookups.delete(inflightKey);
  }
}

// Allow running directly as a standalone program: `npx tsx server/pressingFinder.ts "Artist" "Title" "Album"`
const isDirectCli =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv[1]?.endsWith("pressingFinder.ts");

if (isDirectCli) {
  const [, , artist = "", title = "", album = ""] = process.argv;
  if (!artist && !title && !album) {
    console.error('Usage: npx tsx server/pressingFinder.ts "<artist>" "<title>" "[album]"');
    process.exit(1);
  }
  findSpecialPressing({ artist, title, album })
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
