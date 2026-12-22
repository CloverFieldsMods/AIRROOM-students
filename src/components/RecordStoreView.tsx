import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Clock,
  Coins,
  Disc3,
  Flame,
  Library,
  Lock,
  Play,
  RefreshCw,
  RotateCw,
  Search,
  Sparkles,
  Square,
  User,
  X,
} from "lucide-react";
import {
  fetchAlbumEditionSmart,
  fetchRecordStoreArtistCatalogSmart,
  searchRecordStoreAlbumsSmart,
  searchRecordStoreArtistsSmart,
  searchRecordStoreSinglesSmart,
} from "../lib/apiClient";
import {
  CLASSIC_BLACK_PRESSING,
  MAX_DAILY_STORE_MANUAL_REFRESHES,
  PRESSING_TIER_META,
  SINGLE_TRACK_PRICE,
  buildDailyStorePersonalizationSignals,
  calculateAlbumDiscount,
  classifyPressingTier,
  findMatchingCollectedAlbum,
  formatCountdownToMidnight,
  getLocalDateKey,
  isSameAlbumIdentity,
  isTrackOwnedInAlbum,
  isTrackOwnedInLibrary,
  pressingVariantToSpec,
} from "../lib/recordStore";
import {
  computeEffectiveStreak,
  getUnclaimedMilestoneCount,
  mergeStreakWithSessionHistory,
} from "../lib/studyStreaks";
import { vinylSfx } from "../lib/sfx";
import { parseBetaVinylPromoCode } from "../lib/betaCustomVinyl";
import { isPlaylist2026PromoCode } from "../lib/playlistCustomDisc";
import type {
  AlbumPressingSpec,
  CollectedAlbum,
  PressingVariant,
  RecordStoreArtistResult,
  RecordStoreOffer,
  RecordStoreSingleResult,
  SavedStation,
  StudentProfile,
  StudySessionRecord,
  Track,
  VinylPressingTier,
} from "../types";
import StreakMilestonesView from "./StreakMilestonesView";
import VinylSleeveVisual from "./VinylSleeveVisual";

export type RecordStoreTab = "records" | "streaks";

interface RecordStoreViewProps {
  profile: StudentProfile;
  sessions: StudySessionRecord[];
  dailyOffers: RecordStoreOffer[];
  isLoadingDaily: boolean;
  dailyError: string | null;
  collectedAlbums: CollectedAlbum[];
  savedStations?: SavedStation[];
  isFocusLocked: boolean;
  isPurchasingAlbumId: string | null;
  isPurchasingTrackId: string | null;
  isUnlockingPressingId?: string | null;
  claimingMilestoneId: string | null;
  requestedTab?: RecordStoreTab;
  requestedTabNonce?: number;
  shopError: string | null;
  prefersReducedMotion: boolean;
  onRefreshDaily: () => void;
  onPurchaseAlbum: (offer: RecordStoreOffer) => Promise<boolean>;
  onPurchaseSingleTrack: (offer: RecordStoreOffer, track: Track) => Promise<boolean>;
  onUnlockPressingTier?: (
    album: CollectedAlbum,
    tier: VinylPressingTier,
    pressingSpec: AlbumPressingSpec,
    availableTiers?: readonly VinylPressingTier[],
  ) => Promise<boolean>;
  onClaimMilestone: (milestoneId: string) => Promise<boolean>;
  onOpenShelf: () => void;
  onOpenBooth: () => void;
  onRedeemPromoCode?: (
    code: string,
  ) => Promise<{ ok: boolean; coinsAdded?: number; message: string }>;
  onPreviewSampleWrapped?: () => void;
}

export default function RecordStoreView({
  profile,
  sessions,
  dailyOffers,
  isLoadingDaily,
  dailyError,
  collectedAlbums,
  savedStations = [],
  isFocusLocked,
  isPurchasingAlbumId,
  isPurchasingTrackId,
  isUnlockingPressingId = null,
  claimingMilestoneId,
  requestedTab,
  requestedTabNonce,
  shopError,
  prefersReducedMotion,
  onRefreshDaily,
  onPurchaseAlbum,
  onPurchaseSingleTrack,
  onUnlockPressingTier,
  onClaimMilestone,
  onOpenShelf,
  onOpenBooth,
  onRedeemPromoCode,
  onPreviewSampleWrapped,
}: RecordStoreViewProps) {
  const [storeTab, setStoreTab] = useState<RecordStoreTab>(
    requestedTab ?? "records",
  );
  useEffect(() => {
    if (requestedTab) {
      setStoreTab(requestedTab);
    }
  }, [requestedTab, requestedTabNonce]);

  const effectiveStreakSeed = mergeStreakWithSessionHistory(
    profile.streakState,
    sessions,
  );
  const streakSummary = computeEffectiveStreak(effectiveStreakSeed);
  const unclaimedStreakCount = getUnclaimedMilestoneCount(effectiveStreakSeed);
  const [countdown, setCountdown] = useState(() => formatCountdownToMidnight());
  const [wildcardQuery, setWildcardQuery] = useState("");
  const [lockedCodeDraft, setLockedCodeDraft] = useState("");
  const [promoBanner, setPromoBanner] = useState<{
    ok: boolean;
    kind?: "coins" | "perk";
    message: string;
  } | null>(null);
  const [wildcardArtists, setWildcardArtists] = useState<
    RecordStoreArtistResult[]
  >([]);
  const [wildcardAlbums, setWildcardAlbums] = useState<RecordStoreOffer[]>([]);
  const [wildcardSingles, setWildcardSingles] = useState<
    RecordStoreSingleResult[]
  >([]);
  const [wildcardError, setWildcardError] = useState<string | null>(null);
  const [selectedWildcardArtist, setSelectedWildcardArtist] =
    useState<RecordStoreArtistResult | null>(null);
  const [selectedArtistAlbums, setSelectedArtistAlbums] = useState<
    RecordStoreOffer[]
  >([]);
  const [selectedArtistSingles, setSelectedArtistSingles] = useState<
    RecordStoreOffer[]
  >([]);
  const [artistCatalogTab, setArtistCatalogTab] = useState<"albums" | "singles">(
    "albums",
  );
  const [isSearchingWildcard, setIsSearchingWildcard] = useState(false);
  const [isLoadingArtistAlbums, setIsLoadingArtistAlbums] = useState(false);
  const [hasSearchedWildcard, setHasSearchedWildcard] = useState(false);
  const [inspectedOffer, setInspectedOffer] = useState<RecordStoreOffer | null>(
    null,
  );
  const [isLoadingInspectedDetails, setIsLoadingInspectedDetails] =
    useState(false);
  const [inspectedError, setInspectedError] = useState<string | null>(null);
  const inspectRequestIdRef = useRef(0);
  const [previewPlayingTrackId, setPreviewPlayingTrackId] = useState<
    string | null
  >(null);
  const [isModalSleeveFlipped, setIsModalSleeveFlipped] = useState(false);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const todayKey = getLocalDateKey();
  const manualRefreshCountToday =
    profile.dailyStoreState?.dateKey === todayKey
      ? Math.max(
          0,
          Math.min(
            MAX_DAILY_STORE_MANUAL_REFRESHES,
            Math.floor(profile.dailyStoreState?.manualRefreshCount ?? 0),
          ),
        )
      : 0;
  const remainingRefreshesToday = Math.max(
    0,
    MAX_DAILY_STORE_MANUAL_REFRESHES - manualRefreshCountToday,
  );
  const hasUnlimitedCustomCrates = Boolean(
    profile.settings?.unlimitedCustomCrates,
  );
  const wildcardUsedToday =
    !hasUnlimitedCustomCrates &&
    profile.dailyStoreState?.wildcardUsedDate === todayKey;
  const lockedWildcard =
    !hasUnlimitedCustomCrates &&
    profile.dailyStoreState?.dateKey === todayKey &&
    profile.dailyStoreState?.wildcardUsedDate === todayKey
      ? profile.dailyStoreState.lockedWildcard ?? null
      : null;

  useEffect(() => {
    if (wildcardUsedToday) {
      setWildcardQuery("");
      setWildcardArtists([]);
      setWildcardAlbums([]);
      setWildcardSingles([]);
      setSelectedWildcardArtist(null);
      setSelectedArtistAlbums([]);
      setSelectedArtistSingles([]);
      setHasSearchedWildcard(false);
    }
  }, [wildcardUsedToday]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdown(formatCountdownToMidnight());
    }, 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    return () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current.src = "";
      }
    };
  }, []);

  const stopPreviewAudio = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.src = "";
    }
    setPreviewPlayingTrackId(null);
  };

  useEffect(() => {
    setIsModalSleeveFlipped(false);
    if (!inspectedOffer) {
      inspectRequestIdRef.current++;
      setIsLoadingInspectedDetails(false);
      stopPreviewAudio();
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setInspectedOffer(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [inspectedOffer]);

  const handleToggleTrackPreview = (trackId: string, previewUrl: string | null) => {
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

  const handleWildcardSearch = async (event: React.FormEvent) => {
    event.preventDefault();
    const q = wildcardQuery.trim();
    if (!q) return;
    vinylSfx.playSoftSwitch();
    setPromoBanner(null);
    setWildcardError(null);
    if (
      (q === "DBti-3530" ||
        q.toUpperCase() === "DBTI-2009" ||
        parseBetaVinylPromoCode(q) !== null ||
        isPlaylist2026PromoCode(q)) &&
      onRedeemPromoCode
    ) {
      setWildcardQuery("");
      setIsSearchingWildcard(true);
      try {
        const result = await onRedeemPromoCode(q);
        setPromoBanner({
          ok: result.ok,
          kind: result.coinsAdded ? "coins" : "perk",
          message: result.message,
        });
      } finally {
        setIsSearchingWildcard(false);
      }
      return;
    }
    if (q.toUpperCase() === "DBTI-4055" && onPreviewSampleWrapped) {
      setWildcardQuery("");
      setPromoBanner({
        ok: true,
        kind: "perk",
        message: "Sample Weekly Wrapped preview opened.",
      });
      onPreviewSampleWrapped();
      return;
    }
    stopPreviewAudio();
    setSelectedWildcardArtist(null);
    setSelectedArtistAlbums([]);
    setSelectedArtistSingles([]);
    setWildcardArtists([]);
    setWildcardAlbums([]);
    setWildcardSingles([]);
    setIsSearchingWildcard(true);
    setHasSearchedWildcard(true);
    try {
      const [artists, albums, singles] = await Promise.all([
        searchRecordStoreArtistsSmart(q, 6),
        searchRecordStoreAlbumsSmart(q, 6),
        searchRecordStoreSinglesSmart(q, 6),
      ]);
      setWildcardArtists(artists);
      setWildcardAlbums(albums);
      setWildcardSingles(singles);
    } catch (err) {
      setWildcardError(
        err instanceof Error
          ? err.message
          : "Search failed. Please try again.",
      );
    } finally {
      setIsSearchingWildcard(false);
    }
  };

  const handleLockedCodeSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const q = lockedCodeDraft.trim();
    if (!q) return;
    vinylSfx.playSoftSwitch();
    setPromoBanner(null);
    if (q.toUpperCase() === "DBTI-4055" && onPreviewSampleWrapped) {
      setLockedCodeDraft("");
      setPromoBanner({
        ok: true,
        kind: "perk",
        message: "Sample Weekly Wrapped preview opened.",
      });
      onPreviewSampleWrapped();
      return;
    }
    if (
      (q === "DBti-3530" ||
        q.toUpperCase() === "DBTI-2009" ||
        parseBetaVinylPromoCode(q) !== null ||
        isPlaylist2026PromoCode(q)) &&
      onRedeemPromoCode
    ) {
      setLockedCodeDraft("");
      setIsSearchingWildcard(true);
      try {
        const result = await onRedeemPromoCode(q);
        setPromoBanner({
          ok: result.ok,
          kind: result.coinsAdded ? "coins" : "perk",
          message: result.message,
        });
      } finally {
        setIsSearchingWildcard(false);
      }
      return;
    }
    setPromoBanner({ ok: false, message: "Invalid code." });
  };

  const handleSelectWildcardArtist = async (
    artist: RecordStoreArtistResult,
  ) => {
    vinylSfx.playSoftSwitch();
    setSelectedWildcardArtist(artist);
    setSelectedArtistAlbums([]);
    setSelectedArtistSingles([]);
    setArtistCatalogTab("albums");
    setWildcardError(null);
    setIsLoadingArtistAlbums(true);
    try {
      const { albums, singles } = await fetchRecordStoreArtistCatalogSmart({
        artistId: artist.artistId,
        artistName: artist.name,
        limit: 24,
      });
      setSelectedArtistAlbums(albums);
      setSelectedArtistSingles(singles);
      if (albums.length === 0 && singles.length > 0) {
        setArtistCatalogTab("singles");
      }
    } catch (err) {
      setWildcardError(
        err instanceof Error
          ? err.message
          : `Could not load catalog for ${artist.name}.`,
      );
    } finally {
      setIsLoadingArtistAlbums(false);
    }
  };

  const handleInspectOffer = async (offer: RecordStoreOffer) => {
    vinylSfx.playSoftSwitch();
    const reqId = ++inspectRequestIdRef.current;
    setInspectedOffer(offer);
    setInspectedError(null);
    const needsDetails =
      offer.tracks.length === 0 ||
      !offer.variants ||
      offer.variants.length === 0;
    if (!needsDetails) {
      setIsLoadingInspectedDetails(false);
      return;
    }
    setIsLoadingInspectedDetails(true);
    try {
      const fullOffer = await fetchAlbumEditionSmart({
        collectionId: offer.collectionId.startsWith("starter-")
          ? undefined
          : offer.collectionId,
        title: offer.title,
        artist: offer.artist,
        isWildcard: Boolean(offer.isWildcardSlot),
        enrichYoutube: false,
      });
      if (inspectRequestIdRef.current !== reqId) return;
      setInspectedOffer((prev) => {
        const base = prev && prev.offerId === offer.offerId ? prev : offer;
        return {
          ...fullOffer,
          offerId: base.offerId,
          rationale: base.rationale || fullOffer.rationale,
          isWildcardSlot: base.isWildcardSlot,
        };
      });
    } catch (err) {
      if (inspectRequestIdRef.current !== reqId) return;
      setInspectedError(
        err instanceof Error
          ? err.message
          : "Could not load tracks and pressings for this album.",
      );
    } finally {
      if (inspectRequestIdRef.current === reqId) {
        setIsLoadingInspectedDetails(false);
      }
    }
  };

  const handleCollectFromModal = async () => {
    if (!inspectedOffer || isFocusLocked) return;
    let readyOffer = inspectedOffer;
    setInspectedError(null);
    if (readyOffer.tracks.length === 0) {
      setIsLoadingInspectedDetails(true);
      try {
        const full = await fetchAlbumEditionSmart({
          collectionId: readyOffer.collectionId.startsWith("starter-")
            ? undefined
            : readyOffer.collectionId,
          title: readyOffer.title,
          artist: readyOffer.artist,
          isWildcard: Boolean(readyOffer.isWildcardSlot),
          enrichYoutube: false,
        });
        readyOffer = {
          ...full,
          offerId: readyOffer.offerId,
          rationale: readyOffer.rationale || full.rationale,
          isWildcardSlot: readyOffer.isWildcardSlot,
        };
        setInspectedOffer(readyOffer);
      } catch (err) {
        setInspectedError(
          err instanceof Error
            ? err.message
            : "Could not load tracks for this album.",
        );
        return;
      } finally {
        setIsLoadingInspectedDetails(false);
      }
    }
    const ok = await onPurchaseAlbum(readyOffer);
    if (ok) {
      stopPreviewAudio();
      setInspectedOffer(null);
    }
  };

  const personalizationSummary = useMemo(
    () =>
      buildDailyStorePersonalizationSignals({
        collectedAlbums,
        savedStations,
        boothTracks: [],
        tasteProfile: profile.tasteProfile,
      }),
    [collectedAlbums, savedStations, profile.tasteProfile],
  );
  const tasteTokens = [
    ...personalizationSummary.effectiveTasteProfile.topGenres.slice(0, 3),
    ...personalizationSummary.effectiveTasteProfile.topArtists.slice(0, 2),
  ];
  const previousBuyCount = personalizationSummary.previousBuys.length;

  const lockedWildcardOffer = useMemo<RecordStoreOffer | null>(() => {
    if (!lockedWildcard) return null;
    const matched = findMatchingCollectedAlbum(collectedAlbums, {
      collectionId: lockedWildcard.collectionId,
      artist: lockedWildcard.artist,
      title: lockedWildcard.title,
    });
    const totalCount = Math.max(
      lockedWildcard.trackCount,
      matched?.totalAlbumTracks ?? 1,
    );
    return {
      offerId: `wildcard-locked-${lockedWildcard.collectionId}`,
      collectionId: lockedWildcard.collectionId,
      title: lockedWildcard.title,
      artist: lockedWildcard.artist,
      year: lockedWildcard.year || matched?.year || "",
      genre: lockedWildcard.genre || matched?.genre || "Music",
      art: lockedWildcard.art || matched?.art || null,
      trackCount: totalCount,
      tracks:
        matched && matched.tracks.length >= totalCount
          ? matched.tracks
          : [],
      pressing: matched?.pressing ?? { ...CLASSIC_BLACK_PRESSING },
      price: 40,
      rationale:
        "Locked to your own album choice for today · resets at midnight.",
      isWildcardSlot: true,
    };
  }, [lockedWildcard, collectedAlbums]);

  const lockedWildcardDiscount = useMemo(
    () =>
      lockedWildcardOffer
        ? calculateAlbumDiscount(lockedWildcardOffer, collectedAlbums)
        : null,
    [lockedWildcardOffer, collectedAlbums],
  );

  const inspectedDiscount = inspectedOffer
    ? calculateAlbumDiscount(inspectedOffer, collectedAlbums)
    : null;
  const inspectedOwned = Boolean(inspectedDiscount?.isOwnedFull);
  const inspectedWildcardBlocked = Boolean(
    inspectedOffer?.isWildcardSlot &&
      wildcardUsedToday &&
      (!lockedWildcard || !isSameAlbumIdentity(inspectedOffer, lockedWildcard)),
  );
  const inspectedEffectivePrice = inspectedDiscount?.finalPrice ?? inspectedOffer?.price ?? 0;
  const inspectedCanAfford = inspectedOffer
    ? profile.coins >= inspectedEffectivePrice
    : false;
  const inspectedVariants: PressingVariant[] = inspectedOffer
    ? inspectedOffer.variants && inspectedOffer.variants.length > 0
      ? inspectedOffer.variants
      : [
          {
            id: "offer-default-pressing",
            label: inspectedOffer.pressing.editionLabel,
            pressingType: inspectedOffer.pressing.pressingType,
            tier: classifyPressingTier(inspectedOffer.pressing),
            primaryHex: inspectedOffer.pressing.primaryHex,
            secondaryHex: inspectedOffer.pressing.secondaryHex,
            splatterColors: inspectedOffer.pressing.splatterColors,
            splatterStyle: inspectedOffer.pressing.splatterStyle,
            isTranslucent: inspectedOffer.pressing.isTranslucent,
            format: '12" Vinyl LP',
            vaultTag: null,
            artUrl: inspectedOffer.art,
            source:
              inspectedOffer.pressing.pressingType === null &&
              inspectedOffer.pressing.editionLabel === "Classic Black 180g"
                ? "standard"
                : "discogs",
          },
        ]
    : [];

  return (
    <motion.section
      key="student-record-store"
      aria-label="AIRROOM Record Store"
      initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-6"
    >
      {/* Store Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[var(--ps-muted)]">
            Daily · Resets in{" "}
            <span className="font-mono tabular-nums text-[var(--ps-ink)]">
              {countdown}
            </span>
          </p>
          <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--ps-ink)] leading-[1.1] [text-wrap:balance]">
            Record Store
          </h1>
        </div>

        {/* Walnut & Brushed Aluminum Counter Summary */}
        <div className="walnut-grain rounded-2xl p-1.5 shrink-0">
          <div className="brushed-aluminum rounded-xl px-4 py-2.5 flex items-center gap-4 sm:gap-5">
            <button
              type="button"
              onClick={onOpenShelf}
              className="text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)] rounded-lg"
            >
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] opacity-70">
                Collection
              </p>
              <p className="font-display text-lg sm:text-xl font-semibold font-mono tabular-nums group-hover:underline">
                {collectedAlbums.length} / ∞
              </p>
            </button>

            <div className="h-7 w-px bg-current/20" aria-hidden="true" />

            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] opacity-70">
                Coins
              </p>
              <p className="font-display text-lg sm:text-xl font-semibold font-mono tabular-nums flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <span>{profile.coins}</span>
              </p>
            </div>

            <div className="h-7 w-px bg-current/20" aria-hidden="true" />

            <button
              type="button"
              onClick={() => {
                vinylSfx.playSoftSwitch();
                setStoreTab("streaks");
              }}
              className="text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)] rounded-lg"
            >
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] opacity-70">
                Streak
              </p>
              <p className="font-display text-lg sm:text-xl font-semibold font-mono tabular-nums flex items-center gap-1 group-hover:underline">
                <Flame className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                <span>{streakSummary.activeStreak}d</span>
              </p>
            </button>
          </div>
        </div>
      </div>

      {/* Mode Switcher: Daily Record Store vs Studio Cosmetics vs Streaks & Milestones */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Store sections"
          className="inline-flex flex-wrap items-center gap-0.5 p-1 rounded-full obsidian-dock"
        >
          <button
            type="button"
            role="tab"
            aria-selected={storeTab === "records"}
            onClick={() => {
              vinylSfx.playSoftSwitch();
              setStoreTab("records");
            }}
            className={
              storeTab === "records"
                ? "inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white text-[#171920] text-xs font-semibold shadow-sm whitespace-nowrap shrink-0"
                : "inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-medium text-white/80 hover:text-white transition-colors whitespace-nowrap shrink-0"
            }
          >
            <Disc3 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Daily Record Store</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={storeTab === "streaks"}
            onClick={() => {
              vinylSfx.playSoftSwitch();
              setStoreTab("streaks");
            }}
            className={
              storeTab === "streaks"
                ? "inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white text-[#171920] text-xs font-semibold shadow-sm whitespace-nowrap shrink-0"
                : "inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-medium text-white/80 hover:text-white transition-colors whitespace-nowrap shrink-0"
            }
          >
            <Flame className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {unclaimedStreakCount > 0
                ? `Streaks & Rewards (${unclaimedStreakCount})`
                : "Streaks & Rewards"}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenShelf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] whitespace-nowrap shrink-0"
          >
            <Library className="w-3.5 h-3.5 text-[var(--ps-muted)]" aria-hidden="true" />
            <span>View Shelf ({collectedAlbums.length})</span>
          </button>
          <button
            type="button"
            onClick={onOpenBooth}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] whitespace-nowrap shrink-0"
          >
            <Clock className="w-3.5 h-3.5 text-[var(--ps-muted)]" aria-hidden="true" />
            <span>Earn Coins</span>
          </button>
        </div>
      </div>

      {/* Notices */}

      {isFocusLocked && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-[var(--ps-ink)] flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 font-medium">
            <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
            Timer active · Unlocks at 00:00
          </span>
          <button
            type="button"
            onClick={onOpenBooth}
            className="px-3 py-1 rounded-full liquid-glass-control text-xs font-semibold whitespace-nowrap shrink-0"
          >
            Booth
          </button>
        </div>
      )}

      {shopError && (
        <div
          role="alert"
          className="rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-2.5 text-xs text-[var(--ps-ink)]"
        >
          {shopError}
        </div>
      )}

      {storeTab === "streaks" ? (
        <StreakMilestonesView
          profile={profile}
          sessions={sessions}
          collectedAlbums={collectedAlbums}
          isFocusLocked={isFocusLocked}
          claimingMilestoneId={claimingMilestoneId}
          onClaimMilestone={onClaimMilestone}
          onOpenBooth={onOpenBooth}
          onOpenShelf={onOpenShelf}
        />
      ) : (
        <div className="space-y-6">
          {/* Personalization Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold text-[var(--ps-ink)]">
                Daily Picks
              </h2>
              <p className="text-xs text-[var(--ps-muted)] mt-0.5 truncate">
                {tasteTokens.length > 0
                  ? `${
                      previousBuyCount > 0
                        ? `Tuned to your library & ${previousBuyCount} ${previousBuyCount === 1 ? "buy" : "buys"}`
                        : "Tuned to your library"
                    }: ${tasteTokens.join(" · ")}`
                  : "Collect or play tracks to tune picks"}
                {dailyOffers.length > 0 && (() => {
                  const rareDrops = dailyOffers.filter((item) => {
                    const p = item.pressing;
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
                  }).length;
                  return rareDrops > 0 ? ` · ${rareDrops} rare ${rareDrops === 1 ? "pressing" : "pressings"}` : "";
                })()}
              </p>
            </div>

            <button
              type="button"
              disabled={isLoadingDaily || remainingRefreshesToday <= 0}
              onClick={() => {
                vinylSfx.playSoftSwitch();
                onRefreshDaily();
              }}
              title={
                remainingRefreshesToday <= 0
                  ? "Daily refresh limit reached (2/2) · resets at midnight"
                  : `${remainingRefreshesToday} manual store refresh${remainingRefreshesToday === 1 ? "" : "es"} remaining today`
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-ink)] disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isLoadingDaily ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>
                {isLoadingDaily
                  ? "Curating…"
                  : remainingRefreshesToday <= 0
                    ? "Refreshed 2/2 today"
                    : `Refresh Picks · ${remainingRefreshesToday} left`}
              </span>
            </button>
          </div>

          {dailyError && (
            <div
              role="alert"
              className="rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-2.5 text-xs text-[var(--ps-ink)]"
            >
              {dailyError}
            </div>
          )}

          {/* Wooden Flip Bins: 5 Daily Picks + 6th Wildcard Crate */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {isLoadingDaily && dailyOffers.length === 0
              ? Array.from({ length: 5 }).map((_, idx) => (
                  <div
                    key={`skeleton-${idx}`}
                    className="walnut-grain rounded-[24px] p-3 h-[340px] animate-pulse flex flex-col justify-between gap-3"
                  >
                    <div className="h-7 rounded-lg bg-white/10" />
                    <div className="flex-1 rounded-xl walnut-bin-well flex items-center justify-center">
                      <div className="w-32 h-32 rounded-lg bg-white/10" />
                    </div>
                    <div className="h-20 rounded-xl bg-white/10" />
                  </div>
                ))
              : dailyOffers.map((offer, idx) => {
                  const discount = calculateAlbumDiscount(offer, collectedAlbums);
                  const owned = discount.isOwnedFull;
                  const canAfford = profile.coins >= discount.finalPrice;
                  const busy = isPurchasingAlbumId === offer.offerId;
                  const p = offer.pressing;
                  const isRareDrop =
                    p.pressingType === "liquid" ||
                    p.pressingType === "splatter" ||
                    p.patternType === "picture-disc" ||
                    p.patternType === "marble" ||
                    p.patternType === "snowflake" ||
                    p.patternType === "liquid" ||
                    p.patternType === "splatter" ||
                    p.patternType === "pinwheel" ||
                    p.patternType === "swirl" ||
                    Boolean(p.isTranslucent);
                  const isSpotlightDrop = isRareDrop && idx === dailyOffers.findIndex((candidate) => {
                    const cp = candidate.pressing;
                    return (
                      cp.pressingType === "liquid" ||
                      cp.pressingType === "splatter" ||
                      cp.patternType === "picture-disc" ||
                      cp.patternType === "marble" ||
                      cp.patternType === "snowflake" ||
                      cp.patternType === "liquid" ||
                      cp.patternType === "splatter" ||
                      cp.patternType === "pinwheel" ||
                      cp.patternType === "swirl" ||
                      Boolean(cp.isTranslucent)
                    );
                  });

                  return (
                    <article
                      key={offer.offerId}
                      className={`group/bin walnut-grain rounded-[24px] p-3 flex flex-col justify-between gap-2.5 transition-transform duration-300 ${
                        !prefersReducedMotion ? "hover:-translate-y-0.5" : ""
                      } ${isRareDrop ? "rare-drop-bin" : ""}`}
                    >
                      {/* Brushed Gold Foil (Rare) or Aluminum Bin Divider Tab */}
                      <div
                        className={`relative overflow-hidden rounded-xl px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums ${
                          isRareDrop ? "brushed-gold-foil" : "brushed-aluminum"
                        }`}
                      >
                        {isRareDrop && !prefersReducedMotion && (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-y-0 w-1/2 gold-foil-glint"
                          />
                        )}
                        <span className="relative z-10 inline-flex items-center gap-1 font-semibold tracking-wide truncate">
                          {isRareDrop && (
                            <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                          )}
                          <span>
                            {isSpotlightDrop
                              ? `Bin ${String(idx + 1).padStart(2, "0")} · Shop Pick`
                              : isRareDrop
                                ? `Bin ${String(idx + 1).padStart(2, "0")} · Rare`
                                : `Bin ${String(idx + 1).padStart(2, "0")}`}
                          </span>
                        </span>
                        <span className="relative z-10 font-semibold flex items-center gap-1.5 shrink-0">
                          {discount.hasOwnedTracks && !owned && (
                            <span className="line-through opacity-55 font-normal">
                              {discount.basePrice}c
                            </span>
                          )}
                          <span>{owned ? "Owned" : `${discount.finalPrice}c`}</span>
                        </span>
                      </div>

                      {/* Recessed Walnut Crate Well with Flip-Tilted Vinyl Sleeve */}
                      <div
                        onClick={() => void handleInspectOffer(offer)}
                        className="walnut-bin-well relative rounded-xl pt-5 pb-3 px-4 flex items-center justify-center cursor-pointer overflow-hidden"
                      >
                        <div className="record-bin-jacket">
                          <VinylSleeveVisual
                            art={offer.art}
                            title={offer.title}
                            artist={offer.artist}
                            pressing={offer.pressing}
                            year={offer.year}
                            trackCount={offer.trackCount}
                            size="md"
                            peek
                          />
                        </div>
                        {/* Smoked-glass lip reflection along bottom edge of bin well */}
                        <div
                          aria-hidden="true"
                          className="absolute inset-x-0 bottom-0 h-2.5 smoked-glass border-x-0 border-b-0 pointer-events-none"
                        />
                      </div>

                      {/* Aluminum Lip Divider + Index Card */}
                      <div className="space-y-2.5">
                        <div className="h-1 rounded-full brushed-aluminum-rail opacity-85" aria-hidden="true" />

                        <div className="liquid-glass-surface rounded-xl p-3 space-y-2.5">
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => void handleInspectOffer(offer)}
                              className="text-left block w-full group focus-visible:outline-none"
                            >
                              <h3 className="font-display text-sm sm:text-base font-semibold text-[var(--ps-ink)] truncate group-hover:underline">
                                {offer.title}
                              </h3>
                              <p className="text-xs font-medium text-[var(--ps-muted)] truncate">
                                {offer.artist}
                              </p>
                            </button>

                            <p className="mt-1 text-[11px] text-[var(--ps-muted)] font-mono tabular-nums truncate">
                              {[
                                offer.genre,
                                offer.year,
                                `${offer.trackCount}T`,
                                discount.hasOwnedTracks && !owned
                                  ? `${discount.ownedTrackCount}/${discount.totalTrackCount}`
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>

                            <p className="mt-0.5 text-[11px] text-[var(--ps-muted)] truncate">
                              {offer.pressing.editionLabel}
                              {offer.variants && offer.variants.length > 1
                                ? ` · +${offer.variants.length - 1}`
                                : ""}
                            </p>
                            {offer.rationale && (
                              <p className="mt-1 text-[11px] text-[var(--ps-ink)]/75 line-clamp-1">
                                {offer.rationale}
                              </p>
                            )}
                          </div>

                          <div className="pt-2 border-t border-[var(--ps-border)] flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => void handleInspectOffer(offer)}
                              className="px-3 py-1.5 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-ink)] whitespace-nowrap shrink-0"
                            >
                              Inspect
                            </button>

                            {owned ? (
                              <button
                                type="button"
                                onClick={onOpenShelf}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold whitespace-nowrap shrink-0"
                              >
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>On Shelf</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isFocusLocked || !canAfford || busy}
                                onClick={() => void onPurchaseAlbum(offer)}
                                className="px-3 py-1.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                              >
                                {busy
                                  ? "Buying…"
                                  : canAfford
                                    ? `${discount.hasOwnedTracks ? "Complete" : "Collect"} · ${discount.finalPrice}c`
                                    : `Need ${discount.finalPrice - profile.coins}c`}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}

            {/* 6th Crate: Wildcard Selection ("Your own album choice") */}
            {lockedWildcardOffer && lockedWildcardDiscount ? (
              <article className="group/bin walnut-grain rounded-[24px] p-3 flex flex-col justify-between gap-2.5">
                <div className="brushed-aluminum rounded-xl px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                    <span>Wildcard · Locked</span>
                  </span>
                  <span className="font-semibold flex items-center gap-1.5">
                    {lockedWildcardDiscount.hasOwnedTracks &&
                      !lockedWildcardDiscount.isOwnedFull && (
                        <span className="line-through opacity-55 font-normal">
                          {lockedWildcardDiscount.basePrice}c
                        </span>
                      )}
                    <span>
                      {lockedWildcardDiscount.isOwnedFull
                        ? "Owned"
                        : `${lockedWildcardDiscount.finalPrice}c`}
                    </span>
                  </span>
                </div>

                <div
                  onClick={() => void handleInspectOffer(lockedWildcardOffer)}
                  className="walnut-bin-well relative rounded-xl pt-5 pb-3 px-4 flex items-center justify-center cursor-pointer overflow-hidden"
                >
                  <div className="record-bin-jacket">
                    <VinylSleeveVisual
                      art={lockedWildcardOffer.art}
                      title={lockedWildcardOffer.title}
                      artist={lockedWildcardOffer.artist}
                      pressing={lockedWildcardOffer.pressing}
                      year={lockedWildcardOffer.year}
                      trackCount={lockedWildcardDiscount.totalTrackCount}
                      size="md"
                      peek
                    />
                  </div>
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-2.5 smoked-glass border-x-0 border-b-0 pointer-events-none"
                  />
                </div>

                <div className="space-y-2.5">
                  <div className="h-1 rounded-full brushed-aluminum-rail opacity-85" aria-hidden="true" />

                  <div className="liquid-glass-surface rounded-xl p-3 space-y-2.5">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => void handleInspectOffer(lockedWildcardOffer)}
                        className="text-left block w-full group focus-visible:outline-none"
                      >
                        <h3 className="font-display text-sm sm:text-base font-semibold text-[var(--ps-ink)] truncate group-hover:underline">
                          {lockedWildcardOffer.title}
                        </h3>
                        <p className="text-xs font-medium text-[var(--ps-muted)] truncate">
                          {lockedWildcardOffer.artist}
                        </p>
                      </button>

                      <p className="mt-1 text-[11px] text-[var(--ps-muted)] font-mono tabular-nums truncate">
                        {[
                          lockedWildcardOffer.genre,
                          lockedWildcardOffer.year,
                          `${lockedWildcardDiscount.totalTrackCount}T`,
                          lockedWildcardDiscount.hasOwnedTracks &&
                          !lockedWildcardDiscount.isOwnedFull
                            ? `${lockedWildcardDiscount.ownedTrackCount}/${lockedWildcardDiscount.totalTrackCount}`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>

                      <p className="mt-0.5 text-[11px] text-[var(--ps-muted)] truncate">
                        {lockedWildcardOffer.pressing.editionLabel} · Resets {countdown}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-[var(--ps-border)] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => void handleInspectOffer(lockedWildcardOffer)}
                        className="px-3 py-1.5 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-ink)] whitespace-nowrap shrink-0"
                      >
                        Inspect
                      </button>

                      {lockedWildcardDiscount.isOwnedFull ? (
                        <button
                          type="button"
                          onClick={onOpenShelf}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold whitespace-nowrap shrink-0"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>On Shelf</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={
                            isFocusLocked ||
                            profile.coins < lockedWildcardDiscount.finalPrice ||
                            isPurchasingAlbumId === lockedWildcardOffer.offerId
                          }
                          onClick={() => void onPurchaseAlbum(lockedWildcardOffer)}
                          className="px-3 py-1.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                        >
                          {isPurchasingAlbumId === lockedWildcardOffer.offerId
                            ? "Buying…"
                            : profile.coins >= lockedWildcardDiscount.finalPrice
                              ? `${lockedWildcardDiscount.hasOwnedTracks ? "Complete" : "Collect"} · ${lockedWildcardDiscount.finalPrice}c`
                              : `Need ${lockedWildcardDiscount.finalPrice - profile.coins}c`}
                        </button>
                      )}
                    </div>

                    {onRedeemPromoCode && (
                      <form
                        onSubmit={handleLockedCodeSubmit}
                        className="pt-2 border-t border-[var(--ps-border)] flex items-center gap-1.5"
                      >
                        <input
                          type="text"
                          value={lockedCodeDraft}
                          onChange={(e) => setLockedCodeDraft(e.target.value)}
                          placeholder="Store code…"
                          aria-label="Enter store code"
                          className="flex-1 min-w-0 rounded-full liquid-glass-subtle px-3 py-1.5 text-[11px] text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                        />
                        <button
                          type="submit"
                          disabled={isSearchingWildcard || !lockedCodeDraft.trim()}
                          className="px-3 py-1.5 rounded-full liquid-glass-control text-[11px] font-semibold text-[var(--ps-ink)] disabled:opacity-40 whitespace-nowrap shrink-0"
                        >
                          Apply
                        </button>
                      </form>
                    )}

                    {promoBanner && (
                      <div
                        role="status"
                        className={
                          promoBanner.ok
                            ? "rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5"
                            : "rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-[11px] font-medium text-[var(--ps-ink)]"
                        }
                      >
                        {promoBanner.ok &&
                          (promoBanner.kind === "coins" ? (
                            <Coins className="w-3 h-3 shrink-0" aria-hidden="true" />
                          ) : (
                            <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                          ))}
                        <span>{promoBanner.message}</span>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            ) : wildcardUsedToday ? (
              <article className="walnut-grain rounded-[24px] p-3 flex flex-col justify-between gap-2.5">
                <div className="brushed-aluminum rounded-xl px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                    <span>Wildcard · Claimed</span>
                  </span>
                  <span>1 / day</span>
                </div>

                <div className="walnut-bin-well rounded-xl flex-1 p-5 flex flex-col items-center justify-center text-center gap-2">
                  <div className="smoked-glass rounded-xl px-4 py-3 text-[#FCFBF8] space-y-1">
                    <h3 className="font-display text-base font-semibold">
                      Custom Crate Claimed
                    </h3>
                    <p className="text-xs text-white/75 font-mono tabular-nums">
                      Resets in {countdown}
                    </p>
                  </div>
                </div>

                <div className="liquid-glass-surface rounded-xl px-3.5 py-2.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--ps-muted)]">Today&apos;s pick collected</span>
                    <button
                      type="button"
                      onClick={onOpenShelf}
                      className="font-semibold text-[var(--ps-ink)] hover:underline"
                    >
                      Shelf
                    </button>
                  </div>
                  {onRedeemPromoCode && (
                    <form
                      onSubmit={handleLockedCodeSubmit}
                      className="pt-2 border-t border-[var(--ps-border)] flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        value={lockedCodeDraft}
                        onChange={(e) => setLockedCodeDraft(e.target.value)}
                        placeholder="Store code…"
                        aria-label="Enter store code"
                        className="flex-1 min-w-0 rounded-full liquid-glass-subtle px-3 py-1.5 text-[11px] text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                      />
                      <button
                        type="submit"
                        disabled={isSearchingWildcard || !lockedCodeDraft.trim()}
                        className="px-3 py-1.5 rounded-full liquid-glass-control text-[11px] font-semibold text-[var(--ps-ink)] disabled:opacity-40 whitespace-nowrap shrink-0"
                      >
                        Apply
                      </button>
                    </form>
                  )}
                  {promoBanner && (
                    <div
                      role="status"
                      className={
                        promoBanner.ok
                          ? "rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5"
                          : "rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-[11px] font-medium text-[var(--ps-ink)]"
                      }
                    >
                      {promoBanner.ok &&
                        (promoBanner.kind === "coins" ? (
                          <Coins className="w-3 h-3 shrink-0" aria-hidden="true" />
                        ) : (
                          <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                        ))}
                      <span>{promoBanner.message}</span>
                    </div>
                  )}
                </div>
              </article>
            ) : (
              <article className="walnut-grain rounded-[24px] p-3 flex flex-col justify-between gap-2.5">
                <div className="brushed-aluminum rounded-xl px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <Sparkles className="w-3 h-3 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                    <span>
                      {hasUnlimitedCustomCrates ? "Custom Crate · Unlimited" : "Custom Crate"}
                    </span>
                  </span>
                  <span className="font-semibold">5–50c</span>
                </div>

                <div className="liquid-glass-surface rounded-xl p-3.5 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-3">
                    <h3 className="font-display text-base font-semibold text-[var(--ps-ink)]">
                      Your own album or single
                    </h3>

                <form onSubmit={handleWildcardSearch} className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search
                      className="w-3.5 h-3.5 text-[var(--ps-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={wildcardQuery}
                      onChange={(e) => setWildcardQuery(e.target.value)}
                      placeholder="Search artist, album, or single…"
                      aria-label="Search custom crate artist, album, or single"
                      className="w-full rounded-full liquid-glass-subtle pl-8 pr-3 py-2 text-xs text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSearchingWildcard || !wildcardQuery.trim()}
                    className="px-3.5 py-2 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    {isSearchingWildcard ? "…" : "Search"}
                  </button>
                </form>

                {wildcardError && (
                  <div
                    role="alert"
                    className="rounded-2xl border border-red-500/25 bg-red-500/10 px-3.5 py-2 text-xs text-[var(--ps-ink)]"
                  >
                    {wildcardError}
                  </div>
                )}

                {promoBanner && (
                  <div
                    role="status"
                    className={
                      promoBanner.ok
                        ? "rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-2"
                        : "rounded-2xl border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-[var(--ps-ink)]"
                    }
                  >
                    {promoBanner.ok &&
                      (promoBanner.kind === "coins" ? (
                        <Coins className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      ))}
                    <span>{promoBanner.message}</span>
                  </div>
                )}

                {selectedWildcardArtist ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--ps-border)]">
                      <button
                        type="button"
                        onClick={() => {
                          vinylSfx.playSoftSwitch();
                          setSelectedWildcardArtist(null);
                          setSelectedArtistAlbums([]);
                          setSelectedArtistSingles([]);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--ps-ink)] hover:underline whitespace-nowrap shrink-0"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Artists</span>
                      </button>
                      <div className="text-right min-w-0">
                        <p className="text-xs font-semibold text-[var(--ps-ink)] truncate">
                          {selectedWildcardArtist.name}
                        </p>
                        {!isLoadingArtistAlbums && (
                          <p className="text-[11px] font-mono tabular-nums text-[var(--ps-muted)]">
                            {selectedArtistAlbums.length} album
                            {selectedArtistAlbums.length === 1 ? "" : "s"} ·{" "}
                            {selectedArtistSingles.length} single
                            {selectedArtistSingles.length === 1 ? "" : "s"}
                          </p>
                        )}
                      </div>
                    </div>

                    {!isLoadingArtistAlbums &&
                      (selectedArtistAlbums.length > 0 ||
                        selectedArtistSingles.length > 0) && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              vinylSfx.playSoftSwitch();
                              setArtistCatalogTab("albums");
                            }}
                            className={`flex-1 py-1.5 px-2.5 rounded-full text-[11px] font-semibold transition-colors ${
                              artistCatalogTab === "albums"
                                ? "bg-[var(--ps-accent)] text-[var(--ps-accent-ink)]"
                                : "liquid-glass-subtle text-[var(--ps-muted)] hover:text-[var(--ps-ink)]"
                            }`}
                          >
                            Albums ({selectedArtistAlbums.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              vinylSfx.playSoftSwitch();
                              setArtistCatalogTab("singles");
                            }}
                            className={`flex-1 py-1.5 px-2.5 rounded-full text-[11px] font-semibold transition-colors ${
                              artistCatalogTab === "singles"
                                ? "bg-[var(--ps-accent)] text-[var(--ps-accent-ink)]"
                                : "liquid-glass-subtle text-[var(--ps-muted)] hover:text-[var(--ps-ink)]"
                            }`}
                          >
                            Singles ({selectedArtistSingles.length})
                          </button>
                        </div>
                      )}

                    {isLoadingArtistAlbums ? (
                      <div className="py-8 text-center text-xs text-[var(--ps-muted)]">
                        Loading {selectedWildcardArtist.name} catalog…
                      </div>
                    ) : (artistCatalogTab === "albums"
                        ? selectedArtistAlbums
                        : selectedArtistSingles
                      ).length > 0 ? (
                      <ul className="divide-y divide-[var(--ps-border)] max-h-56 overflow-y-auto studio-scroll">
                        {(artistCatalogTab === "albums"
                          ? selectedArtistAlbums
                          : selectedArtistSingles
                        ).map((release) => {
                          const rowDiscount = calculateAlbumDiscount(release, collectedAlbums);
                          const alreadyOwned = rowDiscount.isOwnedFull;
                          return (
                            <li key={release.collectionId} className="py-2 first:pt-0 last:pb-0">
                              <button
                                type="button"
                                onClick={() => void handleInspectOffer(release)}
                                className="w-full flex items-center gap-2.5 text-left rounded-xl p-1.5 hover:bg-[var(--ps-border)]/40 transition-colors"
                              >
                                <div className="w-10 h-10 rounded-lg overflow-hidden bg-[var(--ps-border)] shrink-0">
                                  {release.art ? (
                                    <img
                                      src={release.art}
                                      alt={`${release.title} cover`}
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <Disc3 className="w-5 h-5 m-2.5 text-[var(--ps-muted)]" />
                                  )}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="text-xs font-semibold text-[var(--ps-ink)] truncate">
                                    {release.title}
                                  </p>
                                  <p className="text-[11px] text-[var(--ps-muted)] truncate">
                                    {[
                                      release.year,
                                      `${release.trackCount} track${release.trackCount === 1 ? "" : "s"}`,
                                      rowDiscount.hasOwnedTracks && !alreadyOwned
                                        ? `${rowDiscount.ownedTrackCount} owned`
                                        : null,
                                    ]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </p>
                                </div>
                                <span className="text-[11px] font-mono tabular-nums font-semibold text-[var(--ps-muted)] shrink-0">
                                  {alreadyOwned ? (
                                    "Owned"
                                  ) : rowDiscount.hasOwnedTracks ? (
                                    <span>
                                      <span className="line-through opacity-60 mr-1">
                                        {rowDiscount.basePrice}c
                                      </span>
                                      <span className="text-amber-700 dark:text-amber-300">
                                        {rowDiscount.finalPrice}c
                                      </span>
                                    </span>
                                  ) : (
                                    `${rowDiscount.finalPrice}c`
                                  )}
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="text-xs text-[var(--ps-muted)] py-4 text-center">
                        No {artistCatalogTab === "albums" ? "full albums" : "singles"} turned up for{" "}
                        {selectedWildcardArtist.name}.
                      </p>
                    )}
                  </div>
                ) : wildcardAlbums.length > 0 ||
                  wildcardSingles.length > 0 ||
                  wildcardArtists.length > 0 ? (
                  <div className="space-y-3 max-h-72 overflow-y-auto studio-scroll pr-0.5">
                    {wildcardSingles.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ps-muted)]">
                          Singles
                        </p>
                        <ul className="divide-y divide-[var(--ps-border)]">
                          {wildcardSingles.map((item) => {
                            const isPlayingThis = previewPlayingTrackId === item.track.id;
                            const isOwned = isTrackOwnedInLibrary(
                              collectedAlbums,
                              item.track,
                            );
                            const buyingTrack = isPurchasingTrackId === item.track.id;
                            const canAffordTrack = profile.coins >= SINGLE_TRACK_PRICE;
                            return (
                              <li
                                key={item.offer.offerId}
                                className="py-1.5 first:pt-0 last:pb-0 flex items-center gap-2"
                              >
                                <button
                                  type="button"
                                  onClick={() => void handleInspectOffer(item.offer)}
                                  className="flex-1 min-w-0 flex items-center gap-2.5 text-left rounded-xl p-1 hover:bg-[var(--ps-border)]/40 transition-colors"
                                >
                                  <div className="w-9 h-9 rounded-lg overflow-hidden bg-[var(--ps-border)] shrink-0">
                                    {item.track.art ? (
                                      <img
                                        src={item.track.art}
                                        alt={`${item.track.title} cover`}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <Disc3 className="w-4 h-4 m-2.5 text-[var(--ps-muted)]" />
                                    )}
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <p className="text-xs font-semibold text-[var(--ps-ink)] truncate">
                                      {item.track.title}
                                    </p>
                                    <p className="text-[11px] text-[var(--ps-muted)] truncate">
                                      {[
                                        item.track.artist,
                                        item.track.year,
                                        item.offer.trackCount <= 3
                                          ? "Single"
                                          : item.offer.title,
                                      ]
                                        .filter(Boolean)
                                        .join(" · ")}
                                    </p>
                                  </div>
                                </button>

                                <div className="flex items-center gap-1 shrink-0">
                                  {item.track.preview && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleToggleTrackPreview(
                                          item.track.id,
                                          item.track.preview,
                                        )
                                      }
                                      aria-label={
                                        isPlayingThis
                                          ? `Stop preview for ${item.track.title}`
                                          : `Play 30s preview for ${item.track.title}`
                                      }
                                      className="w-7 h-7 rounded-full liquid-glass-control flex items-center justify-center text-[var(--ps-ink)] shrink-0"
                                    >
                                      {isPlayingThis ? (
                                        <Square className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                                      ) : (
                                        <Play className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                                      )}
                                    </button>
                                  )}

                                  {isOwned ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                                      <Check className="w-3 h-3" aria-hidden="true" />
                                      <span>Owned</span>
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={
                                        isFocusLocked || !canAffordTrack || buyingTrack
                                      }
                                      onClick={() =>
                                        void onPurchaseSingleTrack(item.offer, item.track)
                                      }
                                      className="px-2.5 py-1 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-[11px] font-semibold font-mono tabular-nums disabled:opacity-40 whitespace-nowrap transition-colors"
                                    >
                                      {buyingTrack ? "…" : `Buy · ${SINGLE_TRACK_PRICE}c`}
                                    </button>
                                  )}
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}

                    {wildcardAlbums.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ps-muted)]">
                          Matching Albums
                        </p>
                        <ul className="divide-y divide-[var(--ps-border)]">
                          {wildcardAlbums.map((album) => {
                            const rowDiscount = calculateAlbumDiscount(album, collectedAlbums);
                            const alreadyOwned = rowDiscount.isOwnedFull;
                            return (
                              <li key={`wc-alb-${album.collectionId}`} className="py-1.5 first:pt-0 last:pb-0">
                                <button
                                  type="button"
                                  onClick={() => void handleInspectOffer(album)}
                                  className="w-full flex items-center gap-2.5 text-left rounded-xl p-1.5 hover:bg-[var(--ps-border)]/40 transition-colors"
                                >
                                  <div className="w-9 h-9 rounded-lg overflow-hidden bg-[var(--ps-border)] shrink-0">
                                    {album.art ? (
                                      <img
                                        src={album.art}
                                        alt={`${album.title} cover`}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <Disc3 className="w-4 h-4 m-2.5 text-[var(--ps-muted)]" />
                                    )}
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <p className="text-xs font-semibold text-[var(--ps-ink)] truncate">
                                      {album.title}
                                    </p>
                                    <p className="text-[11px] text-[var(--ps-muted)] truncate">
                                      {[album.artist, album.year, `${album.trackCount} tracks`]
                                        .filter(Boolean)
                                        .join(" · ")}
                                    </p>
                                  </div>
                                  <span className="text-[11px] font-mono tabular-nums font-semibold text-[var(--ps-muted)] shrink-0">
                                    {alreadyOwned ? "Owned" : `${rowDiscount.finalPrice}c`}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}

                    {wildcardArtists.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ps-muted)]">
                          Artists
                        </p>
                        <ul className="divide-y divide-[var(--ps-border)]">
                          {wildcardArtists.map((artist) => (
                            <li key={artist.artistId} className="py-1.5 first:pt-0 last:pb-0">
                              <button
                                type="button"
                                onClick={() => void handleSelectWildcardArtist(artist)}
                                className="w-full flex items-center gap-2.5 text-left rounded-xl p-1.5 hover:bg-[var(--ps-border)]/40 transition-colors group"
                              >
                                <div className="w-9 h-9 rounded-full overflow-hidden bg-[var(--ps-border)] shrink-0 flex items-center justify-center">
                                  {artist.art ? (
                                    <img
                                      src={artist.art}
                                      alt={artist.name}
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <User className="w-4 h-4 text-[var(--ps-muted)]" aria-hidden="true" />
                                  )}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="text-xs font-semibold text-[var(--ps-ink)] truncate group-hover:underline">
                                    {artist.name}
                                  </p>
                                  <p className="text-[11px] text-[var(--ps-muted)] truncate">
                                    {artist.genre || "Artist"}
                                  </p>
                                </div>
                                <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[var(--ps-muted)] group-hover:text-[var(--ps-ink)] shrink-0">
                                  <span>Catalog</span>
                                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ) : hasSearchedWildcard && !isSearchingWildcard ? (
                  <p className="text-xs text-[var(--ps-muted)] py-3 text-center">
                    No matching artists, albums, or singles found. Try another search.
                  </p>
                ) : (
                  <div className="rounded-2xl liquid-glass-subtle p-3.5 text-xs text-[var(--ps-muted)]">
                    Search an artist, album, or single
                  </div>
                )}
                  </div>
                <div className="pt-2.5 border-t border-[var(--ps-border)] flex items-center justify-between gap-2 text-[11px] text-[var(--ps-muted)]">
                  <span>{hasUnlimitedCustomCrates ? "Unlimited picks" : "1 pick / day"}</span>
                  <span className="font-mono tabular-nums">Free preview</span>
                </div>
              </div>
            </article>
            )}
          </div>
        </div>
      )}

      {/* Album Preview & Collect Modal */}
      <AnimatePresence>
        {inspectedOffer && (
          <motion.div
            key="record-store-album-modal"
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setInspectedOffer(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/50 backdrop-blur-md overflow-y-auto"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="store-album-modal-title"
              initial={
                prefersReducedMotion ? false : { opacity: 0, scale: 0.97, y: 10 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={
                prefersReducedMotion ? undefined : { opacity: 0, scale: 0.97, y: 10 }
              }
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl liquid-glass-surface rounded-[28px] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
            >
              <div className="walnut-grain px-6 py-3.5 flex items-center justify-between gap-4 text-[#FCFBF8]">
                <div className="min-w-0">
                  <p className="text-[11px] font-mono text-white/75">
                    {inspectedOffer.isWildcardSlot
                      ? "Custom Crate Edition"
                      : "Daily Bin Edition"}
                  </p>
                  <h2
                    id="store-album-modal-title"
                    className="font-display text-lg font-semibold text-[#FCFBF8] truncate"
                  >
                    {inspectedOffer.title}
                  </h2>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      vinylSfx.playSoftSwitch();
                      setIsModalSleeveFlipped((prev) => !prev);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full smoked-glass text-xs font-semibold text-[#FCFBF8] whitespace-nowrap"
                  >
                    <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isModalSleeveFlipped ? "Front Cover" : "Back Sleeve"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectedOffer(null)}
                    aria-label="Close album preview"
                    className="w-8 h-8 rounded-full smoked-glass flex items-center justify-center text-white/80 hover:text-white shrink-0"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="p-6 overflow-y-auto studio-scroll space-y-5">
                {/* Smoked Glass & Walnut Counter Mat with 3D Sleeve Flip */}
                <div className="smoked-glass rounded-2xl p-4 sm:p-5 text-[#FCFBF8]">
                  <div className="vinyl-flip-scene">
                    <div className={`vinyl-flip-card ${isModalSleeveFlipped ? "is-flipped" : ""}`}>
                      {/* Front Jacket Face */}
                      <div className="vinyl-flip-face vinyl-flip-face-front flex flex-col sm:flex-row items-center sm:items-center gap-6">
                        <VinylSleeveVisual
                          art={inspectedOffer.art}
                          title={inspectedOffer.title}
                          artist={inspectedOffer.artist}
                          pressing={inspectedOffer.pressing}
                          year={inspectedOffer.year}
                          trackCount={inspectedOffer.tracks.length || inspectedOffer.trackCount}
                          size="lg"
                          peek
                          pulled
                          spinning={Boolean(previewPlayingTrackId)}
                        />

                        <div className="flex-1 min-w-0 space-y-2 text-center sm:text-left">
                          <p className="text-base font-semibold text-[#FCFBF8]">
                            {inspectedOffer.artist}
                          </p>
                          <p className="text-xs text-white/75 font-mono tabular-nums">
                            {[
                              inspectedOffer.genre,
                              inspectedOffer.year,
                              `${inspectedOffer.tracks.length || inspectedOffer.trackCount} tracks`,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                          <p className="text-xs text-white/75">
                            Pressing:{" "}
                            <span className="font-semibold text-[#FCFBF8]">
                              {inspectedOffer.pressing.editionLabel}
                            </span>
                          </p>
                        </div>
                      </div>

                      {/* Back Cardboard Sleeve Face */}
                      <div className="vinyl-flip-face vinyl-flip-face-back sleeve-cardboard-back rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-3 min-h-[192px]">
                        <div className="flex items-start justify-between gap-3 border-b border-current/15 pb-2">
                          <div className="min-w-0">
                            <p className="font-mono text-[10px] uppercase tracking-[0.14em] opacity-65">
                              Back Jacket · 33⅓ RPM Stereo
                            </p>
                            <h3 className="font-display text-sm font-semibold truncate">
                              {inspectedOffer.title} — {inspectedOffer.artist}
                            </h3>
                          </div>
                          <span className="font-mono text-[10px] px-2 py-0.5 border border-current/25 rounded shrink-0">
                            {inspectedOffer.year || "LP"}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[11px] font-mono tabular-nums max-h-24 overflow-hidden">
                          {(inspectedOffer.tracks.length > 0
                            ? inspectedOffer.tracks.slice(0, 8)
                            : []
                          ).map((t, tIdx) => (
                            <div key={`back-${t.id}`} className="truncate opacity-85">
                              {String(tIdx + 1).padStart(2, "0")}. {t.title}
                            </div>
                          ))}
                          {inspectedOffer.tracks.length === 0 && (
                            <p className="opacity-70 col-span-2">
                              {inspectedOffer.trackCount} tracks · {inspectedOffer.pressing.editionLabel}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-3 pt-2 border-t border-current/15 text-[10px] font-mono opacity-65">
                          <span className="truncate">AIRROOM PRESSINGS · {inspectedOffer.pressing.editionLabel}</span>
                          {/* Barcode Imprint */}
                          <span aria-hidden="true" className="inline-flex items-stretch gap-[1.5px] h-4 shrink-0">
                            <span className="w-[1px] bg-current" />
                            <span className="w-[2px] bg-current" />
                            <span className="w-[1px] bg-current" />
                            <span className="w-[1.5px] bg-current" />
                            <span className="w-[2px] bg-current" />
                            <span className="w-[1px] bg-current" />
                            <span className="w-[2px] bg-current" />
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Verified Vinyl Pressings Selector */}
                <div className="rounded-2xl liquid-glass-subtle p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-[var(--ps-ink)]">
                      Verified Vinyl Pressings
                    </h3>
                    <span className="text-[11px] font-mono tabular-nums text-[var(--ps-muted)]">
                      {isLoadingInspectedDetails
                        ? "Checking vaults…"
                        : `${inspectedVariants.length} ${inspectedVariants.length === 1 ? "edition" : "editions"}`}
                    </span>
                  </div>

                  {isLoadingInspectedDetails ? (
                    <p className="text-[11px] text-[var(--ps-muted)]">
                      Checking Discogs, Bad World, Blood Records &amp; MusicBrainz pressings…
                    </p>
                  ) : (
                    <>
                      <div className="flex flex-wrap gap-1.5">
                        {inspectedVariants.map((variant) => {
                          const isSelected =
                            inspectedOffer.pressing.editionLabel.toLowerCase() ===
                              variant.label.toLowerCase() &&
                            inspectedOffer.pressing.pressingType === variant.pressingType;
                          const sourceLabel =
                            variant.vaultTag ||
                            (variant.source === "standard"
                              ? "Standard"
                              : variant.source === "web-search"
                                ? "Verified"
                                : variant.source);
                          return (
                            <button
                              key={variant.id}
                              type="button"
                              onClick={() => {
                                vinylSfx.playSoftSwitch();
                                const nextSpec = pressingVariantToSpec(variant);
                                setInspectedOffer((prev) =>
                                  prev ? { ...prev, pressing: nextSpec } : null,
                                );
                              }}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs border transition-colors ${
                                isSelected
                                  ? "border-[var(--ps-accent)] bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] font-semibold"
                                  : "border-[var(--ps-border)] liquid-glass-control text-[var(--ps-ink)] hover:border-[var(--ps-accent)]/60"
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className="w-3 h-3 rounded-full border border-white/75 shrink-0"
                                style={{
                                  background:
                                    variant.pressingType === "liquid"
                                      ? `radial-gradient(circle, #fff 0%, ${variant.secondaryHex || "#38BDF8"} 85%)`
                                      : variant.primaryHex || "#16121F",
                                }}
                              />
                              <span className="truncate max-w-[220px]">{variant.label}</span>
                              {sourceLabel && (
                                <span className="text-[10px] opacity-75 whitespace-nowrap">
                                  · {sourceLabel}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                      {inspectedVariants.length === 1 &&
                        inspectedVariants[0].source === "standard" && (
                          <p className="text-[11px] text-[var(--ps-muted)]">
                            Standard 180g black pressing
                          </p>
                        )}
                      {(() => {
                        const selectedTier = classifyPressingTier(inspectedOffer.pressing);
                        const selectedTierMeta = PRESSING_TIER_META[selectedTier];
                        return (
                          <p className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                            {selectedTierMeta.label} &amp; all verified Discogs pressings spin free in the Booth.
                          </p>
                        );
                      })()}
                    </>
                  )}
                </div>

                {/* Tracklist Preview */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-[var(--ps-ink)]">
                      Album Tracklist
                    </h3>
                    <span className="text-[11px] font-mono tabular-nums text-[var(--ps-muted)]">
                      {inspectedOffer.tracks.length || inspectedOffer.trackCount} tracks
                    </span>
                  </div>

                  {isLoadingInspectedDetails ? (
                    <div className="py-8 text-center text-xs text-[var(--ps-muted)]">
                      Loading album sleeve &amp; tracklist…
                    </div>
                  ) : inspectedOffer.tracks.length === 0 ? (
                    <div className="py-6 text-center space-y-2.5">
                      <p className="text-xs text-[var(--ps-muted)]">
                        {inspectedError || "Tracklist unavailable right now."}
                      </p>
                      <button
                        type="button"
                        onClick={() => void handleInspectOffer(inspectedOffer)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-ink)]"
                      >
                        <RefreshCw className="w-3 h-3" aria-hidden="true" />
                        <span>Retry loading tracks</span>
                      </button>
                    </div>
                  ) : (
                    <ul className="divide-y divide-[var(--ps-border)] rounded-2xl liquid-glass-subtle px-3.5 py-1.5 max-h-60 overflow-y-auto studio-scroll">
                      {inspectedOffer.tracks.map((track, idx) => {
                        const isPlayingThis = previewPlayingTrackId === track.id;
                        const trackOwned =
                          inspectedOwned ||
                          Boolean(
                            inspectedDiscount?.matchedAlbum &&
                              isTrackOwnedInAlbum(inspectedDiscount.matchedAlbum, track),
                          );
                        const buyingTrack = isPurchasingTrackId === track.id;
                        const canAffordTrack = profile.coins >= SINGLE_TRACK_PRICE;
                        return (
                          <li
                            key={track.id}
                            className="py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="w-5 text-[11px] font-mono tabular-nums text-[var(--ps-muted)] shrink-0">
                                {String(idx + 1).padStart(2, "0")}
                              </span>
                              <span className="truncate font-medium text-[var(--ps-ink)]">
                                {track.title}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {track.preview && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleTrackPreview(track.id, track.preview)
                                  }
                                  aria-label={
                                    isPlayingThis
                                      ? `Stop preview for ${track.title}`
                                      : `Play 30s preview for ${track.title}`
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

                              {trackOwned ? (
                                <span className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                                  <Check className="w-3 h-3" aria-hidden="true" />
                                  <span>Owned</span>
                                </span>
                              ) : inspectedWildcardBlocked ? (
                                <span className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[var(--ps-muted)] whitespace-nowrap">
                                  <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                                  <span>Locked</span>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isFocusLocked || !canAffordTrack || buyingTrack}
                                  onClick={() => void onPurchaseSingleTrack(inspectedOffer, track)}
                                  className="px-2.5 py-1 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-[11px] font-semibold font-mono tabular-nums disabled:opacity-40 whitespace-nowrap transition-colors"
                                >
                                  {buyingTrack ? "…" : `Buy · ${SINGLE_TRACK_PRICE}c`}
                                </button>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>

              {inspectedWildcardBlocked && lockedWildcard && (
                <div className="mx-6 mb-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-[var(--ps-ink)] flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                    <span>
                      Your own album choice is locked to &ldquo;{lockedWildcard.title}&rdquo; until midnight.
                    </span>
                  </span>
                  {lockedWildcardOffer && (
                    <button
                      type="button"
                      onClick={() => void handleInspectOffer(lockedWildcardOffer)}
                      className="px-3 py-1 rounded-full liquid-glass-control text-xs font-semibold whitespace-nowrap"
                    >
                      Open &ldquo;{lockedWildcard.title}&rdquo;
                    </button>
                  )}
                </div>
              )}

              {shopError && (
                <div
                  role="alert"
                  className="mx-6 mb-2 rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-2 text-xs text-[var(--ps-ink)]"
                >
                  {shopError}
                </div>
              )}

              <div className="px-6 py-4 border-t border-[var(--ps-border)] flex flex-wrap items-center justify-between gap-3">
                {(() => {
                  const modalTrackTotal =
                    inspectedOffer.tracks.length || inspectedOffer.trackCount || 1;
                  const isSingleRelease = modalTrackTotal === 1;
                  const isEpRelease = modalTrackTotal >= 2 && modalTrackTotal <= 3;
                  const releaseNoun = isSingleRelease
                    ? "Single"
                    : isEpRelease
                      ? "EP"
                      : "Full Album";
                  return (
                    <>
                      <div className="text-xs font-mono tabular-nums">
                        {inspectedDiscount?.hasOwnedTracks && !inspectedOwned ? (
                          <div className="space-y-0.5">
                            <div>
                              <span className="text-[var(--ps-muted)]">Completion: </span>
                              <span className="line-through text-[var(--ps-muted)] mr-1.5">
                                {inspectedDiscount.basePrice}c
                              </span>
                              <span className="font-semibold text-amber-700 dark:text-amber-300">
                                {inspectedEffectivePrice} coins
                              </span>
                            </div>
                            <p className="text-[11px] font-sans text-[var(--ps-muted)]">
                              {inspectedDiscount.ownedTrackCount}/{inspectedDiscount.totalTrackCount} tracks owned
                            </p>
                          </div>
                        ) : (
                          <div>
                            <span className="text-[var(--ps-muted)]">
                              {isSingleRelease
                                ? "Single: "
                                : isEpRelease
                                  ? "EP: "
                                  : "Full album: "}
                            </span>
                            <span className="font-semibold text-[var(--ps-ink)]">
                              {inspectedEffectivePrice} coins
                            </span>
                          </div>
                        )}
                      </div>

                      {inspectedOwned ? (
                        <button
                          type="button"
                          onClick={() => {
                            setInspectedOffer(null);
                            onOpenShelf();
                          }}
                          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold whitespace-nowrap"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{releaseNoun} on Shelf · View</span>
                        </button>
                      ) : inspectedWildcardBlocked ? (
                        <span className="text-xs font-medium text-[var(--ps-muted)]">
                          Today&apos;s wildcard pick locked · Resets in {countdown}
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={
                            isFocusLocked ||
                            !inspectedCanAfford ||
                            isLoadingInspectedDetails ||
                            (inspectedOffer.tracks.length === 0 && Boolean(inspectedError)) ||
                            isPurchasingAlbumId === inspectedOffer.offerId
                          }
                          onClick={() => void handleCollectFromModal()}
                          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap transition-colors"
                        >
                          <Coins className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {isPurchasingAlbumId === inspectedOffer.offerId
                              ? `Buying ${releaseNoun}…`
                              : inspectedCanAfford
                                ? inspectedDiscount?.hasOwnedTracks
                                  ? `Complete ${releaseNoun} · ${inspectedEffectivePrice} coins`
                                  : `Buy ${releaseNoun} · ${inspectedEffectivePrice} coins`
                                : `Need ${inspectedEffectivePrice - profile.coins} more coins`}
                          </span>
                        </button>
                      )}
                    </>
                  );
                })()}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  );
}
