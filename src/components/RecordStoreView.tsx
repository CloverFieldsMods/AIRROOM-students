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
  LogIn,
  Play,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Square,
  User,
  X,
} from "lucide-react";
import {
  fetchAlbumEditionSmart,
  fetchRecordStoreArtistAlbumsSmart,
  searchRecordStoreAlbumsSmart,
  searchRecordStoreArtistsSmart,
} from "../lib/apiClient";
import {
  CLASSIC_BLACK_PRESSING,
  PRESSING_TIER_META,
  PRESSING_TIER_ORDER,
  SINGLE_TRACK_PRICE,
  calculateAlbumDiscount,
  classifyPressingTier,
  findMatchingCollectedAlbum,
  formatCountdownToMidnight,
  getLocalDateKey,
  getNextLockedPressingTier,
  isSameAlbumIdentity,
  isTrackOwnedInAlbum,
  pressingVariantToSpec,
  sortUnlockedPressingTiers,
} from "../lib/recordStore";
import {
  computeEffectiveStreak,
  getUnclaimedMilestoneCount,
  mergeStreakWithSessionHistory,
} from "../lib/studyStreaks";
import { vinylSfx } from "../lib/sfx";
import type {
  AlbumPressingSpec,
  CollectedAlbum,
  PressingVariant,
  RecordStoreArtistResult,
  RecordStoreOffer,
  ShopItem,
  ShopItemId,
  StudentProfile,
  StudioSettings,
  StudySessionRecord,
  Track,
  VinylPressingTier,
} from "../types";
import CoinShopView from "./CoinShopView";
import StreakMilestonesView from "./StreakMilestonesView";
import VinylSleeveVisual from "./VinylSleeveVisual";

export type RecordStoreTab = "records" | "cosmetics" | "streaks";

interface RecordStoreViewProps {
  profile: StudentProfile;
  settings: StudioSettings;
  sessions: StudySessionRecord[];
  dailyOffers: RecordStoreOffer[];
  isLoadingDaily: boolean;
  dailyError: string | null;
  collectedAlbums: CollectedAlbum[];
  isSignedIn: boolean;
  isFocusLocked: boolean;
  isPurchasingAlbumId: string | null;
  isPurchasingTrackId: string | null;
  isPurchasingCosmeticId: ShopItemId | null;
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
  onPurchaseCosmetic: (item: ShopItem) => void;
  onEquipCosmetic: (item: ShopItem) => void;
  onClaimMilestone: (milestoneId: string) => Promise<boolean>;
  onOpenShelf: () => void;
  onOpenBooth: () => void;
  onSignIn: () => void;
  onRedeemPromoCode?: (
    code: string,
  ) => Promise<{ ok: boolean; coinsAdded?: number; message: string }>;
}

export default function RecordStoreView({
  profile,
  settings,
  sessions,
  dailyOffers,
  isLoadingDaily,
  dailyError,
  collectedAlbums,
  isSignedIn,
  isFocusLocked,
  isPurchasingAlbumId,
  isPurchasingTrackId,
  isPurchasingCosmeticId,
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
  onPurchaseCosmetic,
  onEquipCosmetic,
  onClaimMilestone,
  onOpenShelf,
  onOpenBooth,
  onSignIn,
  onRedeemPromoCode,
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
  const [promoBanner, setPromoBanner] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [wildcardArtists, setWildcardArtists] = useState<
    RecordStoreArtistResult[]
  >([]);
  const [wildcardAlbums, setWildcardAlbums] = useState<RecordStoreOffer[]>([]);
  const [wildcardError, setWildcardError] = useState<string | null>(null);
  const [selectedWildcardArtist, setSelectedWildcardArtist] =
    useState<RecordStoreArtistResult | null>(null);
  const [selectedArtistAlbums, setSelectedArtistAlbums] = useState<
    RecordStoreOffer[]
  >([]);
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
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const todayKey = getLocalDateKey();
  const wildcardUsedToday =
    profile.dailyStoreState?.wildcardUsedDate === todayKey;
  const lockedWildcard =
    profile.dailyStoreState?.dateKey === todayKey &&
    profile.dailyStoreState?.wildcardUsedDate === todayKey
      ? profile.dailyStoreState.lockedWildcard ?? null
      : null;

  useEffect(() => {
    if (wildcardUsedToday) {
      setWildcardQuery("");
      setWildcardArtists([]);
      setWildcardAlbums([]);
      setSelectedWildcardArtist(null);
      setSelectedArtistAlbums([]);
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
    if (q === "DBti-3530" && onRedeemPromoCode) {
      setWildcardQuery("");
      setIsSearchingWildcard(true);
      try {
        const result = await onRedeemPromoCode(q);
        setPromoBanner({ ok: result.ok, message: result.message });
      } finally {
        setIsSearchingWildcard(false);
      }
      return;
    }
    setSelectedWildcardArtist(null);
    setSelectedArtistAlbums([]);
    setWildcardArtists([]);
    setWildcardAlbums([]);
    setIsSearchingWildcard(true);
    setHasSearchedWildcard(true);
    try {
      const [artists, albums] = await Promise.all([
        searchRecordStoreArtistsSmart(q, 6),
        searchRecordStoreAlbumsSmart(q, 6),
      ]);
      setWildcardArtists(artists);
      setWildcardAlbums(albums);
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

  const handleSelectWildcardArtist = async (
    artist: RecordStoreArtistResult,
  ) => {
    vinylSfx.playSoftSwitch();
    setSelectedWildcardArtist(artist);
    setSelectedArtistAlbums([]);
    setWildcardError(null);
    setIsLoadingArtistAlbums(true);
    try {
      const albums = await fetchRecordStoreArtistAlbumsSmart({
        artistId: artist.artistId,
        artistName: artist.name,
        limit: 24,
      });
      setSelectedArtistAlbums(albums);
    } catch (err) {
      setWildcardError(
        err instanceof Error
          ? err.message
          : `Could not load albums for ${artist.name}.`,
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

  const tasteTokens = [
    ...profile.tasteProfile.topGenres.slice(0, 3),
    ...profile.tasteProfile.topArtists.slice(0, 2),
  ];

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
        matched && matched.tracks.length >= totalCount && totalCount > 1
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
            Daily selection · Refreshes in{" "}
            <span className="font-mono tabular-nums text-[var(--ps-ink)]">
              {countdown}
            </span>
          </p>
          <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--ps-ink)] leading-[1.1] [text-wrap:balance]">
            AIRROOM Record Store
          </h1>
          <p className="mt-2 text-sm text-[var(--ps-muted)] max-w-2xl">
            Earn 2 study coins per focus minute in the Study Booth, then collect permanent albums, special vinyl pressings, and workspace upgrades.
          </p>
        </div>

        {/* Collection & Balance Summary */}
        <div className="liquid-glass-surface rounded-2xl px-4 py-3 flex items-center gap-4 sm:gap-5 shrink-0">
          <button
            type="button"
            onClick={onOpenShelf}
            className="text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)] rounded-lg"
          >
            <p className="text-[11px] font-medium text-[var(--ps-muted)]">
              Your Collection
            </p>
            <p className="font-display text-xl font-semibold font-mono tabular-nums text-[var(--ps-ink)] group-hover:underline">
              {collectedAlbums.length} / ∞
            </p>
          </button>

          <div className="h-8 w-px bg-[var(--ps-border)]" aria-hidden="true" />

          <div>
            <p className="text-[11px] font-medium text-[var(--ps-muted)]">
              Coin Balance
            </p>
            <p className="font-display text-xl font-semibold font-mono tabular-nums text-[var(--ps-ink)] flex items-center gap-1.5">
              <Coins className="w-4 h-4 text-amber-500" aria-hidden="true" />
              <span>{profile.coins}</span>
            </p>
          </div>

          <div className="h-8 w-px bg-[var(--ps-border)]" aria-hidden="true" />

          <button
            type="button"
            onClick={() => {
              vinylSfx.playSoftSwitch();
              setStoreTab("streaks");
            }}
            className="text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)] rounded-lg"
          >
            <p className="text-[11px] font-medium text-[var(--ps-muted)]">
              Study Streak
            </p>
            <p className="font-display text-xl font-semibold font-mono tabular-nums text-[var(--ps-ink)] flex items-center gap-1 group-hover:underline">
              <Flame className="w-4 h-4 text-amber-500 shrink-0" aria-hidden="true" />
              <span>{streakSummary.activeStreak}d</span>
            </p>
          </button>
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
            aria-selected={storeTab === "cosmetics"}
            onClick={() => {
              vinylSfx.playSoftSwitch();
              setStoreTab("cosmetics");
            }}
            className={
              storeTab === "cosmetics"
                ? "inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white text-[#171920] text-xs font-semibold shadow-sm whitespace-nowrap shrink-0"
                : "inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-medium text-white/80 hover:text-white transition-colors whitespace-nowrap shrink-0"
            }
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Studio Cosmetics</span>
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
      {!isSignedIn && (
        <div className="rounded-2xl liquid-glass-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs sm:text-sm text-[var(--ps-ink)]">
            <span className="font-semibold">Guest Mode active.</span>{" "}
            <span className="text-[var(--ps-muted)]">
              Sign in with Google to save your coin balance, collected albums, and shelf across devices.
            </span>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign in with Google</span>
          </button>
        </div>
      )}

      {isFocusLocked && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-[var(--ps-ink)] flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 font-medium">
            <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
            Study timer is active. Store purchases unlock when your session completes.
          </span>
          <button
            type="button"
            onClick={onOpenBooth}
            className="px-3 py-1 rounded-full liquid-glass-control text-xs font-semibold whitespace-nowrap shrink-0"
          >
            Return to Timer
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
      ) : storeTab === "cosmetics" ? (
        <CoinShopView
          profile={profile}
          settings={settings}
          sessions={sessions}
          isSignedIn={isSignedIn}
          isFocusLocked={isFocusLocked}
          isPurchasingId={isPurchasingCosmeticId}
          shopError={shopError}
          prefersReducedMotion={prefersReducedMotion}
          embedded
          onPurchaseItem={onPurchaseCosmetic}
          onEquipItem={onEquipCosmetic}
          onOpenBooth={onOpenBooth}
          onSignIn={onSignIn}
        />
      ) : (
        <div className="space-y-6">
          {/* Personalization Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold text-[var(--ps-ink)]">
                Today&apos;s recommendations
              </h2>
              <p className="text-xs text-[var(--ps-muted)] mt-0.5 truncate">
                {tasteTokens.length > 0
                  ? `Tuned to your listening: ${tasteTokens.join(" · ")}`
                  : "Play songs in the Study Booth so AIRROOM learns your genres and artists · Missed albums return in future cycles"}
              </p>
            </div>

            <button
              type="button"
              disabled={isLoadingDaily}
              onClick={() => {
                vinylSfx.playSoftSwitch();
                onRefreshDaily();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-ink)] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isLoadingDaily ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>{isLoadingDaily ? "Curating…" : "Refresh Picks"}</span>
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

          {/* 5 Daily Personalized Picks + 6th Wildcard Selection */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {isLoadingDaily && dailyOffers.length === 0
              ? Array.from({ length: 5 }).map((_, idx) => (
                  <div
                    key={`skeleton-${idx}`}
                    className="liquid-glass-surface rounded-[24px] p-5 h-[310px] animate-pulse flex flex-col justify-between"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-32 h-32 rounded-2xl bg-[var(--ps-border)]" />
                      <div className="flex-1 space-y-2">
                        <div className="h-3 w-20 rounded bg-[var(--ps-border)]" />
                        <div className="h-4 w-3/4 rounded bg-[var(--ps-border)]" />
                        <div className="h-3 w-1/2 rounded bg-[var(--ps-border)]" />
                      </div>
                    </div>
                    <div className="h-9 rounded-full bg-[var(--ps-border)]" />
                  </div>
                ))
              : dailyOffers.map((offer, idx) => {
                  const discount = calculateAlbumDiscount(offer, collectedAlbums);
                  const owned = discount.isOwnedFull;
                  const canAfford = profile.coins >= discount.finalPrice;
                  const busy = isPurchasingAlbumId === offer.offerId;

                  return (
                    <article
                      key={offer.offerId}
                      className="liquid-glass-surface rounded-[24px] p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-4">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[var(--ps-muted)]">
                          <span>
                            Album recommendation {String(idx + 1).padStart(2, "0")}
                          </span>
                          <span className="font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                            {discount.hasOwnedTracks && !owned && (
                              <span className="line-through text-[var(--ps-muted)] font-normal">
                                {discount.basePrice}c
                              </span>
                            )}
                            <span>{owned ? "Owned" : `${discount.finalPrice} coins`}</span>
                          </span>
                        </div>

                        <div
                          onClick={() => void handleInspectOffer(offer)}
                          className="flex items-center justify-center py-2 cursor-pointer"
                        >
                          <VinylSleeveVisual
                            art={offer.art}
                            title={offer.title}
                            artist={offer.artist}
                            pressing={offer.pressing}
                            size="md"
                            peek
                          />
                        </div>

                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => void handleInspectOffer(offer)}
                            className="text-left block w-full group focus-visible:outline-none"
                          >
                            <h3 className="font-display text-base font-semibold text-[var(--ps-ink)] truncate group-hover:underline">
                              {offer.title}
                            </h3>
                            <p className="text-xs font-medium text-[var(--ps-muted)] truncate">
                              {offer.artist}
                            </p>
                          </button>

                          <p className="mt-1.5 text-[11px] text-[var(--ps-muted)] font-mono tabular-nums truncate">
                            {[
                              offer.genre,
                              offer.year,
                              `${offer.trackCount} tracks`,
                              discount.hasOwnedTracks && !owned
                                ? `${discount.ownedTrackCount}/${discount.totalTrackCount} owned`
                                : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>

                          <p className="mt-1 text-[11px] text-[var(--ps-muted)] truncate">
                            {offer.pressing.editionLabel}
                            {offer.variants && offer.variants.length > 1
                              ? ` · +${offer.variants.length - 1} real ${offer.variants.length - 1 === 1 ? "edition" : "editions"}`
                              : ""}
                          </p>

                          <p className="mt-1.5 text-xs text-[var(--ps-ink)]/85 line-clamp-2 leading-relaxed">
                            {offer.rationale}
                          </p>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-[var(--ps-border)] flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => void handleInspectOffer(offer)}
                          className="px-3 py-1.5 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-ink)] whitespace-nowrap shrink-0"
                        >
                          Preview &amp; Tracks
                        </button>

                        {owned ? (
                          <button
                            type="button"
                            onClick={onOpenShelf}
                            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold whitespace-nowrap shrink-0"
                          >
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>On Shelf</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isFocusLocked || !canAfford || busy}
                            onClick={() => void onPurchaseAlbum(offer)}
                            className="px-3.5 py-1.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                          >
                            {busy
                              ? "Buying…"
                              : canAfford
                                ? `${discount.hasOwnedTracks ? "Complete Full Album" : "Buy Full Album"} · ${discount.finalPrice}c`
                                : `Need ${discount.finalPrice - profile.coins}c`}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}

            {/* 6th Card: Wildcard Selection ("Your own album choice") */}
            {lockedWildcardOffer && lockedWildcardDiscount ? (
              <article className="liquid-glass-surface rounded-[24px] p-5 flex flex-col justify-between gap-4 border border-[var(--ps-border)]">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[var(--ps-muted)]">
                    <span className="inline-flex items-center gap-1 text-[var(--ps-ink)] font-semibold">
                      <Lock className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                      <span>Your own album choice · Locked</span>
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                      {lockedWildcardDiscount.hasOwnedTracks &&
                        !lockedWildcardDiscount.isOwnedFull && (
                          <span className="line-through text-[var(--ps-muted)] font-normal">
                            {lockedWildcardDiscount.basePrice}c
                          </span>
                        )}
                      <span>
                        {lockedWildcardDiscount.isOwnedFull
                          ? "Owned"
                          : `${lockedWildcardDiscount.finalPrice} coins`}
                      </span>
                    </span>
                  </div>

                  <div
                    onClick={() => void handleInspectOffer(lockedWildcardOffer)}
                    className="flex items-center justify-center py-2 cursor-pointer"
                  >
                    <VinylSleeveVisual
                      art={lockedWildcardOffer.art}
                      title={lockedWildcardOffer.title}
                      artist={lockedWildcardOffer.artist}
                      pressing={lockedWildcardOffer.pressing}
                      size="md"
                      peek
                    />
                  </div>

                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => void handleInspectOffer(lockedWildcardOffer)}
                      className="text-left block w-full group focus-visible:outline-none"
                    >
                      <h3 className="font-display text-base font-semibold text-[var(--ps-ink)] truncate group-hover:underline">
                        {lockedWildcardOffer.title}
                      </h3>
                      <p className="text-xs font-medium text-[var(--ps-muted)] truncate">
                        {lockedWildcardOffer.artist}
                      </p>
                    </button>

                    <p className="mt-1.5 text-[11px] text-[var(--ps-muted)] font-mono tabular-nums truncate">
                      {[
                        lockedWildcardOffer.genre,
                        lockedWildcardOffer.year,
                        `${lockedWildcardDiscount.totalTrackCount} tracks`,
                        lockedWildcardDiscount.hasOwnedTracks &&
                        !lockedWildcardDiscount.isOwnedFull
                          ? `${lockedWildcardDiscount.ownedTrackCount}/${lockedWildcardDiscount.totalTrackCount} owned`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>

                    <p className="mt-1 text-[11px] text-[var(--ps-muted)] truncate">
                      {lockedWildcardOffer.pressing.editionLabel}
                    </p>

                    <p className="mt-1.5 text-xs text-[var(--ps-ink)]/85 leading-relaxed">
                      {lockedWildcardDiscount.isOwnedFull
                        ? "Full edition collected on your shelf · unlocks a new wildcard choice at midnight."
                        : "Locked to today's choice · finish buying remaining tracks or complete the full release before midnight."}
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="pt-3 border-t border-[var(--ps-border)] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => void handleInspectOffer(lockedWildcardOffer)}
                      className="px-3 py-1.5 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-ink)] whitespace-nowrap shrink-0"
                    >
                      Preview &amp; Tracks
                    </button>

                    {lockedWildcardDiscount.isOwnedFull ? (
                      <button
                        type="button"
                        onClick={onOpenShelf}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold whitespace-nowrap shrink-0"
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
                        className="px-3.5 py-1.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                      >
                        {isPurchasingAlbumId === lockedWildcardOffer.offerId
                          ? "Buying…"
                          : profile.coins >= lockedWildcardDiscount.finalPrice
                            ? `${lockedWildcardDiscount.hasOwnedTracks ? "Complete Full Album" : "Buy Full Album"} · ${lockedWildcardDiscount.finalPrice}c`
                            : `Need ${lockedWildcardDiscount.finalPrice - profile.coins}c`}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--ps-muted)]">
                    <span className="font-mono tabular-nums">
                      Resets in {countdown}
                    </span>
                    <span>1 pick / day</span>
                  </div>
                </div>
              </article>
            ) : wildcardUsedToday ? (
              <article className="liquid-glass-surface rounded-[24px] p-5 flex flex-col justify-between gap-4 border border-[var(--ps-border)]">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[var(--ps-muted)]">
                    <span className="inline-flex items-center gap-1 text-[var(--ps-ink)] font-semibold">
                      <Lock className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                      <span>Wildcard selection · Claimed</span>
                    </span>
                    <span className="font-mono tabular-nums">1 pick / day</span>
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[var(--ps-ink)]">
                      Your own album choice
                    </h3>
                    <p className="mt-1.5 text-xs text-[var(--ps-muted)] leading-relaxed">
                      Today&apos;s wildcard pick has already been used. A new pick unlocks at midnight.
                    </p>
                  </div>
                </div>
                <div className="pt-3 border-t border-[var(--ps-border)] flex items-center justify-between gap-2 text-[11px] text-[var(--ps-muted)]">
                  <span className="font-mono tabular-nums">
                    Resets in {countdown}
                  </span>
                  <button
                    type="button"
                    onClick={onOpenShelf}
                    className="font-semibold text-[var(--ps-ink)] hover:underline"
                  >
                    View Shelf
                  </button>
                </div>
              </article>
            ) : (
              <article className="liquid-glass-surface rounded-[24px] p-5 flex flex-col justify-between gap-4 border-2 border-dashed border-[var(--ps-border)]">
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[var(--ps-muted)]">
                    <span className="inline-flex items-center gap-1 text-[var(--ps-ink)] font-semibold">
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                      <span>Wildcard selection</span>
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-300">
                      40–50 coins
                    </span>
                  </div>

                  <div>
                    <h3 className="font-display text-lg font-semibold text-[var(--ps-ink)]">
                      Your own album choice
                    </h3>
                    <p className="mt-1 text-xs text-[var(--ps-muted)] leading-relaxed">
                      Search any album, EP, or single outside today&apos;s 5 recommendations. Purchasing a track or full release locks this slot onto that choice until midnight.
                    </p>
                  </div>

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
                      placeholder="Search artist or album…"
                      aria-label="Search wildcard artist or album"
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
                    {promoBanner.ok && (
                      <Coins className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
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
                            {selectedArtistAlbums.length === 1 ? "" : "s"}
                          </p>
                        )}
                      </div>
                    </div>

                    {isLoadingArtistAlbums ? (
                      <div className="py-8 text-center text-xs text-[var(--ps-muted)]">
                        Loading {selectedWildcardArtist.name} albums…
                      </div>
                    ) : selectedArtistAlbums.length > 0 ? (
                      <ul className="divide-y divide-[var(--ps-border)] max-h-56 overflow-y-auto studio-scroll">
                        {selectedArtistAlbums.map((album) => {
                          const rowDiscount = calculateAlbumDiscount(album, collectedAlbums);
                          const alreadyOwned = rowDiscount.isOwnedFull;
                          return (
                            <li key={album.collectionId} className="py-2 first:pt-0 last:pb-0">
                              <button
                                type="button"
                                onClick={() => void handleInspectOffer(album)}
                                className="w-full flex items-center gap-2.5 text-left rounded-xl p-1.5 hover:bg-[var(--ps-border)]/40 transition-colors"
                              >
                                <div className="w-10 h-10 rounded-lg overflow-hidden bg-[var(--ps-border)] shrink-0">
                                  {album.art ? (
                                    <img
                                      src={album.art}
                                      alt={`${album.title} cover`}
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <Disc3 className="w-5 h-5 m-2.5 text-[var(--ps-muted)]" />
                                  )}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="text-xs font-semibold text-[var(--ps-ink)] truncate">
                                    {album.title}
                                  </p>
                                  <p className="text-[11px] text-[var(--ps-muted)] truncate">
                                    {[
                                      album.year,
                                      `${album.trackCount} tracks`,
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
                        No full albums turned up for {selectedWildcardArtist.name}.
                      </p>
                    )}
                  </div>
                ) : wildcardAlbums.length > 0 || wildcardArtists.length > 0 ? (
                  <div className="space-y-3 max-h-60 overflow-y-auto studio-scroll pr-0.5">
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
                                  <span>Albums</span>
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
                    No matching artists or albums found. Try another search.
                  </p>
                ) : (
                  <div className="rounded-2xl liquid-glass-subtle p-3.5 text-xs text-[var(--ps-muted)] leading-relaxed">
                    Search an artist like <span className="font-medium text-[var(--ps-ink)]">Billie Eilish</span> or an album title like{" "}
                    <span className="font-medium text-[var(--ps-ink)]">Currents</span> to inspect tracks &amp; pressings.
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-[var(--ps-border)] flex items-center justify-between gap-2 text-[11px] text-[var(--ps-muted)]">
                <span>1 wildcard pick available today</span>
                <span className="font-mono tabular-nums">Free preview</span>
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
              <div className="px-6 py-4 border-b border-[var(--ps-border)] flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[var(--ps-muted)]">
                    {inspectedOffer.isWildcardSlot
                      ? "Wildcard Selection · Your Own Choice"
                      : "Daily Record Store Edition"}
                  </p>
                  <h2
                    id="store-album-modal-title"
                    className="font-display text-lg font-semibold text-[var(--ps-ink)] truncate"
                  >
                    {inspectedOffer.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedOffer(null)}
                  aria-label="Close album preview"
                  className="w-8 h-8 rounded-full liquid-glass-control flex items-center justify-center text-[var(--ps-muted)] hover:text-[var(--ps-ink)] shrink-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto studio-scroll space-y-5">
                <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
                  <VinylSleeveVisual
                    art={inspectedOffer.art}
                    title={inspectedOffer.title}
                    artist={inspectedOffer.artist}
                    pressing={inspectedOffer.pressing}
                    size="lg"
                    peek
                    spinning={Boolean(previewPlayingTrackId)}
                  />

                  <div className="flex-1 min-w-0 space-y-2 text-center sm:text-left">
                    <p className="text-base font-semibold text-[var(--ps-ink)]">
                      {inspectedOffer.artist}
                    </p>
                    <p className="text-xs text-[var(--ps-muted)] font-mono tabular-nums">
                      {[
                        inspectedOffer.genre,
                        inspectedOffer.year,
                        `${inspectedOffer.tracks.length || inspectedOffer.trackCount} tracks`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <p className="text-xs text-[var(--ps-ink)]/85 leading-relaxed">
                      {inspectedOffer.rationale}
                    </p>
                    <p className="text-[11px] text-[var(--ps-muted)]">
                      Selected Pressing:{" "}
                      <span className="font-medium text-[var(--ps-ink)]">
                        {inspectedOffer.pressing.editionLabel}
                      </span>
                    </p>
                    <p className="text-[11px] text-[var(--ps-muted)]">
                      Preview any track free before adding this edition to your shelf.
                    </p>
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
                            No special colored or vault pressing verified on Discogs or MusicBrainz — Classic Black 180g standard pressing shown.
                          </p>
                        )}
                      {inspectedDiscount?.matchedAlbum && !inspectedOwned && (() => {
                        const matchedAlbum = inspectedDiscount.matchedAlbum;
                        const unlockedTiers = sortUnlockedPressingTiers(
                          matchedAlbum.unlockedPressingTiers,
                        );
                        const selectedTier = classifyPressingTier(inspectedOffer.pressing);
                        const availableTiers = PRESSING_TIER_ORDER.filter((t) =>
                          inspectedVariants.some((v) => classifyPressingTier(v) === t),
                        );
                        const nextLockedTier = getNextLockedPressingTier(
                          unlockedTiers,
                          availableTiers.length > 0 ? availableTiers : PRESSING_TIER_ORDER,
                        );
                        const selectedTierUnlocked = unlockedTiers.includes(selectedTier);
                        const selectedTierMeta = PRESSING_TIER_META[selectedTier];
                        const isUnlockingThis =
                          isUnlockingPressingId === `${matchedAlbum.id}:${selectedTier}`;

                        if (selectedTierUnlocked) {
                          return (
                            <p className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                              {selectedTierMeta.label} unlocked on your shelf.
                            </p>
                          );
                        }
                        if (selectedTier === nextLockedTier && onUnlockPressingTier) {
                          const canAffordTier = profile.coins >= selectedTierMeta.price;
                          return (
                            <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--ps-border)]">
                              <span className="text-[11px] text-[var(--ps-muted)]">
                                Or unlock {selectedTierMeta.label} now, or complete the full release for all tiers.
                              </span>
                              <button
                                type="button"
                                disabled={isFocusLocked || !canAffordTier || isUnlockingThis}
                                onClick={() =>
                                  void onUnlockPressingTier(
                                    matchedAlbum,
                                    selectedTier,
                                    inspectedOffer.pressing,
                                    availableTiers,
                                  )
                                }
                                className="px-3 py-1 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-[11px] font-semibold font-mono tabular-nums disabled:opacity-40 whitespace-nowrap transition-colors"
                              >
                                {isUnlockingThis
                                  ? "Unlocking…"
                                  : canAffordTier
                                    ? `Unlock ${selectedTierMeta.shortLabel} · ${selectedTierMeta.price}c`
                                    : `Need ${selectedTierMeta.price - profile.coins}c`}
                              </button>
                            </div>
                          );
                        }
                        const tierIdx = availableTiers.indexOf(selectedTier);
                        const prevTier =
                          tierIdx > 0
                            ? availableTiers[tierIdx - 1]
                            : nextLockedTier ?? "black";
                        return (
                          <p className="text-[11px] text-[var(--ps-muted)]">
                            {selectedTierMeta.label} requires {PRESSING_TIER_META[prevTier].shortLabel} first, or complete the full release below.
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
                <div className="text-xs font-mono tabular-nums">
                  {inspectedDiscount?.hasOwnedTracks && !inspectedOwned ? (
                    <div className="space-y-0.5">
                      <div>
                        <span className="text-[var(--ps-muted)]">Completion price: </span>
                        <span className="line-through text-[var(--ps-muted)] mr-1.5">
                          {inspectedDiscount.basePrice}c
                        </span>
                        <span className="font-semibold text-amber-700 dark:text-amber-300">
                          {inspectedEffectivePrice} coins
                        </span>
                      </div>
                      <p className="text-[11px] font-sans text-[var(--ps-muted)]">
                        Discounted because you own {inspectedDiscount.ownedTrackCount} of{" "}
                        {inspectedDiscount.totalTrackCount} tracks · unlocks verified pressings
                      </p>
                    </div>
                  ) : (
                    <div>
                      <span className="text-[var(--ps-muted)]">Full album price: </span>
                      <span className="font-semibold text-[var(--ps-ink)]">
                        {inspectedEffectivePrice} coins
                      </span>
                      <span className="text-[11px] font-sans text-[var(--ps-muted)] ml-1.5">
                        · unlocks verified Discogs pressings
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
                    <span>Full Album on Shelf · View</span>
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
                        ? "Buying Full Album…"
                        : inspectedCanAfford
                          ? inspectedDiscount?.hasOwnedTracks
                            ? `Complete Full Album · ${inspectedEffectivePrice} coins`
                            : `Buy Full Album · ${inspectedEffectivePrice} coins`
                          : `Need ${inspectedEffectivePrice - profile.coins} more coins`}
                    </span>
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  );
}
