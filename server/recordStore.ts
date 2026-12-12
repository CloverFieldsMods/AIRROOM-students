import { GoogleGenAI, Type } from "@google/genai";
import type {
  AlbumPressingSpec,
  RecordStoreArtistResult,
  RecordStoreOffer,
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
];

const PRESSING_PALETTES: AlbumPressingSpec[] = [
  {
    pressingType: "color",
    primaryHex: "#9E8CF9",
    secondaryHex: null,
    splatterColors: null,
    splatterStyle: null,
    isTranslucent: true,
    editionLabel: "Translucent Lavender Pressing",
  },
  {
    pressingType: "splatter",
    primaryHex: "#F4F0FA",
    secondaryHex: "#78B7FA",
    splatterColors: ["#78B7FA", "#A998FA", "#F4A3F1"],
    splatterStyle: "starburst",
    isTranslucent: false,
    editionLabel: "Aurora Starburst Splatter",
  },
  {
    pressingType: "liquid",
    primaryHex: "#78B7FA",
    secondaryHex: "#9FC9FA",
    splatterColors: ["#BFE0FE", "#FFFFFF"],
    splatterStyle: "speckled",
    isTranslucent: true,
    editionLabel: "Sky Glass Liquid Edition",
  },
  {
    pressingType: "color",
    primaryHex: "#D97706",
    secondaryHex: null,
    splatterColors: null,
    splatterStyle: null,
    isTranslucent: true,
    editionLabel: "Warm Amber Translucent LP",
  },
  {
    pressingType: "splatter",
    primaryHex: "#18181B",
    secondaryHex: "#F59E0B",
    splatterColors: ["#F59E0B", "#E11D48", "#FFFFFF"],
    splatterStyle: "streaks",
    isTranslucent: false,
    editionLabel: "Midnight Streak Splatter",
  },
  {
    pressingType: "color",
    primaryHex: "#0D9488",
    secondaryHex: null,
    splatterColors: null,
    splatterStyle: null,
    isTranslucent: true,
    editionLabel: "Seafoam Mint Audiophile LP",
  },
  {
    pressingType: "color",
    primaryHex: "#BE123C",
    secondaryHex: null,
    splatterColors: null,
    splatterStyle: null,
    isTranslucent: true,
    editionLabel: "Ruby Velvet Edition",
  },
];

const dailyOfferCache = new Map<string, { expiresAt: number; offers: RecordStoreOffer[] }>();
const albumDetailCache = new Map<string, { expiresAt: number; album: RecordStoreOffer }>();
const artistAlbumsCache = new Map<string, { expiresAt: number; albums: RecordStoreOffer[] }>();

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

export function buildFallbackPressing(seed: string): AlbumPressingSpec {
  const idx = hashString(seed) % PRESSING_PALETTES.length;
  return { ...PRESSING_PALETTES[idx] };
}

export function calculateAlbumPrice(
  trackCount: number,
  pressing: AlbumPressingSpec,
  isWildcard = false,
): number {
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

async function resolveAlbumPressing(
  artist: string,
  albumTitle: string,
  sampleTrackTitle: string,
  collectionId: string,
): Promise<AlbumPressingSpec> {
  const fallback = buildFallbackPressing(`${collectionId}:${artist}:${albumTitle}`);
  try {
    const meta = await Promise.race([
      lookupDiscArtMetadata({
        artist,
        title: sampleTrackTitle || albumTitle,
        album: albumTitle,
      }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 1800)),
    ]);
    if (!meta || !meta.vinylColorHex) {
      return fallback;
    }
    const pressingType: VinylPressingType | null =
      meta.pressingType === "liquid" ||
      meta.pressingType === "splatter" ||
      meta.pressingType === "color"
        ? meta.pressingType
        : "color";
    const splatterStyle: VinylSplatterStyle | null =
      meta.splatterStyle === "starburst" ||
      meta.splatterStyle === "streaks" ||
      meta.splatterStyle === "speckled" ||
      meta.splatterStyle === "multicolor"
        ? meta.splatterStyle
        : null;

    return {
      pressingType,
      primaryHex: meta.vinylColorHex,
      secondaryHex: meta.vinylSecondaryHex ?? null,
      splatterColors:
        Array.isArray(meta.splatterColors) && meta.splatterColors.length > 0
          ? meta.splatterColors.slice(0, 5)
          : null,
      splatterStyle,
      isTranslucent: Boolean(meta.isTranslucent),
      editionLabel: (meta.vinylColorLabel || meta.pressingFormat || fallback.editionLabel).slice(
        0,
        80,
      ),
    };
  } catch {
    return fallback;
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

export async function fetchRecordStoreArtistAlbums(params: {
  artistId?: string;
  artistName?: string;
  limit?: number;
}): Promise<RecordStoreOffer[]> {
  const cleanId = (params.artistId || "").replace(/[^0-9]/g, "");
  const cleanName = (params.artistName || "").trim().slice(0, 140);
  const clamped = Math.max(1, Math.min(40, Math.floor(params.limit ?? 24)));
  if (!cleanId && !cleanName) return [];

  const cacheKey = `${cleanId || normalizeKey(cleanName)}::${clamped}`;
  const cached = artistAlbumsCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.albums;
  }

  let items: ITunesAlbumItem[] = [];
  if (cleanId) {
    try {
      const lookupUrl = `https://itunes.apple.com/lookup?id=${encodeURIComponent(
        cleanId,
      )}&entity=album&limit=50&country=US`;
      const res = await fetch(lookupUrl, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(7000),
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

  if (items.length === 0 && cleanName) {
    try {
      const searchUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(
        cleanName,
      )}&entity=album&attribute=artistTerm&media=music&limit=35&country=US`;
      const res = await fetch(searchUrl, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(7000),
      });
      if (res.ok) {
        const json = (await res.json()) as { results?: ITunesAlbumItem[] };
        const targetNorm = normalizeKey(cleanName);
        items = (json.results ?? []).filter((r) => {
          if (!r.collectionId || !r.collectionName || !r.artistName) return false;
          const aNorm = normalizeKey(r.artistName);
          return aNorm === targetNorm || aNorm.includes(targetNorm) || targetNorm.includes(aNorm);
        });
      }
    } catch {
      items = [];
    }
  }

  const targetArtistNorm = normalizeKey(cleanName);
  const filtered = items
    .filter((item) => (item.trackCount ?? 0) >= 4)
    .sort((a, b) => {
      const aExact = targetArtistNorm && normalizeKey(a.artistName || "") === targetArtistNorm ? 1 : 0;
      const bExact = targetArtistNorm && normalizeKey(b.artistName || "") === targetArtistNorm ? 1 : 0;
      if (aExact !== bExact) return bExact - aExact;
      return String(b.releaseDate || "").localeCompare(String(a.releaseDate || ""));
    });

  const seenTitles = new Set<string>();
  const offers: RecordStoreOffer[] = [];
  for (const item of filtered) {
    if (!item.collectionId || !item.collectionName || !item.artistName) continue;
    const cid = String(item.collectionId);
    const titleNorm = normalizeKey(item.collectionName);
    if (!titleNorm || seenTitles.has(titleNorm)) continue;
    seenTitles.add(titleNorm);

    const pressing = buildFallbackPressing(`${cid}:${item.artistName}`);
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

  if (offers.length > 0) {
    artistAlbumsCache.set(cacheKey, {
      expiresAt: Date.now() + 1000 * 60 * 60 * 6,
      albums: offers,
    });
    if (artistAlbumsCache.size > 120) {
      const oldest = artistAlbumsCache.keys().next().value;
      if (oldest) artistAlbumsCache.delete(oldest);
    }
  }

  return offers;
}

export async function searchRecordStoreAlbums(
  query: string,
  limit = 8,
): Promise<RecordStoreOffer[]> {
  const cleaned = query.trim().slice(0, 120);
  if (!cleaned) return [];
  const clamped = Math.max(1, Math.min(12, Math.floor(limit)));

  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
      cleaned,
    )}&entity=album&media=music&limit=${Math.min(25, clamped * 3)}&country=US`;
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { results?: ITunesAlbumItem[] };
    const items = Array.isArray(data.results) ? data.results : [];

    const seen = new Set<string>();
    const offers: RecordStoreOffer[] = [];
    for (const item of items) {
      if (!item.collectionId || !item.collectionName || !item.artistName) continue;
      if ((item.trackCount ?? 0) < 3) continue;
      const cid = String(item.collectionId);
      const dedupeKey = `${normalizeKey(item.artistName)}::${normalizeKey(item.collectionName)}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const pressing = buildFallbackPressing(`${cid}:${item.artistName}`);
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
        rationale: "Your own album choice · Wildcard Record Store selection",
        isWildcardSlot: true,
      });

      if (offers.length >= clamped) break;
    }
    return offers;
  } catch {
    return [];
  }
}

export async function fetchAlbumEditionDetails(params: {
  collectionId?: string;
  title?: string;
  artist?: string;
  rationale?: string;
  isWildcard?: boolean;
  enrichYoutube?: boolean;
}): Promise<RecordStoreOffer | null> {
  const rawCid = (params.collectionId || "").replace(/[^0-9]/g, "");
  const fallbackTitle = (params.title || "").trim();
  const fallbackArtist = (params.artist || "").trim();

  if (rawCid) {
    const cached = albumDetailCache.get(rawCid);
    if (cached && cached.expiresAt > Date.now()) {
      const cloned = {
        ...cached.album,
        ...(params.rationale ? { rationale: params.rationale } : {}),
        ...(typeof params.isWildcard === "boolean"
          ? {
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

  if (!collectionId && (fallbackTitle || fallbackArtist)) {
    const term = `${fallbackArtist} ${fallbackTitle}`.trim();
    const searchUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(
      term,
    )}&entity=album&media=music&limit=10&country=US`;
    try {
      const res = await fetch(searchUrl, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(6500),
      });
      if (res.ok) {
        const json = (await res.json()) as { results?: ITunesAlbumItem[] };
        const candidates = (json.results ?? []).filter(
          (r) => r.collectionId && r.collectionName && (r.trackCount ?? 0) >= 3,
        );
        const targetNorm = normalizeKey(fallbackTitle);
        const artistNorm = normalizeKey(fallbackArtist);
        candidates.sort((a, b) => {
          const scoreItem = (it: ITunesAlbumItem) => {
            const cNorm = normalizeKey(it.collectionName || "");
            const aNorm = normalizeKey(it.artistName || "");
            let s = 0;
            if (targetNorm && cNorm === targetNorm) s += 10;
            else if (targetNorm && cNorm.includes(targetNorm)) s += 5;
            if (artistNorm && aNorm === artistNorm) s += 10;
            else if (artistNorm && aNorm.includes(artistNorm)) s += 5;
            if (/live|deluxe|karaoke|tribute/i.test(it.collectionName || "") && !/live|deluxe/i.test(fallbackTitle)) {
              s -= 4;
            }
            return s;
          };
          return scoreItem(b) - scoreItem(a);
        });
        if (candidates[0]?.collectionId) {
          albumMeta = candidates[0];
          collectionId = String(candidates[0].collectionId);
        }
      }
    } catch {
      return null;
    }
  }

  if (!collectionId) return null;

  try {
    const lookupUrl = `https://itunes.apple.com/lookup?id=${encodeURIComponent(
      collectionId,
    )}&entity=song&limit=55&country=US`;
    const res = await fetch(lookupUrl, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      results?: Array<ITunesAlbumItem & ITunesTrackItem>;
    };
    const results = Array.isArray(json.results) ? json.results : [];
    const collectionRow =
      results.find((r) => r.wrapperType === "collection") || albumMeta;
    const songRows = results.filter(
      (r) => r.wrapperType === "track" && Boolean(r.trackName),
    );

    if (songRows.length === 0) return null;

    const albumTitle = (
      collectionRow?.collectionName ||
      songRows[0]?.collectionName ||
      fallbackTitle ||
      "Album Edition"
    )
      .trim()
      .slice(0, 160);
    const albumArtist = (
      collectionRow?.artistName ||
      songRows[0]?.artistName ||
      fallbackArtist ||
      "Artist"
    )
      .trim()
      .slice(0, 160);
    const albumYear = (
      collectionRow?.releaseDate ||
      songRows[0]?.releaseDate ||
      ""
    ).slice(0, 4);
    const albumGenre = (
      collectionRow?.primaryGenreName ||
      songRows[0]?.primaryGenreName ||
      "Music"
    )
      .trim()
      .slice(0, 64);
    const albumArt = upgradeArtwork(
      collectionRow?.artworkUrl100 || songRows[0]?.artworkUrl100,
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

    const pressing = await resolveAlbumPressing(
      albumArtist,
      albumTitle,
      tracks[0]?.title || "",
      collectionId,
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
      price,
      rationale:
        params.rationale?.trim() ||
        `${albumGenre} album edition · ${tracks.length} tracks`,
      ...(params.isWildcard ? { isWildcardSlot: true } : {}),
    };

    albumDetailCache.set(collectionId, {
      expiresAt: Date.now() + 1000 * 60 * 60 * 6,
      album: offer,
    });
    if (albumDetailCache.size > 160) {
      const oldest = albumDetailCache.keys().next().value;
      if (oldest) albumDetailCache.delete(oldest);
    }

    return offer;
  } catch {
    return null;
  }
}

async function proposePersonalizedAlbumsWithGemini(params: {
  dateKey: string;
  tasteProfile: StudentTasteProfile;
  excludeKeys: Set<string>;
}): Promise<Array<{ artist: string; title: string; rationale: string }>> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return [];

  const hasSignals =
    params.tasteProfile.topGenres.length > 0 ||
    params.tasteProfile.topArtists.length > 0 ||
    params.tasteProfile.recentSeeds.length > 0;

  if (!hasSignals) return [];

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });

    const prompt = [
      `You are curating 5 daily vinyl album recommendations for the AIRROOM Student Record Store on date ${params.dateKey}.`,
      `Student listening taste:`,
      `- Top genres: ${params.tasteProfile.topGenres.join(", ") || "Diverse study music"}`,
      `- Favorite / played artists: ${params.tasteProfile.topArtists.join(", ") || "None yet"}`,
      `- Preferred eras: ${params.tasteProfile.preferredDecades.join(", ") || "Any"}`,
      `- Recent listening seeds: ${params.tasteProfile.recentSeeds.join(" | ") || "None yet"}`,
      `Suggest 7 well-known studio albums (real official releases, no live/karaoke/greatest hits) that feel cohesive with the student's listening profile while inviting subtle discovery.`,
      `Keep each rationale under 12 words explaining why it fits their taste.`,
    ].join("\n");

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: prompt,
      config: {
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
    });

    const rawText = (response.text ?? "").trim();
    if (!rawText) return [];
    const parsed = JSON.parse(rawText) as unknown;
    if (!Array.isArray(parsed)) return [];

    const out: Array<{ artist: string; title: string; rationale: string }> = [];
    for (const row of parsed) {
      if (!row || typeof row !== "object") continue;
      const rec = row as { artist?: unknown; title?: unknown; rationale?: unknown };
      const artist = typeof rec.artist === "string" ? rec.artist.trim() : "";
      const title = typeof rec.title === "string" ? rec.title.trim() : "";
      const rationale = typeof rec.rationale === "string" ? rec.rationale.trim() : "";
      if (!artist || !title) continue;
      const key = `${normalizeKey(artist)}::${normalizeKey(title)}`;
      if (params.excludeKeys.has(key)) continue;
      out.push({
        artist: artist.slice(0, 120),
        title: title.slice(0, 120),
        rationale:
          rationale.slice(0, 140) || "Tailored to your recent AIRROOM listening",
      });
    }
    return out;
  } catch {
    return [];
  }
}

function rankFallbackPool(params: {
  dateKey: string;
  tasteProfile: StudentTasteProfile;
  excludeKeys: Set<string>;
}): Array<{ artist: string; title: string; rationale: string }> {
  const genresLower = params.tasteProfile.topGenres.map((g) => g.toLowerCase());
  const artistsLower = params.tasteProfile.topArtists.map((a) => a.toLowerCase());
  const decadesSet = new Set(params.tasteProfile.preferredDecades);

  const scored = CURATED_ROTATION_POOL.filter((item) => {
    const key = `${normalizeKey(item.artist)}::${normalizeKey(item.title)}`;
    return !params.excludeKeys.has(key);
  }).map((item) => {
    let tasteScore = 0;
    for (const g of item.genres) {
      const gl = g.toLowerCase();
      if (genresLower.some((tg) => tg.includes(gl) || gl.includes(tg))) {
        tasteScore += 18;
      }
    }
    if (artistsLower.some((ta) => ta.includes(item.artist.toLowerCase()))) {
      tasteScore += 22;
    }
    if (decadesSet.has(item.decade)) {
      tasteScore += 8;
    }

    // Deterministic daily rotation jitter so missed albums return naturally in future cycles
    const dailyJitter =
      (hashString(`${params.dateKey}:${item.artist}:${item.title}`) % 100) / 5;
    return {
      item,
      score: tasteScore + dailyJitter,
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.map(({ item }) => {
    const matchedGenre = item.genres.find((g) =>
      genresLower.some((tg) => tg.includes(g.toLowerCase()) || g.toLowerCase().includes(tg)),
    );
    const rationale = matchedGenre
      ? `Matches your ${matchedGenre} listening · ${item.rationale}`
      : item.rationale;
    return {
      artist: item.artist,
      title: item.title,
      rationale: rationale.slice(0, 140),
    };
  });
}

export async function generateDailyRecordStore(params: {
  dateKey: string;
  tasteProfile: StudentTasteProfile;
  ownedCollectionIds: string[];
}): Promise<RecordStoreOffer[]> {
  const cleanDateKey = /^\d{4}-\d{2}-\d{2}$/.test(params.dateKey)
    ? params.dateKey
    : new Date().toISOString().slice(0, 10);

  const ownedSet = new Set(
    params.ownedCollectionIds.map((id) => String(id).trim()).filter(Boolean),
  );
  const tasteSig = [
    ...params.tasteProfile.topGenres.slice(0, 4),
    ...params.tasteProfile.topArtists.slice(0, 4),
  ]
    .join("|")
    .toLowerCase();
  const cacheKey = `${cleanDateKey}::${tasteSig}::${[...ownedSet].sort().join(",")}`;

  const cached = dailyOfferCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now() && cached.offers.length === 5) {
    return cached.offers;
  }

  const excludeKeys = new Set<string>();
  const geminiCandidates = await proposePersonalizedAlbumsWithGemini({
    dateKey: cleanDateKey,
    tasteProfile: params.tasteProfile,
    excludeKeys,
  });

  const fallbackCandidates = rankFallbackPool({
    dateKey: cleanDateKey,
    tasteProfile: params.tasteProfile,
    excludeKeys,
  });

  const combinedCandidates: Array<{
    artist: string;
    title: string;
    rationale: string;
  }> = [];
  const seenCandidateKeys = new Set<string>();
  for (const cand of [...geminiCandidates, ...fallbackCandidates]) {
    const key = `${normalizeKey(cand.artist)}::${normalizeKey(cand.title)}`;
    if (seenCandidateKeys.has(key)) continue;
    seenCandidateKeys.add(key);
    combinedCandidates.push(cand);
  }

  const offers: RecordStoreOffer[] = [];
  const seenCollectionIds = new Set<string>();

  // Resolve in small batches of 5 to keep latency snappy
  for (let start = 0; start < combinedCandidates.length && offers.length < 5; start += 5) {
    const slice = combinedCandidates.slice(start, start + 5);
    const resolved = await Promise.all(
      slice.map((cand) =>
        fetchAlbumEditionDetails({
          artist: cand.artist,
          title: cand.title,
          rationale: cand.rationale,
          isWildcard: false,
          enrichYoutube: false,
        }),
      ),
    );
    for (const album of resolved) {
      if (!album) continue;
      if (ownedSet.has(album.collectionId)) continue;
      if (seenCollectionIds.has(album.collectionId)) continue;
      seenCollectionIds.add(album.collectionId);
      offers.push({
        ...album,
        offerId: `daily-${cleanDateKey}-${offers.length + 1}-${album.collectionId}`,
        isWildcardSlot: false,
      });
      if (offers.length >= 5) break;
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
