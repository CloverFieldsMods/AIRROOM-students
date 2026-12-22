import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Disc3,
  Eye,
  Lock,
  Pin,
  PinOff,
  Play,
  RotateCw,
  Search,
  ShoppingBag,
  Sparkles,
  Square,
  Users,
  X,
} from "lucide-react";
import { fetchAlbumEditionSmart, lookupDiscArtSmart } from "../lib/apiClient";
import {
  MAX_PINNED_SHELF_ALBUMS,
  PRESSING_TIER_META,
  PRESSING_TIER_ORDER,
  buildCustomPressingVariantsForAlbum,
  buildFiveTierPressingVariants,
  classifyPressingTier,
  getLocalDateKey,
  getPressingRarityShortLabel,
  isSamePressingSpec,
  isTrackOwnedInAlbum,
  pressingVariantToSpec,
} from "../lib/recordStore";
import { vinylSfx } from "../lib/sfx";
import { resolveVinylAppearance } from "../lib/vinylAppearance";
import {
  buildWinterGiftFiveTierData,
  isWinterGiftAlbum,
} from "../lib/winterGift";
import { isBetaCustomAlbum } from "../lib/betaCustomVinyl";
import { isPlaylistCustomDiscAlbum } from "../lib/playlistCustomDisc";
import type {
  AlbumPressingSpec,
  CollectedAlbum,
  DiscArtMetadata,
  RecordStoreOffer,
  VinylPressingTier,
} from "../types";
import VinylDiscSurface from "./VinylDiscSurface";
import VinylSleeveVisual from "./VinylSleeveVisual";

interface RecordShelfViewProps {
  albums: CollectedAlbum[];
  isFocusLocked: boolean;
  isLoadingAlbums: boolean;
  prefersReducedMotion: boolean;
  prefetchedDiscInfoByTrackId?: Record<string, DiscArtMetadata>;
  onTogglePin: (albumId: string) => void;
  onReorderAlbum: (albumId: string, direction: "earlier" | "later") => void;
  onSaveLinerNote: (albumId: string, note: string) => void;
  onLoadAlbumInBooth: (album: CollectedAlbum) => void;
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
  onOpenWrapped?: () => void;
  shelfFinish?: ShelfFinishId;
  onChangeShelfFinish?: (next: ShelfFinishId) => void;
}

function chunkIntoRows<T>(items: T[], rowSize: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += rowSize) {
    rows.push(items.slice(i, i + rowSize));
  }
  return rows;
}

type ShelfFinishId = "walnut" | "oak" | "ash" | "slate";
type ShelfCollectionFilter = "all" | "rare" | "full" | "pinned";
type ShelfSortMode = "order" | "artist" | "year" | "title";

const SHELF_FINISH_STORAGE_KEY = "airroom:shelf-finish";
const SHELF_FINISH_OPTIONS: Array<{
  id: ShelfFinishId;
  label: string;
  swatchClass: string;
  panelClass: string;
  ledgeClass: string;
}> = [
  {
    id: "walnut",
    label: "Walnut",
    swatchClass: "bg-[#6e482c]",
    panelClass: "shelf-finish-walnut",
    ledgeClass: "shelf-ledge-walnut",
  },
  {
    id: "oak",
    label: "Oak",
    swatchClass: "bg-[#b58d5e]",
    panelClass: "shelf-finish-oak",
    ledgeClass: "shelf-ledge-oak",
  },
  {
    id: "ash",
    label: "Ash",
    swatchClass: "bg-[#4f4b46]",
    panelClass: "shelf-finish-ash",
    ledgeClass: "shelf-ledge-ash",
  },
  {
    id: "slate",
    label: "Slate",
    swatchClass: "bg-[#2d3848]",
    panelClass: "shelf-finish-slate",
    ledgeClass: "shelf-ledge-slate",
  },
];

function isRareCollectedAlbum(album: CollectedAlbum): boolean {
  const p = album.pressing;
  return (
    p.pressingType === "liquid" ||
    p.pressingType === "splatter" ||
    p.patternType === "picture-disc" ||
    p.patternType === "marble" ||
    p.patternType === "snowflake" ||
    p.patternType === "liquid" ||
    p.patternType === "splatter" ||
    p.patternType === "pinwheel" ||
    p.patternType === "swirl" ||
    Boolean(p.isTranslucent)
  );
}

function readSavedShelfFinish(): ShelfFinishId {
  try {
    const raw = window.localStorage.getItem(SHELF_FINISH_STORAGE_KEY);
    if (raw === "walnut" || raw === "oak" || raw === "ash" || raw === "slate") {
      return raw;
    }
  } catch {
    // Ignore storage read errors
  }
  return "walnut";
}

export default function RecordShelfView({
  albums,
  isFocusLocked,
  isLoadingAlbums,
  prefersReducedMotion,
  prefetchedDiscInfoByTrackId,
  onTogglePin,
  onReorderAlbum,
  onSaveLinerNote,
  onLoadAlbumInBooth,
  onSelectAlbumPressing,
  onEnrichPartialAlbumMeta,
  onOpenStore,
  onOpenWrapped,
  shelfFinish: controlledShelfFinish,
  onChangeShelfFinish: onControlledChangeShelfFinish,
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
  const [loadingPressingsAlbumId, setLoadingPressingsAlbumId] = useState<string | null>(null);
  const [canonicalOfferByAlbumId, setCanonicalOfferByAlbumId] = useState<
    Record<string, RecordStoreOffer>
  >({});
  const [sleeveTracklistLimit, setSleeveTracklistLimit] = useState(100);
  const [localShelfFinish, setLocalShelfFinish] =
    useState<ShelfFinishId>(readSavedShelfFinish);
  const shelfFinish: ShelfFinishId = controlledShelfFinish ?? localShelfFinish;
  const [collectionFilter, setCollectionFilter] = useState<ShelfCollectionFilter>("all");
  const [sortMode, setSortMode] = useState<ShelfSortMode>("order");

  const activeShelfFinish = useMemo(
    () =>
      SHELF_FINISH_OPTIONS.find((opt) => opt.id === shelfFinish) ??
      SHELF_FINISH_OPTIONS[0],
    [shelfFinish],
  );

  const handleChangeShelfFinish = (next: ShelfFinishId) => {
    vinylSfx.playSoftSwitch();
    setLocalShelfFinish(next);
    try {
      window.localStorage.setItem(SHELF_FINISH_STORAGE_KEY, next);
    } catch {
      // Ignore storage write errors
    }
    onControlledChangeShelfFinish?.(next);
  };

  const orderedAlbums = useMemo(
    () => [...albums].sort((a, b) => a.shelfOrder - b.shelfOrder),
    [albums],
  );
  const rareCount = useMemo(
    () => orderedAlbums.filter(isRareCollectedAlbum).length,
    [orderedAlbums],
  );
  const pinnedAlbums = useMemo(
    () => orderedAlbums.filter((album) => album.isPinned).slice(0, MAX_PINNED_SHELF_ALBUMS),
    [orderedAlbums],
  );
  const filteredAlbums = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    const list = orderedAlbums.filter((album) => {
      if (collectionFilter === "rare" && !isRareCollectedAlbum(album)) return false;
      if (collectionFilter === "full" && !album.isFullAlbum) return false;
      if (collectionFilter === "pinned" && !album.isPinned) return false;
      if (!q) return true;
      return (
        album.title.toLowerCase().includes(q) ||
        album.artist.toLowerCase().includes(q) ||
        album.genre.toLowerCase().includes(q) ||
        album.pressing.editionLabel.toLowerCase().includes(q)
      );
    });
    if (sortMode === "order") return list;
    return [...list].sort((a, b) => {
      if (sortMode === "artist") {
        return a.artist.localeCompare(b.artist) || a.title.localeCompare(b.title);
      }
      if (sortMode === "title") {
        return a.title.localeCompare(b.title);
      }
      const yearA = Number.parseInt(a.year || "0", 10) || 0;
      const yearB = Number.parseInt(b.year || "0", 10) || 0;
      return yearB - yearA || a.title.localeCompare(b.title);
    });
  }, [orderedAlbums, filterQuery, collectionFilter, sortMode]);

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
    setSleeveTracklistLimit(100);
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

    const existingMeta = discMetaByAlbumId[activeAlbum.id];
    const prefetchedTrackMeta = prefetchedDiscInfoByTrackId
      ? activeAlbum.tracks
          .map((t) => prefetchedDiscInfoByTrackId[t.id])
          .find((m) => Boolean(m && (m.variants?.length || m.pressingType || m.vinylColorHex)))
      : undefined;

    if (!existingMeta && prefetchedTrackMeta) {
      setDiscMetaByAlbumId((prev) => ({
        ...prev,
        [activeAlbum.id]: prefetchedTrackMeta,
      }));
    }

    if (isWinterGiftAlbum(activeAlbum) || isPlaylistCustomDiscAlbum(activeAlbum)) {
      setLoadingPressingsAlbumId(null);
      return;
    }

    if (!existingMeta) {
      setLoadingPressingsAlbumId(activeAlbum.id);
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
        .catch(() => {})
        .finally(() => {
          if (!cancelled) {
            setLoadingPressingsAlbumId((cur) => (cur === activeAlbum.id ? null : cur));
          }
        });
    } else {
      setLoadingPressingsAlbumId(null);
    }

    if (!activeAlbum.isFullAlbum && !canonicalOfferByAlbumId[activeAlbum.id]) {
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
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [activeAlbum?.id, activeAlbum?.isFullAlbum, prefetchedDiscInfoByTrackId]);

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

  const isActiveWinterGift = isWinterGiftAlbum(activeAlbum);
  const isActivePlaylistDisc = isPlaylistCustomDiscAlbum(activeAlbum);
  const isActiveBetaCustom = isBetaCustomAlbum(activeAlbum);

  const activeCustomVariants = useMemo(
    () =>
      activeAlbum
        ? buildCustomPressingVariantsForAlbum(activeAlbum, activeAlbum.art)
        : [],
    [activeAlbum],
  );

  const isCustomVariantEquipped = useMemo(
    () =>
      Boolean(
        activeAlbum &&
          activeCustomVariants.some((cv) =>
            isSamePressingSpec(activeAlbum.pressing, pressingVariantToSpec(cv)),
          ),
      ),
    [activeAlbum, activeCustomVariants],
  );

  const activeFiveTier = useMemo(() => {
    if (!activeAlbum) return null;
    if (isWinterGiftAlbum(activeAlbum)) {
      return buildWinterGiftFiveTierData(activeAlbum.art);
    }
    return buildFiveTierPressingVariants(
      discMetaByAlbumId[activeAlbum.id],
      activeAlbum.artist,
      activeAlbum.title,
      activeAlbum.art,
    );
  }, [activeAlbum, discMetaByAlbumId]);

  const activeExtraPressingVariants = useMemo(() => {
    if (!activeAlbum || !activeFiveTier) return [];
    if (isWinterGiftAlbum(activeAlbum)) {
      return [];
    }
    const primaryIds = new Set(
      PRESSING_TIER_ORDER.map((t) => activeFiveTier.byTier[t][0]?.id).filter(Boolean),
    );
    return activeFiveTier.all.filter((v) => !primaryIds.has(v.id));
  }, [activeAlbum, activeFiveTier]);

  const activeAvailableTiers = useMemo<VinylPressingTier[]>(() => {
    if (!activeFiveTier) return ["black"];
    if (isActiveWinterGift) return ["translucent", "color"];
    return PRESSING_TIER_ORDER.filter(
      (tier) => activeFiveTier.byTier[tier].length > 0,
    );
  }, [activeFiveTier, isActiveWinterGift]);

  const activeUnlockedTiers = useMemo<VinylPressingTier[]>(() => {
    if (isActiveWinterGift) return ["color", "translucent"];
    return [...PRESSING_TIER_ORDER];
  }, [isActiveWinterGift]);

  const activeCanonicalOffer = useMemo<RecordStoreOffer | null>(() => {
    if (!activeAlbum || activeAlbum.isFullAlbum) return null;
    return canonicalOfferByAlbumId[activeAlbum.id] ?? null;
  }, [activeAlbum, canonicalOfferByAlbumId]);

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
            Shelf · Unlimited
          </p>
          <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--ps-ink)] leading-[1.1] [text-wrap:balance]">
            Record Shelf
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <div className={`${activeShelfFinish.panelClass} rounded-2xl p-1.5 transition-all duration-300`}>
            <div className="brushed-aluminum rounded-xl px-4 py-2 flex items-center gap-4 whitespace-nowrap">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] opacity-70">
                  Collected
                </p>
                <p className="font-display text-lg sm:text-xl font-semibold font-mono tabular-nums">
                  {albums.length} / ∞
                </p>
              </div>
              <div className="h-7 w-px bg-current/20" aria-hidden="true" />
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] opacity-70">
                  Rare
                </p>
                <p className="font-display text-lg sm:text-xl font-semibold font-mono tabular-nums">
                  {rareCount}
                </p>
              </div>
              <div className="h-7 w-px bg-current/20" aria-hidden="true" />
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] opacity-70">
                  On Stand
                </p>
                <p className="font-display text-lg sm:text-xl font-semibold font-mono tabular-nums">
                  {pinnedAlbums.length} / {MAX_PINNED_SHELF_ALBUMS}
                </p>
              </div>
            </div>
          </div>

          {onOpenWrapped && (
            <button
              type="button"
              onClick={() => {
                vinylSfx.playSoftSwitch();
                onOpenWrapped();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] whitespace-nowrap shrink-0 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--ps-accent)]" aria-hidden="true" />
              <span>Wrapped</span>
            </button>
          )}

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
          <span>Timer active · Album switching unlocks at 00:00</span>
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
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="font-display text-xl font-semibold text-[var(--ps-ink)]">
              No albums collected
            </h2>
          </div>
          <button
            type="button"
            disabled={isFocusLocked}
            onClick={onOpenStore}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold disabled:opacity-45 transition-colors"
          >
            <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Browse Store</span>
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Smoked Glass & Walnut Easel Display Stand */}
          {pinnedAlbums.length > 0 && (
            <section
              aria-label="Pinned display stand"
              className={`${activeShelfFinish.panelClass} rounded-[28px] p-4 sm:p-6 space-y-4 transition-all duration-300`}
            >
              <div className="flex items-center justify-between gap-2 text-[#FCFBF8]">
                <div className="flex items-center gap-2">
                  <Pin className="w-4 h-4 text-amber-400" aria-hidden="true" />
                  <h2 className="font-display text-base font-semibold">
                    On Display
                  </h2>
                </div>
                <span className="brushed-aluminum rounded-full px-3 py-0.5 text-[11px] font-semibold font-mono tabular-nums">
                  {pinnedAlbums.length} / {MAX_PINNED_SHELF_ALBUMS}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {pinnedAlbums.map((album) => (
                  <article
                    key={`pinned-${album.id}`}
                    className="smoked-glass-cradle rounded-2xl p-4 flex flex-col justify-between gap-3 text-[#FCFBF8]"
                  >
                    <div className="flex flex-col items-center text-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          vinylSfx.playSoftSwitch();
                          setSelectedAlbumId(album.id);
                        }}
                        className="focus-visible:outline-none pt-1 transition-transform duration-200 hover:-translate-y-1"
                        aria-label={`Open sleeve viewer for ${album.title}`}
                      >
                        <VinylSleeveVisual
                          art={album.art}
                          title={album.title}
                          artist={album.artist}
                          pressing={album.pressing}
                          year={album.year}
                          trackCount={album.trackCount}
                          size="md"
                          peek
                        />
                      </button>

                      <div className="w-full h-1 rounded-full brushed-aluminum-rail opacity-85" aria-hidden="true" />

                      <div className="w-full min-w-0">
                        <h3 className="font-display text-sm font-semibold text-[#FCFBF8] truncate">
                          {album.title}
                        </h3>
                        <p className="text-xs text-white/75 truncate">
                          {album.artist}
                        </p>
                        <p className="mt-0.5 text-[11px] font-mono tabular-nums text-white/60 truncate">
                          {album.isFullAlbum
                            ? `${album.trackCount}T · ${album.pressing.editionLabel}`
                            : `${album.trackCount}/${Math.max(album.trackCount, album.totalAlbumTracks)}T · ${album.pressing.editionLabel}`}
                        </p>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-white/15 flex items-center justify-between gap-1.5">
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
                        className="w-8 h-8 rounded-full brushed-aluminum flex items-center justify-center shrink-0"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onTogglePin(album.id)}
                        aria-label={`Unpin ${album.title} from display stand`}
                        title="Unpin from display stand"
                        className="w-8 h-8 rounded-full smoked-glass flex items-center justify-center text-amber-300 shrink-0"
                      >
                        <PinOff className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* Reorderable Customizable Wall Ledges */}
          <section aria-label="Collected album shelf rows" className="space-y-6">
            <div className="flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="font-display text-lg font-semibold text-[var(--ps-ink)]">
                    Wall Ledges
                  </h2>

                  {/* Shelf Finish Switcher */}
                  <div
                    role="group"
                    aria-label="Shelf wood finish"
                    className="inline-flex items-center gap-1 p-1 rounded-xl liquid-glass-subtle"
                  >
                    {SHELF_FINISH_OPTIONS.map((opt) => {
                      const active = shelfFinish === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleChangeShelfFinish(opt.id)}
                          aria-pressed={active}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                            active
                              ? "bg-[var(--ps-canvas)] text-[var(--ps-ink)] shadow-xs"
                              : "text-[var(--ps-muted)] hover:text-[var(--ps-ink)]"
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`w-2.5 h-2.5 rounded-full border border-black/25 shrink-0 ${opt.swatchClass}`}
                          />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {albums.length > 1 && (
                  <div className="relative w-full sm:w-64">
                    <Search
                      className="w-3.5 h-3.5 text-[var(--ps-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={filterQuery}
                      onChange={(e) => setFilterQuery(e.target.value)}
                      placeholder="Filter by album, artist, pressing…"
                      aria-label="Filter record shelf"
                      className="w-full rounded-full liquid-glass-control pl-8 pr-3 py-1.5 text-xs text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                    />
                  </div>
                )}
              </div>

              {albums.length > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div
                    role="group"
                    aria-label="Filter shelf collection"
                    className="inline-flex items-center gap-1 p-1 rounded-xl liquid-glass-subtle"
                  >
                    {(
                      [
                        { id: "all", label: `All (${orderedAlbums.length})` },
                        { id: "rare", label: `Rare (${rareCount})` },
                        { id: "full", label: "Full LPs" },
                        { id: "pinned", label: `On Stand (${pinnedAlbums.length})` },
                      ] as const
                    ).map((tab) => {
                      const active = collectionFilter === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            vinylSfx.playSoftSwitch();
                            setCollectionFilter(tab.id);
                          }}
                          aria-pressed={active}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                            active
                              ? "bg-[var(--ps-canvas)] text-[var(--ps-ink)] shadow-xs"
                              : "text-[var(--ps-muted)] hover:text-[var(--ps-ink)]"
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  <div
                    role="group"
                    aria-label="Sort shelf"
                    className="inline-flex items-center gap-1 p-1 rounded-xl liquid-glass-subtle"
                  >
                    {(
                      [
                        { id: "order", label: "Shelf Order" },
                        { id: "artist", label: "Artist" },
                        { id: "year", label: "Newest" },
                        { id: "title", label: "Title" },
                      ] as const
                    ).map((opt) => {
                      const active = sortMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            vinylSfx.playSoftSwitch();
                            setSortMode(opt.id);
                          }}
                          aria-pressed={active}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                            active
                              ? "bg-[var(--ps-canvas)] text-[var(--ps-ink)] shadow-xs"
                              : "text-[var(--ps-muted)] hover:text-[var(--ps-ink)]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {filteredAlbums.length === 0 ? (
              <div className="liquid-glass-surface rounded-2xl p-8 text-center text-xs text-[var(--ps-muted)]">
                No records on your shelf match this filter.
              </div>
            ) : (
              <div className="space-y-8">
                {shelfRows.map((row, rowIdx) => (
                  <div
                    key={`shelf-row-${rowIdx}`}
                    className="space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 items-end">
                      {row.map((album) => {
                        const globalIndex = orderedAlbums.findIndex(
                          (item) => item.id === album.id,
                        );
                        const isFirst = globalIndex <= 0;
                        const isLast = globalIndex >= orderedAlbums.length - 1;
                        const isFiltering =
                          Boolean(filterQuery.trim()) ||
                          collectionFilter !== "all" ||
                          sortMode !== "order";
                        const isRare = isRareCollectedAlbum(album);

                        return (
                          <article
                            key={album.id}
                            className="flex flex-col"
                          >
                            {/* Sleeve Perched on Walnut Ledge */}
                            <div className="px-3 pt-2 flex flex-col items-center">
                              <div
                                onClick={() => {
                                  vinylSfx.playSoftSwitch();
                                  setSelectedAlbumId(album.id);
                                }}
                                className="cursor-pointer transition-transform duration-300 ease-out hover:-translate-y-1.5 -mb-0.5 z-10"
                              >
                                <VinylSleeveVisual
                                  art={album.art}
                                  title={album.title}
                                  artist={album.artist}
                                  pressing={album.pressing}
                                  year={album.year}
                                  trackCount={album.trackCount}
                                  size="md"
                                  peek
                                />
                              </div>
                            </div>

                            {/* Individual Physical Shelf Ledge + Brushed Aluminum Retaining Lip */}
                            <div className="relative">
                              <div
                                aria-hidden="true"
                                className="h-[3px] mx-0.5 rounded-t-sm brushed-aluminum-rail"
                              />
                              <div
                                aria-hidden="true"
                                className={`h-4 rounded-b-lg transition-all duration-300 ${activeShelfFinish.ledgeClass}`}
                              />
                            </div>

                            {/* Wall Nameplate Beneath Ledge */}
                            <div className="mt-2.5 liquid-glass-surface rounded-2xl p-3 flex flex-col justify-between gap-2.5">
                              <div className="min-w-0">
                                <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-[var(--ps-muted)] mb-0.5">
                                  <span>#{String(globalIndex + 1).padStart(2, "0")}</span>
                                  <span>
                                    {album.isFullAlbum
                                      ? `${album.trackCount}T · Full`
                                      : `${album.trackCount}/${Math.max(album.trackCount, album.totalAlbumTracks)}T`}
                                  </span>
                                </div>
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
                                <p className="mt-0.5 text-[11px] text-[var(--ps-muted)] truncate">
                                  {[
                                    isRare ? album.pressing.editionLabel : album.genre,
                                    album.year,
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </p>
                              </div>

                              <div className="pt-2 border-t border-[var(--ps-border)] flex items-center justify-between gap-1">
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
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Interactive Sleeve Viewer Modal */}
      {(() => {
        const sleeveModal = (
          <AnimatePresence>
            {activeAlbum && (
              <motion.div
                key="shelf-sleeve-viewer-backdrop"
                initial={prefersReducedMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0 }}
                transition={{ duration: 0.18 }}
                onClick={() => setSelectedAlbumId(null)}
                className="fixed inset-0 z-[75] flex items-center justify-center p-4 sm:p-6 bg-black/50 backdrop-blur-md overflow-y-auto"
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
              {/* Walnut Modal Header */}
              <div className="walnut-grain px-6 py-4 flex items-center justify-between gap-3 text-[#FCFBF8]">
                <div className="min-w-0">
                  <p className="text-[11px] font-mono text-white/75">
                    {isActivePlaylistDisc
                      ? "Custom Playlist Disc"
                      : activeAlbum.source === "promo-custom"
                        ? "Exclusive Custom Pressing"
                        : activeAlbum.source === "starter-playlist"
                          ? "Starter Shelf"
                          : activeAlbum.source === "single-tracks"
                            ? "Tracks Collected"
                            : activeAlbum.source === "streak-milestone"
                              ? "Milestone Reward"
                              : activeAlbum.source === "winter-gift"
                                ? "Winter Gift"
                                : activeAlbum.source === "wildcard"
                                  ? "Custom Crate"
                                  : "Daily Bin"}{" "}
                    ·{" "}
                    {isActivePlaylistDisc
                      ? `${activeAlbum.trackCount} Tracks`
                      : activeAlbum.isFullAlbum
                        ? "Full Album"
                        : `${activeAlbum.trackCount}/${Math.max(activeAlbum.trackCount, activeAlbum.totalAlbumTracks)}T`}
                    {activeAlbum.pricePaid > 0
                      ? ` · ${activeAlbum.pricePaid}c`
                      : ""}
                  </p>
                  <h2
                    id="sleeve-viewer-title"
                    className="font-display text-lg font-semibold text-[#FCFBF8] truncate"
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
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full smoked-glass text-xs font-semibold text-[#FCFBF8] whitespace-nowrap"
                  >
                    <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {sleeveSide === "front" ? "Back Sleeve" : "Front Cover"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedAlbumId(null)}
                    aria-label="Close sleeve viewer"
                    className="w-8 h-8 rounded-full smoked-glass flex items-center justify-center text-white/80 hover:text-white"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* 3D Gatefold / Jacket Sleeve Stage */}
              <div className="p-6 overflow-y-auto studio-scroll">
                <div className="vinyl-flip-scene">
                  <div
                    className={`vinyl-flip-card ${
                      sleeveSide === "back" ? "is-flipped" : ""
                    }`}
                  >
                    {/* FRONT JACKET FACE */}
                    <div
                      className={`vinyl-flip-face vinyl-flip-face-front space-y-5 ${
                        sleeveSide === "back" ? "pointer-events-none" : ""
                      }`}
                    >
                      <div className="smoked-glass rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center sm:items-center gap-6 text-[#FCFBF8]">
                        <VinylSleeveVisual
                          art={activeAlbum.art}
                          title={activeAlbum.title}
                          artist={activeAlbum.artist}
                          pressing={activeAlbum.pressing}
                          year={activeAlbum.year}
                          trackCount={activeAlbum.trackCount}
                          size="lg"
                          peek
                          pulled
                          spinning={Boolean(previewPlayingTrackId)}
                        />

                        <div className="flex-1 min-w-0 space-y-3 text-center sm:text-left">
                          <div>
                            <p className="text-lg font-semibold text-[#FCFBF8]">
                              {activeAlbum.artist}
                            </p>
                            <p className="text-xs text-white/75 font-mono tabular-nums mt-0.5">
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

                          <div className="brushed-aluminum rounded-xl px-3.5 py-2.5 text-xs">
                            <p className="font-semibold">
                              {activeAlbum.pressing.editionLabel}
                            </p>
                            <p className="opacity-70 text-[11px]">
                              {isActivePlaylistDisc
                                ? "PLAYLIST_2026 Exclusive · Custom Mix"
                                : isCustomVariantEquipped
                                  ? "Exclusive User Variant · Locked Cover"
                                  : isActiveBetaCustom
                                    ? "Original Release + Custom Variant"
                                    : activeAlbum.isFullAlbum
                                      ? "Full album owned"
                                      : "Partial album"}
                            </p>
                          </div>

                          {activeAlbum.personalNote && (
                            <div className="rounded-xl border border-white/15 bg-black/25 px-3 py-2 text-xs text-white/90 italic">
                              &ldquo;{activeAlbum.personalNote}&rdquo;
                            </div>
                          )}

                          <div className="flex flex-wrap justify-center sm:justify-start gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                vinylSfx.playSoftSwitch();
                                setSleeveSide("back");
                              }}
                              className="px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-medium text-[#FCFBF8] transition-colors"
                            >
                              Flip to Tracklist &amp; Notes
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Verified Discogs & Vault Pressing Progression */}
                      {activeFiveTier && (
                        <div className="rounded-2xl liquid-glass-subtle p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-xs font-semibold text-[var(--ps-ink)]">
                              Pressing Progression
                            </h3>
                            <span className="text-[11px] font-mono tabular-nums text-[var(--ps-muted)]">
                              {loadingPressingsAlbumId === activeAlbum.id
                                ? "Checking pressings…"
                                : `${activeUnlockedTiers.filter((t) => activeAvailableTiers.includes(t)).length} / ${activeAvailableTiers.length} unlocked`}
                            </span>
                          </div>

                          <div
                            className={`grid gap-2 ${
                              isActiveWinterGift
                                ? "grid-cols-1 sm:grid-cols-2"
                                : "grid-cols-1 sm:grid-cols-5"
                            }`}
                          >
                            {(isActiveWinterGift
                              ? (["translucent", "color"] as const)
                              : PRESSING_TIER_ORDER
                            ).map((tier) => {
                              const meta = PRESSING_TIER_META[tier];
                              const tierVariants = activeFiveTier.byTier[tier];
                              const variant = tierVariants[0];
                              const hasRealVariant = Boolean(variant);
                              const isUnlocked = hasRealVariant && activeUnlockedTiers.includes(tier);
                              const activeTier = classifyPressingTier(activeAlbum.pressing);
                              const isEquipped =
                                hasRealVariant &&
                                activeTier === tier &&
                                !isCustomVariantEquipped;
                              const spec = variant
                                ? pressingVariantToSpec(variant)
                                : activeAlbum.pressing;

                              return (
                                <div
                                  key={tier}
                                  className={`rounded-xl p-2.5 flex flex-col justify-between gap-2 border transition-colors ${
                                    !hasRealVariant
                                      ? "border-dashed border-[var(--ps-border)] opacity-55"
                                      : isEquipped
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
                                          background: !hasRealVariant
                                            ? "transparent"
                                            : tier === "liquid"
                                              ? `radial-gradient(circle, #fff 0%, ${variant?.secondaryHex || "#38BDF8"} 85%)`
                                              : variant?.primaryHex || "#16121F",
                                        }}
                                      />
                                      <span className="text-[10px] font-mono tabular-nums text-[var(--ps-muted)]">
                                        {!hasRealVariant
                                          ? "None"
                                          : isUnlocked
                                            ? "Open"
                                            : "Locked"}
                                      </span>
                                    </div>
                                    <p className="text-xs font-semibold text-[var(--ps-ink)] truncate">
                                      {meta.shortLabel}
                                    </p>
                                    <p className="text-[10px] text-[var(--ps-muted)] line-clamp-2 leading-snug">
                                      {hasRealVariant
                                        ? variant.label
                                        : "No verified pressing"}
                                    </p>
                                  </div>

                                  {!hasRealVariant ? (
                                    <span className="w-full py-1 text-center text-[10px] text-[var(--ps-muted)]">
                                      Not pressed
                                    </span>
                                  ) : isUnlocked ? (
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
                                  ) : (
                                    <span className="w-full py-1 text-center text-[10px] text-[var(--ps-muted)] inline-flex items-center justify-center gap-1">
                                      <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                                      <span>In Store</span>
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {activeExtraPressingVariants.length > 0 && (
                            <div className="pt-2 border-t border-[var(--ps-border)] space-y-1.5">
                              <p className="text-[11px] font-medium text-[var(--ps-muted)]">
                                Additional verified editions ({activeExtraPressingVariants.length})
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {activeExtraPressingVariants.map((v) => {
                                  const vTier = classifyPressingTier(v);
                                  const vUnlocked = activeUnlockedTiers.includes(vTier);
                                  const vSelected =
                                    !isCustomVariantEquipped &&
                                    activeAlbum.pressing.editionLabel.toLowerCase() ===
                                      v.label.toLowerCase() &&
                                    activeAlbum.pressing.pressingType === v.pressingType &&
                                    (activeAlbum.pressing.patternType ?? null) ===
                                      (v.patternType ?? null);
                                  return (
                                    <button
                                      key={v.id}
                                      type="button"
                                      disabled={!vUnlocked}
                                      onClick={() => {
                                        vinylSfx.playSoftSwitch();
                                        onSelectAlbumPressing(
                                          activeAlbum,
                                          pressingVariantToSpec(v),
                                        );
                                      }}
                                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] border transition-colors ${
                                        vSelected
                                          ? "border-[var(--ps-accent)] bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] font-semibold"
                                          : vUnlocked
                                            ? "border-[var(--ps-border)] liquid-glass-control text-[var(--ps-ink)]"
                                            : "border-dashed border-[var(--ps-border)] text-[var(--ps-muted)] opacity-55"
                                      }`}
                                    >
                                      <span
                                        aria-hidden="true"
                                        className="w-2.5 h-2.5 rounded-full border border-white/70 shrink-0"
                                        style={{
                                          background:
                                            v.pressingType === "liquid"
                                              ? `radial-gradient(circle, #fff 0%, ${v.secondaryHex || "#38BDF8"} 85%)`
                                              : v.primaryHex || "#16121F",
                                        }}
                                      />
                                      <span className="truncate max-w-[200px]">{v.label}</span>
                                      {v.vaultTag && (
                                        <span className="text-[10px] opacity-75">· {v.vaultTag}</span>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {activeCustomVariants.length > 0 && (
                        <div className="rounded-2xl liquid-glass-subtle p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="text-xs font-semibold text-[var(--ps-ink)]">
                              Your Custom Variants ({activeCustomVariants.length})
                            </h3>
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--ps-muted)]">
                              <Lock className="w-3 h-3" aria-hidden="true" />
                              <span>
                                {isActivePlaylistDisc
                                  ? "PLAYLIST_2026 · Custom Pressing"
                                  : "Exclusive · Original Release"}
                              </span>
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {activeCustomVariants.map((variant) => {
                              const spec = pressingVariantToSpec(variant);
                              const isEquipped = isSamePressingSpec(
                                activeAlbum.pressing,
                                spec,
                              );
                              const appearance = resolveVinylAppearance(
                                "auto",
                                {
                                  vinylColorHex: variant.primaryHex,
                                  vinylSecondaryHex: variant.secondaryHex,
                                  colors: variant.colors ?? null,
                                  patternType: variant.patternType ?? null,
                                  finish: variant.finish ?? null,
                                  splatterColors: variant.splatterColors ?? null,
                                  splatterStyle: variant.splatterStyle ?? null,
                                  isTranslucent: variant.isTranslucent,
                                  vinylColorLabel: variant.label,
                                  pressingType: variant.pressingType,
                                  pictureDiscUrl: variant.pictureDiscUrl ?? null,
                                },
                                {
                                  eqMid: variant.primaryHex,
                                  progressFrom: variant.primaryHex,
                                  accent: variant.primaryHex,
                                },
                              );
                              const showSwatchSlipmat =
                                appearance.isTranslucent ||
                                appearance.finish === "smoke" ||
                                appearance.finish === "clear";
                              const detailText = [
                                getPressingRarityShortLabel(variant),
                                variant.finish && variant.finish !== "opaque"
                                  ? variant.finish
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(" · ");

                              return (
                                <div
                                  key={variant.id}
                                  className={`rounded-xl p-2.5 flex items-center justify-between gap-2.5 border transition-colors ${
                                    isEquipped
                                      ? "border-[var(--ps-accent)] bg-[var(--ps-accent)]/10"
                                      : "border-[var(--ps-border)] bg-white/40 dark:bg-white/5"
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="relative w-9 h-9 rounded-full shrink-0 border border-white/70 shadow-xs overflow-hidden flex items-center justify-center">
                                      {showSwatchSlipmat && (
                                        <div
                                          aria-hidden="true"
                                          className="pointer-events-none absolute inset-0 rounded-full"
                                          style={{
                                            background:
                                              "radial-gradient(circle at 38% 34%, #FCF7EC 0%, #F5ECDC 54%, #EAE0CC 90%)",
                                          }}
                                        />
                                      )}
                                      <VinylDiscSurface
                                        appearance={appearance}
                                        compact
                                        className="relative w-full h-full"
                                      >
                                        <span
                                          aria-hidden="true"
                                          className="relative z-10 w-2 h-2 rounded-full bg-white/90 border border-black/25"
                                        />
                                      </VinylDiscSurface>
                                    </div>
                                    <div className="min-w-0">
                                      <p className="text-xs font-semibold text-[var(--ps-ink)] truncate">
                                        {variant.label}
                                      </p>
                                      <p className="text-[10px] text-[var(--ps-muted)] truncate">
                                        {detailText || "Custom Pressing"}
                                      </p>
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    disabled={isEquipped}
                                    onClick={() => {
                                      vinylSfx.playSoftSwitch();
                                      onSelectAlbumPressing(activeAlbum, spec);
                                    }}
                                    className={`px-3 py-1 rounded-full text-[11px] font-semibold shrink-0 transition-colors ${
                                      isEquipped
                                        ? "bg-[var(--ps-accent)] text-[var(--ps-accent-ink)]"
                                        : "liquid-glass-control text-[var(--ps-ink)]"
                                    }`}
                                  >
                                    {isEquipped ? "Playing" : "Equip"}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* BACK CARDBOARD SLEEVE FACE */}
                    <div
                      className={`vinyl-flip-face vinyl-flip-face-back sleeve-cardboard-back rounded-2xl p-5 space-y-5 ${
                        sleeveSide === "front" ? "pointer-events-none" : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3 border-b border-current/15 pb-3">
                        <div className="min-w-0">
                          <p className="font-mono text-[10px] uppercase tracking-[0.14em] opacity-65">
                            Back Jacket · 33⅓ RPM Stereo
                          </p>
                          <h3 className="font-display text-base font-semibold truncate">
                            {activeAlbum.title} — {activeAlbum.artist}
                          </h3>
                        </div>
                        <span aria-hidden="true" className="inline-flex items-stretch gap-[1.5px] h-5 opacity-60 shrink-0">
                          <span className="w-[1px] bg-current" />
                          <span className="w-[2px] bg-current" />
                          <span className="w-[1px] bg-current" />
                          <span className="w-[1.5px] bg-current" />
                          <span className="w-[2px] bg-current" />
                          <span className="w-[1px] bg-current" />
                          <span className="w-[2px] bg-current" />
                        </span>
                      </div>

                      {/* Back Sleeve Tracklist */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-semibold">
                            Tracklist
                          </h4>
                          <span className="text-[11px] font-mono tabular-nums opacity-70">
                            {activeAlbum.isFullAlbum
                              ? `${activeAlbum.tracks.length} tracks`
                              : `${activeAlbum.tracks.length} / ${(activeCanonicalOffer?.tracks.length || activeAlbum.totalAlbumTracks)} owned`}
                          </span>
                        </div>

                        <ul className="divide-y divide-current/10 rounded-xl border border-current/15 bg-black/[0.03] dark:bg-white/[0.03] px-3.5 py-1.5 max-h-56 overflow-y-auto studio-scroll">
                          {(activeCanonicalOffer && activeCanonicalOffer.tracks.length > activeAlbum.tracks.length
                            ? activeCanonicalOffer.tracks
                            : activeAlbum.tracks
                          )
                            .slice(0, sleeveTracklistLimit)
                            .map((track, idx) => {
                            const isPlayingThis = previewPlayingTrackId === track.id;
                            const owned =
                              activeAlbum.isFullAlbum || isTrackOwnedInAlbum(activeAlbum, track);
                            return (
                              <li
                                key={`${track.id}-${idx}`}
                                className="py-2 flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="w-6 text-[11px] font-mono tabular-nums opacity-65 shrink-0">
                                    {String(idx + 1).padStart(activeAlbum.tracks.length >= 100 ? 3 : 2, "0")}
                                  </span>
                                  <span
                                    className={`truncate font-medium ${
                                      owned ? "" : "opacity-55"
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
                                    <span className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium opacity-65 whitespace-nowrap">
                                      <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                                      <span>In Store</span>
                                    </span>
                                  )}
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                        {(activeCanonicalOffer && activeCanonicalOffer.tracks.length > activeAlbum.tracks.length
                          ? activeCanonicalOffer.tracks.length
                          : activeAlbum.tracks.length) > sleeveTracklistLimit && (
                          <div className="pt-1 flex items-center justify-between gap-2 text-[11px]">
                            <span className="opacity-70 font-mono tabular-nums">
                              Showing {sleeveTracklistLimit} of{" "}
                              {activeCanonicalOffer && activeCanonicalOffer.tracks.length > activeAlbum.tracks.length
                                ? activeCanonicalOffer.tracks.length
                                : activeAlbum.tracks.length}{" "}
                              tracks
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setSleeveTracklistLimit((prev) => prev + 200)
                              }
                              className="px-3 py-1 rounded-full liquid-glass-control text-[var(--ps-ink)] font-medium whitespace-nowrap"
                            >
                              Show more tracks
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Stamped Study Milestones */}
                      {activeAlbum.milestoneStamps &&
                        activeAlbum.milestoneStamps.length > 0 && (
                          <div className="space-y-2 pt-1 border-t border-current/15">
                            <div className="flex items-center justify-between">
                              <h4 className="text-xs font-semibold">
                                Stamped Sessions
                              </h4>
                              <span className="text-[11px] font-mono tabular-nums opacity-70">
                                {activeAlbum.milestoneStamps.length}
                              </span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {activeAlbum.milestoneStamps.map((stamp) => (
                                <div
                                  key={stamp.id}
                                  className="rounded-xl border border-dashed border-current/35 bg-black/[0.04] dark:bg-white/[0.04] px-3 py-2 flex items-center justify-between gap-2 text-[11px]"
                                >
                                  <div className="min-w-0">
                                    <p className="font-semibold truncate">
                                      {stamp.courseTitle}
                                    </p>
                                    <p className="font-mono text-[10px] opacity-70">
                                      {getLocalDateKey(new Date(stamp.stampedAtMs))}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0 font-mono">
                                    {stamp.isCoOp && (
                                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-current/25 text-[9px] uppercase tracking-wider">
                                        <Users className="w-2.5 h-2.5" aria-hidden="true" />
                                        Co-Op
                                      </span>
                                    )}
                                    <span className="font-semibold tabular-nums">
                                      {stamp.durationMinutes}m
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                      {/* Personal Liner Notes Index Card */}
                      <div className="space-y-2 pt-1 border-t border-current/15">
                        <div className="flex items-center justify-between">
                          <label
                            htmlFor="album-liner-note-input"
                            className="text-xs font-semibold"
                          >
                            Liner Notes
                          </label>
                          {noteSavedFlash && (
                            <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                              Saved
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
                          placeholder="Jot notes or study memories for this record…"
                          className="w-full rounded-xl border border-current/20 bg-white/55 dark:bg-black/25 px-3.5 py-2.5 text-xs placeholder:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)] resize-none"
                        />
                        <div className="flex items-center justify-between text-[11px] opacity-75">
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
                  </div>
                </div>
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
        );
        return typeof document !== "undefined" && document.body
          ? createPortal(sleeveModal, document.body)
          : sleeveModal;
      })()}
    </motion.section>
  );
}
