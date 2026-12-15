import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Check,
  Disc3,
  ImagePlus,
  Link2,
  ListMusic,
  Music2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { lookupPlaylistSmart, searchSongsSmart } from "../lib/apiClient";
import {
  type CustomVinylDraft,
  DEFAULT_BETA_VINYL_DRAFT,
  VINYL_LAB_FINISHES,
  VINYL_LAB_PATTERNS,
  VINYL_LAB_PIGMENTS,
  VINYL_LAB_SPLATTER_STYLES,
  buildCustomPressingSpec,
  compressPictureDiscImageFile,
  suggestCustomEditionLabel,
} from "../lib/betaCustomVinyl";
import {
  MAX_PLAYLIST_DISC_TRACKS,
  compressPlaylistCoverImageFile,
  dedupeTrackListPreserveOrder,
  extractUniquePlaylistArtwork,
  formatPlaylistTotalDuration,
  inferPlaylistGenre,
  mergeTracksUnique,
  sanitizePlaylistCoverArt,
  trackDedupeKey,
} from "../lib/playlistCustomDisc";
import { sanitizePictureDiscUrl } from "../lib/recordStore";
import { vinylSfx } from "../lib/sfx";
import { resolveVinylAppearance } from "../lib/vinylAppearance";
import type {
  AlbumPressingSpec,
  CollectedAlbum,
  SavedStation,
  Track,
} from "../types";
import VinylDiscSurface from "./VinylDiscSurface";

type StudioTab = "tracks" | "cover" | "pressing";
type TrackSourceSubTab = "links" | "stations" | "search";

const DEFAULT_PLAYLIST_VINYL_DRAFT: CustomVinylDraft = {
  ...DEFAULT_BETA_VINYL_DRAFT,
  patternType: "swirl",
  finish: "translucent",
  primaryHex: "#38BDF8",
  secondaryHex: "#16121F",
  editionLabel: "",
};

const WORKBENCH_PAGE_SIZE = 50;

interface PlaylistDiscCreatorModalProps {
  open: boolean;
  savedStations: SavedStation[];
  isSubmitting: boolean;
  errorMessage: string | null;
  mintedAlbum: CollectedAlbum | null;
  onMintPlaylistDisc: (params: {
    title: string;
    subtitle: string;
    genre?: string;
    art: string | null;
    tracks: Track[];
    pressing: AlbumPressingSpec;
  }) => void;
  onSpinInBooth: (album: CollectedAlbum) => void;
  onViewShelf: () => void;
  onClose: () => void;
}

function formatTrackDuration(durationSec?: number): string | null {
  if (
    typeof durationSec !== "number" ||
    !Number.isFinite(durationSec) ||
    durationSec <= 0
  ) {
    return null;
  }
  const rounded = Math.round(durationSec);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export default function PlaylistDiscCreatorModal({
  open,
  savedStations,
  isSubmitting,
  errorMessage,
  mintedAlbum,
  onMintPlaylistDisc,
  onSpinInBooth,
  onViewShelf,
  onClose,
}: PlaylistDiscCreatorModalProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [activeTab, setActiveTab] = useState<StudioTab>("tracks");
  const [sourceSubTab, setSourceSubTab] = useState<TrackSourceSubTab>("links");

  // Playlist identity & tracks
  const [discTitle, setDiscTitle] = useState("My 2026 Study Mix");
  const [discSubtitle, setDiscSubtitle] = useState("Custom Playlist Disc");
  const [customCoverUrl, setCustomCoverUrl] = useState<string | null>(null);
  const [coverUploadError, setCoverUploadError] = useState<string | null>(null);
  const [isCompressingCover, setIsCompressingCover] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [workbenchPage, setWorkbenchPage] = useState(0);

  // Source 1: Links / Text
  const [linksDraft, setLinksDraft] = useState("");
  const [isImportingLinks, setIsImportingLinks] = useState(false);
  const [importFeedback, setImportFeedback] = useState<{
    ok: boolean;
    message: string;
    notice?: string;
  } | null>(null);

  // Source 3: Song Search
  const [songQuery, setSongQuery] = useState("");
  const [songResults, setSongResults] = useState<Track[]>([]);
  const [isSearchingSongs, setIsSearchingSongs] = useState(false);
  const [songSearchError, setSongSearchError] = useState<string | null>(null);

  // Pressing Lab
  const [draft, setDraft] = useState<CustomVinylDraft>(DEFAULT_PLAYLIST_VINYL_DRAFT);
  const [isDiscSpinning, setIsDiscSpinning] = useState(true);
  const [customSplatterHex, setCustomSplatterHex] = useState("#C084FC");
  const [isCompressingPicture, setIsCompressingPicture] = useState(false);
  const [pictureUploadError, setPictureUploadError] = useState<string | null>(null);
  const [localSubmitError, setLocalSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setActiveTab("tracks");
    setSourceSubTab("links");
    setDiscTitle("My 2026 Study Mix");
    setDiscSubtitle("Custom Playlist Disc");
    setCustomCoverUrl(null);
    setCoverUploadError(null);
    setIsCompressingCover(false);
    setCoverFailed(false);
    setTracks([]);
    setWorkbenchPage(0);
    setLinksDraft("");
    setIsImportingLinks(false);
    setImportFeedback(null);
    setSongQuery("");
    setSongResults([]);
    setIsSearchingSongs(false);
    setSongSearchError(null);
    setDraft(DEFAULT_PLAYLIST_VINYL_DRAFT);
    setIsCompressingPicture(false);
    setPictureUploadError(null);
    setLocalSubmitError(null);
    setIsDiscSpinning(!prefersReducedMotion);
  }, [open, prefersReducedMotion]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, isSubmitting, onClose]);

  const totalPages = Math.max(1, Math.ceil(tracks.length / WORKBENCH_PAGE_SIZE));
  useEffect(() => {
    if (workbenchPage >= totalPages) {
      setWorkbenchPage(Math.max(0, totalPages - 1));
    }
  }, [workbenchPage, totalPages]);

  const uniqueArtworks = useMemo(
    () => extractUniquePlaylistArtwork(tracks, 24),
    [tracks],
  );

  const resolvedCoverArt = useMemo(() => {
    return (
      sanitizePlaylistCoverArt(customCoverUrl) ??
      uniqueArtworks[0]?.url ??
      null
    );
  }, [customCoverUrl, uniqueArtworks]);

  const mirrorablePictureCoverUrl = useMemo(
    () => sanitizePictureDiscUrl(resolvedCoverArt),
    [resolvedCoverArt],
  );

  const inferredGenre = useMemo(() => inferPlaylistGenre(tracks), [tracks]);
  const totalDurationLabel = useMemo(
    () => formatPlaylistTotalDuration(tracks),
    [tracks],
  );

  const activePressingSpec = useMemo(
    () =>
      mintedAlbum
        ? mintedAlbum.pressing
        : buildCustomPressingSpec(draft),
    [mintedAlbum, draft],
  );

  const previewAppearance = useMemo(
    () =>
      resolveVinylAppearance(
        "auto",
        {
          vinylColorHex: activePressingSpec.primaryHex,
          vinylSecondaryHex: activePressingSpec.secondaryHex,
          colors: activePressingSpec.colors ?? null,
          patternType: activePressingSpec.patternType ?? null,
          finish: activePressingSpec.finish ?? null,
          splatterColors: activePressingSpec.splatterColors ?? null,
          splatterStyle: activePressingSpec.splatterStyle ?? null,
          isTranslucent: activePressingSpec.isTranslucent,
          vinylColorLabel: activePressingSpec.editionLabel,
          pressingType: activePressingSpec.pressingType,
          pressingFormat: 'Custom 12" Playlist LP',
          pictureDiscUrl: activePressingSpec.pictureDiscUrl ?? null,
        },
        {
          eqMid: activePressingSpec.primaryHex,
          progressFrom: activePressingSpec.primaryHex,
          accent: activePressingSpec.primaryHex,
        },
      ),
    [activePressingSpec],
  );

  const showSlipmatUnderDisc =
    previewAppearance.isTranslucent ||
    previewAppearance.finish === "smoke" ||
    previewAppearance.finish === "clear";

  const selectedPatternMeta = useMemo(
    () => VINYL_LAB_PATTERNS.find((p) => p.id === draft.patternType),
    [draft.patternType],
  );

  const suggestedName = useMemo(() => suggestCustomEditionLabel(draft), [draft]);

  const existingTrackKeySet = useMemo(() => {
    const set = new Set<string>();
    for (const tr of tracks) {
      set.add(trackDedupeKey(tr));
    }
    return set;
  }, [tracks]);

  const appendTracks = (
    incoming: readonly Track[],
    contextLabel: string,
    extraNotice?: string,
  ) => {
    const result = mergeTracksUnique(tracks, incoming, MAX_PLAYLIST_DISC_TRACKS);
    setTracks(result.tracks);
    setLocalSubmitError(null);
    setCoverFailed(false);

    const parts: string[] = [];
    if (result.addedCount > 0) {
      parts.push(
        `Added ${result.addedCount} ${result.addedCount === 1 ? "track" : "tracks"} from ${contextLabel}`,
      );
    } else {
      parts.push(`No new tracks added from ${contextLabel}`);
    }
    if (result.skippedDuplicates > 0) {
      parts.push(`${result.skippedDuplicates} duplicate${result.skippedDuplicates === 1 ? "" : "s"} skipped`);
    }
    if (result.truncatedByCap > 0) {
      parts.push(`${result.truncatedByCap} omitted (1,000-track cap reached)`);
    }

    setImportFeedback({
      ok: result.addedCount > 0 || result.skippedDuplicates > 0,
      message: parts.join(" · "),
      notice: extraNotice,
    });
  };

  const handleImportLinksOrText = async () => {
    const trimmed = linksDraft.trim();
    if (!trimmed || isImportingLinks) return;
    if (tracks.length >= MAX_PLAYLIST_DISC_TRACKS) {
      setImportFeedback({
        ok: false,
        message: `Playlist disc has reached the ${MAX_PLAYLIST_DISC_TRACKS}-track limit.`,
      });
      return;
    }

    vinylSfx.playSoftSwitch();
    setIsImportingLinks(true);
    setImportFeedback(null);
    setLocalSubmitError(null);

    try {
      const remainingSlots = Math.max(1, MAX_PLAYLIST_DISC_TRACKS - tracks.length);
      const res = await lookupPlaylistSmart(trimmed, { maxTracks: remainingSlots });
      if (!res.tracks || res.tracks.length === 0) {
        setImportFeedback({
          ok: false,
          message:
            res.sourceNote ||
            "No tracks found. Try a public Spotify/Apple link or paste 'Artist - Title' lines.",
        });
        return;
      }

      if (
        res.name &&
        discTitle.trim() === "My 2026 Study Mix" &&
        res.name.trim()
      ) {
        setDiscTitle(res.name.trim().slice(0, 160));
      }

      appendTracks(
        res.tracks,
        res.name?.trim() || "import",
        res.partialNotice || res.sourceNote,
      );
      setLinksDraft("");
    } catch (err) {
      setImportFeedback({
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : "Could not import tracks from that link or text.",
      });
    } finally {
      setIsImportingLinks(false);
    }
  };

  const handleSearchSongs = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = songQuery.trim();
    if (!q || isSearchingSongs) return;
    vinylSfx.playSoftSwitch();
    setIsSearchingSongs(true);
    setSongSearchError(null);
    try {
      const results = await searchSongsSmart(q, 12);
      setSongResults(results);
      if (results.length === 0) {
        setSongSearchError(`No tracks matched "${q}".`);
      }
    } catch (err) {
      setSongSearchError(
        err instanceof Error ? err.message : "Song search failed. Try again.",
      );
    } finally {
      setIsSearchingSongs(false);
    }
  };

  const handleMoveTrack = (globalIdx: number, direction: -1 | 1) => {
    const targetIdx = globalIdx + direction;
    if (targetIdx < 0 || targetIdx >= tracks.length) return;
    vinylSfx.playSoftSwitch();
    setTracks((prev) => {
      const next = [...prev];
      const [item] = next.splice(globalIdx, 1);
      if (!item) return prev;
      next.splice(targetIdx, 0, item);
      return next;
    });
  };

  const handleRemoveTrack = (globalIdx: number) => {
    vinylSfx.playSoftSwitch();
    setTracks((prev) => prev.filter((_, idx) => idx !== globalIdx));
  };

  const handleDedupeTracks = () => {
    vinylSfx.playSoftSwitch();
    const res = dedupeTrackListPreserveOrder(tracks, MAX_PLAYLIST_DISC_TRACKS);
    setTracks(res.tracks);
    setImportFeedback({
      ok: true,
      message:
        res.removedCount > 0
          ? `Removed ${res.removedCount} duplicate ${res.removedCount === 1 ? "track" : "tracks"}.`
          : "No duplicate tracks in your mix.",
    });
  };

  const handleClearAllTracks = () => {
    vinylSfx.playSoftSwitch();
    setTracks([]);
    setWorkbenchPage(0);
    setImportFeedback(null);
  };

  const handleCoverUploadFile = async (file: File | null | undefined) => {
    if (!file) return;
    setCoverUploadError(null);
    setIsCompressingCover(true);
    try {
      const dataUrl = await compressPlaylistCoverImageFile(file);
      vinylSfx.playSoftSwitch();
      setCustomCoverUrl(dataUrl);
      setCoverFailed(false);
    } catch (err) {
      setCoverUploadError(
        err instanceof Error
          ? err.message
          : "Could not process the selected cover photo.",
      );
    } finally {
      setIsCompressingCover(false);
    }
  };

  const handlePictureDiscFile = async (file: File | null | undefined) => {
    if (!file) return;
    setPictureUploadError(null);
    setIsCompressingPicture(true);
    try {
      const dataUrl = await compressPictureDiscImageFile(file);
      vinylSfx.playSoftSwitch();
      setDraft((prev) => ({
        ...prev,
        patternType: "picture-disc",
        pictureDiscUrl: dataUrl,
      }));
    } catch (err) {
      setPictureUploadError(
        err instanceof Error
          ? err.message
          : "Could not process the selected picture disc image.",
      );
    } finally {
      setIsCompressingPicture(false);
    }
  };

  const handleToggleSplatterHex = (hex: string) => {
    const upper = hex.toUpperCase();
    vinylSfx.playSoftSwitch();
    setDraft((prev) => {
      const exists = prev.splatterColors.some(
        (c) => c.toUpperCase() === upper,
      );
      if (exists) {
        if (prev.splatterColors.length <= 1) return prev;
        return {
          ...prev,
          splatterColors: prev.splatterColors.filter(
            (c) => c.toUpperCase() !== upper,
          ),
        };
      }
      if (prev.splatterColors.length >= 5) {
        return {
          ...prev,
          splatterColors: [...prev.splatterColors.slice(1), upper],
        };
      }
      return {
        ...prev,
        splatterColors: [...prev.splatterColors, upper],
      };
    });
  };

  const handleSubmitCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || isCompressingCover || isCompressingPicture) return;
    if (tracks.length === 0) {
      setLocalSubmitError("Add at least 1 track before creating your Playlist Disc.");
      setActiveTab("tracks");
      return;
    }
    if (draft.patternType === "picture-disc" && !draft.pictureDiscUrl) {
      setPictureUploadError(
        "Upload a picture or click Use Playlist Cover before pressing your Picture Disc.",
      );
      setActiveTab("pressing");
      return;
    }

    setLocalSubmitError(null);
    vinylSfx.playSoftSwitch();
    onMintPlaylistDisc({
      title: discTitle.trim() || "My 2026 Study Mix",
      subtitle: discSubtitle.trim() || "Custom Playlist Disc",
      genre: inferredGenre,
      art: resolvedCoverArt,
      tracks,
      pressing: buildCustomPressingSpec(draft),
    });
  };

  const pageStart = workbenchPage * WORKBENCH_PAGE_SIZE;
  const visibleTracks = tracks.slice(pageStart, pageStart + WORKBENCH_PAGE_SIZE);

  const displayTitle = mintedAlbum
    ? mintedAlbum.title
    : discTitle.trim() || "My 2026 Study Mix";
  const displaySubtitle = mintedAlbum
    ? mintedAlbum.artist
    : discSubtitle.trim() || "Custom Playlist Disc";
  const displayArt = mintedAlbum ? mintedAlbum.art : resolvedCoverArt;

  const modalContent = (
    <AnimatePresence>
      {open && (
        <motion.div
          key="playlist-disc-creator-backdrop"
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={() => {
            if (!isSubmitting) onClose();
          }}
          className="fixed inset-0 z-[75] flex items-center justify-center p-4 sm:p-6 bg-slate-950/65 backdrop-blur-md overflow-y-auto"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="playlist-disc-modal-title"
            initial={
              prefersReducedMotion
                ? false
                : { opacity: 0, scale: 0.97, y: 12 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReducedMotion
                ? undefined
                : { opacity: 0, scale: 0.97, y: 8 }
            }
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl liquid-glass-surface rounded-[28px] shadow-2xl overflow-hidden flex flex-col max-h-[92vh] text-[var(--ps-ink)]"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-[var(--ps-border)] flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bento-lavender flex items-center justify-center shrink-0">
                  <Disc3 className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold tracking-[0.06em] text-[var(--ps-muted)] truncate">
                    PLAYLIST_2026 Exclusive · 1 Custom Disc Per Account
                  </p>
                  <h2
                    id="playlist-disc-modal-title"
                    className="font-display text-lg sm:text-xl font-semibold tracking-tight truncate"
                  >
                    Custom Playlist Disc Studio
                  </h2>
                </div>
              </div>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                aria-label="Close custom playlist disc studio"
                className="w-9 h-9 rounded-full liquid-glass-control flex items-center justify-center text-[var(--ps-muted)] hover:text-[var(--ps-ink)] disabled:opacity-45 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto studio-scroll p-6">
              {mintedAlbum ? (
                /* Completion Showcase */
                <div className="py-4 max-w-xl mx-auto text-center space-y-6">
                  <div className="rounded-2xl liquid-glass-subtle p-6 flex flex-col items-center gap-5">
                    <div className="relative flex items-center justify-center pr-20 sm:pr-24 py-1">
                      <div
                        aria-hidden="true"
                        className="relative z-0 translate-x-[96px] sm:translate-x-[108px] w-40 h-40 sm:w-44 sm:h-44 rounded-full shadow-2xl overflow-hidden flex items-center justify-center border border-white/40"
                      >
                        {showSlipmatUnderDisc && (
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
                          appearance={previewAppearance}
                          isSpinning={!prefersReducedMotion}
                          className="relative w-full h-full"
                        >
                          {previewAppearance.patternType === "picture-disc" ? (
                            <div className="relative z-10 w-6 h-6 rounded-full bg-white/30 backdrop-blur-xs border border-white/75 flex items-center justify-center shadow-sm">
                              <span className="w-2.5 h-2.5 rounded-full bg-white border border-black/35" />
                            </div>
                          ) : (
                            <div className="relative z-10 w-12 h-12 rounded-full overflow-hidden border border-black/25 bg-[var(--ps-ink)] flex items-center justify-center">
                              {displayArt && !coverFailed ? (
                                <img
                                  src={displayArt}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Disc3 className="w-5 h-5 text-white" aria-hidden="true" />
                              )}
                              <span className="absolute w-2 h-2 rounded-full bg-white border border-black/30" />
                            </div>
                          )}
                        </VinylDiscSurface>
                      </div>

                      <div className="relative z-10 -ml-28 sm:-ml-32 w-40 h-40 sm:w-44 sm:h-44 rounded-xl overflow-hidden shadow-2xl ring-1 ring-black/15 dark:ring-white/20 bg-slate-900">
                        {displayArt && !coverFailed ? (
                          <img
                            src={displayArt}
                            alt={`${mintedAlbum.title} album cover`}
                            referrerPolicy="no-referrer"
                            onError={() => setCoverFailed(true)}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col justify-between p-4 text-left bg-gradient-to-br from-[#DED6C4] via-[#CEC4AF] to-[#B7AC95] text-[#1B1E1B]">
                            <Disc3 className="w-6 h-6 opacity-70 ml-auto" aria-hidden="true" />
                            <div className="min-w-0">
                              <p className="font-display text-sm font-semibold leading-tight line-clamp-2">
                                {mintedAlbum.title}
                              </p>
                              <p className="text-[11px] opacity-75 truncate mt-0.5">
                                {mintedAlbum.artist}
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Custom Playlist Disc Added to Your Shelf</span>
                      </p>
                      <h3 className="font-display text-xl font-semibold text-[var(--ps-ink)]">
                        {mintedAlbum.title}
                      </h3>
                      <p className="text-xs text-[var(--ps-muted)]">
                        {mintedAlbum.artist} · {mintedAlbum.trackCount} Tracks ·{" "}
                        {formatPlaylistTotalDuration(mintedAlbum.tracks)} ·{" "}
                        {mintedAlbum.pressing.editionLabel}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        vinylSfx.playSoftSwitch();
                        onViewShelf();
                      }}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] whitespace-nowrap"
                    >
                      <Disc3 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>View on Shelf</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        vinylSfx.playSoftSwitch();
                        onSpinInBooth(mintedAlbum);
                      }}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold shadow-sm whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                      <span>Spin in Study Booth</span>
                    </button>
                  </div>
                </div>
              ) : (
                /* Two-Column Workbench */
                <form
                  onSubmit={handleSubmitCreate}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
                >
                  {/* Sticky Left Live Showcase */}
                  <div className="lg:col-span-5 lg:sticky lg:top-0 space-y-4">
                    <div className="rounded-2xl liquid-glass-subtle p-5 flex flex-col items-center text-center gap-4">
                      {/* Sleeve + Emerging Disc */}
                      <div className="relative flex items-center justify-center pr-16 sm:pr-20 py-2">
                        <div
                          aria-hidden="true"
                          className="relative z-0 translate-x-[82px] sm:translate-x-[94px] w-36 h-36 sm:w-40 sm:h-40 rounded-full shadow-2xl overflow-hidden flex items-center justify-center border border-white/40"
                        >
                          {showSlipmatUnderDisc && (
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
                            appearance={previewAppearance}
                            isSpinning={isDiscSpinning && !prefersReducedMotion}
                            className="relative w-full h-full"
                          >
                            {previewAppearance.patternType === "picture-disc" ? (
                              <div className="relative z-10 w-6 h-6 rounded-full bg-white/30 backdrop-blur-xs border border-white/75 flex items-center justify-center shadow-sm">
                                <span className="w-2.5 h-2.5 rounded-full bg-white border border-black/35" />
                              </div>
                            ) : (
                              <div className="relative z-10 w-11 h-11 rounded-full overflow-hidden border border-black/25 bg-[var(--ps-ink)] flex items-center justify-center">
                                {displayArt && !coverFailed ? (
                                  <img
                                    src={displayArt}
                                    alt=""
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <Disc3 className="w-4 h-4 text-white" aria-hidden="true" />
                                )}
                                <span className="absolute w-2 h-2 rounded-full bg-white border border-black/30" />
                              </div>
                            )}
                          </VinylDiscSurface>
                        </div>

                        {/* Custom Jacket Cover */}
                        <div className="relative z-10 -ml-24 sm:-ml-28 w-36 h-36 sm:w-40 sm:h-40 rounded-xl overflow-hidden shadow-2xl ring-1 ring-black/15 dark:ring-white/20 bg-slate-900">
                          {displayArt && !coverFailed ? (
                            <img
                              src={displayArt}
                              alt={`${displayTitle} custom cover`}
                              referrerPolicy="no-referrer"
                              onError={() => setCoverFailed(true)}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col justify-between p-3.5 text-left bg-gradient-to-br from-[#DED6C4] via-[#CEC4AF] to-[#B7AC95] text-[#1B1E1B]">
                              <Disc3 className="w-5 h-5 opacity-70 ml-auto" aria-hidden="true" />
                              <div className="min-w-0">
                                <p className="font-display text-xs font-semibold leading-tight line-clamp-2">
                                  {displayTitle}
                                </p>
                                <p className="text-[10px] opacity-75 truncate mt-0.5">
                                  {displaySubtitle}
                                </p>
                              </div>
                            </div>
                          )}
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-y-0 left-0 w-1.5 bg-gradient-to-r from-white/25 to-transparent"
                          />
                        </div>
                      </div>

                      {/* Clean Unboxed Metadata */}
                      <div className="space-y-1 w-full">
                        <p className="text-[11px] font-medium text-[var(--ps-muted)]">
                          Custom Playlist Disc · {inferredGenre} · 2026
                        </p>
                        <h3 className="font-display text-lg font-semibold text-[var(--ps-ink)] leading-snug line-clamp-2">
                          {displayTitle}
                        </h3>
                        <p className="text-xs text-[var(--ps-muted)] truncate">
                          {displaySubtitle} ·{" "}
                          <span className="font-mono tabular-nums">
                            {tracks.length}/{MAX_PLAYLIST_DISC_TRACKS.toLocaleString()} Tracks
                          </span>
                          {tracks.length > 0 ? ` · ${totalDurationLabel}` : ""}
                        </p>
                      </div>

                      <div className="w-full pt-3 border-t border-[var(--ps-border)] flex items-center justify-between gap-2 text-xs">
                        <span className="text-[var(--ps-muted)] truncate">
                          {activePressingSpec.editionLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            vinylSfx.playSoftSwitch();
                            setIsDiscSpinning((s) => !s);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full liquid-glass-control text-[11px] font-medium text-[var(--ps-ink)] whitespace-nowrap shrink-0"
                        >
                          {isDiscSpinning ? (
                            <>
                              <Pause className="w-3 h-3" aria-hidden="true" />
                              <span>Pause</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                              <span>Spin</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Right Three-Tab Workbench */}
                  <div className="lg:col-span-7 space-y-5">
                    {/* Top Tab Bar */}
                    <div
                      role="tablist"
                      aria-label="Playlist Disc Studio steps"
                      className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl liquid-glass-subtle border border-[var(--ps-border)]"
                    >
                      {(
                        [
                          {
                            id: "tracks" as const,
                            label: `1. Tracks (${tracks.length})`,
                          },
                          {
                            id: "cover" as const,
                            label: "2. Cover & Title",
                          },
                          {
                            id: "pressing" as const,
                            label: "3. Pressing Lab",
                          },
                        ] as const
                      ).map((tab) => {
                        const selected = activeTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            onClick={() => {
                              vinylSfx.playSoftSwitch();
                              setActiveTab(tab.id);
                            }}
                            className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap truncate ${
                              selected
                                ? "bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] shadow-xs"
                                : "text-[var(--ps-muted)] hover:text-[var(--ps-ink)]"
                            }`}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* TAB 1: TRACKS */}
                    {activeTab === "tracks" && (
                      <div className="space-y-4">
                        {/* Source Mode Sub-Tabs */}
                        <div className="flex flex-wrap gap-2">
                          {(
                            [
                              { id: "links" as const, label: "Links / Text", icon: Link2 },
                              {
                                id: "stations" as const,
                                label: `Saved Stations (${savedStations.length})`,
                                icon: ListMusic,
                              },
                              { id: "search" as const, label: "Search Songs", icon: Search },
                            ] as const
                          ).map((sub) => {
                            const Icon = sub.icon;
                            const active = sourceSubTab === sub.id;
                            return (
                              <button
                                key={sub.id}
                                type="button"
                                aria-pressed={active}
                                onClick={() => {
                                  vinylSfx.playSoftSwitch();
                                  setSourceSubTab(sub.id);
                                }}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                                  active
                                    ? "bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] border-transparent font-semibold"
                                    : "liquid-glass-subtle border-[var(--ps-border)] text-[var(--ps-ink)]"
                                }`}
                              >
                                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{sub.label}</span>
                              </button>
                            );
                          })}
                        </div>

                        {/* Sub-tab 1A: Links / Text */}
                        {sourceSubTab === "links" && (
                          <div className="rounded-2xl liquid-glass-subtle p-4 space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <label
                                htmlFor="playlist-2026-links-input"
                                className="text-xs font-semibold text-[var(--ps-ink)]"
                              >
                                Paste Playlist Links or Tracklist
                              </label>
                              <span className="text-[11px] font-mono tabular-nums text-[var(--ps-muted)]">
                                {MAX_PLAYLIST_DISC_TRACKS - tracks.length} slots left
                              </span>
                            </div>
                            <textarea
                              id="playlist-2026-links-input"
                              rows={4}
                              value={linksDraft}
                              onChange={(e) => setLinksDraft(e.target.value)}
                              disabled={isImportingLinks}
                              placeholder={
                                "Paste Spotify / Apple Music playlist or album URLs, or type lines:\nArtist - Song Title"
                              }
                              className="w-full rounded-xl liquid-glass-subtle border border-[var(--ps-border)] px-3.5 py-2.5 text-xs text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                            />
                            <div className="flex items-center justify-between gap-3">
                              <p className="text-[11px] text-[var(--ps-muted)]">
                                Deduplicated automatically up to {MAX_PLAYLIST_DISC_TRACKS} tracks.
                              </p>
                              <button
                                type="button"
                                disabled={isImportingLinks || !linksDraft.trim()}
                                onClick={() => void handleImportLinksOrText()}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold shadow-xs disabled:opacity-45 whitespace-nowrap shrink-0"
                              >
                                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>
                                  {isImportingLinks ? "Importing…" : "Import & Append"}
                                </span>
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Sub-tab 1B: Saved Stations */}
                        {sourceSubTab === "stations" && (
                          <div className="rounded-2xl liquid-glass-subtle p-4 space-y-2.5">
                            <p className="text-xs font-semibold text-[var(--ps-ink)]">
                              Pull Tracks from Saved Stations
                            </p>
                            {savedStations.length === 0 ? (
                              <p className="text-xs text-[var(--ps-muted)] py-3">
                                No saved stations found yet — import links or search songs to build your mix.
                              </p>
                            ) : (
                              <ul className="divide-y divide-[var(--ps-border)] max-h-48 overflow-y-auto studio-scroll">
                                {savedStations.map((station) => (
                                  <li
                                    key={station.id}
                                    className="py-2 flex items-center justify-between gap-3"
                                  >
                                    <div className="min-w-0">
                                      <p className="text-xs font-semibold text-[var(--ps-ink)] truncate">
                                        {station.name}
                                      </p>
                                      <p className="text-[11px] text-[var(--ps-muted)] truncate">
                                        {station.tracks.length} tracks · {station.showName}
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      disabled={tracks.length >= MAX_PLAYLIST_DISC_TRACKS}
                                      onClick={() => {
                                        vinylSfx.playSoftSwitch();
                                        appendTracks(station.tracks, station.name);
                                      }}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] disabled:opacity-40 whitespace-nowrap shrink-0"
                                    >
                                      <Plus className="w-3 h-3" aria-hidden="true" />
                                      <span>Add Tracks</span>
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}

                        {/* Sub-tab 1C: Search Songs */}
                        {sourceSubTab === "search" && (
                          <div className="rounded-2xl liquid-glass-subtle p-4 space-y-3">
                            <div className="flex items-center gap-2">
                              <label htmlFor="playlist-2026-song-search" className="sr-only">
                                Search songs to add
                              </label>
                              <input
                                id="playlist-2026-song-search"
                                type="text"
                                value={songQuery}
                                onChange={(e) => setSongQuery(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    void handleSearchSongs(e);
                                  }
                                }}
                                placeholder="Search artist or track title…"
                                className="flex-1 min-w-0 rounded-full liquid-glass-subtle border border-[var(--ps-border)] px-3.5 py-2 text-xs text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                              />
                              <button
                                type="button"
                                disabled={isSearchingSongs || !songQuery.trim()}
                                onClick={(e) => void handleSearchSongs(e)}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold disabled:opacity-45 whitespace-nowrap shrink-0"
                              >
                                <Search className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{isSearchingSongs ? "Searching…" : "Search"}</span>
                              </button>
                            </div>

                            {songSearchError && (
                              <p className="text-[11px] text-[var(--ps-muted)]">
                                {songSearchError}
                              </p>
                            )}

                            {songResults.length > 0 && (
                              <ul className="divide-y divide-[var(--ps-border)] max-h-52 overflow-y-auto studio-scroll">
                                {songResults.map((result) => {
                                  const alreadyAdded = existingTrackKeySet.has(
                                    trackDedupeKey(result),
                                  );
                                  const dur = formatTrackDuration(result.durationSec ?? undefined);
                                  return (
                                    <li
                                      key={result.id}
                                      className="py-2 flex items-center justify-between gap-2.5"
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <div className="w-9 h-9 rounded-lg overflow-hidden bg-black/10 dark:bg-white/10 shrink-0 flex items-center justify-center">
                                          {result.art ? (
                                            <img
                                              src={result.art}
                                              alt=""
                                              referrerPolicy="no-referrer"
                                              className="w-full h-full object-cover"
                                            />
                                          ) : (
                                            <Music2
                                              className="w-4 h-4 text-[var(--ps-muted)]"
                                              aria-hidden="true"
                                            />
                                          )}
                                        </div>
                                        <div className="min-w-0">
                                          <p className="text-xs font-semibold text-[var(--ps-ink)] truncate">
                                            {result.title}
                                          </p>
                                          <p className="text-[11px] text-[var(--ps-muted)] truncate">
                                            {result.artist}
                                            {dur ? ` · ${dur}` : ""}
                                          </p>
                                        </div>
                                      </div>

                                      <button
                                        type="button"
                                        disabled={
                                          alreadyAdded ||
                                          tracks.length >= MAX_PLAYLIST_DISC_TRACKS
                                        }
                                        onClick={() => {
                                          vinylSfx.playSoftSwitch();
                                          appendTracks([result], result.title);
                                        }}
                                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 ${
                                          alreadyAdded
                                            ? "liquid-glass-subtle text-emerald-700 dark:text-emerald-300 opacity-85"
                                            : "liquid-glass-control text-[var(--ps-ink)]"
                                        }`}
                                      >
                                        {alreadyAdded ? (
                                          <>
                                            <Check className="w-3 h-3" aria-hidden="true" />
                                            <span>Added</span>
                                          </>
                                        ) : (
                                          <>
                                            <Plus className="w-3 h-3" aria-hidden="true" />
                                            <span>Add</span>
                                          </>
                                        )}
                                      </button>
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
                          </div>
                        )}

                        {importFeedback && (
                          <div
                            role="status"
                            className={`rounded-xl border px-3.5 py-2 text-xs space-y-0.5 ${
                              importFeedback.ok
                                ? "border-emerald-500/30 bg-emerald-500/10 text-[var(--ps-ink)]"
                                : "border-red-500/30 bg-red-500/10 text-[var(--ps-ink)]"
                            }`}
                          >
                            <p className="font-medium">{importFeedback.message}</p>
                            {importFeedback.notice && (
                              <p className="text-[11px] text-[var(--ps-muted)]">
                                {importFeedback.notice}
                              </p>
                            )}
                          </div>
                        )}

                        {/* Ordered Curated Tracklist Workbench */}
                        <div className="rounded-2xl liquid-glass-subtle p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="text-xs font-semibold text-[var(--ps-ink)]">
                                Curated Tracklist Workbench
                              </p>
                              <p className="text-[11px] text-[var(--ps-muted)] font-mono tabular-nums">
                                {tracks.length}/{MAX_PLAYLIST_DISC_TRACKS.toLocaleString()} tracks ·{" "}
                                {totalDurationLabel}
                              </p>
                            </div>
                            {tracks.length > 0 && (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={handleDedupeTracks}
                                  className="px-2.5 py-1 rounded-full liquid-glass-control text-[11px] font-medium text-[var(--ps-ink)] whitespace-nowrap"
                                >
                                  Dedupe
                                </button>
                                <button
                                  type="button"
                                  onClick={handleClearAllTracks}
                                  className="px-2.5 py-1 rounded-full liquid-glass-control text-[11px] font-medium text-[var(--ps-muted)] hover:text-[#FA2D48] whitespace-nowrap"
                                >
                                  Clear All
                                </button>
                              </div>
                            )}
                          </div>

                          {tracks.length === 0 ? (
                            <p className="text-xs text-[var(--ps-muted)] py-5 text-center">
                              Your playlist disc is empty. Import a link, pull from Saved Stations, or search songs above.
                            </p>
                          ) : (
                            <>
                              <ul className="divide-y divide-[var(--ps-border)] max-h-60 overflow-y-auto studio-scroll pr-1">
                                {visibleTracks.map((tr, idx) => {
                                  const globalIdx = pageStart + idx;
                                  const dur = formatTrackDuration(tr.durationSec ?? undefined);
                                  return (
                                    <li
                                      key={`${tr.id}-${globalIdx}`}
                                      className="py-1.5 flex items-center justify-between gap-2 text-xs"
                                    >
                                      <div className="flex items-center gap-2 min-w-0">
                                        <span className="font-mono tabular-nums text-[11px] text-[var(--ps-muted)] w-7 shrink-0">
                                          {String(globalIdx + 1).padStart(
                                            tracks.length >= 100 ? 3 : 2,
                                            "0",
                                          )}
                                        </span>
                                        <div className="min-w-0">
                                          <p className="font-medium text-[var(--ps-ink)] truncate">
                                            {tr.title}
                                          </p>
                                          <p className="text-[11px] text-[var(--ps-muted)] truncate">
                                            {tr.artist}
                                            {dur ? ` · ${dur}` : ""}
                                          </p>
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-1 shrink-0">
                                        <button
                                          type="button"
                                          disabled={globalIdx === 0}
                                          onClick={() => handleMoveTrack(globalIdx, -1)}
                                          aria-label={`Move ${tr.title} up`}
                                          className="w-7 h-7 rounded-full liquid-glass-control inline-flex items-center justify-center text-[var(--ps-muted)] hover:text-[var(--ps-ink)] disabled:opacity-30"
                                        >
                                          <ArrowUp className="w-3 h-3" aria-hidden="true" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={globalIdx >= tracks.length - 1}
                                          onClick={() => handleMoveTrack(globalIdx, 1)}
                                          aria-label={`Move ${tr.title} down`}
                                          className="w-7 h-7 rounded-full liquid-glass-control inline-flex items-center justify-center text-[var(--ps-muted)] hover:text-[var(--ps-ink)] disabled:opacity-30"
                                        >
                                          <ArrowDown className="w-3 h-3" aria-hidden="true" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveTrack(globalIdx)}
                                          aria-label={`Remove ${tr.title}`}
                                          className="w-7 h-7 rounded-full liquid-glass-control inline-flex items-center justify-center text-[var(--ps-muted)] hover:text-[#FA2D48]"
                                        >
                                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                                        </button>
                                      </div>
                                    </li>
                                  );
                                })}
                              </ul>

                              {totalPages > 1 && (
                                <div className="pt-2 border-t border-[var(--ps-border)] flex items-center justify-between gap-2 text-[11px] text-[var(--ps-muted)]">
                                  <span className="font-mono tabular-nums">
                                    Showing {pageStart + 1}–
                                    {Math.min(
                                      tracks.length,
                                      pageStart + WORKBENCH_PAGE_SIZE,
                                    )}{" "}
                                    of {tracks.length}
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={workbenchPage === 0}
                                      onClick={() =>
                                        setWorkbenchPage((p) => Math.max(0, p - 1))
                                      }
                                      className="px-2.5 py-1 rounded-full liquid-glass-control text-[var(--ps-ink)] disabled:opacity-35"
                                    >
                                      Prev
                                    </button>
                                    <button
                                      type="button"
                                      disabled={workbenchPage >= totalPages - 1}
                                      onClick={() =>
                                        setWorkbenchPage((p) =>
                                          Math.min(totalPages - 1, p + 1),
                                        )
                                      }
                                      className="px-2.5 py-1 rounded-full liquid-glass-control text-[var(--ps-ink)] disabled:opacity-35"
                                    >
                                      Next
                                    </button>
                                  </div>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    )}

                    {/* TAB 2: COVER & TITLE */}
                    {activeTab === "cover" && (
                      <div className="space-y-4">
                        <div className="rounded-2xl liquid-glass-subtle p-4 space-y-3.5">
                          <div className="space-y-1.5">
                            <label
                              htmlFor="playlist-2026-disc-title"
                              className="text-xs font-semibold text-[var(--ps-ink)]"
                            >
                              Disc Title
                            </label>
                            <input
                              id="playlist-2026-disc-title"
                              type="text"
                              maxLength={160}
                              value={discTitle}
                              onChange={(e) => setDiscTitle(e.target.value)}
                              placeholder="My 2026 Study Mix"
                              className="w-full rounded-xl liquid-glass-subtle border border-[var(--ps-border)] px-3.5 py-2.5 text-sm text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label
                              htmlFor="playlist-2026-disc-subtitle"
                              className="text-xs font-semibold text-[var(--ps-ink)]"
                            >
                              Curated By / Subtitle
                            </label>
                            <input
                              id="playlist-2026-disc-subtitle"
                              type="text"
                              maxLength={160}
                              value={discSubtitle}
                              onChange={(e) => setDiscSubtitle(e.target.value)}
                              placeholder="Custom Playlist Disc"
                              className="w-full rounded-xl liquid-glass-subtle border border-[var(--ps-border)] px-3.5 py-2.5 text-sm text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                            />
                          </div>
                        </div>

                        {/* Track Artwork Picker */}
                        <div className="rounded-2xl liquid-glass-subtle p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-[var(--ps-ink)]">
                              Pick Artwork from Your Tracks
                            </p>
                            {customCoverUrl && (
                              <button
                                type="button"
                                onClick={() => {
                                  vinylSfx.playSoftSwitch();
                                  setCustomCoverUrl(null);
                                  setCoverFailed(false);
                                }}
                                className="text-[11px] font-medium text-[var(--ps-muted)] hover:text-[var(--ps-ink)]"
                              >
                                Reset to first track art
                              </button>
                            )}
                          </div>

                          {uniqueArtworks.length === 0 ? (
                            <p className="text-xs text-[var(--ps-muted)]">
                              Add tracks with album art or upload a custom cover photo below.
                            </p>
                          ) : (
                            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                              {uniqueArtworks.map((item) => {
                                const selected = resolvedCoverArt === item.url;
                                return (
                                  <button
                                    key={item.url}
                                    type="button"
                                    title={item.label}
                                    aria-label={`Select cover art from ${item.label}`}
                                    aria-pressed={selected}
                                    onClick={() => {
                                      vinylSfx.playSoftSwitch();
                                      setCustomCoverUrl(item.url);
                                      setCoverFailed(false);
                                    }}
                                    className={`relative aspect-square rounded-xl overflow-hidden border transition-transform ${
                                      selected
                                        ? "ring-2 ring-[var(--ps-accent)] scale-[1.03] border-white"
                                        : "border-[var(--ps-border)] opacity-85 hover:opacity-100"
                                    }`}
                                  >
                                    <img
                                      src={item.url}
                                      alt=""
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover"
                                    />
                                    {selected && (
                                      <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] flex items-center justify-center shadow">
                                        <Check className="w-2.5 h-2.5" aria-hidden="true" />
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Custom Cover Photo Upload */}
                        <div
                          onDragOver={(e) => {
                            e.preventDefault();
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            const dropped = e.dataTransfer.files?.[0];
                            void handleCoverUploadFile(dropped);
                          }}
                          className="rounded-2xl liquid-glass-subtle border border-dashed border-[var(--ps-border)] p-4 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <ImagePlus
                                className="w-4 h-4 text-[var(--ps-ink)] shrink-0"
                                aria-hidden="true"
                              />
                              <p className="text-xs font-semibold text-[var(--ps-ink)]">
                                Upload Custom Cover Photo
                              </p>
                            </div>
                            <span className="text-[11px] text-[var(--ps-muted)]">
                              Auto-cropped &amp; synced to cloud
                            </span>
                          </div>

                          <input
                            id="playlist-2026-cover-upload"
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/*"
                            onChange={(e) => {
                              const selected = e.target.files?.[0];
                              void handleCoverUploadFile(selected);
                              e.target.value = "";
                            }}
                            className="sr-only"
                          />

                          <label
                            htmlFor="playlist-2026-cover-upload"
                            className="flex flex-col items-center justify-center gap-1.5 py-4 px-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer text-center transition-colors"
                          >
                            <Upload
                              className="w-5 h-5 text-[var(--ps-muted)]"
                              aria-hidden="true"
                            />
                            <span className="text-xs font-semibold text-[var(--ps-ink)]">
                              {isCompressingCover
                                ? "Compressing cover photo…"
                                : "Choose or drop a custom jacket photo"}
                            </span>
                            <span className="text-[11px] text-[var(--ps-muted)]">
                              PNG, JPG, or WebP · Compressed safely under 36 KB
                            </span>
                          </label>

                          {coverUploadError && (
                            <p
                              role="alert"
                              className="text-[11px] font-medium text-red-600 dark:text-red-400"
                            >
                              {coverUploadError}
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    {/* TAB 3: PRESSING LAB */}
                    {activeTab === "pressing" && (
                      <div className="space-y-5">
                        {/* Custom Edition Name */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <label
                              htmlFor="playlist-2026-edition-label"
                              className="text-xs font-semibold text-[var(--ps-ink)]"
                            >
                              Custom Pressing Edition Label
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                vinylSfx.playSoftSwitch();
                                setDraft(DEFAULT_PLAYLIST_VINYL_DRAFT);
                                setPictureUploadError(null);
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--ps-muted)] hover:text-[var(--ps-ink)]"
                            >
                              <RotateCcw className="w-3 h-3" aria-hidden="true" />
                              <span>Reset Lab</span>
                            </button>
                          </div>
                          <input
                            id="playlist-2026-edition-label"
                            type="text"
                            maxLength={80}
                            value={draft.editionLabel}
                            onChange={(e) =>
                              setDraft((prev) => ({
                                ...prev,
                                editionLabel: e.target.value,
                              }))
                            }
                            placeholder={suggestedName}
                            className="w-full rounded-xl liquid-glass-subtle border border-[var(--ps-border)] px-3.5 py-2.5 text-sm text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                          />
                        </div>

                        {/* Pressing Pattern Grid */}
                        <div className="space-y-2">
                          <p className="text-xs font-semibold text-[var(--ps-ink)]">
                            Pressing Pattern
                          </p>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {VINYL_LAB_PATTERNS.map((pat) => {
                              const active = draft.patternType === pat.id;
                              return (
                                <button
                                  key={pat.id}
                                  type="button"
                                  aria-pressed={active}
                                  onClick={() => {
                                    vinylSfx.playSoftSwitch();
                                    setPictureUploadError(null);
                                    setDraft((prev) => ({
                                      ...prev,
                                      patternType: pat.id,
                                      finish:
                                        pat.id === "liquid"
                                          ? "clear"
                                          : prev.finish,
                                    }));
                                  }}
                                  className={`px-3 py-2 rounded-xl text-xs font-medium text-left border transition-colors ${
                                    active
                                      ? "bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] border-transparent font-semibold shadow-sm"
                                      : "liquid-glass-subtle border-[var(--ps-border)] text-[var(--ps-ink)] hover:border-[var(--ps-ink)]/30"
                                  }`}
                                >
                                  {pat.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Picture Disc Artwork + Mirror Playlist Cover */}
                        {draft.patternType === "picture-disc" && (
                          <div
                            onDragOver={(e) => {
                              e.preventDefault();
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              const droppedFile = e.dataTransfer.files?.[0];
                              void handlePictureDiscFile(droppedFile);
                            }}
                            className="rounded-2xl liquid-glass-subtle border border-dashed border-[var(--ps-border)] p-4 space-y-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <ImagePlus
                                  className="w-4 h-4 text-[var(--ps-ink)] shrink-0"
                                  aria-hidden="true"
                                />
                                <p className="text-xs font-semibold text-[var(--ps-ink)]">
                                  Picture Disc Artwork
                                </p>
                              </div>

                              <button
                                type="button"
                                disabled={!mirrorablePictureCoverUrl}
                                onClick={() => {
                                  if (!mirrorablePictureCoverUrl) return;
                                  vinylSfx.playSoftSwitch();
                                  setPictureUploadError(null);
                                  setDraft((prev) => ({
                                    ...prev,
                                    patternType: "picture-disc",
                                    pictureDiscUrl: mirrorablePictureCoverUrl,
                                  }));
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full liquid-glass-control text-[11px] font-semibold text-[var(--ps-ink)] disabled:opacity-40 whitespace-nowrap"
                              >
                                <Sparkles className="w-3 h-3" aria-hidden="true" />
                                <span>Use Playlist Cover</span>
                              </button>
                            </div>

                            <input
                              id="playlist-2026-picture-disc-upload"
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/*"
                              onChange={(e) => {
                                const selected = e.target.files?.[0];
                                void handlePictureDiscFile(selected);
                                e.target.value = "";
                              }}
                              className="sr-only"
                            />

                            {draft.pictureDiscUrl ? (
                              <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                  <img
                                    src={draft.pictureDiscUrl}
                                    alt="Picture disc artwork preview"
                                    referrerPolicy="no-referrer"
                                    className="w-12 h-12 rounded-full object-cover border border-[var(--ps-border)] shrink-0 shadow-xs"
                                  />
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-[var(--ps-ink)] truncate">
                                      Picture disc artwork ready
                                    </p>
                                    <p className="text-[11px] text-[var(--ps-muted)] truncate">
                                      {isCompressingPicture
                                        ? "Optimizing image…"
                                        : "Spins live on turntable & shelf"}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <label
                                    htmlFor="playlist-2026-picture-disc-upload"
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] cursor-pointer whitespace-nowrap"
                                  >
                                    <Upload className="w-3 h-3" aria-hidden="true" />
                                    <span>Replace</span>
                                  </label>
                                  <button
                                    type="button"
                                    aria-label="Remove picture disc image"
                                    onClick={() => {
                                      vinylSfx.playSoftSwitch();
                                      setPictureUploadError(null);
                                      setDraft((prev) => ({
                                        ...prev,
                                        pictureDiscUrl: null,
                                      }));
                                    }}
                                    className="w-8 h-8 rounded-full liquid-glass-control inline-flex items-center justify-center text-[var(--ps-muted)] hover:text-[#FA2D48]"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <label
                                htmlFor="playlist-2026-picture-disc-upload"
                                className="flex flex-col items-center justify-center gap-1.5 py-4 px-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer text-center transition-colors"
                              >
                                <Upload
                                  className="w-5 h-5 text-[var(--ps-muted)]"
                                  aria-hidden="true"
                                />
                                <span className="text-xs font-semibold text-[var(--ps-ink)]">
                                  {isCompressingPicture
                                    ? "Optimizing picture disc…"
                                    : "Choose or drop a picture disc photo"}
                                </span>
                                <span className="text-[11px] text-[var(--ps-muted)]">
                                  Or click Use Playlist Cover above
                                </span>
                              </label>
                            )}

                            {pictureUploadError && (
                              <p
                                role="alert"
                                className="text-[11px] font-medium text-red-600 dark:text-red-400"
                              >
                                {pictureUploadError}
                              </p>
                            )}
                          </div>
                        )}

                        {/* Surface Finish Selector */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-[var(--ps-ink)]">
                              Vinyl Finish &amp; Opacity
                            </p>
                            {draft.patternType === "liquid" && (
                              <span className="text-[11px] text-[var(--ps-muted)]">
                                Liquid shells use crystal clear vinyl
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {VINYL_LAB_FINISHES.map((fin) => {
                              const active = draft.finish === fin.id;
                              const disabled =
                                draft.patternType === "liquid" && fin.id !== "clear";
                              return (
                                <button
                                  key={fin.id}
                                  type="button"
                                  disabled={disabled}
                                  aria-pressed={active}
                                  onClick={() => {
                                    vinylSfx.playSoftSwitch();
                                    setDraft((prev) => ({
                                      ...prev,
                                      finish: fin.id,
                                    }));
                                  }}
                                  className={`px-3 py-1.5 rounded-full text-xs border transition-colors whitespace-nowrap disabled:opacity-40 ${
                                    active
                                      ? "bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] border-transparent font-semibold"
                                      : "liquid-glass-subtle border-[var(--ps-border)] text-[var(--ps-ink)] hover:border-[var(--ps-ink)]/30"
                                  }`}
                                >
                                  {fin.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Base Color Picker */}
                        <div className="rounded-2xl liquid-glass-subtle p-4 space-y-3">
                          <div className="flex items-center justify-between gap-3">
                            <label
                              htmlFor="playlist-2026-primary-color"
                              className="text-xs font-semibold text-[var(--ps-ink)]"
                            >
                              {draft.patternType === "liquid"
                                ? "Shell Color"
                                : draft.patternType === "picture-disc"
                                  ? "Outer Rim Color"
                                  : "Base Vinyl Color"}
                            </label>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-mono tabular-nums text-[var(--ps-muted)]">
                                {draft.primaryHex.toUpperCase()}
                              </span>
                              <input
                                id="playlist-2026-primary-color"
                                type="color"
                                value={draft.primaryHex}
                                onChange={(e) =>
                                  setDraft((prev) => ({
                                    ...prev,
                                    primaryHex: e.target.value.toUpperCase(),
                                  }))
                                }
                                aria-label="Choose custom base vinyl color"
                                className="w-7 h-7 rounded-lg cursor-pointer border border-[var(--ps-border)] bg-transparent p-0"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            {VINYL_LAB_PIGMENTS.map((pigment) => {
                              const selected =
                                draft.primaryHex.toUpperCase() ===
                                pigment.hex.toUpperCase();
                              return (
                                <button
                                  key={`pl-primary-${pigment.hex}`}
                                  type="button"
                                  title={pigment.name}
                                  aria-label={`${pigment.name} base color`}
                                  aria-pressed={selected}
                                  onClick={() => {
                                    vinylSfx.playSoftSwitch();
                                    setDraft((prev) => ({
                                      ...prev,
                                      primaryHex: pigment.hex,
                                    }));
                                  }}
                                  className={`w-7 h-7 rounded-full border transition-transform ${
                                    selected
                                      ? "scale-110 ring-2 ring-[var(--ps-accent)] ring-offset-2 ring-offset-transparent border-white"
                                      : "border-black/20 dark:border-white/25 hover:scale-105"
                                  }`}
                                  style={{ backgroundColor: pigment.hex }}
                                />
                              );
                            })}
                          </div>
                        </div>

                        {/* Secondary Color */}
                        {selectedPatternMeta?.usesSecondary &&
                          draft.patternType !== "splatter" && (
                            <div className="rounded-2xl liquid-glass-subtle p-4 space-y-3">
                              <div className="flex items-center justify-between gap-3">
                                <label
                                  htmlFor="playlist-2026-secondary-color"
                                  className="text-xs font-semibold text-[var(--ps-ink)]"
                                >
                                  {draft.patternType === "liquid"
                                    ? "Liquid Fluid Color"
                                    : "Secondary / Accent Color"}
                                </label>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      vinylSfx.playSoftSwitch();
                                      setDraft((prev) => ({
                                        ...prev,
                                        primaryHex: prev.secondaryHex,
                                        secondaryHex: prev.primaryHex,
                                      }));
                                    }}
                                    title="Swap primary and secondary colors"
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg liquid-glass-control text-[11px] font-medium text-[var(--ps-ink)]"
                                  >
                                    <ArrowLeftRight
                                      className="w-3 h-3"
                                      aria-hidden="true"
                                    />
                                    <span>Swap</span>
                                  </button>
                                  <span className="text-xs font-mono tabular-nums text-[var(--ps-muted)]">
                                    {draft.secondaryHex.toUpperCase()}
                                  </span>
                                  <input
                                    id="playlist-2026-secondary-color"
                                    type="color"
                                    value={draft.secondaryHex}
                                    onChange={(e) =>
                                      setDraft((prev) => ({
                                        ...prev,
                                        secondaryHex: e.target.value.toUpperCase(),
                                      }))
                                    }
                                    aria-label="Choose custom secondary vinyl color"
                                    className="w-7 h-7 rounded-lg cursor-pointer border border-[var(--ps-border)] bg-transparent p-0"
                                  />
                                </div>
                              </div>

                              <div className="flex flex-wrap gap-2">
                                {VINYL_LAB_PIGMENTS.map((pigment) => {
                                  const selected =
                                    draft.secondaryHex.toUpperCase() ===
                                    pigment.hex.toUpperCase();
                                  return (
                                    <button
                                      key={`pl-sec-${pigment.hex}`}
                                      type="button"
                                      title={pigment.name}
                                      aria-label={`${pigment.name} secondary color`}
                                      aria-pressed={selected}
                                      onClick={() => {
                                        vinylSfx.playSoftSwitch();
                                        setDraft((prev) => ({
                                          ...prev,
                                          secondaryHex: pigment.hex,
                                        }));
                                      }}
                                      className={`w-7 h-7 rounded-full border transition-transform ${
                                        selected
                                          ? "scale-110 ring-2 ring-[var(--ps-accent)] ring-offset-2 ring-offset-transparent border-white"
                                          : "border-black/20 dark:border-white/25 hover:scale-105"
                                      }`}
                                      style={{ backgroundColor: pigment.hex }}
                                    />
                                  );
                                })}
                              </div>
                            </div>
                          )}

                        {/* Splatter Palette & Style */}
                        {draft.patternType === "splatter" && (
                          <div className="rounded-2xl liquid-glass-subtle p-4 space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-semibold text-[var(--ps-ink)]">
                                Splatter Style &amp; Colors ({draft.splatterColors.length}/5)
                              </p>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="color"
                                  value={customSplatterHex}
                                  onChange={(e) =>
                                    setCustomSplatterHex(e.target.value.toUpperCase())
                                  }
                                  aria-label="Pick custom splatter ink hex"
                                  className="w-6 h-6 rounded cursor-pointer border border-[var(--ps-border)] bg-transparent p-0"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleSplatterHex(customSplatterHex)
                                  }
                                  className="px-2.5 py-1 rounded-lg liquid-glass-control text-[11px] font-medium text-[var(--ps-ink)]"
                                >
                                  Add Ink
                                </button>
                              </div>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                              {VINYL_LAB_SPLATTER_STYLES.map((st) => {
                                const active = draft.splatterStyle === st.id;
                                return (
                                  <button
                                    key={st.id}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => {
                                      vinylSfx.playSoftSwitch();
                                      setDraft((prev) => ({
                                        ...prev,
                                        splatterStyle: st.id,
                                      }));
                                    }}
                                    className={`px-3 py-1 rounded-full text-xs border transition-colors ${
                                      active
                                        ? "bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] border-transparent font-semibold"
                                        : "liquid-glass-control border-[var(--ps-border)] text-[var(--ps-ink)]"
                                    }`}
                                  >
                                    {st.label}
                                  </button>
                                );
                              })}
                            </div>

                            <div className="flex flex-wrap gap-2 pt-1">
                              {VINYL_LAB_PIGMENTS.map((pigment) => {
                                const included = draft.splatterColors.some(
                                  (c) =>
                                    c.toUpperCase() === pigment.hex.toUpperCase(),
                                );
                                return (
                                  <button
                                    key={`pl-splat-${pigment.hex}`}
                                    type="button"
                                    title={pigment.name}
                                    aria-label={`Toggle ${pigment.name} splatter color`}
                                    aria-pressed={included}
                                    onClick={() =>
                                      handleToggleSplatterHex(pigment.hex)
                                    }
                                    className={`w-7 h-7 rounded-full border transition-transform flex items-center justify-center ${
                                      included
                                        ? "scale-110 ring-2 ring-[var(--ps-accent)] ring-offset-2 ring-offset-transparent border-white"
                                        : "border-black/20 dark:border-white/25 opacity-75 hover:opacity-100"
                                    }`}
                                    style={{ backgroundColor: pigment.hex }}
                                  >
                                    {included && (
                                      <Check
                                        className="w-3 h-3 text-white drop-shadow"
                                        aria-hidden="true"
                                      />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {(errorMessage || localSubmitError) && (
                      <div
                        role="alert"
                        className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-[var(--ps-ink)]"
                      >
                        {errorMessage || localSubmitError}
                      </div>
                    )}

                    {/* Persistent Submit Footer */}
                    <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ps-border)]">
                      <p className="text-xs text-[var(--ps-muted)]">
                        {tracks.length === 0
                          ? "Add at least 1 track to create your Playlist Disc."
                          : draft.patternType === "picture-disc" &&
                              !draft.pictureDiscUrl
                            ? "Upload or mirror your Picture Disc artwork in Pressing Lab."
                            : `${tracks.length} ${tracks.length === 1 ? "track" : "tracks"} · ${totalDurationLabel} · Ready to press`}
                      </p>

                      <div className="flex items-center gap-2 ml-auto">
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={onClose}
                          className="px-4 py-2.5 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] disabled:opacity-45 whitespace-nowrap"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={
                            isSubmitting ||
                            isCompressingCover ||
                            isCompressingPicture ||
                            tracks.length === 0 ||
                            (draft.patternType === "picture-disc" &&
                              !draft.pictureDiscUrl)
                          }
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold shadow-sm disabled:opacity-50 whitespace-nowrap"
                        >
                          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {isSubmitting
                              ? "Pressing Disc…"
                              : "Create Playlist Disc"}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                </form>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document !== "undefined" && document.body) {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
}
