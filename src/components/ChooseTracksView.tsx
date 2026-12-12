import React, { useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  Check,
  Disc3,
  Library,
  ListMusic,
  Play,
  Radio,
  Search,
  ShoppingBag,
  Sparkles,
  Upload,
} from "lucide-react";
import { vinylSfx } from "../lib/sfx";
import type { CollectedAlbum, Track } from "../types";
import CrateOrbAssistant from "./CrateOrbAssistant";

interface StarterCrateSummary {
  id: string;
  title: string;
  subtitle: string;
  songs: string[];
}

interface ChooseTracksViewProps {
  stationName: string;
  currentTracks: Track[];
  collectedAlbums: CollectedAlbum[];
  hasPickedStarterPlaylist: boolean;
  starterCrates: StarterCrateSummary[];
  isBuildingPlaylist: boolean;
  isFocusLocked: boolean;
  prefersReducedMotion: boolean;
  rundownSeeds: string[];
  onApplyOrbTracks: (
    tracks: Track[],
    meta: { note: string; stationTitle: string },
  ) => void;
  onAppendOrbLines: (linesText: string, note: string) => void;
  onLoadTracksInBooth: (tracks: Track[], label: string) => void;
  onLoadAlbumInBooth: (album: CollectedAlbum) => void;
  onEnterCurrentBooth: () => void;
  onTriggerLocalFiles: () => void;
  onSelectStarterCrate: (crate: StarterCrateSummary) => void;
  onOpenPickMusic: () => void;
  onOpenShelf: () => void;
  onOpenStore: () => void;
}

export default function ChooseTracksView({
  stationName,
  currentTracks,
  collectedAlbums,
  hasPickedStarterPlaylist,
  starterCrates,
  isBuildingPlaylist,
  isFocusLocked,
  prefersReducedMotion,
  rundownSeeds,
  onApplyOrbTracks,
  onAppendOrbLines,
  onLoadTracksInBooth,
  onLoadAlbumInBooth,
  onEnterCurrentBooth,
  onTriggerLocalFiles,
  onSelectStarterCrate,
  onOpenPickMusic,
  onOpenShelf,
  onOpenStore,
}: ChooseTracksViewProps) {
  const [libraryFilter, setLibraryFilter] = useState("");
  const [selectedEntries, setSelectedEntries] = useState<
    Record<string, Track>
  >({});

  const orderedAlbums = useMemo(
    () => [...collectedAlbums].sort((a, b) => a.shelfOrder - b.shelfOrder),
    [collectedAlbums],
  );

  const filteredAlbums = useMemo(() => {
    const q = libraryFilter.trim().toLowerCase();
    if (!q) return orderedAlbums;
    return orderedAlbums.filter(
      (album) =>
        album.title.toLowerCase().includes(q) ||
        album.artist.toLowerCase().includes(q) ||
        album.tracks.some((t) => t.title.toLowerCase().includes(q)),
    );
  }, [orderedAlbums, libraryFilter]);

  const selectedTrackList = useMemo(
    () => Object.values(selectedEntries),
    [selectedEntries],
  );

  const makeEntryKey = (albumId: string, trackId: string) =>
    `${albumId}::${trackId}`;

  const toggleTrackSelection = (albumId: string, track: Track) => {
    vinylSfx.playSoftSwitch();
    const key = makeEntryKey(albumId, track.id);
    setSelectedEntries((prev) => {
      if (prev[key]) {
        const next = { ...prev };
        delete next[key];
        return next;
      }
      return { ...prev, [key]: track };
    });
  };

  const toggleSelectAlbumTracks = (album: CollectedAlbum) => {
    vinylSfx.playSoftSwitch();
    const allSelected =
      album.tracks.length > 0 &&
      album.tracks.every((t) => Boolean(selectedEntries[makeEntryKey(album.id, t.id)]));
    setSelectedEntries((prev) => {
      const next = { ...prev };
      for (const track of album.tracks) {
        const key = makeEntryKey(album.id, track.id);
        if (allSelected) {
          delete next[key];
        } else {
          next[key] = track;
        }
      }
      return next;
    });
  };

  return (
    <motion.section
      key="choose-tracks-study-booth"
      aria-label="Choose tracks for Study Booth"
      initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[var(--ps-muted)]">
            Study Booth · Track Selector
          </p>
          <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--ps-ink)] leading-[1.1] [text-wrap:balance]">
            Choose Tracks
          </h1>
          <p className="mt-2 text-sm text-[var(--ps-muted)] max-w-2xl">
            Let the Aurora Orb curate a custom mix for your session, or pick tracks directly from your Record Shelf and local audio files.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenShelf}
            className="md:hidden inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] whitespace-nowrap shrink-0"
          >
            <Library className="w-3.5 h-3.5 text-[var(--ps-muted)]" aria-hidden="true" />
            <span>Shelf ({collectedAlbums.length})</span>
          </button>

          <button
            type="button"
            onClick={onOpenStore}
            className="md:hidden inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-3.5 h-3.5 text-[var(--ps-muted)]" aria-hidden="true" />
            <span>Store</span>
          </button>

          {currentTracks.length > 0 && (
            <button
              type="button"
              disabled={isFocusLocked}
              onClick={() => {
                vinylSfx.playSoftSwitch();
                onEnterCurrentBooth();
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs sm:text-sm font-semibold disabled:opacity-45 whitespace-nowrap shrink-0 shadow-sm transition-colors"
            >
              <Radio className="w-4 h-4" aria-hidden="true" />
              <span>Enter Study Booth ({currentTracks.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* Option 1: Aurora Orb */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--ps-accent)]" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-[var(--ps-ink)]">
              Aurora Orb Option
            </h2>
          </div>
          <span className="text-xs text-[var(--ps-muted)]">
            Interactive AI study set curator
          </span>
        </div>

        <CrateOrbAssistant
          stationName={stationName}
          prefersReducedMotion={prefersReducedMotion}
          rundownSeeds={rundownSeeds}
          defaultOpen
          allowAppend={!hasPickedStarterPlaylist}
          onApplyTracks={onApplyOrbTracks}
          onAppendToRundown={onAppendOrbLines}
        />
      </div>

      {/* Option 2: Pick Tracks from Owned Shelf, Local Audio, or Starter Crates */}
      <div className="liquid-glass-surface rounded-[28px] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--ps-ink)]">
              {collectedAlbums.length > 0
                ? "Pick from Your Record Shelf"
                : "Other Track Options"}
            </h2>
            <p className="text-xs text-[var(--ps-muted)] mt-0.5">
              {collectedAlbums.length > 0
                ? "Select individual tracks across your collected albums or spin a full release."
                : "Upload your own audio files, pick a quick starter crate, or collect albums in the Record Store."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isBuildingPlaylist || isFocusLocked}
              onClick={onTriggerLocalFiles}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] disabled:opacity-45 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Local Audio (MP3/WAV)</span>
            </button>

            {!hasPickedStarterPlaylist && (
              <button
                type="button"
                disabled={isFocusLocked}
                onClick={onOpenPickMusic}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] disabled:opacity-45 whitespace-nowrap"
              >
                <ListMusic className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Custom Tracklist Builder</span>
              </button>
            )}
          </div>
        </div>

        {collectedAlbums.length > 0 ? (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search
                  className="w-3.5 h-3.5 text-[var(--ps-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={libraryFilter}
                  onChange={(e) => setLibraryFilter(e.target.value)}
                  placeholder="Filter owned albums or tracks…"
                  aria-label="Filter owned albums or tracks"
                  className="w-full rounded-full liquid-glass-subtle pl-9 pr-3.5 py-2 text-xs text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                />
              </div>

              {selectedTrackList.length > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedEntries({})}
                    className="px-3 py-1.5 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-muted)] hover:text-[var(--ps-ink)] whitespace-nowrap"
                  >
                    Clear ({selectedTrackList.length})
                  </button>
                  <button
                    type="button"
                    disabled={isFocusLocked}
                    onClick={() => {
                      const unique: Track[] = [];
                      const seen = new Set<string>();
                      for (const t of selectedTrackList) {
                        if (!seen.has(t.id)) {
                          seen.add(t.id);
                          unique.push(t);
                        }
                      }
                      onLoadTracksInBooth(
                        unique,
                        `Custom Mix (${unique.length})`,
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold disabled:opacity-45 whitespace-nowrap shadow-sm transition-colors"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    <span>Spin Selected ({selectedTrackList.length})</span>
                  </button>
                </div>
              )}
            </div>

            {filteredAlbums.length === 0 ? (
              <p className="text-xs text-[var(--ps-muted)] py-4 text-center">
                No owned albums or tracks match &ldquo;{libraryFilter}&rdquo;.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredAlbums.map((album) => {
                  const allSelected =
                    album.tracks.length > 0 &&
                    album.tracks.every((t) =>
                      Boolean(selectedEntries[makeEntryKey(album.id, t.id)]),
                    );
                  return (
                    <article
                      key={album.id}
                      className="rounded-2xl liquid-glass-subtle p-4 flex flex-col gap-3"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-11 h-11 rounded-xl overflow-hidden bg-[var(--ps-border)] shrink-0 flex items-center justify-center">
                            {album.art ? (
                              <img
                                src={album.art}
                                alt={`${album.title} cover`}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Disc3
                                className="w-5 h-5 text-[var(--ps-muted)]"
                                aria-hidden="true"
                              />
                            )}
                          </div>
                          <div className="min-w-0">
                            <h3 className="font-display text-sm font-semibold text-[var(--ps-ink)] truncate">
                              {album.title}
                            </h3>
                            <p className="text-xs text-[var(--ps-muted)] truncate">
                              {album.artist} · {album.tracks.length} tracks
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleSelectAlbumTracks(album)}
                            className="px-2.5 py-1 rounded-full liquid-glass-control text-[11px] font-medium text-[var(--ps-ink)] whitespace-nowrap"
                          >
                            {allSelected ? "Unselect" : "Select all"}
                          </button>
                          <button
                            type="button"
                            disabled={isFocusLocked}
                            onClick={() => onLoadAlbumInBooth(album)}
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-[11px] font-semibold disabled:opacity-45 whitespace-nowrap"
                          >
                            <Play className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                            <span>Spin</span>
                          </button>
                        </div>
                      </div>

                      <ul className="divide-y divide-[var(--ps-border)] max-h-40 overflow-y-auto studio-scroll pr-1">
                        {album.tracks.map((track, idx) => {
                          const checked = Boolean(
                            selectedEntries[makeEntryKey(album.id, track.id)],
                          );
                          return (
                            <li key={`${album.id}-${track.id}-${idx}`}>
                              <button
                                type="button"
                                onClick={() => toggleTrackSelection(album.id, track)}
                                className="w-full py-1.5 flex items-center justify-between gap-2 text-left text-xs hover:opacity-85 transition-opacity"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <span
                                    className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                      checked
                                        ? "bg-[var(--ps-accent)] border-[var(--ps-accent)] text-[var(--ps-accent-ink)]"
                                        : "border-[var(--ps-border)] bg-transparent"
                                    }`}
                                  >
                                    {checked && (
                                      <Check className="w-3 h-3" aria-hidden="true" />
                                    )}
                                  </span>
                                  <span className="truncate font-medium text-[var(--ps-ink)]">
                                    {track.title}
                                  </span>
                                </span>
                                <span className="text-[11px] font-mono tabular-nums text-[var(--ps-muted)] shrink-0">
                                  {String(idx + 1).padStart(2, "0")}
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        ) : !hasPickedStarterPlaylist ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {starterCrates.map((crate, idx) => {
              const bentoVariants = [
                "bento-lavender",
                "bento-amber",
                "bento-sky",
                "bento-mint",
              ] as const;
              return (
                <button
                  key={crate.id}
                  type="button"
                  disabled={isBuildingPlaylist || isFocusLocked}
                  onClick={() => onSelectStarterCrate(crate)}
                  className={`text-left p-4 rounded-2xl ${bentoVariants[idx % bentoVariants.length]} hover:scale-[1.01] transition-transform flex flex-col justify-between gap-2 disabled:opacity-55`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-semibold">
                        {crate.title}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums opacity-75">
                        {crate.songs.length} tracks
                      </span>
                    </div>
                    <p className="mt-1 text-xs opacity-80">{crate.subtitle}</p>
                  </div>
                  <p className="text-[11px] opacity-75 truncate border-t border-black/10 pt-2">
                    {crate.songs.slice(0, 3).join(" · ")}
                  </p>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl liquid-glass-subtle p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-xs text-[var(--ps-muted)]">
              No albums collected on your Record Shelf yet — use the Aurora Orb above, load local audio files, or browse the Record Store.
            </div>
            <button
              type="button"
              onClick={onOpenStore}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Browse Record Store</span>
            </button>
          </div>
        )}
      </div>
    </motion.section>
  );
}
