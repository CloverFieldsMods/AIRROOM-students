import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Check,
  ChevronDown,
  Disc3,
  Flame,
  Headphones,
  ListPlus,
  Moon,
  Play,
  RefreshCw,
  Search,
  ShoppingBag,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import { vinylSfx } from "../lib/sfx";
import type { CollectedAlbum, Track } from "../types";

interface CrateOrbAssistantProps {
  stationName: string;
  prefersReducedMotion: boolean;
  collectedAlbums?: CollectedAlbum[];
  rundownSeeds?: string[];
  defaultOpen?: boolean;
  allowAppend?: boolean;
  onApplyTracks: (
    tracks: Track[],
    meta: { note: string; stationTitle: string },
  ) => void;
  onAppendToRundown: (linesText: string, note: string) => void;
  onOpenStore?: () => void;
}

type OrbVisualState = "idle" | "react" | "analyzing" | "ready";
type OrbVibeId = "balanced" | "focus" | "cozy" | "upbeat" | "late-night";

interface CollectionTrackEntry {
  key: string;
  track: Track;
  albumTitle: string;
}

const VIBE_OPTIONS: Array<{
  id: OrbVibeId;
  title: string;
  hint: string;
  keywords: RegExp;
  icon: typeof Sparkles;
}> = [
  {
    id: "balanced",
    title: "Balanced Mix",
    hint: "Even blend across your shelf",
    keywords: /.*/,
    icon: Sparkles,
  },
  {
    id: "focus",
    title: "Deep Focus",
    hint: "Steady, low-distraction flow",
    keywords:
      /ambient|lofi|lo-fi|instrumental|jazz|classical|chill|electronic|indie|study|soft|dream|acoustic/i,
    icon: Headphones,
  },
  {
    id: "cozy",
    title: "Calm & Cozy",
    hint: "Warm acoustic, R&B & soul",
    keywords:
      /soul|r&b|neo-soul|folk|acoustic|jazz|ballad|warm|slow|rain|coffee|soft|mellow|lounge/i,
    icon: Sun,
  },
  {
    id: "upbeat",
    title: "Upbeat Flow",
    hint: "Bright hooks & steady energy",
    keywords:
      /pop|dance|funk|disco|house|electronic|rock|indie|sun|summer|groove|party|upbeat/i,
    icon: Flame,
  },
  {
    id: "late-night",
    title: "Late-Night Desk",
    hint: "Moody midnight groove",
    keywords:
      /r&b|synth|electronic|alternative|dark|night|midnight|moon|space|shadow|after|dream|noir/i,
    icon: Moon,
  },
];

function normalizeKeyPart(value: string): string {
  return value
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function makeTrackKey(title: string, artist: string): string {
  return `${normalizeKeyPart(title)}::${normalizeKeyPart(artist)}`;
}

function parseNumericYear(raw?: string): number | null {
  if (!raw) return null;
  const match = raw.match(/\b(19\d{2}|20\d{2})\b/);
  if (!match) return null;
  const y = Number.parseInt(match[1], 10);
  return Number.isFinite(y) ? y : null;
}

function sequenceWithArtistSpacing(tracks: Track[]): Track[] {
  if (tracks.length <= 2) return tracks;
  const remaining = [...tracks];
  const ordered: Track[] = [];
  while (remaining.length > 0) {
    const prevArtist =
      ordered.length > 0
        ? normalizeKeyPart(ordered[ordered.length - 1].artist)
        : "";
    const nextIdx = remaining.findIndex(
      (t) => normalizeKeyPart(t.artist) !== prevArtist,
    );
    const pickIdx = nextIdx >= 0 ? nextIdx : 0;
    ordered.push(remaining.splice(pickIdx, 1)[0]);
  }
  return ordered;
}

function AuroraOrbGlyph({
  size = 44,
  orbState = "idle",
  pulseKey = 0,
  reducedMotion = false,
}: {
  size?: number;
  orbState?: OrbVisualState;
  pulseKey?: number;
  reducedMotion?: boolean;
}) {
  const clipId = useId();
  const cyanGradId = useId();
  const violetGradId = useId();
  const roseGradId = useId();
  const aquaWispyId = useId();
  const coreGradId = useId();
  const rimGradId = useId();

  const busy = orbState === "analyzing";
  const reacting = orbState === "react";
  const speedClass = busy
    ? "aurora-orb-curtain-busy"
    : reacting
      ? "aurora-orb-reacting"
      : "";

  return (
    <motion.div
      className="relative shrink-0 flex items-center justify-center select-none"
      style={{ width: size, height: size }}
      animate={
        reducedMotion
          ? undefined
          : busy
            ? { scale: [1, 1.07, 0.99, 1.05, 1] }
            : reacting
              ? { scale: [1, 1.14, 0.98, 1] }
              : { scale: 1 }
      }
      transition={
        busy
          ? { duration: 2.0, repeat: Infinity, ease: "easeInOut" }
          : { duration: 0.45, ease: "easeOut" }
      }
      aria-hidden="true"
    >
      {!reducedMotion && pulseKey > 0 && (
        <motion.span
          key={`r1-${pulseKey}`}
          initial={{ opacity: 0.75, scale: 0.85 }}
          animate={{ opacity: 0, scale: 1.7 }}
          transition={{ duration: 0.65, ease: "easeOut" }}
          className="pointer-events-none absolute inset-0 rounded-full border border-cyan-300/70"
        />
      )}

      <span
        className={`pointer-events-none absolute -inset-1.5 rounded-full blur-md ${
          !reducedMotion ? "aurora-orb-halo" : ""
        }`}
        style={{
          opacity: busy || orbState === "ready" ? 0.9 : 0.62,
          background:
            "radial-gradient(circle at 30% 25%, rgba(0,229,255,0.42), transparent 55%), radial-gradient(circle at 75% 35%, rgba(168,85,247,0.42), transparent 55%), radial-gradient(circle at 40% 80%, rgba(255,59,127,0.42), transparent 60%)",
        }}
      />

      <div
        className="relative rounded-full overflow-hidden"
        style={{
          width: size,
          height: size,
          background:
            "radial-gradient(circle at 22% 18%, #073245 0%, #09132E 44%, #1A0E33 72%, #470B25 100%)",
          boxShadow:
            "inset 0 1px 2px rgba(255,255,255,0.34), inset 0 -5px 10px rgba(4,4,16,0.75), 0 6px 18px -4px rgba(10,16,42,0.45)",
        }}
      >
        <div
          className={`absolute -inset-[20%] rounded-full blur-[6px] opacity-60 mix-blend-screen ${
            !reducedMotion ? "aurora-orb-curtain-a" : ""
          } ${!reducedMotion ? speedClass : ""}`}
          style={{
            background:
              "conic-gradient(from 210deg, rgba(0,240,255,0.55) 0deg, rgba(139,92,246,0.5) 115deg, rgba(255,59,127,0.6) 235deg, rgba(0,240,255,0.55) 360deg)",
          }}
        />

        <svg
          width={size}
          height={size}
          viewBox="0 0 100 100"
          fill="none"
          className="relative z-10 w-full h-full"
        >
          <defs>
            <clipPath id={clipId}>
              <circle cx="50" cy="50" r="49" />
            </clipPath>
            <linearGradient
              id={cyanGradId}
              x1="15"
              y1="20"
              x2="85"
              y2="78"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#00FFF0" stopOpacity="0.95" />
              <stop offset="50%" stopColor="#00B4FF" stopOpacity="0.82" />
              <stop offset="100%" stopColor="#2EE6A6" stopOpacity="0.55" />
            </linearGradient>
            <linearGradient
              id={violetGradId}
              x1="25"
              y1="15"
              x2="78"
              y2="82"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#C084FC" stopOpacity="0.88" />
              <stop offset="55%" stopColor="#6366F1" stopOpacity="0.82" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.72" />
            </linearGradient>
            <linearGradient
              id={roseGradId}
              x1="20"
              y1="80"
              x2="78"
              y2="25"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#FF2E6E" stopOpacity="0.92" />
              <stop offset="55%" stopColor="#FB7185" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#F472B6" stopOpacity="0.45" />
            </linearGradient>
            <linearGradient
              id={aquaWispyId}
              x1="8"
              y1="52"
              x2="92"
              y2="46"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#2EE6A6" stopOpacity="0.55" />
              <stop offset="50%" stopColor="#7DD3FC" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#A78BFA" stopOpacity="0.55" />
            </linearGradient>
            <radialGradient id={coreGradId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
              <stop offset="28%" stopColor="#FFFFFF" stopOpacity="0.96" />
              <stop offset="55%" stopColor="#E0F2FE" stopOpacity="0.62" />
              <stop offset="78%" stopColor="#F472B6" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={rimGradId} cx="50%" cy="50%" r="50%">
              <stop offset="58%" stopColor="#030712" stopOpacity="0" />
              <stop offset="86%" stopColor="#030712" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#020617" stopOpacity="0.72" />
            </radialGradient>
          </defs>

          <g clipPath={`url(#${clipId})`}>
            <g style={{ mixBlendMode: "screen" }}>
              <g
                className={`${!reducedMotion ? "aurora-petal-c" : ""} ${
                  !reducedMotion ? speedClass : ""
                }`}
              >
                <path
                  d="M50 48 C24 38, 12 66, 36 80 C58 92, 80 72, 50 48 Z"
                  fill={`url(#${roseGradId})`}
                  opacity="0.9"
                />
              </g>
              <g
                className={`${!reducedMotion ? "aurora-petal-b" : ""} ${
                  !reducedMotion ? speedClass : ""
                }`}
              >
                <path
                  d="M48 50 C52 16, 86 24, 84 54 C82 78, 56 76, 48 50 Z"
                  fill={`url(#${violetGradId})`}
                  opacity="0.88"
                />
              </g>
              <g
                className={`${!reducedMotion ? "aurora-petal-a" : ""} ${
                  !reducedMotion ? speedClass : ""
                }`}
              >
                <path
                  d="M52 52 C20 12, 10 38, 28 58 C42 74, 72 86, 84 62 C92 46, 70 46, 52 52 Z"
                  fill={`url(#${cyanGradId})`}
                  opacity="0.92"
                />
              </g>
              <g
                className={`${!reducedMotion ? "aurora-petal-b" : ""} ${
                  !reducedMotion ? speedClass : ""
                }`}
              >
                <path
                  d="M10 54 C28 34, 48 44, 52 50 C62 60, 78 66, 90 44 C76 58, 58 50, 48 46 C34 40, 22 44, 10 54 Z"
                  fill={`url(#${aquaWispyId})`}
                  opacity="0.72"
                />
              </g>
            </g>
            <circle
              cx="50"
              cy="50"
              r={busy ? 31 : 27}
              fill={`url(#${coreGradId})`}
              className={`${!reducedMotion ? "aurora-core-pulse" : ""} ${
                !reducedMotion && busy ? "aurora-core-busy" : ""
              }`}
            />
            <circle cx="50" cy="50" r="50" fill={`url(#${rimGradId})`} />
            <circle
              cx="50"
              cy="50"
              r="49"
              stroke="#FFFFFF"
              strokeOpacity="0.18"
              strokeWidth="1"
            />
          </g>
        </svg>
      </div>
    </motion.div>
  );
}

export default function CrateOrbAssistant({
  stationName,
  prefersReducedMotion,
  collectedAlbums = [],
  defaultOpen = false,
  allowAppend = true,
  onApplyTracks,
  onAppendToRundown,
  onOpenStore,
}: CrateOrbAssistantProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [view, setView] = useState<"setup" | "results">("setup");

  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [chipOffset, setChipOffset] = useState(0);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  const [selectedVibe, setSelectedVibe] = useState<OrbVibeId>("balanced");
  const [trackCount, setTrackCount] = useState<number>(8);

  const [orbPulseKey, setOrbPulseKey] = useState(0);
  const [isReacting, setIsReacting] = useState(false);

  const [curatedTracks, setCuratedTracks] = useState<Track[]>([]);
  const [curatedNote, setCuratedNote] = useState("");
  const [curatedTitle, setCuratedTitle] = useState("");
  const [failedArtIds, setFailedArtIds] = useState<Record<string, boolean>>({});
  const [appendedNotice, setAppendedNotice] = useState(false);
  const [excludedKeys, setExcludedKeys] = useState<string[]>([]);

  // Flatten and deduplicate tracks strictly from the user's Record Shelf collection
  const collectionTracks = useMemo<CollectionTrackEntry[]>(() => {
    const orderedAlbums = [...collectedAlbums].sort(
      (a, b) => a.shelfOrder - b.shelfOrder,
    );
    const seen = new Set<string>();
    const list: CollectionTrackEntry[] = [];

    for (const album of orderedAlbums) {
      for (const rawTrack of album.tracks) {
        if (!rawTrack.title?.trim()) continue;
        const enriched: Track = {
          ...rawTrack,
          album: rawTrack.album?.trim() || album.title,
          year: rawTrack.year?.trim() || album.year,
          genre: rawTrack.genre?.trim() || album.genre,
          art: rawTrack.art || album.art || null,
        };
        const key = makeTrackKey(enriched.title, enriched.artist);
        if (seen.has(key)) continue;
        seen.add(key);
        list.push({
          key,
          track: enriched,
          albumTitle: album.title,
        });
      }
    }
    return list;
  }, [collectedAlbums]);

  const collectionByKey = useMemo(() => {
    const map = new Map<string, CollectionTrackEntry>();
    for (const entry of collectionTracks) {
      map.set(entry.key, entry);
    }
    return map;
  }, [collectionTracks]);

  // Prune selected anchors if collection changes
  const validSelectedAnchors = useMemo(
    () =>
      selectedKeys
        .map((key) => collectionByKey.get(key))
        .filter((entry): entry is CollectionTrackEntry => Boolean(entry)),
    [selectedKeys, collectionByKey],
  );

  // Search strictly within the user's collection
  const matchingCollectionTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return collectionTracks
      .filter(
        (entry) =>
          entry.track.title.toLowerCase().includes(q) ||
          entry.track.artist.toLowerCase().includes(q) ||
          entry.albumTitle.toLowerCase().includes(q) ||
          entry.track.genre.toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [collectionTracks, searchQuery]);

  // Quick-pick chips sourced strictly from the user's collection
  const collectionChips = useMemo(() => {
    if (collectionTracks.length === 0) return [];
    const total = collectionTracks.length;
    const count = Math.min(6, total);
    const step = total <= count ? 1 : Math.max(1, Math.floor(total / count));
    const start = (chipOffset * 3) % total;
    const picked: CollectionTrackEntry[] = [];
    const used = new Set<string>();

    for (let i = 0; i < total && picked.length < count; i++) {
      const idx = (start + i * step) % total;
      const item = collectionTracks[idx];
      if (!used.has(item.key)) {
        used.add(item.key);
        picked.push(item);
      }
    }
    return picked;
  }, [collectionTracks, chipOffset]);

  const effectiveTargetCount = useMemo(() => {
    if (collectionTracks.length === 0) return 0;
    return Math.min(trackCount, collectionTracks.length);
  }, [trackCount, collectionTracks.length]);

  useEffect(() => {
    if (!isReacting) return;
    const timer = window.setTimeout(() => setIsReacting(false), 520);
    return () => window.clearTimeout(timer);
  }, [isReacting, orbPulseKey]);

  useEffect(() => {
    if (!dropdownOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [dropdownOpen]);

  const triggerOrbReact = (toneIndex = 0) => {
    setOrbPulseKey((k) => k + 1);
    setIsReacting(true);
    vinylSfx.playQuizTap(toneIndex);
  };

  const toggleAnchorKey = (key: string) => {
    setSelectedKeys((prev) => {
      if (prev.includes(key)) {
        triggerOrbReact(0);
        return prev.filter((k) => k !== key);
      }
      const next = prev.length >= 3 ? [...prev.slice(1), key] : [...prev, key];
      triggerOrbReact(Math.min(2, next.length - 1));
      return next;
    });
  };

  const buildCollectionMix = (options?: {
    isRemix?: boolean;
    vibeOverride?: OrbVibeId;
    countOverride?: number;
  }): { tracks: Track[]; note: string; stationTitle: string } | null => {
    if (collectionTracks.length === 0) return null;

    const vibeId = options?.vibeOverride ?? selectedVibe;
    const vibe = VIBE_OPTIONS.find((v) => v.id === vibeId) ?? VIBE_OPTIONS[0];
    const requested = options?.countOverride ?? trackCount;
    const targetCount = Math.max(1, Math.min(requested, collectionTracks.length));

    const anchorSet = new Set(validSelectedAnchors.map((a) => a.key));
    const anchorArtists = new Set(
      validSelectedAnchors.map((a) => normalizeKeyPart(a.track.artist)),
    );
    const anchorGenres = new Set(
      validSelectedAnchors
        .map((a) => a.track.genre.toLowerCase())
        .filter(Boolean),
    );
    const anchorYears = validSelectedAnchors
      .map((a) => parseNumericYear(a.track.year))
      .filter((y): y is number => y !== null);
    const medianYear =
      anchorYears.length > 0
        ? anchorYears.sort((a, b) => a - b)[Math.floor(anchorYears.length / 2)]
        : null;

    const prevNonAnchorKeys = options?.isRemix
      ? curatedTracks
          .map((t) => makeTrackKey(t.title, t.artist))
          .filter((k) => !anchorSet.has(k))
      : [];
    const nextExclude = new Set(
      options?.isRemix
        ? [...excludedKeys, ...prevNonAnchorKeys].slice(-30)
        : [],
    );

    const scoredPool = collectionTracks
      .filter((entry) => !anchorSet.has(entry.key))
      .map((entry) => {
        let score = Math.random() * 8;
        const blob = `${entry.track.title} ${entry.track.genre} ${entry.albumTitle}`.toLowerCase();

        if (vibeId !== "balanced" && vibe.keywords.test(blob)) {
          score += 14;
        }
        if (
          entry.track.genre &&
          anchorGenres.has(entry.track.genre.toLowerCase())
        ) {
          score += 10;
        }
        if (anchorArtists.has(normalizeKeyPart(entry.track.artist))) {
          score += 6;
        }
        if (medianYear !== null) {
          const y = parseNumericYear(entry.track.year);
          if (y !== null) {
            const diff = Math.abs(y - medianYear);
            if (diff <= 6) score += 8 - diff;
          }
        }
        if (nextExclude.has(entry.key)) {
          score -= 22;
        }
        return { entry, score };
      })
      .sort((a, b) => b.score - a.score);

    const anchorTracks = validSelectedAnchors.map((a) => a.track);
    const remainingNeeded = Math.max(0, targetCount - anchorTracks.length);

    // Spread picks across artists/albums first before doubling up
    const pickedOthers: Track[] = [];
    const artistCounts = new Map<string, number>();
    for (const a of anchorTracks) {
      const ak = normalizeKeyPart(a.artist);
      artistCounts.set(ak, (artistCounts.get(ak) ?? 0) + 1);
    }

    for (const { entry } of scoredPool) {
      if (pickedOthers.length >= remainingNeeded) break;
      const ak = normalizeKeyPart(entry.track.artist);
      if ((artistCounts.get(ak) ?? 0) >= 2) continue;
      artistCounts.set(ak, (artistCounts.get(ak) ?? 0) + 1);
      pickedOthers.push(entry.track);
    }

    if (pickedOthers.length < remainingNeeded) {
      const pickedSet = new Set(
        pickedOthers.map((t) => makeTrackKey(t.title, t.artist)),
      );
      for (const { entry } of scoredPool) {
        if (pickedOthers.length >= remainingNeeded) break;
        if (pickedSet.has(entry.key)) continue;
        pickedSet.add(entry.key);
        pickedOthers.push(entry.track);
      }
    }

    const sequenced = sequenceWithArtistSpacing([
      ...anchorTracks,
      ...pickedOthers,
    ]).slice(0, targetCount);

    const stationTitle = `${vibe.title} · ${stationName || "Study"}`.slice(0, 64);
    const note =
      validSelectedAnchors.length > 0
        ? `Picked ${sequenced.length} songs from your collection around ${validSelectedAnchors
            .map((a) => a.track.title)
            .join(", ")}.`
        : `Picked ${sequenced.length} songs from your Record Shelf for ${vibe.title.toLowerCase()}.`;

    if (options?.isRemix) {
      setExcludedKeys(Array.from(nextExclude));
    } else {
      setExcludedKeys([]);
    }

    return { tracks: sequenced, note, stationTitle };
  };

  const handlePreviewMix = (isRemix = false) => {
    const built = buildCollectionMix({ isRemix });
    if (!built) return;
    triggerOrbReact(3);
    setCuratedTracks(built.tracks);
    setCuratedNote(built.note);
    setCuratedTitle(built.stationTitle);
    setFailedArtIds({});
    setAppendedNotice(false);
    setView("results");
    vinylSfx.playQuizReveal();
  };

  const handleQuickSpinCollection = () => {
    const built = buildCollectionMix({ isRemix: true });
    if (!built) return;
    triggerOrbReact(4);
    onApplyTracks(built.tracks, {
      note: built.note,
      stationTitle: built.stationTitle,
    });
  };

  const orbState: OrbVisualState = isReacting
    ? "react"
    : view === "results"
      ? "ready"
      : "idle";

  const stepVariants = prefersReducedMotion
    ? { initial: { opacity: 1 }, animate: { opacity: 1 }, exit: { opacity: 1 } }
    : {
        initial: { opacity: 0, y: 6 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -4 },
      };

  const anchorKeySet = useMemo(
    () => new Set(validSelectedAnchors.map((a) => a.key)),
    [validSelectedAnchors],
  );

  return (
    <div className="liquid-glass-surface rounded-[26px] overflow-hidden">
      {/* Header Banner */}
      <div className="bento-lavender px-4 py-3.5 sm:px-5 sm:py-4 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            triggerOrbReact();
            setIsOpen((prev) => !prev);
          }}
          aria-expanded={isOpen}
          className="flex items-center gap-3 min-w-0 flex-1 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#171920] rounded-2xl"
        >
          <AuroraOrbGlyph
            size={42}
            orbState={orbState}
            pulseKey={orbPulseKey}
            reducedMotion={prefersReducedMotion}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-display text-sm sm:text-[15px] font-semibold">
                Aurora Orb · Collection Mixer
              </span>
              <span className="text-[11px] font-mono tabular-nums opacity-75">
                {collectionTracks.length} in shelf
              </span>
            </div>
            <p className="text-xs opacity-80 truncate">
              {collectionTracks.length === 0
                ? "Collect albums in the Record Store so Aurora Orb can mix from your library."
                : "Picks only from songs in your collection—choose a vibe or hit Quick Shuffle."}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {collectionTracks.length > 0 && (
            <button
              type="button"
              onClick={handleQuickSpinCollection}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/85 hover:bg-white text-[#171920] text-xs font-semibold whitespace-nowrap shadow-sm transition-colors"
            >
              <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Quick Shuffle</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              triggerOrbReact();
              setIsOpen((prev) => !prev);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#171920] hover:bg-[#25304A] text-white text-xs font-semibold whitespace-nowrap shadow-sm transition-colors"
          >
            <span>{isOpen ? "Hide" : "Customize"}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 opacity-80 transition-transform ${
                isOpen ? "rotate-180" : ""
              }`}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            key="orb-body"
            initial={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 0, height: 0 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 1, height: "auto" }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, height: 0 }
            }
            transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
            className="overflow-hidden"
          >
            <div className="p-4 sm:p-5 space-y-4">
              {collectionTracks.length === 0 ? (
                <div className="rounded-2xl liquid-glass-subtle p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-xs font-semibold text-[var(--ps-ink)]">
                      Your Record Shelf is empty
                    </p>
                    <p className="text-xs text-[var(--ps-muted)]">
                      Aurora Orb only shows and picks songs from your collection. Collect albums in the Record Store or pick a Starter Crate to get started.
                    </p>
                  </div>
                  {onOpenStore && (
                    <button
                      type="button"
                      onClick={onOpenStore}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Browse Record Store</span>
                    </button>
                  )}
                </div>
              ) : (
                <AnimatePresence mode="wait">
                  {view === "setup" ? (
                    <motion.div
                      key="orb-setup"
                      initial={stepVariants.initial}
                      animate={stepVariants.animate}
                      exit={stepVariants.exit}
                      transition={{
                        duration: prefersReducedMotion ? 0 : 0.16,
                      }}
                      className="space-y-4"
                    >
                      {/* 1. Vibe Selection */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--ps-ink)]">
                            1. Pick a study vibe
                          </span>
                          <span className="text-[11px] text-[var(--ps-muted)]">
                            1 tap
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                          {VIBE_OPTIONS.map((vibe) => {
                            const Icon = vibe.icon;
                            const active = selectedVibe === vibe.id;
                            return (
                              <button
                                key={vibe.id}
                                type="button"
                                onClick={() => {
                                  triggerOrbReact(1);
                                  setSelectedVibe(vibe.id);
                                }}
                                aria-pressed={active}
                                className={`text-left px-3 py-2.5 rounded-2xl border transition-all active:scale-[0.98] ${
                                  active
                                    ? "bg-[var(--ps-accent)] border-[var(--ps-accent)] text-[var(--ps-accent-ink)] shadow-sm"
                                    : "liquid-glass-control border-[var(--ps-border)] text-[var(--ps-ink)]"
                                }`}
                              >
                                <div className="flex items-center gap-1.5 text-xs font-semibold leading-tight">
                                  <Icon
                                    className="w-3.5 h-3.5 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">{vibe.title}</span>
                                </div>
                                <div
                                  className={`text-[10px] mt-1 leading-tight line-clamp-1 ${
                                    active
                                      ? "text-[var(--ps-accent-ink)]/85"
                                      : "text-[var(--ps-muted)]"
                                  }`}
                                >
                                  {vibe.hint}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* 2. Optional Anchor Songs (Strictly from Collection) */}
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--ps-ink)]">
                            2. Must-play songs from your shelf{" "}
                            <span className="font-normal text-[var(--ps-muted)]">
                              (optional, up to 3)
                            </span>
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-[var(--ps-muted)]">
                            {validSelectedAnchors.length}/3
                          </span>
                        </div>

                        <div ref={searchBoxRef} className="relative">
                          <div className="relative">
                            <Search
                              className="w-3.5 h-3.5 text-[var(--ps-muted)]/70 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
                              aria-hidden="true"
                            />
                            <input
                              type="text"
                              value={searchQuery}
                              onChange={(e) => {
                                setSearchQuery(e.target.value);
                                setDropdownOpen(true);
                              }}
                              onFocus={() => {
                                if (searchQuery.trim()) setDropdownOpen(true);
                              }}
                              onKeyDown={(e) => {
                                if (
                                  e.key === "Enter" &&
                                  matchingCollectionTracks.length > 0
                                ) {
                                  e.preventDefault();
                                  toggleAnchorKey(
                                    matchingCollectionTracks[0].key,
                                  );
                                  setSearchQuery("");
                                  setDropdownOpen(false);
                                } else if (e.key === "Escape") {
                                  setDropdownOpen(false);
                                }
                              }}
                              placeholder="Filter songs or artists in your collection…"
                              aria-label="Filter songs in your collection"
                              className="w-full rounded-2xl liquid-glass-subtle pl-8 pr-3 py-2 text-xs text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                            />
                          </div>

                          {dropdownOpen && searchQuery.trim().length > 0 && (
                            <div
                              role="listbox"
                              aria-label="Matching collection songs"
                              className="absolute left-0 right-0 z-30 mt-1.5 rounded-2xl liquid-glass-surface shadow-xl max-h-52 overflow-y-auto studio-scroll divide-y divide-[var(--ps-border)]"
                            >
                              {matchingCollectionTracks.length === 0 ? (
                                <p className="px-3.5 py-2.5 text-xs text-[var(--ps-muted)]">
                                  No songs in your collection match &ldquo;
                                  {searchQuery.trim()}&rdquo;.
                                </p>
                              ) : (
                                matchingCollectionTracks.map((entry) => {
                                  const picked = anchorKeySet.has(entry.key);
                                  return (
                                    <button
                                      key={entry.key}
                                      type="button"
                                      role="option"
                                      aria-selected={picked}
                                      onClick={() => {
                                        toggleAnchorKey(entry.key);
                                        setSearchQuery("");
                                        setDropdownOpen(false);
                                      }}
                                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left hover:bg-black/[0.03] transition-colors"
                                    >
                                      <div className="w-7 h-7 rounded-lg overflow-hidden liquid-glass-subtle shrink-0 flex items-center justify-center">
                                        {entry.track.art ? (
                                          <img
                                            src={entry.track.art}
                                            alt=""
                                            referrerPolicy="no-referrer"
                                            className="w-full h-full object-cover"
                                          />
                                        ) : (
                                          <Disc3
                                            className="w-3.5 h-3.5 text-[var(--ps-muted)]"
                                            aria-hidden="true"
                                          />
                                        )}
                                      </div>
                                      <div className="min-w-0 flex-1">
                                        <p className="text-xs font-semibold text-[var(--ps-ink)] truncate">
                                          {entry.track.title}
                                        </p>
                                        <p className="text-[11px] text-[var(--ps-muted)] truncate">
                                          {entry.track.artist} ·{" "}
                                          {entry.albumTitle}
                                        </p>
                                      </div>
                                      <span className="text-[11px] font-semibold text-[var(--ps-ink)] shrink-0">
                                        {picked ? "Picked" : "+ Lock"}
                                      </span>
                                    </button>
                                  );
                                })
                              )}
                            </div>
                          )}
                        </div>

                        {validSelectedAnchors.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {validSelectedAnchors.map((entry) => (
                              <span
                                key={entry.key}
                                className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] text-[11px] font-medium"
                              >
                                <span className="truncate max-w-[180px]">
                                  {entry.track.title}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => toggleAnchorKey(entry.key)}
                                  aria-label={`Remove ${entry.track.title}`}
                                  className="w-4 h-4 rounded-full bg-white/20 hover:bg-white/35 flex items-center justify-center shrink-0"
                                >
                                  <X className="w-2.5 h-2.5" aria-hidden="true" />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}

                        {collectionChips.length > 0 && (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] text-[var(--ps-muted)]">
                                From your Record Shelf
                              </span>
                              {collectionTracks.length > 6 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    triggerOrbReact();
                                    setChipOffset((prev) => prev + 1);
                                  }}
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--ps-muted)] hover:text-[var(--ps-ink)] transition-colors"
                                >
                                  <Shuffle
                                    className="w-3 h-3"
                                    aria-hidden="true"
                                  />
                                  <span>More from shelf</span>
                                </button>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {collectionChips.map((entry) => {
                                const picked = anchorKeySet.has(entry.key);
                                return (
                                  <button
                                    key={entry.key}
                                    type="button"
                                    onClick={() => toggleAnchorKey(entry.key)}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors whitespace-nowrap max-w-full ${
                                      picked
                                        ? "bg-[var(--ps-accent)] text-[var(--ps-accent-ink)]"
                                        : "liquid-glass-control text-[var(--ps-ink)]"
                                    }`}
                                  >
                                    {picked && (
                                      <Check
                                        className="w-3 h-3 shrink-0"
                                        aria-hidden="true"
                                      />
                                    )}
                                    <span className="truncate max-w-[210px]">
                                      {entry.track.artist} —{" "}
                                      {entry.track.title}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* 3. Mix Size & Launch */}
                      <div className="pt-2 border-t border-[var(--ps-border)] flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-medium text-[var(--ps-muted)] mr-1">
                            Length:
                          </span>
                          {[5, 8, 12, 16]
                            .filter(
                              (n, idx) =>
                                idx === 0 || n <= collectionTracks.length + 3,
                            )
                            .map((size) => {
                              const labelCount = Math.min(
                                size,
                                collectionTracks.length,
                              );
                              const active = trackCount === size;
                              return (
                                <button
                                  key={size}
                                  type="button"
                                  onClick={() => {
                                    triggerOrbReact();
                                    setTrackCount(size);
                                  }}
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold tabular-nums transition-colors ${
                                    active
                                      ? "bg-[var(--ps-accent)] text-[var(--ps-accent-ink)]"
                                      : "liquid-glass-control text-[var(--ps-ink)]"
                                  }`}
                                >
                                  {labelCount}
                                </button>
                              );
                            })}
                          {collectionTracks.length > 4 && (
                            <button
                              type="button"
                              onClick={() => {
                                triggerOrbReact();
                                setTrackCount(collectionTracks.length);
                              }}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold tabular-nums transition-colors ${
                                trackCount >= collectionTracks.length
                                  ? "bg-[var(--ps-accent)] text-[var(--ps-accent-ink)]"
                                  : "liquid-glass-control text-[var(--ps-ink)]"
                              }`}
                            >
                              All ({collectionTracks.length})
                            </button>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handlePreviewMix(false)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] whitespace-nowrap"
                          >
                            <Sparkles
                              className="w-3.5 h-3.5"
                              aria-hidden="true"
                            />
                            <span>Preview ({effectiveTargetCount})</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              const built = buildCollectionMix({
                                isRemix: false,
                              });
                              if (!built) return;
                              triggerOrbReact(4);
                              onApplyTracks(built.tracks, {
                                note: built.note,
                                stationTitle: built.stationTitle,
                              });
                            }}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold shadow-sm transition-colors whitespace-nowrap"
                          >
                            <Play
                              className="w-3.5 h-3.5 fill-current"
                              aria-hidden="true"
                            />
                            <span>Spin Mix</span>
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="orb-results"
                      initial={stepVariants.initial}
                      animate={stepVariants.animate}
                      exit={stepVariants.exit}
                      transition={{
                        duration: prefersReducedMotion ? 0 : 0.18,
                      }}
                      className="space-y-3"
                    >
                      <div>
                        <p className="font-display text-base font-semibold text-[var(--ps-ink)]">
                          {curatedTitle}
                        </p>
                        <p className="text-xs text-[var(--ps-muted)]">
                          {curatedNote}
                        </p>
                      </div>

                      <div className="max-h-56 overflow-y-auto studio-scroll rounded-2xl liquid-glass-subtle divide-y divide-[var(--ps-border)] px-3 py-1">
                        {curatedTracks.map((track, idx) => {
                          const artFailed = Boolean(failedArtIds[track.id]);
                          const isAnchor = anchorKeySet.has(
                            makeTrackKey(track.title, track.artist),
                          );
                          return (
                            <div
                              key={`${track.id}-${idx}`}
                              className="flex items-center gap-2.5 py-2"
                            >
                              <span className="w-5 text-[11px] font-mono tabular-nums text-[var(--ps-muted)] text-right shrink-0">
                                {idx + 1}
                              </span>
                              <div className="w-8 h-8 rounded-lg overflow-hidden liquid-glass-control shrink-0 flex items-center justify-center">
                                {track.art && !artFailed ? (
                                  <img
                                    src={track.art}
                                    alt=""
                                    referrerPolicy="no-referrer"
                                    onError={() =>
                                      setFailedArtIds((prev) => ({
                                        ...prev,
                                        [track.id]: true,
                                      }))
                                    }
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <Disc3
                                    className="w-4 h-4 text-[var(--ps-muted)]"
                                    aria-hidden="true"
                                  />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-semibold text-[var(--ps-ink)] truncate">
                                  {track.title}
                                </p>
                                <p className="text-[11px] text-[var(--ps-muted)] truncate">
                                  {track.artist}
                                  {track.album ? ` · ${track.album}` : ""}
                                  {isAnchor ? (
                                    <span className="text-[var(--ps-ink)] font-semibold">
                                      {" · Your pick"}
                                    </span>
                                  ) : null}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {appendedNotice && (
                        <p className="text-xs font-medium text-[var(--ps-ink)]">
                          Added {curatedTracks.length} collection tracks to your
                          tracklist below.
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              vinylSfx.playSoftSwitch();
                              setView("setup");
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-ink)] whitespace-nowrap"
                          >
                            <SlidersHorizontal
                              className="w-3.5 h-3.5"
                              aria-hidden="true"
                            />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePreviewMix(true)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-ink)] whitespace-nowrap"
                          >
                            <RefreshCw
                              className="w-3.5 h-3.5"
                              aria-hidden="true"
                            />
                            <span>Remix</span>
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {allowAppend && (
                            <button
                              type="button"
                              onClick={() => {
                                const linesText = curatedTracks
                                  .map((t) => `${t.artist} - ${t.title}`)
                                  .join("\n");
                                onAppendToRundown(linesText, curatedNote);
                                setAppendedNotice(true);
                              }}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] whitespace-nowrap"
                            >
                              <ListPlus
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                              <span>Add to List</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onApplyTracks(curatedTracks, {
                                note: curatedNote,
                                stationTitle: curatedTitle,
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold shadow-sm transition-colors whitespace-nowrap"
                          >
                            <Play
                              className="w-3.5 h-3.5 fill-current"
                              aria-hidden="true"
                            />
                            <span>Use This Mix</span>
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
