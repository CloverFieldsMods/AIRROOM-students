import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Coins,
  Disc3,
  Eye,
  Lock,
  Pin,
  PinOff,
  Play,
  RotateCw,
  Search,
  ShoppingBag,
  Square,
  X,
} from "lucide-react";
import { fetchAlbumEditionSmart, lookupDiscArtSmart } from "../lib/apiClient";
import {
  MAX_PINNED_SHELF_ALBUMS,
  PRESSING_TIER_META,
  PRESSING_TIER_ORDER,
  SINGLE_TRACK_PRICE,
  buildFiveTierPressingVariants,
  calculateAlbumDiscount,
  classifyPressingTier,
  getNextLockedPressingTier,
  isTrackOwnedInAlbum,
  pressingVariantToSpec,
  sortUnlockedPressingTiers,
} from "../lib/recordStore";
import { vinylSfx } from "../lib/sfx";
import type {
  AlbumPressingSpec,
  CollectedAlbum,
  DiscArtMetadata,
  RecordStoreOffer,
  Track,
  VinylPressingTier,
} from "../types";
import VinylSleeveVisual from "./VinylSleeveVisual";

interface RecordShelfViewProps {
  albums: CollectedAlbum[];
  profileCoins: number;
  isFocusLocked: boolean;
  isLoadingAlbums: boolean;
  isPurchasingTrackId: string | null;
  isPurchasingAlbumId: string | null;
  isUnlockingPressingId: string | null;
  prefersReducedMotion: boolean;
  onTogglePin: (albumId: string) => void;
  onReorderAlbum: (albumId: string, direction: "earlier" | "later") => void;
  onSaveLinerNote: (albumId: string, note: string) => void;
  onLoadAlbumInBooth: (album: CollectedAlbum) => void;
  onPurchaseAlbum: (offer: RecordStoreOffer) => Promise<boolean>;
  onPurchaseSingleTrack: (offer: RecordStoreOffer, track: Track) => Promise<boolean>;
  onUnlockPressingTier: (
    album: CollectedAlbum,
    tier: VinylPressingTier,
    pressingSpec: AlbumPressingSpec,
  ) => Promise<boolean>;
  onSelectAlbumPressing: (album: CollectedAlbum, pressingSpec: AlbumPressingSpec) => void;
  onEnrichPartialAlbumMeta?: (
    albumId: string,
    meta: {
      collectionId: string;
      art: string | null;
      year: string;
      genre: string;
      totalAlbumTracks: number;
    },
  ) => void;
  onOpenStore: () => void;
}

function chunkIntoRows<T>(items: T[], rowSize: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += rowSize) {
    rows.push(items.slice(i, i + rowSize));
  }
  return rows;
}

export default function RecordShelfView({
  albums,
  profileCoins,
  isFocusLocked,
  isLoadingAlbums,
  isPurchasingTrackId,
  isPurchasingAlbumId,
  isUnlockingPressingId,
  prefersReducedMotion,
  onTogglePin,
  onReorderAlbum,
  onSaveLinerNote,
  onLoadAlbumInBooth,
  onPurchaseAlbum,
  onPurchaseSingleTrack,
  onUnlockPressingTier,
  onSelectAlbumPressing,
  onEnrichPartialAlbumMeta,
  onOpenStore,
}: RecordShelfViewProps) {
  const [filterQuery, setFilterQuery] = useState("");
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null);
  const [sleeveSide, setSleeveSide] = useState<"front" | "back">("front");
  const [noteDraft, setNoteDraft] = useState("");
  const [noteSavedFlash, setNoteSavedFlash] = useState(false);
  const [previewPlayingTrackId, setPreviewPlayingTrackId] = useState<
    string | null
  >(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const [discMetaByAlbumId, setDiscMetaByAlbumId] = useState<
    Record<string, DiscArtMetadata>
  >({});
  const [canonicalOfferByAlbumId, setCanonicalOfferByAlbumId] = useState<
    Record<string, RecordStoreOffer>
  >({});
  const [isLoadingCanonical, setIsLoadingCanonical] = useState(false);

  const orderedAlbums = useMemo(
    () => [...albums].sort((a, b) => a.shelfOrder - b.shelfOrder),
    [albums],
  );
  const pinnedAlbums = useMemo(
    () => orderedAlbums.filter((album) => album.isPinned).slice(0, MAX_PINNED_SHELF_ALBUMS),
    [orderedAlbums],
  );
  const filteredAlbums = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    if (!q) return orderedAlbums;
    return orderedAlbums.filter(
      (album) =>
        album.title.toLowerCase().includes(q) ||
        album.artist.toLowerCase().includes(q) ||
        album.genre.toLowerCase().includes(q),
    );
  }, [orderedAlbums, filterQuery]);

  const shelfRows = useMemo(() => chunkIntoRows(filteredAlbums, 4), [filteredAlbums]);

  const activeAlbum = useMemo(
    () => orderedAlbums.find((a) => a.id === selectedAlbumId) ?? null,
    [orderedAlbums, selectedAlbumId],
  );

  const stopPreviewAudio = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.src = "";
    }
    setPreviewPlayingTrackId(null);
  };

  useEffect(() => {
    return () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current.src = "";
      }
    };
  }, []);

  useEffect(() => {
    if (activeAlbum) {
      setNoteDraft(activeAlbum.personalNote || "");
      setNoteSavedFlash(false);
    } else {
      stopPreviewAudio();
      setSleeveSide("front");
    }
  }, [activeAlbum?.id]);

  // Resolve real Discogs / Vault pressings & canonical full album tracklist when inspecting a shelf sleeve
  useEffect(() => {
    if (!activeAlbum) return;
    let cancelled = false;

    if (!discMetaByAlbumId[activeAlbum.id]) {
      void lookupDiscArtSmart({
        artist: activeAlbum.artist,
        title: activeAlbum.tracks[0]?.title || activeAlbum.title,
        album: activeAlbum.title,
      })
        .then((raw) => {
          if (cancelled || !raw || typeof raw !== "object") return;
          setDiscMetaByAlbumId((prev) => ({
            ...prev,
            [activeAlbum.id]: raw as DiscArtMetadata,
          }));
        })
        .catch(() => {});
    }

    if (!activeAlbum.isFullAlbum && !canonicalOfferByAlbumId[activeAlbum.id]) {
      setIsLoadingCanonical(true);
      void fetchAlbumEditionSmart({
        collectionId: activeAlbum.collectionId.startsWith("starter-")
          ? undefined
          : activeAlbum.collectionId,
        title: activeAlbum.title,
        artist: activeAlbum.artist,
        isWildcard: true,
        enrichYoutube: false,
      })
        .then((offer) => {
          if (cancelled || !offer || offer.tracks.length === 0) return;
          setCanonicalOfferByAlbumId((prev) => ({
            ...prev,
            [activeAlbum.id]: offer,
          }));
          if (
            onEnrichPartialAlbumMeta &&
            (activeAlbum.collectionId.startsWith("starter-") ||
              activeAlbum.totalAlbumTracks < offer.tracks.length)
          ) {
            onEnrichPartialAlbumMeta(activeAlbum.id, {
              collectionId: offer.collectionId,
              art: offer.art,
              year: offer.year,
              genre: offer.genre,
              totalAlbumTracks: offer.tracks.length,
            });
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setIsLoadingCanonical(false);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [activeAlbum?.id, activeAlbum?.isFullAlbum]);

  useEffect(() => {
    if (!activeAlbum) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedAlbumId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeAlbum]);

  const handleTogglePreview = (trackId: string, previewUrl: string | null) => {
    if (!previewUrl) return;
    if (previewPlayingTrackId === trackId) {
      stopPreviewAudio();
      return;
    }
    stopPreviewAudio();
    const audio = new Audio(previewUrl);
    audio.volume = 0.75;
    audio.onended = () => setPreviewPlayingTrackId(null);
    audio.onerror = () => setPreviewPlayingTrackId(null);
    previewAudioRef.current = audio;
    setPreviewPlayingTrackId(trackId);
    void audio.play().catch(() => setPreviewPlayingTrackId(null));
  };

  const handleCommitNote = () => {
    if (!activeAlbum) return;
    const clean = noteDraft.trim().slice(0, 500);
    if (clean === (activeAlbum.personalNote || "").trim()) return;
    onSaveLinerNote(activeAlbum.id, clean);
    setNoteSavedFlash(true);
    window.setTimeout(() => setNoteSavedFlash(false), 1800);
  };

  const canPinMore = pinnedAlbums.length < MAX_PINNED_SHELF_ALBUMS;

  const activeFiveTier = useMemo(() => {
    if (!activeAlbum) return null;
    return buildFiveTierPressingVariants(
      discMetaByAlbumId[activeAlbum.id],
      activeAlbum.artist,
      activeAlbum.title,
      activeAlbum.art,
    );
  }, [activeAlbum, discMetaByAlbumId]);

  const activeUnlockedTiers = useMemo<VinylPressingTier[]>(() => {
    if (!activeAlbum) return ["black"];
    return activeAlbum.isFullAlbum
      ? [...PRESSING_TIER_ORDER]
      : sortUnlockedPressingTiers(activeAlbum.unlockedPressingTiers);
  }, [activeAlbum]);

  const activeNextLockedTier = useMemo(
    () => (activeAlbum?.isFullAlbum ? null : getNextLockedPressingTier(activeUnlockedTiers)),
    [activeAlbum?.isFullAlbum, activeUnlockedTiers],
  );

  const activeCanonicalOffer = useMemo<RecordStoreOffer | null>(() => {
    if (!activeAlbum || activeAlbum.isFullAlbum) return null;
    const fetched = canonicalOfferByAlbumId[activeAlbum.id];
    if (fetched) return fetched;
    return {
      offerId: `shelf-upgrade-${activeAlbum.id}`,
      collectionId: activeAlbum.collectionId,
      title: activeAlbum.title,
      artist: activeAlbum.artist,
      year: activeAlbum.year,
      genre: activeAlbum.genre,
      art: activeAlbum.art,
      trackCount: Math.max(activeAlbum.trackCount, activeAlbum.totalAlbumTracks || 10),
      tracks: activeAlbum.tracks,
      pressing: activeFiveTier?.byTier.liquid[0]
        ? pressingVariantToSpec(activeFiveTier.byTier.liquid[0])
        : activeAlbum.pressing,
      price: 40,
      rationale: "Upgrade from your shelf to unlock every track & all 5 pressings",
      isWildcardSlot: false,
    };
  }, [activeAlbum, canonicalOfferByAlbumId, activeFiveTier]);

  const activeAlbumDiscount = useMemo(() => {
    if (!activeCanonicalOffer) return null;
    return calculateAlbumDiscount(activeCanonicalOffer, albums);
  }, [activeCanonicalOffer, albums]);

  return (
    <motion.section
      key="student-record-shelf"
      aria-label="Personal Record Shelf"
      initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-6"
    >
      {/* Shelf Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[var(--ps-muted)]">
            Your Collection · 1 free playlist (max 50 tracks) · Unlimited shelf editions
          </p>
          <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--ps-ink)] leading-[1.1] [text-wrap:balance]">
            Personal Record Shelf
          </h1>
          <p className="mt-2 text-sm text-[var(--ps-muted)] max-w-2xl">
            Pin up to 4 favorites to your display stand, reorder your shelf rows, jot liner notes on the back sleeve, or load any album straight into the Study Booth.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="liquid-glass-surface rounded-2xl px-4 py-2.5 flex items-center gap-4">
            <div>
              <p className="text-[11px] font-medium text-[var(--ps-muted)]">
                Collected
              </p>
              <p className="font-display text-xl font-semibold font-mono tabular-nums text-[var(--ps-ink)]">
                {albums.length} / ∞
              </p>
            </div>
            <div className="h-7 w-px bg-[var(--ps-border)]" aria-hidden="true" />
            <div>
              <p className="text-[11px] font-medium text-[var(--ps-muted)]">
                Pinned Stand
              </p>
              <p className="font-display text-xl font-semibold font-mono tabular-nums text-[var(--ps-ink)]">
                {pinnedAlbums.length} / {MAX_PINNED_SHELF_ALBUMS}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isFocusLocked}
            onClick={onOpenStore}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold disabled:opacity-45 whitespace-nowrap shrink-0 transition-colors"
          >
            <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Record Store</span>
          </button>
        </div>
      </div>

      {isFocusLocked && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-[var(--ps-ink)] flex items-center gap-2 font-medium">
          <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
          <span>
            Focus timer is active. You can still inspect your record sleeves, while switching albums in the Study Booth unlocks at 00:00.
          </span>
        </div>
      )}

      {isLoadingAlbums && albums.length === 0 ? (
        <div className="liquid-glass-surface rounded-[28px] p-12 text-center text-sm text-[var(--ps-muted)]">
          Loading your record shelf…
        </div>
      ) : albums.length === 0 ? (
        <div className="liquid-glass-surface rounded-[28px] p-10 sm:p-14 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-3xl bento-lavender flex items-center justify-center">
            <Disc3 className="w-8 h-8" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="font-display text-xl font-semibold text-[var(--ps-ink)]">
              Your shelf is waiting for its first pressing
            </h2>
            <p className="text-xs sm:text-sm text-[var(--ps-muted)] leading-relaxed">
              Finish a 25-minute Pomodoro in the Study Booth to earn 50 study coins—enough to collect your first permanent album edition in the AIRROOM Record Store.
            </p>
          </div>
          <button
            type="button"
            disabled={isFocusLocked}
            onClick={onOpenStore}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold disabled:opacity-45 transition-colors"
          >
            <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Browse Today&apos;s Record Store</span>
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Top Pinned Display Stand */}
          {pinnedAlbums.length > 0 && (
            <section
              aria-label="Pinned display stand"
              className="liquid-glass-surface rounded-[28px] p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Pin className="w-4 h-4 text-amber-500" aria-hidden="true" />
                  <h2 className="font-display text-base font-semibold text-[var(--ps-ink)]">
                    On Display
                  </h2>
                </div>
                <span className="text-xs text-[var(--ps-muted)] font-mono tabular-nums">
                  {pinnedAlbums.length} of {MAX_PINNED_SHELF_ALBUMS} pinned
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {pinnedAlbums.map((album) => (
                  <article
                    key={`pinned-${album.id}`}
                    className="rounded-2xl liquid-glass-subtle p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="flex flex-col items-center text-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          vinylSfx.playSoftSwitch();
                          setSelectedAlbumId(album.id);
                        }}
                        className="focus-visible:outline-none"
                        aria-label={`Open sleeve viewer for ${album.title}`}
                      >
                        <VinylSleeveVisual
                          art={album.art}
                          title={album.title}
                          artist={album.artist}
                          pressing={album.pressing}
                          size="md"
                          peek
                        />
                      </button>
                      <div className="w-full min-w-0">
                        <h3 className="font-display text-sm font-semibold text-[var(--ps-ink)] truncate">
                          {album.title}
                        </h3>
                        <p className="text-xs text-[var(--ps-muted)] truncate">
                          {album.artist}
                        </p>
                        <p className="mt-0.5 text-[11px] font-mono tabular-nums text-[var(--ps-muted)] truncate">
                          {album.isFullAlbum
                            ? `${album.trackCount} tracks · ${album.pressing.editionLabel}`
                            : `${album.trackCount}/${Math.max(album.trackCount, album.totalAlbumTracks)} tracks · ${album.pressing.editionLabel}`}
                        </p>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-[var(--ps-border)] flex items-center justify-between gap-1.5">
                      <button
                        type="button"
                        disabled={isFocusLocked}
                        onClick={() => onLoadAlbumInBooth(album)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
                      >
                        <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                        <span>Spin</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          vinylSfx.playSoftSwitch();
                          setSelectedAlbumId(album.id);
                        }}
                        aria-label={`Inspect sleeve for ${album.title}`}
                        className="w-8 h-8 rounded-full liquid-glass-control flex items-center justify-center text-[var(--ps-ink)] shrink-0"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onTogglePin(album.id)}
                        aria-label={`Unpin ${album.title} from display stand`}
                        title="Unpin from display stand"
                        className="w-8 h-8 rounded-full liquid-glass-control flex items-center justify-center text-amber-600 dark:text-amber-300 shrink-0"
                      >
                        <PinOff className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* Reorderable Shelf Rows */}
          <section aria-label="Collected album shelf rows" className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="font-display text-lg font-semibold text-[var(--ps-ink)]">
                All Shelf Rows
              </h2>

              {albums.length > 3 && (
                <div className="relative w-full sm:w-64">
                  <Search
                    className="w-3.5 h-3.5 text-[var(--ps-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={filterQuery}
                    onChange={(e) => setFilterQuery(e.target.value)}
                    placeholder="Filter shelf by album, artist, genre…"
                    aria-label="Filter record shelf"
                    className="w-full rounded-full liquid-glass-control pl-8 pr-3 py-1.5 text-xs text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                  />
                </div>
              )}
            </div>

            {filteredAlbums.length === 0 ? (
              <div className="liquid-glass-surface rounded-2xl p-8 text-center text-xs text-[var(--ps-muted)]">
                No records on your shelf match &ldquo;{filterQuery}&rdquo;.
              </div>
            ) : (
              <div className="space-y-6">
                {shelfRows.map((row, rowIdx) => (
                  <div
                    key={`shelf-row-${rowIdx}`}
                    className="liquid-glass-surface rounded-[26px] p-5 pb-4 space-y-4"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                      {row.map((album) => {
                        const globalIndex = orderedAlbums.findIndex(
                          (item) => item.id === album.id,
                        );
                        const isFirst = globalIndex <= 0;
                        const isLast = globalIndex >= orderedAlbums.length - 1;
                        const isFiltering = Boolean(filterQuery.trim());

                        return (
                          <article
                            key={album.id}
                            className="flex flex-col justify-between gap-3 rounded-2xl liquid-glass-subtle p-4"
                          >
                            <div className="space-y-3">
                              <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[var(--ps-muted)]">
                                <span>#{String(globalIndex + 1).padStart(2, "0")}</span>
                                <span>
                                  {album.isFullAlbum
                                    ? `${album.trackCount} tracks · Full`
                                    : `${album.trackCount}/${Math.max(album.trackCount, album.totalAlbumTracks)} tracks · Partial`}
                                </span>
                              </div>

                              <div
                                onClick={() => {
                                  vinylSfx.playSoftSwitch();
                                  setSelectedAlbumId(album.id);
                                }}
                                className="flex justify-center py-1 cursor-pointer"
                              >
                                <VinylSleeveVisual
                                  art={album.art}
                                  title={album.title}
                                  artist={album.artist}
                                  pressing={album.pressing}
                                  size="sm"
                                  peek
                                />
                              </div>

                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    vinylSfx.playSoftSwitch();
                                    setSelectedAlbumId(album.id);
                                  }}
                                  className="text-left block w-full group focus-visible:outline-none"
                                >
                                  <h3 className="font-display text-sm font-semibold text-[var(--ps-ink)] truncate group-hover:underline">
                                    {album.title}
                                  </h3>
                                  <p className="text-xs text-[var(--ps-muted)] truncate">
                                    {album.artist}
                                  </p>
                                </button>
                                <p className="mt-1 text-[11px] text-[var(--ps-muted)] truncate">
                                  {[album.genre, album.year].filter(Boolean).join(" · ")}
                                </p>
                              </div>
                            </div>

                            <div className="pt-2.5 border-t border-[var(--ps-border)] flex items-center justify-between gap-1">
                              <div className="flex items-center gap-1">
                                {!isFiltering && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={isFirst}
                                      onClick={() => onReorderAlbum(album.id, "earlier")}
                                      aria-label={`Move ${album.title} earlier on shelf`}
                                      title="Move earlier"
                                      className="w-7 h-7 rounded-full liquid-glass-control flex items-center justify-center text-[var(--ps-ink)] disabled:opacity-30"
                                    >
                                      <ArrowLeft className="w-3 h-3" aria-hidden="true" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isLast}
                                      onClick={() => onReorderAlbum(album.id, "later")}
                                      aria-label={`Move ${album.title} later on shelf`}
                                      title="Move later"
                                      className="w-7 h-7 rounded-full liquid-glass-control flex items-center justify-center text-[var(--ps-ink)] disabled:opacity-30"
                                    >
                                      <ArrowRight className="w-3 h-3" aria-hidden="true" />
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  disabled={!album.isPinned && !canPinMore}
                                  onClick={() => onTogglePin(album.id)}
                                  aria-label={
                                    album.isPinned
                                      ? `Unpin ${album.title}`
                                      : `Pin ${album.title} to display stand`
                                  }
                                  title={
                                    album.isPinned
                                      ? "Unpin from display stand"
                                      : canPinMore
                                        ? "Pin to display stand"
                                        : `Display stand holds ${MAX_PINNED_SHELF_ALBUMS} pinned albums`
                                  }
                                  className={`w-7 h-7 rounded-full liquid-glass-control flex items-center justify-center disabled:opacity-30 ${
                                    album.isPinned
                                      ? "text-amber-600 dark:text-amber-300"
                                      : "text-[var(--ps-muted)]"
                                  }`}
                                >
                                  {album.isPinned ? (
                                    <PinOff className="w-3 h-3" aria-hidden="true" />
                                  ) : (
                                    <Pin className="w-3 h-3" aria-hidden="true" />
                                  )}
                                </button>
                              </div>

                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    vinylSfx.playSoftSwitch();
                                    setSelectedAlbumId(album.id);
                                  }}
                                  className="px-2.5 py-1 rounded-full liquid-glass-control text-[11px] font-medium text-[var(--ps-ink)] whitespace-nowrap"
                                >
                                  Sleeve
                                </button>
                                <button
                                  type="button"
                                  disabled={isFocusLocked}
                                  onClick={() => onLoadAlbumInBooth(album)}
                                  className="px-2.5 py-1 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-[11px] font-semibold disabled:opacity-40 whitespace-nowrap"
                                >
                                  Booth
                                </button>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>

                    {/* Physical Shelf Ledge Accent */}
                    <div
                      aria-hidden="true"
                      className="h-1.5 rounded-full bg-gradient-to-r from-[#D9D2F4] via-[#E5DFFA] to-[#D9D2F4] dark:from-white/10 dark:via-white/20 dark:to-white/10"
                    />
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Interactive Sleeve Viewer Modal */}
      <AnimatePresence>
        {activeAlbum && (
          <motion.div
            key="shelf-sleeve-viewer-backdrop"
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setSelectedAlbumId(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/50 backdrop-blur-md overflow-y-auto"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="sleeve-viewer-title"
              initial={
                prefersReducedMotion ? false : { opacity: 0, scale: 0.97, y: 10 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={
                prefersReducedMotion ? undefined : { opacity: 0, scale: 0.97, y: 10 }
              }
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl liquid-glass-surface rounded-[28px] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              {/* Modal Header */}
              <div className="px-6 py-4 border-b border-[var(--ps-border)] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[var(--ps-muted)]">
                    {activeAlbum.source === "starter-playlist"
                      ? "Starter Playlist Album"
                      : activeAlbum.source === "single-tracks"
                        ? "Single-Track Collection"
                        : activeAlbum.source === "wildcard"
                          ? "Wildcard Collection Edition"
                          : "Daily Store Collection Edition"}{" "}
                    · {activeAlbum.isFullAlbum ? "Full Album (All Pressings)" : `${activeAlbum.trackCount}/${Math.max(activeAlbum.trackCount, activeAlbum.totalAlbumTracks)} tracks`}
                    {activeAlbum.pricePaid > 0 ? ` · ${activeAlbum.pricePaid}c spent` : " · Free starter"}
                  </p>
                  <h2
                    id="sleeve-viewer-title"
                    className="font-display text-lg font-semibold text-[var(--ps-ink)] truncate"
                  >
                    {activeAlbum.title}
                  </h2>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      vinylSfx.playSoftSwitch();
                      setSleeveSide((prev) => (prev === "front" ? "back" : "front"));
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] whitespace-nowrap"
                  >
                    <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {sleeveSide === "front" ? "Flip to Back Sleeve" : "Flip to Front Cover"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedAlbumId(null)}
                    aria-label="Close sleeve viewer"
                    className="w-8 h-8 rounded-full liquid-glass-control flex items-center justify-center text-[var(--ps-muted)] hover:text-[var(--ps-ink)]"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Sleeve Body */}
              <div className="p-6 overflow-y-auto studio-scroll space-y-5">
                {sleeveSide === "front" ? (
                  <div className="space-y-5">
                    <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 py-2">
                      <VinylSleeveVisual
                        art={activeAlbum.art}
                        title={activeAlbum.title}
                        artist={activeAlbum.artist}
                        pressing={activeAlbum.pressing}
                        size="lg"
                        peek
                        spinning={Boolean(previewPlayingTrackId)}
                      />

                      <div className="flex-1 min-w-0 space-y-3 text-center sm:text-left">
                        <div>
                          <p className="text-lg font-semibold text-[var(--ps-ink)]">
                            {activeAlbum.artist}
                          </p>
                          <p className="text-xs text-[var(--ps-muted)] font-mono tabular-nums mt-0.5">
                            {[
                              activeAlbum.genre,
                              activeAlbum.year,
                              activeAlbum.isFullAlbum
                                ? `${activeAlbum.trackCount} tracks`
                                : `${activeAlbum.trackCount} of ${Math.max(activeAlbum.trackCount, activeAlbum.totalAlbumTracks)} tracks owned`,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>

                        <div className="rounded-2xl liquid-glass-subtle p-3.5 space-y-1 text-xs">
                          <p className="font-semibold text-[var(--ps-ink)]">
                            Active Pressing: {activeAlbum.pressing.editionLabel}
                          </p>
                          <p className="text-[var(--ps-muted)]">
                            {activeAlbum.isFullAlbum
                              ? "Full album owned — all 5 Discogs pressing tiers unlocked & playable."
                              : "Partial album — unlock pressings step-by-step or buy the discounted full album to unlock all pressings."}
                          </p>
                        </div>

                        {activeAlbum.personalNote && (
                          <div className="rounded-2xl border border-[var(--ps-border)] p-3 text-xs text-[var(--ps-ink)] italic">
                            &ldquo;{activeAlbum.personalNote}&rdquo;
                          </div>
                        )}

                        <div className="flex flex-wrap justify-center sm:justify-start gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              vinylSfx.playSoftSwitch();
                              setSleeveSide("back");
                            }}
                            className="px-3.5 py-1.5 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-ink)]"
                          >
                            {activeAlbum.isFullAlbum
                              ? "Read Tracklist & Edit Liner Notes"
                              : "Buy Single Tracks & Edit Notes"}
                          </button>

                          {!activeAlbum.isFullAlbum && activeCanonicalOffer && activeAlbumDiscount && (
                            <button
                              type="button"
                              disabled={
                                isFocusLocked ||
                                isLoadingCanonical ||
                                profileCoins < activeAlbumDiscount.finalPrice ||
                                isPurchasingAlbumId === activeCanonicalOffer.offerId
                              }
                              onClick={() => void onPurchaseAlbum(activeCanonicalOffer)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold disabled:opacity-45 whitespace-nowrap transition-colors"
                            >
                              <Coins className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>
                                {isPurchasingAlbumId === activeCanonicalOffer.offerId
                                  ? "Unlocking Album…"
                                  : isLoadingCanonical
                                    ? "Loading album…"
                                    : profileCoins >= activeAlbumDiscount.finalPrice
                                      ? `Complete Album · ${activeAlbumDiscount.finalPrice}c (was ${activeAlbumDiscount.basePrice}c)`
                                      : `Complete Album · Need ${activeAlbumDiscount.finalPrice - profileCoins}c`}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 5-Tier Discogs Pressing Progression */}
                    {activeFiveTier && (
                      <div className="rounded-2xl liquid-glass-subtle p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="text-xs font-semibold text-[var(--ps-ink)]">
                              Discogs Vinyl Pressing Progression
                            </h3>
                            <p className="text-[11px] text-[var(--ps-muted)]">
                              Black → Color → Translucent → Splatter → Liquid · Full album unlocks all pressings
                            </p>
                          </div>
                          <span className="text-[11px] font-mono tabular-nums text-[var(--ps-muted)]">
                            {activeUnlockedTiers.length} / {PRESSING_TIER_ORDER.length} unlocked
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                          {PRESSING_TIER_ORDER.map((tier) => {
                            const meta = PRESSING_TIER_META[tier];
                            const variant = activeFiveTier.byTier[tier][0];
                            const isUnlocked = activeUnlockedTiers.includes(tier);
                            const isNext = activeNextLockedTier === tier;
                            const activeTier = classifyPressingTier(activeAlbum.pressing);
                            const isEquipped = activeTier === tier;
                            const spec = variant
                              ? pressingVariantToSpec(variant)
                              : activeAlbum.pressing;
                            const busy = isUnlockingPressingId === `${activeAlbum.id}:${tier}`;
                            const canAfford = profileCoins >= meta.price;

                            return (
                              <div
                                key={tier}
                                className={`rounded-xl p-2.5 flex flex-col justify-between gap-2 border transition-colors ${
                                  isEquipped
                                    ? "border-[var(--ps-accent)] bg-[var(--ps-accent)]/10"
                                    : isUnlocked
                                      ? "border-[var(--ps-border)] bg-white/40 dark:bg-white/5"
                                      : "border-dashed border-[var(--ps-border)] opacity-85"
                                }`}
                              >
                                <div className="space-y-1">
                                  <div className="flex items-center justify-between gap-1">
                                    <span
                                      aria-hidden="true"
                                      className="w-3.5 h-3.5 rounded-full border border-white/70 shadow-xs shrink-0"
                                      style={{
                                        background:
                                          tier === "liquid"
                                            ? `radial-gradient(circle, #fff 0%, ${variant?.secondaryHex || "#38BDF8"} 85%)`
                                            : variant?.primaryHex || "#16121F",
                                      }}
                                    />
                                    <span className="text-[10px] font-mono tabular-nums text-[var(--ps-muted)]">
                                      {isUnlocked ? "Open" : `${meta.price}c`}
                                    </span>
                                  </div>
                                  <p className="text-xs font-semibold text-[var(--ps-ink)] truncate">
                                    {meta.shortLabel}
                                  </p>
                                  <p className="text-[10px] text-[var(--ps-muted)] line-clamp-2 leading-snug">
                                    {variant?.label || meta.description}
                                  </p>
                                </div>

                                {isUnlocked ? (
                                  <button
                                    type="button"
                                    disabled={isEquipped}
                                    onClick={() => {
                                      vinylSfx.playSoftSwitch();
                                      onSelectAlbumPressing(activeAlbum, spec);
                                    }}
                                    className={`w-full py-1 rounded-full text-[11px] font-semibold transition-colors ${
                                      isEquipped
                                        ? "bg-[var(--ps-accent)] text-[var(--ps-accent-ink)]"
                                        : "liquid-glass-control text-[var(--ps-ink)]"
                                    }`}
                                  >
                                    {isEquipped ? "Playing" : "Equip"}
                                  </button>
                                ) : isNext ? (
                                  <button
                                    type="button"
                                    disabled={isFocusLocked || !canAfford || busy}
                                    onClick={() =>
                                      void onUnlockPressingTier(activeAlbum, tier, spec)
                                    }
                                    className="w-full py-1 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-[11px] font-semibold disabled:opacity-45 transition-colors"
                                  >
                                    {busy ? "…" : `Unlock · ${meta.price}c`}
                                  </button>
                                ) : (
                                  <span className="w-full py-1 text-center text-[10px] text-[var(--ps-muted)] inline-flex items-center justify-center gap-1">
                                    <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                                    <span>Locked</span>
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-5">
                    {/* Back Sleeve Tracklist */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-semibold text-[var(--ps-ink)]">
                          Back Sleeve Tracklist
                        </h3>
                        <span className="text-[11px] font-mono tabular-nums text-[var(--ps-muted)]">
                          {activeAlbum.isFullAlbum
                            ? `${activeAlbum.tracks.length} tracks owned`
                            : `${activeAlbum.tracks.length} of ${(activeCanonicalOffer?.tracks.length || activeAlbum.totalAlbumTracks)} tracks owned`}
                        </span>
                      </div>

                      <ul className="divide-y divide-[var(--ps-border)] rounded-2xl liquid-glass-subtle px-3.5 py-1.5 max-h-60 overflow-y-auto studio-scroll">
                        {(activeCanonicalOffer && activeCanonicalOffer.tracks.length > activeAlbum.tracks.length
                          ? activeCanonicalOffer.tracks
                          : activeAlbum.tracks
                        ).map((track, idx) => {
                          const isPlayingThis = previewPlayingTrackId === track.id;
                          const owned =
                            activeAlbum.isFullAlbum || isTrackOwnedInAlbum(activeAlbum, track);
                          const buyingTrack = isPurchasingTrackId === track.id;
                          return (
                            <li
                              key={track.id}
                              className="py-2 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="w-5 text-[11px] font-mono tabular-nums text-[var(--ps-muted)] shrink-0">
                                  {String(idx + 1).padStart(2, "0")}
                                </span>
                                <span
                                  className={`truncate font-medium ${
                                    owned ? "text-[var(--ps-ink)]" : "text-[var(--ps-muted)]"
                                  }`}
                                >
                                  {track.title}
                                </span>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {track.preview && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleTogglePreview(track.id, track.preview)
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full liquid-glass-control text-[11px] font-medium text-[var(--ps-ink)] whitespace-nowrap shrink-0"
                                  >
                                    {isPlayingThis ? (
                                      <>
                                        <Square className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                                        <span>Stop</span>
                                      </>
                                    ) : (
                                      <>
                                        <Play className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                                        <span>Preview</span>
                                      </>
                                    )}
                                  </button>
                                )}

                                {owned ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                                    <Check className="w-3 h-3" aria-hidden="true" />
                                    <span>Owned</span>
                                  </span>
                                ) : (
                                  activeCanonicalOffer && (
                                    <button
                                      type="button"
                                      disabled={
                                        isFocusLocked ||
                                        profileCoins < SINGLE_TRACK_PRICE ||
                                        buyingTrack
                                      }
                                      onClick={() =>
                                        void onPurchaseSingleTrack(activeCanonicalOffer, track)
                                      }
                                      className="px-2.5 py-1 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-[11px] font-semibold font-mono tabular-nums disabled:opacity-40 whitespace-nowrap"
                                    >
                                      {buyingTrack ? "…" : `Buy · ${SINGLE_TRACK_PRICE}c`}
                                    </button>
                                  )
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>

                    {/* Personal Liner Notes Editor */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="album-liner-note-input"
                          className="text-xs font-semibold text-[var(--ps-ink)]"
                        >
                          Personal Liner Notes
                        </label>
                        {noteSavedFlash && (
                          <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                            Note saved
                          </span>
                        )}
                      </div>
                      <textarea
                        id="album-liner-note-input"
                        rows={3}
                        maxLength={500}
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        onBlur={handleCommitNote}
                        placeholder="Add study memories, favorite track notes, or class exam reminders for this pressing…"
                        className="w-full rounded-2xl liquid-glass-subtle px-3.5 py-2.5 text-xs text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)] resize-none"
                      />
                      <div className="flex items-center justify-between text-[11px] text-[var(--ps-muted)]">
                        <span className="font-mono tabular-nums">
                          {noteDraft.length}/500
                        </span>
                        <button
                          type="button"
                          onClick={handleCommitNote}
                          className="px-3 py-1 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)]"
                        >
                          Save Note
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Footer Actions */}
              <div className="px-6 py-4 border-t border-[var(--ps-border)] flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={!activeAlbum.isPinned && !canPinMore}
                  onClick={() => onTogglePin(activeAlbum.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] disabled:opacity-40 whitespace-nowrap"
                >
                  {activeAlbum.isPinned ? (
                    <>
                      <PinOff className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                      <span>Unpin from Stand</span>
                    </>
                  ) : (
                    <>
                      <Pin className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Pin to Display Stand</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={isFocusLocked}
                  onClick={() => {
                    stopPreviewAudio();
                    setSelectedAlbumId(null);
                    onLoadAlbumInBooth(activeAlbum);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap transition-colors"
                >
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span>Load Album in Study Booth</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  );
}
