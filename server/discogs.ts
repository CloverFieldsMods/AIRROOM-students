import {
  findSpecialPressing,
  type DiscArtMetadata,
  type FinishType,
  type PatternType,
  type PressingType,
  type PressingVariant,
} from "./pressingFinder.ts";

export type { DiscArtMetadata, FinishType, PatternType, PressingType, PressingVariant };

const discArtCache = new Map<string, { data: DiscArtMetadata; isFull: boolean }>();

export async function lookupDiscArtMetadata(params: {
  artist: string;
  title: string;
  album: string;
  fast?: boolean;
}): Promise<DiscArtMetadata> {
  const artist = params.artist.trim().slice(0, 120);
  const title = params.title.trim().slice(0, 120);
  const album = params.album.trim().slice(0, 120);
  const fast = Boolean(params.fast);

  const cacheKey = `${artist.toLowerCase()}|${(album || title).toLowerCase()}`;
  const cached = discArtCache.get(cacheKey);
  if (cached && (cached.isFull || fast)) return cached.data;

  const resolved = await findSpecialPressing({ artist, title, album, fast });
  const hasUsefulData = Boolean(
    resolved.source ||
      resolved.discArtUrl ||
      resolved.vinylColorHex ||
      resolved.pressingType ||
      (resolved.variants && resolved.variants.length > 0),
  );
  if (hasUsefulData) {
    if (discArtCache.size > 200) {
      const oldest = discArtCache.keys().next().value;
      if (oldest) discArtCache.delete(oldest);
    }
    discArtCache.set(cacheKey, { data: resolved, isFull: !fast });
  }
  return resolved;
}
