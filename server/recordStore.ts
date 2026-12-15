import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import type {
  AlbumPressingSpec,
  DailyStoreLibrarySignal,
  DailyStorePurchaseSignal,
  PressingVariant,
  RecordStoreArtistResult,
  RecordStoreOffer,
  RecordStoreSingleResult,
  StudentTasteProfile,
  Track,
  VinylPressingType,
  VinylSplatterStyle,
} from "../src/types.ts";
import { lookupDiscArtMetadata } from "./discogs.ts";
import { enrichTracksWithYoutube } from "./youtube.ts";

interface ITunesArtistItem {
  wrapperType?: string;
  artistType?: string;
  artistId?: number;
  artistName?: string;
  primaryGenreName?: string;
}

interface ITunesAlbumItem {
  wrapperType?: string;
  collectionType?: string;
  artistId?: number;
  collectionId?: number;
  collectionName?: string;
  artistName?: string;
  artworkUrl100?: string;
  releaseDate?: string;
  primaryGenreName?: string;
  trackCount?: number;
}

interface ITunesTrackItem {
  wrapperType?: string;
  kind?: string;
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  collectionId?: number;
  releaseDate?: string;
  primaryGenreName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackNumber?: number;
}

interface CuratedSeedAlbum {
  artist: string;
  title: string;
  genres: string[];
  decade: string;
  rationale: string;
}

const CURATED_ROTATION_POOL: CuratedSeedAlbum[] = [
  {
    artist: "Billie Eilish",
    title: "HIT ME HARD AND SOFT",
    genres: ["Alternative", "Alt-Pop", "Pop"],
    decade: "2020s",
    rationale: "Atmospheric alt-pop dynamics built for deep late-night focus",
  },
  {
    artist: "AURORA",
    title: "What Happened To The Heart?",
    genres: ["Alternative", "Electronic", "Dream Pop", "Pop"],
    decade: "2020s",
    rationale: "Nordic art-pop textures and ethereal vocal layers",
  },
  {
    artist: "Japanese Breakfast",
    title: "Jubilee",
    genres: ["Indie Rock", "Dream Pop", "Alternative"],
    decade: "2020s",
    rationale: "Bright indie-pop horns and uplifting study momentum",
  },
  {
    artist: "Phoebe Bridgers",
    title: "Punisher",
    genres: ["Indie Folk", "Indie Rock", "Singer-Songwriter", "Alternative"],
    decade: "2020s",
    rationale: "Intimate acoustic storytelling and nocturnal ambient swells",
  },
  {
    artist: "Clairo",
    title: "Charm",
    genres: ["Indie Pop", "Bedroom Pop", "Alternative", "Soul"],
    decade: "2020s",
    rationale: "Warm 70s analog keys and relaxed mid-tempo grooves",
  },
  {
    artist: "Men I Trust",
    title: "Untourable Album",
    genres: ["Dream Pop", "Indie Pop", "Electronic", "Alternative"],
    decade: "2020s",
    rationale: "Velvet basslines and effortless dream-pop calm",
  },
  {
    artist: "Beach House",
    title: "Bloom",
    genres: ["Dream Pop", "Indie Rock", "Shoegaze", "Alternative"],
    decade: "2010s",
    rationale: "Shimmering synth organ haze ideal for reading blocks",
  },
  {
    artist: "Laufey",
    title: "Bewitched",
    genres: ["Jazz", "Vocal Jazz", "Pop", "Classical"],
    decade: "2020s",
    rationale: "Warm orchestral jazz standards with modern lyricism",
  },
  {
    artist: "Nujabes",
    title: "Modal Soul",
    genres: ["Hip-Hop", "Instrumental", "Jazz", "Lo-Fi"],
    decade: "2000s",
    rationale: "Crisp jazz-hop beats made for uninterrupted focus sprints",
  },
  {
    artist: "Tame Impala",
    title: "Currents",
    genres: ["Psych Pop", "Electronic", "Alternative", "Indie Rock"],
    decade: "2010s",
    rationale: "Hypnotic analog synths and crisp rhythmic pulse",
  },
  {
    artist: "Khruangbin",
    title: "The Universe Smiles Upon You",
    genres: ["Instrumental", "Funk", "Psychedelic", "Alternative"],
    decade: "2010s",
    rationale: "Pure instrumental groove that keeps energy steady without distraction",
  },
  {
    artist: "Faye Webster",
    title: "I Know I'm Funny haha",
    genres: ["Indie Folk", "Alt-Country", "Singer-Songwriter", "Indie Pop"],
    decade: "2020s",
    rationale: "Laid-back pedal steel and breezy afternoon melodies",
  },
  {
    artist: "Frank Ocean",
    title: "Blonde",
    genres: ["R&B", "Soul", "Alternative"],
    decade: "2010s",
    rationale: "Minimalist guitar loops and introspective late-night production",
  },
  {
    artist: "Tycho",
    title: "Dive",
    genres: ["Electronic", "Ambient", "Downtempo"],
    decade: "2010s",
    rationale: "Sun-washed ambient electronica tuned for long study sessions",
  },
  {
    artist: "Mitski",
    title: "Be the Cowboy",
    genres: ["Indie Rock", "Alternative", "Art Pop"],
    decade: "2010s",
    rationale: "Concise art-rock vignettes with sharp melodic hooks",
  },
  {
    artist: "Daft Punk",
    title: "Random Access Memories",
    genres: ["Electronic", "Disco", "Pop", "Funk"],
    decade: "2010s",
    rationale: "Live studio instrumentation and gleaming analog warmth",
  },
  {
    artist: "Mac DeMarco",
    title: "Salad Days",
    genres: ["Indie Rock", "Bedroom Pop", "Alternative"],
    decade: "2010s",
    rationale: "Warped chorus guitars with easygoing afternoon charm",
  },
  {
    artist: "Carly Rae Jepsen",
    title: "Emotion",
    genres: ["Pop", "Synth-Pop", "Alt-Pop"],
    decade: "2010s",
    rationale: "Sparkling 80s-inspired synth-pop to power through homework",
  },
  {
    artist: "Alvvays",
    title: "Blue Rev",
    genres: ["Indie Pop", "Shoegaze", "Indie Rock", "Dream Pop"],
    decade: "2020s",
    rationale: "Chiming guitars and golden-hour dream-pop melodies",
  },
  {
    artist: "Kamasi Washington",
    title: "Heaven and Earth",
    genres: ["Jazz", "Instrumental", "Soul"],
    decade: "2010s",
    rationale: "Expansive spiritual jazz horns and deep acoustic grooves",
  },
  {
    artist: "Olivia Rodrigo",
    title: "GUTS",
    genres: ["Pop", "Alternative", "Pop Rock"],
    decade: "2020s",
    rationale: "High-energy alt-pop anthems for upbeat study sprints",
  },
  {
    artist: "Bonobo",
    title: "Migration",
    genres: ["Electronic", "Downtempo", "Ambient"],
    decade: "2010s",
    rationale: "Organic percussion and lush downtempo electronics",
  },
  {
    artist: "Norah Jones",
    title: "Come Away With Me",
    genres: ["Jazz", "Singer-Songwriter", "Acoustic", "Folk"],
    decade: "2000s",
    rationale: "Gentle piano-led jazz folk for quiet evening reading",
  },
  {
    artist: "Parcels",
    title: "Day/Night",
    genres: ["Funk", "Electronic", "Indie Pop", "Disco"],
    decade: "2020s",
    rationale: "Tight studio-recorded funk grooves with crisp vocal harmonies",
  },
  {
    artist: "SZA",
    title: "SOS",
    genres: ["R&B", "Soul", "Pop", "Alternative"],
    decade: "2020s",
    rationale: "Genre-fluid R&B vocals over lush nocturnal chords",
  },
  {
    artist: "Daniel Caesar",
    title: "Freudian",
    genres: ["R&B", "Soul", "Neo-Soul"],
    decade: "2010s",
    rationale: "Gospel-tinged neo-soul harmonies for calm study flow",
  },
  {
    artist: "Tyler, The Creator",
    title: "IGOR",
    genres: ["Hip-Hop", "R&B", "Neo-Soul", "Alternative"],
    decade: "2010s",
    rationale: "Warm analog synths and inventive neo-soul songcraft",
  },
  {
    artist: "Kendrick Lamar",
    title: "DAMN.",
    genres: ["Hip-Hop", "Rap", "R&B"],
    decade: "2010s",
    rationale: "Focused rhythmic storytelling and deep bass production",
  },
  {
    artist: "Mac Miller",
    title: "Circles",
    genres: ["Hip-Hop", "Lo-Fi", "R&B", "Alternative"],
    decade: "2020s",
    rationale: "Mellow guitar-and-synth contemplation made for quiet hours",
  },
  {
    artist: "Lorde",
    title: "Melodrama",
    genres: ["Alt-Pop", "Pop", "Synth-Pop", "Indie Pop"],
    decade: "2010s",
    rationale: "Dynamic nocturnal synth-pop with vivid piano textures",
  },
  {
    artist: "Charli xcx",
    title: "BRAT",
    genres: ["Pop", "Electronic", "Synth-Pop", "Dance"],
    decade: "2020s",
    rationale: "High-voltage club-pop momentum for late-night deadlines",
  },
  {
    artist: "Dua Lipa",
    title: "Future Nostalgia",
    genres: ["Pop", "Disco", "Synth-Pop", "Dance"],
    decade: "2020s",
    rationale: "Crisp nu-disco basslines that keep energy upbeat",
  },
  {
    artist: "Chappell Roan",
    title: "The Rise and Fall of a Midwest Princess",
    genres: ["Pop", "Synth-Pop", "Alt-Pop"],
    decade: "2020s",
    rationale: "Theatrical synth hooks and bright 80s pop energy",
  },
  {
    artist: "Taylor Swift",
    title: "folklore",
    genres: ["Indie Folk", "Pop", "Singer-Songwriter", "Alternative"],
    decade: "2020s",
    rationale: "Quiet piano, strings, and autumn storytelling for focus",
  },
  {
    artist: "Sabrina Carpenter",
    title: "Short n' Sweet",
    genres: ["Pop", "Alt-Pop", "Synth-Pop"],
    decade: "2020s",
    rationale: "Breezy studio pop melodies with crisp groove",
  },
  {
    artist: "Caroline Polachek",
    title: "Desire, I Want To Turn Into You",
    genres: ["Art Pop", "Electronic", "Alt-Pop", "Indie Pop"],
    decade: "2020s",
    rationale: "Sculpted electronic art-pop with shimmering production",
  },
  {
    artist: "Magdalena Bay",
    title: "Imaginal Disk",
    genres: ["Synth-Pop", "Dream Pop", "Electronic", "Alt-Pop"],
    decade: "2020s",
    rationale: "Kaleidoscopic dream-synth textures built for immersive focus",
  },
  {
    artist: "Cigarettes After Sex",
    title: "Cigarettes After Sex",
    genres: ["Dream Pop", "Ambient", "Indie Rock", "Shoegaze"],
    decade: "2010s",
    rationale: "Reverb-drenched slow-burn dream pop for deep reading",
  },
  {
    artist: "Vampire Weekend",
    title: "Father of the Bride",
    genres: ["Indie Rock", "Indie Pop", "Alternative", "Folk"],
    decade: "2010s",
    rationale: "Sunny acoustic-electric grooves with playful guitar lines",
  },
  {
    artist: "Arctic Monkeys",
    title: "AM",
    genres: ["Indie Rock", "Rock", "Alternative"],
    decade: "2010s",
    rationale: "Sleek mid-tempo desert-rock grooves and steady pulse",
  },
  {
    artist: "The xx",
    title: "xx",
    genres: ["Indie Pop", "Electronic", "Dream Pop", "Minimal"],
    decade: "2000s",
    rationale: "Sparse midnight guitar chimes and subtle sub-bass calm",
  },
  {
    artist: "Radiohead",
    title: "In Rainbows",
    genres: ["Alternative", "Indie Rock", "Art Rock", "Electronic"],
    decade: "2000s",
    rationale: "Warm analog electronics and intricate studio rhythm",
  },
  {
    artist: "Fleetwood Mac",
    title: "Rumours",
    genres: ["Classic Rock", "Rock", "Folk", "Pop"],
    decade: "1970s",
    rationale: "Timeless studio harmonies and effortless warm vinyl tone",
  },
  {
    artist: "Marvin Gaye",
    title: "What's Going On",
    genres: ["Soul", "R&B", "Jazz", "Classic"],
    decade: "1970s",
    rationale: "Lush Motown strings, percussion, and warm analog soul",
  },
  {
    artist: "Stevie Wonder",
    title: "Songs in the Key of Life",
    genres: ["Soul", "Funk", "R&B", "Jazz"],
    decade: "1970s",
    rationale: "Masterclass keyboards, brass, and uplifting study warmth",
  },
  {
    artist: "Sade",
    title: "Diamond Life",
    genres: ["Soul", "Jazz", "R&B", "Smooth"],
    decade: "1980s",
    rationale: "Velvet saxophone and understated midnight sophistication",
  },
  {
    artist: "Erykah Badu",
    title: "Mama's Gun",
    genres: ["Neo-Soul", "R&B", "Soul", "Jazz"],
    decade: "2000s",
    rationale: "Unquantized pocket grooves and analog neo-soul warmth",
  },
  {
    artist: "Steve Lacy",
    title: "Gemini Rights",
    genres: ["R&B", "Indie Pop", "Funk", "Soul"],
    decade: "2020s",
    rationale: "Breezy bedroom funk guitars and crisp modern soul",
  },
  {
    artist: "Kaytranada",
    title: "99.9%",
    genres: ["Electronic", "Hip-Hop", "Funk", "R&B"],
    decade: "2010s",
    rationale: "Bouncy house-hop bounce that keeps momentum steady",
  },
  {
    artist: "Jamie xx",
    title: "In Colour",
    genres: ["Electronic", "Ambient", "Dance", "Indie"],
    decade: "2010s",
    rationale: "Steel-pan warmth and atmospheric UK electronic clarity",
  },
  {
    artist: "ODESZA",
    title: "A Moment Apart",
    genres: ["Electronic", "Ambient", "Indie Electronic"],
    decade: "2010s",
    rationale: "Cinematic electronic swells tailored for long study blocks",
  },
  {
    artist: "BadBadNotGood",
    title: "IV",
    genres: ["Jazz", "Instrumental", "Hip-Hop", "Electronic"],
    decade: "2010s",
    rationale: "Live-tracked modern jazz grooves with crisp saxophone",
  },
  {
    artist: "J Dilla",
    title: "Donuts",
    genres: ["Hip-Hop", "Instrumental", "Lo-Fi", "Soul"],
    decade: "2000s",
    rationale: "Iconic instrumental beat tape loops built for deep focus",
  },
  {
    artist: "Hermanos Gutiérrez",
    title: "El Bueno Y El Malo",
    genres: ["Instrumental", "Acoustic", "Ambient", "Folk"],
    decade: "2020s",
    rationale: "Sun-baked instrumental twin guitars with zero vocal distraction",
  },
  {
    artist: "Robert Glasper",
    title: "Black Radio",
    genres: ["Jazz", "R&B", "Neo-Soul", "Hip-Hop"],
    decade: "2010s",
    rationale: "Acoustic Rhodes keys fusing modern jazz and warm R&B",
  },
  {
    artist: "Solange",
    title: "A Seat at the Table",
    genres: ["R&B", "Soul", "Neo-Soul"],
    decade: "2010s",
    rationale: "Minimalist analog synths and serene brass arrangements",
  },
  {
    artist: "Pink Floyd",
    title: "Wish You Were Here",
    genres: ["Classic Rock", "Rock", "Progressive", "Ambient"],
    decade: "1970s",
    rationale: "Widescreen analog synthesizers and unhurried guitar tone",
  },
];

const STANDARD_BLACK_PRESSING: AlbumPressingSpec = {
  pressingType: null,
  primaryHex: "#16121F",
  secondaryHex: null,
  splatterColors: null,
  splatterStyle: null,
  isTranslucent: false,
  editionLabel: "Classic Black 180g",
};

function makeStandardBlackVariant(artUrl: string | null = null): PressingVariant {
  return {
    id: "standard-black-180g",
    label: "Classic Black 180g",
    pressingType: null,
    tier: "black",
    primaryHex: "#16121F",
    secondaryHex: null,
    splatterColors: null,
    splatterStyle: null,
    isTranslucent: false,
    format: '180g 12" Vinyl LP',
    vaultTag: null,
    artUrl,
    source: "standard",
  };
}

const dailyOfferCache = new Map<string, { expiresAt: number; offers: RecordStoreOffer[] }>();
const albumDetailCache = new Map<string, { expiresAt: number; album: RecordStoreOffer }>();
const artistAlbumsCache = new Map<
  string,
  { expiresAt: number; albums: RecordStoreOffer[]; singles: RecordStoreOffer[] }
>();

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

function upgradeArtwork(url?: string): string | null {
  if (!url || typeof url !== "string") return null;
  return url
    .replace(/\/\d+x\d+bb\./i, "/800x800bb.")
    .replace("100x100", "800x800");
}

function normalizeKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildStandardBlackPressing(): AlbumPressingSpec {
  return { ...STANDARD_BLACK_PRESSING };
}

export function calculateAlbumPrice(
  trackCount: number,
  pressing: AlbumPressingSpec,
  isWildcard = false,
): number {
  if (trackCount <= 1) return 5;
  if (trackCount === 2) return 10;
  if (trackCount === 3) return 15;
  if (isWildcard) {
    if (trackCount <= 8) return 40;
    if (trackCount >= 16) return 50;
    return 45;
  }
  let price = 35;
  if (trackCount <= 8) price = 30;
  else if (trackCount <= 11) price = 35;
  else if (trackCount <= 14) price = 40;
  else if (trackCount <= 17) price = 45;
  else price = 50;

  if (pressing.pressingType === "liquid" || pressing.pressingType === "splatter") {
    price = Math.min(50, price + 5);
  }
  return Math.max(30, Math.min(50, Math.round(price / 5) * 5));
}

function variantToAlbumPressingSpec(v: PressingVariant): AlbumPressingSpec {
  const pressingType: VinylPressingType | null =
    v.pressingType === "liquid" ||
    v.pressingType === "splatter" ||
    v.pressingType === "color"
      ? v.pressingType
      : null;
  const splatterStyle: VinylSplatterStyle | null =
    v.splatterStyle === "starburst" ||
    v.splatterStyle === "streaks" ||
    v.splatterStyle === "speckled" ||
    v.splatterStyle === "multicolor"
      ? v.splatterStyle
      : null;
  return {
    pressingType,
    primaryHex: v.primaryHex || STANDARD_BLACK_PRESSING.primaryHex,
    secondaryHex: v.secondaryHex ?? null,
    ...(Array.isArray(v.colors) && v.colors.length > 0
      ? { colors: v.colors.slice(0, 6) }
      : {}),
    ...(v.patternType ? { patternType: v.patternType } : {}),
    ...(v.finish ? { finish: v.finish } : {}),
    splatterColors:
      Array.isArray(v.splatterColors) && v.splatterColors.length > 0
        ? v.splatterColors.slice(0, 5)
        : null,
    splatterStyle,
    isTranslucent: Boolean(v.isTranslucent),
    editionLabel: (v.label || STANDARD_BLACK_PRESSING.editionLabel).slice(0, 80),
  };
}

function normalizePressingLabelForKey(
  label: string,
  pressingType: VinylPressingType | null | undefined,
): string {
  if (!pressingType && /\bblack\b/i.test(label)) return "classic-black";
  return label
    .toLowerCase()
    .replace(/\b(vinyl|lp|12"|7"|10"|180g|edition|pressing|limited|exclusive|record|disc|coloured|colored|colour|color)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

async function resolveAlbumPressings(
  artist: string,
  albumTitle: string,
  sampleTrackTitle: string,
  albumArt: string | null = null,
  timeoutMs = 12000,
  fastPressings = false,
): Promise<{ pressing: AlbumPressingSpec; variants: PressingVariant[] }> {
  const standardBlack = makeStandardBlackVariant(albumArt);
  const effectiveTimeout = fastPressings ? Math.min(timeoutMs, 4200) : timeoutMs;
  try {
    const meta = await Promise.race([
      lookupDiscArtMetadata({
        artist,
        title: sampleTrackTitle || albumTitle,
        album: albumTitle,
        fast: fastPressings,
      }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), effectiveTimeout)),
    ]);

    if (!meta) {
      return {
        pressing: buildStandardBlackPressing(),
        variants: [standardBlack],
      };
    }

    const rawVariants: PressingVariant[] = Array.isArray(meta.variants)
      ? meta.variants.filter((v) => Boolean(v && v.label))
      : [];

    const hasTopPressing = Boolean(
      meta.vinylColorHex && (meta.pressingType || meta.vinylColorLabel),
    );
    if (rawVariants.length === 0 && hasTopPressing && meta.vinylColorHex) {
      const pressingType: VinylPressingType | null =
        meta.pressingType === "liquid" ||
        meta.pressingType === "splatter" ||
        meta.pressingType === "color"
          ? meta.pressingType
          : null;
      const splatterStyle: VinylSplatterStyle | null =
        meta.splatterStyle === "starburst" ||
        meta.splatterStyle === "streaks" ||
        meta.splatterStyle === "speckled" ||
        meta.splatterStyle === "multicolor"
          ? meta.splatterStyle
          : null;
      rawVariants.push({
        id: `${meta.source || "discogs"}-primary-0`,
        label: (meta.vinylColorLabel || meta.pressingFormat || "Official Vinyl").slice(
          0,
          80,
        ),
        pressingType,
        primaryHex: meta.vinylColorHex,
        secondaryHex: meta.vinylSecondaryHex ?? null,
        ...(Array.isArray(meta.colors) && meta.colors.length > 0
          ? { colors: meta.colors.slice(0, 6) }
          : {}),
        ...(meta.patternType ? { patternType: meta.patternType } : {}),
        ...(meta.finish ? { finish: meta.finish } : {}),
        ...(Array.isArray(meta.splatterColors) && meta.splatterColors.length > 0
          ? { splatterColors: meta.splatterColors.slice(0, 5) }
          : {}),
        ...(splatterStyle ? { splatterStyle } : {}),
        ...(typeof meta.isTranslucent === "boolean"
          ? { isTranslucent: meta.isTranslucent }
          : {}),
        format: meta.pressingFormat || "Vinyl LP",
        vaultTag: null,
        artUrl: meta.discArtUrl ?? albumArt ?? null,
        ...(meta.pressingPhotoUrl ? { pressingPhotoUrl: meta.pressingPhotoUrl } : {}),
        source: meta.source || "discogs",
      });
    }

    const dedupedVariants: PressingVariant[] = [];
    const seenKeys = new Set<string>();
    for (const v of rawVariants) {
      const pType: VinylPressingType | null =
        v.pressingType === "liquid" || v.pressingType === "splatter" || v.pressingType === "color"
          ? v.pressingType
          : null;
      const tierBucket =
        pType === "liquid"
          ? "liquid"
          : pType === "splatter"
            ? "splatter"
            : v.isTranslucent
              ? "translucent"
              : pType === "color"
                ? "color"
                : "black";
      const key =
        tierBucket === "black"
          ? "black|classic"
          : `${tierBucket}|${v.patternType ?? "solid"}|${v.finish ?? "opaque"}|${normalizePressingLabelForKey(v.label, pType)}|${(v.primaryHex || "").toLowerCase()}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      dedupedVariants.push({
        ...v,
        artUrl: v.artUrl ?? albumArt ?? null,
      });
    }

    const hasBlackOption = dedupedVariants.some(
      (v) =>
        !v.pressingType &&
        (/black/i.test(v.label) || v.primaryHex.toUpperCase() === "#16121F"),
    );
    if (!hasBlackOption) {
      dedupedVariants.push({
        ...standardBlack,
        artUrl: meta.discArtUrl ?? albumArt ?? null,
      });
    }

    const featured =
      dedupedVariants.find((v) => v.pressingType !== null) ?? dedupedVariants[0];

    return {
      pressing: featured
        ? variantToAlbumPressingSpec(featured)
        : buildStandardBlackPressing(),
      variants: dedupedVariants,
    };
  } catch {
    return {
      pressing: buildStandardBlackPressing(),
      variants: [standardBlack],
    };
  }
}

export async function searchRecordStoreArtists(
  query: string,
  limit = 8,
): Promise<RecordStoreArtistResult[]> {
  const cleaned = query.trim().slice(0, 120);
  if (!cleaned) return [];
  const clamped = Math.max(1, Math.min(12, Math.floor(limit)));

  try {
    const artistUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(
      cleaned,
    )}&entity=musicArtist&media=music&limit=${Math.min(20, clamped * 2)}&country=US`;
    const albumArtUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(
      cleaned,
    )}&entity=album&media=music&limit=25&country=US`;

    const [artistRes, albumRes] = await Promise.all([
      fetch(artistUrl, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(6500),
      }),
      fetch(albumArtUrl, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(6500),
      }).catch(() => null),
    ]);

    if (!artistRes.ok) return [];
    const artistJson = (await artistRes.json()) as { results?: ITunesArtistItem[] };
    const rawArtists = Array.isArray(artistJson.results) ? artistJson.results : [];

    const artByArtistId = new Map<string, string>();
    const artByArtistName = new Map<string, string>();
    if (albumRes && albumRes.ok) {
      const albumJson = (await albumRes.json()) as { results?: ITunesAlbumItem[] };
      for (const alb of albumJson.results ?? []) {
        const art = upgradeArtwork(alb.artworkUrl100);
        if (!art) continue;
        if (alb.artistId && !artByArtistId.has(String(alb.artistId))) {
          artByArtistId.set(String(alb.artistId), art);
        }
        const normName = normalizeKey(alb.artistName || "");
        if (normName && !artByArtistName.has(normName)) {
          artByArtistName.set(normName, art);
        }
      }
    }

    const seen = new Set<string>();
    const artists: RecordStoreArtistResult[] = [];
    for (const item of rawArtists) {
      if (!item.artistId || !item.artistName) continue;
      const aid = String(item.artistId);
      const normName = normalizeKey(item.artistName);
      if (!normName || seen.has(normName)) continue;
      seen.add(normName);

      artists.push({
        artistId: aid,
        name: item.artistName.trim().slice(0, 140),
        genre: (item.primaryGenreName || "Music").trim().slice(0, 64),
        art: artByArtistId.get(aid) ?? artByArtistName.get(normName) ?? null,
      });

      if (artists.length >= clamped) break;
    }

    return artists;
  } catch {
    return [];
  }
}

const NON_OFFICIAL_CLONE_PATTERN =
  /\b(karaoke|tribute|piano\s+(?:version|cover|instrumental|tribute)|lullaby|8d\s+audio|sped\s+up|slowed\s*\+?\s*reverb|in\s+the\s+style\s+of|originally\s+performed\s+by|sollos\s+relax)\b/i;

function scoreStudioAlbumCandidate(
  item: ITunesAlbumItem,
  targetArtistNorm: string,
): number {
  const title = item.collectionName || "";
  const artist = item.artistName || "";
  let score = 0;
  if (targetArtistNorm && normalizeKey(artist) === targetArtistNorm) score += 25;
  const tc = item.trackCount ?? 0;
  if (tc >= 8) score += 20;
  else if (tc >= 4) score += 5;

  if (/\b(live|itunes festival|apple music live|in concert|mtv unplugged)\b/i.test(title)) {
    score -= 18;
  }
  if (/\b(remix|remixes|commentary|behind the curtain|encore|instrumental)\b/i.test(title)) {
    score -= 12;
  }
  if (/\s+-\s+ep\b/i.test(title) || /\bep\b$/i.test(title)) {
    score -= 10;
  }
  if (NON_OFFICIAL_CLONE_PATTERN.test(title) || NON_OFFICIAL_CLONE_PATTERN.test(artist)) {
    score -= 40;
  }
  return score;
}

export async function fetchRecordStoreArtistCatalog(params: {
  artistId?: string;
  artistName?: string;
  limit?: number;
}): Promise<{ albums: RecordStoreOffer[]; singles: RecordStoreOffer[] }> {
  const cleanId = (params.artistId || "").replace(/[^0-9]/g, "");
  const cleanName = (params.artistName || "").trim().slice(0, 140);
  const clamped = Math.max(1, Math.min(40, Math.floor(params.limit ?? 24)));
  if (!cleanId && !cleanName) return { albums: [], singles: [] };

  const cacheKey = `v3:${cleanId || normalizeKey(cleanName)}::${clamped}`;
  const cached = artistAlbumsCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { albums: cached.albums, singles: cached.singles };
  }

  let items: ITunesAlbumItem[] = [];
  if (cleanId) {
    try {
      const lookupUrl = `https://itunes.apple.com/lookup?id=${encodeURIComponent(
        cleanId,
      )}&entity=album&limit=200&country=US`;
      const res = await fetch(lookupUrl, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(7500),
      });
      if (res.ok) {
        const json = (await res.json()) as { results?: ITunesAlbumItem[] };
        items = (json.results ?? []).filter(
          (r) => r.wrapperType === "collection" && Boolean(r.collectionId) && Boolean(r.collectionName),
        );
      }
    } catch {
      items = [];
    }
  }

  if (items.length < 4 && cleanName) {
    try {
      const searchUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(
        cleanName,
      )}&entity=album&attribute=artistTerm&media=music&limit=50&country=US`;
      const res = await fetch(searchUrl, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(7000),
      });
      if (res.ok) {
        const json = (await res.json()) as { results?: ITunesAlbumItem[] };
        const targetNorm = normalizeKey(cleanName);
        const existingCids = new Set(items.map((i) => String(i.collectionId || "")));
        for (const r of json.results ?? []) {
          if (!r.collectionId || !r.collectionName || !r.artistName) continue;
          if (existingCids.has(String(r.collectionId))) continue;
          const aNorm = normalizeKey(r.artistName);
          if (aNorm === targetNorm || aNorm.includes(targetNorm) || targetNorm.includes(aNorm)) {
            items.push(r);
          }
        }
      }
    } catch {
      // Keep whatever items lookup returned
    }
  }

  const targetArtistNorm = normalizeKey(cleanName);
  const filteredAlbums = items
    .filter(
      (item) =>
        (item.trackCount ?? 0) >= 4 &&
        !NON_OFFICIAL_CLONE_PATTERN.test(item.collectionName || "") &&
        !NON_OFFICIAL_CLONE_PATTERN.test(item.artistName || ""),
    )
    .sort((a, b) => {
      const scoreDiff =
        scoreStudioAlbumCandidate(b, targetArtistNorm) -
        scoreStudioAlbumCandidate(a, targetArtistNorm);
      if (scoreDiff !== 0) return scoreDiff;
      return String(b.releaseDate || "").localeCompare(String(a.releaseDate || ""));
    });

  const seenTitles = new Set<string>();
  const offers: RecordStoreOffer[] = [];
  for (const item of filteredAlbums) {
    if (!item.collectionId || !item.collectionName || !item.artistName) continue;
    const cid = String(item.collectionId);
    const titleNorm = normalizeKey(item.collectionName);
    if (!titleNorm || seenTitles.has(titleNorm)) continue;
    seenTitles.add(titleNorm);

    const pressing = buildStandardBlackPressing();
    const trackCount = Math.max(1, Math.min(50, Number(item.trackCount ?? 10)));
    offers.push({
      offerId: `wildcard-${cid}`,
      collectionId: cid,
      title: item.collectionName.trim().slice(0, 160),
      artist: item.artistName.trim().slice(0, 160),
      year: item.releaseDate ? String(item.releaseDate).slice(0, 4) : "",
      genre: (item.primaryGenreName || "Music").trim().slice(0, 64),
      art: upgradeArtwork(item.artworkUrl100),
      trackCount,
      tracks: [],
      pressing,
      price: calculateAlbumPrice(trackCount, pressing, true),
      rationale: `Your own album choice · ${item.artistName.trim()} discography`,
      isWildcardSlot: true,
    });

    if (offers.length >= clamped) break;
  }

  const filteredSingles = items
    .filter((item) => {
      const tc = item.trackCount ?? 0;
      return (
        tc >= 1 &&
        tc <= 3 &&
        !NON_OFFICIAL_CLONE_PATTERN.test(item.collectionName || "") &&
        !NON_OFFICIAL_CLONE_PATTERN.test(item.artistName || "")
      );
    })
    .sort((a, b) => {
      const scoreSingle = (it: ITunesAlbumItem) => {
        let s = 0;
        if (targetArtistNorm && normalizeKey(it.artistName || "") === targetArtistNorm) s += 20;
        if ((it.trackCount ?? 0) === 1) s += 4;
        if (/\b(live|remix|instrumental|commentary)\b/i.test(it.collectionName || "")) s -= 10;
        return s;
      };
      const diff = scoreSingle(b) - scoreSingle(a);
      if (diff !== 0) return diff;
      return String(b.releaseDate || "").localeCompare(String(a.releaseDate || ""));
    });

  const seenSingleTitles = new Set<string>();
  const singles: RecordStoreOffer[] = [];
  for (const item of filteredSingles) {
    if (!item.collectionId || !item.collectionName || !item.artistName) continue;
    const cid = String(item.collectionId);
    const titleNorm = normalizeKey(item.collectionName);
    if (!titleNorm || seenTitles.has(titleNorm) || seenSingleTitles.has(titleNorm)) continue;
    seenSingleTitles.add(titleNorm);

    const pressing = buildStandardBlackPressing();
    const trackCount = Math.max(1, Math.min(3, Number(item.trackCount ?? 1)));
    singles.push({
      offerId: `wildcard-${cid}`,
      collectionId: cid,
      title: item.collectionName.trim().slice(0, 160),
      artist: item.artistName.trim().slice(0, 160),
      year: item.releaseDate ? String(item.releaseDate).slice(0, 4) : "",
      genre: (item.primaryGenreName || "Music").trim().slice(0, 64),
      art: upgradeArtwork(item.artworkUrl100),
      trackCount,
      tracks: [],
      pressing,
      price: calculateAlbumPrice(trackCount, pressing, true),
      rationale: `Single release · ${item.artistName.trim()}`,
      isWildcardSlot: true,
    });

    if (singles.length >= clamped) break;
  }

  if (offers.length > 0 || singles.length > 0) {
    artistAlbumsCache.set(cacheKey, {
      expiresAt: Date.now() + 1000 * 60 * 60 * 6,
      albums: offers,
      singles,
    });
    if (artistAlbumsCache.size > 120) {
      const oldest = artistAlbumsCache.keys().next().value;
      if (oldest) artistAlbumsCache.delete(oldest);
    }
  }

  return { albums: offers, singles };
}

export async function fetchRecordStoreArtistAlbums(params: {
  artistId?: string;
  artistName?: string;
  limit?: number;
}): Promise<RecordStoreOffer[]> {
  const { albums } = await fetchRecordStoreArtistCatalog(params);
  return albums;
}

export async function searchRecordStoreAlbums(
  query: string,
  limit = 8,
): Promise<RecordStoreOffer[]> {
  const cleaned = query.trim().slice(0, 120);
  if (!cleaned) return [];
  const clamped = Math.max(1, Math.min(12, Math.floor(limit)));
  const allowClones = NON_OFFICIAL_CLONE_PATTERN.test(cleaned);

  try {
    const itunesUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(
      cleaned,
    )}&entity=album&media=music&limit=${Math.min(40, clamped * 5)}&country=US`;
    const deezerUrl = `https://api.deezer.com/search/album?q=${encodeURIComponent(
      cleaned,
    )}&limit=${Math.min(15, clamped * 2)}`;

    const [itunesRes, deezerRes] = await Promise.all([
      fetch(itunesUrl, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(6500),
      }).catch(() => null),
      fetch(deezerUrl, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(6000),
      }).catch(() => null),
    ]);

    const itunesItems: ITunesAlbumItem[] =
      itunesRes && itunesRes.ok
        ? (((await itunesRes.json()) as { results?: ITunesAlbumItem[] }).results ?? [])
        : [];

    type DeezerSearchAlbum = {
      id?: number;
      title?: string;
      cover_xl?: string;
      cover_big?: string;
      cover_medium?: string;
      nb_tracks?: number;
      record_type?: string;
      artist?: { name?: string };
    };
    const deezerItems: DeezerSearchAlbum[] =
      deezerRes && deezerRes.ok
        ? (((await deezerRes.json()) as { data?: DeezerSearchAlbum[] }).data ?? [])
        : [];

    const queryNorm = normalizeKey(cleaned);
    const itunesByKey = new Map<string, ITunesAlbumItem>();
    for (const item of itunesItems) {
      if (!item.collectionId || !item.collectionName || !item.artistName) continue;
      if ((item.trackCount ?? 0) < 4) continue;
      const key = `${normalizeKey(item.artistName)}::${normalizeKey(item.collectionName)}`;
      if (!itunesByKey.has(key)) itunesByKey.set(key, item);
    }

    interface AlbumCandidate {
      collectionId: string;
      title: string;
      artist: string;
      year: string;
      genre: string;
      art: string | null;
      trackCount: number;
      score: number;
    }

    const candidates: AlbumCandidate[] = [];
    const seen = new Set<string>();

    // First score Deezer hits (Deezer ranks famous studio albums accurately by popularity)
    deezerItems.forEach((dz, idx) => {
      if (!dz.id || !dz.title || !dz.artist?.name) return;
      const tc = Number(dz.nb_tracks ?? 0);
      if (tc < 4) return;
      if (
        !allowClones &&
        (NON_OFFICIAL_CLONE_PATTERN.test(dz.title) ||
          NON_OFFICIAL_CLONE_PATTERN.test(dz.artist.name))
      ) {
        return;
      }
      const dedupeKey = `${normalizeKey(dz.artist.name)}::${normalizeKey(dz.title)}`;
      if (seen.has(dedupeKey)) return;
      seen.add(dedupeKey);

      const itunesMatch = itunesByKey.get(dedupeKey);
      const titleNorm = normalizeKey(dz.title);
      const artistNorm = normalizeKey(dz.artist.name);
      let s = 30 - idx * 2; // preserve popularity rank
      if (titleNorm === queryNorm) s += 45;
      else if (titleNorm.includes(queryNorm)) s += 20;
      if (artistNorm === queryNorm) s += 20;
      if (tc >= 8) s += 8;
      if (/\b(live|remix|soundtrack)\b/i.test(dz.title)) s -= 10;

      candidates.push({
        collectionId: itunesMatch?.collectionId
          ? String(itunesMatch.collectionId)
          : `dz-${dz.id}`,
        title: (itunesMatch?.collectionName || dz.title).trim().slice(0, 160),
        artist: (itunesMatch?.artistName || dz.artist.name).trim().slice(0, 160),
        year: itunesMatch?.releaseDate ? String(itunesMatch.releaseDate).slice(0, 4) : "",
        genre: (itunesMatch?.primaryGenreName || "Music").trim().slice(0, 64),
        art:
          upgradeArtwork(itunesMatch?.artworkUrl100) ||
          dz.cover_xl ||
          dz.cover_big ||
          dz.cover_medium ||
          null,
        trackCount: Math.max(
          1,
          Math.min(50, Number(itunesMatch?.trackCount ?? dz.nb_tracks ?? 10)),
        ),
        score: s,
      });
    });

    // Then add remaining iTunes hits
    itunesItems.forEach((item, idx) => {
      if (!item.collectionId || !item.collectionName || !item.artistName) return;
      if ((item.trackCount ?? 0) < 4) return;
      if (
        !allowClones &&
        (NON_OFFICIAL_CLONE_PATTERN.test(item.collectionName) ||
          NON_OFFICIAL_CLONE_PATTERN.test(item.artistName))
      ) {
        return;
      }
      const dedupeKey = `${normalizeKey(item.artistName)}::${normalizeKey(item.collectionName)}`;
      if (seen.has(dedupeKey)) return;
      seen.add(dedupeKey);

      const titleNorm = normalizeKey(item.collectionName);
      const artistNorm = normalizeKey(item.artistName);
      let s = Math.max(0, 15 - idx);
      if (titleNorm === queryNorm) s += 40;
      else if (titleNorm.includes(queryNorm)) s += 20;
      if (artistNorm === queryNorm) s += 20;
      if ((item.trackCount ?? 0) >= 8) s += 6;
      if (/\b(live|remix|soundtrack)\b/i.test(item.collectionName)) s -= 10;

      candidates.push({
        collectionId: String(item.collectionId),
        title: item.collectionName.trim().slice(0, 160),
        artist: item.artistName.trim().slice(0, 160),
        year: item.releaseDate ? String(item.releaseDate).slice(0, 4) : "",
        genre: (item.primaryGenreName || "Music").trim().slice(0, 64),
        art: upgradeArtwork(item.artworkUrl100),
        trackCount: Math.max(1, Math.min(50, Number(item.trackCount ?? 10))),
        score: s,
      });
    });

    candidates.sort((a, b) => b.score - a.score);

    const pressing = buildStandardBlackPressing();
    return candidates.slice(0, clamped).map((c) => ({
      offerId: `wildcard-${c.collectionId}`,
      collectionId: c.collectionId,
      title: c.title,
      artist: c.artist,
      year: c.year,
      genre: c.genre,
      art: c.art,
      trackCount: c.trackCount,
      tracks: [],
      pressing,
      price: calculateAlbumPrice(c.trackCount, pressing, true),
      rationale: "Your own album choice · Wildcard Record Store selection",
      isWildcardSlot: true,
    }));
  } catch {
    return [];
  }
}

export async function searchRecordStoreSingles(
  query: string,
  limit = 8,
): Promise<RecordStoreSingleResult[]> {
  const cleaned = query.trim().slice(0, 120);
  if (!cleaned) return [];
  const clamped = Math.max(1, Math.min(12, Math.floor(limit)));
  const allowClones = NON_OFFICIAL_CLONE_PATTERN.test(cleaned);

  try {
    const itunesUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(
      cleaned,
    )}&entity=song&media=music&limit=${Math.min(40, clamped * 5)}&country=US`;

    const res = await fetch(itunesUrl, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) return [];

    type ITunesSongSearchItem = ITunesTrackItem & {
      trackCount?: number;
    };

    const json = (await res.json()) as { results?: ITunesSongSearchItem[] };
    const rawItems = Array.isArray(json.results) ? json.results : [];
    const queryNorm = normalizeKey(cleaned);
    const queryTokens = Array.from(new Set(queryNorm.split(" ").filter(Boolean)));
    const allowLive = /\b(live|unplugged|concert|session)\b/i.test(cleaned);
    const allowRemix = /\b(remix|acoustic|instrumental|sped up|slowed|demo)\b/i.test(cleaned);

    const scored = rawItems
      .filter((item) => {
        if (!item.trackName || !item.artistName) return false;
        if (
          !allowClones &&
          (NON_OFFICIAL_CLONE_PATTERN.test(item.trackName) ||
            NON_OFFICIAL_CLONE_PATTERN.test(item.artistName) ||
            NON_OFFICIAL_CLONE_PATTERN.test(item.collectionName || ""))
        ) {
          return false;
        }
        return true;
      })
      .map((item, idx) => {
        const titleNorm = normalizeKey(item.trackName || "");
        const artistNorm = normalizeKey(item.artistName || "");
        const collectionNorm = normalizeKey(item.collectionName || "");
        const combined = `${artistNorm} ${titleNorm}`;

        let score = Math.max(0, 18 - idx * 0.6);
        if (item.previewUrl) score += 6;
        if (titleNorm === queryNorm) score += 36;
        else if (queryNorm && titleNorm.includes(queryNorm)) score += 18;
        if (artistNorm === queryNorm) score += 24;
        else if (queryNorm && artistNorm.includes(queryNorm)) score += 12;

        if (queryTokens.length > 0) {
          const matchedTokens = queryTokens.filter((t) => combined.includes(t)).length;
          score += (matchedTokens / queryTokens.length) * 16;
        }

        const tc = Number(item.trackCount ?? 0);
        if ((tc >= 1 && tc <= 3) || /\s+-\s+single\b/i.test(item.collectionName || "")) {
          score += 5;
        }
        if (!allowLive && /\b(live|unplugged|concert|tiny desk)\b/i.test(`${item.trackName} ${item.collectionName || ""}`)) {
          score -= 18;
        }
        if (!allowRemix && /\b(remix|acoustic|instrumental|sped up|slowed|demo|nightcore)\b/i.test(`${item.trackName} ${collectionNorm}`)) {
          score -= 12;
        }
        return { item, score };
      })
      .sort((a, b) => b.score - a.score);

    const seen = new Set<string>();
    const results: RecordStoreSingleResult[] = [];
    const pressing = buildStandardBlackPressing();

    for (let i = 0; i < scored.length; i++) {
      const item = scored[i].item;
      const title = item.trackName?.trim() || "";
      const artist = item.artistName?.trim() || "";
      if (!title || !artist) continue;

      const dedupeKey = `${normalizeKey(artist)}::${normalizeKey(title)}`;
      if (!dedupeKey || seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const cid = item.collectionId
        ? String(item.collectionId)
        : `single-${item.trackId || hashString(dedupeKey)}`;
      const isExplicitSingle = /\s+-\s+single\b/i.test(item.collectionName || "");
      const rawTrackCount = Number(item.trackCount ?? 0);
      const collectionTrackCount =
        rawTrackCount >= 1 && rawTrackCount <= 50
          ? rawTrackCount
          : isExplicitSingle || !item.collectionName
            ? 1
            : 1;
      const releaseTitle = (item.collectionName || title).trim().slice(0, 160);
      const year = item.releaseDate ? String(item.releaseDate).slice(0, 4) : "";
      const genre = (item.primaryGenreName || "Music").trim().slice(0, 64);
      const art = upgradeArtwork(item.artworkUrl100);

      const track: Track = {
        id: item.trackId
          ? `album-${cid}-${item.trackId}`
          : `single-${cid}-${i}`,
        title: title.slice(0, 140),
        artist: artist.slice(0, 140),
        album: releaseTitle.slice(0, 140),
        year,
        genre: genre.slice(0, 60),
        art,
        preview: item.previewUrl || null,
        matched: Boolean(item.previewUrl || title),
      };

      const offer: RecordStoreOffer = {
        offerId: `wildcard-single-${cid}-${item.trackId || i}`,
        collectionId: cid,
        title: releaseTitle,
        artist: artist.slice(0, 160),
        year,
        genre,
        art,
        trackCount: collectionTrackCount,
        tracks: collectionTrackCount === 1 ? [track] : [],
        pressing,
        price: calculateAlbumPrice(collectionTrackCount, pressing, true),
        rationale:
          collectionTrackCount <= 3
            ? `Single release · ${artist}`
            : `Single track from "${releaseTitle}"`,
        isWildcardSlot: true,
      };

      results.push({ offer, track });
      if (results.length >= clamped) break;
    }

    return results;
  } catch {
    return [];
  }
}

async function lookupItunesAlbumRows(
  collectionId: string,
  country?: string,
): Promise<{
  collectionRow: ITunesAlbumItem | null;
  songRows: Array<ITunesAlbumItem & ITunesTrackItem>;
}> {
  if (!collectionId) return { collectionRow: null, songRows: [] };
  try {
    const countryParam = country ? `&country=${encodeURIComponent(country)}` : "";
    const lookupUrl = `https://itunes.apple.com/lookup?id=${encodeURIComponent(
      collectionId,
    )}&entity=song&limit=200${countryParam}`;
    const res = await fetch(lookupUrl, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return { collectionRow: null, songRows: [] };
    const json = (await res.json()) as {
      results?: Array<ITunesAlbumItem & ITunesTrackItem>;
    };
    const results = Array.isArray(json.results) ? json.results : [];
    const collectionRow =
      results.find((r) => r.wrapperType === "collection") ?? null;
    const songRows = results.filter(
      (r) =>
        (r.wrapperType === "track" || r.kind === "song") &&
        Boolean(r.trackName),
    );
    return { collectionRow, songRows };
  } catch {
    return { collectionRow: null, songRows: [] };
  }
}

async function searchItunesAlbumCandidates(
  artist: string,
  title: string,
): Promise<ITunesAlbumItem[]> {
  const term = `${artist} ${title}`.trim();
  if (!term) return [];
  try {
    const searchUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(
      term,
    )}&entity=album&media=music&limit=12&country=US`;
    const res = await fetch(searchUrl, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { results?: ITunesAlbumItem[] };
    const candidates = (json.results ?? []).filter(
      (r) => r.collectionId && r.collectionName && (r.trackCount ?? 0) >= 1,
    );
    const targetNorm = normalizeKey(title);
    const artistNorm = normalizeKey(artist);
    candidates.sort((a, b) => {
      const scoreItem = (it: ITunesAlbumItem) => {
        const cNorm = normalizeKey(it.collectionName || "");
        const aNorm = normalizeKey(it.artistName || "");
        let s = 0;
        if (targetNorm && cNorm === targetNorm) s += 10;
        else if (targetNorm && cNorm.includes(targetNorm)) s += 5;
        if (artistNorm && aNorm === artistNorm) s += 10;
        else if (artistNorm && aNorm.includes(artistNorm)) s += 5;
        if (
          /live|deluxe|karaoke|tribute/i.test(it.collectionName || "") &&
          !/live|deluxe/i.test(title)
        ) {
          s -= 4;
        }
        return s;
      };
      return scoreItem(b) - scoreItem(a);
    });
    return candidates;
  } catch {
    return [];
  }
}

async function fetchDeezerAlbumFallback(params: {
  collectionId: string;
  artist: string;
  title: string;
  rationale?: string;
  isWildcard?: boolean;
  enrichYoutube?: boolean;
  fastPressings?: boolean;
}): Promise<RecordStoreOffer | null> {
  try {
    const directDzMatch = /^dz-([0-9]+)$/i.exec((params.collectionId || "").trim());
    let pickedId: number | string | null = directDzMatch ? directDzMatch[1] : null;
    let pickedMeta: {
      id?: number;
      title?: string;
      cover_xl?: string;
      cover_big?: string;
      cover_medium?: string;
      artist?: { name?: string };
    } | null = null;

    if (!pickedId) {
      const query = `${params.artist} ${params.title}`.trim();
      if (!query) return null;
      const searchUrl = `https://api.deezer.com/search/album?q=${encodeURIComponent(
        query,
      )}&limit=6`;
      const searchRes = await fetch(searchUrl, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(6000),
      });
      if (!searchRes.ok) return null;
      const searchJson = (await searchRes.json()) as {
        data?: Array<{
          id?: number;
          title?: string;
          cover_xl?: string;
          cover_big?: string;
          cover_medium?: string;
          nb_tracks?: number;
          artist?: { name?: string };
        }>;
      };
      const targetNorm = normalizeKey(params.title);
      const artistNorm = normalizeKey(params.artist);
      const candidates = (searchJson.data ?? []).filter((a) => Boolean(a.id && a.title));
      if (candidates.length === 0) return null;

      candidates.sort((a, b) => {
        const score = (it: (typeof candidates)[number]) => {
          const tNorm = normalizeKey(it.title || "");
          const aNorm = normalizeKey(it.artist?.name || "");
          let s = 0;
          if (targetNorm && tNorm === targetNorm) s += 10;
          else if (targetNorm && (tNorm.includes(targetNorm) || targetNorm.includes(tNorm))) s += 5;
          if (artistNorm && aNorm === artistNorm) s += 10;
          else if (artistNorm && (aNorm.includes(artistNorm) || artistNorm.includes(aNorm))) s += 5;
          return s;
        };
        return score(b) - score(a);
      });

      pickedMeta = candidates[0] ?? null;
      pickedId = pickedMeta?.id ?? null;
    }

    if (!pickedId) return null;

    const tracksRes = await fetch(
      `https://api.deezer.com/album/${pickedId}?limit=50`,
      {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(6000),
      },
    );
    if (!tracksRes.ok) return null;
    const albumJson = (await tracksRes.json()) as {
      id?: number;
      title?: string;
      release_date?: string;
      cover_xl?: string;
      cover_big?: string;
      genres?: { data?: Array<{ name?: string }> };
      artist?: { name?: string };
      tracks?: {
        data?: Array<{
          id?: number;
          title?: string;
          preview?: string;
          artist?: { name?: string };
        }>;
      };
    };

    const rawTracks = albumJson.tracks?.data ?? [];
    if (rawTracks.length === 0) return null;

    const effectiveCid = params.collectionId || `dz-${pickedId}`;
    const albumTitle = (albumJson.title || pickedMeta?.title || params.title || "Album Edition")
      .trim()
      .slice(0, 160);
    const albumArtist = (
      albumJson.artist?.name ||
      pickedMeta?.artist?.name ||
      params.artist ||
      "Artist"
    )
      .trim()
      .slice(0, 160);
    const albumYear = albumJson.release_date
      ? String(albumJson.release_date).slice(0, 4)
      : "";
    const albumGenre = (
      albumJson.genres?.data?.[0]?.name || "Music"
    )
      .trim()
      .slice(0, 64);
    const albumArt =
      albumJson.cover_xl ||
      albumJson.cover_big ||
      pickedMeta?.cover_xl ||
      pickedMeta?.cover_big ||
      pickedMeta?.cover_medium ||
      null;

    let tracks: Track[] = rawTracks.slice(0, 50).map((row, idx) => ({
      id: row.id
        ? `album-${effectiveCid}-dz-${row.id}`
        : `album-${effectiveCid}-dz-${idx}`,
      title: (row.title || `Track ${idx + 1}`).trim().slice(0, 140),
      artist: (row.artist?.name || albumArtist).trim().slice(0, 140),
      album: albumTitle.slice(0, 140),
      year: albumYear,
      genre: albumGenre.slice(0, 60),
      art: albumArt,
      preview: row.preview || null,
      matched: Boolean(row.preview || row.title),
    }));

    if (params.enrichYoutube) {
      tracks = await enrichTracksWithYoutube(tracks, 12);
    }

    const { pressing, variants } = await resolveAlbumPressings(
      albumArtist,
      albumTitle,
      tracks[0]?.title || "",
      albumArt,
      params.fastPressings ? 4200 : 12000,
      Boolean(params.fastPressings),
    );
    const price = calculateAlbumPrice(
      tracks.length,
      pressing,
      Boolean(params.isWildcard),
    );

    return {
      offerId: params.isWildcard ? `wildcard-${effectiveCid}` : `album-${effectiveCid}`,
      collectionId: effectiveCid,
      title: albumTitle,
      artist: albumArtist,
      year: albumYear,
      genre: albumGenre,
      art: albumArt,
      trackCount: tracks.length,
      tracks,
      pressing,
      variants,
      price,
      rationale:
        params.rationale?.trim() ||
        `${albumGenre} album edition · ${tracks.length} tracks`,
      ...(params.isWildcard ? { isWildcardSlot: true } : {}),
    };
  } catch {
    return null;
  }
}

export async function fetchAlbumEditionDetails(params: {
  collectionId?: string;
  title?: string;
  artist?: string;
  rationale?: string;
  isWildcard?: boolean;
  enrichYoutube?: boolean;
  fastPressings?: boolean;
}): Promise<RecordStoreOffer | null> {
  const inputCid = (params.collectionId || "").trim();
  const isDeezerCid = /^dz-[0-9]+$/i.test(inputCid);
  const rawCid = isDeezerCid ? "" : inputCid.replace(/[^0-9]/g, "");
  const cacheLookupId = isDeezerCid ? inputCid.toLowerCase() : rawCid;
  const cacheKey = params.fastPressings
    ? cacheLookupId
      ? `${cacheLookupId}:fast`
      : ""
    : cacheLookupId;
  const fallbackTitle = (params.title || "").trim();
  const fallbackArtist = (params.artist || "").trim();

  if (cacheLookupId) {
    const fullCached = albumDetailCache.get(cacheLookupId);
    const fastCached = params.fastPressings ? albumDetailCache.get(cacheKey) : undefined;
    const cached =
      fullCached && fullCached.expiresAt > Date.now()
        ? fullCached
        : fastCached && fastCached.expiresAt > Date.now()
          ? fastCached
          : undefined;
    if (cached) {
      const cloned: RecordStoreOffer = {
        ...cached.album,
        ...(params.rationale ? { rationale: params.rationale } : {}),
        ...(typeof params.isWildcard === "boolean"
          ? {
              offerId: params.isWildcard
                ? `wildcard-${cached.album.collectionId}`
                : `album-${cached.album.collectionId}`,
              isWildcardSlot: params.isWildcard,
              price: calculateAlbumPrice(
                cached.album.trackCount,
                cached.album.pressing,
                params.isWildcard,
              ),
            }
          : {}),
      };
      if (params.enrichYoutube && cloned.tracks.length > 0) {
        const missingYt = cloned.tracks.some((t) => !t.youtubeId);
        if (missingYt) {
          cloned.tracks = await enrichTracksWithYoutube(cloned.tracks, 12);
        }
      }
      return cloned;
    }
  }

  let collectionId = rawCid;
  let albumMeta: ITunesAlbumItem | null = null;
  let collectionRow: ITunesAlbumItem | null = null;
  let songRows: Array<ITunesAlbumItem & ITunesTrackItem> = [];

  if (collectionId) {
    const usLookup = await lookupItunesAlbumRows(collectionId, "US");
    collectionRow = usLookup.collectionRow;
    songRows = usLookup.songRows;

    if (songRows.length === 0) {
      const globalLookup = await lookupItunesAlbumRows(collectionId);
      if (globalLookup.songRows.length > 0) {
        collectionRow = globalLookup.collectionRow || collectionRow;
        songRows = globalLookup.songRows;
      }
    }
  }

  if (songRows.length === 0 && !isDeezerCid && (fallbackTitle || fallbackArtist)) {
    const candidates = await searchItunesAlbumCandidates(
      fallbackArtist,
      fallbackTitle,
    );
    for (const cand of candidates.slice(0, params.fastPressings ? 2 : 3)) {
      const candCid = cand.collectionId ? String(cand.collectionId) : "";
      if (!candCid || candCid === collectionId) continue;
      const candLookup = await lookupItunesAlbumRows(candCid, "US");
      if (candLookup.songRows.length > 0) {
        albumMeta = cand;
        collectionId = collectionId || candCid;
        collectionRow = candLookup.collectionRow || cand;
        songRows = candLookup.songRows;
        break;
      }
    }
  }

  if (songRows.length === 0) {
    const deezerOffer = await fetchDeezerAlbumFallback({
      collectionId: isDeezerCid ? inputCid : collectionId,
      artist: fallbackArtist,
      title: fallbackTitle,
      rationale: params.rationale,
      isWildcard: params.isWildcard,
      enrichYoutube: params.enrichYoutube,
      fastPressings: params.fastPressings,
    });
    if (deezerOffer) {
      const storeKey = params.fastPressings
        ? `${deezerOffer.collectionId}:fast`
        : deezerOffer.collectionId;
      albumDetailCache.set(storeKey, {
        expiresAt: Date.now() + 1000 * 60 * 60 * 6,
        album: deezerOffer,
      });
      return deezerOffer;
    }
    return null;
  }

  try {
    const effectiveCollectionRow = collectionRow || albumMeta;
    const albumTitle = (
      effectiveCollectionRow?.collectionName ||
      songRows[0]?.collectionName ||
      fallbackTitle ||
      "Album Edition"
    )
      .trim()
      .slice(0, 160);
    const albumArtist = (
      effectiveCollectionRow?.artistName ||
      songRows[0]?.artistName ||
      fallbackArtist ||
      "Artist"
    )
      .trim()
      .slice(0, 160);
    const albumYear = (
      effectiveCollectionRow?.releaseDate ||
      songRows[0]?.releaseDate ||
      ""
    ).slice(0, 4);
    const albumGenre = (
      effectiveCollectionRow?.primaryGenreName ||
      songRows[0]?.primaryGenreName ||
      "Music"
    )
      .trim()
      .slice(0, 64);
    const albumArt = upgradeArtwork(
      effectiveCollectionRow?.artworkUrl100 || songRows[0]?.artworkUrl100,
    );

    let tracks: Track[] = songRows.slice(0, 50).map((row, idx) => ({
      id: row.trackId
        ? `album-${collectionId}-${row.trackId}`
        : `album-${collectionId}-${idx}`,
      title: (row.trackName || `Track ${idx + 1}`).trim().slice(0, 140),
      artist: (row.artistName || albumArtist).trim().slice(0, 140),
      album: albumTitle.slice(0, 140),
      year: row.releaseDate ? String(row.releaseDate).slice(0, 4) : albumYear,
      genre: (row.primaryGenreName || albumGenre).trim().slice(0, 60),
      art: upgradeArtwork(row.artworkUrl100) || albumArt,
      preview: row.previewUrl || null,
      matched: Boolean(row.previewUrl || row.trackName),
    }));

    if (params.enrichYoutube) {
      tracks = await enrichTracksWithYoutube(tracks, 12);
    }

    const { pressing, variants } = await resolveAlbumPressings(
      albumArtist,
      albumTitle,
      tracks[0]?.title || "",
      albumArt,
      params.fastPressings ? 4200 : 12000,
      Boolean(params.fastPressings),
    );
    const price = calculateAlbumPrice(
      tracks.length,
      pressing,
      Boolean(params.isWildcard),
    );

    const offer: RecordStoreOffer = {
      offerId: params.isWildcard ? `wildcard-${collectionId}` : `album-${collectionId}`,
      collectionId,
      title: albumTitle,
      artist: albumArtist,
      year: albumYear,
      genre: albumGenre,
      art: albumArt,
      trackCount: tracks.length,
      tracks,
      pressing,
      variants,
      price,
      rationale:
        params.rationale?.trim() ||
        `${albumGenre} album edition · ${tracks.length} tracks`,
      ...(params.isWildcard ? { isWildcardSlot: true } : {}),
    };

    const storeKey = params.fastPressings ? `${collectionId}:fast` : collectionId;
    albumDetailCache.set(storeKey, {
      expiresAt: Date.now() + 1000 * 60 * 60 * 6,
      album: offer,
    });
    if (albumDetailCache.size > 200) {
      const oldest = albumDetailCache.keys().next().value;
      if (oldest) albumDetailCache.delete(oldest);
    }

    return offer;
  } catch {
    return null;
  }
}

function normalizeAlbumIdentityKey(artist: string, title: string): string {
  const leadArtist = (artist || "").split(/\b(?:feat\.?|ft\.?|featuring|,|&)\b/i)[0] || artist || "";
  const cleanTitle = normalizeKey(
    (title || "").replace(/\((?:deluxe|expanded|bonus|explicit|clean|remaster(?:ed)?|anniversary|edition|version|single|ep|lp)[^)]*\)/gi, " "),
  );
  return `${normalizeKey(leadArtist)}::${cleanTitle}`;
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const parts = dateKey.split("-").map((n) => Number.parseInt(n, 10));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return dateKey;
  }
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + deltaDays));
  return d.toISOString().slice(0, 10);
}

interface DailyCandidateProposal {
  artist: string;
  title: string;
  rationale: string;
  collectionId?: string;
  sourceKind?: "gemini" | "buy-followup" | "library-artist" | "genre-discovery" | "curated";
}

async function proposePersonalizedAlbumsWithGemini(params: {
  dateKey: string;
  refreshCount: number;
  tasteProfile: StudentTasteProfile;
  previousBuys: DailyStorePurchaseSignal[];
  librarySignals?: DailyStoreLibrarySignal;
  excludeKeys: Set<string>;
}): Promise<DailyCandidateProposal[]> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return [];

  const libArtists = params.librarySignals?.artists ?? [];
  const libGenres = params.librarySignals?.genres ?? [];
  const libAlbums = params.librarySignals?.albums ?? [];
  const libTracks = params.librarySignals?.recentTracks ?? [];

  const hasSignals =
    params.previousBuys.length > 0 ||
    libArtists.length > 0 ||
    libGenres.length > 0 ||
    libAlbums.length > 0 ||
    params.tasteProfile.topGenres.length > 0 ||
    params.tasteProfile.topArtists.length > 0 ||
    params.tasteProfile.recentSeeds.length > 0;

  if (!hasSignals) return [];

  const dailyAngles = [
    "Follow-up studio albums by artists from their previous buys or library, plus close collaborators.",
    "Sonic sister albums that match the production warmth and mood of their bought vinyls.",
    "Cross-era classics alongside modern records bridging their favorite genres.",
    "Atmospheric deep-cut studio albums ideal for long study sessions.",
    "Fresh genre-adjacent discoveries expanding beyond artists they already collect.",
    "Warm instrumental, soul, or indie counterparts tailored to their saved crates.",
  ];
  const angleIndex =
    hashString(`${params.dateKey}:angle:${params.refreshCount}`) % dailyAngles.length;

  const buyLines =
    params.previousBuys.length > 0
      ? params.previousBuys
          .slice(0, 10)
          .map(
            (b) =>
              `"${b.title}" by ${b.artist}${b.genre ? ` (${b.genre})` : ""}${b.isFullAlbum ? "" : " [single tracks]"}`,
          )
          .join("; ")
      : "None yet";

  const libraryAlbumLines =
    libAlbums.length > 0
      ? libAlbums
          .slice(0, 12)
          .map((a) => `"${a.title}" by ${a.artist}`)
          .join("; ")
      : "None yet";

  const combinedGenres = Array.from(
    new Set([...libGenres, ...params.tasteProfile.topGenres]),
  ).slice(0, 8);
  const combinedArtists = Array.from(
    new Set([...libArtists, ...params.tasteProfile.topArtists]),
  ).slice(0, 10);
  const combinedSeeds = Array.from(
    new Set([...libTracks, ...params.tasteProfile.recentSeeds]),
  ).slice(0, 10);

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });

    const prompt = [
      `You are curating today's 5-bin vinyl selection for the AIRROOM Student Record Store on ${params.dateKey} (wave #${params.refreshCount + 1}).`,
      `Today's curation lens: ${dailyAngles[angleIndex]}`,
      `Student's previous Record Store buys (recommend follow-up albums or closely matched sonic cousins — DO NOT repeat these titles): ${buyLines}`,
      `Music in student's library & shelf (DO NOT repeat already-owned full titles): ${libraryAlbumLines}`,
      `- Top library & listening artists: ${combinedArtists.join(", ") || "Diverse study music"}`,
      `- Top genres: ${combinedGenres.join(", ") || "Diverse study music"}`,
      `- Preferred eras: ${params.tasteProfile.preferredDecades.join(", ") || "Any"}`,
      `- Recent library / crate songs: ${combinedSeeds.join(" | ") || "None yet"}`,
      `Propose 8 distinct real studio albums (NO live albums, NO greatest hits, NO karaoke/tribute, NO duplicates of owned/bought albums above, max 1 album per artist).`,
      `Make today's picks genuinely feel tailored to their previous buys and library while rotating fresh discoveries for ${params.dateKey}.`,
      `Keep each rationale under 12 words referencing why it fits a specific previous buy, library artist, or genre.`,
    ].join("\n");

    const response = await Promise.race([
      ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                artist: { type: Type.STRING },
                title: { type: Type.STRING },
                rationale: { type: Type.STRING },
              },
              required: ["artist", "title", "rationale"],
            },
          },
        },
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Curation timed out")), 7500),
      ),
    ]);

    const rawText = (response.text ?? "").trim();
    if (!rawText) return [];
    const parsed = JSON.parse(rawText) as unknown;
    if (!Array.isArray(parsed)) return [];

    const out: DailyCandidateProposal[] = [];
    for (const row of parsed) {
      if (!row || typeof row !== "object") continue;
      const rec = row as { artist?: unknown; title?: unknown; rationale?: unknown };
      const artist = typeof rec.artist === "string" ? rec.artist.trim() : "";
      const title = typeof rec.title === "string" ? rec.title.trim() : "";
      const rationale = typeof rec.rationale === "string" ? rec.rationale.trim() : "";
      if (!artist || !title) continue;
      const key = normalizeAlbumIdentityKey(artist, title);
      if (params.excludeKeys.has(key)) continue;
      out.push({
        artist: artist.slice(0, 120),
        title: title.slice(0, 120),
        rationale:
          rationale.slice(0, 140) || "Tailored to your library & recent buys",
        sourceKind: "gemini",
      });
    }
    return out;
  } catch {
    return [];
  }
}

function getDayRotationIndex(dateKey: string, refreshCount: number): number {
  const parsed = Date.parse(`${dateKey}T00:00:00Z`);
  const epochDays = Number.isFinite(parsed)
    ? Math.floor(parsed / 86_400_000)
    : hashString(dateKey);
  return Math.abs(epochDays + refreshCount * 3);
}

const NON_STUDIO_ALBUM_RE =
  /\b(?:itunes session|spotify singles|apple music live|in concert|mtv unplugged|live at|live from|remixes|karaoke|instrumental version)\b|\s-\s*(?:ep|single)\b/i;

function filterStudioLpsFirst(
  albums: readonly RecordStoreOffer[],
  ownedIds: Set<string>,
  excludeKeys: Set<string>,
): RecordStoreOffer[] {
  const base = albums.filter((alb) => {
    if (ownedIds.has(alb.collectionId)) return false;
    const key = normalizeAlbumIdentityKey(alb.artist, alb.title);
    return Boolean(key && key !== "::" && !excludeKeys.has(key));
  });
  const studioLps = base.filter(
    (alb) => alb.trackCount >= 7 && !NON_STUDIO_ALBUM_RE.test(alb.title),
  );
  if (studioLps.length > 0) return studioLps;
  const cleanReleases = base.filter((alb) => !NON_STUDIO_ALBUM_RE.test(alb.title));
  return cleanReleases.length > 0 ? cleanReleases : base;
}

async function proposeLiveLibraryAndBuyCandidates(params: {
  dateKey: string;
  refreshCount: number;
  tasteProfile: StudentTasteProfile;
  previousBuys: DailyStorePurchaseSignal[];
  librarySignals?: DailyStoreLibrarySignal;
  ownedIds: Set<string>;
  excludeKeys: Set<string>;
}): Promise<DailyCandidateProposal[]> {
  const dayStep = getDayRotationIndex(params.dateKey, params.refreshCount);
  const seedArtists: Array<{ artist: string; buyTitle?: string }> = [];
  const seenArtists = new Set<string>();

  for (const buy of params.previousBuys) {
    const clean = buy.artist.trim();
    const norm = normalizeKey(clean);
    if (!norm || seenArtists.has(norm)) continue;
    seenArtists.add(norm);
    seedArtists.push({ artist: clean, buyTitle: buy.title });
  }

  for (const artist of [
    ...(params.librarySignals?.artists ?? []),
    ...params.tasteProfile.topArtists,
  ]) {
    const clean = artist.trim();
    const norm = normalizeKey(clean);
    if (!norm || seenArtists.has(norm)) continue;
    seenArtists.add(norm);
    seedArtists.push({ artist: clean });
  }

  const pickedArtists: Array<{ artist: string; buyTitle?: string }> = [];
  if (seedArtists.length > 0) {
    const buySeeds = seedArtists.filter((s) => Boolean(s.buyTitle));
    const libSeeds = seedArtists.filter((s) => !s.buyTitle);

    if (buySeeds.length > 0) {
      const bIdx = dayStep % buySeeds.length;
      pickedArtists.push(buySeeds[bIdx]);
    }
    const remainingPool = seedArtists.filter(
      (s) => !pickedArtists.some((p) => normalizeKey(p.artist) === normalizeKey(s.artist)),
    );
    const targetPool = libSeeds.length > 0 ? libSeeds : remainingPool;
    if (targetPool.length > 0) {
      const start = dayStep % targetPool.length;
      for (let offset = 0; offset < targetPool.length && pickedArtists.length < 3; offset++) {
        const candidate = targetPool[(start + offset) % targetPool.length];
        if (!pickedArtists.some((p) => normalizeKey(p.artist) === normalizeKey(candidate.artist))) {
          pickedArtists.push(candidate);
        }
      }
    }
  }

  const buyGenres = params.previousBuys
    .map((b) => (b.genre || "").trim())
    .filter((g) => g && g.toLowerCase() !== "music");
  const allGenres = Array.from(
    new Set([
      ...buyGenres,
      ...(params.librarySignals?.genres ?? []),
      ...params.tasteProfile.topGenres,
    ]),
  ).filter((g) => g && g.toLowerCase() !== "music");

  let genreQuery: { genre: string; term: string } | null = null;
  if (allGenres.length > 0) {
    const gIdx = dayStep % allGenres.length;
    const chosenGenre = allGenres[gIdx];
    const era =
      params.tasteProfile.preferredDecades.length > 0
        ? params.tasteProfile.preferredDecades[
            dayStep % params.tasteProfile.preferredDecades.length
          ]
        : "";
    const modifiers = ["essential", "classic", "vinyl", "acoustic", "late night", "chill"];
    const mod = modifiers[dayStep % modifiers.length];
    genreQuery = {
      genre: chosenGenre,
      term: era ? `${chosenGenre} ${era}` : `${chosenGenre} ${mod}`,
    };
  }

  const [artistResults, genreResults] = await Promise.all([
    Promise.all(
      pickedArtists.map(async (seed) => {
        try {
          const albums = await Promise.race([
            fetchRecordStoreArtistAlbums({ artistName: seed.artist, limit: 12 }),
            new Promise<RecordStoreOffer[]>((resolve) =>
              setTimeout(() => resolve([]), 4500),
            ),
          ]);
          return { seed, albums };
        } catch {
          return { seed, albums: [] as RecordStoreOffer[] };
        }
      }),
    ),
    genreQuery
      ? Promise.race([
          searchRecordStoreAlbums(genreQuery.term, 8),
          new Promise<RecordStoreOffer[]>((resolve) =>
            setTimeout(() => resolve([]), 4500),
          ),
        ]).catch(() => [] as RecordStoreOffer[])
      : Promise.resolve([] as RecordStoreOffer[]),
  ]);

  const proposals: DailyCandidateProposal[] = [];

  for (const { seed, albums } of artistResults) {
    const freshAlbums = filterStudioLpsFirst(
      albums,
      params.ownedIds,
      params.excludeKeys,
    );
    if (freshAlbums.length === 0) continue;
    const rotStart = dayStep % freshAlbums.length;
    const picked = freshAlbums[rotStart];
    proposals.push({
      collectionId: picked.collectionId,
      artist: picked.artist,
      title: picked.title,
      rationale: seed.buyTitle
        ? `Because you bought "${seed.buyTitle}" · More from ${picked.artist}`
        : `From ${picked.artist} in your library`,
      sourceKind: seed.buyTitle ? "buy-followup" : "library-artist",
    });
  }

  const freshGenreAlbums = filterStudioLpsFirst(
    genreResults,
    params.ownedIds,
    params.excludeKeys,
  );
  if (freshGenreAlbums.length > 0 && genreQuery) {
    const start = dayStep % freshGenreAlbums.length;
    for (let i = 0; i < Math.min(3, freshGenreAlbums.length); i++) {
      const alb = freshGenreAlbums[(start + i) % freshGenreAlbums.length];
      proposals.push({
        collectionId: alb.collectionId,
        artist: alb.artist,
        title: alb.title,
        rationale: `Tuned to your ${genreQuery.genre} library · Daily discovery`,
        sourceKind: "genre-discovery",
      });
    }
  }

  return proposals;
}

function rankFallbackPool(params: {
  dateKey: string;
  refreshCount: number;
  tasteProfile: StudentTasteProfile;
  previousBuys: DailyStorePurchaseSignal[];
  librarySignals?: DailyStoreLibrarySignal;
  excludeKeys: Set<string>;
}): DailyCandidateProposal[] {
  const genresLower = Array.from(
    new Set([
      ...(params.librarySignals?.genres ?? []),
      ...params.tasteProfile.topGenres,
      ...params.previousBuys.map((b) => b.genre || "").filter(Boolean),
    ].map((g) => g.toLowerCase())),
  );
  const artistsLower = Array.from(
    new Set([
      ...(params.librarySignals?.artists ?? []),
      ...params.tasteProfile.topArtists,
      ...params.previousBuys.map((b) => b.artist),
    ].map((a) => a.toLowerCase())),
  );
  const decadesSet = new Set(params.tasteProfile.preferredDecades);

  const eligible = CURATED_ROTATION_POOL.filter((item) => {
    const key = normalizeAlbumIdentityKey(item.artist, item.title);
    return !params.excludeKeys.has(key);
  });

  const computeBaseScore = (item: CuratedSeedAlbum) => {
    let genreHits = 0;
    for (const g of item.genres) {
      const gl = g.toLowerCase();
      if (genresLower.some((tg) => tg.includes(gl) || gl.includes(tg))) {
        genreHits += 1;
      }
    }
    // Cap taste affinity so daily rotation jitter always meaningfully rotates fresh picks
    let tasteScore = Math.min(20, genreHits * 10);
    if (artistsLower.some((ta) => ta.includes(item.artist.toLowerCase()) || item.artist.toLowerCase().includes(ta))) {
      tasteScore += 12;
    }
    if (decadesSet.has(item.decade)) {
      tasteScore += 5;
    }
    return Math.min(34, tasteScore);
  };

  // Identify top candidates from the previous 2 calendar days so consecutive days rotate cleanly
  const recentWinnerKeys = new Set<string>();
  for (const delta of [-1, -2]) {
    const pastDate = shiftDateKey(params.dateKey, delta);
    const pastTop = eligible
      .map((item) => {
        const jitter =
          hashString(`${pastDate}:w0:${item.artist}:${item.title}`) % 59;
        return { item, score: computeBaseScore(item) + jitter };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
    for (const { item } of pastTop) {
      recentWinnerKeys.add(normalizeAlbumIdentityKey(item.artist, item.title));
    }
  }

  const scored = eligible.map((item) => {
    const baseTaste = computeBaseScore(item);
    const dailyJitter =
      hashString(
        `${params.dateKey}:w${params.refreshCount}:${item.artist}:${item.title}`,
      ) % 59;
    const key = normalizeAlbumIdentityKey(item.artist, item.title);
    const cooldownPenalty = recentWinnerKeys.has(key) ? 45 : 0;
    return {
      item,
      score: baseTaste + dailyJitter - cooldownPenalty,
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.map(({ item }) => {
    const matchedGenre = item.genres.find((g) =>
      genresLower.some((tg) => tg.includes(g.toLowerCase()) || g.toLowerCase().includes(tg)),
    );
    const matchedBuy = params.previousBuys.find((b) =>
      b.genre && item.genres.some((g) => g.toLowerCase() === b.genre?.toLowerCase()),
    );
    const rationale = matchedBuy
      ? `Echoes your "${matchedBuy.title}" buy · ${item.rationale}`
      : matchedGenre
        ? `Matches your ${matchedGenre} library · ${item.rationale}`
        : item.rationale;
    return {
      artist: item.artist,
      title: item.title,
      rationale: rationale.slice(0, 140),
      sourceKind: "curated",
    };
  });
}

export async function generateDailyRecordStore(params: {
  dateKey: string;
  tasteProfile: StudentTasteProfile;
  ownedCollectionIds: string[];
  ownedAlbumKeys?: string[];
  previousBuys?: DailyStorePurchaseSignal[];
  librarySignals?: DailyStoreLibrarySignal;
  forceRefresh?: boolean;
  refreshCount?: number;
  excludeCollectionIds?: string[];
}): Promise<RecordStoreOffer[]> {
  const cleanDateKey = /^\d{4}-\d{2}-\d{2}$/.test(params.dateKey)
    ? params.dateKey
    : new Date().toISOString().slice(0, 10);
  const refreshCount =
    typeof params.refreshCount === "number" && Number.isFinite(params.refreshCount)
      ? Math.max(0, Math.min(2, Math.floor(params.refreshCount)))
      : 0;

  const ownedSet = new Set(
    params.ownedCollectionIds.map((id) => String(id).trim()).filter(Boolean),
  );
  const ownedNormalizedKeys = new Set<string>(
    (params.ownedAlbumKeys ?? [])
      .map((k) => {
        const [a, t] = String(k).split("::");
        return a !== undefined && t !== undefined ? normalizeAlbumIdentityKey(a, t) : String(k).trim().toLowerCase();
      })
      .filter((k) => Boolean(k) && k !== "::"),
  );
  const previousBuys = Array.isArray(params.previousBuys) ? params.previousBuys : [];
  for (const buy of previousBuys) {
    if (buy.isFullAlbum !== false) {
      const k = normalizeAlbumIdentityKey(buy.artist, buy.title);
      if (k && k !== "::") ownedNormalizedKeys.add(k);
    }
    if (buy.collectionId && buy.isFullAlbum !== false) {
      ownedSet.add(buy.collectionId.trim());
    }
  }

  const excludedIds = new Set(
    (params.excludeCollectionIds ?? []).map((id) => String(id).trim()).filter(Boolean),
  );
  const tasteSig = [
    ...previousBuys.slice(0, 8).map((b) => `${b.artist}:${b.title}`),
    ...(params.librarySignals?.artists ?? []).slice(0, 6),
    ...(params.librarySignals?.genres ?? []).slice(0, 5),
    ...params.tasteProfile.topGenres.slice(0, 4),
    ...params.tasteProfile.topArtists.slice(0, 4),
    ...Array.from(ownedNormalizedKeys).sort().slice(0, 10),
  ]
    .join("|")
    .toLowerCase();
  const cacheKey = `${cleanDateKey}::r${refreshCount}::${hashString(tasteSig)}::${[...ownedSet].sort().join(",")}`;

  if (!params.forceRefresh) {
    const cached = dailyOfferCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now() && cached.offers.length === 5) {
      return cached.offers;
    }
  }

  const excludeKeys = new Set<string>(ownedNormalizedKeys);
  const [geminiCandidates, liveCandidates] = await Promise.all([
    proposePersonalizedAlbumsWithGemini({
      dateKey: cleanDateKey,
      refreshCount,
      tasteProfile: params.tasteProfile,
      previousBuys,
      librarySignals: params.librarySignals,
      excludeKeys,
    }),
    proposeLiveLibraryAndBuyCandidates({
      dateKey: cleanDateKey,
      refreshCount,
      tasteProfile: params.tasteProfile,
      previousBuys,
      librarySignals: params.librarySignals,
      ownedIds: ownedSet,
      excludeKeys,
    }),
  ]);

  const fallbackCandidates = rankFallbackPool({
    dateKey: cleanDateKey,
    refreshCount,
    tasteProfile: params.tasteProfile,
    previousBuys,
    librarySignals: params.librarySignals,
    excludeKeys,
  });

  // Interleave live artist/buy follow-ups, Gemini curations, and rotated curated pool so every daily store feels cohesive and fresh
  const blendedRaw: DailyCandidateProposal[] = [];
  const maxLen = Math.max(liveCandidates.length, geminiCandidates.length, fallbackCandidates.length);
  for (let i = 0; i < maxLen; i++) {
    if (i < liveCandidates.length) blendedRaw.push(liveCandidates[i]);
    if (i < geminiCandidates.length) blendedRaw.push(geminiCandidates[i]);
    if (i < fallbackCandidates.length) blendedRaw.push(fallbackCandidates[i]);
  }

  const combinedCandidates: DailyCandidateProposal[] = [];
  const seenCandidateKeys = new Set<string>();
  const artistCountsInQueue = new Map<string, number>();
  for (const cand of blendedRaw) {
    const key = normalizeAlbumIdentityKey(cand.artist, cand.title);
    if (!key || key === "::" || seenCandidateKeys.has(key) || excludeKeys.has(key)) continue;
    const artistKey = normalizeKey(cand.artist);
    const count = artistCountsInQueue.get(artistKey) ?? 0;
    if (count >= 1 && combinedCandidates.length < 18) continue;
    seenCandidateKeys.add(key);
    if (artistKey) artistCountsInQueue.set(artistKey, count + 1);
    combinedCandidates.push(cand);
  }

  const offers: RecordStoreOffer[] = [];
  const seenCollectionIds = new Set<string>();
  const seenAlbumKeys = new Set<string>();
  const seenArtistsInOffer = new Set<string>();

  const tryAddResolvedAlbum = (album: RecordStoreOffer | null, strictArtistCap: boolean) => {
    if (!album) return false;
    if (ownedSet.has(album.collectionId)) return false;
    if (excludedIds.has(album.collectionId)) return false;
    if (seenCollectionIds.has(album.collectionId)) return false;
    const albumKey = normalizeAlbumIdentityKey(album.artist, album.title);
    if (!albumKey || albumKey === "::") return false;
    if (ownedNormalizedKeys.has(albumKey) || seenAlbumKeys.has(albumKey)) return false;
    const artistNorm = normalizeKey(album.artist);
    if (strictArtistCap && artistNorm && seenArtistsInOffer.has(artistNorm)) return false;

    seenCollectionIds.add(album.collectionId);
    seenAlbumKeys.add(albumKey);
    if (artistNorm) seenArtistsInOffer.add(artistNorm);
    offers.push({
      ...album,
      offerId: `daily-${cleanDateKey}-r${refreshCount}-${offers.length + 1}-${album.collectionId}`,
      isWildcardSlot: false,
    });
    return true;
  };

  // Resolve up to 7 candidates in parallel using fast pressing discovery so daily curation finishes in seconds
  const batchSizes = [7, 5, 5];
  let cursor = 0;
  for (const batchSize of batchSizes) {
    if (offers.length >= 5 || cursor >= combinedCandidates.length) break;
    const slice = combinedCandidates.slice(cursor, cursor + batchSize);
    cursor += slice.length;
    const resolved = await Promise.all(
      slice.map((cand) =>
        fetchAlbumEditionDetails({
          collectionId: cand.collectionId,
          artist: cand.artist,
          title: cand.title,
          rationale: cand.rationale,
          isWildcard: false,
          enrichYoutube: false,
          fastPressings: true,
        }),
      ),
    );
    for (const album of resolved) {
      if (offers.length >= 5) break;
      tryAddResolvedAlbum(album, true);
    }
  }

  // Last-resort fill if strict artist cap or excludeCollectionIds filtered too aggressively
  if (offers.length < 5) {
    for (let start = 0; start < combinedCandidates.length && offers.length < 5; start += 4) {
      const slice = combinedCandidates.slice(start, start + 4);
      const resolved = await Promise.all(
        slice.map((cand) =>
          fetchAlbumEditionDetails({
            collectionId: cand.collectionId,
            artist: cand.artist,
            title: cand.title,
            rationale: cand.rationale,
            isWildcard: false,
            enrichYoutube: false,
            fastPressings: true,
          }),
        ),
      );
      for (const album of resolved) {
        if (!album) continue;
        const albumKey = normalizeAlbumIdentityKey(album.artist, album.title);
        if (
          ownedSet.has(album.collectionId) ||
          ownedNormalizedKeys.has(albumKey) ||
          seenCollectionIds.has(album.collectionId) ||
          seenAlbumKeys.has(albumKey)
        ) {
          continue;
        }
        seenCollectionIds.add(album.collectionId);
        seenAlbumKeys.add(albumKey);
        offers.push({
          ...album,
          offerId: `daily-${cleanDateKey}-r${refreshCount}-${offers.length + 1}-${album.collectionId}`,
          isWildcardSlot: false,
        });
        if (offers.length >= 5) break;
      }
    }
  }

  if (offers.length > 0) {
    dailyOfferCache.set(cacheKey, {
      expiresAt: Date.now() + 1000 * 60 * 30,
      offers,
    });
    if (dailyOfferCache.size > 40) {
      const oldest = dailyOfferCache.keys().next().value;
      if (oldest) dailyOfferCache.delete(oldest);
    }
  }

  return offers;
}
