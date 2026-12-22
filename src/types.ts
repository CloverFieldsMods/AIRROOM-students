export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  year: string;
  genre: string;
  art: string | null;
  preview: string | null;
  youtubeId?: string | null;
  youtubeCandidates?: string[];
  isLocalFile?: boolean;
  matched?: boolean;
  durationSec?: number | null;
  requestNote?: string;
}

export interface PlaylistResponse {
  name: string;
  tracks: Track[];
  sourceNote?: string;
  partialNotice?: string;
}

export type HostVoiceName =
  | "Charon"
  | "Zephyr"
  | "Puck"
  | "Kore"
  | "Fenrir"
  | "Aria"
  | "Jenny"
  | "Steffan"
  | "Sonia"
  | "Ryan"
  | "Natasha"
  | "William";

export interface HostPersona {
  name: string;
  persona: string;
  voice: HostVoiceName;
  speed?: number;
  pitch?: number;
}

export type HostDuo = [HostPersona, HostPersona];

export interface BanterTurn {
  host: string;
  slot?: "A" | "B";
  text: string;
  speechText?: string;
}

export interface BreakSource {
  title: string;
  url: string;
}

export type BreakKind = "intro" | "break" | "outro" | "station-id";

export interface BreakResponse {
  turns: BanterTurn[];
  audio: string | null;
  mimeType: string | null;
  kind?: BreakKind;
  deepDive?: boolean;
  sources?: BreakSource[];
  ttsError?: string;
  ttsQuotaExceeded?: boolean;
}

export type BanterMode = "every" | "three" | "chill";

export type PlaybackPhase =
  | "idle"
  | "loading-break"
  | "playing-break"
  | "playing-track";

export type PlayerDeckMode = "vinyl" | "cassette" | "cd";

export type StudioThemePreset =
  | "auto"
  | "pastel-glass"
  | "midnight-booth"
  | "warm-analog"
  | "mint-studio";

export type EqualizerStyle = "bars" | "mirrored" | "minimal";

export type HostFormat = "duo" | "solo";

export type BanterLength = "short" | "balanced" | "deep";

export type VinylPressingType = "liquid" | "splatter" | "color";

export type VinylPressingTier =
  | "black"
  | "color"
  | "translucent"
  | "splatter"
  | "liquid";

export type VinylSplatterStyle = "starburst" | "streaks" | "speckled" | "multicolor";

export type VinylPatternType =
  | "solid"
  | "marble"
  | "swirl"
  | "split"
  | "pinwheel"
  | "color-in-color"
  | "splatter"
  | "snowflake"
  | "picture-disc"
  | "liquid";

export type VinylFinishType =
  | "opaque"
  | "translucent"
  | "clear"
  | "smoke"
  | "frosted"
  | "milky"
  | "metallic";

export interface PressingVariant {
  id: string;
  label: string;
  pressingType: VinylPressingType | null;
  tier?: VinylPressingTier;
  primaryHex: string;
  secondaryHex: string | null;
  colors?: string[] | null;
  patternType?: VinylPatternType | null;
  finish?: VinylFinishType | null;
  splatterColors?: string[] | null;
  splatterStyle?: VinylSplatterStyle | null;
  isTranslucent?: boolean;
  format: string;
  vaultTag: string | null;
  artUrl: string | null;
  pressingPhotoUrl?: string | null;
  pictureDiscUrl?: string | null;
  source: string;
}

export interface DiscArtMetadata {
  discArtUrl: string | null;
  pressingPhotoUrl?: string | null;
  pictureDiscUrl?: string | null;
  vinylColorHex: string | null;
  vinylSecondaryHex?: string | null;
  colors?: string[] | null;
  patternType?: VinylPatternType | null;
  finish?: VinylFinishType | null;
  splatterColors?: string[] | null;
  splatterStyle?: VinylSplatterStyle | null;
  isTranslucent?: boolean;
  vinylColorLabel: string | null;
  pressingType?: VinylPressingType | null;
  pressingFormat: string | null;
  source: "discogs" | "musicbrainz" | "web-search" | null;
  variants?: PressingVariant[];
}

export interface CallInNote {
  id: string;
  callerName: string;
  audioDataUrl: string;
  mimeType: string;
  durationSec: number;
  transcript: string;
  targetTrackId: "NEXT" | string;
  createdAt: number;
  aired?: boolean;
}

export interface ClockWeatherContext {
  timeLabel: string;
  daypart: "late night" | "early morning" | "morning" | "afternoon" | "evening";
  weatherSummary?: string;
  temperatureLabel?: string;
}

export type VinylColorMode =
  | "auto"
  | "black"
  | "album"
  | "liquid"
  | "splatter"
  | "ruby"
  | "cobalt"
  | "mint"
  | "amber"
  | "cream"
  | "clear";

export type ShowcaseMood =
  | "album"
  | "warm-night"
  | "listening-bar"
  | "vinyl-gold"
  | "gallery";

export type ShowFormat =
  | "hangout"
  | "crate-diggers"
  | "midnight-lounge"
  | "deep-cuts";

export type ShelfFinishId = "walnut" | "oak" | "ash" | "slate";

export interface StudioSettings {
  stationName: string;
  stationFrequency: string;
  stationTagline: string;
  deckMode: PlayerDeckMode;
  vinylColorMode: VinylColorMode;
  themePreset: StudioThemePreset;
  customAccent: string | null;
  eqStyle: EqualizerStyle;
  hostFormat: HostFormat;
  banterLength: BanterLength;
  customVibePrompt: string;
  fadeSeconds: number;
  musicVolume: number;
  voiceVolume: number;
  sfxIntroEnabled: boolean;
  sfxChimeEnabled: boolean;
  sfxNeedleEnabled: boolean;
  sfxAirhornEnabled: boolean;
  sfxScratchEnabled: boolean;
  sfxSweepEnabled: boolean;
  youtubeFullSongs: boolean;
  localWeatherInBreaks: boolean;
  headphoneSafetyEnabled: boolean;
  studyCheckInsInBreaks?: boolean;
  unlimitedCustomCrates?: boolean;
  showcaseMood?: ShowcaseMood;
  showcaseDeskClock?: boolean;
  showFormat?: ShowFormat;
  shelfFinish?: ShelfFinishId;
}

export interface StudyBreakContext {
  courseTitle?: string | null;
  daysUntilExam?: number | null;
  timerPhase?: StudyTimerPhase;
  elapsedMinutes?: number;
  remainingMinutes?: number;
  totalMinutes?: number;
  completedBlocks?: number;
  currentStreak?: number;
  favoriteArtists?: string[];
  favoriteGenres?: string[];
  isOwnedAlbum?: boolean;
  vinylPressingLabel?: string | null;
  sleeveNote?: string | null;
}

export interface CoopTimerState {
  phase: StudyTimerPhase;
  durationMinutes: number;
  remainingSec: number;
  endsAtMs: number | null;
  courseTitle?: string | null;
  updatedAt: number;
}

export interface CoopParticipant {
  participantId: string;
  label: string;
  courseTag: string | null;
  role: "host" | "listener";
  status: "focusing" | "paused" | "idle";
  joinedAt: number;
}

export interface ShareSnapshotPayload {
  id?: string;
  createdAt?: number;
  showName: string;
  banterMode: BanterMode;
  tracks: Track[];
  hosts: HostDuo;
  settings: StudioSettings;
  selectedPressings?: Record<string, PressingVariant>;
  jCardNote?: string;
}

export interface LiveRoomState {
  roomId: string;
  showName: string;
  banterMode: BanterMode;
  tracks: Track[];
  currentIndex: number;
  phase: PlaybackPhase;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  turns: BanterTurn[];
  activeTurnIndex: number;
  hosts: HostDuo;
  settings: StudioSettings;
  selectedPressings?: Record<string, PressingVariant>;
  statusLine?: string;
  listenerCount: number;
  isPublic?: boolean;
  isServerManaged?: boolean;
  vibeTag?: string;
  trackStartedAt?: number;
  coopTimer?: CoopTimerState | null;
  participants?: CoopParticipant[];
  updatedAt: number;
}

export interface PublicRoomSummary {
  roomId: string;
  showName: string;
  hostLabel: string;
  currentTrack: {
    title: string;
    artist: string;
    art: string | null;
  } | null;
  listenerCount: number;
  isServerManaged: boolean;
  vibeTag?: string;
  updatedAt: number;
}

export interface RecordedMixSegment {
  id: string;
  kind:
    | "sfx-intro"
    | "sfx-chime"
    | "sfx-outro"
    | "sfx-airhorn"
    | "sfx-scratch"
    | "sfx-sweep"
    | "break"
    | "track";
  label: string;
  audioUrl?: string;
  playedDurationSec?: number;
  playbackRate?: number;
  fadeIn?: boolean;
  fadeOut?: boolean;
  includeNeedleDrop?: boolean;
  includeTonearmLift?: boolean;
  recordedAt: number;
}

export interface TransitionBridgeContext {
  mode: "now-playing" | "paired";
  fromTrackId: string;
  toTrackId: string;
  fromTitle: string;
  fromArtist: string;
  toTitle: string;
  toArtist: string;
}

export interface SavedStation {
  id: string;
  name: string;
  savedAt: number;
  showName: string;
  banterMode: BanterMode;
  tracks: Track[];
  hosts: HostDuo;
  settings: StudioSettings;
}

export type MiniBroadcastAction =
  | "toggle-play"
  | "cycle-deck"
  | "timer-start"
  | "timer-pause"
  | "timer-resume"
  | "timer-reset"
  | "timer-abandon"
  | "timer-cycle-preset"
  | "dock"
  | "close";

export interface MiniBroadcastPalette {
  canvas: string;
  cloud1?: string;
  cloud2?: string;
  cloud3?: string;
  ink: string;
  muted: string;
  accent: string;
  accentInk: string;
  accent2: string;
  border: string;
  glow: string;
  progressFrom: string;
  progressTo: string;
  isDarkAmbient: boolean;
}

export interface MiniBroadcastStudyTimer {
  phase: StudyTimerPhase;
  selectedMinutes: number;
  remainingSeconds: number;
  rewardPreview: number;
  lastEarnedCoins: number;
  courseTitle: string | null;
  isSyncedToHost: boolean;
}

export interface MiniBroadcastState {
  stationName: string;
  stationFrequency: string;
  deckMode: PlayerDeckMode;
  vinylColorMode: VinylColorMode;
  themePreset?: StudioThemePreset;
  discArtUrl: string | null;
  pictureDiscUrl?: string | null;
  vinylColorHex: string | null;
  vinylSecondaryHex?: string | null;
  colors?: string[] | null;
  patternType?: VinylPatternType | null;
  finish?: VinylFinishType | null;
  splatterColors?: string[] | null;
  splatterStyle?: VinylSplatterStyle | null;
  isTranslucent?: boolean;
  pressingType?: VinylPressingType | null;
  trackTitle: string;
  trackArtist: string;
  trackAlbum: string;
  trackYear: string;
  trackArt: string | null;
  trackIndex: number;
  totalTracks: number;
  phase: PlaybackPhase;
  isPlaying: boolean;
  isRecordSpinning: boolean;
  currentTime: number;
  duration: number;
  activeHostSlot: "A" | "B" | null;
  activeHostName: string | null;
  liveLine: string | null;
  statusText: string;
  isOnAir: boolean;
  studyTimer?: MiniBroadcastStudyTimer;
  palette: MiniBroadcastPalette;
}

export interface AirroomDesktopBridge {
  isDesktop: boolean;
  platform: string;
  openConfigFolder?: () => Promise<string>;
  setFullScreen?: (enabled: boolean) => Promise<boolean>;
  watchPlayer?: {
    loadAndPlay: (videoId: string, volume: number) => Promise<boolean>;
    play: () => Promise<void>;
    pause: () => Promise<void>;
    stop: () => Promise<void>;
    seekTo: (seconds: number) => Promise<void>;
    setVolume: (volume: number) => Promise<void>;
    onEvent: (
      listener: (event: {
        videoId: string;
        state: "playing" | "paused" | "ended" | "error";
        currentTime: number;
        duration: number;
      }) => void,
    ) => () => void;
  };
  miniPlayer?: {
    open: () => Promise<boolean>;
    close: (focusMain?: boolean) => Promise<void>;
    sendState: (state: MiniBroadcastState) => void;
    onState: (listener: (state: MiniBroadcastState) => void) => () => void;
    sendAction: (action: MiniBroadcastAction) => void;
    onAction: (listener: (action: MiniBroadcastAction) => void) => () => void;
    onClosed: (listener: () => void) => () => void;
  };
}

export type StudyTimerPhase = "idle" | "running" | "paused" | "completed";

export type ShopCategory = "decks" | "themes" | "ai";

export type ShopItemId =
  | "deck-cassette"
  | "deck-cd"
  | "vinyl-special"
  | "vinyl-colors"
  | "theme-midnight"
  | "theme-daylight"
  | "visual-accents"
  | "visual-eq"
  | "ai-banter"
  | "ai-orb"
  | "ai-voices"
  | "ai-autodj";

export interface ShopItem {
  id: ShopItemId;
  category: ShopCategory;
  title: string;
  description: string;
  price: number;
  previewSwatches?: string[];
  badgeText?: string;
}

export interface StudentCourse {
  id: string;
  code: string;
  title: string;
  examDateIso: string | null;
  colorIndex: number;
  createdAtMs: number;
}

export interface SleeveMilestoneStamp {
  id: string;
  stampedAtMs: number;
  durationMinutes: number;
  courseTitle: string;
  examDateIso: string | null;
  isCoOp?: boolean;
}

export interface StudySessionRecord {
  id: string;
  uid: string;
  durationMinutes: number;
  coinsEarned: number;
  status: "completed" | "abandoned";
  completedAtMs: number;
  courseId?: string | null;
  courseTitle?: string | null;
  examDateIso?: string | null;
  albumId?: string | null;
  albumTitle?: string | null;
  albumArtist?: string | null;
  coopRoomId?: string | null;
  coopPeerCount?: number;
  coopBonusCoins?: number;
  startedHour?: number | null;
}

export interface StudentTasteProfile {
  topGenres: string[];
  topArtists: string[];
  preferredDecades: string[];
  recentSeeds: string[];
}

export interface LockedWildcardAlbum {
  collectionId: string;
  title: string;
  artist: string;
  year: string;
  genre: string;
  art: string | null;
  trackCount: number;
}

export interface DailyStoreState {
  dateKey: string;
  purchasedOfferIds: string[];
  wildcardUsedDate: string | null;
  lockedWildcard?: LockedWildcardAlbum | null;
  manualRefreshCount?: number;
}

export interface AlbumPressingSpec {
  pressingType: VinylPressingType | null;
  primaryHex: string;
  secondaryHex: string | null;
  colors?: string[] | null;
  patternType?: VinylPatternType | null;
  finish?: VinylFinishType | null;
  splatterColors: string[] | null;
  splatterStyle: VinylSplatterStyle | null;
  isTranslucent: boolean;
  editionLabel: string;
  pictureDiscUrl?: string | null;
}

export interface RecordStoreArtistResult {
  artistId: string;
  name: string;
  genre: string;
  art: string | null;
}

export interface RecordStoreOffer {
  offerId: string;
  collectionId: string;
  title: string;
  artist: string;
  year: string;
  genre: string;
  art: string | null;
  trackCount: number;
  tracks: Track[];
  pressing: AlbumPressingSpec;
  variants?: PressingVariant[];
  price: number;
  rationale: string;
  isWildcardSlot?: boolean;
}

export interface RecordStoreSingleResult {
  offer: RecordStoreOffer;
  track: Track;
}

export type CollectedAlbumSource =
  | "daily-pick"
  | "wildcard"
  | "starter-playlist"
  | "single-tracks"
  | "streak-milestone"
  | "winter-gift"
  | "promo-custom";

export interface DailyStorePurchaseSignal {
  collectionId?: string;
  title: string;
  artist: string;
  genre?: string;
  year?: string;
  source?: CollectedAlbumSource;
  isFullAlbum?: boolean;
  purchasedAtMs?: number;
}

export interface DailyStoreLibrarySignal {
  artists: string[];
  genres: string[];
  albums: Array<{ title: string; artist: string; genre?: string; year?: string }>;
  recentTracks: string[];
}

export interface CollectedAlbum {
  id: string;
  uid: string;
  collectionId: string;
  title: string;
  artist: string;
  year: string;
  genre: string;
  art: string | null;
  trackCount: number;
  totalAlbumTracks: number;
  tracks: Track[];
  pressing: AlbumPressingSpec;
  customPressings?: AlbumPressingSpec[];
  unlockedPressingTiers: VinylPressingTier[];
  isFullAlbum: boolean;
  pricePaid: number;
  source: CollectedAlbumSource;
  isPinned: boolean;
  shelfOrder: number;
  personalNote: string;
  milestoneStamps?: SleeveMilestoneStamp[];
  purchasedAtMs: number;
}

export interface StudyStreakState {
  currentStreak: number;
  longestStreak: number;
  lastStudyDateKey: string | null;
  studiedDateKeys: string[];
  claimedMilestoneIds: string[];
}

export interface StreakMilestoneAlbumSeed {
  title: string;
  artist: string;
  year: string;
  genre: string;
  fallbackCollectionId: string;
  fallbackTracks: string[];
  editionNote: string;
}

export interface StreakMilestoneDefinition {
  id: string;
  requiredDays: number;
  title: string;
  subtitle: string;
  badgeLabel: string;
  coins: number;
  featureItemId?: ShopItemId;
  featureFallbackCoins?: number;
  albumReward?: StreakMilestoneAlbumSeed;
  albumFallbackCoins?: number;
}

export interface StudentSecurityChallenge {
  question: string;
  answerSalt: string;
  answerHash: string;
}

export interface StudentAccountUser {
  uid: string;
  email: string;
  displayName: string;
}

export interface StudentProfile {
  uid: string;
  displayName: string;
  coins: number;
  totalStudyMinutes: number;
  completedSessions: number;
  unlockedItems: ShopItemId[];
  settings: StudioSettings;
  tasteProfile: StudentTasteProfile;
  dailyStoreState: DailyStoreState;
  streakState: StudyStreakState;
  hasPickedStarterPlaylist: boolean;
  courses: StudentCourse[];
  securityChallenge?: StudentSecurityChallenge | null;
  betaTesterUsed?: boolean;
  playlist2026Used?: boolean;
}

export type AmbientChannelId =
  | "rain"
  | "coffee-shop"
  | "vinyl-crackle"
  | "library"
  | "fireplace";

export interface AmbientChannelState {
  enabled: boolean;
  volume: number;
}

export interface AmbientMixerConfig {
  enabled: boolean;
  masterVolume: number;
  channels: Record<AmbientChannelId, AmbientChannelState>;
}

export interface WeeklyCourseBreakdownItem {
  courseTitle: string;
  minutes: number;
  sessions: number;
  examDateIso: string | null;
  daysUntilExam: number | null;
}

export interface WeeklyDayBucket {
  dateKey: string;
  dayLabel: string;
  minutes: number;
  sessions: number;
}

export interface WeeklyWrappedSummary {
  weekRangeLabel: string;
  totalMinutes: number;
  previousWeekMinutes: number;
  totalSessions: number;
  coinsEarned: number;
  coopMinutes: number;
  coopSessions: number;
  currentStreak: number;
  peakWindowLabel: string;
  peakHour: number | null;
  topCourse: WeeklyCourseBreakdownItem | null;
  courses: WeeklyCourseBreakdownItem[];
  topAlbum: {
    title: string;
    artist: string;
    art: string | null;
    minutes: number;
    sessions: number;
  } | null;
  dailyBuckets: WeeklyDayBucket[];
  upcomingExams: Array<{
    courseTitle: string;
    examDateIso: string;
    daysLeft: number;
  }>;
}

export interface WeeklyWrappedAiInsights {
  headline: string;
  archetypeTitle: string;
  archetypeTagline: string;
  momentumNote: string;
  examStrategyTip: string;
  soundtrackReflection: string;
  nextWeekGoal: string;
}




