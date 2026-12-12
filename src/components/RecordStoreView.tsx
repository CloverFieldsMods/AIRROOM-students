import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Clock,
  Coins,
  Disc3,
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
  searchRecordStoreArtistsSmart,
} from "../lib/apiClient";
import {
  SINGLE_TRACK_PRICE,
  calculateAlbumDiscount,
  formatCountdownToMidnight,
  getLocalDateKey,
  isTrackOwnedInAlbum,
} from "../lib/recordStore";
import { vinylSfx } from "../lib/sfx";
import type {
  CollectedAlbum,
  RecordStoreArtistResult,
  RecordStoreOffer,
  ShopItem,
  ShopItemId,
  StudentProfile,
  StudioSettings,
  StudySessionRecord,
  Track,
} from "../types";
import CoinShopView from "./CoinShopView";
import VinylSleeveVisual from "./VinylSleeveVisual";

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
  shopError: string | null;
  prefersReducedMotion: boolean;
  onRefreshDaily: () => void;
  onPurchaseAlbum: (offer: RecordStoreOffer) => Promise<boolean>;
  onPurchaseSingleTrack: (offer: RecordStoreOffer, track: Track) => Promise<boolean>;
  onPurchaseCosmetic: (item: ShopItem) => void;
  onEquipCosmetic: (item: ShopItem) => void;
  onOpenShelf: () => void;
  onOpenBooth: () => void;
  onSignIn: () => void;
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
  shopError,
  prefersReducedMotion,
  onRefreshDaily,
  onPurchaseAlbum,
  onPurchaseSingleTrack,
  onPurchaseCosmetic,
  onEquipCosmetic,
  onOpenShelf,
  onOpenBooth,
  onSignIn,
}: RecordStoreViewProps) {
  const [storeTab, setStoreTab] = useState<"records" | "cosmetics">("records");
  const [countdown, setCountdown] = useState(() => formatCountdownToMidnight());
  const [wildcardQuery, setWildcardQuery] = useState("");
  const [wildcardArtists, setWildcardArtists] = useState<
    RecordStoreArtistResult[]
  >([]);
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
  const [previewPlayingTrackId, setPreviewPlayingTrackId] = useState<
    string | null
  >(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const todayKey = getLocalDateKey();
  const wildcardUsedToday =
    profile.dailyStoreState?.wildcardUsedDate === todayKey;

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
    setSelectedWildcardArtist(null);
    setSelectedArtistAlbums([]);
    setIsSearchingWildcard(true);
    setHasSearchedWildcard(true);
    try {
      const artists = await searchRecordStoreArtistsSmart(q, 8);
      setWildcardArtists(artists);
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
    setIsLoadingArtistAlbums(true);
    try {
      const albums = await fetchRecordStoreArtistAlbumsSmart({
        artistId: artist.artistId,
        artistName: artist.name,
        limit: 24,
      });
      setSelectedArtistAlbums(albums);
    } finally {
      setIsLoadingArtistAlbums(false);
    }
  };

  const handleInspectOffer = async (offer: RecordStoreOffer) => {
    vinylSfx.playSoftSwitch();
    setInspectedOffer(offer);
    if (offer.tracks.length === 0) {
      setIsLoadingInspectedDetails(true);
      try {
        const fullOffer = await fetchAlbumEditionSmart({
          collectionId: offer.collectionId,
          title: offer.title,
          artist: offer.artist,
          isWildcard: Boolean(offer.isWildcardSlot),
          enrichYoutube: false,
        });
        setInspectedOffer({
          ...fullOffer,
          offerId: offer.offerId,
          rationale: offer.rationale || fullOffer.rationale,
          isWildcardSlot: offer.isWildcardSlot,
        });
      } catch {
        // Keep partial offer open with notice if lookup fails
      } finally {
        setIsLoadingInspectedDetails(false);
      }
    }
  };

  const handleCollectFromModal = async () => {
    if (!inspectedOffer || isFocusLocked) return;
    let readyOffer = inspectedOffer;
    if (readyOffer.tracks.length === 0) {
      setIsLoadingInspectedDetails(true);
      try {
        const full = await fetchAlbumEditionSmart({
          collectionId: readyOffer.collectionId,
          title: readyOffer.title,
          artist: readyOffer.artist,
          isWildcard: Boolean(readyOffer.isWildcardSlot),
          enrichYoutube: false,
        });
        readyOffer = {
          ...full,
          offerId: readyOffer.offerId,
          isWildcardSlot: readyOffer.isWildcardSlot,
        };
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

  const inspectedDiscount = inspectedOffer
    ? calculateAlbumDiscount(inspectedOffer, collectedAlbums)
    : null;
  const inspectedOwned = Boolean(inspectedDiscount?.isOwnedFull);
  const inspectedWildcardBlocked = Boolean(
    inspectedOffer?.isWildcardSlot && wildcardUsedToday && !inspectedOwned,
  );
  const inspectedEffectivePrice = inspectedDiscount?.finalPrice ?? inspectedOffer?.price ?? 0;
  const inspectedCanAfford = inspectedOffer
    ? profile.coins >= inspectedEffectivePrice
    : false;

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
            1 free playlist (max 50 tracks) · Completed focus sessions earn 2 coins/min to collect permanent album editions for your Record Shelf.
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

          <div>
            <p className="text-[11px] font-medium text-[var(--ps-muted)]">
              Focus Time
            </p>
            <p className="font-display text-xl font-semibold font-mono tabular-nums text-[var(--ps-ink)]">
              {profile.totalStudyMinutes}m
            </p>
          </div>
        </div>
      </div>

      {/* Mode Switcher: Daily Record Store vs Studio Cosmetics */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Store sections"
          className="inline-flex items-center gap-0.5 p-1 rounded-full obsidian-dock"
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
                ? "inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white text-[#111318] text-xs font-semibold shadow-sm whitespace-nowrap shrink-0"
                : "inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-medium text-white/75 hover:text-white transition-colors whitespace-nowrap shrink-0"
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
                ? "inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white text-[#111318] text-xs font-semibold shadow-sm whitespace-nowrap shrink-0"
                : "inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-medium text-white/75 hover:text-white transition-colors whitespace-nowrap shrink-0"
            }
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Studio Cosmetics</span>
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

      {storeTab === "cosmetics" ? (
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

                          <p className="mt-2 text-xs text-[var(--ps-ink)]/85 line-clamp-2 leading-relaxed">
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
                            className="px-4 py-1.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                          >
                            {busy
                              ? "Collecting…"
                              : canAfford
                                ? `${discount.hasOwnedTracks ? "Complete" : "Collect"} · ${discount.finalPrice}c`
                                : `Need ${discount.finalPrice - profile.coins}c`}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}

            {/* 6th Card: Wildcard Selection ("Your own album choice") */}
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
                    Search an artist outside today&apos;s 5 recommendations, click them to view their albums, and claim one wildcard pressing per 24h cycle.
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
                      placeholder="Search artist name…"
                      aria-label="Search wildcard artist"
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
                ) : wildcardArtists.length > 0 ? (
                  <ul className="divide-y divide-[var(--ps-border)] max-h-56 overflow-y-auto studio-scroll">
                    {wildcardArtists.map((artist) => (
                      <li key={artist.artistId} className="py-2 first:pt-0 last:pb-0">
                        <button
                          type="button"
                          onClick={() => void handleSelectWildcardArtist(artist)}
                          className="w-full flex items-center gap-2.5 text-left rounded-xl p-1.5 hover:bg-[var(--ps-border)]/40 transition-colors group"
                        >
                          <div className="w-10 h-10 rounded-full overflow-hidden bg-[var(--ps-border)] shrink-0 flex items-center justify-center">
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
                ) : hasSearchedWildcard && !isSearchingWildcard ? (
                  <p className="text-xs text-[var(--ps-muted)] py-3 text-center">
                    No matching artists found. Try another artist name.
                  </p>
                ) : (
                  <div className="rounded-2xl liquid-glass-subtle p-3.5 text-xs text-[var(--ps-muted)] leading-relaxed">
                    Try searching <span className="font-medium text-[var(--ps-ink)]">Billie Eilish</span>,{" "}
                    <span className="font-medium text-[var(--ps-ink)]">Laufey</span>, or any favorite artist to browse their albums.
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-[var(--ps-border)] flex items-center justify-between gap-2 text-[11px] text-[var(--ps-muted)]">
                <span>
                  {wildcardUsedToday
                    ? `Today's wildcard claimed · resets in ${countdown}`
                    : "1 wildcard pick available today"}
                </span>
                <span className="font-mono tabular-nums">Free preview</span>
              </div>
            </article>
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
                      Pressing: <span className="font-medium text-[var(--ps-ink)]">{inspectedOffer.pressing.editionLabel}</span>
                    </p>
                    <p className="text-[11px] text-[var(--ps-muted)]">
                      Preview any track free before adding this edition to your shelf.
                    </p>
                  </div>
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
                    <div className="py-6 text-center text-xs text-[var(--ps-muted)]">
                      Tracklist unavailable right now.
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
                        {inspectedDiscount.totalTrackCount} tracks · unlocks all 5 pressings
                      </p>
                    </div>
                  ) : (
                    <div>
                      <span className="text-[var(--ps-muted)]">Full album price: </span>
                      <span className="font-semibold text-[var(--ps-ink)]">
                        {inspectedEffectivePrice} coins
                      </span>
                      <span className="text-[11px] font-sans text-[var(--ps-muted)] ml-1.5">
                        · unlocks all Discogs pressings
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
                    Today&apos;s wildcard pick used · Resets in {countdown}
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={
                      isFocusLocked ||
                      !inspectedCanAfford ||
                      isLoadingInspectedDetails ||
                      isPurchasingAlbumId === inspectedOffer.offerId
                    }
                    onClick={() => void handleCollectFromModal()}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap transition-colors"
                  >
                    <Coins className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {isPurchasingAlbumId === inspectedOffer.offerId
                        ? "Adding to Shelf…"
                        : inspectedCanAfford
                          ? inspectedDiscount?.hasOwnedTracks
                            ? `Complete Album · ${inspectedEffectivePrice} coins`
                            : `Add Album to Shelf · ${inspectedEffectivePrice} coins`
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
