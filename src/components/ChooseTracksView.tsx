import React, { useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  Check,
  ChevronDown,
  Disc3,
  Library,
  ListMusic,
  Play,
  Radio,
  Search,
  ShoppingBag,
  Shuffle,
  Sparkles,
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
  onSelectStarterCrate,
  onOpenPickMusic,
  onOpenShelf,
  onOpenStore,
}: ChooseTracksViewProps) {
  const [libraryFilter, setLibraryFilter] = useState("");
  const [selectedEntries, setSelectedEntries] = useState<
    Record<string, Track>
  >({});
  const [expandedAlbumIds, setExpandedAlbumIds] = useState<
    Record<string, boolean>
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

  const allCollectionTracks = useMemo(() => {
    const seen = new Set<string>();
    const list: Track[] = [];
    for (const album of orderedAlbums) {
      for (const track of album.tracks) {
        const key = `${track.title.trim().toLowerCase()}::${track.artist.trim().toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        list.push({
          ...track,
          album: track.album || album.title,
          year: track.year || album.year,
          genre: track.genre || album.genre,
          art: track.art || album.art || null,
        });
      }
    }
    return list;
  }, [orderedAlbums]);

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
      album.tracks.every((t) =>
        Boolean(selectedEntries[makeEntryKey(album.id, t.id)]),
      );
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

  const handleQuickShuffleAll = () => {
    if (allCollectionTracks.length === 0 || isFocusLocked) return;
    const copy = [...allCollectionTracks];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    const slice = copy.slice(0, Math.min(12, copy.length));
    onLoadTracksInBooth(slice, `Shelf Shuffle (${slice.length})`);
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
            Study Booth · Soundtrack Picker
          </p>
          <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--ps-ink)] leading-[1.1] [text-wrap:balance]">
            Choose Your Study Mix
          </h1>
          <p className="mt-2 text-sm text-[var(--ps-muted)] max-w-2xl">
            Spin a full album from your Record Shelf in one tap, or let Aurora Orb mix songs straight from your collection.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenShelf}
            className="md:hidden inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] whitespace-nowrap shrink-0"
          >
            <Library
              className="w-3.5 h-3.5 text-[var(--ps-muted)]"
              aria-hidden="true"
            />
            <span>Shelf ({collectedAlbums.length})</span>
          </button>

          <button
            type="button"
            onClick={onOpenStore}
            className="md:hidden inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] whitespace-nowrap shrink-0"
          >
            <ShoppingBag
              className="w-3.5 h-3.5 text-[var(--ps-muted)]"
              aria-hidden="true"
            />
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
              <span>Resume Study Booth ({currentTracks.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* Option 1: Aurora Orb Collection Mixer */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles
              className="w-4 h-4 text-[var(--ps-accent)]"
              aria-hidden="true"
            />
            <h2 className="font-display text-base font-semibold text-[var(--ps-ink)]">
              Aurora Orb Collection Mixer
            </h2>
          </div>
          <span className="text-xs text-[var(--ps-muted)]">
            Only uses songs you own
          </span>
        </div>

        <CrateOrbAssistant
          stationName={stationName}
          prefersReducedMotion={prefersReducedMotion}
          collectedAlbums={collectedAlbums}
          rundownSeeds={rundownSeeds}
          defaultOpen={false}
          allowAppend={!hasPickedStarterPlaylist}
          onApplyTracks={onApplyOrbTracks}
          onAppendToRundown={onAppendOrbLines}
          onOpenStore={onOpenStore}
        />
      </div>

      {/* Option 2: Direct Record Shelf Picker or Starter Crates */}
      <div className="liquid-glass-surface rounded-[28px] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--ps-ink)]">
              {collectedAlbums.length > 0
                ? "Your Record Shelf"
                : "Starter Study Crates"}
            </h2>
            <p className="text-xs text-[var(--ps-muted)] mt-0.5">
              {collectedAlbums.length > 0
                ? "Click Play on any album to start right away, or expand an album to cherry-pick tracks."
                : "Pick a quick starter crate below or collect albums in the Record Store."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {allCollectionTracks.length > 0 && (
              <button
                type="button"
                disabled={isFocusLocked}
                onClick={handleQuickShuffleAll}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] disabled:opacity-45 whitespace-nowrap"
              >
                <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Shuffle Shelf Mix</span>
              </button>
            )}

            {!hasPickedStarterPlaylist && (
              <button
                type="button"
                disabled={isFocusLocked}
                onClick={onOpenPickMusic}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] disabled:opacity-45 whitespace-nowrap"
              >
                <ListMusic className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Custom Tracklist</span>
              </button>
            )}
          </div>
        </div>

        {collectedAlbums.length > 0 ? (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {orderedAlbums.length > 2 && (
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
              )}

              {selectedTrackList.length > 0 && (
                <div className="flex items-center gap-2 ml-auto">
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
                    <Play
                      className="w-3.5 h-3.5 fill-current"
                      aria-hidden="true"
                    />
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
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredAlbums.map((album) => {
                  const selectedInAlbumCount = album.tracks.filter((t) =>
                    Boolean(selectedEntries[makeEntryKey(album.id, t.id)]),
                  ).length;
                  const allSelected =
                    album.tracks.length > 0 &&
                    selectedInAlbumCount === album.tracks.length;
                  const isExpanded =
                    Boolean(expandedAlbumIds[album.id]) ||
                    selectedInAlbumCount > 0 ||
                    libraryFilter.trim().length > 0;

                  return (
                    <article
                      key={album.id}
                      className="rounded-2xl liquid-glass-subtle p-4 flex flex-col gap-3"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-12 h-12 rounded-xl overflow-hidden bg-[var(--ps-border)] shrink-0 flex items-center justify-center">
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
                            onClick={() => {
                              vinylSfx.playSoftSwitch();
                              setExpandedAlbumIds((prev) => ({
                                ...prev,
                                [album.id]: !isExpanded,
                              }));
                            }}
                            aria-expanded={isExpanded}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full liquid-glass-control text-[11px] font-medium text-[var(--ps-ink)] whitespace-nowrap"
                          >
                            <span>
                              {selectedInAlbumCount > 0
                                ? `${selectedInAlbumCount} picked`
                                : "Tracks"}
                            </span>
                            <ChevronDown
                              className={`w-3 h-3 transition-transform ${
                                isExpanded ? "rotate-180" : ""
                              }`}
                              aria-hidden="true"
                            />
                          </button>

                          <button
                            type="button"
                            disabled={isFocusLocked}
                            onClick={() => onLoadAlbumInBooth(album)}
                            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-[11px] font-semibold disabled:opacity-45 whitespace-nowrap"
                          >
                            <Play
                              className="w-2.5 h-2.5 fill-current"
                              aria-hidden="true"
                            />
                            <span>Play</span>
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="pt-2 border-t border-[var(--ps-border)] space-y-2">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-[var(--ps-muted)]">
                              Select tracks for a custom mix
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleSelectAlbumTracks(album)}
                              className="font-semibold text-[var(--ps-ink)] hover:underline"
                            >
                              {allSelected ? "Unselect all" : "Select all"}
                            </button>
                          </div>

                          <ul className="divide-y divide-[var(--ps-border)] max-h-44 overflow-y-auto studio-scroll pr-1">
                            {album.tracks.map((track, idx) => {
                              const checked = Boolean(
                                selectedEntries[makeEntryKey(album.id, track.id)],
                              );
                              return (
                                <li key={`${album.id}-${track.id}-${idx}`}>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      toggleTrackSelection(album.id, track)
                                    }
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
                                          <Check
                                            className="w-3 h-3"
                                            aria-hidden="true"
                                          />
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
                        </div>
                      )}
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
                  className={`text-left p-4 rounded-2xl ${
                    bentoVariants[idx % bentoVariants.length]
                  } hover:scale-[1.01] transition-transform flex flex-col justify-between gap-2 disabled:opacity-55`}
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
              No albums collected on your Record Shelf yet — browse the Record Store to add albums for your study sessions.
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
