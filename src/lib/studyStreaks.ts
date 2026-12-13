import { getLocalDateKey } from "./recordStore";
import { getShopItemById } from "./studentShop";
import type {
  CollectedAlbum,
  ShopItemId,
  StreakMilestoneDefinition,
  StudySessionRecord,
  StudyStreakState,
  Track,
} from "../types";

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_STORED_DATE_KEYS = 60;
const MAX_CLAIMED_MILESTONES = 32;

export const STREAK_MILESTONES: StreakMilestoneDefinition[] = [
  {
    id: "streak-day-1",
    requiredDays: 1,
    title: "First Spin",
    subtitle: "Complete your first focus session of any duration to light the turntable.",
    badgeLabel: "Day 1",
    coins: 30,
    featureItemId: "visual-eq",
    featureFallbackCoins: 45,
  },
  {
    id: "streak-day-3",
    requiredDays: 3,
    title: "Three-Day Groove",
    subtitle: "Study 3 consecutive days to unlock your first collector LP edition.",
    badgeLabel: "Day 3",
    coins: 50,
    albumReward: {
      title: "Currents",
      artist: "Tame Impala",
      year: "2015",
      genre: "Psychedelic Pop",
      fallbackCollectionId: "milestone-currents-tame-impala",
      editionNote: "Limited Milestone Gatefold Pressing",
      fallbackTracks: [
        "Let It Happen",
        "Nangs",
        "The Moment",
        "Yes I'm Changing",
        "Eventually",
        "The Less I Know the Better",
        "Past Life",
        "Disciples",
        "New Person, Same Old Mistakes",
      ],
    },
    albumFallbackCoins: 60,
  },
  {
    id: "streak-day-5",
    requiredDays: 5,
    title: "Deep Cuts",
    subtitle: "Five straight days earns a colored vinyl pressing upgrade for your deck.",
    badgeLabel: "Day 5",
    coins: 75,
    featureItemId: "vinyl-colors",
    featureFallbackCoins: 60,
  },
  {
    id: "streak-day-7",
    requiredDays: 7,
    title: "One-Week Gold Pressing",
    subtitle: "A full week of daily focus unlocks daylight booth lighting and a classic electronic LP.",
    badgeLabel: "Day 7",
    coins: 100,
    featureItemId: "theme-daylight",
    featureFallbackCoins: 90,
    albumReward: {
      title: "Discovery",
      artist: "Daft Punk",
      year: "2001",
      genre: "Electronic",
      fallbackCollectionId: "milestone-discovery-daft-punk",
      editionNote: "7-Day Gold Streak Pressing",
      fallbackTracks: [
        "One More Time",
        "Aerodynamic",
        "Digital Love",
        "Harder, Better, Faster, Stronger",
        "Crescendolls",
        "Nightvision",
        "Superheroes",
        "High Life",
        "Something About Us",
        "Voyager",
        "Veridis Quo",
        "Too Long",
      ],
    },
    albumFallbackCoins: 60,
  },
  {
    id: "streak-day-14",
    requiredDays: 14,
    title: "Two-Week Crate Collector",
    subtitle: "Two full weeks unlocks the analog Cassette Tape Deck and a coin vault boost.",
    badgeLabel: "Day 14",
    coins: 150,
    featureItemId: "deck-cassette",
    featureFallbackCoins: 120,
  },
  {
    id: "streak-day-21",
    requiredDays: 21,
    title: "21-Day Resident DJ",
    subtitle: "Three weeks builds a real habit — unlock Midnight Dark Mode and an iconic studio album.",
    badgeLabel: "Day 21",
    coins: 200,
    featureItemId: "theme-midnight",
    featureFallbackCoins: 100,
    albumReward: {
      title: "Rumours",
      artist: "Fleetwood Mac",
      year: "1977",
      genre: "Classic Rock",
      fallbackCollectionId: "milestone-rumours-fleetwood-mac",
      editionNote: "21-Day Resident Vinyl Edition",
      fallbackTracks: [
        "Second Hand News",
        "Dreams",
        "Never Going Back Again",
        "Don't Stop",
        "Go Your Own Way",
        "Songbird",
        "The Chain",
        "You Make Loving Fun",
        "Gold Dust Woman",
      ],
    },
    albumFallbackCoins: 60,
  },
  {
    id: "streak-day-30",
    requiredDays: 30,
    title: "30-Day Platinum Studio",
    subtitle: "Mastery tier: unlock the CD Transport Deck, 250 coins, and an all-time jazz study classic.",
    badgeLabel: "Day 30",
    coins: 250,
    featureItemId: "deck-cd",
    featureFallbackCoins: 150,
    albumReward: {
      title: "Kind of Blue",
      artist: "Miles Davis",
      year: "1959",
      genre: "Jazz",
      fallbackCollectionId: "milestone-kind-of-blue-miles-davis",
      editionNote: "30-Day Platinum Audiophile LP",
      fallbackTracks: [
        "So What",
        "Freddie Freeloader",
        "Blue in Green",
        "All Blues",
        "Flamenco Sketches",
      ],
    },
    albumFallbackCoins: 60,
  },
];

export const VALID_MILESTONE_IDS = new Set(STREAK_MILESTONES.map((m) => m.id));

export function createDefaultStreakState(): StudyStreakState {
  return {
    currentStreak: 0,
    longestStreak: 0,
    lastStudyDateKey: null,
    studiedDateKeys: [],
    claimedMilestoneIds: [],
  };
}

export function isValidDateKey(value: unknown): value is string {
  return typeof value === "string" && DATE_KEY_PATTERN.test(value);
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  if (!isValidDateKey(dateKey)) return getLocalDateKey();
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  const year = dt.getFullYear();
  const month = String(dt.getMonth() + 1).padStart(2, "0");
  const day = String(dt.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getYesterdayDateKey(todayKey = getLocalDateKey()): string {
  return shiftDateKey(todayKey, -1);
}

export function formatShortWeekdayLabel(dateKey: string): {
  weekday: string;
  dayNumber: string;
} {
  if (!isValidDateKey(dateKey)) {
    return { weekday: "—", dayNumber: "" };
  }
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const weekday = dt.toLocaleDateString(undefined, { weekday: "short" }).slice(0, 3);
  return { weekday, dayNumber: String(d) };
}

export function sanitizeStreakState(raw: unknown): StudyStreakState {
  if (!raw || typeof raw !== "object") {
    return createDefaultStreakState();
  }
  const rec = raw as Record<string, unknown>;
  const rawLast = isValidDateKey(rec.lastStudyDateKey) ? rec.lastStudyDateKey : null;
  const studiedSet = new Set<string>();
  if (Array.isArray(rec.studiedDateKeys)) {
    for (const item of rec.studiedDateKeys) {
      if (isValidDateKey(item)) {
        studiedSet.add(item);
      }
    }
  }
  if (rawLast) {
    studiedSet.add(rawLast);
  }
  const studiedDateKeys = Array.from(studiedSet)
    .sort()
    .slice(-MAX_STORED_DATE_KEYS);

  const claimedSet = new Set<string>();
  if (Array.isArray(rec.claimedMilestoneIds)) {
    for (const item of rec.claimedMilestoneIds) {
      if (typeof item === "string" && VALID_MILESTONE_IDS.has(item)) {
        claimedSet.add(item);
      }
      if (claimedSet.size >= MAX_CLAIMED_MILESTONES) break;
    }
  }

  const rawCurrent =
    typeof rec.currentStreak === "number" && Number.isFinite(rec.currentStreak)
      ? Math.max(0, Math.min(3650, Math.floor(rec.currentStreak)))
      : 0;
  const rawLongest =
    typeof rec.longestStreak === "number" && Number.isFinite(rec.longestStreak)
      ? Math.max(0, Math.min(3650, Math.floor(rec.longestStreak)))
      : 0;

  return {
    currentStreak: rawCurrent,
    longestStreak: Math.max(rawLongest, rawCurrent),
    lastStudyDateKey: rawLast,
    studiedDateKeys,
    claimedMilestoneIds: Array.from(claimedSet),
  };
}

/**
 * If an account existed before daily streak tracking launched, infer recent consecutive streak
 * from their completed study session timestamps (read-only backfill until next write).
 */
export function mergeStreakWithSessionHistory(
  rawState: StudyStreakState,
  sessions: readonly StudySessionRecord[],
  todayKey = getLocalDateKey(),
): StudyStreakState {
  const clean = sanitizeStreakState(rawState);
  if (clean.lastStudyDateKey !== null || clean.studiedDateKeys.length > 0) {
    return clean;
  }
  const completedDates = new Set<string>();
  for (const s of sessions) {
    if (s.status !== "completed" || !Number.isFinite(s.completedAtMs)) continue;
    completedDates.add(getLocalDateKey(new Date(s.completedAtMs)));
  }
  if (completedDates.size === 0) return clean;

  const sortedDates = Array.from(completedDates).sort().slice(-MAX_STORED_DATE_KEYS);
  const lastStudyDateKey = sortedDates[sortedDates.length - 1] ?? null;

  // Walk backwards from most recent completed date to measure trailing run
  let run = 0;
  if (lastStudyDateKey) {
    let cursor = lastStudyDateKey;
    while (completedDates.has(cursor) && run < 3650) {
      run += 1;
      cursor = shiftDateKey(cursor, -1);
    }
  }

  const yesterdayKey = getYesterdayDateKey(todayKey);
  const effectiveCurrent =
    lastStudyDateKey === todayKey || lastStudyDateKey === yesterdayKey ? run : 0;

  return {
    currentStreak: effectiveCurrent,
    longestStreak: Math.max(clean.longestStreak, run),
    lastStudyDateKey,
    studiedDateKeys: sortedDates,
    claimedMilestoneIds: clean.claimedMilestoneIds,
  };
}

export interface EffectiveStreakSummary {
  activeStreak: number;
  longestStreak: number;
  bestAchievedStreak: number;
  studiedToday: boolean;
  isAtRisk: boolean;
  lastStudyDateKey: string | null;
  studiedDateKeys: string[];
  claimedMilestoneIds: string[];
}

export function computeEffectiveStreak(
  state: StudyStreakState,
  todayKey = getLocalDateKey(),
): EffectiveStreakSummary {
  const clean = sanitizeStreakState(state);
  const yesterdayKey = getYesterdayDateKey(todayKey);
  const studiedToday =
    clean.lastStudyDateKey === todayKey || clean.studiedDateKeys.includes(todayKey);
  const studiedYesterday =
    clean.lastStudyDateKey === yesterdayKey ||
    clean.studiedDateKeys.includes(yesterdayKey);

  let activeStreak = 0;
  if (studiedToday) {
    activeStreak = Math.max(1, clean.currentStreak);
  } else if (studiedYesterday) {
    activeStreak = Math.max(1, clean.currentStreak);
  }

  const bestAchievedStreak = Math.max(activeStreak, clean.longestStreak);

  return {
    activeStreak,
    longestStreak: bestAchievedStreak,
    bestAchievedStreak,
    studiedToday,
    isAtRisk: !studiedToday && studiedYesterday && activeStreak > 0,
    lastStudyDateKey: clean.lastStudyDateKey,
    studiedDateKeys: clean.studiedDateKeys,
    claimedMilestoneIds: clean.claimedMilestoneIds,
  };
}

export function advanceStreakForStudyCompletion(
  state: StudyStreakState,
  todayKey = getLocalDateKey(),
): StudyStreakState {
  const clean = sanitizeStreakState(state);
  const yesterdayKey = getYesterdayDateKey(todayKey);
  const studiedSet = new Set(clean.studiedDateKeys);
  const alreadyStudiedToday =
    clean.lastStudyDateKey === todayKey || studiedSet.has(todayKey);

  let nextCurrent = clean.currentStreak;
  if (alreadyStudiedToday) {
    nextCurrent = Math.max(1, clean.currentStreak);
  } else if (
    clean.lastStudyDateKey === yesterdayKey ||
    studiedSet.has(yesterdayKey)
  ) {
    nextCurrent = Math.max(1, clean.currentStreak) + 1;
  } else {
    nextCurrent = 1;
  }

  studiedSet.add(todayKey);
  const studiedDateKeys = Array.from(studiedSet)
    .sort()
    .slice(-MAX_STORED_DATE_KEYS);

  return {
    currentStreak: nextCurrent,
    longestStreak: Math.max(clean.longestStreak, nextCurrent),
    lastStudyDateKey: todayKey,
    studiedDateKeys,
    claimedMilestoneIds: clean.claimedMilestoneIds,
  };
}

export interface Last7DayItem {
  dateKey: string;
  weekday: string;
  dayNumber: string;
  completed: boolean;
  isToday: boolean;
}

export function getLast7DaysActivity(
  state: StudyStreakState,
  todayKey = getLocalDateKey(),
): Last7DayItem[] {
  const clean = sanitizeStreakState(state);
  const studiedSet = new Set(clean.studiedDateKeys);
  if (clean.lastStudyDateKey) studiedSet.add(clean.lastStudyDateKey);

  const days: Last7DayItem[] = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const key = shiftDateKey(todayKey, offset);
    const { weekday, dayNumber } = formatShortWeekdayLabel(key);
    days.push({
      dateKey: key,
      weekday,
      dayNumber,
      completed: studiedSet.has(key),
      isToday: key === todayKey,
    });
  }
  return days;
}

export function getMilestoneById(
  milestoneId: string,
): StreakMilestoneDefinition | undefined {
  return STREAK_MILESTONES.find((m) => m.id === milestoneId);
}

export function isMilestoneUnlocked(
  milestone: StreakMilestoneDefinition,
  summary: EffectiveStreakSummary,
): boolean {
  return summary.bestAchievedStreak >= milestone.requiredDays;
}

export function isMilestoneClaimed(
  milestone: StreakMilestoneDefinition,
  claimedIds: readonly string[],
): boolean {
  return claimedIds.includes(milestone.id);
}

export function getUnclaimedMilestoneCount(
  state: StudyStreakState,
  todayKey = getLocalDateKey(),
): number {
  const summary = computeEffectiveStreak(state, todayKey);
  return STREAK_MILESTONES.filter(
    (m) =>
      isMilestoneUnlocked(m, summary) &&
      !isMilestoneClaimed(m, summary.claimedMilestoneIds),
  ).length;
}

export function getNextPendingMilestone(
  state: StudyStreakState,
  todayKey = getLocalDateKey(),
): StreakMilestoneDefinition | null {
  const summary = computeEffectiveStreak(state, todayKey);
  const nextUnclaimed = STREAK_MILESTONES.find(
    (m) => !isMilestoneClaimed(m, summary.claimedMilestoneIds),
  );
  return nextUnclaimed ?? null;
}

export interface ResolvedMilestoneRewardSummary {
  coinsToAward: number;
  unlockFeatureId: ShopItemId | null;
  unlockFeatureTitle: string | null;
  featureConvertedToCoins: boolean;
  grantsAlbum: boolean;
  albumConvertedToCoins: boolean;
}

export function resolveMilestoneRewardPlan(
  milestone: StreakMilestoneDefinition,
  unlockedItems: readonly ShopItemId[],
  collectedAlbums: readonly CollectedAlbum[],
): ResolvedMilestoneRewardSummary {
  let coinsToAward = milestone.coins;
  let unlockFeatureId: ShopItemId | null = null;
  let unlockFeatureTitle: string | null = null;
  let featureConvertedToCoins = false;

  if (milestone.featureItemId) {
    const shopItem = getShopItemById(milestone.featureItemId);
    if (unlockedItems.includes(milestone.featureItemId)) {
      coinsToAward += milestone.featureFallbackCoins ?? shopItem?.price ?? 50;
      featureConvertedToCoins = true;
    } else {
      unlockFeatureId = milestone.featureItemId;
      unlockFeatureTitle = shopItem?.title ?? milestone.featureItemId;
    }
  }

  let grantsAlbum = false;
  let albumConvertedToCoins = false;

  if (milestone.albumReward) {
    const targetArtist = milestone.albumReward.artist.trim().toLowerCase();
    const targetTitle = milestone.albumReward.title.trim().toLowerCase();
    const alreadyOwnedFull = collectedAlbums.some(
      (a) =>
        a.isFullAlbum &&
        a.artist.trim().toLowerCase() === targetArtist &&
        a.title.trim().toLowerCase() === targetTitle,
    );
    if (alreadyOwnedFull) {
      coinsToAward += milestone.albumFallbackCoins ?? 60;
      albumConvertedToCoins = true;
    } else {
      grantsAlbum = true;
    }
  }

  return {
    coinsToAward,
    unlockFeatureId,
    unlockFeatureTitle,
    featureConvertedToCoins,
    grantsAlbum,
    albumConvertedToCoins,
  };
}

export function buildFallbackTracksForMilestoneAlbum(
  milestone: StreakMilestoneDefinition,
): Track[] {
  const seed = milestone.albumReward;
  if (!seed) return [];
  return seed.fallbackTracks.map((trackTitle, idx) => ({
    id: `milestone-${milestone.id}-trk-${idx + 1}`,
    title: trackTitle,
    artist: seed.artist,
    album: seed.title,
    year: seed.year,
    genre: seed.genre,
    art: null,
    preview: null,
  }));
}
