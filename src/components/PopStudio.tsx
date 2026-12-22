import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, Reorder, motion, useReducedMotion } from "motion/react";
import {
  ArrowDown,
  ArrowUp,
  AudioLines,
  Bookmark,
  CassetteTape,
  Check,
  Coins,
  Disc,
  Disc3,
  Eye,
  EyeOff,
  Globe2,
  GripVertical,
  Headphones,
  Infinity as InfinityIcon,
  Library,
  ListMusic,
  Lock,
  LogIn,
  LogOut,
  Maximize2,
  Moon,
  PanelRightOpen,
  Pause,
  PictureInPicture2,
  Play,
  Plus,
  Radio,
  Repeat,
  RotateCcw,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Users,
  Volume2,
  VolumeX,
  X,
  Youtube,
} from "lucide-react";
import {
  DEFAULT_AMBIENT_PALETTE,
  extractAlbumPalette,
  type AlbumPalette,
} from "../lib/albumPalette";
import {
  DEFAULT_HOST_DUO,
  computeBrowserSpeechProsody,
  getVoiceOption,
  humanizeSpokenCueText,
  pickBrowserSpeechDuo,
  pickLocalBrowserSpeechVoice,
  sanitizeHostDuo,
} from "../lib/hosts";
import {
  FREE_CUSTOM_PLAYLIST_LIMIT,
  createSavedStationEntry,
  sanitizePortableTracks,
} from "../lib/savedStations";
import { decodeSharedStationFromHash } from "../lib/stationShare";
import {
  DEFAULT_STUDIO_SETTINGS,
  loadStudioSettings,
  resolveStudioPalette,
  saveStudioSettings,
} from "../lib/studioSettings";
import { readMigratedBrowserStorage } from "../lib/storageMigration";
import {
  CLASSIC_BLACK_PRESSING,
  PRESSING_TIER_META,
  PRESSING_TIER_ORDER,
  SINGLE_TRACK_PRICE,
  buildDailyStorePersonalizationSignals,
  calculateAlbumDiscount,
  classifyPressingTier,
  clearCachedDailyStore,
  extractOwnedLibraryTracks,
  findMatchingCollectedAlbum,
  getLocalDateKey,
  getNextLockedPressingTier,
  groupTracksIntoStarterAlbums,
  isSameAlbumIdentity,
  isSamePressingSpec,
  isTrackOwnedInAlbum,
  isTrackOwnedInLibrary,
  loadCachedDailyStore,
  MAX_DAILY_STORE_MANUAL_REFRESHES,
  MAX_PINNED_SHELF_ALBUMS,
  mergeTracksIntoTasteProfile,
  normalizeAlbumLookupKey,
  normalizeLibraryTrackKey,
  pickAutoDjLibraryTracks,
  pressingVariantToSpec,
  reorderShelfAlbums,
  resolveTrackPressingAccess,
  sanitizeDailyStoreState,
  saveCachedDailyStore,
  searchOwnedLibraryTracks,
  sortUnlockedPressingTiers,
} from "../lib/recordStore";
import {
  BETA_BEA_SINGLE_ALBUM_ID,
  findExistingBeaAlbum,
  parseBetaVinylPromoCode,
  type BetaVinylPromoMode,
} from "../lib/betaCustomVinyl";
import {
  MAX_PLAYLIST_DISC_TRACKS,
  applyPlaylistCustomCoverToTrack,
  applyPlaylistCustomCoverToTracks,
  isPlaylist2026PromoCode,
  isPlaylistCustomDiscAlbum,
} from "../lib/playlistCustomDisc";
import {
  PRESET_SECURITY_QUESTIONS,
  batchReorderCloudCollectedAlbums,
  claimCloudStreakMilestone,
  claimCloudWinterGift,
  createDefaultStudentProfile,
  deleteCloudStation,
  enrichCloudCollectedAlbumMeta,
  fetchCloudSecurityChallenge,
  grantCloudPromoCoins,
  grantCloudUnlimitedCustomCrates,
  hydrateFirebaseStudentAccount,
  hydrateGuestStudentAccount,
  isGuestModeEnabled,
  isGuestUid,
  isSecurityQuestionVerifiedOnDevice,
  markCloudStarterPlaylistPicked,
  mintCloudBetaCustomVinyl,
  mintCloudPlaylistDisc,
  purchaseCloudAlbum,
  purchaseCloudSingleTrack,
  recordCloudDailyStoreRefresh,
  recordCloudStudyCompletion,
  saveCloudStation,
  saveStudentSecurityChallenge,
  sendStudentPasswordReset,
  signInWithEmailStudent,
  signOutStudent,
  signUpWithEmailStudent,
  stampCloudAlbumMilestone,
  subscribeToCloudStudentProfile,
  subscribeToStudentAuth,
  syncStarterPlaylistAlbumsToCloud,
  unlockCloudAlbumPressingTier,
  updateCloudCollectedAlbum,
  updateCloudCourses,
  updateCloudStudentSettings,
  updateCloudTasteProfile,
  verifyStudentSecurityAnswer,
  type AccountHydrationPayload,
  type StudyCompletionMeta,
} from "../lib/studentProfile";
import {
  getDaysUntilExam,
  sanitizeCourseExamDate,
  sanitizeStudentCourses,
} from "../lib/courses";
import { aggregateWeeklyWrappedSummary } from "../lib/wrapped";
import {
  STUDY_TIMER_PRESETS,
  calculateCoopBonusCoins,
  calculateStudyCoins,
  clampStudyMinutes,
  isDeckUnlocked,
  sanitizeSettingsForEntitlements,
} from "../lib/studentShop";
import {
  advanceStreakForStudyCompletion,
  buildFallbackTracksForMilestoneAlbum,
  createDefaultStreakState,
  getMilestoneById,
  getUnclaimedMilestoneCount,
  mergeStreakWithSessionHistory,
  resolveMilestoneRewardPlan,
} from "../lib/studyStreaks";
import {
  getInstantClockWeatherContext,
  warmClockWeatherAsync,
  warmClockWeatherInBackground,
} from "../lib/clockWeather";
import {
  preloadImageUrl,
  preloadImageUrls,
  updateLoadingTask,
  waitForDocumentFonts,
  type LoadingTaskItem,
} from "../lib/loadingScreen";
import {
  computeCassetteSplit,
  getCassetteSideForIndex,
} from "../lib/cassetteHelper";
import {
  createLiveRoomSmart,
  createStationSnapshotSmart,
  fetchAlbumEditionSmart,
  fetchDailyRecordStoreSmart,
  fetchLiveRoomSmart,
  fetchPublicRoomsSmart,
  fetchStationSnapshotSmart,
  generateBreakSmart,
  lookupDiscArtSmart,
  lookupPlaylistSmart,
  lookupYoutubeMatchSmart,
  prewarmBreakNotesSmart,
  resolveExportFetchUrl,
  resolveWebSocketUrl,
  searchSongsSmart,
  synthesizeBreakAudioSmart,
} from "../lib/apiClient";
import {
  BOOTH_BANTER_LIVE_BUDGET_MS,
  BOOTH_BANTER_PREFETCH_BUDGET_MS,
  awaitBreakWithDeadline,
  getActiveSingleLineCaption,
  pickRandomBoothNoteScene,
  type BoothNoteScene,
} from "../lib/boothTiming";
import { masterVoiceAudioToBlobUrl } from "../lib/voiceMastering";
import {
  YOUTUBE_NOMINAL_VOLUME,
  analyzeAndPrepareTrackAudio,
  clearTrackLoudnessCache,
  computeYoutubeVolumeTrim,
  ensureBroadcastAudioBus,
  getCachedTrackAudio,
  pinActivePlaybackUrl,
  prefetchTrackLoudness,
} from "../lib/audioLeveling";
import showcaseCassetteDeckImg from "../assets/images/showcase_cassette_deck_1796914406447.jpg";
import showcaseVinylBoothImg from "../assets/images/showcase_vinyl_booth_1796914408123.jpg";
import {
  ambientAudioEngine,
  hasAudibleAmbientChannel,
  loadAmbientMixerConfig,
  saveAmbientMixerConfig,
} from "../lib/ambientAudio";
import {
  WINTER_GIFT_ALBUM_ID,
  WINTER_GIFT_JACKET_IMG_STYLE,
  isWinterGiftJacketImage,
} from "../lib/winterGift";
import { auth } from "../lib/firebase";
import { vinylSfx } from "../lib/sfx";
import CassetteJCardModal from "./CassetteJCardModal";
import ChooseTracksView from "./ChooseTracksView";
import CrateOrbAssistant from "./CrateOrbAssistant";
import FullscreenShowcaseModal from "./FullscreenShowcaseModal";
import HostSelectorModal from "./HostSelectorModal";
import MiniBroadcastPlayer from "./MiniBroadcastPlayer";
import PlayerDeckStage, { type DiscArtInfo } from "./PlayerDeckStage";
import PressingPickerModal from "./PressingPickerModal";
import PublicBoothModal from "./PublicBoothModal";
import RecordShelfView from "./RecordShelfView";
import RecordStoreView, { type RecordStoreTab } from "./RecordStoreView";
import RetroEqualizerCanvas from "./RetroEqualizerCanvas";
import SavedStationsModal from "./SavedStationsModal";
import SettingsView from "./SettingsView";
import ShareRoomModal from "./ShareRoomModal";
import PreBoothTimerModal from "./PreBoothTimerModal";
import StudyRewardModal, {
  AnimatedCoinNumber,
  type StudyRewardPopupData,
} from "./StudyRewardModal";
import StudyTimerPanel from "./StudyTimerPanel";
import StudioCustomizerModal from "./StudioCustomizerModal";
import VinylVariantStrip from "./VinylVariantStrip";
import WeeklyWrappedModal from "./WeeklyWrappedModal";
import WinterGiftModal from "./WinterGiftModal";
import BetaVinylCreatorModal from "./BetaVinylCreatorModal";
import PlaylistDiscCreatorModal from "./PlaylistDiscCreatorModal";
import BoothNoteLoadingScreen from "./BoothNoteLoadingScreen";
import YouTubeMonitor, { type YouTubePlayerHandle } from "./YouTubeMonitor";
import type {
  AlbumPressingSpec,
  AmbientMixerConfig,
  BanterMode,
  BanterTurn,
  BreakKind,
  BreakResponse,
  BreakSource,
  CallInNote,
  ClockWeatherContext,
  CollectedAlbum,
  CoopParticipant,
  CoopTimerState,
  DailyStoreState,
  DiscArtMetadata,
  HostDuo,
  HostFormat,
  HostPersona,
  LiveRoomState,
  MiniBroadcastAction,
  MiniBroadcastState,
  PlaybackPhase,
  PlayerDeckMode,
  RecordStoreOffer,
  StudentCourse,
  StudentTasteProfile,
  PlaylistResponse,
  AirroomDesktopBridge,
  PressingVariant,
  PublicRoomSummary,
  RecordedMixSegment,
  SavedStation,
  ShopItemId,
  SleeveMilestoneStamp,
  StudentAccountUser,
  StudentProfile,
  StudentSecurityChallenge,
  StudioSettings,
  StudyBreakContext,
  StudySessionRecord,
  StudyTimerPhase,
  Track,
  VinylPressingTier,
} from "../types";

interface CachedBreak {
  turns: BanterTurn[];
  audioUrl: string | null;
  kind?: BreakKind;
  deepDive?: boolean;
  sources?: BreakSource[];
  ttsError?: string;
}

const SAMPLE_SONGS = [
  "Daft Punk - Get Lucky",
  "Fleetwood Mac - Dreams",
  "Frank Ocean - Pink + White",
  "OutKast - Hey Ya!",
  "Sade - Smooth Operator",
  "Tame Impala - The Less I Know the Better",
].join("\n");

const STARTER_CRATES: Array<{
  id: string;
  title: string;
  subtitle: string;
  songs: string[];
}> = [
  {
    id: "late-night-rotation",
    title: "Late Night Rotation",
    subtitle: "French touch, warm grooves, and neon synth classics",
    songs: [
      "Daft Punk - Get Lucky",
      "Fleetwood Mac - Dreams",
      "Frank Ocean - Pink + White",
      "OutKast - Hey Ya!",
      "Sade - Smooth Operator",
      "Tame Impala - The Less I Know the Better",
    ],
  },
  {
    id: "cassette-chillwave",
    title: "Cassette Tape Dreams",
    subtitle: "Chrome tape midnight synthpop & analog ballads",
    songs: [
      "M83 - Midnight City",
      "The Weeknd - Blinding Lights",
      "Phoenix - 1901",
      "Kavinsky - Nightcall",
      "Tears for Fears - Everybody Wants to Rule the World",
    ],
  },
  {
    id: "velvet-soul-sunday",
    title: "Velvet Sunday FM",
    subtitle: "Neo-soul, silky basslines, and timeless R&B",
    songs: [
      "Stevie Wonder - Sir Duke",
      "Anderson .Paak - Come Down",
      "Erykah Badu - On & On",
      "Marvin Gaye - What's Going On",
      "Thundercat - Them Changes",
    ],
  },
  {
    id: "golden-hour-indie",
    title: "Golden Hour Drive",
    subtitle: "Sun-bleached guitars and rooftop festival anthems",
    songs: [
      "Vampire Weekend - A-Punk",
      "MGMT - Electric Feel",
      "Parcels - Tieduprightnow",
      "Men I Trust - Show Me How",
      "Mac DeMarco - Chamber of Reflection",
    ],
  },
];

const COMMENTARY_PAUSE_MS = 340;
const INTRO_JINGLE_LEAD_MS = 950;

function easeCosine(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 0.5 - 0.5 * Math.cos(Math.PI * clamped);
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function getActiveTurnIndex(
  turns: BanterTurn[],
  currentTime: number,
  duration: number,
): number {
  if (turns.length === 0) return -1;
  if (!Number.isFinite(duration) || duration <= 0) return 0;

  const progress = Math.min(Math.max(currentTime / duration, 0), 0.9999);
  const totalChars = turns.reduce(
    (sum, turn) => sum + Math.max(turn.text.length, 1),
    0,
  );
  if (totalChars === 0) return 0;

  let accumulated = 0;
  for (let i = 0; i < turns.length; i++) {
    const share = Math.max(turns[i].text.length, 1) / totalChars;
    accumulated += share;
    if (progress < accumulated) {
      return i;
    }
  }
  return turns.length - 1;
}

function base64ToRawBlobUrl(base64: string, mimeType: string | null): string | null {
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return URL.createObjectURL(
      new Blob([bytes.buffer], { type: mimeType || "audio/mpeg" }),
    );
  } catch {
    return null;
  }
}

function unlockBrowserSpeechSync(): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.resume();
    if (!window.speechSynthesis.speaking && !window.speechSynthesis.pending) {
      const primer = new SpeechSynthesisUtterance(" ");
      primer.volume = 0;
      primer.rate = 2;
      window.speechSynthesis.speak(primer);
    }
  } catch {
    // Ignore browser speech unlock restrictions
  }
}

function canPlayTrack(
  track: Track | null | undefined,
  useYoutube: boolean,
): boolean {
  if (!track) return false;
  if (track.isLocalFile) return Boolean(track.preview);
  if (useYoutube && track.youtubeId) return true;
  return Boolean(track.preview);
}

function getPlayableOrderPosition(
  list: Track[],
  targetIndex: number,
  useYoutube = true,
): number {
  let count = 0;
  for (let i = 0; i < targetIndex && i < list.length; i++) {
    if (canPlayTrack(list[i], useYoutube)) count += 1;
  }
  return count;
}

function shouldPlayBanter(
  trackIndex: number,
  mode: BanterMode,
  list: Track[] = [],
): boolean {
  if (mode === "every") return true;
  if (mode === "three") {
    const orderIdx =
      list.length > 0 ? getPlayableOrderPosition(list, trackIndex) : trackIndex;
    return orderIdx % 3 === 0;
  }
  return false;
}

function shouldUseDeepDive(
  trackIndex: number,
  mode: BanterMode,
  list: Track[] = [],
): boolean {
  if (mode === "three") return true;
  if (mode === "every") {
    const orderIdx =
      list.length > 0 ? getPlayableOrderPosition(list, trackIndex) : trackIndex;
    return orderIdx % 3 === 2;
  }
  return false;
}

function shouldUseStationId(
  trackIndex: number,
  mode: BanterMode,
  list: Track[] = [],
): boolean {
  if (mode === "chill") return false;
  const orderIdx =
    list.length > 0 ? getPlayableOrderPosition(list, trackIndex) : trackIndex;
  return orderIdx > 0 && orderIdx % 3 === 0;
}

const LEGACY_HOSTS_STORAGE_KEY = "pop-studio-hosts-v1";
const HOSTS_STORAGE_KEY = "airroom-hosts-v1";

function loadSavedHosts(): HostDuo {
  if (typeof window === "undefined") return DEFAULT_HOST_DUO;
  try {
    const raw = readMigratedBrowserStorage(HOSTS_STORAGE_KEY, [
      LEGACY_HOSTS_STORAGE_KEY,
    ]);
    if (!raw) return DEFAULT_HOST_DUO;
    return sanitizeHostDuo(JSON.parse(raw));
  } catch {
    return DEFAULT_HOST_DUO;
  }
}

function getHostSignature(
  hosts: HostDuo,
  settings?: Pick<
    StudioSettings,
    | "hostFormat"
    | "banterLength"
    | "showFormat"
    | "customVibePrompt"
    | "stationFrequency"
    | "stationTagline"
  >,
): string {
  const base = `${hosts[0].name}:${hosts[0].voice}:${hosts[0].speed ?? 1}:${hosts[0].pitch ?? 1}:${hosts[0].persona}+${hosts[1].name}:${hosts[1].voice}:${hosts[1].speed ?? 1}:${hosts[1].pitch ?? 1}:${hosts[1].persona}`;
  if (!settings) return base;
  return `${base}|${settings.hostFormat}|${settings.banterLength}|${settings.showFormat ?? "hangout"}|${settings.customVibePrompt}|${settings.stationFrequency}|${settings.stationTagline}`;
}

function resolveTurnSlot(turn: BanterTurn, hosts: HostDuo): "A" | "B" {
  if (turn.slot === "A" || turn.slot === "B") return turn.slot;
  return turn.host.trim().toLowerCase() === hosts[1].name.toLowerCase()
    ? "B"
    : "A";
}



async function getLoadedSpeechVoices(): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return [];
  }
  const initial = window.speechSynthesis.getVoices();
  if (initial.length > 0) return initial;

  return await new Promise<SpeechSynthesisVoice[]>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.speechSynthesis.removeEventListener?.("voiceschanged", onChanged);
      resolve(window.speechSynthesis.getVoices());
    };
    const onChanged = () => finish();
    window.speechSynthesis.addEventListener?.("voiceschanged", onChanged);
    window.setTimeout(finish, 900);
  });
}

const SILENT_AUDIO_PRIME_URI =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

function createSilentKeepaliveWavUrl(): string {
  const sampleRate = 8000;
  const numSamples = 4000;
  const buffer = new ArrayBuffer(44 + numSamples);
  const view = new DataView(buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + numSamples, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  writeStr(36, "data");
  view.setUint32(40, numSamples, true);
  new Uint8Array(buffer, 44).fill(0x80);
  const blob = new Blob([buffer], { type: "audio/wav" });
  return URL.createObjectURL(blob);
}

function VoiceBars({
  colorClass,
  reducedMotion,
}: {
  colorClass: string;
  reducedMotion: boolean;
}) {
  if (reducedMotion) {
    return null;
  }
  return (
    <span className="inline-flex items-end gap-0.5 h-3" aria-hidden="true">
      {[0, 1, 2, 3].map((bar) => (
        <motion.span
          key={bar}
          className={`w-0.5 rounded-full ${colorClass}`}
          style={{ height: "100%", originY: 1 }}
          animate={{ scaleY: [0.3, 1, 0.45, 0.92, 0.3] }}
          transition={{
            duration: 0.85,
            repeat: Infinity,
            delay: bar * 0.14,
            ease: "easeInOut",
          }}
        />
      ))}
    </span>
  );
}

export default function PopStudio() {
  const prefersReducedMotion = Boolean(useReducedMotion());

  const [authUser, setAuthUser] = useState<StudentAccountUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfoMessage, setAuthInfoMessage] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [displayNameInput, setDisplayNameInput] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showSecurityAnswer, setShowSecurityAnswer] = useState(false);
  const [signupQuestionChoice, setSignupQuestionChoice] = useState<string>(
    PRESET_SECURITY_QUESTIONS[0],
  );
  const [signupCustomQuestion, setSignupCustomQuestion] = useState("");
  const [signupSecurityAnswer, setSignupSecurityAnswer] = useState("");
  const [challengeAnswerInput, setChallengeAnswerInput] = useState("");
  const [pendingSecurityPrompt, setPendingSecurityPrompt] = useState<{
    mode: "verify" | "setup";
    email: string;
    challenge?: StudentSecurityChallenge;
  } | null>(null);
  const [studentProfile, setStudentProfile] = useState<StudentProfile>(() =>
    createDefaultStudentProfile(),
  );
  const [studySessions, setStudySessions] = useState<StudySessionRecord[]>([]);
  const [shopError, setShopError] = useState<string | null>(null);
  const [collectedAlbums, setCollectedAlbums] = useState<CollectedAlbum[]>([]);
  const [isLoadingCollectedAlbums, setIsLoadingCollectedAlbums] = useState(false);
  const [dailyOffers, setDailyOffers] = useState<RecordStoreOffer[]>(() =>
    loadCachedDailyStore(getLocalDateKey()) ?? [],
  );
  const [isLoadingDailyStore, setIsLoadingDailyStore] = useState(false);
  const [dailyStoreError, setDailyStoreError] = useState<string | null>(null);
  const [isPurchasingAlbumId, setIsPurchasingAlbumId] = useState<string | null>(
    null,
  );
  const [isPurchasingTrackId, setIsPurchasingTrackId] = useState<string | null>(
    null,
  );
  const [isUnlockingPressingId, setIsUnlockingPressingId] = useState<
    string | null
  >(null);
  const [claimingMilestoneId, setClaimingMilestoneId] = useState<string | null>(
    null,
  );
  const [storeRequestedTab, setStoreRequestedTab] =
    useState<RecordStoreTab>("records");
  const [storeRequestedTabNonce, setStoreRequestedTabNonce] = useState(0);
  const recordStoreLoadedDateRef = useRef<string | null>(null);
  const dailyOffersRef = useRef<RecordStoreOffer[]>(dailyOffers);
  dailyOffersRef.current = dailyOffers;
  const tasteProfileRef = useRef<StudentTasteProfile>(
    studentProfile.tasteProfile,
  );
  const collectedAlbumsRef = useRef<CollectedAlbum[]>(collectedAlbums);
  const studentProfileRef = useRef<StudentProfile>(studentProfile);
  const studySessionsRef = useRef<StudySessionRecord[]>(studySessions);
  tasteProfileRef.current = studentProfile.tasteProfile;
  collectedAlbumsRef.current = collectedAlbums;
  studentProfileRef.current = studentProfile;
  studySessionsRef.current = studySessions;

  const [studyTimerPhase, setStudyTimerPhase] =
    useState<StudyTimerPhase>("idle");
  const [studyMinutes, setStudyMinutes] = useState<number>(25);
  const [studyRemainingSec, setStudyRemainingSec] = useState<number>(25 * 60);
  const [lastEarnedCoins, setLastEarnedCoins] = useState<number>(0);
  const [rewardPopupData, setRewardPopupData] =
    useState<StudyRewardPopupData | null>(null);
  const [isPreBoothTimerOpen, setIsPreBoothTimerOpen] = useState(false);
  const [breakRitualEnabled, setBreakRitualEnabled] = useState<boolean>(false);
  const [breakRitualPhase, setBreakRitualPhase] = useState<
    "idle" | "active" | "done"
  >("idle");
  const [breakRemainingSec, setBreakRemainingSec] = useState<number>(300);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [isWrappedOpen, setIsWrappedOpen] = useState(false);
  const [wrappedSampleMode, setWrappedSampleMode] = useState(false);
  const [winterGiftModalAlbum, setWinterGiftModalAlbum] =
    useState<CollectedAlbum | null>(null);
  const winterGiftAttemptedUidsRef = useRef<Set<string>>(new Set());
  const [betaCreatorMode, setBetaCreatorMode] =
    useState<BetaVinylPromoMode | null>(null);
  const [isMintingBetaVinyl, setIsMintingBetaVinyl] = useState(false);
  const [betaMintError, setBetaMintError] = useState<string | null>(null);
  const [betaMintedAlbum, setBetaMintedAlbum] =
    useState<CollectedAlbum | null>(null);
  const [isPlaylistCreatorOpen, setIsPlaylistCreatorOpen] = useState(false);
  const [isMintingPlaylistDisc, setIsMintingPlaylistDisc] = useState(false);
  const [playlistMintError, setPlaylistMintError] = useState<string | null>(null);
  const [playlistMintedAlbum, setPlaylistMintedAlbum] =
    useState<CollectedAlbum | null>(null);
  const [activeShelfAlbumId, setActiveShelfAlbumId] = useState<string | null>(
    null,
  );
  const activeShelfAlbumIdRef = useRef<string | null>(activeShelfAlbumId);
  activeShelfAlbumIdRef.current = activeShelfAlbumId;
  const [safetyPausePrompt, setSafetyPausePrompt] = useState<{
    reason: "headphones-disconnected" | "test";
    resumeBoothAudio: boolean;
  } | null>(null);
  const [coinBoostPulse, setCoinBoostPulse] = useState(false);
  const prevCoinsForPulseRef = useRef<number>(studentProfile.coins);
  const pendingBoothAutoPlayRef = useRef<boolean>(false);
  const studyStartedHourRef = useRef<number | null>(null);
  const lastCompletedCoopStampRef = useRef<number>(0);

  const [songText, setSongText] = useState("");
  const [showName, setShowName] = useState("AIRROOM");
  const [tracks, setTracks] = useState<Track[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [phase, setPhase] = useState<PlaybackPhase>("idle");
  const [isPlaying, setIsPlaying] = useState(false);
  const [banterMode, setBanterMode] = useState<BanterMode>("every");
  const [fadeEnabled, setFadeEnabled] = useState(true);
  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [fadeStage, setFadeStage] = useState<"in" | "out" | null>(null);
  const [turns, setTurns] = useState<BanterTurn[]>([]);
  const [hosts, setHosts] = useState<HostDuo>(loadSavedHosts);
  const [studioSettings, setStudioSettings] = useState<StudioSettings>(() =>
    sanitizeSettingsForEntitlements(loadStudioSettings(), []),
  );
  const [isHostModalOpen, setIsHostModalOpen] = useState(false);
  const [isCustomizerOpen, setIsCustomizerOpen] = useState(false);
  const [isStationsModalOpen, setIsStationsModalOpen] = useState(false);
  const [savedStations, setSavedStations] = useState<SavedStation[]>([]);
  const [shareCopied, setShareCopied] = useState(false);
  const [autoDjEnabled, setAutoDjEnabled] = useState(true);
  const [isFetchingAutoDj, setIsFetchingAutoDj] = useState(false);
  const [loopEnabled, setLoopEnabled] = useState(false);
  const [sleepMinutes, setSleepMinutes] = useState<0 | 15 | 30 | 60>(0);
  const [sleepEndAt, setSleepEndAt] = useState<number | null>(null);
  const [sleepRemainingSec, setSleepRemainingSec] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [isSearchingSongs, setIsSearchingSongs] = useState(false);
  const [searchDropdownOpen, setSearchDropdownOpen] = useState(false);
  const [arrangeSearchQuery, setArrangeSearchQuery] = useState("");
  const [arrangeSearchResults, setArrangeSearchResults] = useState<Track[]>([]);
  const [isSearchingArrange, setIsSearchingArrange] = useState(false);
  const [requestQuery, setRequestQuery] = useState("");
  const [requestNote, setRequestNote] = useState("");
  const [requestResults, setRequestResults] = useState<Track[]>([]);
  const [lastRequestedLabel, setLastRequestedLabel] = useState<string | null>(null);
  const ownedLibraryTrackCount = useMemo(
    () => extractOwnedLibraryTracks(collectedAlbums).length,
    [collectedAlbums],
  );
  const [discInfoByTrackId, setDiscInfoByTrackId] = useState<
    Record<string, DiscArtInfo>
  >({});
  const discInfoByTrackIdRef = useRef<Record<string, DiscArtInfo>>(discInfoByTrackId);
  discInfoByTrackIdRef.current = discInfoByTrackId;
  const [isLoadingDiscArtTrackId, setIsLoadingDiscArtTrackId] = useState<string | null>(null);
  const [selectedPressings, setSelectedPressings] = useState<
    Record<string, PressingVariant>
  >({});
  const [isPressingPickerOpen, setIsPressingPickerOpen] = useState(false);
  const [isJCardOpen, setIsJCardOpen] = useState(false);
  const [jCardLinerNote, setJCardLinerNote] = useState("");
  const [isFlippingTape, setIsFlippingTape] = useState(false);
  const [callInQueue, setCallInQueue] = useState<CallInNote[]>([]);
  const [activeCallIn, setActiveCallIn] = useState<CallInNote | null>(null);
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [liveRoomSession, setLiveRoomSession] = useState<{
    roomId: string;
    hostKey: string;
    isPublic?: boolean;
    vibeTag?: string;
  } | null>(null);
  const [tunedRoomId, setTunedRoomId] = useState<string | null>(null);
  const [tunedRoomMeta, setTunedRoomMeta] = useState<{
    showName: string;
    isPublic?: boolean;
    isServerManaged?: boolean;
    vibeTag?: string;
  } | null>(null);
  const [liveListenerCount, setLiveListenerCount] = useState(0);
  const [coopParticipants, setCoopParticipants] = useState<CoopParticipant[]>([]);
  const [coopTimer, setCoopTimer] = useState<CoopTimerState | null>(null);
  const [coopDisplayName, setCoopDisplayName] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem("airroom-coop-label");
      return saved?.trim() || "Student";
    } catch {
      return "Student";
    }
  });
  const coopParticipantIdRef = useRef<string>(
    `peer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
  );
  const [isPublicBoothOpen, setIsPublicBoothOpen] = useState(false);
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [isLoadingPublicRooms, setIsLoadingPublicRooms] = useState(false);
  const [isShareRoomModalOpen, setIsShareRoomModalOpen] = useState(false);
  const [listenerAudioUnlocked, setListenerAudioUnlocked] = useState(false);
  const [isRecordingMix] = useState(false);
  const [recordedSegments, setRecordedSegments] = useState<
    RecordedMixSegment[]
  >([]);
  const [breakKind, setBreakKind] = useState<BreakKind>("break");
  const [showCompleted, setShowCompleted] = useState(false);
  const [isDeepDive, setIsDeepDive] = useState(false);
  const [breakSources, setBreakSources] = useState<BreakSource[]>([]);
  const [pauseStage, setPauseStage] = useState<"pre" | "post" | null>(null);
  const [speechTurnIndex, setSpeechTurnIndex] = useState<number | null>(null);
  const [ttsNotice, setTtsNotice] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isBuildingPlaylist, setIsBuildingPlaylist] = useState(false);
  const [studioView, setStudioView] = useState<
    "input" | "arrange" | "choose" | "booth" | "shelf" | "shop" | "settings"
  >("input");
  const [ambientMixerConfig, setAmbientMixerConfig] =
    useState<AmbientMixerConfig>(() => loadAmbientMixerConfig());
  const [isWaitingForAmbientGesture, setIsWaitingForAmbientGesture] =
    useState(false);
  const [crateSourceTab, setCrateSourceTab] = useState<
    "tracklist" | "curated"
  >("tracklist");
  const [quickSongInput, setQuickSongInput] = useState("");
  const [crateNote, setCrateNote] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [failedArtIds, setFailedArtIds] = useState<Record<string, boolean>>({});
  const [activeTrackEngine, setActiveTrackEngine] = useState<"audio" | "youtube">(
    "audio",
  );
  const [activeYoutubeId, setActiveYoutubeId] = useState<string | null>(null);
  const [ytLiveVolume, setYtLiveVolume] = useState<number>(1);
  const [albumPalette, setAlbumPalette] = useState<AlbumPalette>(
    DEFAULT_AMBIENT_PALETTE,
  );
  const isDesktopApp =
    typeof window !== "undefined" &&
    Boolean(
      (window as Window & { airroomDesktop?: AirroomDesktopBridge })
        .airroomDesktop?.isDesktop,
    );
  const [detachMode, setDetachMode] = useState<
    "none" | "desktop" | "pip" | "floating"
  >("none");
  const [pipContainer, setPipContainer] = useState<HTMLElement | null>(null);
  const pipWindowRef = useRef<Window | null>(null);
  const [isFullscreenShowcase, setIsFullscreenShowcase] = useState(false);
  const [isBoothExtrasOpen, setIsBoothExtrasOpen] = useState(false);
  const [initialBoothScene, setInitialBoothScene] = useState<BoothNoteScene>(() =>
    pickRandomBoothNoteScene(),
  );
  const [isInitialBoothLoading, setIsInitialBoothLoading] = useState(false);
  const [isBootWorkspaceLoading, setIsBootWorkspaceLoading] = useState(true);
  const [bootLoadingTasks, setBootLoadingTasks] = useState<LoadingTaskItem[]>([
    {
      id: "session",
      label: "Signing in & loading student desk",
      status: "active",
      weight: 2,
    },
    {
      id: "environment",
      label: "Loading studio typography & local clock",
      status: "pending",
      weight: 1,
    },
    {
      id: "workspace",
      label: "Preparing records, vinyl pressings & audio",
      status: "pending",
      weight: 2,
    },
  ]);
  const [boothLoadingTasks, setBoothLoadingTasks] = useState<LoadingTaskItem[]>([]);
  const bootPrepTokenRef = useRef(0);
  const boothPrepTokenRef = useRef(0);
  useEffect(() => {
    warmClockWeatherInBackground();
  }, []);
  useEffect(() => {
    if (studioView !== "booth" || isFullscreenShowcase) {
      setIsBoothExtrasOpen(false);
    }
    if (studioView !== "booth") {
      setIsInitialBoothLoading(false);
    }
  }, [studioView, isFullscreenShowcase]);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [fullscreenBlockedByFrame, setFullscreenBlockedByFrame] = useState(false);
  const enteredNativeFsRef = useRef(false);
  const enteredDesktopFsRef = useRef(false);
  const lastMiniIpcSentAtRef = useRef<number>(0);
  const lastMiniSignatureRef = useRef<string>("");

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const keepaliveAudioRef = useRef<HTMLAudioElement | null>(null);
  const keepaliveUrlRef = useRef<string | null>(null);
  const ytMonitorRef = useRef<YouTubePlayerHandle | null>(null);
  const turnRefs = useRef<(HTMLDivElement | null)[]>([]);

  const tracksRef = useRef<Track[]>(tracks);
  const turnsRef = useRef<BanterTurn[]>(turns);
  const hostsRef = useRef<HostDuo>(hosts);
  const studioSettingsRef = useRef<StudioSettings>(studioSettings);
  const originalTracksRef = useRef<Track[]>([]);
  const indexRef = useRef<number>(currentIndex);
  const phaseRef = useRef<PlaybackPhase>(phase);
  const activeTrackEngineRef = useRef<"audio" | "youtube">("audio");
  const activeYoutubeIdRef = useRef<string | null>(activeYoutubeId);
  const activeYoutubeCandidateIdxRef = useRef<number>(0);
  const ytLiveVolumeRef = useRef<number>(1);
  const ytLoudnessTrimRef = useRef<number>(YOUTUBE_NOMINAL_VOLUME);
  const ytLastUiSyncRef = useRef<number>(0);
  const trackPlayTokenRef = useRef<number>(0);
  const youtubeFallbackSearchedRef = useRef<Set<string>>(new Set());
  const youtubeDesktopWatchTriedRef = useRef<Set<string>>(new Set());
  const youtubeLookupInFlightRef = useRef<Map<string, Promise<string | null>>>(
    new Map(),
  );
  const breakKindRef = useRef<BreakKind>(breakKind);
  const showNameRef = useRef<string>(showName);
  const modeRef = useRef<BanterMode>(banterMode);
  const isPlayingRef = useRef<boolean>(isPlaying);
  const intendedPlayingRef = useRef<boolean>(false);
  const fadeEnabledRef = useRef<boolean>(fadeEnabled);
  const sfxEnabledRef = useRef<boolean>(sfxEnabled);
  const autoDjEnabledRef = useRef<boolean>(autoDjEnabled);
  const autoDjInFlightRef = useRef<Promise<number> | null>(null);
  const loopEnabledRef = useRef<boolean>(loopEnabled);
  const isMutedRef = useRef<boolean>(isMuted);
  const sleepFadeMultiplierRef = useRef<number>(1);
  const isRecordingMixRef = useRef<boolean>(isRecordingMix);
  const recordedSegmentsRef = useRef<RecordedMixSegment[]>(recordedSegments);
  const activeRecordedIdRef = useRef<string | null>(null);
  const isSkippingFadeRef = useRef<boolean>(false);
  const skipRafRef = useRef<number | null>(null);
  const volumeRafRef = useRef<number | null>(null);
  const sfxDuckEnvelopeRef = useRef<{
    holdEndMs: number;
    releaseEndMs: number;
    level: number;
  } | null>(null);
  const lastBroadcastSfxAtRef = useRef<{
    airhorn: number;
    scratch: number;
    sweep: number;
  }>({ airhorn: 0, scratch: 0, sweep: 0 });
  const ytRecoveryTimerRef = useRef<number | null>(null);
  const ytResumeAttemptRef = useRef<number>(0);
  const audioRecoveryTimerRef = useRef<number | null>(null);
  const fullscreenVerifyTimersRef = useRef<number[]>([]);
  const playbackStallWatchRef = useRef<{
    engine: "audio" | "youtube" | null;
    trackId: string | null;
    lastTime: number;
    lastProgressAtMs: number;
    nudged: boolean;
    fallbackTriggered: boolean;
  }>({
    engine: null,
    trackId: null,
    lastTime: -1,
    lastProgressAtMs: 0,
    nudged: false,
    fallbackTriggered: false,
  });
  const handleYoutubeErrorRef = useRef<() => Promise<void> | void>(() => {});
  const handleAudioErrorRef = useRef<() => void>(() => {});
  const prefetchTimerRef = useRef<number | null>(null);
  const pauseTimerRef = useRef<number | null>(null);
  const pauseResolveRef = useRef<((completed: boolean) => void) | null>(null);
  const speechTimerRef = useRef<number | null>(null);
  const speechPausedRef = useRef<boolean>(false);
  const speechRunIdRef = useRef<number>(0);
  const sessionIdRef = useRef<number>(0);
  const breakRoundNonceRef = useRef<number>(1);
  const broadcastSessionSeedRef = useRef<string>(
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
  );
  const playedTrackHistoryRef = useRef<Array<{ title: string; artist: string }>>(
    [],
  );
  const breakCacheRef = useRef<Map<string, Promise<CachedBreak | null>>>(
    new Map(),
  );
  const settledBreakKeysRef = useRef<Set<string>>(new Set());
  const shownInitialLoaderSessionRef = useRef<number>(-1);
  const recentBreaksRef = useRef<string[]>([]);
  const objectUrlsRef = useRef<string[]>([]);
  const callInQueueRef = useRef<CallInNote[]>(callInQueue);
  const callInStageRef = useRef<"idle" | "caller-audio" | "host-reply">("idle");
  const pendingCallInBreakRef = useRef<{
    breakData: CachedBreak;
    playableIndex: number;
    activeSession: number;
  } | null>(null);
  const cassetteFlipTimerRef = useRef<number | null>(null);
  const roomWsRef = useRef<WebSocket | null>(null);
  const liveRoomSessionRef = useRef(liveRoomSession);
  liveRoomSessionRef.current = liveRoomSession;
  const tunedRoomIdRef = useRef(tunedRoomId);
  tunedRoomIdRef.current = tunedRoomId;
  const tunedRoomMetaRef = useRef(tunedRoomMeta);
  tunedRoomMetaRef.current = tunedRoomMeta;
  const liveListenerCountRef = useRef(liveListenerCount);
  liveListenerCountRef.current = liveListenerCount;
  const listenerAudioUnlockedRef = useRef(listenerAudioUnlocked);
  listenerAudioUnlockedRef.current = listenerAudioUnlocked;
  const lastSyncedRoomStateRef = useRef<{
    roomId: string;
    index: number;
    phase: PlaybackPhase;
    isPlaying: boolean;
    turnsSig: string;
  } | null>(null);
  const selectedPressingsRef = useRef<Record<string, PressingVariant>>(selectedPressings);
  const jCardLinerNoteRef = useRef<string>(jCardLinerNote);
  const attemptedDiscArtRef = useRef<Map<string, number>>(new Map());
  const discInfoByAlbumKeyRef = useRef<
    Map<string, { info: DiscArtInfo; isFull: boolean; fetchedAt: number }>
  >(new Map());
  const prewarmedNotesRef = useRef<Set<string>>(new Set());
  const detachModeRef = useRef(detachMode);
  const studyEndAtMsRef = useRef<number | null>(null);
  const breakRitualEnabledRef = useRef<boolean>(breakRitualEnabled);
  breakRitualEnabledRef.current = breakRitualEnabled;
  const breakRitualPhaseRef = useRef<"idle" | "active" | "done">(breakRitualPhase);
  breakRitualPhaseRef.current = breakRitualPhase;
  const breakEndAtMsRef = useRef<number | null>(null);
  const breakCueStepRef = useRef<number>(0);
  const breakCueAudioRef = useRef<HTMLAudioElement | null>(null);
  const breakCueRunIdRef = useRef<number>(0);
  const breakCueObjectUrlRef = useRef<string | null>(null);
  const unlockedItemsRef = useRef<ShopItemId[]>(studentProfile.unlockedItems);
  const isFocusLocked =
    studyTimerPhase === "running" || studyTimerPhase === "paused";
  const isFocusLockedRef = useRef<boolean>(isFocusLocked);
  const studioViewRef = useRef(studioView);
  studioViewRef.current = studioView;
  const studyTimerPhaseRef = useRef(studyTimerPhase);
  studyTimerPhaseRef.current = studyTimerPhase;
  const studyMinutesRef = useRef(studyMinutes);
  studyMinutesRef.current = studyMinutes;
  const studyRemainingSecRef = useRef(studyRemainingSec);
  studyRemainingSecRef.current = studyRemainingSec;
  const authUserRef = useRef<StudentAccountUser | null>(authUser);
  const hasPickedStarterPlaylist = Boolean(
    studentProfile.hasPickedStarterPlaylist,
  );
  const hasPickedStarterPlaylistRef = useRef<boolean>(hasPickedStarterPlaylist);
  const savedStationsRef = useRef<SavedStation[]>(savedStations);

  const courses = studentProfile.courses ?? [];
  const activeCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) ?? null,
    [courses, selectedCourseId],
  );
  const activeCourseRef = useRef<StudentCourse | null>(activeCourse);
  activeCourseRef.current = activeCourse;

  const coopPeerCount = useMemo(() => {
    if (!liveRoomSession && !tunedRoomId) return 0;
    const total =
      coopParticipants.length > 0 ? coopParticipants.length : liveListenerCount;
    return Math.max(0, total - 1);
  }, [coopParticipants.length, liveListenerCount, liveRoomSession, tunedRoomId]);
  const coopPeerCountRef = useRef<number>(coopPeerCount);
  coopPeerCountRef.current = coopPeerCount;

  const coopDisplayNameRef = useRef<string>(coopDisplayName);
  coopDisplayNameRef.current = coopDisplayName;

  useEffect(() => {
    if (authUser?.displayName) {
      setCoopDisplayName((prev) =>
        prev === "Student" ? authUser.displayName!.split(" ")[0] || "Student" : prev,
      );
    }
  }, [authUser?.displayName]);

  useEffect(() => {
    try {
      window.localStorage.setItem("airroom-coop-label", coopDisplayName);
    } catch {
      // Ignore
    }
  }, [coopDisplayName]);

  useEffect(() => {
    if (selectedCourseId && !courses.some((c) => c.id === selectedCourseId)) {
      setSelectedCourseId(null);
    }
  }, [courses, selectedCourseId]);

  const weeklyWrappedSummary = useMemo(
    () =>
      aggregateWeeklyWrappedSummary({
        sessions: studySessions,
        courses,
        streakState: studentProfile.streakState,
        collectedAlbums,
      }),
    [collectedAlbums, courses, studentProfile.streakState, studySessions],
  );

  const unlockedItems = studentProfile.unlockedItems;
  const banterUnlocked = true;
  const orbUnlocked = true;
  const autoDjUnlocked = true;

  const effectiveShowName = studioSettings.stationName.trim() || showName;

  tracksRef.current = tracks;
  turnsRef.current = turns;
  detachModeRef.current = detachMode;
  hostsRef.current = hosts;
  studioSettingsRef.current = studioSettings;
  indexRef.current = currentIndex;
  phaseRef.current = phase;
  activeYoutubeIdRef.current = activeYoutubeId;
  breakKindRef.current = breakKind;
  showNameRef.current = effectiveShowName;
  modeRef.current = banterMode;
  isPlayingRef.current = isPlaying;
  fadeEnabledRef.current = fadeEnabled;
  sfxEnabledRef.current = sfxEnabled;
  autoDjEnabledRef.current = autoDjEnabled;
  loopEnabledRef.current = loopEnabled;
  isMutedRef.current = isMuted;
  isRecordingMixRef.current = isRecordingMix;
  callInQueueRef.current = callInQueue;
  selectedPressingsRef.current = selectedPressings;
  jCardLinerNoteRef.current = jCardLinerNote;
  unlockedItemsRef.current = unlockedItems;
  isFocusLockedRef.current = isFocusLocked;
  authUserRef.current = authUser;
  hasPickedStarterPlaylistRef.current = hasPickedStarterPlaylist;
  savedStationsRef.current = savedStations;

  const [hostA, hostB] = hosts;

  const cancelSkipFade = useCallback(() => {
    if (skipRafRef.current !== null) {
      window.clearInterval(skipRafRef.current);
      skipRafRef.current = null;
    }
    isSkippingFadeRef.current = false;
  }, []);

  const clearPlaybackRecoveryTimers = useCallback(() => {
    if (ytRecoveryTimerRef.current !== null) {
      window.clearTimeout(ytRecoveryTimerRef.current);
      ytRecoveryTimerRef.current = null;
    }
    if (audioRecoveryTimerRef.current !== null) {
      window.clearTimeout(audioRecoveryTimerRef.current);
      audioRecoveryTimerRef.current = null;
    }
    ytResumeAttemptRef.current = 0;
    playbackStallWatchRef.current = {
      engine: null,
      trackId: null,
      lastTime: -1,
      lastProgressAtMs: 0,
      nudged: false,
      fallbackTriggered: false,
    };
  }, []);

  const cancelPrefetchTimer = useCallback(() => {
    if (prefetchTimerRef.current !== null) {
      window.clearTimeout(prefetchTimerRef.current);
      prefetchTimerRef.current = null;
    }
  }, []);

  const cancelCommentaryPause = useCallback(() => {
    if (pauseTimerRef.current !== null) {
      window.clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
    if (pauseResolveRef.current) {
      const resolve = pauseResolveRef.current;
      pauseResolveRef.current = null;
      resolve(false);
    }
    setPauseStage(null);
  }, []);

  const waitCommentaryPause = useCallback(
    (stage: "pre" | "post", ms: number, sessionId: number): Promise<boolean> => {
      cancelCommentaryPause();
      if (ms <= 0) return Promise.resolve(sessionIdRef.current === sessionId);

      setPauseStage(stage);
      return new Promise<boolean>((resolve) => {
        pauseResolveRef.current = resolve;
        pauseTimerRef.current = window.setTimeout(() => {
          pauseTimerRef.current = null;
          pauseResolveRef.current = null;
          setPauseStage(null);
          resolve(sessionIdRef.current === sessionId);
        }, ms);
      });
    },
    [cancelCommentaryPause],
  );

  const cancelBrowserSpeech = useCallback(() => {
    speechRunIdRef.current += 1;
    speechPausedRef.current = false;
    if (speechTimerRef.current !== null) {
      window.clearInterval(speechTimerRef.current);
      speechTimerRef.current = null;
    }
    setSpeechTurnIndex(null);
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore speech synthesis errors
      }
    }
  }, []);

  const stopAllBoothPlayback = useCallback(() => {
    intendedPlayingRef.current = false;
    clearPlaybackRecoveryTimers();
    cancelSkipFade();
    cancelCommentaryPause();
    cancelPrefetchTimer();
    cancelBrowserSpeech();
    ytMonitorRef.current?.stop();
    activeTrackEngineRef.current = "audio";
    setActiveTrackEngine("audio");
    activeYoutubeIdRef.current = null;
    setActiveYoutubeId(null);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute("src");
      audioRef.current.load();
    }
    setPhase("idle");
    phaseRef.current = "idle";
    setIsPlaying(false);
    isPlayingRef.current = false;
    setCurrentTime(0);
    setDuration(0);
    setFadeStage(null);
    setSpeechTurnIndex(null);
  }, [
    cancelBrowserSpeech,
    cancelCommentaryPause,
    cancelPrefetchTimer,
    cancelSkipFade,
    clearPlaybackRecoveryTimers,
  ]);

  const revokeAllObjectUrls = useCallback(() => {
    pinActivePlaybackUrl(null);
    clearTrackLoudnessCache();
    for (const url of objectUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    objectUrlsRef.current = [];
  }, []);

  const appendRecordedSegment = useCallback(
    (
      seg: Omit<RecordedMixSegment, "id" | "recordedAt">,
    ): string | null => {
      if (!isRecordingMixRef.current) return null;
      const id = `seg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const entry: RecordedMixSegment = {
        ...seg,
        id,
        recordedAt: Date.now(),
      };
      const next = [...recordedSegmentsRef.current, entry].slice(-120);
      recordedSegmentsRef.current = next;
      setRecordedSegments(next);
      return id;
    },
    [],
  );

  const snapshotActiveRecordedSegment = useCallback(
    (includeTonearmLift = false) => {
      const activeId = activeRecordedIdRef.current;
      if (!activeId) return;
      const audio = audioRef.current;
      const playedSec =
        audio && Number.isFinite(audio.currentTime) && audio.currentTime > 0.25
          ? audio.currentTime
          : undefined;
      const updated = recordedSegmentsRef.current.map((seg) =>
        seg.id === activeId
          ? {
              ...seg,
              ...(playedSec ? { playedDurationSec: playedSec } : {}),
              ...(includeTonearmLift ? { includeTonearmLift: true } : {}),
            }
          : seg,
      );
      recordedSegmentsRef.current = updated;
      setRecordedSegments(updated);
    },
    [],
  );

  const finalizeActiveRecordedSegment = useCallback(
    (includeTonearmLift = false) => {
      snapshotActiveRecordedSegment(includeTonearmLift);
      activeRecordedIdRef.current = null;
    },
    [snapshotActiveRecordedSegment],
  );

  const clearRecordedMix = useCallback(() => {
    activeRecordedIdRef.current = null;
    recordedSegmentsRef.current = [];
    setRecordedSegments([]);
  }, []);

  const triggerSfxDuck = useCallback((durationMs: number, level = 0.46) => {
    const bus = ensureBroadcastAudioBus(audioRef.current);
    bus?.duckFor(durationMs / 1000, level);

    const nowMs = performance.now();
    sfxDuckEnvelopeRef.current = {
      holdEndMs: nowMs + Math.max(80, durationMs * 0.72),
      releaseEndMs: nowMs + durationMs + 180,
      level,
    };

    if (
      activeTrackEngineRef.current === "youtube" &&
      phaseRef.current === "playing-track" &&
      isPlayingRef.current &&
      !isSkippingFadeRef.current &&
      !isMutedRef.current
    ) {
      const dippedVol = Math.max(0.02, ytLiveVolumeRef.current * level);
      ytMonitorRef.current?.setVolume(dippedVol);
    }
  }, []);

  const triggerBroadcastSfx = useCallback(
    (
      kind: "airhorn" | "scratch" | "sweep",
      options?: { duck?: boolean; record?: boolean; label?: string },
    ): boolean => {
      if (!sfxEnabledRef.current) return false;
      const settings = studioSettingsRef.current;
      const nowMs = performance.now();
      const cooldownMs = kind === "airhorn" ? 1200 : 850;
      if (nowMs - lastBroadcastSfxAtRef.current[kind] < cooldownMs) {
        return false;
      }

      const shouldDuck = options?.duck ?? true;
      const shouldRecord = options?.record ?? true;

      if (kind === "airhorn") {
        if (!settings.sfxAirhornEnabled) return false;
        lastBroadcastSfxAtRef.current.airhorn = nowMs;
        if (shouldDuck) triggerSfxDuck(440, 0.44);
        vinylSfx.playAirhorn();
        if (shouldRecord) {
          appendRecordedSegment({
            kind: "sfx-airhorn",
            label: options?.label ?? "Classic Radio Airhorn",
          });
        }
        return true;
      }

      if (kind === "scratch") {
        if (!settings.sfxScratchEnabled) return false;
        lastBroadcastSfxAtRef.current.scratch = nowMs;
        if (shouldDuck) triggerSfxDuck(360, 0.46);
        vinylSfx.playVinylScratch();
        if (shouldRecord) {
          appendRecordedSegment({
            kind: "sfx-scratch",
            label: options?.label ?? "Vinyl Baby Scratch",
          });
        }
        return true;
      }

      if (!settings.sfxSweepEnabled) return false;
      lastBroadcastSfxAtRef.current.sweep = nowMs;
      if (shouldDuck) triggerSfxDuck(880, 0.48);
      vinylSfx.playStationSweep();
      if (shouldRecord) {
        appendRecordedSegment({
          kind: "sfx-sweep",
          label: options?.label ?? "Station Sweep & Impact",
        });
      }
      return true;
    },
    [appendRecordedSegment, triggerSfxDuck],
  );

  // Pre-warm browser voice list so natural voices are ready if needed
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const warmVoices = () => {
      try {
        window.speechSynthesis.getVoices();
      } catch {
        // Ignore browser speech errors
      }
    };
    warmVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged", warmVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.("voiceschanged", warmVoices);
    };
  }, []);

  const resetSignedOutStudioState = useCallback(() => {
    const cleanDefault = sanitizeSettingsForEntitlements(
      DEFAULT_STUDIO_SETTINGS,
      [],
    );
    authUserRef.current = null;
    setAuthUser(null);
    setStudentProfile(createDefaultStudentProfile());
    setStudySessions([]);
    setCollectedAlbums([]);
    setSavedStations([]);
    setTracks([]);
    tracksRef.current = [];
    originalTracksRef.current = [];
    setCurrentIndex(0);
    indexRef.current = 0;
    setPhase("idle");
    phaseRef.current = "idle";
    setIsPlaying(false);
    isPlayingRef.current = false;
    setTurns([]);
    setStudioSettings(cleanDefault);
    studioSettingsRef.current = cleanDefault;
    setBanterMode("every");
    setAutoDjEnabled(true);
    setIsLoadingCollectedAlbums(false);
    setWinterGiftModalAlbum(null);
    winterGiftAttemptedUidsRef.current.clear();
    breakCueRunIdRef.current += 1;
    breakEndAtMsRef.current = null;
    setBreakRitualEnabled(false);
    setBreakRitualPhase("idle");
    setBreakRemainingSec(300);
    recordStoreLoadedDateRef.current = null;
    setDailyOffers([]);
    clearCachedDailyStore();
    setStudioView("input");
  }, []);

  const applyAccountHydration = useCallback(
    (payload: AccountHydrationPayload, preserveView = false) => {
      const user = payload.user;
      if (!preserveView && authUserRef.current?.uid === user.uid) {
        return;
      }
      authUserRef.current = user;
      setAuthUser(user);
      setShopError(null);

      const sessions = payload.studySessions ?? [];
      const cloudStations = (payload.savedStations ?? []).slice(
        0,
        FREE_CUSTOM_PLAYLIST_LIMIT,
      );
      const cloudAlbums = payload.collectedAlbums ?? [];

      const inferredPicked =
        payload.profile.hasPickedStarterPlaylist ||
        cloudStations.length > 0 ||
        cloudAlbums.length > 0 ||
        payload.profile.completedSessions > 0;

      if (inferredPicked && !payload.profile.hasPickedStarterPlaylist) {
        void markCloudStarterPlaylistPicked().catch(() => {});
      }

      const resolvedProfile: StudentProfile = {
        ...payload.profile,
        hasPickedStarterPlaylist: inferredPicked,
      };

      setStudentProfile(resolvedProfile);
      const cleanCloudSettings = sanitizeSettingsForEntitlements(
        resolvedProfile.settings,
        resolvedProfile.unlockedItems,
      );
      setStudioSettings(cleanCloudSettings);
      studioSettingsRef.current = cleanCloudSettings;
      saveStudioSettings(cleanCloudSettings);
      setStudySessions(sessions);
      setSavedStations(cloudStations);

      let resolvedAlbums = cloudAlbums;
      if (cloudStations[0] && cloudStations[0].tracks.length > 0) {
        const starterBackfill = groupTracksIntoStarterAlbums(
          cloudStations[0].tracks,
          user.uid,
          cloudAlbums,
          cloudAlbums.length,
        );
        if (starterBackfill.length > 0) {
          resolvedAlbums = [...cloudAlbums, ...starterBackfill];
          void syncStarterPlaylistAlbumsToCloud(starterBackfill).catch(
            () => {},
          );
        }
      }
      setCollectedAlbums(resolvedAlbums);
      setIsLoadingCollectedAlbums(false);
      recordStoreLoadedDateRef.current = null;
      const hydratedSignals = buildDailyStorePersonalizationSignals({
        collectedAlbums: resolvedAlbums,
        savedStations: cloudStations,
        boothTracks: tracksRef.current,
        tasteProfile: resolvedProfile.tasteProfile,
      });
      const hydratedDailyCached = loadCachedDailyStore(getLocalDateKey(), {
        uid: user.uid,
        hasSignals: hydratedSignals.hasSignals,
      });
      setDailyOffers(hydratedDailyCached ?? []);

      if (preserveView) return;

      if (!resolvedProfile.hasPickedStarterPlaylist) {
        if (tracksRef.current.length === 0) {
          setStudioView("input");
        }
      } else if (tracksRef.current.length === 0) {
        const starterStation = cloudStations[0];
        const fallbackAlbum =
          resolvedAlbums.find((a) => a.isPinned) ?? resolvedAlbums[0];
        if (starterStation && starterStation.tracks.length > 0) {
          originalTracksRef.current = starterStation.tracks;
          activeShelfAlbumIdRef.current = null;
          setActiveShelfAlbumId(null);
          setTracks(starterStation.tracks);
          tracksRef.current = starterStation.tracks;
          setShowName(starterStation.showName);
          setHosts(starterStation.hosts);
          hostsRef.current = starterStation.hosts;
          setCurrentIndex(0);
          indexRef.current = 0;
          setPhase("idle");
          phaseRef.current = "idle";
          setStudioView("booth");
        } else if (fallbackAlbum && fallbackAlbum.tracks.length > 0) {
          const albumTracks = sanitizePortableTracks(
            fallbackAlbum.tracks,
            isPlaylistCustomDiscAlbum(fallbackAlbum) ? MAX_PLAYLIST_DISC_TRACKS : 50,
          );
          originalTracksRef.current = albumTracks;
          activeShelfAlbumIdRef.current = fallbackAlbum.id;
          setActiveShelfAlbumId(fallbackAlbum.id);
          setTracks(albumTracks);
          tracksRef.current = albumTracks;
          setShowName(fallbackAlbum.title.slice(0, 64));
          setCrateNote(
            `${fallbackAlbum.artist} · ${fallbackAlbum.pressing.editionLabel}`,
          );
          setCurrentIndex(0);
          indexRef.current = 0;
          setPhase("idle");
          phaseRef.current = "idle";
          setStudioView("booth");
        } else {
          setStudioView("shop");
        }
      }
    },
    [],
  );

  const ensureTrackPressingLoaded = useCallback(async (track: Track) => {
    const getAlbumKey = (t: Track) =>
      `${t.artist.trim().toLowerCase()}|${(t.album || t.title).trim().toLowerCase()}`;
    const isUsefulDiscInfo = (raw: unknown): raw is DiscArtInfo => {
      if (!raw || typeof raw !== "object") return false;
      const info = raw as DiscArtInfo;
      return Boolean(
        info.source ||
          info.discArtUrl ||
          info.vinylColorHex ||
          info.pressingType ||
          (Array.isArray(info.variants) && info.variants.length > 0),
      );
    };
    const mergeDiscInfoWaves = (
      fastInfo: DiscArtInfo | null,
      deepInfo: DiscArtInfo,
    ): DiscArtInfo => {
      if (!fastInfo) return deepInfo;
      const combinedVariants = [
        ...(Array.isArray(fastInfo.variants) ? fastInfo.variants : []),
        ...(Array.isArray(deepInfo.variants) ? deepInfo.variants : []),
      ];
      return {
        ...deepInfo,
        discArtUrl: deepInfo.discArtUrl ?? fastInfo.discArtUrl ?? null,
        pressingPhotoUrl:
          deepInfo.pressingPhotoUrl ?? fastInfo.pressingPhotoUrl ?? null,
        vinylColorHex: deepInfo.vinylColorHex ?? fastInfo.vinylColorHex ?? null,
        vinylSecondaryHex:
          deepInfo.vinylSecondaryHex ?? fastInfo.vinylSecondaryHex ?? null,
        vinylColorLabel:
          deepInfo.vinylColorLabel ?? fastInfo.vinylColorLabel ?? null,
        pressingType: deepInfo.pressingType ?? fastInfo.pressingType ?? null,
        pressingFormat:
          deepInfo.pressingFormat ?? fastInfo.pressingFormat ?? null,
        source: deepInfo.source ?? fastInfo.source ?? null,
        variants: combinedVariants.length > 0 ? combinedVariants : undefined,
      };
    };
    const applyAlbumInfoToTracks = (albumKey: string, info: DiscArtInfo) => {
      const matchingIds = tracksRef.current
        .filter((t) => getAlbumKey(t) === albumKey)
        .map((t) => t.id);
      if (matchingIds.length === 0) return;
      setDiscInfoByTrackId((prev) => {
        const next = { ...prev };
        for (const id of matchingIds) {
          next[id] = info;
        }
        return next;
      });
    };

    const albumKey = getAlbumKey(track);
    const cachedAlbum = discInfoByAlbumKeyRef.current.get(albumKey);
    if (
      cachedAlbum?.isFull &&
      Date.now() - cachedAlbum.fetchedAt < 15 * 60_000
    ) {
      if (!discInfoByTrackIdRef.current[track.id]) {
        applyAlbumInfoToTracks(albumKey, cachedAlbum.info);
      }
      return;
    }

    if (cachedAlbum?.info && !discInfoByTrackIdRef.current[track.id]) {
      applyAlbumInfoToTracks(albumKey, cachedAlbum.info);
    }

    attemptedDiscArtRef.current.set(albumKey, Date.now());
    setIsLoadingDiscArtTrackId(track.id);

    const raceTimeout = <T,>(promise: Promise<T>, ms: number): Promise<T | null> =>
      Promise.race([
        promise.catch(() => null),
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), ms)),
      ]);

    try {
      let fastInfo: DiscArtInfo | null = cachedAlbum?.info ?? null;
      if (!fastInfo) {
        const fastRaw = await raceTimeout(
          lookupDiscArtSmart({
            artist: track.artist,
            title: track.title,
            album: track.album || "",
            fast: true,
          }),
          3500,
        );
        if (isUsefulDiscInfo(fastRaw)) {
          fastInfo = fastRaw;
          discInfoByAlbumKeyRef.current.set(albumKey, {
            info: fastRaw,
            isFull: false,
            fetchedAt: Date.now(),
          });
          applyAlbumInfoToTracks(albumKey, fastRaw);
        }
      }

      const deepRaw = await raceTimeout(
        lookupDiscArtSmart({
          artist: track.artist,
          title: track.title,
          album: track.album || "",
          fast: false,
        }),
        6000,
      );
      if (isUsefulDiscInfo(deepRaw)) {
        const merged = mergeDiscInfoWaves(fastInfo, deepRaw);
        discInfoByAlbumKeyRef.current.set(albumKey, {
          info: merged,
          isFull: true,
          fetchedAt: Date.now(),
        });
        applyAlbumInfoToTracks(albumKey, merged);
      } else if (fastInfo) {
        discInfoByAlbumKeyRef.current.set(albumKey, {
          info: fastInfo,
          isFull: true,
          fetchedAt: Date.now(),
        });
      }
    } finally {
      setIsLoadingDiscArtTrackId((prev) => (prev === track.id ? null : prev));
    }
  }, []);

  const prepareBootWorkspaceRef = useRef<
    (_payload?: AccountHydrationPayload) => Promise<void>
  >(async () => {});

  const finishBootLoadingUnauthenticated = useCallback(async () => {
    const token = (bootPrepTokenRef.current += 1);
    setBootLoadingTasks([
      {
        id: "session",
        label: "Signing in & loading student desk",
        status: "done",
        weight: 2,
      },
      {
        id: "environment",
        label: "Loading studio typography & local clock",
        status: "active",
        weight: 1,
      },
    ]);
    await waitForDocumentFonts(1500);
    if (bootPrepTokenRef.current !== token) return;
    setBootLoadingTasks((prev) =>
      updateLoadingTask(prev, "environment", "done"),
    );
    await new Promise((r) => window.setTimeout(r, 140));
    if (bootPrepTokenRef.current !== token) return;
    setIsBootWorkspaceLoading(false);
  }, []);

  // Subscribe to Firebase Auth state (or restore Local Guest Mode / ?autostart=1)
  useEffect(() => {
    let cancelled = false;
    const unsubscribe = subscribeToStudentAuth((firebaseUser) => {
      if (cancelled) return;
      if (firebaseUser) {
        void (async () => {
          const challenge = await fetchCloudSecurityChallenge(firebaseUser);
          if (cancelled) return;

          if (!challenge) {
            setPendingSecurityPrompt({
              mode: "setup",
              email: firebaseUser.email || "your account",
            });
            authUserRef.current = null;
            setAuthUser(null);
            setIsLoadingCollectedAlbums(false);
            setAuthReady(true);
            await finishBootLoadingUnauthenticated();
            return;
          }

          if (!isSecurityQuestionVerifiedOnDevice(firebaseUser.uid)) {
            setPendingSecurityPrompt({
              mode: "verify",
              email: firebaseUser.email || "your account",
              challenge,
            });
            authUserRef.current = null;
            setAuthUser(null);
            setIsLoadingCollectedAlbums(false);
            setAuthReady(true);
            await finishBootLoadingUnauthenticated();
            return;
          }

          setPendingSecurityPrompt(null);
          setIsLoadingCollectedAlbums(true);
          setBootLoadingTasks((prev) =>
            updateLoadingTask(
              prev,
              "session",
              "active",
              "Syncing student profile, shelf & stations",
            ),
          );
          const hydration = await hydrateFirebaseStudentAccount(firebaseUser);
          if (cancelled) return;
          applyAccountHydration(hydration, false);
          setAuthReady(true);
          await prepareBootWorkspaceRef.current(hydration);
        })().catch((err) => {
          if (cancelled) return;
          setIsLoadingCollectedAlbums(false);
          setAuthError(
            err instanceof Error
              ? err.message
              : "Could not load your student account.",
          );
          setAuthReady(true);
          setIsBootWorkspaceLoading(false);
        });
        return;
      }

      setPendingSecurityPrompt(null);

      const wantsAutostart =
        typeof window !== "undefined" &&
        new URLSearchParams(window.location.search).get("autostart") === "1";

      if (isGuestModeEnabled() || wantsAutostart) {
        const guestHydration = hydrateGuestStudentAccount();
        applyAccountHydration(guestHydration, false);
        setAuthReady(true);
        void prepareBootWorkspaceRef.current(guestHydration);
        return;
      }

      authUserRef.current = null;
      setAuthUser(null);
      setIsLoadingCollectedAlbums(false);
      setAuthReady(true);
      void finishBootLoadingUnauthenticated();
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [applyAccountHydration, finishBootLoadingUnauthenticated]);

  // Live-sync student profile document from Firestore when signed in with Firebase
  const authUid = authUser?.uid ?? null;
  const authDisplayName = authUser?.displayName || "Student";
  useEffect(() => {
    if (!authReady || !authUid || isGuestUid(authUid)) return;
    return subscribeToCloudStudentProfile(
      authUid,
      authDisplayName,
      (nextProfile) => {
        setStudentProfile(nextProfile);
        const cleanSettings = sanitizeSettingsForEntitlements(
          nextProfile.settings,
          nextProfile.unlockedItems,
        );
        setStudioSettings(cleanSettings);
        studioSettingsRef.current = cleanSettings;
        saveStudioSettings(cleanSettings);
      },
    );
  }, [authDisplayName, authReady, authUid]);

  // Animate header coin pill when balance increases
  useEffect(() => {
    const prev = prevCoinsForPulseRef.current;
    prevCoinsForPulseRef.current = studentProfile.coins;
    if (studentProfile.coins > prev) {
      setCoinBoostPulse(true);
      const timer = window.setTimeout(() => setCoinBoostPulse(false), 1200);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [studentProfile.coins]);

  // Ensure Pick Music & Arrange remain closed permanently after starter playlist lock
  useEffect(() => {
    if (
      authUser &&
      !isLoadingCollectedAlbums &&
      hasPickedStarterPlaylist &&
      !isPreBoothTimerOpen &&
      (studioView === "input" || studioView === "arrange")
    ) {
      setStudioView(
        tracks.length > 0
          ? "booth"
          : collectedAlbums.length > 0
            ? "shelf"
            : "shop",
      );
    }
  }, [
    authUser,
    collectedAlbums.length,
    hasPickedStarterPlaylist,
    isLoadingCollectedAlbums,
    isPreBoothTimerOpen,
    studioView,
    tracks.length,
  ]);

  // Automatically grant the free Billie Eilish "come out and play" Winter Gift when a signed-in account enters the shop
  useEffect(() => {
    if (
      !authReady ||
      !authUser ||
      isGuestUid(authUser.uid) ||
      isGuestModeEnabled() ||
      studioView !== "shop" ||
      isLoadingCollectedAlbums
    ) {
      return;
    }

    const alreadyOwnsGift = collectedAlbums.some(
      (a) =>
        a.id === WINTER_GIFT_ALBUM_ID ||
        a.collectionId === WINTER_GIFT_ALBUM_ID ||
        a.source === "winter-gift",
    );
    if (alreadyOwnsGift) {
      return;
    }

    if (winterGiftAttemptedUidsRef.current.has(authUser.uid)) {
      return;
    }
    winterGiftAttemptedUidsRef.current.add(authUser.uid);

    let cancelled = false;
    void claimCloudWinterGift(collectedAlbumsRef.current.length)
      .then((gift) => {
        if (cancelled || !gift) return;
        setCollectedAlbums((prev) => {
          const exists = prev.some(
            (a) =>
              a.id === gift.id ||
              a.collectionId === gift.collectionId ||
              a.source === "winter-gift",
          );
          if (exists) return prev;
          return [...prev, gift].sort((a, b) => a.shelfOrder - b.shelfOrder);
        });
        if (sfxEnabledRef.current) {
          vinylSfx.playRadioChime({ force: true });
        }
        setWinterGiftModalAlbum(gift);
      })
      .catch((err) => {
        console.warn("Could not claim Winter Gift single:", err);
      });

    return () => {
      cancelled = true;
    };
  }, [
    authReady,
    authUser,
    collectedAlbums,
    isLoadingCollectedAlbums,
    studioView,
  ]);

  const stopBreakRitualCue = useCallback(() => {
    breakCueRunIdRef.current += 1;
    if (breakCueAudioRef.current) {
      try {
        breakCueAudioRef.current.pause();
        breakCueAudioRef.current.removeAttribute("src");
        breakCueAudioRef.current.load();
      } catch {
        // Ignore
      }
    }
    if (breakCueObjectUrlRef.current) {
      try {
        URL.revokeObjectURL(breakCueObjectUrlRef.current);
      } catch {
        // Ignore
      }
      breakCueObjectUrlRef.current = null;
    }
    if (
      phaseRef.current !== "playing-break" &&
      typeof window !== "undefined" &&
      "speechSynthesis" in window
    ) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }, []);

  const speakBreakRitualCue = useCallback(
    async (text: string) => {
      const isHostBreakActive = () => phaseRef.current === "playing-break";
      stopBreakRitualCue();
      if (
        isMutedRef.current ||
        studioSettingsRef.current.voiceVolume <= 0.02 ||
        isHostBreakActive()
      ) {
        return;
      }
      const runId = breakCueRunIdRef.current;
      const activeHosts = hostsRef.current;
      const hostPersona = activeHosts[0];

      try {
        const tts = await synthesizeBreakAudioSmart(
          [{ host: hostPersona.name, slot: "A", text }],
          activeHosts,
          "solo",
          2600,
        );
        if (
          breakCueRunIdRef.current !== runId ||
          isMutedRef.current ||
          isHostBreakActive()
        ) {
          return;
        }
        if (tts.audio && tts.mimeType) {
          const url = base64ToRawBlobUrl(tts.audio, tts.mimeType);
          if (url) {
            breakCueObjectUrlRef.current = url;
            const cueAudio = breakCueAudioRef.current ?? new Audio();
            breakCueAudioRef.current = cueAudio;
            cueAudio.volume = studioSettingsRef.current.voiceVolume;
            const cleanupCueUrl = () => {
              if (breakCueObjectUrlRef.current === url) {
                try {
                  URL.revokeObjectURL(url);
                } catch {
                  // Ignore
                }
                breakCueObjectUrlRef.current = null;
              }
            };
            cueAudio.onended = cleanupCueUrl;
            cueAudio.onerror = cleanupCueUrl;
            cueAudio.src = url;
            triggerSfxDuck(6200, 0.32);
            await cueAudio.play();
            return;
          }
        }
      } catch {
        // Fall through to browser speech synthesis if TTS audio fails
      }

      if (
        breakCueRunIdRef.current !== runId ||
        isMutedRef.current ||
        isHostBreakActive() ||
        typeof window === "undefined" ||
        !("speechSynthesis" in window)
      ) {
        return;
      }

      try {
        const voices = await getLoadedSpeechVoices();
        if (
          breakCueRunIdRef.current !== runId ||
          isMutedRef.current ||
          isHostBreakActive()
        ) {
          return;
        }
        const { voiceA, singleVoice } = pickBrowserSpeechDuo(
          voices,
          activeHosts,
        );
        window.speechSynthesis.resume();
        const utterance = new SpeechSynthesisUtterance(text);
        if (voiceA) {
          utterance.voice = voiceA;
          utterance.lang = voiceA.lang || "en-US";
        } else {
          utterance.lang = "en-US";
        }
        const { rate, pitch } = computeBrowserSpeechProsody(
          hostPersona,
          voiceA ?? null,
          singleVoice,
          "A",
        );
        utterance.rate = rate;
        utterance.pitch = pitch;
        utterance.volume = studioSettingsRef.current.voiceVolume;
        triggerSfxDuck(5200, 0.34);
        window.speechSynthesis.speak(utterance);
      } catch {
        // Ignore browser speech fallback errors
      }
    },
    [stopBreakRitualCue, triggerSfxDuck],
  );

  const finalizeStudyCompletion = useCallback(
    (completedMinutes: number) => {
      studyEndAtMsRef.current = null;
      const cleanMinutes = clampStudyMinutes(completedMinutes);
      const activeCoopRoomId =
        liveRoomSessionRef.current?.roomId ?? tunedRoomIdRef.current ?? null;
      const peerCount = activeCoopRoomId ? coopPeerCountRef.current : 0;
      const baseCoins = calculateStudyCoins(cleanMinutes);
      const coopBonusCoins =
        peerCount >= 1 ? calculateCoopBonusCoins(cleanMinutes, peerCount) : 0;
      const earned = baseCoins + coopBonusCoins;
      const previousBalance = studentProfileRef.current.coins;
      const newBalance = Math.min(1000000, previousBalance + earned);

      setStudyRemainingSec(0);
      setLastEarnedCoins(earned);
      setStudyTimerPhase("completed");

      if (sfxEnabledRef.current) {
        vinylSfx.playRadioChime({ force: true });
      }

      const activeUser = authUserRef.current;
      const seedStreak = mergeStreakWithSessionHistory(
        studentProfileRef.current.streakState,
        studySessionsRef.current,
      );
      const prevUnclaimed = getUnclaimedMilestoneCount(seedStreak);
      const nextLocalStreak = advanceStreakForStudyCompletion(seedStreak);
      const nextUnclaimed = getUnclaimedMilestoneCount(nextLocalStreak);

      const currentSpinningTrack = tracksRef.current[indexRef.current] ?? null;
      const matchedAlbum = findMatchingCollectedAlbum(
        collectedAlbumsRef.current,
        currentSpinningTrack,
      );
      const currentCourse = activeCourseRef.current;
      const startedHour =
        studyStartedHourRef.current ?? new Date().getHours();
      studyStartedHourRef.current = null;
      const breakArmed = breakRitualEnabledRef.current;

      setRewardPopupData({
        earnedCoins: earned,
        coopBonusCoins,
        previousBalance,
        newBalance,
        durationMinutes: cleanMinutes,
        streakDays: nextLocalStreak.currentStreak,
        hasNewMilestone: nextUnclaimed > prevUnclaimed,
        breakRitualArmed: breakArmed,
        courseTitle: currentCourse?.title ?? null,
        examDateIso: currentCourse?.examDateIso ?? null,
        stampTargetAlbum: matchedAlbum
          ? {
              id: matchedAlbum.id,
              title: matchedAlbum.title,
              artist: matchedAlbum.artist,
            }
          : null,
      });

      if (breakArmed) {
        void speakBreakRitualCue(
          `Great focus block — ${cleanMinutes} minutes done. Your optional 5-minute break ritual is ready whenever you want to stretch and rest your eyes.`,
        );
      }

      const completionMeta: StudyCompletionMeta = {
        courseId: currentCourse?.id ?? null,
        courseTitle: currentCourse?.title ?? null,
        examDateIso: currentCourse?.examDateIso ?? null,
        albumId: matchedAlbum?.id ?? null,
        albumTitle: matchedAlbum?.title ?? currentSpinningTrack?.album ?? null,
        albumArtist:
          matchedAlbum?.artist ?? currentSpinningTrack?.artist ?? null,
        coopRoomId: activeCoopRoomId,
        coopPeerCount: peerCount,
        startedHour,
      };

      if (activeUser) {
        void recordCloudStudyCompletion(cleanMinutes, completionMeta)
          .then(({ session, profile }) => {
            setStudySessions((prev) => [session, ...prev].slice(0, 120));
            setStudentProfile(profile);
          })
          .catch((err) => {
            setNotice(
              err instanceof Error
                ? err.message
                : "Could not save study session to account.",
            );
          });
      }

      if (
        liveRoomSessionRef.current &&
        roomWsRef.current?.readyState === WebSocket.OPEN
      ) {
        roomWsRef.current.send(
          JSON.stringify({
            type: "room:coop-timer",
            roomId: liveRoomSessionRef.current.roomId,
            hostKey: liveRoomSessionRef.current.hostKey,
            coopTimer: {
              phase: "completed",
              durationMinutes: cleanMinutes,
              remainingSec: 0,
              endsAtMs: null,
              courseTitle: currentCourse?.title ?? null,
              updatedAt: Date.now(),
            } satisfies CoopTimerState,
          }),
        );
      }

      setNotice(
        coopBonusCoins > 0
          ? `Study block done! +${earned} coins (+${coopBonusCoins} Co-Op bonus) · ${nextLocalStreak.currentStreak}d streak.`
          : nextUnclaimed > prevUnclaimed
            ? `Study session complete! +${earned} coins · ${nextLocalStreak.currentStreak}d streak & new milestone reward ready!`
            : `Study session complete! +${earned} coins · ${nextLocalStreak.currentStreak}d streak logged.`,
      );
    },
    [speakBreakRitualCue],
  );

  // Study Timer countdown & completion-only coin payout
  useEffect(() => {
    if (studyTimerPhase !== "running") return;

    const tick = () => {
      const endMs = studyEndAtMsRef.current;
      if (!endMs) return;
      const remainingMs = endMs - Date.now();
      if (remainingMs <= 0) {
        lastCompletedCoopStampRef.current = endMs;
        finalizeStudyCompletion(studyMinutes);
        return;
      }
      setStudyRemainingSec(Math.ceil(remainingMs / 1000));
    };

    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [finalizeStudyCompletion, studyTimerPhase, studyMinutes]);

  // Optional Host-Guided 5-Minute Break Ritual countdown
  useEffect(() => {
    if (breakRitualPhase !== "active") return;

    const tick = () => {
      const endMs = breakEndAtMsRef.current;
      if (!endMs) return;
      const remainingMs = endMs - Date.now();
      if (remainingMs <= 0) {
        breakEndAtMsRef.current = null;
        setBreakRemainingSec(0);
        setBreakRitualPhase("done");
        if (sfxEnabledRef.current) {
          vinylSfx.playRadioChime({ force: true });
        }
        void speakBreakRitualCue(
          "Five-minute break complete. Ready for your next focus block whenever you are.",
        );
        setNotice("5-minute break complete — ready for your next focus block.");
        return;
      }
      const remSec = Math.ceil(remainingMs / 1000);
      setBreakRemainingSec(remSec);
      const elapsedSec = 300 - remSec;
      const nextStep = Math.min(2, Math.floor(elapsedSec / 100));
      if (nextStep > breakCueStepRef.current) {
        breakCueStepRef.current = nextStep;
        if (nextStep === 1) {
          void speakBreakRitualCue(
            "Step two of your break: drop your shoulders, unclench your jaw, and roll both wrists.",
          );
        } else if (nextStep === 2) {
          void speakBreakRitualCue(
            "Final minute and a half of your break: sip some water and take three slow breaths.",
          );
        }
      }
    };

    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [breakRitualPhase, speakBreakRitualCue]);

  useEffect(() => {
    return () => {
      cancelSkipFade();
      clearPlaybackRecoveryTimers();
      cancelPrefetchTimer();
      cancelCommentaryPause();
      cancelBrowserSpeech();
      stopBreakRitualCue();
      if (volumeRafRef.current !== null) {
        window.clearInterval(volumeRafRef.current);
      }
      if (fullscreenVerifyTimersRef.current.length > 0) {
        fullscreenVerifyTimersRef.current.forEach((id) =>
          window.clearTimeout(id),
        );
        fullscreenVerifyTimersRef.current = [];
      }
      if (keepaliveUrlRef.current) {
        URL.revokeObjectURL(keepaliveUrlRef.current);
        keepaliveUrlRef.current = null;
      }
      revokeAllObjectUrls();
    };
  }, [
    cancelBrowserSpeech,
    cancelCommentaryPause,
    cancelPrefetchTimer,
    cancelSkipFade,
    clearPlaybackRecoveryTimers,
    revokeAllObjectUrls,
  ]);

  // Keep a silent top-level <audio> stream active during broadcast so browsers do not throttle timers or suspend YouTube/audio on tab switch
  useEffect(() => {
    const keepalive = keepaliveAudioRef.current;
    if (!keepalive) return;

    if (isPlaying && phase !== "idle") {
      if (!keepaliveUrlRef.current) {
        keepaliveUrlRef.current = createSilentKeepaliveWavUrl();
      }
      if (keepalive.src !== keepaliveUrlRef.current) {
        keepalive.src = keepaliveUrlRef.current;
      }
      keepalive.volume = 0.005;
      if (keepalive.paused) {
        void keepalive.play().catch(() => {});
      }
    } else if (!keepalive.paused) {
      keepalive.pause();
    }
  }, [isPlaying, phase]);

  // Interval-driven volume envelope & time polling (runs reliably even when tab is backgrounded, unlike requestAnimationFrame)
  useEffect(() => {
    if (volumeRafRef.current !== null) {
      window.clearInterval(volumeRafRef.current);
      volumeRafRef.current = null;
    }

    const tickVolume = () => {
      const nowMs = performance.now();
      const isTabHidden =
        typeof document !== "undefined" && Boolean(document.hidden);
      const s = studioSettingsRef.current;
      const masterMul =
        (isMutedRef.current ? 0 : 1) * sleepFadeMultiplierRef.current;

      if (phaseRef.current !== "playing-track") {
        if (!isSkippingFadeRef.current && audioRef.current) {
          audioRef.current.volume = Math.max(
            0,
            Math.min(1, s.voiceVolume * masterMul),
          );
        }
        setFadeStage(null);
        return;
      }

      if (activeTrackEngineRef.current === "youtube") {
        const yt = ytMonitorRef.current;
        const t = yt?.getCurrentTime() ?? 0;
        const d = yt?.getDuration() ?? 0;
        const ytNominalMax = Math.max(
          0.1,
          Math.min(1, s.musicVolume * ytLoudnessTrimRef.current),
        );

        const duckEnv = sfxDuckEnvelopeRef.current;
        let sfxDuckMul = 1;
        if (duckEnv) {
          if (nowMs >= duckEnv.releaseEndMs) {
            sfxDuckEnvelopeRef.current = null;
          } else if (nowMs <= duckEnv.holdEndMs) {
            sfxDuckMul = duckEnv.level;
          } else {
            const progress =
              (nowMs - duckEnv.holdEndMs) /
              Math.max(1, duckEnv.releaseEndMs - duckEnv.holdEndMs);
            sfxDuckMul =
              duckEnv.level +
              (1 - duckEnv.level) * Math.min(1, Math.max(0, progress));
          }
        }

        if (!isSkippingFadeRef.current) {
          let targetVolume = ytNominalMax * masterMul * sfxDuckMul;
          if (!fadeEnabledRef.current) {
            setFadeStage(null);
          } else {
            const fadeSec = Math.max(1, Math.min(6, s.fadeSeconds));
            // Do not stall fade-in at quiet volume when tab is backgrounded
            const fadeIn = isTabHidden
              ? 1
              : t < fadeSec
                ? easeCosine(t / fadeSec)
                : 1;
            const fadeOut =
              d > fadeSec * 2 && d - t <= fadeSec
                ? easeCosine(Math.max(0, d - t) / fadeSec)
                : 1;
            const minAudibleFloor =
              !isMutedRef.current && masterMul > 0
                ? Math.min(0.03, ytNominalMax * masterMul)
                : 0;
            targetVolume = Math.max(
              minAudibleFloor,
              Math.min(
                1,
                Math.min(fadeIn, fadeOut) * ytNominalMax * masterMul * sfxDuckMul,
              ),
            );
            if (fadeOut < 0.98) {
              setFadeStage("out");
            } else if (fadeIn < 0.98) {
              setFadeStage("in");
            } else {
              setFadeStage(null);
            }
          }

          if (Math.abs(targetVolume - ytLiveVolumeRef.current) >= 0.008) {
            yt?.setVolume(targetVolume);
            ytLiveVolumeRef.current = targetVolume;
          }
        }

        if (
          (!isTabHidden || detachModeRef.current !== "none") &&
          nowMs - ytLastUiSyncRef.current >= 350
        ) {
          ytLastUiSyncRef.current = nowMs;
          setCurrentTime(t);
          if (d > 0) setDuration(d);
          setYtLiveVolume(ytLiveVolumeRef.current);
        }

        // Stall watchdog: detect frozen YouTube playback without interrupting legitimate buffering
        const ytState = yt?.getPlayerState() ?? -1;
        const activeTrackId = tracksRef.current[indexRef.current]?.id ?? null;
        const stallTrackKey = activeTrackId
          ? `${activeTrackId}::${activeYoutubeIdRef.current ?? "yt"}`
          : null;
        const stallWatch = playbackStallWatchRef.current;
        if (stallWatch.engine !== "youtube" || stallWatch.trackId !== stallTrackKey) {
          stallWatch.engine = "youtube";
          stallWatch.trackId = stallTrackKey;
          stallWatch.lastTime = t;
          stallWatch.lastProgressAtMs = nowMs;
          stallWatch.nudged = false;
          stallWatch.fallbackTriggered = false;
        } else if (Math.abs(t - stallWatch.lastTime) > 0.04) {
          stallWatch.lastTime = t;
          stallWatch.lastProgressAtMs = nowMs;
          stallWatch.nudged = false;
          stallWatch.fallbackTriggered = false;
        } else if (
          intendedPlayingRef.current &&
          !isSkippingFadeRef.current &&
          stallWatch.lastProgressAtMs > 0 &&
          !stallWatch.fallbackTriggered
        ) {
          const stalledForMs = nowMs - stallWatch.lastProgressAtMs;
          const isBuffering = ytState === 3;
          const fallbackDelayMs = isBuffering
            ? t < 0.05
              ? 14000
              : 13000
            : t < 0.05
              ? 8500
              : 7200;
          if (!isBuffering && ytState !== 1 && stalledForMs >= 2200 && !stallWatch.nudged) {
            stallWatch.nudged = true;
            yt?.play();
          } else if (stalledForMs >= fallbackDelayMs) {
            stallWatch.fallbackTriggered = true;
            void handleYoutubeErrorRef.current();
          }
        }
        return;
      }

      const audio = audioRef.current;
      if (!audio) return;

      if (!isSkippingFadeRef.current) {
        if (!fadeEnabledRef.current) {
          audio.volume = Math.max(0, Math.min(1, s.musicVolume * masterMul));
          setFadeStage(null);
        } else {
          const t = audio.currentTime;
          const d = Number.isFinite(audio.duration) ? audio.duration : 0;
          const fadeSec = Math.max(1, Math.min(6, s.fadeSeconds));

          const fadeIn = isTabHidden
            ? 1
            : t < fadeSec
              ? easeCosine(t / fadeSec)
              : 1;
          const fadeOut =
            d > fadeSec * 2 && d - t <= fadeSec
              ? easeCosine(Math.max(0, d - t) / fadeSec)
              : 1;

          const targetVolume = Math.max(
            0,
            Math.min(1, Math.min(fadeIn, fadeOut) * s.musicVolume * masterMul),
          );
          audio.volume = targetVolume;

          if (fadeOut < 0.98) {
            setFadeStage("out");
          } else if (fadeIn < 0.98) {
            setFadeStage("in");
          } else {
            setFadeStage(null);
          }
        }
      }

      // Stall watchdog for HTML5 audio stream playback
      const activeTrackId = tracksRef.current[indexRef.current]?.id ?? null;
      const stallWatch = playbackStallWatchRef.current;
      const audioTime = audio.currentTime;
      if (stallWatch.engine !== "audio" || stallWatch.trackId !== activeTrackId) {
        stallWatch.engine = "audio";
        stallWatch.trackId = activeTrackId;
        stallWatch.lastTime = audioTime;
        stallWatch.lastProgressAtMs = nowMs;
        stallWatch.nudged = false;
        stallWatch.fallbackTriggered = false;
      } else if (!audio.paused && Math.abs(audioTime - stallWatch.lastTime) > 0.04) {
        stallWatch.lastTime = audioTime;
        stallWatch.lastProgressAtMs = nowMs;
        stallWatch.nudged = false;
        stallWatch.fallbackTriggered = false;
      } else if (
        intendedPlayingRef.current &&
        !isSkippingFadeRef.current &&
        !audio.ended &&
        stallWatch.lastProgressAtMs > 0 &&
        !stallWatch.fallbackTriggered
      ) {
        const stalledForMs = nowMs - stallWatch.lastProgressAtMs;
        if (stalledForMs >= 3200 && !stallWatch.nudged) {
          stallWatch.nudged = true;
          ensureBroadcastAudioBus(audio)?.resume();
          if (audio.paused) {
            void audio.play().catch(() => {});
          }
        } else if (stalledForMs >= 8500 && stallWatch.nudged) {
          stallWatch.fallbackTriggered = true;
          handleAudioErrorRef.current();
        }
      }
    };

    const masterMul =
      (isMutedRef.current ? 0 : 1) * sleepFadeMultiplierRef.current;
    if (isPlaying && phase === "playing-track") {
      tickVolume();
      volumeRafRef.current = window.setInterval(tickVolume, 200);
    } else {
      playbackStallWatchRef.current = {
        engine: null,
        trackId: null,
        lastTime: -1,
        lastProgressAtMs: 0,
        nudged: false,
        fallbackTriggered: false,
      };
      if (phase === "playing-break" && audioRef.current) {
        audioRef.current.volume = Math.max(
          0,
          Math.min(1, studioSettingsRef.current.voiceVolume * masterMul),
        );
        setFadeStage(null);
      } else if (!fadeEnabled || isMuted) {
        const targetMusicVol = Math.max(
          0,
          Math.min(1, studioSettingsRef.current.musicVolume * masterMul),
        );
        if (activeTrackEngineRef.current === "youtube") {
          const scaledYtVol = Math.max(
            0,
            Math.min(1, targetMusicVol * ytLoudnessTrimRef.current),
          );
          ytMonitorRef.current?.setVolume(scaledYtVol);
          ytLiveVolumeRef.current = scaledYtVol;
          setYtLiveVolume(scaledYtVol);
        } else if (audioRef.current) {
          audioRef.current.volume = targetMusicVol;
        }
        setFadeStage(null);
      }
    }

    return () => {
      if (volumeRafRef.current !== null) {
        window.clearInterval(volumeRafRef.current);
        volumeRafRef.current = null;
      }
    };
  }, [
    isPlaying,
    phase,
    activeTrackEngine,
    fadeEnabled,
    isMuted,
    studioSettings.fadeSeconds,
    studioSettings.musicVolume,
    studioSettings.voiceVolume,
  ]);

  // Recover playback immediately if the browser tries to pause or mute audio/YouTube on tab switch
  useEffect(() => {
    if (typeof document === "undefined") return;
    let checkTimerA: number | null = null;
    let checkTimerB: number | null = null;

    const clearChecks = () => {
      if (checkTimerA !== null) {
        window.clearTimeout(checkTimerA);
        checkTimerA = null;
      }
      if (checkTimerB !== null) {
        window.clearTimeout(checkTimerB);
        checkTimerB = null;
      }
    };

    const verifyBackgroundPlayback = () => {
      if (!intendedPlayingRef.current || isSkippingFadeRef.current) return;
      const keepalive = keepaliveAudioRef.current;
      if (keepalive && keepalive.paused && keepaliveUrlRef.current) {
        void keepalive.play().catch(() => {});
      }

      if (
        phaseRef.current === "playing-track" &&
        activeTrackEngineRef.current === "youtube"
      ) {
        const yt = ytMonitorRef.current;
        if (!yt) return;
        const state = yt.getPlayerState();
        if (state !== 1 && state !== 3) {
          yt.play();
        }
        return;
      }

      const audio = audioRef.current;
      if (
        audio &&
        audio.paused &&
        !audio.ended &&
        audio.src &&
        ((phaseRef.current === "playing-track" &&
          activeTrackEngineRef.current === "audio") ||
          phaseRef.current === "playing-break")
      ) {
        void audio.play().catch(() => {});
      }
    };

    const syncHiddenAttr = () => {
      document.documentElement.dataset.pageHidden = document.hidden ? "1" : "0";
    };
    syncHiddenAttr();

    const onVisibilityChange = () => {
      syncHiddenAttr();
      clearChecks();
      if (document.hidden) {
        if (!intendedPlayingRef.current) return;
        verifyBackgroundPlayback();
        checkTimerA = window.setTimeout(verifyBackgroundPlayback, 250);
        checkTimerB = window.setTimeout(verifyBackgroundPlayback, 1100);
      } else {
        if (
          phaseRef.current === "playing-track" &&
          activeTrackEngineRef.current === "youtube"
        ) {
          const t = ytMonitorRef.current?.getCurrentTime() ?? 0;
          const d = ytMonitorRef.current?.getDuration() ?? 0;
          setCurrentTime(t);
          if (d > 0) setDuration(d);
        } else if (audioRef.current && audioRef.current.src) {
          setCurrentTime(audioRef.current.currentTime);
          if (Number.isFinite(audioRef.current.duration)) {
            setDuration(audioRef.current.duration);
          }
        }
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      clearChecks();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      delete document.documentElement.dataset.pageHidden;
    };
  }, []);

  const activeTurnIndex = useMemo(() => {
    if (phase !== "playing-break") return -1;
    if (speechTurnIndex !== null) return speechTurnIndex;
    return getActiveTurnIndex(turns, currentTime, duration);
  }, [phase, speechTurnIndex, turns, currentTime, duration]);

  const activeHostSlot: "A" | "B" | null = useMemo(() => {
    if (phase !== "playing-break" || activeTurnIndex < 0) return null;
    const turn = turns[activeTurnIndex];
    if (!turn) return null;
    return resolveTurnSlot(turn, hosts);
  }, [phase, turns, activeTurnIndex, hosts]);

  const activeHostName: string | null = useMemo(() => {
    if (activeHostSlot === "A") return hostA.name;
    if (activeHostSlot === "B") return hostB.name;
    return null;
  }, [activeHostSlot, hostA.name, hostB.name]);

  const isOnAir = phase === "playing-break" && isPlaying;
  const isRecordSpinning = phase === "playing-track" && isPlaying;
  const isDiscPulledOut = phase === "playing-track" || phase === "playing-break";

  useEffect(() => {
    if (activeTurnIndex >= 0 && turnRefs.current[activeTurnIndex]) {
      turnRefs.current[activeTurnIndex]?.scrollIntoView({
        behavior: prefersReducedMotion ? "auto" : "smooth",
        block: "nearest",
      });
    }
  }, [activeTurnIndex, prefersReducedMotion]);

  const findNextPlayableIndex = useCallback(
    (startIndex: number, list: Track[] = tracksRef.current): number => {
      const useYoutube = studioSettingsRef.current.youtubeFullSongs;
      for (let i = startIndex; i < list.length; i++) {
        if (canPlayTrack(list[i], useYoutube)) {
          return i;
        }
      }
      return -1;
    },
    [],
  );

  const resolveYoutubeForTrack = useCallback(
    async (track: Track): Promise<string | null> => {
      if (track.isLocalFile) return null;
      if (track.youtubeId) return track.youtubeId;
      const inflight = youtubeLookupInFlightRef.current.get(track.id);
      if (inflight) return inflight;

      const promise = (async () => {
        try {
          const data = await lookupYoutubeMatchSmart(track.title, track.artist);
          if (!data) return null;
          const videoId = data.videoId ?? null;
          if (videoId) {
            const candidates =
              Array.isArray(data.candidates) && data.candidates.length > 0
                ? data.candidates
                : [videoId];
            setTracks((prev) => {
              const updated = prev.map((t) =>
                t.id === track.id
                  ? {
                      ...t,
                      youtubeId: videoId,
                      youtubeCandidates: candidates,
                      durationSec: data.durationSec ?? t.durationSec ?? null,
                    }
                  : t,
              );
              tracksRef.current = updated;
              return updated;
            });
            originalTracksRef.current = originalTracksRef.current.map((t) =>
              t.id === track.id
                ? {
                    ...t,
                    youtubeId: videoId,
                    youtubeCandidates: candidates,
                    durationSec: data.durationSec ?? t.durationSec ?? null,
                  }
                : t,
            );
          }
          return videoId;
        } catch {
          return null;
        } finally {
          youtubeLookupInFlightRef.current.delete(track.id);
        }
      })();

      youtubeLookupInFlightRef.current.set(track.id, promise);
      return promise;
    },
    [],
  );

  // Lazily enrich remaining tracks (>12) with YouTube IDs in background on Arrange/Booth
  useEffect(() => {
    if (
      (studioView !== "arrange" && studioView !== "booth") ||
      !studioSettings.youtubeFullSongs
    ) {
      return;
    }
    const missing = tracks.filter(
      (t) => !t.isLocalFile && !t.youtubeId && t.title.trim().length > 0,
    );
    if (missing.length === 0) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        for (let i = 0; i < missing.length; i += 4) {
          if (cancelled) return;
          await Promise.all(
            missing.slice(i, i + 4).map((t) => resolveYoutubeForTrack(t)),
          );
        }
      })();
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [studioView, studioSettings.youtubeFullSongs, tracks, resolveYoutubeForTrack]);

  const buildBreakStudyContext = useCallback(
    (focusTrack: Track | null, activeSettings: StudioSettings): StudyBreakContext | null => {
      const profileSnap = studentProfileRef.current;
      const includeStudyCheckIn = activeSettings.studyCheckInsInBreaks !== false;
      const activeStudyCourse = activeCourseRef.current;
      const timerPhase = studyTimerPhaseRef.current;
      const hasActiveOrDoneTimer =
        timerPhase === "running" ||
        timerPhase === "paused" ||
        timerPhase === "completed";
      const totalMins = clampStudyMinutes(studyMinutesRef.current);
      const remainingMins = Math.max(0, Math.ceil(studyRemainingSecRef.current / 60));
      const elapsedMins =
        timerPhase === "completed"
          ? totalMins
          : timerPhase === "running" || timerPhase === "paused"
            ? Math.max(0, totalMins - remainingMins)
            : 0;

      const access = focusTrack
        ? resolveTrackPressingAccess(
            focusTrack,
            collectedAlbumsRef.current,
            (discInfoByTrackIdRef.current[focusTrack.id] as DiscArtMetadata | undefined) ?? null,
          )
        : null;
      const matchedAlbum = access?.matchedAlbum ?? null;
      const rawPressingLabel =
        (focusTrack ? selectedPressingsRef.current[focusTrack.id]?.label : undefined) ??
        access?.effectiveDiscInfo?.vinylColorLabel ??
        matchedAlbum?.pressing?.editionLabel ??
        null;
      const distinctivePressingLabel =
        rawPressingLabel &&
        !/^(?:standard|classic)\s+black(?:\s+vinyl)?$/i.test(rawPressingLabel.trim())
          ? rawPressingLabel.trim().slice(0, 64)
          : null;
      const sleeveNote = matchedAlbum?.personalNote?.trim().slice(0, 120) || null;
      const favoriteArtists = (profileSnap.tasteProfile?.topArtists ?? [])
        .map((a) => a.trim())
        .filter(Boolean)
        .slice(0, 3);
      const favoriteGenres = (profileSnap.tasteProfile?.topGenres ?? [])
        .map((g) => g.trim())
        .filter(Boolean)
        .slice(0, 2);

      const ctx: StudyBreakContext = {
        ...(favoriteArtists.length > 0 ? { favoriteArtists } : {}),
        ...(favoriteGenres.length > 0 ? { favoriteGenres } : {}),
        ...(matchedAlbum ? { isOwnedAlbum: true } : {}),
        ...(distinctivePressingLabel ? { vinylPressingLabel: distinctivePressingLabel } : {}),
        ...(sleeveNote ? { sleeveNote } : {}),
        ...(includeStudyCheckIn
          ? {
              ...(activeStudyCourse?.title ? { courseTitle: activeStudyCourse.title } : {}),
              ...(activeStudyCourse?.examDateIso
                ? (() => {
                    const days = getDaysUntilExam(activeStudyCourse.examDateIso);
                    return days !== null && days >= 0 ? { daysUntilExam: days } : {};
                  })()
                : {}),
              ...(hasActiveOrDoneTimer
                ? {
                    timerPhase,
                    elapsedMinutes: elapsedMins,
                    remainingMinutes: remainingMins,
                    totalMinutes: totalMins,
                    completedBlocks: profileSnap.completedSessions,
                  }
                : {}),
              currentStreak: profileSnap.streakState?.currentStreak ?? 0,
            }
          : {}),
      };

      return Object.keys(ctx).length > 0 ? ctx : null;
    },
    [],
  );

  const buildBreakCacheKey = useCallback(
    (
      kind: BreakKind,
      prevTrack: Track | null,
      nextTrack: Track | null,
      deepDive: boolean,
      overrides?: {
        hosts?: HostDuo;
        settings?: StudioSettings;
        showLabel?: string;
      },
    ): string => {
      const activeHosts = overrides?.hosts ?? hostsRef.current;
      const activeSettings = overrides?.settings ?? studioSettingsRef.current;
      const showLabel = overrides?.showLabel ?? showNameRef.current;
      const hostSig = getHostSignature(activeHosts, activeSettings);
      const isInLiveBooth = Boolean(liveRoomSessionRef.current || tunedRoomIdRef.current);
      const effectiveIsPublicBooth = Boolean(
        liveRoomSessionRef.current?.isPublic || tunedRoomMetaRef.current?.isPublic,
      );
      const audienceSig = isInLiveBooth
        ? effectiveIsPublicBooth
          ? "pub"
          : "live"
        : "";
      const includeStudyCheckIn = activeSettings.studyCheckInsInBreaks !== false;
      const timerPhase = studyTimerPhaseRef.current;
      const activeStudyCourse = activeCourseRef.current;
      const focusTrack = kind === "outro" ? prevTrack : nextTrack;
      const pressingSig = focusTrack
        ? selectedPressingsRef.current[focusTrack.id]?.label ?? ""
        : "";
      const timerSig =
        timerPhase === "completed"
          ? `done-${studentProfileRef.current.completedSessions}`
          : timerPhase === "running" || timerPhase === "paused"
            ? "active"
            : "idle";
      const studySig = `${pressingSig}:${
        includeStudyCheckIn
          ? `${activeStudyCourse?.title ?? ""}:${timerSig}`
          : "no-study"
      }`;
      return `${hostSig}|${kind}:${showLabel}:${prevTrack?.id ?? "start"}->${nextTrack?.id ?? "end"}:${nextTrack?.requestNote ?? ""}:${audienceSig}:${studySig}:${deepDive ? "deep" : "std"}`;
    },
    [],
  );

  const getOrPrefetchBreak = useCallback(
    (
      _sessionId: number,
      targetIndex: number,
      prevTrack: Track | null,
      nextTrack: Track | null,
      deepDive: boolean,
      kind: BreakKind = nextTrack === null ? "outro" : prevTrack === null ? "intro" : "break",
      options?: {
        callInNote?: CallInNote | null;
        clockContext?: ClockWeatherContext | null;
        timeoutMs?: number;
      },
    ): Promise<CachedBreak | null> => {
      const showLabel = showNameRef.current;
      const trackCount = tracksRef.current.length;
      const activeHosts = hostsRef.current;
      const activeSettings = studioSettingsRef.current;
      const hasCallIn = Boolean(options?.callInNote);
      const skipCache = hasCallIn;
      const activeSessionRoom = liveRoomSessionRef.current;
      const activeTunedId = tunedRoomIdRef.current;
      const isInLiveBooth = Boolean(activeSessionRoom || activeTunedId);
      const effectiveListenerCount = isInLiveBooth
        ? Math.max(1, liveListenerCountRef.current)
        : undefined;
      const effectiveIsPublicBooth = Boolean(
        activeSessionRoom?.isPublic || tunedRoomMetaRef.current?.isPublic,
      );
      const focusTrack = kind === "outro" ? prevTrack : nextTrack;
      const studyContext = buildBreakStudyContext(focusTrack, activeSettings);

      const cacheKey = buildBreakCacheKey(kind, prevTrack, nextTrack, deepDive);
      if (!skipCache) {
        const existing = breakCacheRef.current.get(cacheKey);
        if (existing) {
          return existing;
        }
      }

      const upcomingTrack =
        targetIndex >= 0 && targetIndex + 1 < tracksRef.current.length
          ? tracksRef.current[targetIndex + 1] ?? null
          : null;
      const earlierTracks = playedTrackHistoryRef.current
        .filter(
          (item) =>
            item.title !== prevTrack?.title && item.title !== nextTrack?.title,
        )
        .slice(-5);

      const promise = (async (): Promise<CachedBreak | null> => {
        try {
          warmClockWeatherInBackground();
          const clockCtx =
            options?.clockContext ?? getInstantClockWeatherContext();

          const data = await generateBreakSmart(
            {
              prev: prevTrack,
              next: nextTrack,
              upcomingTrack,
              recentBreaks: recentBreaksRef.current.slice(-6),
              earlierTracks,
              deepDive,
              kind,
              showName: showLabel,
              trackCount,
              trackIndex: targetIndex,
              hosts: activeHosts,
              hostFormat: activeSettings.hostFormat,
              banterLength: activeSettings.banterLength,
              showFormat: activeSettings.showFormat ?? "hangout",
              customVibe: activeSettings.customVibePrompt,
              stationFrequency: activeSettings.stationFrequency,
              stationTagline: activeSettings.stationTagline,
              nonce: `${broadcastSessionSeedRef.current}-r-${breakRoundNonceRef.current}`,
              broadcastSeed: broadcastSessionSeedRef.current,
              callInNote: options?.callInNote
                ? {
                    callerName: options.callInNote.callerName,
                    transcript: options.callInNote.transcript,
                  }
                : null,
              clockContext: clockCtx,
              studyContext,
              isStationId: kind === "station-id",
              listenerCount: effectiveListenerCount,
              isPublicBooth: effectiveIsPublicBooth,
            },
            {
              timeoutMs: options?.timeoutMs ?? BOOTH_BANTER_LIVE_BUDGET_MS,
              fallbackOnFail: true,
            },
          );

          if (!data || !Array.isArray(data.turns) || data.turns.length === 0) {
            if (!skipCache) {
              breakCacheRef.current.delete(cacheKey);
              settledBreakKeysRef.current.delete(cacheKey);
            }
            return null;
          }

          const summary = data.turns
            .map((t) => `${t.host}: ${t.text}`)
            .join(" ")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 320);
          if (summary && recentBreaksRef.current[recentBreaksRef.current.length - 1] !== summary) {
            recentBreaksRef.current = [...recentBreaksRef.current.slice(-5), summary];
          }

          let audioUrl: string | null = null;
          if (data.audio && data.mimeType) {
            try {
              audioUrl = await Promise.race([
                masterVoiceAudioToBlobUrl(data.audio, data.mimeType),
                new Promise<null>((resolve) =>
                  window.setTimeout(() => resolve(null), 2200),
                ),
              ]);
            } catch {
              audioUrl = null;
            }
            if (!audioUrl) {
              audioUrl = base64ToRawBlobUrl(data.audio, data.mimeType);
            }
            if (audioUrl) {
              objectUrlsRef.current.push(audioUrl);
            }
          }

          const resolved: CachedBreak = {
            turns: data.turns,
            audioUrl,
            kind: data.kind ?? kind,
            deepDive: data.deepDive,
            sources: data.sources,
            ttsError: data.ttsError,
          };
          if (!skipCache) {
            if (audioUrl) {
              settledBreakKeysRef.current.add(cacheKey);
            } else {
              breakCacheRef.current.delete(cacheKey);
              settledBreakKeysRef.current.delete(cacheKey);
            }
          }
          return resolved;
        } catch {
          if (!skipCache) {
            breakCacheRef.current.delete(cacheKey);
            settledBreakKeysRef.current.delete(cacheKey);
          }
          return null;
        }
      })();

      if (!skipCache) {
        settledBreakKeysRef.current.delete(cacheKey);
        breakCacheRef.current.set(cacheKey, promise);
      }
      return promise;
    },
    [buildBreakCacheKey, buildBreakStudyContext],
  );

  const fetchMoreAutoDjTracks = useCallback(
    async (notifyWhenExhausted = false): Promise<number> => {
      if (autoDjInFlightRef.current) {
        return autoDjInFlightRef.current;
      }
      const list = tracksRef.current;
      if (list.length === 0) return -1;

      const activeSession = sessionIdRef.current;
      const useYoutube = studioSettingsRef.current.youtubeFullSongs;
      const promise = (async (): Promise<number> => {
        setIsFetchingAutoDj(true);
        try {
          const ownedAlbums = collectedAlbumsRef.current;
          const ownedCount = extractOwnedLibraryTracks(ownedAlbums).length;
          if (ownedCount === 0) {
            if (notifyWhenExhausted) {
              setNotice(
                "Your library is empty — collect albums in the Record Store for Auto-DJ.",
              );
            }
            return -1;
          }

          const candidates = pickAutoDjLibraryTracks(ownedAlbums, list, {
            count: 6,
            useYoutube,
          });
          if (candidates.length === 0) {
            if (notifyWhenExhausted) {
              setNotice(
                "All playable songs from your library are already in this crate.",
              );
            }
            return -1;
          }

          const resolvedCandidates = await Promise.all(
            candidates.map(async (candidate) => {
              if (
                canPlayTrack(candidate, useYoutube) ||
                !useYoutube ||
                candidate.isLocalFile
              ) {
                return candidate;
              }
              try {
                const yt = await lookupYoutubeMatchSmart(
                  candidate.title,
                  candidate.artist,
                );
                if (yt?.videoId) {
                  return {
                    ...candidate,
                    youtubeId: yt.videoId,
                    youtubeCandidates:
                      Array.isArray(yt.candidates) && yt.candidates.length > 0
                        ? yt.candidates
                        : [yt.videoId],
                    durationSec: yt.durationSec ?? candidate.durationSec ?? null,
                    matched: true,
                  };
                }
              } catch {
                // Keep original candidate metadata
              }
              return candidate;
            }),
          );

          if (sessionIdRef.current !== activeSession) {
            return -1;
          }

          const existingKeys = new Set(
            tracksRef.current.map((t) =>
              normalizeLibraryTrackKey(t.title, t.artist),
            ),
          );
          const playablePicked = resolvedCandidates
            .filter((t) => {
              const key = normalizeLibraryTrackKey(t.title, t.artist);
              if (existingKeys.has(key)) return false;
              existingKeys.add(key);
              return canPlayTrack(t, useYoutube);
            })
            .slice(0, 4);

          if (playablePicked.length === 0) {
            if (notifyWhenExhausted) {
              setNotice(
                "All playable songs from your library are already in this crate.",
              );
            }
            return -1;
          }

          const insertStartIdx = tracksRef.current.length;
          const nextList = [...tracksRef.current, ...playablePicked];
          tracksRef.current = nextList;
          setTracks(nextList);
          return insertStartIdx;
        } catch {
          return -1;
        } finally {
          autoDjInFlightRef.current = null;
          setIsFetchingAutoDj(false);
        }
      })();

      autoDjInFlightRef.current = promise;
      return promise;
    },
    [],
  );

  const schedulePrefetchUpcomingBreak = useCallback(
    (currentIdx: number, sessionId: number) => {
      cancelPrefetchTimer();
      const list = tracksRef.current;
      const nextIdx = findNextPlayableIndex(currentIdx + 1, list);

      if (nextIdx === -1) {
        if (autoDjEnabledRef.current) {
          void fetchMoreAutoDjTracks();
          return;
        }
        if (loopEnabledRef.current) {
          if (modeRef.current === "chill") return;
          const wrapIdx = findNextPlayableIndex(0, list);
          if (wrapIdx !== -1 && shouldPlayBanter(wrapIdx, modeRef.current, list)) {
            const prevTrack = list[currentIdx] ?? null;
            const nextTrack = list[wrapIdx];
            if (nextTrack) {
              prefetchTimerRef.current = window.setTimeout(() => {
                prefetchTimerRef.current = null;
                if (
                  sessionIdRef.current === sessionId &&
                  phaseRef.current === "playing-track"
                ) {
                  void getOrPrefetchBreak(
                    sessionId,
                    wrapIdx,
                    prevTrack,
                    nextTrack,
                    false,
                    "break",
                    { timeoutMs: BOOTH_BANTER_PREFETCH_BUDGET_MS },
                  );
                }
              }, 350);
            }
          }
          return;
        }

        if (modeRef.current === "chill") return;
        const lastTrack = list[currentIdx] ?? null;
        if (!lastTrack) return;

        const cacheKey = buildBreakCacheKey("outro", lastTrack, null, false);
        if (breakCacheRef.current.has(cacheKey)) return;

        prefetchTimerRef.current = window.setTimeout(() => {
          prefetchTimerRef.current = null;
          if (
            sessionIdRef.current === sessionId &&
            phaseRef.current === "playing-track"
          ) {
            void getOrPrefetchBreak(
              sessionId,
              currentIdx,
              lastTrack,
              null,
              false,
              "outro",
              { timeoutMs: BOOTH_BANTER_PREFETCH_BUDGET_MS },
            );
          }
        }, 350);
        return;
      }

      const prevTrack = list[currentIdx] ?? null;
      const nextTrack = list[nextIdx];
      if (!nextTrack) return;

      if (!shouldPlayBanter(nextIdx, modeRef.current, list)) {
        return;
      }

      const upcomingKind: BreakKind = shouldUseStationId(
        nextIdx,
        modeRef.current,
        list,
      )
        ? "station-id"
        : "break";
      const deepDive =
        upcomingKind === "station-id"
          ? false
          : shouldUseDeepDive(nextIdx, modeRef.current, list);
      const cacheKey = buildBreakCacheKey(
        upcomingKind,
        prevTrack,
        nextTrack,
        deepDive,
      );
      if (breakCacheRef.current.has(cacheKey)) {
        return;
      }

      // Prefetch upcoming track audio loudness + break quickly into playback so transitions are instant & leveled
      prefetchTimerRef.current = window.setTimeout(() => {
        prefetchTimerRef.current = null;
        if (
          sessionIdRef.current === sessionId &&
          phaseRef.current === "playing-track"
        ) {
          prefetchTrackLoudness(nextTrack);
          void getOrPrefetchBreak(
            sessionId,
            nextIdx,
            prevTrack,
            nextTrack,
            deepDive,
            upcomingKind,
            { timeoutMs: BOOTH_BANTER_PREFETCH_BUDGET_MS },
          );
        }
      }, 350);
    },
    [
      buildBreakCacheKey,
      cancelPrefetchTimer,
      fetchMoreAutoDjTracks,
      findNextPlayableIndex,
      getOrPrefetchBreak,
    ],
  );

  // Pre-warm opening Show Intro and track research notes as soon as tracks enter the crate
  const firstPlayableTrack = useMemo(
    () =>
      tracks.find((t) => canPlayTrack(t, studioSettings.youtubeFullSongs)) ??
      null,
    [tracks, studioSettings.youtubeFullSongs],
  );
  const firstPlayableIndex = useMemo(
    () =>
      tracks.findIndex((t) => canPlayTrack(t, studioSettings.youtubeFullSongs)),
    [tracks, studioSettings.youtubeFullSongs],
  );

  useEffect(() => {
    if (tracks.length === 0) return;
    const headTracks = tracks.slice(0, 4);
    const sig = headTracks.map((t) => `${t.title}::${t.artist}`).join("|");
    if (!sig || prewarmedNotesRef.current.has(sig)) return;
    prewarmedNotesRef.current.add(sig);
    if (prewarmedNotesRef.current.size > 30) {
      const oldest = prewarmedNotesRef.current.values().next().value;
      if (oldest) prewarmedNotesRef.current.delete(oldest);
    }
    const timer = window.setTimeout(() => {
      void prewarmBreakNotesSmart(headTracks);
    }, 350);
    return () => {
      window.clearTimeout(timer);
    };
  }, [tracks]);

  useEffect(() => {
    if (!firstPlayableTrack) return;
    const canPrewarmView =
      isPreBoothTimerOpen ||
      studioView === "arrange" ||
      studioView === "choose" ||
      studioView === "input";
    if (!canPrewarmView) {
      return;
    }
    prefetchTrackLoudness(firstPlayableTrack);
    if (!banterUnlocked || banterMode === "chill" || firstPlayableIndex < 0) {
      return;
    }

    const activeSession = sessionIdRef.current;
    const deepDive = shouldUseDeepDive(
      firstPlayableIndex,
      banterMode,
      tracks,
    );
    const cacheKey = buildBreakCacheKey(
      "intro",
      null,
      firstPlayableTrack,
      deepDive,
      {
        hosts,
        settings: studioSettings,
        showLabel: effectiveShowName,
      },
    );
    if (breakCacheRef.current.has(cacheKey)) {
      return;
    }

    const delayMs = isPreBoothTimerOpen ? 100 : 250;
    const timer = window.setTimeout(() => {
      if (sessionIdRef.current === activeSession) {
        void getOrPrefetchBreak(
          activeSession,
          firstPlayableIndex,
          null,
          firstPlayableTrack,
          deepDive,
          "intro",
          { timeoutMs: BOOTH_BANTER_PREFETCH_BUDGET_MS },
        );
      }
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    studioView,
    isPreBoothTimerOpen,
    banterUnlocked,
    banterMode,
    effectiveShowName,
    hosts,
    studioSettings,
    tracks,
    firstPlayableTrack,
    firstPlayableIndex,
    buildBreakCacheKey,
    getOrPrefetchBreak,
  ]);

  useEffect(() => {
    if (phaseRef.current === "playing-track") {
      schedulePrefetchUpcomingBreak(indexRef.current, sessionIdRef.current);
    }
  }, [banterMode, studyTimerPhase, activeCourse?.title, schedulePrefetchUpcomingBreak]);

  const playAudioPreviewOnElement = useCallback(
    async (playableIndex: number, track: Track) => {
      const audio = audioRef.current;
      if (!audio || !track.preview) return;

      const myPlayToken = (trackPlayTokenRef.current += 1);
      const activeSession = sessionIdRef.current;

      ytMonitorRef.current?.stop();
      activeTrackEngineRef.current = "audio";
      setActiveTrackEngine("audio");
      activeYoutubeIdRef.current = null;
      setActiveYoutubeId(null);

      setCurrentIndex(playableIndex);
      indexRef.current = playableIndex;
      setPhase("playing-track");
      phaseRef.current = "playing-track";
      setCurrentTime(0);
      setDuration(0);

      const bus = ensureBroadcastAudioBus(audio);
      bus?.resume();

      let prepared = getCachedTrackAudio(track);
      if (!prepared) {
        const analysisPromise = analyzeAndPrepareTrackAudio(track);
        const raced = await Promise.race([
          analysisPromise,
          new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 650)),
        ]);
        if (
          trackPlayTokenRef.current !== myPlayToken ||
          sessionIdRef.current !== activeSession
        ) {
          return;
        }
        prepared = raced;
        if (!prepared) {
          void analysisPromise.then((late) => {
            if (
              late &&
              trackPlayTokenRef.current === myPlayToken &&
              sessionIdRef.current === activeSession &&
              phaseRef.current === "playing-track" &&
              activeTrackEngineRef.current === "audio"
            ) {
              ensureBroadcastAudioBus(audioRef.current)?.setMode("music", late.gain);
            }
          });
        }
      }

      const playbackUrl =
        prepared?.playbackUrl ??
        (track.isLocalFile ? track.preview : resolveExportFetchUrl(track.preview));
      const trackGain = prepared?.gain ?? 1.0;
      pinActivePlaybackUrl(playbackUrl);
      bus?.setMode("music", trackGain);

      const isTabHidden =
        typeof document !== "undefined" && Boolean(document.hidden);
      const shouldFadeIn = fadeEnabledRef.current && !isTabHidden;
      audio.volume = isMutedRef.current
        ? 0
        : shouldFadeIn
          ? 0
          : studioSettingsRef.current.musicVolume;
      audio.playbackRate = 1;
      setFadeStage(shouldFadeIn ? "in" : null);
      audio.src = playbackUrl;
      audio.load();

      const useNeedleSfx =
        sfxEnabledRef.current && studioSettingsRef.current.sfxNeedleEnabled;

      try {
        clearPlaybackRecoveryTimers();
        intendedPlayingRef.current = true;
        await audio.play();
        if (
          trackPlayTokenRef.current !== myPlayToken ||
          sessionIdRef.current !== activeSession
        ) {
          return;
        }
        if (useNeedleSfx) vinylSfx.playNeedleDrop();
        activeRecordedIdRef.current = appendRecordedSegment({
          kind: "track",
          label: `${track.artist} - ${track.title}`,
          audioUrl: track.preview,
          fadeIn: fadeEnabledRef.current,
          fadeOut: fadeEnabledRef.current,
          includeNeedleDrop: useNeedleSfx,
        });
        setIsPlaying(true);
        isPlayingRef.current = true;
      } catch {
        intendedPlayingRef.current = false;
        setIsPlaying(false);
        isPlayingRef.current = false;
      }
    },
    [appendRecordedSegment],
  );

  const playTrackAudio = useCallback(
    async (targetIndex: number) => {
      trackPlayTokenRef.current += 1;
      finalizeActiveRecordedSegment(false);
      cancelSkipFade();
      cancelCommentaryPause();
      cancelBrowserSpeech();
      cancelPrefetchTimer();

      const list = tracksRef.current;
      const playableIndex = findNextPlayableIndex(targetIndex, list);
      if (playableIndex === -1) {
        ytMonitorRef.current?.stop();
        activeTrackEngineRef.current = "audio";
        setActiveTrackEngine("audio");
        activeYoutubeIdRef.current = null;
        setActiveYoutubeId(null);
        setPhase("idle");
        phaseRef.current = "idle";
        setIsPlaying(false);
        isPlayingRef.current = false;
        setCurrentTime(0);
        setDuration(0);
        setFadeStage(null);
        setNotice("Reached the end of the crate.");
        return;
      }

      const track = list[playableIndex];
      const activeSession = sessionIdRef.current;
      playedTrackHistoryRef.current = [
        ...playedTrackHistoryRef.current.filter(
          (item) =>
            !(item.title === track.title && item.artist === track.artist),
        ),
        { title: track.title, artist: track.artist },
      ].slice(-8);
      setNotice(null);

      const useFullSongs =
        studioSettingsRef.current.youtubeFullSongs || tunedRoomIdRef.current !== null;
      let resolvedYoutubeId =
        !track.isLocalFile && useFullSongs ? track.youtubeId ?? null : null;

      if (!track.isLocalFile && useFullSongs && !resolvedYoutubeId) {
        resolvedYoutubeId = await resolveYoutubeForTrack(track);
        if (sessionIdRef.current !== activeSession) return;
      }

      if (
        !track.isLocalFile &&
        useFullSongs &&
        resolvedYoutubeId &&
        ytMonitorRef.current
      ) {
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current.removeAttribute("src");
        }
        activeTrackEngineRef.current = "youtube";
        setActiveTrackEngine("youtube");
        activeYoutubeCandidateIdxRef.current = 0;
        activeYoutubeIdRef.current = resolvedYoutubeId;
        setActiveYoutubeId(resolvedYoutubeId);

        setCurrentIndex(playableIndex);
        indexRef.current = playableIndex;
        setPhase("playing-track");
        phaseRef.current = "playing-track";
        setCurrentTime(0);
        setDuration(
          typeof track.durationSec === "number" && track.durationSec > 0
            ? track.durationSec
            : 0,
        );

        const cachedLoudness = getCachedTrackAudio(track);
        const initialYtTrim = computeYoutubeVolumeTrim(
          cachedLoudness?.rmsDb ?? null,
          ytMonitorRef.current.isDesktopWatch?.() ?? false,
        );
        ytLoudnessTrimRef.current = initialYtTrim;
        if (!cachedLoudness && track.preview) {
          void analyzeAndPrepareTrackAudio(track).then((prepared) => {
            if (
              prepared &&
              sessionIdRef.current === activeSession &&
              tracksRef.current[indexRef.current]?.id === track.id &&
              phaseRef.current === "playing-track" &&
              activeTrackEngineRef.current === "youtube"
            ) {
              ytLoudnessTrimRef.current = computeYoutubeVolumeTrim(
                prepared.rmsDb,
                ytMonitorRef.current?.isDesktopWatch?.() ?? false,
              );
            }
          });
        }

        const isTabHidden =
          typeof document !== "undefined" && Boolean(document.hidden);
        const shouldFadeIn = fadeEnabledRef.current && !isTabHidden;
        const maxYtVol = Math.max(
          0.1,
          Math.min(1, studioSettingsRef.current.musicVolume * initialYtTrim),
        );
        // Start YouTube above 0 when not muted so Chromium never classifies it as a muted background video
        const initVol = isMutedRef.current
          ? 0
          : shouldFadeIn
            ? Math.min(0.04, maxYtVol)
            : maxYtVol;
        ytLiveVolumeRef.current = initVol;
        setYtLiveVolume(initVol);
        setFadeStage(shouldFadeIn ? "in" : null);

        const useNeedleSfx =
          sfxEnabledRef.current && studioSettingsRef.current.sfxNeedleEnabled;
        if (useNeedleSfx) vinylSfx.playNeedleDrop();

        clearPlaybackRecoveryTimers();
        intendedPlayingRef.current = true;
        youtubeFallbackSearchedRef.current.delete(track.id);
        youtubeDesktopWatchTriedRef.current.delete(track.id);
        ytMonitorRef.current.loadAndPlay(resolvedYoutubeId, initVol);
        setIsPlaying(true);
        isPlayingRef.current = true;
        if (
          autoDjEnabledRef.current &&
          tracksRef.current.length - 1 - playableIndex <= 1
        ) {
          void fetchMoreAutoDjTracks();
        }
        schedulePrefetchUpcomingBreak(playableIndex, sessionIdRef.current);
        return;
      }

      await playAudioPreviewOnElement(playableIndex, track);
      if (
        autoDjEnabledRef.current &&
        tracksRef.current.length - 1 - playableIndex <= 1
      ) {
        void fetchMoreAutoDjTracks();
      }
      schedulePrefetchUpcomingBreak(playableIndex, sessionIdRef.current);
    },
    [
      cancelBrowserSpeech,
      cancelCommentaryPause,
      cancelPrefetchTimer,
      cancelSkipFade,
      fetchMoreAutoDjTracks,
      finalizeActiveRecordedSegment,
      findNextPlayableIndex,
      playAudioPreviewOnElement,
      resolveYoutubeForTrack,
      schedulePrefetchUpcomingBreak,
    ],
  );

  const completeBroadcastCleanly = useCallback(
    async (sessionId: number, playStinger = true) => {
      finalizeActiveRecordedSegment(false);
      ytMonitorRef.current?.stop();
      activeTrackEngineRef.current = "audio";
      setActiveTrackEngine("audio");
      setActiveYoutubeId(null);

      const useIntroSfx =
        sfxEnabledRef.current && studioSettingsRef.current.sfxIntroEnabled;
      if (playStinger && useIntroSfx) {
        appendRecordedSegment({
          kind: "sfx-outro",
          label: "Show Outro Stinger",
        });
        setPhase("loading-break");
        phaseRef.current = "loading-break";
        setBreakKind("outro");
        breakKindRef.current = "outro";
        vinylSfx.playShowOutro();
        const ok = await waitCommentaryPause("post", 1500, sessionId);
        if (!ok || sessionIdRef.current !== sessionId) return;
      }

      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.playbackRate = 1;
        audioRef.current.volume = studioSettingsRef.current.musicVolume;
      }
      intendedPlayingRef.current = false;
      clearPlaybackRecoveryTimers();
      setPhase("idle");
      phaseRef.current = "idle";
      setIsPlaying(false);
      isPlayingRef.current = false;
      setCurrentTime(0);
      setDuration(0);
      setFadeStage(null);
      setShowCompleted(true);
      setNotice(`Broadcast complete · Thanks for tuning into ${showNameRef.current}!`);
    },
    [appendRecordedSegment, finalizeActiveRecordedSegment, waitCommentaryPause],
  );

  const transitionAfterBreak = useCallback(
    async (targetIndex: number, sessionId: number) => {
      if (tunedRoomIdRef.current) {
        return;
      }
      callInStageRef.current = "idle";
      pendingCallInBreakRef.current = null;
      setActiveCallIn(null);
      if (breakKindRef.current === "outro") {
        await completeBroadcastCleanly(sessionId, true);
        return;
      }
      const exitedKind = breakKindRef.current;
      setPhase("loading-break");
      phaseRef.current = "loading-break";

      const useSweepIntoTrack =
        (exitedKind === "station-id" || exitedKind === "break") &&
        sfxEnabledRef.current &&
        studioSettingsRef.current.sfxSweepEnabled;

      if (useSweepIntoTrack) {
        triggerBroadcastSfx("sweep", {
          duck: false,
          label:
            exitedKind === "station-id"
              ? "Station Sweep · ID Out"
              : "Station Sweep · Into Track",
        });
        const okSweep = await waitCommentaryPause("post", 320, sessionId);
        if (!okSweep || sessionIdRef.current !== sessionId) return;
        triggerSfxDuck(380, 0.56);
      } else {
        const ok = await waitCommentaryPause(
          "post",
          COMMENTARY_PAUSE_MS,
          sessionId,
        );
        if (!ok || sessionIdRef.current !== sessionId) return;
      }

      await playTrackAudio(targetIndex);
    },
    [
      completeBroadcastCleanly,
      playTrackAudio,
      triggerBroadcastSfx,
      triggerSfxDuck,
      waitCommentaryPause,
    ],
  );

  const playBrowserHostedBreak = useCallback(
    async (breakTurns: BanterTurn[], targetIndex: number, sessionId: number) => {
      cancelBrowserSpeech();
      const runId = speechRunIdRef.current;
      speechPausedRef.current = false;

      const totalEstimatedDuration = Math.max(
        breakTurns.reduce(
          (sum, t) => sum + Math.max(2.6, t.text.split(/\s+/).length * 0.48),
          0,
        ),
        6,
      );
      setDuration(totalEstimatedDuration);
      setCurrentTime(0);

      const speechSupported =
        typeof window !== "undefined" && "speechSynthesis" in window;
      const voices = speechSupported ? await getLoadedSpeechVoices() : [];
      if (
        speechRunIdRef.current !== runId ||
        sessionIdRef.current !== sessionId ||
        phaseRef.current !== "playing-break"
      ) {
        return;
      }

      const activeHosts = hostsRef.current;
      const { voiceA, voiceB, singleVoice, hasEnglishVoice } =
        pickBrowserSpeechDuo(voices, activeHosts);

      // On Web/Desktop, always allow OS default speech fallback if studio audio was unavailable
      const canSpeak = speechSupported;
      if (speechSupported && voices.length > 0 && !hasEnglishVoice) {
        setTtsNotice((prev) =>
          prev
            ? prev.includes("English")
              ? prev
              : `${prev} Using device fallback voice.`
            : "Using device fallback voice for host audio.",
        );
      }

      if (canSpeak) {
        // Give Windows SAPI5 a brief beat after cancel() before starting the first utterance
        await new Promise((r) => window.setTimeout(r, 80));
      }

      let elapsedBeforeTurn = 0;
      for (let i = 0; i < breakTurns.length; i++) {
        if (
          speechRunIdRef.current !== runId ||
          sessionIdRef.current !== sessionId ||
          phaseRef.current !== "playing-break"
        ) {
          return;
        }

        const turn = breakTurns[i];
        const slot = resolveTurnSlot(turn, activeHosts);
        const hostPersona = slot === "A" ? activeHosts[0] : activeHosts[1];

        setSpeechTurnIndex(i);
        setCurrentTime(elapsedBeforeTurn);

        const wordCount = Math.max(turn.text.split(/\s+/).length, 3);
        const estimatedMs = Math.max(2400, wordCount * 480);
        const hardMaxMs = Math.max(12_000, wordCount * 950 + 6000);

        const cleanSpoken = humanizeSpokenCueText(
          turn.speechText || turn.text,
          [activeHosts[0].name, activeHosts[1].name],
        );

        await new Promise<void>((resolve) => {
          let settled = false;
          let activeElapsedMs = 0;
          let noStartWaitMs = 0;
          let quietTicks = 0;
          let spokeStarted = false;
          let speechFailed = false;
          let retriedLocalVoice = false;
          let retryPending = false;
          let lastTick = performance.now();
          let activeUtterance: SpeechSynthesisUtterance | null = null;

          const finish = (cancelledSpeech: boolean) => {
            if (settled) return;
            settled = true;
            if (speechTimerRef.current !== null) {
              window.clearInterval(speechTimerRef.current);
              speechTimerRef.current = null;
            }
            if (cancelledSpeech && canSpeak) {
              try {
                window.speechSynthesis.cancel();
              } catch {
                // Ignore
              }
            }
            resolve();
          };

          const speakTurnWithVoice = (chosenVoice: SpeechSynthesisVoice | null) => {
            if (!canSpeak || settled) return;
            try {
              window.speechSynthesis.resume();
              const utterance = new SpeechSynthesisUtterance(cleanSpoken || turn.text);
              activeUtterance = utterance;
              if (chosenVoice) {
                utterance.voice = chosenVoice;
                utterance.lang = chosenVoice.lang || "en-US";
              } else {
                utterance.lang = "en-US";
              }
              const { rate, pitch } = computeBrowserSpeechProsody(
                hostPersona,
                chosenVoice,
                singleVoice,
                slot,
              );
              utterance.rate = rate;
              utterance.pitch = pitch;
              utterance.volume = studioSettingsRef.current.voiceVolume;
              utterance.onstart = () => {
                if (activeUtterance !== utterance) return;
                spokeStarted = true;
                retryPending = false;
              };
              utterance.onend = () => {
                if (activeUtterance !== utterance) return;
                finish(false);
              };
              utterance.onerror = () => {
                if (activeUtterance !== utterance || retryPending) return;
                if (spokeStarted && activeElapsedMs >= 1200) {
                  finish(false);
                } else {
                  speechFailed = true;
                }
              };
              window.speechSynthesis.speak(utterance);
            } catch {
              speechFailed = true;
            }
          };

          const primaryVoice = (slot === "A" ? voiceA : voiceB) ?? null;
          if (canSpeak) {
            speakTurnWithVoice(primaryVoice);
          }

          speechTimerRef.current = window.setInterval(() => {
            const now = performance.now();
            const dt = now - lastTick;
            lastTick = now;

            if (
              speechRunIdRef.current !== runId ||
              sessionIdRef.current !== sessionId ||
              phaseRef.current !== "playing-break"
            ) {
              finish(true);
              return;
            }

            if (speechPausedRef.current) {
              return;
            }

            activeElapsedMs += dt;
            if (!spokeStarted) {
              noStartWaitMs += dt;
            }
            setCurrentTime(
              Math.min(
                totalEstimatedDuration,
                elapsedBeforeTurn + activeElapsedMs / 1000,
              ),
            );

            if (canSpeak && !speechFailed) {
              if (window.speechSynthesis.speaking) {
                spokeStarted = true;
                quietTicks = 0;
                // Keep Chrome's ~15s TTS engine alive cleanly without cutting words
                if (activeElapsedMs > 0 && activeElapsedMs % 7500 < 300) {
                  try {
                    window.speechSynthesis.resume();
                  } catch {
                    // Ignore
                  }
                }
              } else if (
                !spokeStarted &&
                !retriedLocalVoice &&
                !retryPending &&
                noStartWaitMs >= 1650
              ) {
                // Windows SAPI5 / Electron edge-online voices can accept speak() silently without firing onstart;
                // cancel cleanly and retry once with a verified localService voice.
                retriedLocalVoice = true;
                retryPending = true;
                try {
                  window.speechSynthesis.cancel();
                } catch {
                  // Ignore
                }
                const localFallback = pickLocalBrowserSpeechVoice(
                  voices,
                  hostPersona,
                  primaryVoice?.voiceURI,
                );
                window.setTimeout(() => {
                  if (
                    settled ||
                    speechRunIdRef.current !== runId ||
                    sessionIdRef.current !== sessionId ||
                    phaseRef.current !== "playing-break"
                  ) {
                    return;
                  }
                  retryPending = false;
                  activeElapsedMs = 0;
                  speakTurnWithVoice(localFallback ?? null);
                }, 140);
                return;
              } else if (spokeStarted) {
                quietTicks += 1;
                // Confirm silence for ~1.5s before advancing so intra-sentence pauses never cut off
                if (quietTicks >= 6 && activeElapsedMs >= Math.min(2000, estimatedMs * 0.7)) {
                  finish(false);
                  return;
                }
              } else if (activeElapsedMs >= estimatedMs) {
                finish(false);
                return;
              }
            } else if (activeElapsedMs >= estimatedMs) {
              finish(false);
              return;
            }

            if (activeElapsedMs >= hardMaxMs) {
              finish(true);
            }
          }, 250);
        });

        // Wait cleanly while paused before advancing to next turn
        while (
          speechPausedRef.current &&
          speechRunIdRef.current === runId &&
          sessionIdRef.current === sessionId &&
          phaseRef.current === "playing-break"
        ) {
          await new Promise((r) => window.setTimeout(r, 150));
        }

        // Natural studio beat between host turns
        if (
          i < breakTurns.length - 1 &&
          speechRunIdRef.current === runId &&
          sessionIdRef.current === sessionId &&
          phaseRef.current === "playing-break"
        ) {
          await new Promise((r) => window.setTimeout(r, 240));
        }

        elapsedBeforeTurn += estimatedMs / 1000;
      }

      if (
        speechRunIdRef.current === runId &&
        sessionIdRef.current === sessionId &&
        phaseRef.current === "playing-break"
      ) {
        setSpeechTurnIndex(null);
        await transitionAfterBreak(targetIndex, sessionId);
      }
    },
    [cancelBrowserSpeech, transitionAfterBreak],
  );

  const startPlaybackAt = useCallback(
    async (
      requestedIndex: number,
      allowBanter: boolean,
      prevTrack: Track | null,
      explicitList?: Track[],
    ) => {
      cancelSkipFade();
      cancelCommentaryPause();
      cancelBrowserSpeech();
      cancelPrefetchTimer();

      const list = explicitList ?? tracksRef.current;
      const playableIndex = findNextPlayableIndex(requestedIndex, list);
      if (playableIndex === -1) {
        intendedPlayingRef.current = false;
        clearPlaybackRecoveryTimers();
        setPhase("idle");
        phaseRef.current = "idle";
        setIsPlaying(false);
        isPlayingRef.current = false;
        setFadeStage(null);
        setNotice(
          "None of the listed songs had a playable audio preview. Try adjusting the titles.",
        );
        return;
      }
      intendedPlayingRef.current = true;

      const nextTrack = list[playableIndex];
      const activeSession = sessionIdRef.current;

      setCurrentIndex(playableIndex);
      indexRef.current = playableIndex;
      setCurrentTime(0);
      setDuration(0);
      setNotice(null);
      setShowCompleted(false);

      const isShowOpening = prevTrack === null;

      const matchedCallIn = !isShowOpening
        ? callInQueueRef.current.find(
            (n) =>
              !n.aired &&
              (n.targetTrackId === nextTrack.id || n.targetTrackId === "NEXT"),
          ) ?? null
        : null;

      const isStationIdHere =
        allowBanter &&
        !isShowOpening &&
        !matchedCallIn &&
        shouldUseStationId(playableIndex, modeRef.current, list);
      const desiredKind: BreakKind = isShowOpening
        ? "intro"
        : isStationIdHere
          ? "station-id"
          : "break";

      const wantsBanterHere =
        (allowBanter && shouldPlayBanter(playableIndex, modeRef.current, list)) ||
        Boolean(matchedCallIn);
      const showInitialLoadingOverlay =
        isShowOpening && shownInitialLoaderSessionRef.current !== activeSession;

      const fireOpeningTransitionSfx = () => {
        const useIntroSfxNow =
          sfxEnabledRef.current && studioSettingsRef.current.sfxIntroEnabled;
        const useChimeSfxNow =
          sfxEnabledRef.current && studioSettingsRef.current.sfxChimeEnabled;
        const isHypeMilestone =
          !isShowOpening &&
          !isStationIdHere &&
          playableIndex > 0 &&
          playableIndex % 4 === 0;

        if (isShowOpening) {
          if (useIntroSfxNow) {
            appendRecordedSegment({
              kind: "sfx-intro",
              label: "Show Intro Jingle",
            });
            vinylSfx.playShowIntro();
          } else {
            triggerBroadcastSfx("sweep", {
              duck: false,
              label: "Show Opening Sweep",
            });
          }
        } else if (Boolean(matchedCallIn) || isHypeMilestone) {
          const firedAirhorn = triggerBroadcastSfx("airhorn", {
            duck: false,
            label: matchedCallIn
              ? "Call-In Shoutout Airhorn"
              : "Broadcast Milestone Airhorn",
          });
          if (!firedAirhorn && useChimeSfxNow) {
            appendRecordedSegment({
              kind: "sfx-chime",
              label: "Studio Chime",
            });
            vinylSfx.playRadioChime();
          }
        } else if (isStationIdHere) {
          const firedSweep = triggerBroadcastSfx("sweep", {
            duck: false,
            label: "Station ID Sweep",
          });
          if (!firedSweep && useChimeSfxNow) {
            appendRecordedSegment({
              kind: "sfx-chime",
              label: "Studio Chime",
            });
            vinylSfx.playRadioChime();
          }
        } else if (useChimeSfxNow) {
          appendRecordedSegment({
            kind: "sfx-chime",
            label: "Studio Chime",
          });
          vinylSfx.playRadioChime();
        }
      };

      const prepareOpeningAssetsInLoader = async (
        withHostBanterTask: boolean,
        breakLoader?: () => Promise<CachedBreak | null>,
      ): Promise<{ breakData: CachedBreak | null; attemptedTts: boolean }> => {
        const loaderToken = (boothPrepTokenRef.current += 1);
        shownInitialLoaderSessionRef.current = activeSession;
        const initialTasks: LoadingTaskItem[] = [
          {
            id: "artwork",
            label: "Loading cover art & studio palette",
            status: "active",
            weight: 1,
          },
          {
            id: "pressings",
            label: "Loading vinyl pressings & edition details",
            status: "active",
            weight: 2,
          },
          {
            id: "audio",
            label: "Cueing track audio & local desk clock",
            status: "active",
            weight: 2,
          },
          ...(withHostBanterTask
            ? [
                {
                  id: "hosts",
                  label: "Writing & voicing host opening",
                  status: "active" as const,
                  weight: 3,
                },
              ]
            : []),
        ];
        setInitialBoothScene((prev) =>
          pickRandomBoothNoteScene(Math.random, prev),
        );
        setBoothLoadingTasks(initialTasks);
        setIsInitialBoothLoading(true);

        const raceCap = <T,>(p: Promise<T>, ms: number): Promise<T | null> =>
          Promise.race([
            p.catch(() => null),
            new Promise<null>((resolve) =>
              window.setTimeout(() => resolve(null), ms),
            ),
          ]);

        let resolvedBreak: CachedBreak | null = null;
        let attemptedTts = false;

        try {
          const artworkPromise = (async () => {
            if (nextTrack.art) {
              await Promise.all([
                preloadImageUrl(nextTrack.art, 4500),
                raceCap(extractAlbumPalette(nextTrack.art), 2500),
              ]);
            }
            if (boothPrepTokenRef.current === loaderToken) {
              setBoothLoadingTasks((prev) =>
                updateLoadingTask(prev, "artwork", "done"),
              );
            }
          })();

          const pressingsPromise = (async () => {
            await ensureTrackPressingLoaded(nextTrack);
            if (boothPrepTokenRef.current === loaderToken) {
              setBoothLoadingTasks((prev) =>
                updateLoadingTask(prev, "pressings", "done"),
              );
            }
          })();

          const audioPromise = (async () => {
            const useFullSongsNow =
              studioSettingsRef.current.youtubeFullSongs ||
              tunedRoomIdRef.current !== null;
            await Promise.all([
              warmClockWeatherAsync(2500),
              !nextTrack.isLocalFile &&
              useFullSongsNow &&
              !nextTrack.youtubeId
                ? raceCap(resolveYoutubeForTrack(nextTrack), 5000)
                : Promise.resolve(null),
              nextTrack.preview
                ? raceCap(analyzeAndPrepareTrackAudio(nextTrack), 4500)
                : Promise.resolve(null),
            ]);
            if (boothPrepTokenRef.current === loaderToken) {
              setBoothLoadingTasks((prev) =>
                updateLoadingTask(prev, "audio", "done"),
              );
            }
          })();

          const hostsPromise =
            withHostBanterTask && breakLoader
              ? (async () => {
                  let result = await breakLoader();
                  if (
                    sessionIdRef.current === activeSession &&
                    result &&
                    !result.audioUrl &&
                    result.turns.length > 0 &&
                    !matchedCallIn?.audioDataUrl
                  ) {
                    attemptedTts = true;
                    if (boothPrepTokenRef.current === loaderToken) {
                      setBoothLoadingTasks((prev) =>
                        updateLoadingTask(
                          prev,
                          "hosts",
                          "active",
                          "Voicing host opening",
                        ),
                      );
                    }
                    const ttsRes = await raceCap(
                      synthesizeBreakAudioSmart(
                        result.turns,
                        hostsRef.current,
                        studioSettingsRef.current.hostFormat,
                        9000,
                      ),
                      9500,
                    );
                    if (
                      sessionIdRef.current === activeSession &&
                      ttsRes?.audio &&
                      ttsRes.mimeType
                    ) {
                      let url: string | null = await raceCap(
                        masterVoiceAudioToBlobUrl(
                          ttsRes.audio,
                          ttsRes.mimeType,
                        ),
                        2200,
                      );
                      if (!url) {
                        url = base64ToRawBlobUrl(ttsRes.audio, ttsRes.mimeType);
                      }
                      if (url) {
                        objectUrlsRef.current.push(url);
                        result = {
                          ...result,
                          audioUrl: url,
                          ...(ttsRes.ttsError
                            ? { ttsError: ttsRes.ttsError }
                            : {}),
                        };
                      }
                    } else if (ttsRes?.ttsError) {
                      result = { ...result, ttsError: ttsRes.ttsError };
                    }
                  }
                  resolvedBreak = result;
                  if (boothPrepTokenRef.current === loaderToken) {
                    setBoothLoadingTasks((prev) =>
                      updateLoadingTask(prev, "hosts", "done"),
                    );
                  }
                })()
              : Promise.resolve();

          await Promise.all([
            artworkPromise,
            pressingsPromise,
            audioPromise,
            hostsPromise,
          ]);

          if (
            sessionIdRef.current === activeSession &&
            boothPrepTokenRef.current === loaderToken
          ) {
            await new Promise((r) => window.setTimeout(r, 220));
          }
        } finally {
          if (boothPrepTokenRef.current === loaderToken) {
            setIsInitialBoothLoading(false);
          }
        }

        return { breakData: resolvedBreak, attemptedTts };
      };

      if (wantsBanterHere) {
        const wasPlayingMusic =
          phaseRef.current === "playing-track" && isPlayingRef.current;
        const transitionStart = performance.now();
        const audio = audioRef.current;
        if (wasPlayingMusic && activeTrackEngineRef.current === "youtube" && ytMonitorRef.current) {
          const startVol = ytLiveVolumeRef.current;
          ytMonitorRef.current.setVolume(Math.max(0.01, startVol * 0.25));
          window.setTimeout(() => {
            if (phaseRef.current === "loading-break") {
              ytMonitorRef.current?.stop();
            }
          }, 120);
        } else {
          ytMonitorRef.current?.stop();
        }
        activeTrackEngineRef.current = "audio";
        setActiveTrackEngine("audio");
        activeYoutubeIdRef.current = null;
        setActiveYoutubeId(null);

        if (audio) {
          if (wasPlayingMusic && !audio.paused && audio.volume > 0.02) {
            const rampOutAudio = audio;
            rampOutAudio.volume = Math.max(0.01, rampOutAudio.volume * 0.25);
            window.setTimeout(() => {
              if (phaseRef.current === "loading-break") {
                rampOutAudio.pause();
              }
            }, 110);
          } else {
            audio.pause();
          }
          // Prime HTMLAudioElement synchronously during user gesture so async break fetch won't lose autoplay permission
          if (!audio.getAttribute("src")) {
            try {
              audio.volume = 0;
              audio.src = SILENT_AUDIO_PRIME_URI;
              const p = audio.play();
              if (p && typeof p.then === "function") {
                void p.then(() => {
                  if (phaseRef.current === "loading-break") {
                    audio.pause();
                  }
                }).catch(() => {
                  // Ignore priming errors
                });
              }
            } catch {
              // Ignore priming errors
            }
          }
        }
        setPhase("loading-break");
        phaseRef.current = "loading-break";
        setBreakKind(desiredKind);
        breakKindRef.current = desiredKind;
        setTurns([]);
        setIsDeepDive(false);
        setBreakSources([]);
        setTtsNotice(null);
        setFadeStage(null);
        setIsPlaying(true);
        isPlayingRef.current = true;

        if (matchedCallIn) {
          const updatedCallIns = callInQueueRef.current.map((n) =>
            n.id === matchedCallIn.id ? { ...n, aired: true } : n,
          );
          callInQueueRef.current = updatedCallIns;
          setCallInQueue(updatedCallIns);
        }

        const useIntroSfx =
          sfxEnabledRef.current && studioSettingsRef.current.sfxIntroEnabled;

        if (!showInitialLoadingOverlay) {
          fireOpeningTransitionSfx();
        }

        const deepDive =
          desiredKind === "station-id"
            ? false
            : shouldUseDeepDive(playableIndex, modeRef.current, list);

        const fallbackFocusTrack = nextTrack ?? prevTrack;
        const fallbackIsInLiveBooth = Boolean(
          liveRoomSessionRef.current || tunedRoomIdRef.current,
        );
        const fallbackParams = {
          prev: prevTrack,
          next: nextTrack,
          upcomingTrack:
            playableIndex >= 0 && playableIndex + 1 < list.length
              ? list[playableIndex + 1] ?? null
              : null,
          recentBreaks: recentBreaksRef.current.slice(-6),
          deepDive,
          kind: desiredKind,
          showName: showNameRef.current,
          trackCount: list.length,
          trackIndex: playableIndex,
          hosts: hostsRef.current,
          hostFormat: studioSettingsRef.current.hostFormat,
          banterLength: studioSettingsRef.current.banterLength,
          showFormat: studioSettingsRef.current.showFormat ?? "hangout",
          customVibe: studioSettingsRef.current.customVibePrompt,
          stationFrequency: studioSettingsRef.current.stationFrequency,
          stationTagline: studioSettingsRef.current.stationTagline,
          clockContext: getInstantClockWeatherContext(),
          studyContext: buildBreakStudyContext(
            fallbackFocusTrack,
            studioSettingsRef.current,
          ),
          listenerCount: fallbackIsInLiveBooth
            ? Math.max(1, liveListenerCountRef.current)
            : undefined,
          isPublicBooth: Boolean(
            liveRoomSessionRef.current?.isPublic ||
              tunedRoomMetaRef.current?.isPublic,
          ),
        };

        const liveBudget = showInitialLoadingOverlay
          ? 16000
          : BOOTH_BANTER_LIVE_BUDGET_MS;

        const fetchBreakWithinBudget = async (): Promise<CachedBreak | null> => {
          const pendingBreak = getOrPrefetchBreak(
            activeSession,
            playableIndex,
            prevTrack,
            nextTrack,
            deepDive,
            desiredKind,
            {
              ...(matchedCallIn ? { callInNote: matchedCallIn } : {}),
              timeoutMs: liveBudget,
            },
          );
          const remainingBudgetMs = Math.max(
            250,
            liveBudget - (performance.now() - transitionStart),
          );
          return awaitBreakWithDeadline(
            pendingBreak,
            fallbackParams,
            remainingBudgetMs,
            showInitialLoadingOverlay ? 18000 : 9000,
          );
        };

        let breakData: CachedBreak | null = null;
        let attemptedTtsInLoader = false;

        if (showInitialLoadingOverlay) {
          const loaded = await prepareOpeningAssetsInLoader(
            true,
            fetchBreakWithinBudget,
          );
          breakData = loaded.breakData;
          attemptedTtsInLoader = loaded.attemptedTts;
        } else {
          breakData = await fetchBreakWithinBudget();
        }

        if (sessionIdRef.current !== activeSession) {
          return;
        }

        let leadReferenceMs = transitionStart;
        if (showInitialLoadingOverlay) {
          leadReferenceMs = performance.now();
          fireOpeningTransitionSfx();
        }

        if (breakData) {
          // Allow the intro jingle to clear cleanly on show open; keep mid-show handoffs crisp.
          const targetLeadMs =
            isShowOpening && useIntroSfx ? INTRO_JINGLE_LEAD_MS : COMMENTARY_PAUSE_MS;
          const elapsedMs = performance.now() - leadReferenceMs;
          const remainingPrePause = Math.max(0, targetLeadMs - elapsedMs);
          if (remainingPrePause > 0) {
            const ok = await waitCommentaryPause(
              "pre",
              remainingPrePause,
              activeSession,
            );
            if (!ok || sessionIdRef.current !== activeSession) {
              return;
            }
          }

          setTurns(breakData.turns);
          turnsRef.current = breakData.turns;
          const resolvedKind = breakData.kind ?? desiredKind;
          setBreakKind(resolvedKind);
          breakKindRef.current = resolvedKind;
          setIsDeepDive(Boolean(breakData.deepDive));
          setBreakSources(breakData.sources ?? []);
          setTtsNotice(breakData.ttsError ?? null);
          setPhase("playing-break");
          phaseRef.current = "playing-break";
          setCurrentTime(0);
          setDuration(0);

          // If a Call-In note was queued, air the listener's voice note clip FIRST before host reply!
          if (matchedCallIn?.audioDataUrl && audioRef.current) {
            callInStageRef.current = "caller-audio";
            pendingCallInBreakRef.current = {
              breakData,
              playableIndex,
              activeSession,
            };
            setActiveCallIn(matchedCallIn);
            setSpeechTurnIndex(null);
            const bus = ensureBroadcastAudioBus(audioRef.current);
            if (bus) {
              await bus.resume();
              if (sessionIdRef.current !== activeSession || phaseRef.current !== "playing-break") {
                return;
              }
              bus.setMode("voice", 1.0);
            }
            audioRef.current.pause();
            audioRef.current.volume = studioSettingsRef.current.voiceVolume;
            audioRef.current.playbackRate = 1;
            audioRef.current.src = matchedCallIn.audioDataUrl;
            audioRef.current.load();

            try {
              await audioRef.current.play();
              if (sessionIdRef.current !== activeSession) return;
              setIsPlaying(true);
              isPlayingRef.current = true;
              return;
            } catch {
              // If caller audio couldn't play, fall straight through to host reply
              callInStageRef.current = "host-reply";
              pendingCallInBreakRef.current = null;
            }
          }

          if (
            !attemptedTtsInLoader &&
            !breakData.audioUrl &&
            breakData.turns.length > 0
          ) {
            const ttsFallback = await synthesizeBreakAudioSmart(
              breakData.turns,
              hostsRef.current,
              studioSettingsRef.current.hostFormat,
              4800,
            );
            if (sessionIdRef.current !== activeSession || phaseRef.current !== "playing-break") {
              return;
            }
            if (ttsFallback.audio && ttsFallback.mimeType) {
              let fallbackUrl: string | null = null;
              try {
                fallbackUrl = await Promise.race([
                  masterVoiceAudioToBlobUrl(ttsFallback.audio, ttsFallback.mimeType),
                  new Promise<null>((resolve) =>
                    window.setTimeout(() => resolve(null), 2000),
                  ),
                ]);
              } catch {
                fallbackUrl = null;
              }
              if (!fallbackUrl) {
                fallbackUrl = base64ToRawBlobUrl(ttsFallback.audio, ttsFallback.mimeType);
              }
              if (fallbackUrl) {
                objectUrlsRef.current.push(fallbackUrl);
                breakData = {
                  ...breakData,
                  audioUrl: fallbackUrl,
                  ...(ttsFallback.ttsError ? { ttsError: ttsFallback.ttsError } : {}),
                };
              }
            }
          }

          if (breakData.audioUrl && audioRef.current) {
            const activeDuo = hostsRef.current;
            const isSolo = studioSettingsRef.current.hostFormat === "solo";
            setSpeechTurnIndex(null);
            const bus = ensureBroadcastAudioBus(audioRef.current);
            if (bus) {
              await bus.resume();
              if (sessionIdRef.current !== activeSession || phaseRef.current !== "playing-break") {
                return;
              }
              bus.setMode("voice", 1.0);
            }
            pinActivePlaybackUrl(breakData.audioUrl);
            audioRef.current.pause();
            audioRef.current.volume = studioSettingsRef.current.voiceVolume;
            audioRef.current.playbackRate = 1;
            audioRef.current.src = breakData.audioUrl;
            audioRef.current.load();

            try {
              try {
                await audioRef.current.play();
              } catch (firstErr) {
                const firstErrName = firstErr instanceof Error ? firstErr.name : "";
                if (firstErrName === "AbortError" && sessionIdRef.current === activeSession) {
                  await new Promise((r) => window.setTimeout(r, 70));
                  if (sessionIdRef.current !== activeSession || phaseRef.current !== "playing-break") {
                    return;
                  }
                  await audioRef.current.play();
                } else {
                  throw firstErr;
                }
              }
              if (sessionIdRef.current !== activeSession) {
                return;
              }
              const hostTitle = isSolo
                ? activeDuo[0].name
                : `${activeDuo[0].name} & ${activeDuo[1].name}`;
              activeRecordedIdRef.current = appendRecordedSegment({
                kind: "break",
                label:
                  resolvedKind === "intro"
                    ? `Show Intro · ${hostTitle}`
                    : `${hostTitle} · ${nextTrack.title}`,
                audioUrl: breakData.audioUrl,
                playbackRate: 1,
              });
              setIsPlaying(true);
              isPlayingRef.current = true;
              return;
            } catch (playErr) {
              if (sessionIdRef.current !== activeSession || phaseRef.current !== "playing-break") {
                return;
              }
              const errName = playErr instanceof Error ? playErr.name : "";
              if (errName === "NotAllowedError") {
                setTtsNotice("Browser paused autoplay — click Play to hear host audio.");
              }
              // Fall back cleanly to browser speech instead of skipping or halting commentary
            }
          }

          setIsPlaying(true);
          isPlayingRef.current = true;
          await playBrowserHostedBreak(
            breakData.turns,
            playableIndex,
            activeSession,
          );
          return;
        }
      } else if (allowBanter && isShowOpening) {
        // Even in Chill mode, prepare artwork, pressings, and audio first before revealing the booth
        const audio = audioRef.current;
        if (audio) {
          audio.pause();
          if (!audio.getAttribute("src")) {
            try {
              audio.volume = 0;
              audio.src = SILENT_AUDIO_PRIME_URI;
              const p = audio.play();
              if (p && typeof p.then === "function") {
                void p.then(() => audio.pause()).catch(() => {});
              }
            } catch {
              // Ignore priming errors
            }
          }
        }
        setPhase("loading-break");
        phaseRef.current = "loading-break";
        setBreakKind("intro");
        breakKindRef.current = "intro";
        setIsPlaying(true);
        isPlayingRef.current = true;

        if (showInitialLoadingOverlay) {
          await prepareOpeningAssetsInLoader(false);
          if (sessionIdRef.current !== activeSession) {
            return;
          }
        }

        if (sfxEnabledRef.current && studioSettingsRef.current.sfxIntroEnabled) {
          appendRecordedSegment({
            kind: "sfx-intro",
            label: "Show Intro Jingle",
          });
          vinylSfx.playShowIntro();
        }
        const ok = await waitCommentaryPause("pre", 1450, activeSession);
        if (!ok || sessionIdRef.current !== activeSession) {
          return;
        }
      } else if (!isShowOpening && prevTrack !== null) {
        // Direct record-to-record handoff (e.g. Chill mode or non-break turns): cue a baby scratch
        const firedScratch = triggerBroadcastSfx("scratch", {
          duck: false,
          label: "Vinyl Baby Scratch · Track Cue",
        });
        if (firedScratch) {
          const ok = await waitCommentaryPause("pre", 220, activeSession);
          if (!ok || sessionIdRef.current !== activeSession) {
            return;
          }
        }
      }

      await playTrackAudio(playableIndex);
    },
    [
      appendRecordedSegment,
      cancelBrowserSpeech,
      cancelCommentaryPause,
      cancelPrefetchTimer,
      cancelSkipFade,
      findNextPlayableIndex,
      getOrPrefetchBreak,
      playBrowserHostedBreak,
      playTrackAudio,
      triggerBroadcastSfx,
      waitCommentaryPause,
    ],
  );

  const triggerShowOutro = useCallback(
    async (lastTrack: Track | null, sessionId: number) => {
      finalizeActiveRecordedSegment(false);
      ytMonitorRef.current?.stop();
      activeTrackEngineRef.current = "audio";
      setActiveTrackEngine("audio");
      setActiveYoutubeId(null);
      cancelSkipFade();
      cancelCommentaryPause();
      cancelBrowserSpeech();
      cancelPrefetchTimer();

      const audio = audioRef.current;
      if (audio) {
        audio.pause();
        audio.playbackRate = 1;
        audio.volume = studioSettingsRef.current.voiceVolume;
      }

      setShowCompleted(false);
      setFadeStage(null);

      if (modeRef.current === "chill") {
        await completeBroadcastCleanly(sessionId, true);
        return;
      }

      const transitionStart = performance.now();
      setPhase("loading-break");
      phaseRef.current = "loading-break";
      setBreakKind("outro");
      breakKindRef.current = "outro";
      setTurns([]);
      setIsDeepDive(false);
      setBreakSources([]);
      setTtsNotice(null);
      setIsPlaying(true);
      isPlayingRef.current = true;

      if (sfxEnabledRef.current && studioSettingsRef.current.sfxChimeEnabled) {
        appendRecordedSegment({
          kind: "sfx-chime",
          label: "Studio Chime",
        });
        vinylSfx.playRadioChime();
      }

      const outroPending = getOrPrefetchBreak(
        sessionId,
        indexRef.current,
        lastTrack,
        null,
        false,
        "outro",
        { timeoutMs: BOOTH_BANTER_LIVE_BUDGET_MS },
      );
      const outroData = await awaitBreakWithDeadline(
        outroPending,
        {
          prev: lastTrack,
          next: null,
          recentBreaks: recentBreaksRef.current.slice(-6),
          deepDive: false,
          kind: "outro",
          showName: showNameRef.current,
          trackCount: tracksRef.current.length,
          trackIndex: indexRef.current,
          hosts: hostsRef.current,
          hostFormat: studioSettingsRef.current.hostFormat,
          banterLength: studioSettingsRef.current.banterLength,
          showFormat: studioSettingsRef.current.showFormat ?? "hangout",
          stationFrequency: studioSettingsRef.current.stationFrequency,
          stationTagline: studioSettingsRef.current.stationTagline,
        },
        Math.max(
          250,
          BOOTH_BANTER_LIVE_BUDGET_MS - (performance.now() - transitionStart),
        ),
      );

      if (sessionIdRef.current !== sessionId) return;

      if (outroData) {
        const elapsedMs = performance.now() - transitionStart;
        const remainingPrePause = Math.max(0, COMMENTARY_PAUSE_MS - elapsedMs);
        if (remainingPrePause > 0) {
          const ok = await waitCommentaryPause("pre", remainingPrePause, sessionId);
          if (!ok || sessionIdRef.current !== sessionId) return;
        }

        setTurns(outroData.turns);
        turnsRef.current = outroData.turns;
        setBreakKind("outro");
        breakKindRef.current = "outro";
        setIsDeepDive(false);
        setBreakSources(outroData.sources ?? []);
        setTtsNotice(outroData.ttsError ?? null);
        setPhase("playing-break");
        phaseRef.current = "playing-break";
        setCurrentTime(0);
        setDuration(0);

        if (outroData.audioUrl && audioRef.current) {
          const activeDuo = hostsRef.current;
          const isSolo = studioSettingsRef.current.hostFormat === "solo";
          setSpeechTurnIndex(null);
          const bus = ensureBroadcastAudioBus(audioRef.current);
          if (bus) {
            await bus.resume();
            if (sessionIdRef.current !== sessionId || phaseRef.current !== "playing-break") {
              return;
            }
            bus.setMode("voice", 1.0);
          }
          pinActivePlaybackUrl(outroData.audioUrl);
          audioRef.current.pause();
          audioRef.current.volume = studioSettingsRef.current.voiceVolume;
          audioRef.current.playbackRate = 1;
          audioRef.current.src = outroData.audioUrl;
          audioRef.current.load();

          try {
            await audioRef.current.play();
            if (sessionIdRef.current !== sessionId) {
              return;
            }
            const hostTitle = isSolo
              ? activeDuo[0].name
              : `${activeDuo[0].name} & ${activeDuo[1].name}`;
            activeRecordedIdRef.current = appendRecordedSegment({
              kind: "break",
              label: `Show Outro · ${hostTitle}`,
              audioUrl: outroData.audioUrl,
              playbackRate: 1,
            });
            setIsPlaying(true);
            isPlayingRef.current = true;
            return;
          } catch {
            if (sessionIdRef.current !== sessionId || phaseRef.current !== "playing-break") {
              return;
            }
            // Fall back cleanly to browser voices
          }
        }

        setIsPlaying(true);
        isPlayingRef.current = true;
        await playBrowserHostedBreak(outroData.turns, -1, sessionId);
        return;
      }

      await completeBroadcastCleanly(sessionId, true);
    },
    [
      appendRecordedSegment,
      cancelBrowserSpeech,
      cancelCommentaryPause,
      cancelPrefetchTimer,
      cancelSkipFade,
      completeBroadcastCleanly,
      finalizeActiveRecordedSegment,
      getOrPrefetchBreak,
      playBrowserHostedBreak,
      waitCommentaryPause,
    ],
  );

  const recordTasteSignals = useCallback((sampleTracks: readonly Track[]) => {
    if (sampleTracks.length === 0) return;
    const { profile: nextTaste, changed } = mergeTracksIntoTasteProfile(
      tasteProfileRef.current,
      sampleTracks,
    );
    if (!changed) return;
    tasteProfileRef.current = nextTaste;
    setStudentProfile((prev) => ({ ...prev, tasteProfile: nextTaste }));
    if (authUserRef.current) {
      void updateCloudTasteProfile(nextTaste).catch(() => {});
    }
  }, []);

  const advanceAfterTrack = useCallback(
    async (prevTrack: Track | null, allowBanter: boolean) => {
      if (tunedRoomIdRef.current) {
        setIsPlaying(false);
        isPlayingRef.current = false;
        return;
      }
      if (prevTrack) {
        recordTasteSignals([prevTrack]);
      }
      const activeSession = sessionIdRef.current;
      const prevIdx = indexRef.current;
      const nextIdx = findNextPlayableIndex(prevIdx + 1);
      if (nextIdx !== -1) {
        if (
          studioSettingsRef.current.deckMode === "cassette" &&
          tracksRef.current.length > 1
        ) {
          const { splitIndex } = computeCassetteSplit(tracksRef.current);
          if (prevIdx < splitIndex && nextIdx >= splitIndex) {
            vinylSfx.playCassetteFlip();
            setIsFlippingTape(true);
            if (cassetteFlipTimerRef.current !== null) {
              window.clearTimeout(cassetteFlipTimerRef.current);
            }
            cassetteFlipTimerRef.current = window.setTimeout(() => {
              cassetteFlipTimerRef.current = null;
              setIsFlippingTape(false);
            }, 680);
            setNotice("Flipping cassette to Side B…");
            await new Promise((r) => window.setTimeout(r, 420));
            if (sessionIdRef.current !== activeSession) return;
          }
        }
        await startPlaybackAt(nextIdx, allowBanter, prevTrack);
        return;
      }

      if (autoDjEnabledRef.current) {
        setNotice("Auto-DJ is queuing songs from your library…");
        const appendedIdx = await fetchMoreAutoDjTracks(true);
        if (sessionIdRef.current !== activeSession) return;
        if (appendedIdx !== -1) {
          triggerBroadcastSfx("airhorn", {
            duck: false,
            label: "Auto-DJ Wave Airhorn",
          });
          await startPlaybackAt(appendedIdx, allowBanter, prevTrack);
          return;
        }
      }

      if (loopEnabledRef.current) {
        const loopIdx = findNextPlayableIndex(0);
        if (loopIdx !== -1) {
          breakCacheRef.current.clear();
          breakRoundNonceRef.current += 1;
          broadcastSessionSeedRef.current = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
          playedTrackHistoryRef.current = [];
          triggerBroadcastSfx("sweep", {
            duck: false,
            label: "Station Sweep · Loop Restart",
          });
          await startPlaybackAt(loopIdx, allowBanter, prevTrack);
          return;
        }
      }

      await triggerShowOutro(prevTrack, activeSession);
    },
    [
      fetchMoreAutoDjTracks,
      findNextPlayableIndex,
      startPlaybackAt,
      triggerBroadcastSfx,
      triggerShowOutro,
    ],
  );

  const handleAudioEnded = useCallback(() => {
    finalizeActiveRecordedSegment(false);
    cancelSkipFade();
    if (phaseRef.current === "playing-break") {
      if (
        callInStageRef.current === "caller-audio" &&
        pendingCallInBreakRef.current
      ) {
        const pending = pendingCallInBreakRef.current;
        pendingCallInBreakRef.current = null;
        callInStageRef.current = "host-reply";
        if (sessionIdRef.current !== pending.activeSession) {
          callInStageRef.current = "idle";
          setActiveCallIn(null);
          return;
        }
        if (pending.breakData.audioUrl && audioRef.current) {
          const bus = ensureBroadcastAudioBus(audioRef.current);
          if (bus) {
            void bus.resume().then(() => {
              if (!audioRef.current || sessionIdRef.current !== pending.activeSession) return;
              bus.setMode("voice", 1.0);
              pinActivePlaybackUrl(pending.breakData.audioUrl);
              audioRef.current.pause();
              audioRef.current.volume = studioSettingsRef.current.voiceVolume;
              audioRef.current.playbackRate = 1;
              audioRef.current.src = pending.breakData.audioUrl!;
              audioRef.current.load();
              void audioRef.current
                .play()
                .then(() => {
                  if (sessionIdRef.current === pending.activeSession) {
                    setIsPlaying(true);
                    isPlayingRef.current = true;
                  }
                })
                .catch(() => {
                  if (sessionIdRef.current === pending.activeSession) {
                    void playBrowserHostedBreak(
                      pending.breakData.turns,
                      pending.playableIndex,
                      pending.activeSession,
                    );
                  }
                });
            });
            return;
          }
          pinActivePlaybackUrl(pending.breakData.audioUrl);
          audioRef.current.pause();
          audioRef.current.volume = studioSettingsRef.current.voiceVolume;
          audioRef.current.playbackRate = 1;
          audioRef.current.src = pending.breakData.audioUrl;
          audioRef.current.load();
          void audioRef.current
            .play()
            .then(() => {
              if (sessionIdRef.current === pending.activeSession) {
                setIsPlaying(true);
                isPlayingRef.current = true;
              }
            })
            .catch(() => {
              if (sessionIdRef.current === pending.activeSession) {
                void playBrowserHostedBreak(
                  pending.breakData.turns,
                  pending.playableIndex,
                  pending.activeSession,
                );
              }
            });
          return;
        }
        void playBrowserHostedBreak(
          pending.breakData.turns,
          pending.playableIndex,
          pending.activeSession,
        );
        return;
      }

      void transitionAfterBreak(indexRef.current, sessionIdRef.current);
      return;
    }

    if (phaseRef.current === "playing-track") {
      if (tunedRoomIdRef.current) {
        setIsPlaying(false);
        isPlayingRef.current = false;
        return;
      }
      const prevTrack = tracksRef.current[indexRef.current] ?? null;
      void advanceAfterTrack(prevTrack, true);
    }
  }, [
    advanceAfterTrack,
    cancelSkipFade,
    finalizeActiveRecordedSegment,
    playBrowserHostedBreak,
    transitionAfterBreak,
  ]);

  const handleAudioError = useCallback(() => {
    finalizeActiveRecordedSegment(false);
    cancelSkipFade();
    if (phaseRef.current === "playing-break") {
      if (turnsRef.current.length > 0) {
        void playBrowserHostedBreak(
          turnsRef.current,
          breakKindRef.current === "outro" ? -1 : indexRef.current,
          sessionIdRef.current,
        );
      } else if (breakKindRef.current === "outro") {
        void completeBroadcastCleanly(sessionIdRef.current, true);
      } else {
        void playTrackAudio(indexRef.current);
      }
      return;
    }

    if (phaseRef.current === "playing-track") {
      const prevTrack = tracksRef.current[indexRef.current] ?? null;
      void advanceAfterTrack(prevTrack, false);
    }
  }, [
    advanceAfterTrack,
    cancelSkipFade,
    completeBroadcastCleanly,
    finalizeActiveRecordedSegment,
    playBrowserHostedBreak,
    playTrackAudio,
  ]);
  handleAudioErrorRef.current = handleAudioError;

  const handleYoutubePlaying = useCallback(() => {
    if (
      phaseRef.current !== "playing-track" ||
      activeTrackEngineRef.current !== "youtube"
    ) {
      return;
    }
    clearPlaybackRecoveryTimers();
    intendedPlayingRef.current = true;
    const ytDur = ytMonitorRef.current?.getDuration() ?? 0;
    if (ytDur > 0) setDuration(ytDur);
    setIsPlaying(true);
    isPlayingRef.current = true;
  }, [clearPlaybackRecoveryTimers]);

  const handleYoutubePaused = useCallback(() => {
    if (
      phaseRef.current !== "playing-track" ||
      activeTrackEngineRef.current !== "youtube" ||
      isSkippingFadeRef.current
    ) {
      return;
    }

    if (!intendedPlayingRef.current) {
      setIsPlaying(false);
      isPlayingRef.current = false;
      return;
    }

    // Browser or YouTube auto-paused when switching to fullscreen/background — recover smoothly without prematurely aborting buffering
    if (ytRecoveryTimerRef.current !== null) {
      window.clearTimeout(ytRecoveryTimerRef.current);
      ytRecoveryTimerRef.current = null;
    }
    ytMonitorRef.current?.play();

    const schedulePauseRecoveryCheck = (delayMs: number) => {
      ytRecoveryTimerRef.current = window.setTimeout(() => {
        ytRecoveryTimerRef.current = null;
        if (
          !intendedPlayingRef.current ||
          phaseRef.current !== "playing-track" ||
          activeTrackEngineRef.current !== "youtube"
        ) {
          return;
        }
        const state = ytMonitorRef.current?.getPlayerState() ?? -1;
        if (state === 1) {
          ytResumeAttemptRef.current = 0;
          return;
        }
        if (state === 3) {
          // Actively buffering — grant extra time instead of hammering play() or failing over
          if (ytResumeAttemptRef.current < (detachModeRef.current !== "none" ? 5 : 3)) {
            ytResumeAttemptRef.current += 1;
            schedulePauseRecoveryCheck(2200);
            return;
          }
        } else if (ytResumeAttemptRef.current < (detachModeRef.current !== "none" ? 5 : 3)) {
          ytResumeAttemptRef.current += 1;
          ytMonitorRef.current?.play();
          schedulePauseRecoveryCheck(ytResumeAttemptRef.current === 1 ? 1000 : 1600);
          return;
        }

        const track = tracksRef.current[indexRef.current];
        if (
          typeof document !== "undefined" &&
          document.hidden &&
          detachModeRef.current === "none" &&
          track?.preview
        ) {
          setNotice(
            "Switched to background-safe audio stream so music continues while you work.",
          );
          void playAudioPreviewOnElement(indexRef.current, track);
          return;
        }
        void handleYoutubeErrorRef.current();
      }, delayMs);
    };

    schedulePauseRecoveryCheck(400);
  }, [clearPlaybackRecoveryTimers, playAudioPreviewOnElement]);

  const handleYoutubeEnded = useCallback(() => {
    cancelSkipFade();
    clearPlaybackRecoveryTimers();
    if (
      phaseRef.current !== "playing-track" ||
      activeTrackEngineRef.current !== "youtube"
    ) {
      return;
    }
    if (tunedRoomIdRef.current) {
      setIsPlaying(false);
      isPlayingRef.current = false;
      return;
    }
    const prevTrack = tracksRef.current[indexRef.current] ?? null;
    void advanceAfterTrack(prevTrack, true);
  }, [advanceAfterTrack, cancelSkipFade, clearPlaybackRecoveryTimers]);

  const handleYoutubeError = useCallback(async () => {
    if (
      phaseRef.current !== "playing-track" ||
      activeTrackEngineRef.current !== "youtube"
    ) {
      return;
    }
    const sessionAtError = sessionIdRef.current;
    const indexAtError = indexRef.current;
    const track = tracksRef.current[indexAtError];
    const candidates = track?.youtubeCandidates ?? [];
    const currentCandidate = candidates[activeYoutubeCandidateIdxRef.current];
    let nextCandIdx = activeYoutubeCandidateIdxRef.current + 1;
    while (
      nextCandIdx < candidates.length &&
      candidates[nextCandIdx] === currentCandidate
    ) {
      nextCandIdx += 1;
    }

    const getInitialYtVolume = (forDesktopWatch = false) => {
      const hidden = typeof document !== "undefined" && Boolean(document.hidden);
      if (isMutedRef.current) return 0;
      const trim = forDesktopWatch
        ? computeYoutubeVolumeTrim(
            getCachedTrackAudio(track)?.rmsDb ?? null,
            true,
          )
        : ytLoudnessTrimRef.current;
      const maxVol = Math.max(
        0.1,
        Math.min(1, studioSettingsRef.current.musicVolume * trim),
      );
      if (fadeEnabledRef.current && !hidden) {
        return Math.min(0.04, maxVol);
      }
      return maxVol;
    };

    const watchVideoId = track?.youtubeId ?? candidates[0] ?? null;
    if (
      track &&
      watchVideoId &&
      ytMonitorRef.current?.canUseDesktopWatchFallback?.() &&
      !youtubeDesktopWatchTriedRef.current.has(track.id)
    ) {
      youtubeDesktopWatchTriedRef.current.add(track.id);
      const desktopTrim = computeYoutubeVolumeTrim(
        getCachedTrackAudio(track)?.rmsDb ?? null,
        true,
      );
      const initVol = getInitialYtVolume(true);
      ytLoudnessTrimRef.current = desktopTrim;
      ytLiveVolumeRef.current = initVol;
      setYtLiveVolume(initVol);
      clearPlaybackRecoveryTimers();
      if (ytMonitorRef.current.loadDesktopWatch(watchVideoId, initVol)) {
        setNotice("Playing full track via Desktop Player.");
        return;
      }
      ytLoudnessTrimRef.current = computeYoutubeVolumeTrim(
        getCachedTrackAudio(track)?.rmsDb ?? null,
        false,
      );
    }

    if (nextCandIdx < candidates.length && ytMonitorRef.current) {
      const nextVideoId = candidates[nextCandIdx];
      activeYoutubeCandidateIdxRef.current = nextCandIdx;
      activeYoutubeIdRef.current = nextVideoId;
      setActiveYoutubeId(nextVideoId);
      const initVol = getInitialYtVolume();
      ytLiveVolumeRef.current = initVol;
      setYtLiveVolume(initVol);
      clearPlaybackRecoveryTimers();
      ytMonitorRef.current.loadAndPlay(nextVideoId, initVol);
      return;
    }

    if (
      track &&
      !track.isLocalFile &&
      !youtubeFallbackSearchedRef.current.has(track.id)
    ) {
      youtubeFallbackSearchedRef.current.add(track.id);
      const fallbackData = await lookupYoutubeMatchSmart(
        track.title,
        track.artist,
        { excludeIds: candidates, fallback: true },
      ).catch(() => null);

      if (
        sessionIdRef.current !== sessionAtError ||
        indexRef.current !== indexAtError ||
        phaseRef.current !== "playing-track" ||
        activeTrackEngineRef.current !== "youtube"
      ) {
        return;
      }

      const existingSet = new Set(candidates);
      const freshCandidates = (fallbackData?.candidates ?? []).filter(
        (id) => !existingSet.has(id),
      );
      if (freshCandidates.length > 0 && ytMonitorRef.current) {
        const mergedCandidates = [...candidates, ...freshCandidates];
        setTracks((prev) => {
          const updated = prev.map((t) =>
            t.id === track.id ? { ...t, youtubeCandidates: mergedCandidates } : t,
          );
          tracksRef.current = updated;
          return updated;
        });
        originalTracksRef.current = originalTracksRef.current.map((t) =>
          t.id === track.id ? { ...t, youtubeCandidates: mergedCandidates } : t,
        );
        const firstFresh = freshCandidates[0];
        activeYoutubeCandidateIdxRef.current = candidates.length;
        activeYoutubeIdRef.current = firstFresh;
        setActiveYoutubeId(firstFresh);
        const canUseDesktop =
          ytMonitorRef.current.canUseDesktopWatchFallback?.() ?? false;
        const initVol = getInitialYtVolume(canUseDesktop);
        if (canUseDesktop) {
          ytLoudnessTrimRef.current = computeYoutubeVolumeTrim(
            getCachedTrackAudio(track)?.rmsDb ?? null,
            true,
          );
        }
        ytLiveVolumeRef.current = initVol;
        setYtLiveVolume(initVol);
        clearPlaybackRecoveryTimers();
        if (
          canUseDesktop &&
          ytMonitorRef.current.loadDesktopWatch(firstFresh, initVol)
        ) {
          return;
        }
        ytLoudnessTrimRef.current = computeYoutubeVolumeTrim(
          getCachedTrackAudio(track)?.rmsDb ?? null,
          false,
        );
        ytMonitorRef.current.loadAndPlay(firstFresh, getInitialYtVolume(false));
        return;
      }
    }

    const latestTrack = tracksRef.current[indexAtError] ?? track;

    if (latestTrack?.preview) {
      setNotice(
        "YouTube embed restricted for this song — playing 30-second preview.",
      );
      void playAudioPreviewOnElement(indexAtError, latestTrack);
      return;
    }

    handleAudioError();
  }, [clearPlaybackRecoveryTimers, handleAudioError, playAudioPreviewOnElement]);
  handleYoutubeErrorRef.current = handleYoutubeError;

  const handleTogglePlayPause = useCallback(async () => {
    if (tracksRef.current.length === 0) return;
    unlockBrowserSpeechSync();
    const audio = audioRef.current;

    if (tunedRoomIdRef.current && !listenerAudioUnlockedRef.current) {
      listenerAudioUnlockedRef.current = true;
      setListenerAudioUnlocked(true);
      if (phaseRef.current === "playing-track") {
        await playTrackAudio(indexRef.current);
        return;
      }
    }

    if (phaseRef.current === "idle") {
      if (tunedRoomIdRef.current) {
        listenerAudioUnlockedRef.current = true;
        setListenerAudioUnlocked(true);
        setNotice("Synced with live booth — audio ready for the next cue.");
        return;
      }
      if (showCompleted) {
        breakCacheRef.current.clear();
        breakRoundNonceRef.current += 1;
        broadcastSessionSeedRef.current = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
        playedTrackHistoryRef.current = [];
      }
      const startIdx = showCompleted ? 0 : indexRef.current || 0;
      await startPlaybackAt(startIdx, true, null);
      return;
    }

    if (phaseRef.current === "loading-break") return;

    // Pause/Resume cleanly during browser/native-voice commentary without skipping lines
    if (phaseRef.current === "playing-break" && speechTurnIndex !== null) {
      if (isPlayingRef.current) {
        intendedPlayingRef.current = false;
        clearPlaybackRecoveryTimers();
        speechPausedRef.current = true;
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          try {
            window.speechSynthesis.pause();
          } catch {
            // Ignore
          }
        }
        setIsPlaying(false);
        isPlayingRef.current = false;
      } else {
        intendedPlayingRef.current = true;
        speechPausedRef.current = false;
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          try {
            window.speechSynthesis.resume();
          } catch {
            // Ignore
          }
        }
        setIsPlaying(true);
        isPlayingRef.current = true;
      }
      return;
    }

    if (
      phaseRef.current === "playing-track" &&
      activeTrackEngineRef.current === "youtube"
    ) {
      const yt = ytMonitorRef.current;
      if (!yt) return;
      if (isPlayingRef.current) {
        intendedPlayingRef.current = false;
        clearPlaybackRecoveryTimers();
        cancelSkipFade();
        yt.pause();
        if (sfxEnabledRef.current && studioSettingsRef.current.sfxNeedleEnabled) {
          vinylSfx.playTonearmLift();
        }
        setIsPlaying(false);
        isPlayingRef.current = false;
      } else {
        intendedPlayingRef.current = true;
        clearPlaybackRecoveryTimers();
        yt.play();
        if (sfxEnabledRef.current && studioSettingsRef.current.sfxNeedleEnabled) {
          vinylSfx.playNeedleDrop();
        }
        setIsPlaying(true);
        isPlayingRef.current = true;
      }
      return;
    }

    if (!audio?.src) {
      if (showCompleted) {
        breakCacheRef.current.clear();
        breakRoundNonceRef.current += 1;
        broadcastSessionSeedRef.current = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
        playedTrackHistoryRef.current = [];
      }
      const startIdx = showCompleted ? 0 : indexRef.current || 0;
      await startPlaybackAt(startIdx, true, null);
      return;
    }

    if (isPlayingRef.current) {
      intendedPlayingRef.current = false;
      clearPlaybackRecoveryTimers();
      cancelSkipFade();
      audio.pause();
      if (sfxEnabledRef.current && studioSettingsRef.current.sfxNeedleEnabled) {
        vinylSfx.playTonearmLift();
      }
      setIsPlaying(false);
      isPlayingRef.current = false;
    } else {
      try {
        intendedPlayingRef.current = true;
        clearPlaybackRecoveryTimers();
        ensureBroadcastAudioBus(audio)?.resume();
        await audio.play();
        if (
          phaseRef.current === "playing-track" &&
          sfxEnabledRef.current &&
          studioSettingsRef.current.sfxNeedleEnabled
        ) {
          vinylSfx.playNeedleDrop();
        }
        setIsPlaying(true);
        isPlayingRef.current = true;
      } catch {
        intendedPlayingRef.current = false;
        setIsPlaying(false);
        isPlayingRef.current = false;
      }
    }
  }, [
    cancelSkipFade,
    clearPlaybackRecoveryTimers,
    showCompleted,
    speechTurnIndex,
    startPlaybackAt,
  ]);


  const handleReorderStagedTracks = useCallback((reordered: Track[]) => {
    setTracks(reordered);
    tracksRef.current = reordered;
  }, []);

  const handleShuffleStagedTracks = useCallback(() => {
    const list = tracksRef.current;
    if (list.length <= 1) return;
    vinylSfx.playCrateShuffle();
    const shuffled = shuffleArray(list);
    setTracks(shuffled);
    tracksRef.current = shuffled;
  }, []);

  const handleResetStagedOrder = useCallback(() => {
    const original = originalTracksRef.current;
    if (original.length === 0) return;
    vinylSfx.playSoftSwitch();
    const restored = [...original];
    setTracks(restored);
    tracksRef.current = restored;
  }, []);

  const handleMoveStagedTrack = useCallback(
    (fromIndex: number, direction: -1 | 1) => {
      const list = tracksRef.current;
      const toIndex = fromIndex + direction;
      if (toIndex < 0 || toIndex >= list.length) return;
      vinylSfx.playSoftSwitch();
      const copy = [...list];
      const [moved] = copy.splice(fromIndex, 1);
      copy.splice(toIndex, 0, moved);
      setTracks(copy);
      tracksRef.current = copy;
    },
    [],
  );

  const handleRemoveStagedTrack = useCallback((removeIndex: number) => {
    const list = tracksRef.current;
    if (list.length <= 1) return;
    vinylSfx.playSoftSwitch();
    const next = list.filter((_, idx) => idx !== removeIndex);
    setTracks(next);
    tracksRef.current = next;
  }, []);

  const handleLaunchRadioFromCrate = useCallback(async () => {
    if (isFocusLockedRef.current) return;
    const list = tracksRef.current;
    if (list.length === 0) return;

    const wasStarterPending = !hasPickedStarterPlaylistRef.current;
    if (wasStarterPending) {
      hasPickedStarterPlaylistRef.current = true;
      setStudentProfile((prev) => ({
        ...prev,
        hasPickedStarterPlaylist: true,
      }));
      const activeUser = authUserRef.current;
      const starterAlbums = activeUser
        ? groupTracksIntoStarterAlbums(
            list,
            activeUser.uid,
            collectedAlbumsRef.current,
            collectedAlbumsRef.current.length,
          )
        : [];
      if (starterAlbums.length > 0) {
        setCollectedAlbums((prev) => [...prev, ...starterAlbums]);
      }
      let autoEntry: ReturnType<typeof createSavedStationEntry> = null;
      if (savedStationsRef.current.length === 0) {
        autoEntry = createSavedStationEntry({
          name: showNameRef.current || "My Starter Playlist",
          showName: showNameRef.current || "AIRROOM Study",
          banterMode: modeRef.current,
          tracks: list,
          hosts: hostsRef.current,
          settings: studioSettingsRef.current,
        });
        if (autoEntry) {
          setSavedStations([autoEntry].slice(0, FREE_CUSTOM_PLAYLIST_LIMIT));
        }
      }
      if (activeUser) {
        void (async () => {
          try {
            await markCloudStarterPlaylistPicked();
            if (autoEntry) {
              const syncedStations = await saveCloudStation(autoEntry);
              setSavedStations(syncedStations.slice(0, FREE_CUSTOM_PLAYLIST_LIMIT));
            }
            if (starterAlbums.length > 0) {
              const syncedAlbums = await syncStarterPlaylistAlbumsToCloud(starterAlbums);
              setCollectedAlbums(syncedAlbums);
            }
          } catch (err) {
            setShopError(
              err instanceof Error
                ? err.message
                : "Could not save starter playlist to your account.",
            );
          }
        })();
      }
    }

    callInStageRef.current = "idle";
    pendingCallInBreakRef.current = null;
    setActiveCallIn(null);
    clearRecordedMix();
    breakCacheRef.current.clear();
    settledBreakKeysRef.current.clear();
    shownInitialLoaderSessionRef.current = -1;
    breakRoundNonceRef.current += 1;
    broadcastSessionSeedRef.current = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    playedTrackHistoryRef.current = [];
    sessionIdRef.current += 1;
    setNotice(
      wasStarterPending
        ? "Starter playlist locked in! Earn study coins here to collect albums in the Record Store."
        : null,
    );
    setShowCompleted(false);
    setBreakKind("intro");
    breakKindRef.current = "intro";
    setTurns([]);
    setIsDeepDive(false);
    setBreakSources([]);
    setTtsNotice(null);
    setCurrentIndex(0);
    indexRef.current = 0;
    const alreadyInBooth = studioViewRef.current === "booth";
    const hasActiveTimer =
      studyTimerPhaseRef.current === "running" ||
      studyTimerPhaseRef.current === "paused";
    if (!alreadyInBooth && !hasActiveTimer) {
      pendingBoothAutoPlayRef.current = true;
      // Immediately pre-warm the opening Show Intro while the student chooses their study timer
      const firstIdx = findNextPlayableIndex(0, list);
      if (
        firstIdx !== -1 &&
        banterUnlocked &&
        modeRef.current !== "chill" &&
        list[firstIdx]
      ) {
        const deepDiveIntro = shouldUseDeepDive(firstIdx, modeRef.current, list);
        void getOrPrefetchBreak(
          sessionIdRef.current,
          firstIdx,
          null,
          list[firstIdx],
          deepDiveIntro,
          "intro",
          { timeoutMs: BOOTH_BANTER_PREFETCH_BUDGET_MS },
        );
      }
      setIsPreBoothTimerOpen(true);
      return;
    }
    setStudioView("booth");
    await startPlaybackAt(0, true, null, list);
  }, [clearRecordedMix, findNextPlayableIndex, getOrPrefetchBreak, startPlaybackAt]);

  const handleApplyHosts = useCallback(
    (nextHosts: HostDuo, nextFormat: HostFormat) => {
      if (isFocusLockedRef.current) return;
      const sanitized = sanitizeHostDuo(nextHosts);
      vinylSfx.playSoftSwitch();
      setHosts(sanitized);
      hostsRef.current = sanitized;
      const updated = sanitizeSettingsForEntitlements(
        { ...studioSettingsRef.current, hostFormat: nextFormat },
        unlockedItemsRef.current,
      );
      setStudioSettings(updated);
      studioSettingsRef.current = updated;
      saveStudioSettings(updated);
      const activeUser = authUserRef.current;
      if (activeUser) {
        void updateCloudStudentSettings(
          activeUser.displayName || "Student",
          updated,
        ).catch(() => {});
      }
      try {
        window.localStorage.setItem(
          HOSTS_STORAGE_KEY,
          JSON.stringify(sanitized),
        );
      } catch {
        // Ignore storage errors
      }
      breakCacheRef.current.clear();
      breakRoundNonceRef.current += 1;
      cancelPrefetchTimer();
      setIsHostModalOpen(false);
      if (phaseRef.current === "playing-track") {
        schedulePrefetchUpcomingBreak(indexRef.current, sessionIdRef.current);
      }
    },
    [cancelPrefetchTimer, schedulePrefetchUpcomingBreak],
  );

  const handleApplyStudioSettings = useCallback(
    (nextSettings: StudioSettings) => {
      if (isFocusLockedRef.current) return;
      const cleanSettings = sanitizeSettingsForEntitlements(
        {
          ...nextSettings,
          unlimitedCustomCrates: Boolean(
            studioSettingsRef.current.unlimitedCustomCrates ||
              nextSettings.unlimitedCustomCrates,
          ),
        },
        unlockedItemsRef.current,
      );
      const ytChanged =
        studioSettingsRef.current.youtubeFullSongs !==
        cleanSettings.youtubeFullSongs;
      setStudioSettings(cleanSettings);
      studioSettingsRef.current = cleanSettings;
      saveStudioSettings(cleanSettings);
      const activeUser = authUserRef.current;
      setStudentProfile((prev) => ({ ...prev, settings: cleanSettings }));
      if (activeUser) {
        void updateCloudStudentSettings(
          activeUser.displayName || "Student",
          cleanSettings,
        ).catch(() => {});
      }
      breakCacheRef.current.clear();
      breakRoundNonceRef.current += 1;
      cancelPrefetchTimer();
      setIsCustomizerOpen(false);
      if (phaseRef.current === "playing-track") {
        if (ytChanged) {
          if (!cleanSettings.youtubeFullSongs) {
            ytMonitorRef.current?.stop();
          }
          void playTrackAudio(indexRef.current);
        } else {
          schedulePrefetchUpcomingBreak(indexRef.current, sessionIdRef.current);
        }
      }
    },
    [cancelPrefetchTimer, playTrackAudio, schedulePrefetchUpcomingBreak],
  );

  const handleChangeDeckMode = useCallback((mode: PlayerDeckMode) => {
    if (isFocusLockedRef.current) {
      setNotice("Deck switching is locked while your study timer is running.");
      return;
    }
    if (!isDeckUnlocked(mode, unlockedItemsRef.current)) {
      setNotice(
        `Unlock ${mode === "cassette" ? "Cassette Tape Deck" : "CD Transport Deck"} in the Record Store.`,
      );
      return;
    }
    vinylSfx.playSoftSwitch();
    const updated = sanitizeSettingsForEntitlements(
      { ...studioSettingsRef.current, deckMode: mode },
      unlockedItemsRef.current,
    );
    setStudioSettings(updated);
    studioSettingsRef.current = updated;
    saveStudioSettings(updated);
    const activeUser = authUserRef.current;
    if (activeUser) {
      void updateCloudStudentSettings(
        activeUser.displayName || "Student",
        updated,
      ).catch(() => {});
    }
  }, []);

  const handlePersistQuickSetting = useCallback(
    (patch: Partial<Pick<StudioSettings, "showcaseMood" | "showcaseDeskClock" | "shelfFinish" | "showFormat">>) => {
      const updated = sanitizeSettingsForEntitlements(
        { ...studioSettingsRef.current, ...patch },
        unlockedItemsRef.current,
      );
      setStudioSettings(updated);
      studioSettingsRef.current = updated;
      saveStudioSettings(updated);
      setStudentProfile((prev) => ({ ...prev, settings: updated }));
      const activeUser = authUserRef.current;
      if (activeUser) {
        void updateCloudStudentSettings(
          activeUser.displayName || "Student",
          updated,
        ).catch(() => {});
      }
    },
    [],
  );

  const handleToggleYoutubeFullSongs = useCallback(
    (enabled: boolean) => {
      if (isFocusLockedRef.current) return;
      vinylSfx.playSoftSwitch();
      const updated = {
        ...studioSettingsRef.current,
        youtubeFullSongs: enabled,
      };
      studioSettingsRef.current = updated;
      setStudioSettings(updated);
      saveStudioSettings(updated);
      if (phaseRef.current === "playing-track") {
        if (!enabled) {
          ytMonitorRef.current?.stop();
        }
        void playTrackAudio(indexRef.current);
      }
    },
    [playTrackAudio],
  );

  const handleReturnToCrate = useCallback(() => {
    if (isFocusLockedRef.current) {
      setNotice("Finish or end your study timer before leaving the Study Booth.");
      return;
    }
    vinylSfx.playSoftSwitch();
    finalizeActiveRecordedSegment(false);
    sessionIdRef.current += 1;
    stopAllBoothPlayback();
    setShowCompleted(false);
    callInStageRef.current = "idle";
    pendingCallInBreakRef.current = null;
    setActiveCallIn(null);
    setNotice(null);
    setStudioView(
      hasPickedStarterPlaylistRef.current
        ? collectedAlbumsRef.current.length > 0
          ? "shelf"
          : "shop"
        : "arrange",
    );
  }, [finalizeActiveRecordedSegment, stopAllBoothPlayback]);

  const handleBuildPlaylist = useCallback(
    async (customText?: string) => {
      const textToUse = (customText ?? songText).trim();
      if (!textToUse) {
        setNotice("Paste at least one song or upload audio files to begin.");
        return;
      }

      setIsBuildingPlaylist(true);
      setNotice(null);

      try {
        const data = await lookupPlaylistSmart(textToUse);
        if (!Array.isArray(data.tracks)) {
          throw new Error("Could not load playlist.");
        }

        intendedPlayingRef.current = false;
        clearPlaybackRecoveryTimers();
        cancelSkipFade();
        cancelPrefetchTimer();
        cancelBrowserSpeech();
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current.removeAttribute("src");
        }
        revokeAllObjectUrls();
        clearRecordedMix();
        breakCacheRef.current.clear();
        breakRoundNonceRef.current += 1;
        broadcastSessionSeedRef.current = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
        playedTrackHistoryRef.current = [];
        sessionIdRef.current += 1;

        originalTracksRef.current = data.tracks;
        activeShelfAlbumIdRef.current = null;
        setActiveShelfAlbumId(null);
        setShowName(data.name || "AIRROOM");
        setCrateNote(data.sourceNote ?? null);
        setTracks(data.tracks);
        tracksRef.current = data.tracks;
        setCurrentIndex(0);
        indexRef.current = 0;
        setPhase("idle");
        phaseRef.current = "idle";
        setIsPlaying(false);
        isPlayingRef.current = false;
        setFailedArtIds({});
        setTurns([]);
        setTtsNotice(null);
        recordTasteSignals(data.tracks);
        setStudioView("arrange");
        vinylSfx.playCrateShuffle();
      } catch (error) {
        setNotice(
          error instanceof Error ? error.message : "Failed to load playlist.",
        );
      } finally {
        setIsBuildingPlaylist(false);
      }
    },
    [
      cancelBrowserSpeech,
      cancelPrefetchTimer,
      cancelSkipFade,
      clearRecordedMix,
      revokeAllObjectUrls,
      songText,
    ],
  );

  const handleApplyOrbTracks = useCallback(
    (
      orbTracks: Track[],
      meta: { note: string; stationTitle: string },
    ) => {
      if (orbTracks.length === 0) return;

      intendedPlayingRef.current = false;
      clearPlaybackRecoveryTimers();
      cancelSkipFade();
      cancelCommentaryPause();
      cancelPrefetchTimer();
      cancelBrowserSpeech();
      ytMonitorRef.current?.stop();
      activeTrackEngineRef.current = "audio";
      setActiveTrackEngine("audio");
      setActiveYoutubeId(null);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute("src");
      }
      revokeAllObjectUrls();
      clearRecordedMix();
      breakCacheRef.current.clear();
      breakRoundNonceRef.current += 1;
      broadcastSessionSeedRef.current = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      playedTrackHistoryRef.current = [];
      sessionIdRef.current += 1;

      const rundownLines = orbTracks
        .map((track) => `${track.artist} - ${track.title}`)
        .join("\n");

      originalTracksRef.current = orbTracks;
      activeShelfAlbumIdRef.current = null;
      setActiveShelfAlbumId(null);
      setSongText(rundownLines);
      setShowName(meta.stationTitle || "Orb Crate");
      setCrateNote(meta.note || null);
      setTracks(orbTracks);
      tracksRef.current = orbTracks;
      setCurrentIndex(0);
      indexRef.current = 0;
      setPhase("idle");
      phaseRef.current = "idle";
      setIsPlaying(false);
      isPlayingRef.current = false;
      setCurrentTime(0);
      setDuration(0);
      setFailedArtIds({});
      setTurns([]);
      setTtsNotice(null);
      setNotice(null);
      recordTasteSignals(orbTracks);
      if (hasPickedStarterPlaylistRef.current) {
        const alreadyInBooth = studioViewRef.current === "booth";
        const hasActiveTimer =
          studyTimerPhaseRef.current === "running" ||
          studyTimerPhaseRef.current === "paused";
        if (!alreadyInBooth && !hasActiveTimer) {
          pendingBoothAutoPlayRef.current = true;
          setIsPreBoothTimerOpen(true);
        } else {
          setStudioView("booth");
        }
      } else {
        setStudioView("arrange");
      }
      vinylSfx.playCrateShuffle();
    },
    [
      cancelBrowserSpeech,
      cancelCommentaryPause,
      cancelPrefetchTimer,
      cancelSkipFade,
      clearPlaybackRecoveryTimers,
      clearRecordedMix,
      recordTasteSignals,
      revokeAllObjectUrls,
    ],
  );

  const handleAppendOrbLines = useCallback(
    (linesText: string, note: string) => {
      const cleaned = linesText.trim();
      if (!cleaned) return;
      setSongText((prev) => {
        const trimmedPrev = prev.trim();
        return trimmedPrev ? `${trimmedPrev}\n${cleaned}` : cleaned;
      });
      setCrateSourceTab("tracklist");
      if (note) {
        setCrateNote(note);
      }
      setNotice(null);
      vinylSfx.playCrateShuffle();
    },
    [],
  );

  const handleAddQuickSong = useCallback(() => {
    const trimmed = quickSongInput.trim();
    if (!trimmed) return;
    vinylSfx.playSoftSwitch();
    setSongText((prev) => (prev.trim() ? `${prev.trimEnd()}\n${trimmed}` : trimmed));
    setQuickSongInput("");
    setNotice(null);
  }, [quickSongInput]);

  const handleSeek = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    if (isFocusLockedRef.current) return;
    if (phaseRef.current !== "playing-track") return;
    const nextTime = Number(event.target.value);
    if (!Number.isFinite(nextTime)) return;
    if (activeTrackEngineRef.current === "youtube") {
      ytMonitorRef.current?.seekTo(nextTime);
      setCurrentTime(nextTime);
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
  }, []);

  const handleStepBoothTrack = useCallback(
    (delta: -1 | 1) => {
      if (
        isFocusLockedRef.current ||
        tunedRoomIdRef.current !== null ||
        phaseRef.current === "loading-break"
      ) {
        return;
      }
      const list = tracksRef.current;
      if (list.length <= 1) return;
      unlockBrowserSpeechSync();
      const useYoutube = studioSettingsRef.current.youtubeFullSongs;
      let cursor = indexRef.current + delta;
      while (cursor >= 0 && cursor < list.length) {
        if (canPlayTrack(list[cursor], useYoutube)) {
          vinylSfx.playSoftSwitch();
          void startPlaybackAt(cursor, true, list[indexRef.current] ?? null);
          return;
        }
        cursor += delta;
      }
    },
    [startPlaybackAt],
  );

  const handleSelectBoothTrack = useCallback(
    (targetIndex: number) => {
      if (
        isFocusLockedRef.current ||
        tunedRoomIdRef.current !== null ||
        phaseRef.current === "loading-break"
      ) {
        return;
      }
      const list = tracksRef.current;
      const target = list[targetIndex];
      if (!target) return;
      if (!canPlayTrack(target, studioSettingsRef.current.youtubeFullSongs)) {
        return;
      }
      unlockBrowserSpeechSync();
      vinylSfx.playSoftSwitch();
      void startPlaybackAt(targetIndex, true, list[indexRef.current] ?? null);
    },
    [startPlaybackAt],
  );

  const lineCount = useMemo(() => {
    return songText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0).length;
  }, [songText]);

  const activeShelfAlbum = useMemo(
    () =>
      activeShelfAlbumId
        ? collectedAlbums.find((album) => album.id === activeShelfAlbumId) ?? null
        : null,
    [activeShelfAlbumId, collectedAlbums],
  );

  const boothTracks = useMemo(
    () => applyPlaylistCustomCoverToTracks(tracks, activeShelfAlbum),
    [tracks, activeShelfAlbum],
  );

  const currentTrack = boothTracks[currentIndex] ?? null;

  const portableTrackCount = useMemo(
    () => sanitizePortableTracks(tracks).length,
    [tracks],
  );

  const toggleMute = useCallback(() => {
    vinylSfx.playSoftSwitch();
    setIsMuted((prev) => !prev);
  }, []);

  const toggleLoop = useCallback(() => {
    vinylSfx.playSoftSwitch();
    setLoopEnabled((prev) => {
      const next = !prev;
      loopEnabledRef.current = next;
      if (phaseRef.current === "playing-track") {
        schedulePrefetchUpcomingBreak(indexRef.current, sessionIdRef.current);
      }
      return next;
    });
  }, [schedulePrefetchUpcomingBreak]);

  const toggleAutoDj = useCallback(() => {
    vinylSfx.playSoftSwitch();
    setAutoDjEnabled((prev) => {
      const next = !prev;
      autoDjEnabledRef.current = next;
      if (next && phaseRef.current === "playing-track") {
        if (tracksRef.current.length - 1 - indexRef.current <= 1) {
          void fetchMoreAutoDjTracks(true);
        }
        schedulePrefetchUpcomingBreak(indexRef.current, sessionIdRef.current);
      }
      return next;
    });
  }, [fetchMoreAutoDjTracks, schedulePrefetchUpcomingBreak]);

  const cycleSleepTimer = useCallback(() => {
    vinylSfx.playSoftSwitch();
    const order: Array<0 | 15 | 30 | 60> = [0, 15, 30, 60];
    const next = order[(order.indexOf(sleepMinutes) + 1) % order.length];
    setSleepMinutes(next);
    if (next === 0) {
      setSleepEndAt(null);
      setSleepRemainingSec(0);
      sleepFadeMultiplierRef.current = 1;
      setNotice("Sleep timer turned off.");
    } else {
      const target = Date.now() + next * 60_000;
      setSleepEndAt(target);
      setSleepRemainingSec(next * 60);
      sleepFadeMultiplierRef.current = 1;
      setNotice(`Sleep timer set for ${next} minutes.`);
    }
  }, [sleepMinutes]);

  // Sleep timer countdown + gentle 10-second fade-out
  useEffect(() => {
    if (sleepEndAt === null) {
      sleepFadeMultiplierRef.current = 1;
      return;
    }

    const tickSleep = () => {
      const remainingMs = sleepEndAt - Date.now();
      if (remainingMs <= 0) {
        sleepFadeMultiplierRef.current = 1;
        intendedPlayingRef.current = false;
        clearPlaybackRecoveryTimers();
        setSleepMinutes(0);
        setSleepEndAt(null);
        setSleepRemainingSec(0);
        cancelSkipFade();
        cancelCommentaryPause();
        cancelBrowserSpeech();
        if (audioRef.current) {
          audioRef.current.pause();
        }
        ytMonitorRef.current?.pause();
        setIsPlaying(false);
        isPlayingRef.current = false;
        setNotice("Sleep timer finished — goodnight from AIRROOM.");
        return;
      }

      const sec = Math.ceil(remainingMs / 1000);
      setSleepRemainingSec(sec);
      sleepFadeMultiplierRef.current =
        remainingMs <= 10_000 ? Math.max(0, remainingMs / 10_000) : 1;
    };

    tickSleep();
    const id = window.setInterval(tickSleep, 1000);
    return () => window.clearInterval(id);
  }, [cancelBrowserSpeech, cancelCommentaryPause, cancelSkipFade, sleepEndAt]);

  // Hydrate shared station from ?snapshot=, ?room=, or #station= on initial load
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const snapshotId = params.get("snapshot")?.trim();
    const roomId = params.get("room")?.trim();
    const hash = window.location.hash;

    let cancelled = false;

    if (roomId) {
      void fetchLiveRoomSmart(roomId).then((room) => {
        if (cancelled || !room) return;
        if (room.isPublic || room.isServerManaged) {
          setNotice("Enter a 6-character table code to join a Co-Op Study Table.");
          setIsPublicBoothOpen(true);
          return;
        }
        originalTracksRef.current = room.tracks;
        setTracks(room.tracks);
        tracksRef.current = room.tracks;
        setShowName(room.showName);
        setBanterMode(room.banterMode);
        setHosts(room.hosts);
        hostsRef.current = room.hosts;
        setStudioSettings(room.settings);
        studioSettingsRef.current = room.settings;
        if (room.selectedPressings) {
          setSelectedPressings(room.selectedPressings);
        }
        setCurrentIndex(Math.min(room.currentIndex, Math.max(0, room.tracks.length - 1)));
        indexRef.current = Math.min(room.currentIndex, Math.max(0, room.tracks.length - 1));
        setTurns(room.turns ?? []);
        setLiveListenerCount(room.listenerCount ?? 1);
        setCoopParticipants(room.participants ?? []);
        if (room.coopTimer) {
          setCoopTimer(room.coopTimer);
        }
        setTunedRoomMeta({
          showName: room.showName,
          isPublic: false,
          isServerManaged: false,
          vibeTag: room.vibeTag,
        });
        setTunedRoomId(room.roomId);
        setStudioView("booth");
        setNotice(`Joined Co-Op Study Table ${room.roomId}.`);
      });
      return () => {
        cancelled = true;
      };
    }

    if (snapshotId) {
      void fetchStationSnapshotSmart(snapshotId).then((snap) => {
        if (cancelled || !snap) return;
        originalTracksRef.current = snap.tracks;
        setTracks(snap.tracks);
        tracksRef.current = snap.tracks;
        setShowName(snap.showName);
        setBanterMode(snap.banterMode);
        setHosts(snap.hosts);
        hostsRef.current = snap.hosts;
        setStudioSettings(snap.settings);
        studioSettingsRef.current = snap.settings;
        saveStudioSettings(snap.settings);
        if (snap.selectedPressings) {
          setSelectedPressings(snap.selectedPressings);
        }
        if (snap.jCardNote) {
          setJCardLinerNote(snap.jCardNote);
        }
        setCurrentIndex(0);
        indexRef.current = 0;
        setPhase("idle");
        phaseRef.current = "idle";
        setStudioView("arrange");
        setNotice(`Loaded shared station "${snap.showName}". Ready to spin.`);
      });
      return () => {
        cancelled = true;
      };
    }

    if (!hash || !hash.includes("station=")) return;

    void decodeSharedStationFromHash(hash).then((shared) => {
      if (cancelled || !shared) return;
      originalTracksRef.current = shared.tracks;
      setTracks(shared.tracks);
      tracksRef.current = shared.tracks;
      setShowName(shared.showName);
      setBanterMode(shared.banterMode);
      setHosts(shared.hosts);
      hostsRef.current = shared.hosts;
      setStudioSettings(shared.settings);
      studioSettingsRef.current = shared.settings;
      saveStudioSettings(shared.settings);
      try {
        window.localStorage.setItem(
          HOSTS_STORAGE_KEY,
          JSON.stringify(shared.hosts),
        );
      } catch {
        // Ignore
      }
      setCurrentIndex(0);
      indexRef.current = 0;
      setPhase("idle");
      phaseRef.current = "idle";
      setStudioView("arrange");
      setNotice(`Tuned into shared station "${shared.showName}". Ready to spin.`);
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search,
      );
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const syncPlayTrackAudioRef = useRef(playTrackAudio);
  syncPlayTrackAudioRef.current = playTrackAudio;
  const syncPlayBrowserBreakRef = useRef(playBrowserHostedBreak);
  syncPlayBrowserBreakRef.current = playBrowserHostedBreak;
  const syncCancelSpeechRef = useRef(cancelBrowserSpeech);
  syncCancelSpeechRef.current = cancelBrowserSpeech;

  // WebSocket sync for Tuned Listener Room
  useEffect(() => {
    if (!tunedRoomId || typeof window === "undefined") return;
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(resolveWebSocketUrl("/ws/room"));
    } catch {
      return;
    }
    roomWsRef.current = ws;

    ws.onopen = () => {
      ws?.send(
        JSON.stringify({
          type: "room:join",
          roomId: tunedRoomId,
          role: "listener",
          participantId: coopParticipantIdRef.current,
          label: coopDisplayNameRef.current,
          courseTag: activeCourseRef.current?.title ?? null,
          status:
            studyTimerPhaseRef.current === "running"
              ? "focusing"
              : studyTimerPhaseRef.current === "paused"
                ? "paused"
                : "idle",
        }),
      );
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data || "{}"));
        if (msg.type === "room:error") {
          setNotice(
            typeof msg.message === "string"
              ? msg.message
              : "This Co-Op study table has ended.",
          );
          setTunedRoomId(null);
          setTunedRoomMeta(null);
          setLiveListenerCount(0);
          setCoopParticipants([]);
          setCoopTimer(null);
          lastSyncedRoomStateRef.current = null;
          return;
        }
        if (msg.type === "room:listeners" && typeof msg.listenerCount === "number") {
          setLiveListenerCount(msg.listenerCount);
        } else if (msg.type === "room:state" && msg.state) {
          const st = msg.state as LiveRoomState;
          if (Array.isArray(st.participants)) {
            setCoopParticipants(st.participants);
          }
          if (st.coopTimer !== undefined) {
            setCoopTimer(st.coopTimer ?? null);
            const incoming = st.coopTimer ?? null;
            if (incoming) {
              setStudyMinutes(incoming.durationMinutes);
              if (incoming.phase === "running" && incoming.endsAtMs) {
                if (studyStartedHourRef.current === null) {
                  studyStartedHourRef.current = new Date().getHours();
                }
                studyEndAtMsRef.current = incoming.endsAtMs;
                setStudyRemainingSec(
                  Math.max(0, Math.ceil((incoming.endsAtMs - Date.now()) / 1000)),
                );
                setStudyTimerPhase("running");
              } else if (incoming.phase === "paused") {
                studyEndAtMsRef.current = null;
                setStudyRemainingSec(incoming.remainingSec);
                setStudyTimerPhase("paused");
              } else if (incoming.phase === "idle") {
                studyEndAtMsRef.current = null;
                setStudyRemainingSec(incoming.durationMinutes * 60);
                setStudyTimerPhase("idle");
              } else if (incoming.phase === "completed") {
                if (
                  studyTimerPhaseRef.current === "running" &&
                  lastCompletedCoopStampRef.current !== (studyEndAtMsRef.current ?? -1)
                ) {
                  lastCompletedCoopStampRef.current =
                    studyEndAtMsRef.current ?? incoming.updatedAt;
                  finalizeStudyCompletion(incoming.durationMinutes);
                }
              }
            }
          }
          if (Array.isArray(st.tracks) && st.tracks.length > 0) {
            setTracks(st.tracks);
            tracksRef.current = st.tracks;
          }
          const clampedIndex =
            Array.isArray(st.tracks) && st.tracks.length > 0
              ? Math.max(0, Math.min(st.tracks.length - 1, st.currentIndex ?? 0))
              : st.currentIndex ?? 0;
          if (typeof st.currentIndex === "number") {
            setCurrentIndex(clampedIndex);
            indexRef.current = clampedIndex;
          }
          setShowName(st.showName);
          setBanterMode(st.banterMode);
          setHosts(st.hosts);
          hostsRef.current = st.hosts;
          setStudioSettings(st.settings);
          studioSettingsRef.current = st.settings;
          if (st.selectedPressings) {
            setSelectedPressings(st.selectedPressings);
          }
          setTurns(st.turns ?? []);
          if (!listenerAudioUnlockedRef.current && typeof st.activeTurnIndex === "number") {
            setSpeechTurnIndex(st.activeTurnIndex >= 0 ? st.activeTurnIndex : null);
          }
          setLiveListenerCount(st.listenerCount ?? 1);
          setTunedRoomMeta({
            showName: st.showName,
            isPublic: st.isPublic,
            isServerManaged: st.isServerManaged,
            vibeTag: st.vibeTag,
          });
          if (st.statusLine) {
            setNotice(st.statusLine);
          }

          const turnsSig = (st.turns ?? [])
            .map((t) => `${t.host}:${t.text.slice(0, 32)}`)
            .join("|");
          const prevSync = lastSyncedRoomStateRef.current;
          const phaseChanged = !prevSync || prevSync.phase !== st.phase;
          const indexChanged = !prevSync || prevSync.index !== clampedIndex;
          const playingChanged = !prevSync || prevSync.isPlaying !== st.isPlaying;
          const turnsChanged = !prevSync || prevSync.turnsSig !== turnsSig;

          lastSyncedRoomStateRef.current = {
            roomId: st.roomId,
            index: clampedIndex,
            phase: st.phase,
            isPlaying: st.isPlaying,
            turnsSig,
          };

          if (st.phase === "playing-break") {
            if (phaseChanged || indexChanged || turnsChanged) {
              ytMonitorRef.current?.stop();
              audioRef.current?.pause();
              setPhase("playing-break");
              phaseRef.current = "playing-break";
              setBreakKind(clampedIndex === 0 ? "intro" : "break");
              setIsPlaying(true);
              isPlayingRef.current = true;
              if (listenerAudioUnlockedRef.current && (st.turns?.length ?? 0) > 0) {
                void syncPlayBrowserBreakRef.current(
                  st.turns,
                  clampedIndex,
                  sessionIdRef.current,
                );
              } else {
                setSpeechTurnIndex(
                  st.activeTurnIndex >= 0 ? st.activeTurnIndex : 0,
                );
              }
            } else if (typeof st.activeTurnIndex === "number" && !listenerAudioUnlockedRef.current) {
              setSpeechTurnIndex(st.activeTurnIndex >= 0 ? st.activeTurnIndex : null);
            }
          } else if (st.phase === "playing-track" && st.isPlaying) {
            if (st.duration > 0) {
              setDuration((prev) => (prev > 0 ? prev : st.duration));
            }
            if (phaseChanged || indexChanged || playingChanged) {
              setSpeechTurnIndex(null);
              syncCancelSpeechRef.current();
              if (listenerAudioUnlockedRef.current) {
                void syncPlayTrackAudioRef.current(clampedIndex).then(() => {
                  const elapsedSec = st.trackStartedAt
                    ? Math.max(0, (Date.now() - st.trackStartedAt) / 1000)
                    : 0;
                  const maxSeek = st.duration > 35 ? st.duration - 3 : 26;
                  if (elapsedSec <= 1.5 || elapsedSec >= maxSeek) return;

                  if (activeTrackEngineRef.current === "youtube") {
                    ytMonitorRef.current?.seekTo(elapsedSec);
                    setCurrentTime(elapsedSec);
                    window.setTimeout(() => {
                      if (
                        tunedRoomIdRef.current &&
                        activeTrackEngineRef.current === "youtube" &&
                        phaseRef.current === "playing-track" &&
                        (ytMonitorRef.current?.getCurrentTime() ?? 0) < 2
                      ) {
                        ytMonitorRef.current?.seekTo(elapsedSec);
                      }
                    }, 1000);
                  } else if (
                    audioRef.current &&
                    activeTrackEngineRef.current === "audio"
                  ) {
                    const applySeek = () => {
                      if (
                        audioRef.current &&
                        Number.isFinite(audioRef.current.duration) &&
                        elapsedSec < audioRef.current.duration - 1.5
                      ) {
                        audioRef.current.currentTime = elapsedSec;
                      }
                    };
                    if (audioRef.current.readyState >= 1) {
                      applySeek();
                    } else {
                      audioRef.current.addEventListener("loadedmetadata", applySeek, {
                        once: true,
                      });
                    }
                  }
                });
              } else {
                setPhase("playing-track");
                phaseRef.current = "playing-track";
                setIsPlaying(false);
                isPlayingRef.current = false;
              }
            }
          } else if (st.phase === "idle" || !st.isPlaying) {
            if (phaseChanged || playingChanged) {
              syncCancelSpeechRef.current();
              audioRef.current?.pause();
              ytMonitorRef.current?.pause();
              setPhase(st.phase);
              phaseRef.current = st.phase;
              setIsPlaying(false);
              isPlayingRef.current = false;
            }
          }
        }
      } catch {
        // Ignore malformed WS message
      }
    };

    return () => {
      try {
        ws?.close();
      } catch {
        // Ignore
      }
      if (roomWsRef.current === ws) {
        roomWsRef.current = null;
      }
      lastSyncedRoomStateRef.current = null;
    };
  }, [tunedRoomId]);

  // WebSocket broadcaster sync for Live Hosted Room
  useEffect(() => {
    if (!liveRoomSession || typeof window === "undefined") return;
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(resolveWebSocketUrl("/ws/room"));
    } catch {
      return;
    }
    roomWsRef.current = ws;

    ws.onopen = () => {
      ws?.send(
        JSON.stringify({
          type: "room:join",
          roomId: liveRoomSession.roomId,
          role: "host",
          hostKey: liveRoomSession.hostKey,
          participantId: coopParticipantIdRef.current,
          label: coopDisplayNameRef.current,
          courseTag: activeCourseRef.current?.title ?? null,
          status:
            studyTimerPhaseRef.current === "running"
              ? "focusing"
              : studyTimerPhaseRef.current === "paused"
                ? "paused"
                : "idle",
        }),
      );
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data || "{}"));
        if (msg.type === "room:listeners" && typeof msg.listenerCount === "number") {
          setLiveListenerCount(msg.listenerCount);
        } else if (msg.type === "room:state" && msg.state) {
          const st = msg.state as LiveRoomState;
          if (Array.isArray(st.participants)) {
            setCoopParticipants(st.participants);
          }
          if (typeof st.listenerCount === "number") {
            setLiveListenerCount(st.listenerCount);
          }
        }
      } catch {
        // Ignore
      }
    };

    return () => {
      try {
        ws?.close();
      } catch {
        // Ignore
      }
      if (roomWsRef.current === ws) {
        roomWsRef.current = null;
      }
    };
  }, [liveRoomSession]);

  // Broadcast live room updates when host state advances
  useEffect(() => {
    if (!liveRoomSession) return;
    const ws = roomWsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    const timer = window.setTimeout(() => {
      if (ws.readyState !== WebSocket.OPEN) return;
      const portable = sanitizePortableTracks(tracksRef.current);
      ws.send(
        JSON.stringify({
          type: "room:host-update",
          roomId: liveRoomSession.roomId,
          hostKey: liveRoomSession.hostKey,
          patch: {
            showName: effectiveShowName,
            banterMode,
            tracks: portable,
            currentIndex,
            phase,
            isPlaying,
            turns,
            activeTurnIndex,
            hosts,
            settings: studioSettings,
            selectedPressings,
            isPublic: Boolean(liveRoomSession.isPublic),
            vibeTag: liveRoomSession.vibeTag,
            ...(phase === "playing-track" ? { trackStartedAt: Date.now() } : {}),
            updatedAt: Date.now(),
          },
        }),
      );
    }, 180);

    return () => window.clearTimeout(timer);
  }, [
    liveRoomSession,
    effectiveShowName,
    banterMode,
    tracks,
    currentIndex,
    phase,
    isPlaying,
    turns,
    activeTurnIndex,
    hosts,
    studioSettings,
    selectedPressings,
  ]);

  const handleSelectPressing = useCallback(
    (trackId: string, variant: PressingVariant) => {
      const targetTrack = tracksRef.current.find((t) => t.id === trackId) ?? null;
      const access = resolveTrackPressingAccess(
        targetTrack,
        collectedAlbumsRef.current,
        discInfoByTrackId[trackId] as DiscArtMetadata | undefined,
      );
      const tier = classifyPressingTier(variant);
      if (!access.unlockedTiers.includes(tier)) {
        setNotice(
          `Unlock ${PRESSING_TIER_META[tier].label} or complete the album to spin this pressing.`,
        );
        return;
      }

      setSelectedPressings((prev) => ({
        ...prev,
        [trackId]: variant,
      }));
      if (studioSettingsRef.current.vinylColorMode !== "auto") {
        const updated = {
          ...studioSettingsRef.current,
          vinylColorMode: "auto" as const,
        };
        studioSettingsRef.current = updated;
        setStudioSettings(updated);
        saveStudioSettings(updated);
      }
      if (access.matchedAlbum) {
        const nextSpec = pressingVariantToSpec(variant);
        setCollectedAlbums((prev) =>
          prev.map((a) =>
            a.id === access.matchedAlbum!.id ? { ...a, pressing: nextSpec } : a,
          ),
        );
        if (authUserRef.current) {
          void updateCloudCollectedAlbum(access.matchedAlbum.id, {
            pressing: nextSpec,
          }).catch(() => {});
        }
      }
      setNotice(`Pressing selected: ${variant.label}`);
    },
    [discInfoByTrackId],
  );

  const handleResetPressing = useCallback((trackId: string) => {
    setSelectedPressings((prev) => {
      if (!prev[trackId]) return prev;
      const next = { ...prev };
      delete next[trackId];
      return next;
    });
    setNotice("Reset vinyl pressing back to automatic match.");
  }, []);

  const handleQueueCallIn = useCallback(
    (note: CallInNote) => {
      vinylSfx.playSoftSwitch();
      setCallInQueue((prev) => {
        const next = [...prev, note];
        callInQueueRef.current = next;
        return next;
      });
      setNotice(
        `Call-in from ${note.callerName} queued for ${
          note.targetTrackId === "NEXT" ? "the next break" : "the chosen song"
        }.`,
      );
    },
    [],
  );

  const handleSaveCurrentStation = useCallback(
    (stationLabel: string) => {
      const entry = createSavedStationEntry({
        name: stationLabel,
        showName: effectiveShowName,
        banterMode,
        tracks: tracksRef.current,
        hosts: hostsRef.current,
        settings: studioSettingsRef.current,
      });
      if (!entry) return;
      const activeUser = authUserRef.current;
      setSavedStations((prev) => {
        if (activeUser && prev.length >= FREE_CUSTOM_PLAYLIST_LIMIT) {
          for (const oldStation of prev) {
            if (oldStation.id !== entry.id) {
              void deleteCloudStation(oldStation.id).catch(() => {});
            }
          }
        }
        return [entry].slice(0, FREE_CUSTOM_PLAYLIST_LIMIT);
      });
      if (activeUser) {
        void saveCloudStation(entry).catch(() => {});
      }
      setNotice(`Saved "${entry.name}" to your 1 free custom playlist slot.`);
    },
    [banterMode, effectiveShowName],
  );

  const handleDeleteSavedStation = useCallback((id: string) => {
    setSavedStations((prev) => prev.filter((item) => item.id !== id));
    if (authUserRef.current) {
      void deleteCloudStation(id).catch(() => {});
    }
  }, []);

  // Emit quiet Co-Op presence updates whenever label, active course, or focus status changes
  useEffect(() => {
    if (!liveRoomSession && !tunedRoomId) return;
    const ws = roomWsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(
      JSON.stringify({
        type: "room:presence-update",
        label: coopDisplayName,
        courseTag: activeCourse?.title ?? null,
        status:
          studyTimerPhase === "running"
            ? "focusing"
            : studyTimerPhase === "paused"
              ? "paused"
              : "idle",
      }),
    );
  }, [activeCourse?.title, coopDisplayName, liveRoomSession, studyTimerPhase, tunedRoomId]);

  const syncHostCoopTimer = useCallback(
    (nextTimer: CoopTimerState) => {
      if (
        liveRoomSessionRef.current &&
        roomWsRef.current?.readyState === WebSocket.OPEN
      ) {
        roomWsRef.current.send(
          JSON.stringify({
            type: "room:coop-timer",
            roomId: liveRoomSessionRef.current.roomId,
            hostKey: liveRoomSessionRef.current.hostKey,
            coopTimer: nextTimer,
          }),
        );
      }
    },
    [],
  );

  const handleSelectStudyMinutes = useCallback(
    (mins: number) => {
      if (isFocusLockedRef.current) return;
      vinylSfx.playSoftSwitch();
      const clamped = clampStudyMinutes(mins);
      setStudyMinutes(clamped);
      setStudyRemainingSec(clamped * 60);
      setStudyTimerPhase("idle");
      syncHostCoopTimer({
        phase: "idle",
        durationMinutes: clamped,
        remainingSec: clamped * 60,
        endsAtMs: null,
        courseTitle: activeCourseRef.current?.title ?? null,
        updatedAt: Date.now(),
      });
    },
    [syncHostCoopTimer],
  );

  const handleStartStudyTimer = useCallback(() => {
    if (isFocusLockedRef.current) return;
    vinylSfx.playSoftSwitch();
    stopBreakRitualCue();
    breakEndAtMsRef.current = null;
    setBreakRitualPhase("idle");
    setBreakRemainingSec(300);
    const cleanMins = clampStudyMinutes(studyMinutes);
    const totalSec = cleanMins * 60;
    const endAtMs = Date.now() + totalSec * 1000;
    studyEndAtMsRef.current = endAtMs;
    studyStartedHourRef.current = new Date().getHours();
    setStudyMinutes(cleanMins);
    setStudyRemainingSec(totalSec);
    setLastEarnedCoins(0);
    setStudyTimerPhase("running");
    setIsCustomizerOpen(false);
    setIsHostModalOpen(false);
    setIsStationsModalOpen(false);
    setIsPressingPickerOpen(false);

    syncHostCoopTimer({
      phase: "running",
      durationMinutes: cleanMins,
      remainingSec: totalSec,
      endsAtMs: endAtMs,
      courseTitle: activeCourseRef.current?.title ?? null,
      updatedAt: Date.now(),
    });

    if (tracksRef.current.length > 0 && !isPlayingRef.current) {
      if (phaseRef.current === "idle") {
        void startPlaybackAt(indexRef.current || 0, true, null);
      } else {
        void handleTogglePlayPause();
      }
    }
  }, [
    handleTogglePlayPause,
    startPlaybackAt,
    stopBreakRitualCue,
    studyMinutes,
    syncHostCoopTimer,
  ]);

  const handlePauseStudyTimer = useCallback(() => {
    vinylSfx.playSoftSwitch();
    const endMs = studyEndAtMsRef.current;
    const remSec = endMs
      ? Math.max(1, Math.ceil((endMs - Date.now()) / 1000))
      : studyRemainingSec;
    if (endMs) {
      setStudyRemainingSec(remSec);
    }
    studyEndAtMsRef.current = null;
    setStudyTimerPhase("paused");
    syncHostCoopTimer({
      phase: "paused",
      durationMinutes: clampStudyMinutes(studyMinutes),
      remainingSec: remSec,
      endsAtMs: null,
      courseTitle: activeCourseRef.current?.title ?? null,
      updatedAt: Date.now(),
    });
    if (isPlayingRef.current) {
      void handleTogglePlayPause();
    }
  }, [handleTogglePlayPause, studyMinutes, studyRemainingSec, syncHostCoopTimer]);

  const handleResumeStudyTimer = useCallback(() => {
    vinylSfx.playSoftSwitch();
    const remSec = Math.max(1, studyRemainingSec);
    const endAtMs = Date.now() + remSec * 1000;
    studyEndAtMsRef.current = endAtMs;
    setStudyTimerPhase("running");
    syncHostCoopTimer({
      phase: "running",
      durationMinutes: clampStudyMinutes(studyMinutes),
      remainingSec: remSec,
      endsAtMs: endAtMs,
      courseTitle: activeCourseRef.current?.title ?? null,
      updatedAt: Date.now(),
    });
    if (tracksRef.current.length > 0 && !isPlayingRef.current) {
      void handleTogglePlayPause();
    }
  }, [handleTogglePlayPause, studyMinutes, studyRemainingSec, syncHostCoopTimer]);

  const handleAbandonStudyTimer = useCallback(() => {
    vinylSfx.playSoftSwitch();
    stopBreakRitualCue();
    breakEndAtMsRef.current = null;
    setBreakRitualPhase("idle");
    setBreakRemainingSec(300);
    studyEndAtMsRef.current = null;
    studyStartedHourRef.current = null;
    const cleanMins = clampStudyMinutes(studyMinutes);
    setStudyTimerPhase("idle");
    setStudyRemainingSec(cleanMins * 60);
    setLastEarnedCoins(0);
    syncHostCoopTimer({
      phase: "idle",
      durationMinutes: cleanMins,
      remainingSec: cleanMins * 60,
      endsAtMs: null,
      courseTitle: activeCourseRef.current?.title ?? null,
      updatedAt: Date.now(),
    });
    setNotice("Study timer ended early — 0 coins awarded.");
  }, [stopBreakRitualCue, studyMinutes, syncHostCoopTimer]);

  const handleResetCompletedTimer = useCallback(() => {
    vinylSfx.playSoftSwitch();
    stopBreakRitualCue();
    breakEndAtMsRef.current = null;
    setBreakRitualPhase("idle");
    setBreakRemainingSec(300);
    const cleanMins = clampStudyMinutes(studyMinutes);
    setStudyTimerPhase("idle");
    setStudyRemainingSec(cleanMins * 60);
    syncHostCoopTimer({
      phase: "idle",
      durationMinutes: cleanMins,
      remainingSec: cleanMins * 60,
      endsAtMs: null,
      courseTitle: activeCourseRef.current?.title ?? null,
      updatedAt: Date.now(),
    });
  }, [stopBreakRitualCue, studyMinutes, syncHostCoopTimer]);

  const handleStartBreakRitual = useCallback(() => {
    vinylSfx.playSoftSwitch();
    breakCueStepRef.current = 0;
    breakEndAtMsRef.current = Date.now() + 300 * 1000;
    setBreakRemainingSec(300);
    setBreakRitualPhase("active");
    void speakBreakRitualCue(
      "Starting your 5-minute break. Look 20 feet away, soften your eyes, and let your shoulders drop.",
    );
  }, [speakBreakRitualCue]);

  const handleSkipBreakRitual = useCallback(() => {
    vinylSfx.playSoftSwitch();
    stopBreakRitualCue();
    breakEndAtMsRef.current = null;
    setBreakRitualPhase("idle");
    setBreakRemainingSec(300);
  }, [stopBreakRitualCue]);

  const prepareBoothTrackAssets = useCallback(
    async (
      track: Track | null | undefined,
      overrideAlbum?: CollectedAlbum | null,
    ) => {
      if (!track) return;
      const activeAlbum =
        overrideAlbum ??
        (activeShelfAlbumIdRef.current
          ? collectedAlbumsRef.current.find(
              (album) => album.id === activeShelfAlbumIdRef.current,
            ) ?? null
          : null);
      const effectiveTrack =
        applyPlaylistCustomCoverToTrack(track, activeAlbum) ?? track;
      const albumKey = `${effectiveTrack.artist.trim().toLowerCase()}|${(effectiveTrack.album || effectiveTrack.title).trim().toLowerCase()}`;
      const cachedDisc = discInfoByAlbumKeyRef.current.get(albumKey);
      const needsDisc = !(
        cachedDisc?.isFull && Date.now() - cachedDisc.fetchedAt < 15 * 60_000
      );
      const useFullSongsNow =
        studioSettingsRef.current.youtubeFullSongs ||
        tunedRoomIdRef.current !== null;
      const needsYoutube =
        useFullSongsNow && !effectiveTrack.isLocalFile && !effectiveTrack.youtubeId;
      const needsPreview = Boolean(
        effectiveTrack.preview && !getCachedTrackAudio(effectiveTrack),
      );
      const needsArt = Boolean(effectiveTrack.art);

      if (!needsDisc && !needsYoutube && !needsPreview && !needsArt) {
        return;
      }

      const token = (boothPrepTokenRef.current += 1);
      setInitialBoothScene((prev) =>
        pickRandomBoothNoteScene(Math.random, prev),
      );
      setBoothLoadingTasks([
        {
          id: "artwork",
          label: "Loading cover art & studio palette",
          status: needsArt ? "active" : "done",
          weight: 1,
        },
        {
          id: "pressings",
          label: "Loading vinyl pressings & edition details",
          status: needsDisc ? "active" : "done",
          weight: 2,
        },
        {
          id: "audio",
          label: "Cueing track audio & local desk clock",
          status: "active",
          weight: 2,
        },
      ]);
      setIsInitialBoothLoading(true);

      const raceCap = <T,>(p: Promise<T>, ms: number): Promise<T | null> =>
        Promise.race([
          p.catch(() => null),
          new Promise<null>((resolve) =>
            window.setTimeout(() => resolve(null), ms),
          ),
        ]);

      try {
        await Promise.all([
          (async () => {
            if (needsArt && effectiveTrack.art) {
              await Promise.all([
                preloadImageUrl(effectiveTrack.art, 4500),
                raceCap(extractAlbumPalette(effectiveTrack.art), 2500),
              ]);
            }
            if (boothPrepTokenRef.current === token) {
              setBoothLoadingTasks((prev) =>
                updateLoadingTask(prev, "artwork", "done"),
              );
            }
          })(),
          (async () => {
            if (needsDisc) {
              await ensureTrackPressingLoaded(effectiveTrack);
            }
            if (boothPrepTokenRef.current === token) {
              setBoothLoadingTasks((prev) =>
                updateLoadingTask(prev, "pressings", "done"),
              );
            }
          })(),
          (async () => {
            await Promise.all([
              warmClockWeatherAsync(2500),
              needsYoutube
                ? raceCap(resolveYoutubeForTrack(effectiveTrack), 5000)
                : Promise.resolve(null),
              needsPreview
                ? raceCap(analyzeAndPrepareTrackAudio(effectiveTrack), 4500)
                : Promise.resolve(null),
            ]);
            if (boothPrepTokenRef.current === token) {
              setBoothLoadingTasks((prev) =>
                updateLoadingTask(prev, "audio", "done"),
              );
            }
          })(),
        ]);

        if (boothPrepTokenRef.current === token) {
          await new Promise((r) => window.setTimeout(r, 200));
        }
      } finally {
        if (boothPrepTokenRef.current === token) {
          setIsInitialBoothLoading(false);
        }
      }
    },
    [ensureTrackPressingLoaded, resolveYoutubeForTrack],
  );

  const handleConfirmPreBoothTimer = useCallback(() => {
    pendingBoothAutoPlayRef.current = false;
    setIsPreBoothTimerOpen(false);
    setStudioView("booth");
    handleStartStudyTimer();
  }, [handleStartStudyTimer]);

  const handleSkipPreBoothTimer = useCallback(() => {
    const shouldAutoPlay = pendingBoothAutoPlayRef.current;
    pendingBoothAutoPlayRef.current = false;
    unlockBrowserSpeechSync();
    vinylSfx.playSoftSwitch();
    setIsPreBoothTimerOpen(false);
    setStudioView("booth");
    if (shouldAutoPlay && tracksRef.current.length > 0 && !isPlayingRef.current) {
      void startPlaybackAt(indexRef.current || 0, true, null, tracksRef.current);
    } else if (tracksRef.current.length > 0) {
      void prepareBoothTrackAssets(tracksRef.current[indexRef.current || 0]);
    }
  }, [prepareBoothTrackAssets, startPlaybackAt]);

  const handleAddCourse = useCallback(
    (title: string, examDateIso: string | null) => {
      const cleanTitle = title.trim().replace(/\s+/g, " ").slice(0, 48);
      if (!cleanTitle) return;
      const existing = studentProfileRef.current.courses ?? [];
      const newCourse: StudentCourse = {
        id: `course-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        code: cleanTitle.slice(0, 12),
        title: cleanTitle,
        examDateIso: sanitizeCourseExamDate(examDateIso),
        colorIndex: existing.length % 6,
        createdAtMs: Date.now(),
      };
      const nextCourses = sanitizeStudentCourses([...existing, newCourse]);
      setStudentProfile((prev) => ({ ...prev, courses: nextCourses }));
      setSelectedCourseId(newCourse.id);
      if (authUserRef.current) {
        void updateCloudCourses(nextCourses).catch((err) => {
          setNotice(
            err instanceof Error ? err.message : "Could not save course.",
          );
        });
      }
    },
    [],
  );

  const handleDeleteCourse = useCallback((courseId: string) => {
    const existing = studentProfileRef.current.courses ?? [];
    const nextCourses = existing.filter((c) => c.id !== courseId);
    setStudentProfile((prev) => ({ ...prev, courses: nextCourses }));
    setSelectedCourseId((prev) => (prev === courseId ? null : prev));
    if (authUserRef.current) {
      void updateCloudCourses(nextCourses).catch(() => {});
    }
  }, []);

  const handleStampAlbumMilestone = useCallback(
    async (reward: StudyRewardPopupData): Promise<boolean> => {
      const targetRef = reward.stampTargetAlbum;
      if (!targetRef) return false;
      const album = collectedAlbumsRef.current.find(
        (a) => a.id === targetRef.id,
      );
      if (!album || !authUserRef.current) return false;

      const stamp: SleeveMilestoneStamp = {
        id: `stamp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        stampedAtMs: Date.now(),
        durationMinutes: reward.durationMinutes,
        courseTitle: reward.courseTitle?.trim() || "Study Session",
        examDateIso: reward.examDateIso ?? null,
        isCoOp: Boolean(reward.coopBonusCoins && reward.coopBonusCoins > 0),
      };

      try {
        const nextStamps = await stampCloudAlbumMilestone(album.id, stamp);
        setCollectedAlbums((prev) =>
          prev.map((a) =>
            a.id === album.id ? { ...a, milestoneStamps: nextStamps } : a,
          ),
        );
        return true;
      } catch (err) {
        setNotice(
          err instanceof Error ? err.message : "Could not stamp sleeve.",
        );
        return false;
      }
    },
    [],
  );

  const triggerSafetyPause = useCallback(
    (reason: "headphones-disconnected" | "test") => {
      const wasBoothPlaying = isPlayingRef.current;
      intendedPlayingRef.current = false;
      clearPlaybackRecoveryTimers();
      cancelSkipFade();
      cancelCommentaryPause();
      cancelBrowserSpeech();
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
      ytMonitorRef.current?.pause();
      if (wasBoothPlaying) {
        setIsPlaying(false);
        isPlayingRef.current = false;
      }
      setSafetyPausePrompt({
        reason,
        resumeBoothAudio: wasBoothPlaying,
      });
    },
    [cancelBrowserSpeech, cancelCommentaryPause, cancelSkipFade, clearPlaybackRecoveryTimers],
  );

  const handleResumeAfterSafetyPause = useCallback(() => {
    vinylSfx.playSoftSwitch();
    const shouldResumeBooth = safetyPausePrompt?.resumeBoothAudio ?? false;
    setSafetyPausePrompt(null);
    window.setTimeout(() => {
      ambientAudioEngine.unlockFromGesture();
    }, 30);
    if (shouldResumeBooth && !isPlayingRef.current && tracksRef.current.length > 0) {
      void handleTogglePlayPause();
    }
  }, [handleTogglePlayPause, safetyPausePrompt]);

  const resolvedSignupQuestion =
    signupQuestionChoice === "__custom__"
      ? signupCustomQuestion.trim()
      : signupQuestionChoice;

  const handleEmailAuthSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (isSigningIn) return;
      vinylSfx.playSoftSwitch();
      setIsSigningIn(true);
      setAuthError(null);
      setAuthInfoMessage(null);
      setShopError(null);
      try {
        if (authMode === "signup") {
          const firebaseUser = await signUpWithEmailStudent(
            emailInput,
            passwordInput,
            resolvedSignupQuestion,
            signupSecurityAnswer,
            displayNameInput,
          );
          setInitialBoothScene((prev) =>
            pickRandomBoothNoteScene(Math.random, prev),
          );
          setIsBootWorkspaceLoading(true);
          const hydration = await hydrateFirebaseStudentAccount(firebaseUser);
          applyAccountHydration(hydration, false);
          setPendingSecurityPrompt(null);
          setAuthError(null);
          setPasswordInput("");
          setSignupSecurityAnswer("");
          setSignupCustomQuestion("");
          setNotice(
            `Welcome, ${hydration.user.displayName} — coins, vinyls & stations synced.`,
          );
          await prepareBootWorkspaceRef.current(hydration);
          return;
        }

        const { user: firebaseUser, securityChallenge } =
          await signInWithEmailStudent(emailInput, passwordInput);

        if (!securityChallenge) {
          setPendingSecurityPrompt({
            mode: "setup",
            email: firebaseUser.email || emailInput.trim(),
          });
          setSignupSecurityAnswer("");
          setAuthInfoMessage(
            "Choose a security question to protect your account and finish signing in.",
          );
          return;
        }

        setPendingSecurityPrompt({
          mode: "verify",
          email: firebaseUser.email || emailInput.trim(),
          challenge: securityChallenge,
        });
        setChallengeAnswerInput("");
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Could not sign in with email and password.";
        setAuthError(msg);
      } finally {
        setIsSigningIn(false);
      }
    },
    [
      applyAccountHydration,
      authMode,
      displayNameInput,
      emailInput,
      isSigningIn,
      passwordInput,
      resolvedSignupQuestion,
      signupSecurityAnswer,
    ],
  );

  const handleVerifySecurityPromptSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (isSigningIn || !pendingSecurityPrompt) return;
      vinylSfx.playSoftSwitch();
      setIsSigningIn(true);
      setAuthError(null);
      setAuthInfoMessage(null);
      try {
        const verifiedUser =
          pendingSecurityPrompt.mode === "setup"
            ? await saveStudentSecurityChallenge(
                resolvedSignupQuestion,
                signupSecurityAnswer,
              )
            : pendingSecurityPrompt.challenge
              ? await verifyStudentSecurityAnswer(
                  pendingSecurityPrompt.challenge,
                  challengeAnswerInput,
                )
              : null;

        if (!verifiedUser) {
          throw new Error("Could not verify your security question.");
        }

        setInitialBoothScene((prev) =>
          pickRandomBoothNoteScene(Math.random, prev),
        );
        setIsBootWorkspaceLoading(true);
        const hydration = await hydrateFirebaseStudentAccount(verifiedUser);
        applyAccountHydration(hydration, false);
        setPendingSecurityPrompt(null);
        setPasswordInput("");
        setChallengeAnswerInput("");
        setSignupSecurityAnswer("");
        setSignupCustomQuestion("");
        setNotice(
          `Welcome, ${hydration.user.displayName} — coins, vinyls & stations synced.`,
        );
        await prepareBootWorkspaceRef.current(hydration);
      } catch (err) {
        setAuthError(
          err instanceof Error
            ? err.message
            : "Could not verify your security answer.",
        );
      } finally {
        setIsSigningIn(false);
      }
    },
    [
      applyAccountHydration,
      challengeAnswerInput,
      isSigningIn,
      pendingSecurityPrompt,
      resolvedSignupQuestion,
      signupSecurityAnswer,
    ],
  );

  const handleCancelSecurityPrompt = useCallback(async () => {
    if (isSigningIn) return;
    vinylSfx.playSoftSwitch();
    await signOutStudent().catch(() => {});
    setPendingSecurityPrompt(null);
    setChallengeAnswerInput("");
    setSignupSecurityAnswer("");
    setAuthError(null);
    setAuthInfoMessage(null);
  }, [isSigningIn]);

  const handleForgotPassword = useCallback(async () => {
    if (isSigningIn) return;
    vinylSfx.playSoftSwitch();
    setIsSigningIn(true);
    setAuthError(null);
    setAuthInfoMessage(null);
    try {
      await sendStudentPasswordReset(emailInput);
      setAuthInfoMessage(
        `Password reset link sent to ${emailInput.trim()}. Check your inbox.`,
      );
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : "Could not send password reset email.",
      );
    } finally {
      setIsSigningIn(false);
    }
  }, [emailInput, isSigningIn]);

  const handleContinueAsGuest = useCallback(() => {
    if (isSigningIn) return;
    vinylSfx.playSoftSwitch();
    if (auth.currentUser) {
      void signOutStudent().catch(() => {});
    }
    setPendingSecurityPrompt(null);
    setChallengeAnswerInput("");
    setAuthError(null);
    setAuthInfoMessage(null);
    setShopError(null);
    setInitialBoothScene((prev) =>
      pickRandomBoothNoteScene(Math.random, prev),
    );
    setIsBootWorkspaceLoading(true);
    const guestHydration = hydrateGuestStudentAccount();
    applyAccountHydration(guestHydration, false);
    setNotice(
      "Local Guest Mode active — study coins & shelf save on this device.",
    );
    void prepareBootWorkspaceRef.current(guestHydration);
  }, [applyAccountHydration, isSigningIn]);

  const handleStudentSignOut = useCallback(async () => {
    if (isFocusLockedRef.current) return;
    vinylSfx.playSoftSwitch();
    stopAllBoothPlayback();
    try {
      roomWsRef.current?.close();
    } catch {
      // Ignore
    }
    roomWsRef.current = null;
    setTunedRoomId(null);
    setTunedRoomMeta(null);
    setLiveRoomSession(null);
    setLiveListenerCount(0);
    setIsCustomizerOpen(false);
    setIsHostModalOpen(false);
    setIsStationsModalOpen(false);
    setIsPressingPickerOpen(false);
    await signOutStudent().catch(() => {});
    resetSignedOutStudioState();
    setPendingSecurityPrompt(null);
    setChallengeAnswerInput("");
    setAuthError(null);
    setAuthInfoMessage(null);
    setShopError(null);
    setNotice(null);
  }, [resetSignedOutStudioState, stopAllBoothPlayback]);

  const loadDailyRecordStore = useCallback(async (forceRefresh = false) => {
    const todayKey = getLocalDateKey();
    const uid = authUserRef.current?.uid || "guest";
    const signals = buildDailyStorePersonalizationSignals({
      collectedAlbums: collectedAlbumsRef.current,
      savedStations: savedStationsRef.current,
      boothTracks: tracksRef.current,
      tasteProfile: tasteProfileRef.current,
    });
    const currentProfile = studentProfileRef.current;
    const todayState = sanitizeDailyStoreState(
      currentProfile.dailyStoreState,
      todayKey,
    );
    const usedRefreshes = todayState.manualRefreshCount ?? 0;
    const hasDailyPurchaseToday =
      todayState.dateKey === todayKey &&
      todayState.purchasedOfferIds.some((id) => id.startsWith("daily-"));
    const loadedStamp = hasDailyPurchaseToday
      ? `${uid}:${todayKey}:locked`
      : `${uid}:${todayKey}:${signals.tasteSignature}`;

    if (!forceRefresh) {
      if (
        recordStoreLoadedDateRef.current === loadedStamp &&
        dailyOffersRef.current.length > 0
      ) {
        return;
      }
      const cached = loadCachedDailyStore(todayKey, {
        uid,
        hasSignals: signals.hasSignals,
        ...(hasDailyPurchaseToday ? {} : { tasteSignature: signals.tasteSignature }),
      });
      if (cached && cached.length >= 5) {
        setDailyOffers(cached);
        recordStoreLoadedDateRef.current = loadedStamp;
        return;
      }
    } else if (usedRefreshes >= MAX_DAILY_STORE_MANUAL_REFRESHES) {
      const limitMsg = `Daily refresh limit reached (${MAX_DAILY_STORE_MANUAL_REFRESHES}/${MAX_DAILY_STORE_MANUAL_REFRESHES} manual refreshes today). New picks arrive at midnight.`;
      setDailyStoreError(limitMsg);
      setNotice(limitMsg);
      return;
    }

    const nextRefreshCount = forceRefresh ? usedRefreshes + 1 : usedRefreshes;
    const excludeCollectionIds = forceRefresh
      ? dailyOffersRef.current
          .map((offer) => offer.collectionId)
          .filter(Boolean)
      : undefined;

    setIsLoadingDailyStore(true);
    setDailyStoreError(null);
    try {
      const res = await fetchDailyRecordStoreSmart({
        dateKey: todayKey,
        tasteProfile: signals.effectiveTasteProfile,
        ownedCollectionIds: signals.ownedCollectionIds,
        ownedAlbumKeys: signals.ownedAlbumKeys,
        previousBuys: signals.previousBuys,
        librarySignals: signals.librarySignals,
        forceRefresh,
        refreshCount: nextRefreshCount,
        excludeCollectionIds,
      });
      setDailyOffers(res.offers);
      saveCachedDailyStore(res.dateKey, res.offers, {
        uid,
        tasteSignature: signals.tasteSignature,
        hasSignals: signals.hasSignals,
      });
      recordStoreLoadedDateRef.current = hasDailyPurchaseToday
        ? `${uid}:${res.dateKey}:locked`
        : `${uid}:${res.dateKey}:${signals.tasteSignature}`;

      if (forceRefresh) {
        const nextDailyState: DailyStoreState = {
          ...todayState,
          dateKey: res.dateKey,
          manualRefreshCount: nextRefreshCount,
        };
        const latestProfile = studentProfileRef.current;
        const updatedLocalProfile: StudentProfile = {
          ...latestProfile,
          dailyStoreState: nextDailyState,
        };
        setStudentProfile(updatedLocalProfile);

        const activeUser = authUserRef.current;
        if (activeUser) {
          void recordCloudDailyStoreRefresh(
            activeUser.uid,
            nextRefreshCount,
            res.dateKey,
          ).catch((err) => {
            console.warn("Could not persist daily store refresh count:", err);
          });
        }
      }
    } catch (err) {
      setDailyStoreError(
        err instanceof Error
          ? err.message
          : "Could not load today's Record Store selection.",
      );
    } finally {
      setIsLoadingDailyStore(false);
    }
  }, []);

  const prepareBootWorkspace = useCallback(async () => {
    const token = (bootPrepTokenRef.current += 1);
    setIsBootWorkspaceLoading(true);

    const landingTracks = tracksRef.current;
    const landingAlbums = collectedAlbumsRef.current;
    const firstTrack = landingTracks[0] ?? null;

    setBootLoadingTasks([
      {
        id: "session",
        label: "Signing in & loading student desk",
        status: "done",
        weight: 2,
      },
      {
        id: "environment",
        label: "Loading studio typography & local clock",
        status: "active",
        weight: 1,
      },
      {
        id: "workspace",
        label: firstTrack
          ? `Preparing ${firstTrack.album || firstTrack.title} & vinyl pressings`
          : "Curating daily Record Store & artwork",
        status: "active",
        weight: 3,
      },
    ]);

    const raceCap = <T,>(p: Promise<T>, ms: number): Promise<T | null> =>
      Promise.race([
        p.catch(() => null),
        new Promise<null>((resolve) =>
          window.setTimeout(() => resolve(null), ms),
        ),
      ]);

    try {
      const envPromise = (async () => {
        await Promise.all([
          waitForDocumentFonts(2000),
          warmClockWeatherAsync(2800),
        ]);
        if (bootPrepTokenRef.current === token) {
          setBootLoadingTasks((prev) =>
            updateLoadingTask(prev, "environment", "done"),
          );
        }
      })();

      const workspacePromise = (async () => {
        const useFullSongsNow =
          studioSettingsRef.current.youtubeFullSongs ||
          tunedRoomIdRef.current !== null;

        if (firstTrack) {
          const headArtUrls = landingTracks
            .slice(0, 4)
            .map((t) => t.art)
            .filter(Boolean);
          await Promise.all([
            preloadImageUrls(headArtUrls, 4500),
            firstTrack.art
              ? raceCap(extractAlbumPalette(firstTrack.art), 2500)
              : Promise.resolve(null),
            ensureTrackPressingLoaded(firstTrack),
            !firstTrack.isLocalFile &&
            useFullSongsNow &&
            !firstTrack.youtubeId
              ? raceCap(resolveYoutubeForTrack(firstTrack), 4500)
              : Promise.resolve(null),
            firstTrack.preview
              ? raceCap(analyzeAndPrepareTrackAudio(firstTrack), 3800)
              : Promise.resolve(null),
            raceCap(prewarmBreakNotesSmart(landingTracks.slice(0, 4)), 4000),
          ]);
          void loadDailyRecordStore(false);
        } else {
          await raceCap(loadDailyRecordStore(false), 6000);
          const coverUrls = [
            ...dailyOffersRef.current.slice(0, 6).map((o) => o.art),
            ...landingAlbums.slice(0, 6).map((a) => a.art),
          ];
          await preloadImageUrls(coverUrls, 4000);
        }

        if (bootPrepTokenRef.current === token) {
          setBootLoadingTasks((prev) =>
            updateLoadingTask(prev, "workspace", "done"),
          );
        }
      })();

      await Promise.all([envPromise, workspacePromise]);

      if (bootPrepTokenRef.current === token) {
        await new Promise((r) => window.setTimeout(r, 240));
      }
    } finally {
      if (bootPrepTokenRef.current === token) {
        setIsBootWorkspaceLoading(false);
      }
    }
  }, [ensureTrackPressingLoaded, loadDailyRecordStore, resolveYoutubeForTrack]);

  prepareBootWorkspaceRef.current = prepareBootWorkspace;

  const handleOpenShop = useCallback(() => {
    if (isFocusLockedRef.current) {
      setNotice("Record Store unlocks after your active study timer finishes.");
      return;
    }
    vinylSfx.playSoftSwitch();
    setShopError(null);
    setIsCustomizerOpen(false);
    setIsHostModalOpen(false);
    setIsStationsModalOpen(false);
    setIsPressingPickerOpen(false);
    setStoreRequestedTab("records");
    setStoreRequestedTabNonce((n) => n + 1);
    setStudioView("shop");
    void loadDailyRecordStore(false);
  }, [loadDailyRecordStore]);

  const handleOpenStreaks = useCallback(() => {
    if (isFocusLockedRef.current) {
      setNotice("Streak rewards unlock after your active study timer finishes.");
      return;
    }
    vinylSfx.playSoftSwitch();
    setShopError(null);
    setIsCustomizerOpen(false);
    setIsHostModalOpen(false);
    setIsStationsModalOpen(false);
    setIsPressingPickerOpen(false);
    setStoreRequestedTab("streaks");
    setStoreRequestedTabNonce((n) => n + 1);
    setStudioView("shop");
  }, []);

  const handleRedeemStoreCode = useCallback(
    async (
      rawCode: string,
    ): Promise<{ ok: boolean; coinsAdded?: number; message: string }> => {
      const code = rawCode.trim();
      if (isPlaylist2026PromoCode(code)) {
        setShopError(null);
        if (
          studentProfile.playlist2026Used ||
          collectedAlbumsRef.current.some((album) =>
            isPlaylistCustomDiscAlbum(album),
          )
        ) {
          return {
            ok: false,
            message:
              "Your exclusive PLAYLIST_2026 disc is already in your collection.",
          };
        }

        setPlaylistMintError(null);
        setPlaylistMintedAlbum(null);
        setIsPlaylistCreatorOpen(true);
        if (sfxEnabledRef.current) {
          vinylSfx.playRadioChime({ force: true });
        }
        const message =
          "Code PLAYLIST_2026 accepted · Open the Custom Playlist Disc Studio to build your mix!";
        setNotice(message);
        return { ok: true, message };
      }

      const betaMode = parseBetaVinylPromoCode(code);
      if (betaMode) {
        setShopError(null);
        if (
          betaMode === "single" &&
          (studentProfile.betaTesterUsed ||
            collectedAlbumsRef.current.some(
              (album) => album.id === BETA_BEA_SINGLE_ALBUM_ID,
            ))
        ) {
          return {
            ok: false,
            message:
              "Code BE(T)A_TESTER has already been redeemed on this account.",
          };
        }

        setBetaMintError(null);
        setBetaMintedAlbum(null);
        setBetaCreatorMode(betaMode);
        if (sfxEnabledRef.current) {
          vinylSfx.playRadioChime({ force: true });
        }
        const message =
          betaMode === "single"
            ? "Code BE(T)A_TESTER accepted · Design your exclusive Bea and her Business (2023-2025) pressing!"
            : "Code BE(T)A_TESTER_DEV accepted · Pressing Lab unlocked for unlimited custom variants!";
        setNotice(message);
        return { ok: true, message };
      }

      if (code.toUpperCase() === "DBTI-2009") {
        setShopError(null);
        try {
          const res = await grantCloudUnlimitedCustomCrates(code);
          setStudentProfile(res.profile);
          setStudioSettings(res.profile.settings);
          studioSettingsRef.current = res.profile.settings;
          saveStudioSettings(res.profile.settings);

          if (sfxEnabledRef.current) {
            vinylSfx.playRadioChime({ force: true });
          }
          const message = res.alreadyUnlocked
            ? "Code DBti-2009 already active · Custom Crates in Shop are unlimited forever!"
            : "Code DBti-2009 applied · Custom Crates in Shop are now unlimited forever!";
          setNotice(message);
          return { ok: true, message };
        } catch (err) {
          const msg =
            err instanceof Error
              ? err.message
              : "Could not unlock unlimited Custom Crates.";
          setShopError(msg);
          return { ok: false, message: msg };
        }
      }

      if (code !== "DBti-3530") {
        return { ok: false, message: "Invalid code." };
      }
      const reward = 1000;
      if (studentProfile.coins + reward > 1000000) {
        return {
          ok: false,
          message: "Coin balance limit reached.",
        };
      }

      setShopError(null);
      try {
        const res = await grantCloudPromoCoins(code);
        setStudentProfile(res.profile);

        if (sfxEnabledRef.current) {
          vinylSfx.playRadioChime({ force: true });
        }
        const message = "Code DBti-3530 applied · +1,000 coins added!";
        setNotice(message);
        return { ok: true, coinsAdded: reward, message };
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Could not redeem coin code.";
        setShopError(msg);
        return { ok: false, message: msg };
      }
    },
    [studentProfile],
  );

  const handleMintBetaCustomVinyl = useCallback(
    async ({
      mode,
      offer,
      pressing,
    }: {
      mode: BetaVinylPromoMode;
      offer: RecordStoreOffer;
      pressing: AlbumPressingSpec;
    }) => {
      if (isMintingBetaVinyl) return;
      setBetaMintError(null);
      setIsMintingBetaVinyl(true);
      try {
        const existingBea = findExistingBeaAlbum(collectedAlbumsRef.current);
        const res = await mintCloudBetaCustomVinyl({
          mode,
          offer,
          pressing,
          currentShelfCount: collectedAlbumsRef.current.length,
          existingAlbumId: existingBea?.id ?? null,
        });
        setStudentProfile(res.profile);
        setCollectedAlbums((prev) =>
          prev.some((a) => a.id === res.album.id)
            ? prev.map((a) => (a.id === res.album.id ? res.album : a))
            : [res.album, ...prev],
        );
        const albumKey = normalizeAlbumLookupKey(res.album.artist, res.album.title);
        const matchingIds = tracksRef.current
          .filter(
            (t) =>
              normalizeAlbumLookupKey(t.artist, t.album || t.title) === albumKey ||
              isTrackOwnedInAlbum(res.album, t),
          )
          .map((t) => t.id);
        if (matchingIds.length > 0) {
          setSelectedPressings((prev) => {
            let changed = false;
            const next = { ...prev };
            for (const tid of matchingIds) {
              if (next[tid]) {
                delete next[tid];
                changed = true;
              }
            }
            return changed ? next : prev;
          });
        }
        setBetaMintedAlbum(res.album);
        if (sfxEnabledRef.current) {
          vinylSfx.playRadioChime({ force: true });
        }
        setNotice(
          `Added "${res.album.pressing.editionLabel}" variant to ${res.album.title}.`,
        );
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Could not press custom vinyl. Please try again.";
        setBetaMintError(msg);
        setShopError(msg);
      } finally {
        setIsMintingBetaVinyl(false);
      }
    },
    [isMintingBetaVinyl],
  );

  const handleMintPlaylistDisc = useCallback(
    async (params: {
      title: string;
      subtitle: string;
      genre?: string;
      art: string | null;
      tracks: Track[];
      pressing: AlbumPressingSpec;
    }) => {
      if (isMintingPlaylistDisc) return;
      setPlaylistMintError(null);
      setIsMintingPlaylistDisc(true);
      try {
        const res = await mintCloudPlaylistDisc({
          ...params,
          currentShelfCount: collectedAlbumsRef.current.length,
        });
        setStudentProfile(res.profile);
        setCollectedAlbums((prev) => {
          const next = prev.some((a) => a.id === res.album.id)
            ? prev.map((a) => (a.id === res.album.id ? res.album : a))
            : [res.album, ...prev];
          collectedAlbumsRef.current = next;
          return next;
        });
        setPlaylistMintedAlbum(res.album);
        if (sfxEnabledRef.current) {
          vinylSfx.playRadioChime({ force: true });
        }
        setNotice(
          `Created "${res.album.title}" (${res.album.trackCount} tracks) on your Record Shelf.`,
        );
      } catch (err) {
        const rawMsg =
          err instanceof Error
            ? err.message
            : "Could not create your Playlist Disc. Please try again.";
        let msg = rawMsg;
        if (rawMsg.startsWith("{") && rawMsg.includes("Missing or insufficient permissions")) {
          msg =
            "Cloud save was blocked by Firestore security rules. Please deploy the latest firestore.rules to your Firebase database.";
        }
        setPlaylistMintError(msg);
        setShopError(msg);
      } finally {
        setIsMintingPlaylistDisc(false);
      }
    },
    [isMintingPlaylistDisc],
  );

  const handleOpenShelf = useCallback(() => {
    if (isFocusLockedRef.current) {
      setNotice("Record Shelf switching unlocks after your active study timer finishes.");
      return;
    }
    vinylSfx.playSoftSwitch();
    setShopError(null);
    setIsCustomizerOpen(false);
    setIsHostModalOpen(false);
    setIsStationsModalOpen(false);
    setIsPressingPickerOpen(false);
    setStudioView("shelf");
  }, []);

  const handleOpenSettings = useCallback(() => {
    if (isFocusLockedRef.current) {
      setNotice("Settings unlock after your active study timer finishes.");
      return;
    }
    vinylSfx.playSoftSwitch();
    setShopError(null);
    setIsCustomizerOpen(false);
    setIsHostModalOpen(false);
    setIsStationsModalOpen(false);
    setIsPressingPickerOpen(false);
    setStudioView("settings");
  }, []);

  const handleChangeAmbientConfig = useCallback((next: AmbientMixerConfig) => {
    setAmbientMixerConfig(next);
    saveAmbientMixerConfig(next);
  }, []);

  const handleUnlockAmbientAudio = useCallback(() => {
    ambientAudioEngine.unlockFromGesture();
  }, []);

  const handleOpenChooseTracks = useCallback(() => {
    if (isFocusLockedRef.current) {
      setStudioView("booth");
      setNotice("Choose Tracks unlocks after your active study timer finishes.");
      return;
    }
    vinylSfx.playSoftSwitch();
    setShopError(null);
    setIsCustomizerOpen(false);
    setIsHostModalOpen(false);
    setIsStationsModalOpen(false);
    setIsPressingPickerOpen(false);
    setStudioView("choose");
  }, []);

  const handlePurchaseAlbum = useCallback(
    async (offer: RecordStoreOffer): Promise<boolean> => {
      if (isFocusLockedRef.current) return false;
      const initialDiscount = calculateAlbumDiscount(offer, collectedAlbumsRef.current);
      if (initialDiscount.isOwnedFull) {
        setNotice(`"${offer.title}" is already complete on your Record Shelf.`);
        return false;
      }
      const todayKey = getLocalDateKey();
      const hasUnlimitedCustomCrates = Boolean(
        studentProfile.settings?.unlimitedCustomCrates,
      );
      const activeLockedWildcard =
        !hasUnlimitedCustomCrates &&
        studentProfile.dailyStoreState?.dateKey === todayKey &&
        studentProfile.dailyStoreState?.wildcardUsedDate === todayKey
          ? studentProfile.dailyStoreState.lockedWildcard ?? null
          : null;
      if (
        offer.isWildcardSlot &&
        !hasUnlimitedCustomCrates &&
        studentProfile.dailyStoreState?.wildcardUsedDate === todayKey &&
        (!activeLockedWildcard || !isSameAlbumIdentity(offer, activeLockedWildcard))
      ) {
        const lockMsg = activeLockedWildcard
          ? `Your own album choice is locked to "${activeLockedWildcard.title}" until midnight.`
          : "Today's Wildcard album choice has already been claimed.";
        setShopError(lockMsg);
        return false;
      }

      setShopError(null);
      setIsPurchasingAlbumId(offer.offerId);
      try {
        let readyOffer = offer;
        if (readyOffer.tracks.length === 0) {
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
            isWildcardSlot: readyOffer.isWildcardSlot,
          };
        }

        const finalDiscount = calculateAlbumDiscount(
          readyOffer,
          collectedAlbumsRef.current,
        );
        const price = finalDiscount.finalPrice;
        const safeCid = readyOffer.collectionId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
        const existingPartial =
          (finalDiscount.matchedAlbum && !finalDiscount.matchedAlbum.isFullAlbum
            ? finalDiscount.matchedAlbum
            : null) ??
          collectedAlbumsRef.current.find(
            (a) => !a.isFullAlbum && Boolean(safeCid) && a.id === `album-${safeCid}`,
          ) ??
          null;

        const baseTracks = sanitizePortableTracks(readyOffer.tracks);
        if (existingPartial && existingPartial.tracks.length > 0) {
          const seenIds = new Set(baseTracks.map((t) => t.id));
          const seenTitles = new Set(
            baseTracks.map((t) => t.title.toLowerCase().trim()),
          );
          for (const prevTrack of existingPartial.tracks) {
            if (baseTracks.length >= 50) break;
            const tKey = prevTrack.title.toLowerCase().trim();
            if (seenIds.has(prevTrack.id) || (tKey && seenTitles.has(tKey))) {
              continue;
            }
            seenIds.add(prevTrack.id);
            if (tKey) seenTitles.add(tKey);
            baseTracks.push(prevTrack);
          }
        }
        const mergedOffer: RecordStoreOffer = {
          ...readyOffer,
          tracks: baseTracks,
          trackCount: baseTracks.length,
        };

        if (studentProfile.coins < price) {
          setShopError(
            `Need ${price - studentProfile.coins} more coins to collect ${mergedOffer.title}.`,
          );
          return false;
        }

        if (!authUserRef.current) {
          throw new Error("Please sign in to your student account.");
        }

        const { updatedProfile, collectedAlbum } = await purchaseCloudAlbum(
          { ...mergedOffer, price },
          existingPartial?.id ?? null,
        );
        setStudentProfile(updatedProfile);
        setCollectedAlbums((prev) =>
          existingPartial
            ? prev.map((a) => (a.id === existingPartial.id ? collectedAlbum : a))
            : [...prev, collectedAlbum],
        );

        if (sfxEnabledRef.current) {
          vinylSfx.playRadioChime({ force: true });
        }
        setNotice(
          existingPartial
            ? `Completed "${mergedOffer.title}" — all verified Discogs pressings unlocked!`
            : `Added "${mergedOffer.title}" with its verified pressings to your Record Shelf!`,
        );
        return true;
      } catch (err) {
        setShopError(
          err instanceof Error
            ? err.message
            : "Could not add album to your shelf.",
        );
        return false;
      } finally {
        setIsPurchasingAlbumId(null);
      }
    },
    [studentProfile],
  );

  const handlePurchaseSingleTrack = useCallback(
    async (offer: RecordStoreOffer, track: Track): Promise<boolean> => {
      if (isFocusLockedRef.current) return false;
      const todayKey = getLocalDateKey();
      const hasUnlimitedCustomCrates = Boolean(
        studentProfile.settings?.unlimitedCustomCrates,
      );
      const activeLockedWildcard =
        !hasUnlimitedCustomCrates &&
        studentProfile.dailyStoreState?.dateKey === todayKey &&
        studentProfile.dailyStoreState?.wildcardUsedDate === todayKey
          ? studentProfile.dailyStoreState.lockedWildcard ?? null
          : null;
      if (
        offer.isWildcardSlot &&
        !hasUnlimitedCustomCrates &&
        studentProfile.dailyStoreState?.wildcardUsedDate === todayKey &&
        (!activeLockedWildcard || !isSameAlbumIdentity(offer, activeLockedWildcard))
      ) {
        const lockMsg = activeLockedWildcard
          ? `Your own album choice is locked to "${activeLockedWildcard.title}" until midnight.`
          : "Today's Wildcard album choice has already been claimed.";
        setShopError(lockMsg);
        setNotice(lockMsg);
        return false;
      }
      const matchedAlbum = findMatchingCollectedAlbum(collectedAlbumsRef.current, {
        collectionId: offer.collectionId,
        artist: offer.artist,
        title: offer.title,
      });
      if (
        matchedAlbum &&
        (matchedAlbum.isFullAlbum || isTrackOwnedInAlbum(matchedAlbum, track))
      ) {
        setNotice(`"${track.title}" is already in your collection.`);
        return false;
      }

      if (studentProfile.coins < SINGLE_TRACK_PRICE) {
        setShopError(
          `Need ${SINGLE_TRACK_PRICE - studentProfile.coins} more coins to buy "${track.title}".`,
        );
        return false;
      }

      setShopError(null);
      setIsPurchasingTrackId(track.id);
      try {
        const cleanSingle = sanitizePortableTracks([track]);
        if (cleanSingle.length === 0) {
          setShopError("Track unavailable.");
          return false;
        }
        const boughtTrack = cleanSingle[0];
        const totalAlbumTracks = Math.max(
          offer.tracks.length || offer.trackCount || 1,
          matchedAlbum?.totalAlbumTracks ?? 1,
        );
        if (!authUserRef.current) {
          throw new Error("Please sign in to your student account.");
        }

        const { updatedProfile, collectedAlbum } = await purchaseCloudSingleTrack(
          boughtTrack,
          {
            collectionId: offer.collectionId,
            title: offer.title,
            artist: offer.artist,
            year: offer.year,
            genre: offer.genre,
            art: offer.art,
            totalAlbumTracks,
            fullPressing: offer.pressing,
            isWildcardSlot: Boolean(offer.isWildcardSlot),
          },
          matchedAlbum?.id ?? null,
        );
        const becameFull = collectedAlbum.isFullAlbum && !matchedAlbum?.isFullAlbum;
        setStudentProfile(updatedProfile);
        setCollectedAlbums((prev) =>
          matchedAlbum
            ? prev.map((a) => (a.id === matchedAlbum.id ? collectedAlbum : a))
            : [...prev, collectedAlbum],
        );

        if (sfxEnabledRef.current) {
          vinylSfx.playRadioChime({ force: true });
        }
        setNotice(
          totalAlbumTracks === 1
            ? `Added single "${boughtTrack.title}" to your Record Shelf!`
            : becameFull
              ? `Completed "${offer.title}"! All 5 vinyl pressing tiers are now unlocked.`
              : `Added "${boughtTrack.title}" to "${offer.title}" on your shelf.`,
        );
        return true;
      } catch (err) {
        setShopError(
          err instanceof Error ? err.message : "Could not buy track.",
        );
        return false;
      } finally {
        setIsPurchasingTrackId(null);
      }
    },
    [studentProfile],
  );

  const handleSelectAlbumPressing = useCallback(
    (album: CollectedAlbum, pressingSpec: AlbumPressingSpec) => {
      const targetTier = classifyPressingTier(pressingSpec);

      vinylSfx.playSoftSwitch();
      setCollectedAlbums((prev) =>
        prev.map((a) =>
          a.id === album.id ? { ...a, pressing: pressingSpec } : a,
        ),
      );
      if (authUserRef.current) {
        void updateCloudCollectedAlbum(album.id, {
          pressing: pressingSpec,
        }).catch(() => {});
      }

      const albumKey = normalizeAlbumLookupKey(album.artist, album.title);
      const matchingTrackIds = tracksRef.current
        .filter(
          (t) =>
            normalizeAlbumLookupKey(t.artist, t.album || t.title) === albumKey ||
            isTrackOwnedInAlbum(album, t),
        )
        .map((t) => t.id);
      if (matchingTrackIds.length > 0) {
        const isCustomVariant =
          Boolean(
            album.customPressings?.some((cp) =>
              isSamePressingSpec(cp, pressingSpec),
            ),
          ) || Boolean(pressingSpec.pictureDiscUrl);
        const variant: PressingVariant = {
          id: `shelf-${targetTier}`,
          label: pressingSpec.editionLabel,
          pressingType: pressingSpec.pressingType,
          tier: targetTier,
          primaryHex: pressingSpec.primaryHex,
          secondaryHex: pressingSpec.secondaryHex,
          colors: pressingSpec.colors ?? null,
          patternType: pressingSpec.patternType ?? null,
          finish: pressingSpec.finish ?? null,
          splatterColors: pressingSpec.splatterColors,
          splatterStyle: pressingSpec.splatterStyle,
          isTranslucent: pressingSpec.isTranslucent,
          format: isCustomVariant ? 'Custom 12" Exclusive LP' : "Vinyl LP",
          vaultTag: isCustomVariant ? "Exclusive Custom" : null,
          artUrl: album.art,
          pictureDiscUrl: pressingSpec.pictureDiscUrl ?? null,
          source: isCustomVariant ? "promo-custom" : "discogs",
        };
        setSelectedPressings((prev) => {
          const next = { ...prev };
          for (const tid of matchingTrackIds) {
            next[tid] = variant;
          }
          return next;
        });
      }
      setNotice(`${album.title}: active pressing set to ${pressingSpec.editionLabel}.`);
    },
    [],
  );

  const handleUnlockAlbumPressingTier = useCallback(
    async (
      album: CollectedAlbum,
      tier: VinylPressingTier,
      pressingSpec: AlbumPressingSpec,
      availableTiers: readonly VinylPressingTier[] = PRESSING_TIER_ORDER,
    ): Promise<boolean> => {
      if (isFocusLockedRef.current) return false;
      const unlocked = album.isFullAlbum
        ? [...PRESSING_TIER_ORDER]
        : sortUnlockedPressingTiers(album.unlockedPressingTiers);
      if (unlocked.includes(tier)) {
        handleSelectAlbumPressing(album, pressingSpec);
        return true;
      }

      const expectedNext = getNextLockedPressingTier(unlocked, availableTiers);
      if (expectedNext !== tier) {
        const neededLabel = expectedNext
          ? PRESSING_TIER_META[expectedNext].label
          : "previous tier";
        setShopError(`Unlock ${neededLabel} first.`);
        setNotice(`Unlock ${neededLabel} first.`);
        return false;
      }

      const tierPrice = PRESSING_TIER_META[tier].price;
      if (studentProfile.coins < tierPrice) {
        const msg = `Need ${tierPrice - studentProfile.coins} more coins to unlock ${PRESSING_TIER_META[tier].label}.`;
        setShopError(msg);
        setNotice(msg);
        return false;
      }

      setShopError(null);
      setIsUnlockingPressingId(`${album.id}:${tier}`);
      try {
        if (!authUserRef.current) {
          throw new Error("Please sign in to your student account.");
        }
        const res = await unlockCloudAlbumPressingTier(
          album.id,
          tier,
          tierPrice,
          pressingSpec,
        );
        setStudentProfile(res.updatedProfile);
        const updatedAlbum = res.collectedAlbum;
        setCollectedAlbums((prev) =>
          prev.map((a) => (a.id === album.id ? updatedAlbum : a)),
        );

        const albumKey = normalizeAlbumLookupKey(album.artist, album.title);
        const matchingTrackIds = tracksRef.current
          .filter(
            (t) =>
              normalizeAlbumLookupKey(t.artist, t.album || t.title) === albumKey ||
              isTrackOwnedInAlbum(updatedAlbum, t),
          )
          .map((t) => t.id);
        if (matchingTrackIds.length > 0) {
          const variant: PressingVariant = {
            id: `unlocked-${tier}`,
            label: pressingSpec.editionLabel,
            pressingType: pressingSpec.pressingType,
            tier,
            primaryHex: pressingSpec.primaryHex,
            secondaryHex: pressingSpec.secondaryHex,
            splatterColors: pressingSpec.splatterColors,
            splatterStyle: pressingSpec.splatterStyle,
            isTranslucent: pressingSpec.isTranslucent,
            format: "Vinyl LP",
            vaultTag: null,
            artUrl: updatedAlbum.art,
            source: "discogs",
          };
          setSelectedPressings((prev) => {
            const next = { ...prev };
            for (const tid of matchingTrackIds) {
              next[tid] = variant;
            }
            return next;
          });
        }

        if (sfxEnabledRef.current) {
          vinylSfx.playRadioChime({ force: true });
        }
        setNotice(
          `Unlocked ${PRESSING_TIER_META[tier].label} (${pressingSpec.editionLabel}) for "${album.title}"!`,
        );
        return true;
      } catch (err) {
        setShopError(
          err instanceof Error ? err.message : "Could not unlock pressing tier.",
        );
        return false;
      } finally {
        setIsUnlockingPressingId(null);
      }
    },
    [handleSelectAlbumPressing, studentProfile],
  );

  const handleEnrichPartialAlbumMeta = useCallback(
    (
      albumId: string,
      meta: {
        collectionId: string;
        art: string | null;
        year: string;
        genre: string;
        totalAlbumTracks: number;
      },
    ) => {
      const existing = collectedAlbumsRef.current.find((a) => a.id === albumId);
      if (!existing) return;
      const nextTotal = Math.max(
        existing.tracks.length,
        Math.min(50, meta.totalAlbumTracks || existing.totalAlbumTracks),
      );
      const nextCollectionId = meta.collectionId || existing.collectionId;
      const nextArt = existing.art || meta.art || null;
      const nextYear = existing.year || meta.year || "";
      const nextGenre =
        existing.genre && existing.genre !== "Pop"
          ? existing.genre
          : meta.genre || existing.genre;

      if (
        existing.collectionId === nextCollectionId &&
        existing.totalAlbumTracks === nextTotal &&
        existing.art === nextArt &&
        existing.year === nextYear &&
        existing.genre === nextGenre
      ) {
        return;
      }

      setCollectedAlbums((prev) =>
        prev.map((a) =>
          a.id === albumId
            ? {
                ...a,
                collectionId: nextCollectionId,
                totalAlbumTracks: nextTotal,
                art: nextArt,
                year: nextYear,
                genre: nextGenre,
              }
            : a,
        ),
      );
      if (authUserRef.current) {
        void enrichCloudCollectedAlbumMeta(albumId, {
          collectionId: nextCollectionId,
          art: nextArt,
          year: nextYear,
          genre: nextGenre,
          totalAlbumTracks: nextTotal,
        }).catch(() => {});
      }
    },
    [],
  );

  const handleTogglePinAlbum = useCallback((albumId: string) => {
    vinylSfx.playSoftSwitch();
    let toggledNext: boolean | null = null;
    setCollectedAlbums((prev) => {
      const target = prev.find((a) => a.id === albumId);
      if (!target) return prev;
      const pinnedCount = prev.filter((a) => a.isPinned).length;
      if (!target.isPinned && pinnedCount >= MAX_PINNED_SHELF_ALBUMS) {
        setNotice(`Display stand holds up to ${MAX_PINNED_SHELF_ALBUMS} pinned records.`);
        return prev;
      }
      toggledNext = !target.isPinned;
      return prev.map((a) =>
        a.id === albumId ? { ...a, isPinned: !target.isPinned } : a,
      );
    });
    if (authUserRef.current && toggledNext !== null) {
      void updateCloudCollectedAlbum(albumId, {
        isPinned: toggledNext,
      }).catch(() => {});
    }
  }, []);

  const handleReorderAlbum = useCallback(
    (albumId: string, direction: "earlier" | "later") => {
      vinylSfx.playSoftSwitch();
      const { nextAlbums, changedPairs } = reorderShelfAlbums(
        collectedAlbumsRef.current,
        albumId,
        direction,
      );
      if (changedPairs.length === 0) return;
      setCollectedAlbums(nextAlbums);
      if (authUserRef.current) {
        void batchReorderCloudCollectedAlbums(changedPairs).catch(() => {});
      }
    },
    [],
  );

  const handleSaveAlbumLinerNote = useCallback((albumId: string, note: string) => {
    const clean = note.trim().slice(0, 500);
    setCollectedAlbums((prev) =>
      prev.map((a) =>
        a.id === albumId ? { ...a, personalNote: clean } : a,
      ),
    );
    if (authUserRef.current) {
      void updateCloudCollectedAlbum(albumId, {
        personalNote: clean,
      }).catch(() => {});
    }
  }, []);

  const handleLoadAlbumInBooth = useCallback(
    async (album: CollectedAlbum) => {
      if (isFocusLockedRef.current) return;
      vinylSfx.playCrateShuffle();

      const isPlaylistDisc = isPlaylistCustomDiscAlbum(album);
      let playableTracks = sanitizePortableTracks(
        album.tracks,
        isPlaylistDisc ? MAX_PLAYLIST_DISC_TRACKS : 50,
      );
      if (playableTracks.length === 0) return;

      const needsYtEnrich =
        !isPlaylistDisc &&
        studioSettingsRef.current.youtubeFullSongs &&
        playableTracks.some((t) => !t.youtubeId);

      if (needsYtEnrich) {
        setNotice(`Spinning up "${album.title}" for the Study Booth…`);
        try {
          const enriched = await fetchAlbumEditionSmart({
            collectionId: album.collectionId,
            title: album.title,
            artist: album.artist,
            enrichYoutube: true,
          });
          if (enriched.tracks.length > 0) {
            if (album.isFullAlbum) {
              playableTracks = enriched.tracks;
            } else {
              playableTracks = playableTracks.map((owned) => {
                const match = enriched.tracks.find(
                  (et) =>
                    et.id === owned.id ||
                    et.title.trim().toLowerCase() === owned.title.trim().toLowerCase(),
                );
                return match?.youtubeId ? { ...owned, youtubeId: match.youtubeId } : owned;
              });
            }
          }
        } catch {
          // Proceed with stored previews / tracks if enrichment fails
        }
      }

      intendedPlayingRef.current = false;
      clearPlaybackRecoveryTimers();
      cancelSkipFade();
      cancelCommentaryPause();
      cancelPrefetchTimer();
      cancelBrowserSpeech();
      ytMonitorRef.current?.stop();
      activeTrackEngineRef.current = "audio";
      setActiveTrackEngine("audio");
      setActiveYoutubeId(null);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute("src");
      }
      revokeAllObjectUrls();
      clearRecordedMix();
      breakCacheRef.current.clear();
      breakRoundNonceRef.current += 1;
      broadcastSessionSeedRef.current = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      playedTrackHistoryRef.current = [];
      sessionIdRef.current += 1;

      originalTracksRef.current = playableTracks;
      activeShelfAlbumIdRef.current = album.id;
      setActiveShelfAlbumId(album.id);
      setFailedArtIds({});
      setSelectedPressings((prev) => {
        if (Object.keys(prev).length === 0) return prev;
        const next = { ...prev };
        let changed = false;
        for (const tr of playableTracks) {
          if (tr.id in next) {
            delete next[tr.id];
            changed = true;
          }
        }
        return changed ? next : prev;
      });
      setTracks(playableTracks);
      tracksRef.current = playableTracks;
      setShowName(album.title.slice(0, 64));
      setCurrentIndex(0);
      indexRef.current = 0;
      setPhase("idle");
      phaseRef.current = "idle";
      setIsPlaying(false);
      isPlayingRef.current = false;
      setCurrentTime(0);
      setDuration(0);
      setTurns([]);
      setShowCompleted(false);
      setCrateNote(`${album.artist} · ${album.pressing.editionLabel}`);
      recordTasteSignals(playableTracks);
      setNotice(`Loaded "${album.title}" by ${album.artist} onto the turntable.`);
      const alreadyInBooth = studioViewRef.current === "booth";
      const hasActiveTimer =
        studyTimerPhaseRef.current === "running" ||
        studyTimerPhaseRef.current === "paused";
      if (!alreadyInBooth && !hasActiveTimer) {
        pendingBoothAutoPlayRef.current = false;
        setIsPreBoothTimerOpen(true);
      } else {
        setStudioView("booth");
        void prepareBoothTrackAssets(playableTracks[0], album);
      }
    },
    [
      cancelBrowserSpeech,
      cancelCommentaryPause,
      cancelPrefetchTimer,
      cancelSkipFade,
      clearPlaybackRecoveryTimers,
      clearRecordedMix,
      prepareBoothTrackAssets,
      recordTasteSignals,
      revokeAllObjectUrls,
    ],
  );

  const handleLoadSelectedTracksInBooth = useCallback(
    (selectedTracks: Track[], label: string) => {
      if (isFocusLockedRef.current || selectedTracks.length === 0) return;
      const playableTracks = sanitizePortableTracks(selectedTracks);
      if (playableTracks.length === 0) return;
      vinylSfx.playCrateShuffle();

      intendedPlayingRef.current = false;
      clearPlaybackRecoveryTimers();
      cancelSkipFade();
      cancelCommentaryPause();
      cancelPrefetchTimer();
      cancelBrowserSpeech();
      ytMonitorRef.current?.stop();
      activeTrackEngineRef.current = "audio";
      setActiveTrackEngine("audio");
      setActiveYoutubeId(null);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute("src");
      }
      revokeAllObjectUrls();
      clearRecordedMix();
      breakCacheRef.current.clear();
      breakRoundNonceRef.current += 1;
      broadcastSessionSeedRef.current = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      playedTrackHistoryRef.current = [];
      sessionIdRef.current += 1;

      originalTracksRef.current = playableTracks;
      activeShelfAlbumIdRef.current = null;
      setActiveShelfAlbumId(null);
      setTracks(playableTracks);
      tracksRef.current = playableTracks;
      setShowName(label.slice(0, 64));
      setCurrentIndex(0);
      indexRef.current = 0;
      setPhase("idle");
      phaseRef.current = "idle";
      setIsPlaying(false);
      isPlayingRef.current = false;
      setCurrentTime(0);
      setDuration(0);
      setTurns([]);
      setShowCompleted(false);
      setCrateNote(`${playableTracks.length} selected tracks loaded for Study Booth`);
      recordTasteSignals(playableTracks);
      setNotice(`Loaded ${playableTracks.length} tracks into the Study Booth.`);
      const alreadyInBooth = studioViewRef.current === "booth";
      const hasActiveTimer =
        studyTimerPhaseRef.current === "running" ||
        studyTimerPhaseRef.current === "paused";
      if (!alreadyInBooth && !hasActiveTimer) {
        pendingBoothAutoPlayRef.current = false;
        setIsPreBoothTimerOpen(true);
      } else {
        setStudioView("booth");
        void prepareBoothTrackAssets(playableTracks[0]);
      }
    },
    [
      cancelBrowserSpeech,
      cancelCommentaryPause,
      cancelPrefetchTimer,
      cancelSkipFade,
      clearPlaybackRecoveryTimers,
      clearRecordedMix,
      prepareBoothTrackAssets,
      recordTasteSignals,
      revokeAllObjectUrls,
    ],
  );

  const handleClaimStreakMilestone = useCallback(
    async (milestoneId: string): Promise<boolean> => {
      if (isFocusLockedRef.current) return false;
      const milestone = getMilestoneById(milestoneId);
      if (!milestone) return false;

      setShopError(null);
      setClaimingMilestoneId(milestoneId);
      try {
        const plan = resolveMilestoneRewardPlan(
          milestone,
          studentProfile.unlockedItems,
          collectedAlbumsRef.current,
        );

        let bonusOffer: RecordStoreOffer | null = null;
        let existingPartialAlbum: CollectedAlbum | null = null;

        if (plan.grantsAlbum && milestone.albumReward) {
          const seed = milestone.albumReward;
          const matched = findMatchingCollectedAlbum(collectedAlbumsRef.current, {
            collectionId: seed.fallbackCollectionId,
            artist: seed.artist,
            title: seed.title,
          });
          if (matched && !matched.isFullAlbum) {
            existingPartialAlbum = matched;
          }

          try {
            const fetched = await fetchAlbumEditionSmart({
              title: seed.title,
              artist: seed.artist,
              isWildcard: false,
              enrichYoutube: false,
            });
            if (fetched.tracks.length > 0) {
              bonusOffer = fetched;
            }
          } catch {
            // Fall back to curated milestone album tracklist if offline
          }

          if (!bonusOffer) {
            const fallbackTracks = buildFallbackTracksForMilestoneAlbum(milestone);
            bonusOffer = {
              offerId: `milestone-offer-${milestone.id}`,
              collectionId: seed.fallbackCollectionId,
              title: seed.title,
              artist: seed.artist,
              year: seed.year,
              genre: seed.genre,
              art: existingPartialAlbum?.art ?? null,
              trackCount: fallbackTracks.length,
              tracks: fallbackTracks,
              pressing: { ...CLASSIC_BLACK_PRESSING },
              price: 0,
              rationale: seed.editionNote,
            };
          }

          if (existingPartialAlbum && existingPartialAlbum.tracks.length > 0) {
            const merged = sanitizePortableTracks(bonusOffer.tracks);
            const seenIds = new Set(merged.map((t) => t.id));
            const seenTitles = new Set(
              merged.map((t) => t.title.toLowerCase().trim()),
            );
            for (const prevTrack of existingPartialAlbum.tracks) {
              if (merged.length >= 50) break;
              const tKey = prevTrack.title.toLowerCase().trim();
              if (seenIds.has(prevTrack.id) || (tKey && seenTitles.has(tKey))) {
                continue;
              }
              seenIds.add(prevTrack.id);
              if (tKey) seenTitles.add(tKey);
              merged.push(prevTrack);
            }
            bonusOffer = {
              ...bonusOffer,
              tracks: merged,
              trackCount: merged.length,
            };
          }
        }

        if (!authUserRef.current) {
          throw new Error("Please sign in to your student account.");
        }

        const res = await claimCloudStreakMilestone({
          milestoneId,
          bonusOffer,
          existingPartialAlbumId: existingPartialAlbum?.id ?? null,
        });
        const coinsAwarded = res.coinsAdded;
        let awardedAlbumTitle: string | null = null;
        if (res.collectedAlbum) {
          awardedAlbumTitle = res.collectedAlbum.title;
          const claimedAlbum = res.collectedAlbum;
          setCollectedAlbums((prev) =>
            existingPartialAlbum
              ? prev.map((a) =>
                  a.id === existingPartialAlbum.id ? claimedAlbum : a,
                )
              : [...prev, claimedAlbum],
          );
        }
        setStudentProfile(res.updatedProfile);
        setStudioSettings(res.updatedProfile.settings);
        studioSettingsRef.current = res.updatedProfile.settings;
        saveStudioSettings(res.updatedProfile.settings);

        if (sfxEnabledRef.current) {
          vinylSfx.playRadioChime({ force: true });
        }

        const rewardParts = [`+${coinsAwarded} coins`];
        if (awardedAlbumTitle) {
          rewardParts.push(`added "${awardedAlbumTitle}" to your Shelf`);
        }
        setNotice(`Claimed ${milestone.title}: ${rewardParts.join(" · ")}!`);
        return true;
      } catch (err) {
        setShopError(
          err instanceof Error
            ? err.message
            : "Could not claim milestone reward.",
        );
        return false;
      } finally {
        setClaimingMilestoneId(null);
      }
    },
    [studentProfile],
  );

  const handleLoadSavedStation = useCallback(
    (station: SavedStation) => {
      intendedPlayingRef.current = false;
      clearPlaybackRecoveryTimers();
      cancelSkipFade();
      cancelCommentaryPause();
      cancelPrefetchTimer();
      cancelBrowserSpeech();
      ytMonitorRef.current?.stop();
      activeTrackEngineRef.current = "audio";
      setActiveTrackEngine("audio");
      setActiveYoutubeId(null);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute("src");
      }
      revokeAllObjectUrls();
      clearRecordedMix();
      breakCacheRef.current.clear();
      breakRoundNonceRef.current += 1;
      broadcastSessionSeedRef.current = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      playedTrackHistoryRef.current = [];
      sessionIdRef.current += 1;

      originalTracksRef.current = station.tracks;
      activeShelfAlbumIdRef.current = null;
      setActiveShelfAlbumId(null);
      setTracks(station.tracks);
      tracksRef.current = station.tracks;
      setShowName(station.showName);
      setBanterMode(station.banterMode);
      setHosts(station.hosts);
      hostsRef.current = station.hosts;
      setStudioSettings(station.settings);
      studioSettingsRef.current = station.settings;
      saveStudioSettings(station.settings);
      try {
        window.localStorage.setItem(
          HOSTS_STORAGE_KEY,
          JSON.stringify(station.hosts),
        );
      } catch {
        // Ignore
      }
      setCurrentIndex(0);
      indexRef.current = 0;
      setPhase("idle");
      phaseRef.current = "idle";
      setIsPlaying(false);
      isPlayingRef.current = false;
      setCurrentTime(0);
      setDuration(0);
      setTurns([]);
      setShowCompleted(false);
      setCrateNote(null);
      setNotice(`Loaded playlist "${station.name}".`);
      if (hasPickedStarterPlaylistRef.current) {
        const alreadyInBooth = studioViewRef.current === "booth";
        const hasActiveTimer =
          studyTimerPhaseRef.current === "running" ||
          studyTimerPhaseRef.current === "paused";
        if (!alreadyInBooth && !hasActiveTimer) {
          pendingBoothAutoPlayRef.current = false;
          setIsPreBoothTimerOpen(true);
        } else {
          setStudioView("booth");
        }
      } else {
        setStudioView("arrange");
      }
    },
    [
      cancelBrowserSpeech,
      cancelCommentaryPause,
      cancelPrefetchTimer,
      cancelSkipFade,
      clearPlaybackRecoveryTimers,
      clearRecordedMix,
      revokeAllObjectUrls,
    ],
  );

  const handleCreateSnapshotLink = useCallback(async (): Promise<string> => {
    const portableTracks = sanitizePortableTracks(tracksRef.current);
    const created = await createStationSnapshotSmart({
      showName: effectiveShowName,
      banterMode,
      tracks: portableTracks,
      hosts: hostsRef.current,
      settings: studioSettingsRef.current,
      selectedPressings: selectedPressingsRef.current,
      jCardNote: jCardLinerNoteRef.current,
    });
    if (!created?.id) {
      throw new Error("Could not create snapshot link.");
    }
    const url = `${window.location.origin}${window.location.pathname}?snapshot=${encodeURIComponent(created.id)}`;
    setNotice("Snapshot link created.");
    return url;
  }, [banterMode, effectiveShowName]);

  const handleStartLiveRoom = useCallback(
    async (options?: { isPublic?: boolean; vibeTag?: string }): Promise<string | null> => {
      setIsCreatingRoom(true);
      try {
        const portableTracks = sanitizePortableTracks(tracksRef.current);
        const created = await createLiveRoomSmart({
          showName: effectiveShowName,
          banterMode,
          tracks: portableTracks,
          currentIndex: indexRef.current,
          phase: phaseRef.current,
          isPlaying: isPlayingRef.current,
          currentTime: 0,
          duration: 0,
          turns: turnsRef.current,
          activeTurnIndex: 0,
          hosts: hostsRef.current,
          settings: studioSettingsRef.current,
          selectedPressings: selectedPressingsRef.current,
          isPublic: false,
          vibeTag: options?.vibeTag,
        });
        if (!created) {
          setNotice("Could not start Private Study Room.");
          return null;
        }
        setLiveRoomSession({
          roomId: created.roomId,
          hostKey: created.hostKey,
          isPublic: false,
          vibeTag: options?.vibeTag,
        });
        setLiveListenerCount(Math.max(1, created.state?.listenerCount ?? 1));
        setNotice("Private Study Room started.");
        return created.roomId;
      } catch {
        setNotice("Could not start Live Booth.");
        return null;
      } finally {
        setIsCreatingRoom(false);
      }
    },
    [banterMode, effectiveShowName],
  );

  const handleStopLiveRoom = useCallback(() => {
    const active = liveRoomSessionRef.current;
    try {
      if (active && roomWsRef.current?.readyState === WebSocket.OPEN) {
        roomWsRef.current.send(
          JSON.stringify({
            type: "room:host-end",
            roomId: active.roomId,
            hostKey: active.hostKey,
          }),
        );
      }
      roomWsRef.current?.close();
    } catch {
      // Ignore
    }
    roomWsRef.current = null;
    setLiveRoomSession(null);
    setLiveListenerCount(0);
    setCoopParticipants([]);
    setNotice("Co-Op Study Table ended.");
  }, []);

  const handleLeaveSyncedRoom = useCallback(() => {
    stopAllBoothPlayback();
    try {
      roomWsRef.current?.close();
    } catch {
      // Ignore
    }
    roomWsRef.current = null;
    setTunedRoomId(null);
    setTunedRoomMeta(null);
    setLiveListenerCount(0);
    setCoopParticipants([]);
    setCoopTimer(null);
    setListenerAudioUnlocked(false);
    listenerAudioUnlockedRef.current = false;
    lastSyncedRoomStateRef.current = null;
    if (typeof window !== "undefined") {
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.hash,
      );
    }
    setNotice("Left Co-Op Study Table — playback stopped.");
  }, [stopAllBoothPlayback]);

  const handleRefreshPublicRooms = useCallback(async () => {
    setIsLoadingPublicRooms(true);
    try {
      const rooms = await fetchPublicRoomsSmart();
      setPublicRooms(rooms);
    } finally {
      setIsLoadingPublicRooms(false);
    }
  }, []);

  const handleOpenPublicBooth = useCallback(() => {
    vinylSfx.playSoftSwitch();
    setIsPublicBoothOpen(true);
  }, []);

  const handleJoinPublicBooth = useCallback(
    async (roomId: string) => {
      const cleanCode = roomId.trim().toUpperCase();
      if (!cleanCode) return;
      const previewState = await fetchLiveRoomSmart(cleanCode);
      if (!previewState) {
        setNotice(`Co-Op table "${cleanCode}" was not found.`);
        return;
      }

      setIsPublicBoothOpen(false);
      if (liveRoomSessionRef.current) {
        handleStopLiveRoom();
      }
      cancelBrowserSpeech();
      cancelCommentaryPause();
      audioRef.current?.pause();
      ytMonitorRef.current?.stop();

      setListenerAudioUnlocked(true);
      listenerAudioUnlockedRef.current = true;
      lastSyncedRoomStateRef.current = null;
      setStudioView("booth");

      if (previewState.tracks.length > 0) {
        originalTracksRef.current = previewState.tracks;
        setTracks(previewState.tracks);
        tracksRef.current = previewState.tracks;
      }
      setShowName(previewState.showName);
      setBanterMode(previewState.banterMode);
      setHosts(previewState.hosts);
      hostsRef.current = previewState.hosts;
      setStudioSettings(previewState.settings);
      studioSettingsRef.current = previewState.settings;
      if (previewState.selectedPressings) {
        setSelectedPressings(previewState.selectedPressings);
      }
      const safeIdx = Math.min(
        previewState.currentIndex,
        Math.max(0, previewState.tracks.length - 1),
      );
      setCurrentIndex(safeIdx);
      indexRef.current = safeIdx;
      setTurns(previewState.turns ?? []);
      setLiveListenerCount(Math.max(1, previewState.listenerCount ?? 1));
      setCoopParticipants(previewState.participants ?? []);
      setCoopTimer(previewState.coopTimer ?? null);
      setTunedRoomMeta({
        showName: previewState.showName,
        isPublic: previewState.isPublic,
        isServerManaged: previewState.isServerManaged,
        vibeTag: previewState.vibeTag,
      });

      setTunedRoomId(previewState.roomId);
      tunedRoomIdRef.current = previewState.roomId;
      setNotice(`Joined Co-Op Study Table ${previewState.roomId}.`);
    },
    [cancelBrowserSpeech, cancelCommentaryPause, handleStopLiveRoom],
  );

  const handleShareCurrentStation = useCallback(async () => {
    try {
      const url = await handleCreateSnapshotLink();
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setShareCopied(true);
        window.setTimeout(() => setShareCopied(false), 2400);
        setNotice("Copied station share link to clipboard.");
      } else {
        setNotice(`Share link ready: ${url}`);
      }
    } catch {
      setNotice("Could not create station share link.");
    }
  }, [handleCreateSnapshotLink]);

  const handleShareSavedStation = useCallback(
    async (station: SavedStation) => {
      try {
        const created = await createStationSnapshotSmart({
          showName: station.showName,
          banterMode: station.banterMode,
          tracks: sanitizePortableTracks(station.tracks),
          hosts: station.hosts,
          settings: station.settings,
        });
        if (!created?.id) {
          setNotice("Could not create station share link.");
          return;
        }
        const url = `${window.location.origin}${window.location.pathname}?snapshot=${encodeURIComponent(created.id)}`;
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(url);
        }
        setShareCopied(true);
        setNotice(`Snapshot link for "${station.name}" copied to clipboard.`);
        window.setTimeout(() => setShareCopied(false), 2400);
      } catch {
        setNotice("Could not create station share link.");
      }
    },
    [],
  );

  // Live song search for Pick Music quick input
  useEffect(() => {
    const q = quickSongInput.trim();
    if (studioView !== "input" || q.length < 2) {
      setSearchResults([]);
      setIsSearchingSongs(false);
      setSearchDropdownOpen(false);
      return;
    }

    let cancelled = false;
    setIsSearchingSongs(true);
    const timer = window.setTimeout(() => {
      void searchSongsSmart(q, 5)
        .then((found) => {
          if (cancelled) return;
          setSearchResults(found);
          setSearchDropdownOpen(found.length > 0);
        })
        .catch(() => {
          if (!cancelled) setSearchResults([]);
        })
        .finally(() => {
          if (!cancelled) setIsSearchingSongs(false);
        });
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [quickSongInput, studioView]);

  // Live song search inside Arrange crate
  useEffect(() => {
    const q = arrangeSearchQuery.trim();
    if (studioView !== "arrange" || q.length < 2) {
      setArrangeSearchResults([]);
      setIsSearchingArrange(false);
      return;
    }

    let cancelled = false;
    setIsSearchingArrange(true);
    const timer = window.setTimeout(() => {
      void searchSongsSmart(q, 5)
        .then((found) => {
          if (cancelled) return;
          setArrangeSearchResults(found);
        })
        .catch(() => {
          if (!cancelled) setArrangeSearchResults([]);
        })
        .finally(() => {
          if (!cancelled) setIsSearchingArrange(false);
        });
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [arrangeSearchQuery, studioView]);

  // Live song search inside Booth Request Song card (strictly constrained to user's library)
  useEffect(() => {
    const q = requestQuery.trim();
    if (studioView !== "booth" || q.length < 1) {
      setRequestResults([]);
      return;
    }
    setRequestResults(searchOwnedLibraryTracks(collectedAlbums, q, 8));
  }, [requestQuery, studioView, collectedAlbums]);

  const handleAddSearchResultToText = useCallback((track: Track) => {
    vinylSfx.playSoftSwitch();
    const line = `${track.artist} - ${track.title}`;
    setSongText((prev) => (prev.trim() ? `${prev.trimEnd()}\n${line}` : line));
    setQuickSongInput("");
    setSearchResults([]);
    setSearchDropdownOpen(false);
  }, []);

  const handleAddSearchTrackToArrange = useCallback(
    (track: Track) => {
      vinylSfx.playSoftSwitch();
      const added: Track = {
        ...track,
        id: `added-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      setTracks((prev) => {
        const updated = [...prev, added];
        tracksRef.current = updated;
        return updated;
      });
      originalTracksRef.current = [...originalTracksRef.current, added];
      setArrangeSearchQuery("");
      setArrangeSearchResults([]);
      void resolveYoutubeForTrack(added);
      setNotice(`Added "${added.title}" by ${added.artist} to the crate.`);
    },
    [resolveYoutubeForTrack],
  );

  const handleQueueRequestTrack = useCallback(
    (track: Track) => {
      if (!isTrackOwnedInLibrary(collectedAlbumsRef.current, track)) {
        setNotice("You can only request songs from your library.");
        return;
      }
      vinylSfx.playCrateShuffle();
      const cleanNote = requestNote.trim().slice(0, 140) || "Listener Request";
      const requestedTrack: Track = {
        ...track,
        id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        requestNote: cleanNote,
      };
      const label = `${requestedTrack.title} — ${requestedTrack.artist}`;

      if (tunedRoomIdRef.current) {
        const ws = roomWsRef.current;
        if (!ws || ws.readyState !== WebSocket.OPEN) {
          setNotice("Connecting to live booth — try requesting again in a moment.");
          return;
        }
        ws.send(
          JSON.stringify({
            type: "room:request-song",
            roomId: tunedRoomIdRef.current,
            track: requestedTrack,
          }),
        );
        setLastRequestedLabel(label);
        setRequestQuery("");
        setRequestNote("");
        setRequestResults([]);
        setNotice(`Requested "${requestedTrack.title}" to play next in the booth.`);
        return;
      }

      const insertAt = Math.min(tracksRef.current.length, indexRef.current + 1);
      const nextList = [...tracksRef.current];
      nextList.splice(insertAt, 0, requestedTrack);
      tracksRef.current = nextList;
      setTracks(nextList);

      void resolveYoutubeForTrack(requestedTrack);
      if (phaseRef.current === "playing-track") {
        schedulePrefetchUpcomingBreak(indexRef.current, sessionIdRef.current);
      }

      setLastRequestedLabel(label);
      setRequestQuery("");
      setRequestNote("");
      setRequestResults([]);
      setNotice(
        `Requested next: "${requestedTrack.title}" by ${requestedTrack.artist}.`,
      );
    },
    [requestNote, resolveYoutubeForTrack, schedulePrefetchUpcomingBreak],
  );

  // Sync MediaSession metadata and OS lock-screen / media-key controls
  const mediaHandlersRef = useRef({
    playPause: handleTogglePlayPause,
    seekTo: (seconds: number) => {
      if (isFocusLockedRef.current) return;
      if (phaseRef.current !== "playing-track") return;
      if (activeTrackEngineRef.current === "youtube") {
        ytMonitorRef.current?.seekTo(seconds);
      } else if (audioRef.current) {
        audioRef.current.currentTime = seconds;
      }
      setCurrentTime(seconds);
    },
  });
  mediaHandlersRef.current = {
    playPause: handleTogglePlayPause,
    seekTo: (seconds: number) => {
      if (isFocusLockedRef.current) return;
      if (phaseRef.current !== "playing-track") return;
      if (activeTrackEngineRef.current === "youtube") {
        ytMonitorRef.current?.seekTo(seconds);
      } else if (audioRef.current) {
        audioRef.current.currentTime = seconds;
      }
      setCurrentTime(seconds);
    },
  };

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
      return;
    }
    const ms = navigator.mediaSession;
    try {
      if (currentTrack) {
        const isBreak =
          phase === "loading-break" || phase === "playing-break";
        ms.metadata = new MediaMetadata({
          title: isBreak
            ? `${effectiveShowName} · Host Break`
            : currentTrack.title,
          artist: isBreak
            ? studioSettings.hostFormat === "solo"
              ? hostA.name
              : `${hostA.name} & ${hostB.name}`
            : currentTrack.artist,
          album: currentTrack.album || effectiveShowName,
          artwork: currentTrack.art
            ? [{ src: currentTrack.art, sizes: "512x512", type: "image/jpeg" }]
            : [],
        });
      } else {
        ms.metadata = null;
      }
      ms.playbackState = isPlaying
        ? "playing"
        : phase === "idle"
          ? "none"
          : "paused";
    } catch {
      // Ignore MediaMetadata errors in restricted contexts
    }
  }, [
    currentTrack,
    effectiveShowName,
    hostA.name,
    hostB.name,
    isPlaying,
    phase,
    studioSettings.hostFormat,
  ]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
      return;
    }
    const ms = navigator.mediaSession;
    const safeHandle = (
      action: MediaSessionAction,
      handler: MediaSessionActionHandler | null,
    ) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Ignore unsupported action handlers
      }
    };

    safeHandle("play", () => {
      if (!isPlayingRef.current) {
        void mediaHandlersRef.current.playPause();
      }
    });
    safeHandle("pause", () => {
      if (isPlayingRef.current) {
        void mediaHandlersRef.current.playPause();
      }
    });
    safeHandle("seekto", (details) => {
      if (typeof details.seekTime === "number") {
        mediaHandlersRef.current.seekTo(details.seekTime);
      }
    });

    return () => {
      safeHandle("play", null);
      safeHandle("pause", null);
      safeHandle("seekto", null);
    };
  }, []);

  const getActiveFullscreenElement = (): Element | null => {
    if (typeof document === "undefined") return null;
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
    };
    return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
  };

  const requestMonitorFullscreen = useCallback(async () => {
    const desktopBridge =
      typeof window !== "undefined"
        ? (window as Window & { airroomDesktop?: AirroomDesktopBridge }).airroomDesktop
        : undefined;

    if (desktopBridge?.setFullScreen) {
      try {
        const entered = await desktopBridge.setFullScreen(true);
        enteredDesktopFsRef.current = Boolean(entered);
        setIsNativeFullscreen(Boolean(entered));
        setFullscreenBlockedByFrame(false);
        return;
      } catch {
        enteredDesktopFsRef.current = false;
      }
    }

    if (typeof document !== "undefined" && !getActiveFullscreenElement()) {
      type FullscreenTarget = HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      const tryRequestFs = async (target: FullscreenTarget | null): Promise<boolean> => {
        if (!target) return false;
        if (typeof target.requestFullscreen === "function") {
          try {
            await target.requestFullscreen({ navigationUI: "hide" });
            return Boolean(getActiveFullscreenElement());
          } catch (err) {
            // Retry without options object if browser rejects FullscreenOptions
            if (err instanceof TypeError) {
              try {
                await target.requestFullscreen();
                return Boolean(getActiveFullscreenElement());
              } catch {
                // Ignore permission rejections
              }
            }
          }
        }
        if (typeof target.webkitRequestFullscreen === "function") {
          try {
            await target.webkitRequestFullscreen();
            return Boolean(getActiveFullscreenElement());
          } catch {
            // Ignore permission rejections
          }
        }
        return false;
      };

      const rootEl = document.documentElement as FullscreenTarget | null;
      const enteredRoot = await tryRequestFs(rootEl);
      if (!enteredRoot && !getActiveFullscreenElement()) {
        await tryRequestFs(document.body as FullscreenTarget | null);
      }
    }

    const active = Boolean(getActiveFullscreenElement());
    enteredNativeFsRef.current = active;
    setIsNativeFullscreen(active);
    const inIframe = typeof window !== "undefined" && window.self !== window.top;
    setFullscreenBlockedByFrame(!active && inIframe);
  }, []);

  const scheduleFullscreenPlaybackVerify = useCallback(() => {
    if (fullscreenVerifyTimersRef.current.length > 0) {
      fullscreenVerifyTimersRef.current.forEach((id) =>
        window.clearTimeout(id),
      );
      fullscreenVerifyTimersRef.current = [];
    }

    const verify = () => {
      if (!intendedPlayingRef.current || phaseRef.current === "idle") return;
      const audio = audioRef.current;
      ensureBroadcastAudioBus(audio)?.resume();
      const keepalive = keepaliveAudioRef.current;
      if (keepalive && keepalive.paused) {
        void keepalive.play().catch(() => {});
      }

      if (phaseRef.current === "playing-track") {
        if (activeTrackEngineRef.current === "youtube") {
          const state = ytMonitorRef.current?.getPlayerState() ?? -1;
          // Only nudge when truly paused/cued/unstarted; never interrupt active buffering (3)
          if (state !== 1 && state !== 3) {
            ytMonitorRef.current?.play();
          }
        } else if (audio && audio.paused && !audio.ended) {
          void audio.play().catch(() => {});
        }
      } else if (phaseRef.current === "playing-break") {
        if (
          typeof window !== "undefined" &&
          "speechSynthesis" in window &&
          !speechPausedRef.current &&
          window.speechSynthesis.paused
        ) {
          try {
            window.speechSynthesis.resume();
          } catch {
            // Ignore
          }
        }
        if (audio && audio.src && audio.paused && !audio.ended) {
          void audio.play().catch(() => {});
        }
      }
    };

    fullscreenVerifyTimersRef.current = [
      window.setTimeout(verify, 180),
      window.setTimeout(verify, 750),
      window.setTimeout(verify, 1350),
    ];
  }, []);

  const enterFullscreenShowcase = useCallback(async () => {
    const fsPromise = requestMonitorFullscreen();
    setIsFullscreenShowcase(true);
    await fsPromise;
    scheduleFullscreenPlaybackVerify();
  }, [requestMonitorFullscreen, scheduleFullscreenPlaybackVerify]);

  const exitFullscreenShowcase = useCallback(async () => {
    setIsFullscreenShowcase(false);
    setIsNativeFullscreen(false);
    setFullscreenBlockedByFrame(false);
    enteredNativeFsRef.current = false;

    const desktopBridge =
      typeof window !== "undefined"
        ? (window as Window & { airroomDesktop?: AirroomDesktopBridge }).airroomDesktop
        : undefined;
    if (desktopBridge?.setFullScreen && enteredDesktopFsRef.current) {
      enteredDesktopFsRef.current = false;
      try {
        await desktopBridge.setFullScreen(false);
      } catch {
        // Ignore desktop fullscreen exit errors
      }
    }

    if (typeof document !== "undefined" && getActiveFullscreenElement()) {
      const doc = document as Document & {
        webkitExitFullscreen?: () => Promise<void> | void;
      };
      try {
        if (typeof doc.exitFullscreen === "function") {
          await doc.exitFullscreen();
        } else if (typeof doc.webkitExitFullscreen === "function") {
          await doc.webkitExitFullscreen();
        }
      } catch {
        // Ignore fullscreen exit errors
      }
    }
    scheduleFullscreenPlaybackVerify();
  }, [scheduleFullscreenPlaybackVerify]);

  const toggleFullscreenShowcase = useCallback(async () => {
    if (isFullscreenShowcase) {
      vinylSfx.playSoftSwitch();
      await exitFullscreenShowcase();
    } else {
      const enterPromise = enterFullscreenShowcase();
      vinylSfx.playSoftSwitch();
      await enterPromise;
    }
  }, [enterFullscreenShowcase, exitFullscreenShowcase, isFullscreenShowcase]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onFsChange = () => {
      const active = Boolean(getActiveFullscreenElement());
      setIsNativeFullscreen(active);
      if (active) {
        enteredNativeFsRef.current = true;
        setFullscreenBlockedByFrame(false);
      } else if (enteredNativeFsRef.current) {
        enteredNativeFsRef.current = false;
        setIsFullscreenShowcase(false);
      }
      scheduleFullscreenPlaybackVerify();
    };
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("webkitfullscreenchange", onFsChange);
    };
  }, [scheduleFullscreenPlaybackVerify]);

  // Global booth keyboard shortcuts (Space, M mute, L loop, F fullscreen)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (
        isHostModalOpen ||
        isCustomizerOpen ||
        isStationsModalOpen ||
        isPressingPickerOpen ||
        isJCardOpen
      ) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const tag = target?.tagName ?? "";
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target?.isContentEditable
      ) {
        return;
      }

      if (!authUserRef.current) return;

      if (event.code === "Escape" && isBoothExtrasOpen && !isFullscreenShowcase) {
        event.preventDefault();
        setIsBoothExtrasOpen(false);
        return;
      }

      if (event.code === "Escape" && isFullscreenShowcase) {
        event.preventDefault();
        void exitFullscreenShowcase();
        return;
      }

      if (studioView !== "booth" && studioView !== "arrange") return;

      if (event.code === "Space") {
        if (event.repeat) return;
        event.preventDefault();
        if (studioView === "booth") {
          void handleTogglePlayPause();
        } else if (studioView === "arrange" && tracksRef.current.length > 0) {
          void handleLaunchRadioFromCrate();
        }
        return;
      }

      if (studioView !== "booth") return;

      if (event.code === "KeyM") {
        event.preventDefault();
        toggleMute();
      } else if (event.code === "KeyL") {
        event.preventDefault();
        toggleLoop();
      } else if (event.code === "KeyF") {
        event.preventDefault();
        void toggleFullscreenShowcase();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    exitFullscreenShowcase,
    handleLaunchRadioFromCrate,
    handleTogglePlayPause,
    isBoothExtrasOpen,
    isCustomizerOpen,
    isFullscreenShowcase,
    isHostModalOpen,
    isStationsModalOpen,
    isPressingPickerOpen,
    isJCardOpen,
    studioView,
    toggleFullscreenShowcase,
    toggleLoop,
    toggleMute,
  ]);

  const statusLine = useMemo(() => {
    const isSolo = studioSettings.hostFormat === "solo";
    const hostIntroSubject = isSolo
      ? `${hostA.name} is`
      : `${hostA.name} and ${hostB.name} are`;
    if (phase === "loading-break") {
      if (breakKind === "intro") {
        if (pauseStage === "pre") {
          return `Show Intro · Tuning into ${effectiveShowName}…`;
        }
        if (pauseStage === "post") {
          return "Dropping the opening needle…";
        }
        return `${hostIntroSubject} opening the show…`;
      }
      if (breakKind === "outro") {
        if (pauseStage === "pre") {
          return "Show Outro · Cueing the sign-off mics…";
        }
        if (pauseStage === "post") {
          return `Signing off ${effectiveShowName}…`;
        }
        return `${hostIntroSubject} wrapping up the show…`;
      }
      if (breakKind === "station-id") {
        return `Station ID · Checking clock & conditions…`;
      }
      if (pauseStage === "pre") {
        return "Cueing the studio mics…";
      }
      if (pauseStage === "post") {
        return "Dropping the needle next…";
      }
      return isSolo
        ? `${hostA.name} is getting notes together…`
        : "The hosts are getting their notes together…";
    }
    if (phase === "playing-break") {
      if (activeCallIn) {
        return `Caller On Air · ${activeCallIn.callerName}`;
      }
      const label = isSolo ? `${hostA.name} on mic` : "Hosts talking";
      if (breakKind === "intro") return `${label} · Show Intro`;
      if (breakKind === "outro") return `${label} · Show Outro`;
      if (breakKind === "station-id") return `${label} · Station ID`;
      return label;
    }
    if (phase === "playing-track") {
      const base = currentTrack?.isLocalFile
        ? "Playing your file"
        : activeTrackEngine === "youtube"
          ? "Playing full song via YouTube"
          : "Playing 30-second preview";
      if (fadeStage === "in") return `${base} · Fading in`;
      if (fadeStage === "out") return `${base} · Fading out`;
      return base;
    }
    return "Needle resting";
  }, [
    phase,
    breakKind,
    pauseStage,
    currentTrack,
    activeTrackEngine,
    fadeStage,
    hostA.name,
    hostB.name,
    studioSettings.hostFormat,
    effectiveShowName,
    activeCallIn,
  ]);

  const effectivePalette = useMemo(
    () =>
      resolveStudioPalette(
        albumPalette,
        studioSettings.themePreset,
        studioSettings.customAccent,
      ),
    [albumPalette, studioSettings.themePreset, studioSettings.customAccent],
  );

  const glowColor =
    activeHostSlot === "A"
      ? "rgba(255, 182, 120, 0.65)"
      : activeHostSlot === "B"
        ? "rgba(130, 240, 200, 0.65)"
        : isRecordSpinning || studioView === "booth"
          ? effectivePalette.glow
          : DEFAULT_AMBIENT_PALETTE.glow;

  const subtitleParts = useMemo(() => {
    if (!currentTrack) return "";
    const parts: string[] = [currentTrack.artist];
    if (currentTrack.album) {
      const albumWithYear = currentTrack.year
        ? `${currentTrack.album} (${currentTrack.year})`
        : currentTrack.album;
      parts.push(albumWithYear);
    } else if (currentTrack.year) {
      parts.push(`(${currentTrack.year})`);
    }
    return parts.join(" · ");
  }, [currentTrack]);

  const progressPercent =
    duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  const hasArt = Boolean(currentTrack?.art && !failedArtIds[currentTrack.id]);

  // Extract real ambient colors directly from the current playing song's album cover
  useEffect(() => {
    let cancelled = false;

    if (studioView !== "booth" || !currentTrack?.art || failedArtIds[currentTrack.id]) {
      setAlbumPalette(DEFAULT_AMBIENT_PALETTE);
      return;
    }

    void extractAlbumPalette(currentTrack.art).then((nextPalette) => {
      if (!cancelled) {
        setAlbumPalette(nextPalette);
      }
    });

    // Warm the next track's palette in background for instant transitions
    const nextArt = boothTracks[currentIndex + 1]?.art;
    if (nextArt) {
      void extractAlbumPalette(nextArt);
    }

    return () => {
      cancelled = true;
    };
  }, [studioView, currentTrack?.id, currentTrack?.art, failedArtIds, boothTracks, currentIndex]);

  // Two-wave album-keyed Discogs / Vaults / MusicBrainz / Web Search pressing lookup + next-track prefetch
  useEffect(() => {
    if (studioView !== "booth" || !currentTrack) return;

    const getAlbumKey = (t: Track) =>
      `${t.artist.trim().toLowerCase()}|${(t.album || t.title).trim().toLowerCase()}`;

    const isUsefulDiscInfo = (raw: unknown): raw is DiscArtInfo => {
      if (!raw || typeof raw !== "object") return false;
      const info = raw as DiscArtInfo;
      return Boolean(
        info.source ||
          info.discArtUrl ||
          info.vinylColorHex ||
          info.pressingType ||
          (Array.isArray(info.variants) && info.variants.length > 0),
      );
    };

    const mergeDiscInfoWaves = (
      fastInfo: DiscArtInfo | null,
      deepInfo: DiscArtInfo,
    ): DiscArtInfo => {
      if (!fastInfo) return deepInfo;
      const combinedVariants = [
        ...(Array.isArray(fastInfo.variants) ? fastInfo.variants : []),
        ...(Array.isArray(deepInfo.variants) ? deepInfo.variants : []),
      ];
      return {
        ...deepInfo,
        discArtUrl: deepInfo.discArtUrl ?? fastInfo.discArtUrl ?? null,
        pressingPhotoUrl:
          deepInfo.pressingPhotoUrl ?? fastInfo.pressingPhotoUrl ?? null,
        vinylColorHex: deepInfo.vinylColorHex ?? fastInfo.vinylColorHex ?? null,
        vinylSecondaryHex:
          deepInfo.vinylSecondaryHex ?? fastInfo.vinylSecondaryHex ?? null,
        vinylColorLabel:
          deepInfo.vinylColorLabel ?? fastInfo.vinylColorLabel ?? null,
        pressingType: deepInfo.pressingType ?? fastInfo.pressingType ?? null,
        pressingFormat:
          deepInfo.pressingFormat ?? fastInfo.pressingFormat ?? null,
        source: deepInfo.source ?? fastInfo.source ?? null,
        variants: combinedVariants.length > 0 ? combinedVariants : undefined,
      };
    };

    const applyAlbumInfoToTracks = (albumKey: string, info: DiscArtInfo) => {
      const matchingIds = tracksRef.current
        .filter((t) => getAlbumKey(t) === albumKey)
        .map((t) => t.id);
      setDiscInfoByTrackId((prev) => {
        const next = { ...prev };
        for (const id of matchingIds) {
          next[id] = info;
        }
        return next;
      });
    };

    const trackId = currentTrack.id;
    const albumKey = getAlbumKey(currentTrack);
    const cachedAlbum = discInfoByAlbumKeyRef.current.get(albumKey);
    const isFreshFull = Boolean(
      cachedAlbum?.isFull && Date.now() - cachedAlbum.fetchedAt < 15 * 60_000,
    );

    if (cachedAlbum?.info && !discInfoByTrackIdRef.current[trackId]) {
      applyAlbumInfoToTracks(albumKey, cachedAlbum.info);
    }

    const prefetchNextTrackAlbum = () => {
      const nextTrack = tracksRef.current[currentIndex + 1];
      if (!nextTrack) return;
      const nextAlbumKey = getAlbumKey(nextTrack);
      if (nextAlbumKey === albumKey) return;
      const nextCached = discInfoByAlbumKeyRef.current.get(nextAlbumKey);
      if (
        nextCached?.isFull &&
        Date.now() - nextCached.fetchedAt < 15 * 60_000
      ) {
        if (!discInfoByTrackIdRef.current[nextTrack.id]) {
          applyAlbumInfoToTracks(nextAlbumKey, nextCached.info);
        }
        return;
      }
      const nextLastAttempt = attemptedDiscArtRef.current.get(nextAlbumKey) ?? 0;
      if (Date.now() - nextLastAttempt < 45_000) return;
      attemptedDiscArtRef.current.set(nextAlbumKey, Date.now());
      void lookupDiscArtSmart({
        artist: nextTrack.artist,
        title: nextTrack.title,
        album: nextTrack.album || "",
        fast: false,
      })
        .then((raw) => {
          if (isUsefulDiscInfo(raw)) {
            discInfoByAlbumKeyRef.current.set(nextAlbumKey, {
              info: raw,
              isFull: true,
              fetchedAt: Date.now(),
            });
            applyAlbumInfoToTracks(nextAlbumKey, raw);
          }
        })
        .catch(() => {});
    };

    if (isFreshFull) {
      setIsLoadingDiscArtTrackId((prev) => (prev === trackId ? null : prev));
      const warmTimer = window.setTimeout(prefetchNextTrackAlbum, 350);
      return () => {
        window.clearTimeout(warmTimer);
      };
    }

    const lastAttemptAt = attemptedDiscArtRef.current.get(albumKey) ?? 0;
    if (Date.now() - lastAttemptAt < 45_000) {
      return;
    }
    attemptedDiscArtRef.current.set(albumKey, Date.now());

    let cancelled = false;
    let completedFull = false;
    setIsLoadingDiscArtTrackId(trackId);

    void (async () => {
      try {
        let fastInfo: DiscArtInfo | null = cachedAlbum?.info ?? null;
        if (!fastInfo) {
          const fastRaw = await lookupDiscArtSmart({
            artist: currentTrack.artist,
            title: currentTrack.title,
            album: currentTrack.album || "",
            fast: true,
          });
          if (cancelled) return;
          if (isUsefulDiscInfo(fastRaw)) {
            fastInfo = fastRaw;
            discInfoByAlbumKeyRef.current.set(albumKey, {
              info: fastRaw,
              isFull: false,
              fetchedAt: Date.now(),
            });
            applyAlbumInfoToTracks(albumKey, fastRaw);
          }
        }

        // Always stream deep Wave 2 (Discogs Master Versions, Vaults, MusicBrainz, Web Search)
        // so every verified non-picture-disc pressing edition appears in the booth.
        const deepRaw = await lookupDiscArtSmart({
          artist: currentTrack.artist,
          title: currentTrack.title,
          album: currentTrack.album || "",
          fast: false,
        });
        if (!cancelled) {
          if (isUsefulDiscInfo(deepRaw)) {
            const merged = mergeDiscInfoWaves(fastInfo, deepRaw);
            discInfoByAlbumKeyRef.current.set(albumKey, {
              info: merged,
              isFull: true,
              fetchedAt: Date.now(),
            });
            applyAlbumInfoToTracks(albumKey, merged);
          } else if (fastInfo) {
            discInfoByAlbumKeyRef.current.set(albumKey, {
              info: fastInfo,
              isFull: true,
              fetchedAt: Date.now(),
            });
          }
          completedFull = true;
          prefetchNextTrackAlbum();
        }
      } catch {
        // Keep Classic Black 180g / Wave 1 fallback
      } finally {
        if (cancelled && !completedFull) {
          attemptedDiscArtRef.current.delete(albumKey);
        }
        if (!cancelled) {
          setIsLoadingDiscArtTrackId((prev) => (prev === trackId ? null : prev));
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    studioView,
    currentIndex,
    currentTrack?.id,
    currentTrack?.artist,
    currentTrack?.title,
    currentTrack?.album,
  ]);

  // Sync resolved studio / album theme tokens onto CSS custom properties & data-ambient attribute
  useEffect(() => {
    const applyTokens = (rootEl: HTMLElement) => {
      rootEl.dataset.ambient = effectivePalette.isDarkAmbient ? "dark" : "light";
      const root = rootEl.style;
      root.setProperty("--ps-canvas", effectivePalette.canvas);
      root.setProperty("--ps-cloud-1", effectivePalette.cloud1);
      root.setProperty("--ps-cloud-2", effectivePalette.cloud2);
      root.setProperty("--ps-cloud-3", effectivePalette.cloud3);
      root.setProperty("--ps-ink", effectivePalette.ink);
      root.setProperty("--ps-muted", effectivePalette.muted);
      root.setProperty("--ps-accent", effectivePalette.accent);
      root.setProperty("--ps-accent-hover", effectivePalette.accentHover);
      root.setProperty("--ps-accent-border", effectivePalette.accentBorder);
      root.setProperty("--ps-accent-ink", effectivePalette.accentInk);
      root.setProperty("--ps-accent-2", effectivePalette.accent2);
      root.setProperty("--ps-accent-2-border", effectivePalette.accent2Border);
      root.setProperty("--ps-accent-2-ink", effectivePalette.accent2Ink);
      root.setProperty("--ps-border", effectivePalette.border);
      root.setProperty("--ps-glow", effectivePalette.glow);
      root.setProperty("--ps-shadow", effectivePalette.shadow);
      root.setProperty("--ps-progress-from", effectivePalette.progressFrom);
      root.setProperty("--ps-progress-via", effectivePalette.progressVia);
      root.setProperty("--ps-progress-to", effectivePalette.progressTo);
    };

    applyTokens(document.documentElement);
    if (pipWindowRef.current && !pipWindowRef.current.closed) {
      applyTokens(pipWindowRef.current.document.documentElement);
    }
  }, [effectivePalette]);

  const resolvedDiscInfoByTrackId = useMemo(() => {
    const out: Record<string, DiscArtInfo> = {};
    for (const track of boothTracks) {
      const raw = discInfoByTrackId[track.id];
      const access = resolveTrackPressingAccess(
        track,
        collectedAlbums,
        raw as DiscArtMetadata | undefined,
        activeShelfAlbumId,
      );
      const baseEffective = access.effectiveDiscInfo;
      const unlockedSet = new Set<VinylPressingTier>(access.unlockedTiers);

      const selected = selectedPressings[track.id];
      const matchingTierVariant = selected
        ? access.fiveTierData.all.find(
            (v) =>
              unlockedSet.has(classifyPressingTier(v)) &&
              (v.id === selected.id ||
                (v.label.toLowerCase() === selected.label.toLowerCase() &&
                  v.primaryHex.toLowerCase() === selected.primaryHex.toLowerCase() &&
                  (v.patternType ?? null) === (selected.patternType ?? null) &&
                  (v.pictureDiscUrl ?? null) === (selected.pictureDiscUrl ?? null))),
          )
        : undefined;

      if (matchingTierVariant) {
        out[track.id] = {
          discArtUrl:
            matchingTierVariant.artUrl ?? baseEffective?.discArtUrl ?? null,
          pressingPhotoUrl:
            matchingTierVariant.pressingPhotoUrl ??
            baseEffective?.pressingPhotoUrl ??
            null,
          pictureDiscUrl: matchingTierVariant.pictureDiscUrl ?? null,
          vinylColorHex: matchingTierVariant.primaryHex,
          vinylSecondaryHex: matchingTierVariant.secondaryHex,
          colors: matchingTierVariant.colors ?? null,
          patternType: matchingTierVariant.patternType ?? null,
          finish: matchingTierVariant.finish ?? null,
          splatterColors: matchingTierVariant.splatterColors ?? null,
          splatterStyle: matchingTierVariant.splatterStyle ?? null,
          isTranslucent: matchingTierVariant.isTranslucent,
          vinylColorLabel: matchingTierVariant.label,
          pressingType: matchingTierVariant.pressingType,
          pressingFormat: matchingTierVariant.format,
          source: baseEffective?.source ?? "discogs",
          variants: baseEffective?.variants,
        };
      } else if (baseEffective) {
        out[track.id] = {
          ...baseEffective,
          variants: baseEffective.variants,
        };
      }
    }
    return out;
  }, [
    boothTracks,
    discInfoByTrackId,
    collectedAlbums,
    selectedPressings,
    activeShelfAlbumId,
  ]);

  const currentTrackPressingAccess = useMemo(
    () =>
      resolveTrackPressingAccess(
        currentTrack,
        collectedAlbums,
        currentTrack
          ? ((discInfoByTrackId[currentTrack.id] as DiscArtMetadata | undefined) ?? null)
          : null,
        activeShelfAlbumId,
      ),
    [currentTrack, collectedAlbums, discInfoByTrackId, activeShelfAlbumId],
  );

  // Strictly play the track's actual best available unlocked Discogs pressing in priority order
  const effectiveVinylColorMode = "auto";

  const currentDiscInfo = currentTrack
    ? resolvedDiscInfoByTrackId[currentTrack.id] ?? null
    : null;

  const currentCassetteSide = getCassetteSideForIndex(currentIndex, tracks);

  const pendingCallInByTrackId = useMemo(() => {
    const map = new Map<string, CallInNote>();
    for (const note of callInQueue) {
      if (!note.aired && note.targetTrackId !== "NEXT") {
        map.set(note.targetTrackId, note);
      }
    }
    return map;
  }, [callInQueue]);

  const nextQueuedCallIn = useMemo(
    () => callInQueue.find((n) => !n.aired && n.targetTrackId === "NEXT") ?? null,
    [callInQueue],
  );

  const playingNextTracks = useMemo(() => {
    if (boothTracks.length <= 1 || currentIndex < 0) return [];
    const forward = boothTracks.slice(currentIndex + 1).map((track, offset) => ({
      track,
      index: currentIndex + 1 + offset,
      wrapped: false,
    }));
    if (loopEnabled && currentIndex > 0) {
      const wrapped = boothTracks.slice(0, currentIndex).map((track, idx) => ({
        track,
        index: idx,
        wrapped: true,
      }));
      return [...forward, ...wrapped];
    }
    return forward;
  }, [boothTracks, currentIndex, loopEnabled]);

  const miniPlayerState: MiniBroadcastState = useMemo(() => {
    const activeCaption =
      phase === "playing-break" && activeTurnIndex >= 0
        ? getActiveSingleLineCaption(
            turns,
            activeTurnIndex,
            currentTime,
            duration,
            36,
          )
        : null;
    const liveLine = activeCaption?.text ?? null;
    const statusText = isFetchingAutoDj
      ? "Auto-DJ is picking songs from your library…"
      : notice ?? statusLine;
    const rewardPreview =
      calculateStudyCoins(studyMinutes) +
      calculateCoopBonusCoins(studyMinutes, coopPeerCount);

    return {
      stationName: effectiveShowName,
      stationFrequency: studioSettings.stationFrequency || "98.4 FM",
      deckMode: studioSettings.deckMode,
      vinylColorMode: effectiveVinylColorMode,
      themePreset: studioSettings.themePreset,
      discArtUrl: currentDiscInfo?.discArtUrl ?? null,
      pictureDiscUrl: currentDiscInfo?.pictureDiscUrl ?? null,
      vinylColorHex: currentDiscInfo?.vinylColorHex ?? null,
      vinylSecondaryHex: currentDiscInfo?.vinylSecondaryHex ?? null,
      colors: currentDiscInfo?.colors ?? null,
      patternType: currentDiscInfo?.patternType ?? null,
      finish: currentDiscInfo?.finish ?? null,
      splatterColors: currentDiscInfo?.splatterColors ?? null,
      splatterStyle: currentDiscInfo?.splatterStyle ?? null,
      isTranslucent: currentDiscInfo?.isTranslucent,
      pressingType: currentDiscInfo?.pressingType ?? null,
      trackTitle: currentTrack?.title ?? effectiveShowName,
      trackArtist: currentTrack?.artist ?? "Ready on deck",
      trackAlbum: currentTrack?.album ?? "",
      trackYear: currentTrack?.year ?? "",
      trackArt: hasArt && currentTrack?.art ? currentTrack.art : null,
      trackIndex: currentIndex,
      totalTracks: tracks.length,
      phase,
      isPlaying,
      isRecordSpinning,
      currentTime,
      duration,
      activeHostSlot,
      activeHostName,
      liveLine,
      statusText,
      isOnAir: isOnAir || (phase === "playing-track" && isPlaying),
      studyTimer: {
        phase: studyTimerPhase,
        selectedMinutes: studyMinutes,
        remainingSeconds: studyRemainingSec,
        rewardPreview,
        lastEarnedCoins,
        courseTitle: activeCourse?.title ?? null,
        isSyncedToHost: Boolean(tunedRoomId && coopTimer),
      },
      palette: {
        canvas: effectivePalette.canvas,
        cloud1: effectivePalette.cloud1,
        cloud2: effectivePalette.cloud2,
        cloud3: effectivePalette.cloud3,
        ink: effectivePalette.ink,
        muted: effectivePalette.muted,
        accent: effectivePalette.accent,
        accentInk: effectivePalette.accentInk,
        accent2: effectivePalette.accent2,
        border: effectivePalette.border,
        glow: effectivePalette.glow,
        progressFrom: effectivePalette.progressFrom,
        progressTo: effectivePalette.progressTo,
        isDarkAmbient: effectivePalette.isDarkAmbient,
      },
    };
  }, [
    effectiveShowName,
    studioSettings.stationFrequency,
    studioSettings.deckMode,
    studioSettings.themePreset,
    effectiveVinylColorMode,
    currentDiscInfo?.discArtUrl,
    currentDiscInfo?.pictureDiscUrl,
    currentDiscInfo?.vinylColorHex,
    currentDiscInfo?.vinylSecondaryHex,
    currentDiscInfo?.colors,
    currentDiscInfo?.patternType,
    currentDiscInfo?.finish,
    currentDiscInfo?.splatterColors,
    currentDiscInfo?.splatterStyle,
    currentDiscInfo?.isTranslucent,
    currentDiscInfo?.pressingType,
    currentTrack,
    hasArt,
    currentIndex,
    tracks.length,
    phase,
    isPlaying,
    isRecordSpinning,
    currentTime,
    duration,
    activeHostSlot,
    activeHostName,
    activeTurnIndex,
    turns,
    isFetchingAutoDj,
    notice,
    statusLine,
    isOnAir,
    studyTimerPhase,
    studyMinutes,
    studyRemainingSec,
    lastEarnedCoins,
    activeCourse?.title,
    tunedRoomId,
    coopTimer,
    coopPeerCount,
    effectivePalette,
  ]);

  const closeDetachedPlayer = useCallback((focusMain = false) => {
    const pipWin = pipWindowRef.current;
    pipWindowRef.current = null;
    if (pipWin && !pipWin.closed) {
      try {
        pipWin.close();
      } catch {
        // Ignore close error
      }
    }
    setPipContainer(null);

    const bridge = (
      window as Window & { airroomDesktop?: AirroomDesktopBridge }
    ).airroomDesktop?.miniPlayer;
    if (bridge) {
      void bridge.close(focusMain);
    } else if (focusMain) {
      try {
        window.focus();
      } catch {
        // Ignore
      }
    }
    setDetachMode("none");
  }, []);

  const handleMiniAction = useCallback(
    (action: MiniBroadcastAction) => {
      if (action === "toggle-play") {
        void handleTogglePlayPause();
        return;
      }
      if (action === "cycle-deck") {
        if (isFocusLockedRef.current) return;
        const order: PlayerDeckMode[] = ["vinyl", "cassette", "cd"];
        const currentIdx = order.indexOf(studioSettingsRef.current.deckMode);
        const nextMode = order[(currentIdx + 1) % order.length];
        handleChangeDeckMode(nextMode);
        return;
      }
      if (action === "timer-start") {
        handleStartStudyTimer();
        return;
      }
      if (action === "timer-pause") {
        handlePauseStudyTimer();
        return;
      }
      if (action === "timer-resume") {
        handleResumeStudyTimer();
        return;
      }
      if (action === "timer-reset") {
        handleResetCompletedTimer();
        return;
      }
      if (action === "timer-abandon") {
        handleAbandonStudyTimer();
        return;
      }
      if (action === "timer-cycle-preset") {
        if (studyTimerPhaseRef.current !== "idle" || isFocusLockedRef.current) return;
        const presetMins = STUDY_TIMER_PRESETS.map((p) => p.minutes);
        const idx = presetMins.indexOf(studyMinutes);
        const nextMins =
          idx >= 0 ? presetMins[(idx + 1) % presetMins.length] : STUDY_TIMER_PRESETS[1].minutes;
        handleSelectStudyMinutes(nextMins);
        return;
      }
      if (action === "dock") {
        closeDetachedPlayer(true);
        return;
      }
      if (action === "close") {
        closeDetachedPlayer(false);
      }
    },
    [
      closeDetachedPlayer,
      handleAbandonStudyTimer,
      handleChangeDeckMode,
      handlePauseStudyTimer,
      handleResetCompletedTimer,
      handleResumeStudyTimer,
      handleSelectStudyMinutes,
      handleStartStudyTimer,
      handleTogglePlayPause,
      studyMinutes,
    ],
  );

  const miniActionHandlerRef = useRef(handleMiniAction);
  miniActionHandlerRef.current = handleMiniAction;

  const handleToggleDetach = useCallback(async () => {
    vinylSfx.playSoftSwitch();
    if (detachMode !== "none") {
      closeDetachedPlayer(true);
      return;
    }

    const desktopMini = (
      window as Window & { airroomDesktop?: AirroomDesktopBridge }
    ).airroomDesktop?.miniPlayer;

    if (desktopMini) {
      desktopMini.sendState(miniPlayerState);
      const opened = await desktopMini.open();
      if (opened) {
        lastMiniIpcSentAtRef.current = Date.now();
        setDetachMode("desktop");
        return;
      }
    }

    const docPip = (
      window as unknown as {
        documentPictureInPicture?: {
          requestWindow?: (opts: {
            width: number;
            height: number;
          }) => Promise<Window>;
        };
      }
    ).documentPictureInPicture;

    if (docPip?.requestWindow) {
      try {
        const pipWin = await docPip.requestWindow({
          width: 316,
          height: 122,
        });
        pipWin.document.title = `${effectiveShowName} · AIRROOM`;
        pipWin.document.body.style.margin = "0";
        pipWin.document.body.style.overflow = "hidden";

        // Copy stylesheets into the Picture-in-Picture document
        for (const styleSheet of Array.from(document.styleSheets)) {
          try {
            const cssText = Array.from(styleSheet.cssRules)
              .map((rule) => rule.cssText)
              .join("\n");
            const styleEl = pipWin.document.createElement("style");
            styleEl.textContent = cssText;
            pipWin.document.head.appendChild(styleEl);
          } catch {
            if (styleSheet.href) {
              const linkEl = pipWin.document.createElement("link");
              linkEl.rel = "stylesheet";
              linkEl.href = styleSheet.href;
              pipWin.document.head.appendChild(linkEl);
            }
          }
        }

        const pipRootEl = pipWin.document.documentElement;
        pipRootEl.dataset.ambient = effectivePalette.isDarkAmbient
          ? "dark"
          : "light";
        const rootStyle = pipRootEl.style;
        rootStyle.setProperty("--ps-canvas", effectivePalette.canvas);
        rootStyle.setProperty("--ps-cloud-1", effectivePalette.cloud1);
        rootStyle.setProperty("--ps-cloud-2", effectivePalette.cloud2);
        rootStyle.setProperty("--ps-cloud-3", effectivePalette.cloud3);
        rootStyle.setProperty("--ps-ink", effectivePalette.ink);
        rootStyle.setProperty("--ps-muted", effectivePalette.muted);
        rootStyle.setProperty("--ps-accent", effectivePalette.accent);
        rootStyle.setProperty("--ps-accent-ink", effectivePalette.accentInk);
        rootStyle.setProperty("--ps-accent-2", effectivePalette.accent2);
        rootStyle.setProperty("--ps-border", effectivePalette.border);
        rootStyle.setProperty("--ps-glow", effectivePalette.glow);
        rootStyle.setProperty(
          "--ps-progress-from",
          effectivePalette.progressFrom,
        );
        rootStyle.setProperty("--ps-progress-to", effectivePalette.progressTo);

        pipWin.addEventListener("pagehide", () => {
          pipWindowRef.current = null;
          setPipContainer(null);
          setDetachMode("none");
        });

        pipWindowRef.current = pipWin;
        setPipContainer(pipWin.document.body);
        setDetachMode("pip");
        return;
      } catch {
        // Fall through to floating in-app mini deck if PiP is blocked (e.g. iframe)
      }
    }

    setDetachMode("floating");
    setNotice(
      "Opened draggable mini deck (your browser blocked an external pop-out window here).",
    );
  }, [
    closeDetachedPlayer,
    detachMode,
    effectivePalette,
    effectiveShowName,
    miniPlayerState,
  ]);

  // Listen to actions & close events coming back from the detached Electron mini window
  useEffect(() => {
    const desktopMini = (
      window as Window & { airroomDesktop?: AirroomDesktopBridge }
    ).airroomDesktop?.miniPlayer;
    if (!desktopMini) return;

    const offAction = desktopMini.onAction((action) => {
      miniActionHandlerRef.current(action);
    });
    const offClosed = desktopMini.onClosed(() => {
      setDetachMode((prev) => (prev === "desktop" ? "none" : prev));
    });

    return () => {
      offAction();
      offClosed();
    };
  }, []);

  // Push live state snapshots to the detached Electron mini window (throttled for progress ticks)
  useEffect(() => {
    if (detachMode !== "desktop") return;
    const desktopMini = (
      window as Window & { airroomDesktop?: AirroomDesktopBridge }
    ).airroomDesktop?.miniPlayer;
    if (!desktopMini) return;

    const signature = [
      miniPlayerState.deckMode,
      miniPlayerState.trackTitle,
      miniPlayerState.trackArtist,
      miniPlayerState.phase,
      miniPlayerState.isPlaying,
      miniPlayerState.isRecordSpinning,
      miniPlayerState.activeHostName ?? "",
      miniPlayerState.liveLine ?? "",
      miniPlayerState.statusText,
      miniPlayerState.themePreset ?? "",
      miniPlayerState.palette.canvas,
      miniPlayerState.palette.cloud1 ?? "",
      miniPlayerState.palette.isDarkAmbient ? "1" : "0",
      miniPlayerState.palette.accent,
      miniPlayerState.vinylColorHex ?? "",
      miniPlayerState.vinylSecondaryHex ?? "",
      miniPlayerState.patternType ?? "",
      miniPlayerState.finish ?? "",
      miniPlayerState.pictureDiscUrl ?? "",
      miniPlayerState.pressingType ?? "",
      (miniPlayerState.splatterColors ?? []).join(","),
      miniPlayerState.splatterStyle ?? "",
      miniPlayerState.isTranslucent ? "1" : "0",
      miniPlayerState.trackArt ?? "",
      miniPlayerState.studyTimer?.phase ?? "",
      String(miniPlayerState.studyTimer?.selectedMinutes ?? 0),
      String(miniPlayerState.studyTimer?.remainingSeconds ?? 0),
      String(miniPlayerState.studyTimer?.rewardPreview ?? 0),
      String(miniPlayerState.studyTimer?.lastEarnedCoins ?? 0),
      miniPlayerState.studyTimer?.courseTitle ?? "",
      miniPlayerState.studyTimer?.isSyncedToHost ? "1" : "0",
    ].join("|");

    const now = Date.now();
    const signatureChanged = signature !== lastMiniSignatureRef.current;
    const elapsed = now - lastMiniIpcSentAtRef.current;

    if (signatureChanged || elapsed >= 300) {
      lastMiniSignatureRef.current = signature;
      lastMiniIpcSentAtRef.current = now;
      desktopMini.sendState(miniPlayerState);
      return;
    }

    const timer = window.setTimeout(() => {
      lastMiniSignatureRef.current = signature;
      lastMiniIpcSentAtRef.current = Date.now();
      desktopMini.sendState(miniPlayerState);
    }, Math.max(40, 300 - elapsed));

    return () => window.clearTimeout(timer);
  }, [detachMode, miniPlayerState]);

  // Stop music, leave tuned booth, and close detached window & fullscreen showcase cleanly if user leaves the Study Booth
  const prevStudioViewRef = useRef(studioView);
  useEffect(() => {
    const prevView = prevStudioViewRef.current;
    prevStudioViewRef.current = studioView;

    if (prevView === "booth" && studioView !== "booth") {
      sessionIdRef.current += 1;
      stopAllBoothPlayback();
      if (tunedRoomIdRef.current !== null) {
        try {
          roomWsRef.current?.close();
        } catch {
          // Ignore
        }
        roomWsRef.current = null;
        setTunedRoomId(null);
        setTunedRoomMeta(null);
        setLiveListenerCount(0);
        setListenerAudioUnlocked(false);
        listenerAudioUnlockedRef.current = false;
        lastSyncedRoomStateRef.current = null;
      }
    }

    if (studioView !== "booth") {
      if (detachMode !== "none") {
        closeDetachedPlayer(false);
      }
      if (isFullscreenShowcase) {
        void exitFullscreenShowcase();
      }
    }
  }, [
    studioView,
    detachMode,
    closeDetachedPlayer,
    isFullscreenShowcase,
    exitFullscreenShowcase,
    stopAllBoothPlayback,
  ]);

  // Pause ambient study soundscape inside the Study Booth; auto-resume on all non-booth views
  useEffect(() => {
    return ambientAudioEngine.subscribeStatus(() => {
      setIsWaitingForAmbientGesture(ambientAudioEngine.isWaitingForGesture());
    });
  }, []);

  // Headphone-Disconnect Safety Pause: watch audiooutput device list when enabled
  useEffect(() => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.enumerateDevices ||
      !studioSettings.headphoneSafetyEnabled
    ) {
      return;
    }
    let cancelled = false;
    let prevSig: string | null = null;
    let prevCount = 0;

    const inspectOutputs = async (isChangeEvent: boolean) => {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        if (cancelled) return;
        const outputs = devices.filter((d) => d.kind === "audiooutput");
        const sig = outputs
          .map((d) => `${d.deviceId}:${d.label}`)
          .sort()
          .join("|");
        const count = outputs.length;

        if (isChangeEvent && prevSig !== null && sig !== prevSig) {
          const hadAudioActive =
            isPlayingRef.current ||
            (studioViewRef.current !== "booth" &&
              hasAudibleAmbientChannel(ambientMixerConfig));
          if (count < prevCount || hadAudioActive) {
            triggerSafetyPause("headphones-disconnected");
          }
        }
        prevSig = sig;
        prevCount = count;
      } catch {
        // Browser blocked device enumeration
      }
    };

    void inspectOutputs(false);
    const onDeviceChange = () => {
      void inspectOutputs(true);
    };
    navigator.mediaDevices.addEventListener("devicechange", onDeviceChange);
    return () => {
      cancelled = true;
      navigator.mediaDevices.removeEventListener("devicechange", onDeviceChange);
    };
  }, [ambientMixerConfig, studioSettings.headphoneSafetyEnabled, triggerSafetyPause]);

  useEffect(() => {
    const isOutsideBooth = studioView !== "booth" && !safetyPausePrompt;
    ambientAudioEngine.sync(ambientMixerConfig, isOutsideBooth);
    setIsWaitingForAmbientGesture(ambientAudioEngine.isWaitingForGesture());
  }, [ambientMixerConfig, safetyPausePrompt, studioView]);

  useEffect(() => {
    const isOutsideBooth = studioView !== "booth" && !safetyPausePrompt;
    if (!isOutsideBooth || !hasAudibleAmbientChannel(ambientMixerConfig)) {
      return;
    }
    const handleUnlock = () => {
      ambientAudioEngine.unlockFromGesture();
    };
    window.addEventListener("pointerdown", handleUnlock, { passive: true });
    window.addEventListener("keydown", handleUnlock, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", handleUnlock);
      window.removeEventListener("keydown", handleUnlock);
    };
  }, [ambientMixerConfig, safetyPausePrompt, studioView]);

  useEffect(() => {
    return () => {
      closeDetachedPlayer(false);
      ambientAudioEngine.dispose();
    };
  }, [closeDetachedPlayer]);

  return (
    <div className="min-h-screen bg-[var(--ps-canvas)] text-[var(--ps-ink)] theme-transition flex flex-col relative overflow-x-hidden">
      {/* Lightweight Ambient Color Wash (pure CSS gradients, skipped while Fullscreen Showcase covers the viewport) */}
      {!isFullscreenShowcase && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 overflow-hidden"
        >
          {studioView === "booth" &&
          hasArt &&
          currentTrack?.art &&
          studioSettings.themePreset === "auto" ? (
            <div
              className="absolute inset-0 transition-opacity duration-700"
              style={{
                background: effectivePalette.isDarkAmbient
                  ? `radial-gradient(ellipse 75% 58% at 50% 18%, ${effectivePalette.glow} 0%, ${effectivePalette.progressFrom} 32%, rgba(12, 12, 18, 0.94) 76%), radial-gradient(circle at 82% 88%, var(--ps-cloud-2) 0%, transparent 56%)`
                  : `radial-gradient(ellipse 75% 56% at 50% 14%, ${effectivePalette.glow} 0%, transparent 66%), radial-gradient(circle at 84% 88%, ${effectivePalette.progressTo} 0%, transparent 52%)`,
                opacity: effectivePalette.isDarkAmbient ? 0.65 : 0.28,
              }}
            />
          ) : (
            <div
              className="absolute inset-0 theme-transition"
              style={{
                background:
                  "radial-gradient(ellipse 76% 52% at 50% -6%, var(--ps-cloud-1) 0%, transparent 68%), radial-gradient(circle at 88% 92%, var(--ps-cloud-2) 0%, transparent 56%)",
              }}
            />
          )}
        </div>
      )}

      {!authUser ? (
        <main className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-8">
          <motion.section
            aria-label="Sign in to AIRROOM"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-md liquid-glass-surface rounded-[28px] p-6 sm:p-8 shadow-xl space-y-5"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl obsidian-dock text-white flex items-center justify-center shrink-0">
                <Disc3 className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="flex items-baseline gap-1 text-[11px] text-[var(--ps-muted)]">
                  <span className="font-medium uppercase tracking-[0.12em]">
                    AIRROOM
                  </span>
                  <span className="font-light tracking-normal lowercase text-[10px]">
                    students
                  </span>
                </p>
                <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--ps-ink)] leading-tight [text-wrap:balance]">
                  Your quiet study desk.
                </h1>
              </div>
            </div>

            <div className="rounded-2xl liquid-glass-subtle border border-[var(--ps-border)] divide-y divide-[var(--ps-border)] text-xs font-medium text-[var(--ps-ink)]">
              <div className="px-3.5 py-2 flex items-center gap-2.5">
                <Coins className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
                <span>2 study coins per focus minute synced to your account</span>
              </div>
              <div className="px-3.5 py-2 flex items-center gap-2.5">
                <Library className="w-4 h-4 text-[var(--ps-accent)] shrink-0" aria-hidden="true" />
                <span>Personal Record Shelf, saved stations &amp; study streaks</span>
              </div>
            </div>

            {(authError || shopError) && (
              <p
                role="alert"
                className="rounded-2xl bg-red-500/10 border border-red-500/25 px-4 py-2.5 text-xs text-red-700 dark:text-red-300"
              >
                {authError || shopError}
              </p>
            )}

            {authInfoMessage && (
              <p
                role="status"
                className="rounded-2xl bg-emerald-500/10 border border-emerald-500/25 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300"
              >
                {authInfoMessage}
              </p>
            )}

            {!authReady ? (
              <div className="py-4 text-center text-xs font-medium text-[var(--ps-muted)]">
                Syncing account…
              </div>
            ) : pendingSecurityPrompt ? (
              <form
                onSubmit={(e) => void handleVerifySecurityPromptSubmit(e)}
                className="space-y-3"
              >
                <div className="rounded-2xl liquid-glass-subtle border border-[var(--ps-border)] p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ps-ink)]">
                    <ShieldCheck
                      className="w-4 h-4 text-[var(--ps-accent)] shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      {pendingSecurityPrompt.mode === "setup"
                        ? "Set up your security question"
                        : "Answer your security question"}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--ps-muted)] leading-relaxed">
                    {pendingSecurityPrompt.mode === "setup" ? (
                      <>
                        Add a security question for{" "}
                        <span className="font-semibold text-[var(--ps-ink)]">
                          {pendingSecurityPrompt.email}
                        </span>{" "}
                        to finish signing in.
                      </>
                    ) : (
                      <>
                        Confirm it&apos;s you for{" "}
                        <span className="font-semibold text-[var(--ps-ink)]">
                          {pendingSecurityPrompt.email}
                        </span>
                        :
                      </>
                    )}
                  </p>
                  {pendingSecurityPrompt.mode === "verify" &&
                    pendingSecurityPrompt.challenge && (
                      <p className="pt-1 text-xs font-semibold text-[var(--ps-ink)]">
                        {pendingSecurityPrompt.challenge.question}
                      </p>
                    )}
                </div>

                {pendingSecurityPrompt.mode === "setup" ? (
                  <>
                    <div>
                      <label htmlFor="setup-security-question" className="sr-only">
                        Security question
                      </label>
                      <select
                        id="setup-security-question"
                        value={signupQuestionChoice}
                        onChange={(e) => setSignupQuestionChoice(e.target.value)}
                        className="w-full rounded-2xl liquid-glass-subtle border border-[var(--ps-border)] px-4 py-2.5 text-sm text-[var(--ps-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                      >
                        {PRESET_SECURITY_QUESTIONS.map((q) => (
                          <option key={q} value={q}>
                            {q}
                          </option>
                        ))}
                        <option value="__custom__">Write my own question…</option>
                      </select>
                    </div>

                    {signupQuestionChoice === "__custom__" && (
                      <div>
                        <label htmlFor="setup-custom-question" className="sr-only">
                          Custom security question
                        </label>
                        <input
                          id="setup-custom-question"
                          type="text"
                          required
                          minLength={5}
                          maxLength={160}
                          value={signupCustomQuestion}
                          onChange={(e) => setSignupCustomQuestion(e.target.value)}
                          placeholder="Your security question"
                          className="w-full rounded-2xl liquid-glass-subtle border border-[var(--ps-border)] px-4 py-2.5 text-sm text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                        />
                      </div>
                    )}

                    <div className="relative">
                      <label htmlFor="setup-security-answer" className="sr-only">
                        Security answer
                      </label>
                      <input
                        id="setup-security-answer"
                        type={showSecurityAnswer ? "text" : "password"}
                        required
                        minLength={2}
                        maxLength={120}
                        value={signupSecurityAnswer}
                        onChange={(e) => setSignupSecurityAnswer(e.target.value)}
                        placeholder="Your answer (case-insensitive)"
                        autoComplete="off"
                        className="w-full rounded-2xl liquid-glass-subtle border border-[var(--ps-border)] pl-4 pr-10 py-2.5 text-sm text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSecurityAnswer((prev) => !prev)}
                        aria-label={
                          showSecurityAnswer
                            ? "Hide security answer"
                            : "Show security answer"
                        }
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ps-muted)] hover:text-[var(--ps-ink)] p-1"
                      >
                        {showSecurityAnswer ? (
                          <EyeOff className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Eye className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="relative">
                    <label htmlFor="verify-security-answer" className="sr-only">
                      Security answer
                    </label>
                    <input
                      id="verify-security-answer"
                      type={showSecurityAnswer ? "text" : "password"}
                      required
                      minLength={2}
                      maxLength={120}
                      value={challengeAnswerInput}
                      onChange={(e) => setChallengeAnswerInput(e.target.value)}
                      placeholder="Your security answer"
                      autoComplete="off"
                      className="w-full rounded-2xl liquid-glass-subtle border border-[var(--ps-border)] pl-4 pr-10 py-2.5 text-sm text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSecurityAnswer((prev) => !prev)}
                      aria-label={
                        showSecurityAnswer
                          ? "Hide security answer"
                          : "Show security answer"
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ps-muted)] hover:text-[var(--ps-ink)] p-1"
                    >
                      {showSecurityAnswer ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSigningIn}
                  className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-sm font-semibold shadow-sm disabled:opacity-60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)] focus-visible:ring-offset-2"
                >
                  <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {isSigningIn
                      ? "Verifying…"
                      : pendingSecurityPrompt.mode === "setup"
                        ? "Save & Enter Booth"
                        : "Verify & Continue"}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isSigningIn}
                  onClick={() => void handleCancelSecurityPrompt()}
                  className="w-full px-4 py-2 rounded-full liquid-glass-control border border-[var(--ps-border)] text-xs font-semibold text-[var(--ps-muted)] hover:text-[var(--ps-ink)] disabled:opacity-60 transition-colors"
                >
                  Use another email
                </button>

                <button
                  type="button"
                  disabled={isSigningIn}
                  onClick={handleContinueAsGuest}
                  className="w-full inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full liquid-glass-control border border-[var(--ps-border)] text-sm font-semibold text-[var(--ps-ink)] hover:border-[var(--ps-ink)]/25 disabled:opacity-60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                >
                  <Headphones className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Continue in Local Guest Mode</span>
                </button>
              </form>
            ) : (
              <div className="space-y-3">
                <div
                  role="tablist"
                  aria-label="Account mode"
                  className="grid grid-cols-2 p-1 rounded-full liquid-glass-subtle border border-[var(--ps-border)]"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authMode === "signin"}
                    onClick={() => {
                      setAuthMode("signin");
                      setAuthError(null);
                      setAuthInfoMessage(null);
                    }}
                    className={
                      authMode === "signin"
                        ? "py-1.5 rounded-full bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] text-xs font-semibold shadow-xs transition-colors"
                        : "py-1.5 rounded-full text-xs font-medium text-[var(--ps-muted)] hover:text-[var(--ps-ink)] transition-colors"
                    }
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authMode === "signup"}
                    onClick={() => {
                      setAuthMode("signup");
                      setAuthError(null);
                      setAuthInfoMessage(null);
                    }}
                    className={
                      authMode === "signup"
                        ? "py-1.5 rounded-full bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] text-xs font-semibold shadow-xs transition-colors"
                        : "py-1.5 rounded-full text-xs font-medium text-[var(--ps-muted)] hover:text-[var(--ps-ink)] transition-colors"
                    }
                  >
                    Create Account
                  </button>
                </div>

                <form onSubmit={(e) => void handleEmailAuthSubmit(e)} className="space-y-2.5">
                  {authMode === "signup" && (
                    <div>
                      <label htmlFor="auth-display-name" className="sr-only">
                        Name (optional)
                      </label>
                      <input
                        id="auth-display-name"
                        type="text"
                        value={displayNameInput}
                        onChange={(e) => setDisplayNameInput(e.target.value)}
                        maxLength={60}
                        placeholder="Your name (optional)"
                        autoComplete="name"
                        className="w-full rounded-2xl liquid-glass-subtle border border-[var(--ps-border)] px-4 py-2.5 text-sm text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                      />
                    </div>
                  )}

                  <div>
                    <label htmlFor="auth-email" className="sr-only">
                      Email address
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      required
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="Email address"
                      autoComplete="email"
                      className="w-full rounded-2xl liquid-glass-subtle border border-[var(--ps-border)] px-4 py-2.5 text-sm text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                    />
                  </div>

                  <div className="relative">
                    <label htmlFor="auth-password" className="sr-only">
                      Password
                    </label>
                    <input
                      id="auth-password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder={
                        authMode === "signup"
                          ? "Create password (6+ characters)"
                          : "Password"
                      }
                      autoComplete={
                        authMode === "signup" ? "new-password" : "current-password"
                      }
                      className="w-full rounded-2xl liquid-glass-subtle border border-[var(--ps-border)] pl-4 pr-10 py-2.5 text-sm text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ps-muted)] hover:text-[var(--ps-ink)] p-1"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  {authMode === "signup" && (
                    <div className="space-y-2 pt-0.5">
                      <div>
                        <label
                          htmlFor="auth-security-question"
                          className="block text-[11px] font-medium text-[var(--ps-muted)] mb-1 px-1"
                        >
                          Security Question
                        </label>
                        <select
                          id="auth-security-question"
                          value={signupQuestionChoice}
                          onChange={(e) => setSignupQuestionChoice(e.target.value)}
                          className="w-full rounded-2xl liquid-glass-subtle border border-[var(--ps-border)] px-4 py-2.5 text-sm text-[var(--ps-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                        >
                          {PRESET_SECURITY_QUESTIONS.map((q) => (
                            <option key={q} value={q}>
                              {q}
                            </option>
                          ))}
                          <option value="__custom__">Write my own question…</option>
                        </select>
                      </div>

                      {signupQuestionChoice === "__custom__" && (
                        <div>
                          <label htmlFor="auth-custom-question" className="sr-only">
                            Custom security question
                          </label>
                          <input
                            id="auth-custom-question"
                            type="text"
                            required
                            minLength={5}
                            maxLength={160}
                            value={signupCustomQuestion}
                            onChange={(e) => setSignupCustomQuestion(e.target.value)}
                            placeholder="Write your security question"
                            className="w-full rounded-2xl liquid-glass-subtle border border-[var(--ps-border)] px-4 py-2.5 text-sm text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                          />
                        </div>
                      )}

                      <div className="relative">
                        <label htmlFor="auth-security-answer" className="sr-only">
                          Security answer
                        </label>
                        <input
                          id="auth-security-answer"
                          type={showSecurityAnswer ? "text" : "password"}
                          required
                          minLength={2}
                          maxLength={120}
                          value={signupSecurityAnswer}
                          onChange={(e) => setSignupSecurityAnswer(e.target.value)}
                          placeholder="Security answer"
                          autoComplete="off"
                          className="w-full rounded-2xl liquid-glass-subtle border border-[var(--ps-border)] pl-4 pr-10 py-2.5 text-sm text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSecurityAnswer((prev) => !prev)}
                          aria-label={
                            showSecurityAnswer
                              ? "Hide security answer"
                              : "Show security answer"
                          }
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ps-muted)] hover:text-[var(--ps-ink)] p-1"
                        >
                          {showSecurityAnswer ? (
                            <EyeOff className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <Eye className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {authMode === "signin" && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={isSigningIn}
                        onClick={() => void handleForgotPassword()}
                        className="text-[11px] font-medium text-[var(--ps-muted)] hover:text-[var(--ps-ink)] underline underline-offset-4 disabled:opacity-50"
                      >
                        Forgot password?
                      </button>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSigningIn}
                    className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-sm font-semibold shadow-sm disabled:opacity-60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)] focus-visible:ring-offset-2"
                  >
                    <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      {isSigningIn
                        ? authMode === "signup"
                          ? "Creating account…"
                          : "Signing in…"
                        : authMode === "signup"
                          ? "Create Student Account"
                          : "Sign in with Email"}
                    </span>
                  </button>
                </form>

                <button
                  type="button"
                  disabled={isSigningIn}
                  onClick={handleContinueAsGuest}
                  className="w-full inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full liquid-glass-control border border-[var(--ps-border)] text-sm font-semibold text-[var(--ps-ink)] hover:border-[var(--ps-ink)]/25 disabled:opacity-60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                >
                  <Headphones className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Continue in Local Guest Mode</span>
                </button>

                <p className="text-center text-[11px] text-[var(--ps-muted)] leading-relaxed">
                  Protected with your security question for cross-device cloud sync, or use Local Guest Mode on this device.
                </p>
              </div>
            )}
          </motion.section>
        </main>
      ) : (
        <>
          {/* Background tab visibility watchdog: keeps audio/YouTube playing and syncs time when tab switches */}
          <audio
            ref={keepaliveAudioRef}
        loop
        playsInline
        preload="auto"
        aria-hidden="true"
        className="sr-only"
      />

      <audio
        ref={audioRef}
        crossOrigin="anonymous"
        preload="auto"
        playsInline
        onTimeUpdate={() => {
          if (
            typeof document !== "undefined" &&
            document.hidden &&
            detachModeRef.current === "none"
          ) {
            return;
          }
          const audio = audioRef.current;
          if (audio) setCurrentTime(audio.currentTime);
        }}
        onLoadedMetadata={() => {
          const audio = audioRef.current;
          if (audio && Number.isFinite(audio.duration)) {
            setDuration(audio.duration);
          }
        }}
        onDurationChange={() => {
          const audio = audioRef.current;
          if (audio && Number.isFinite(audio.duration)) {
            setDuration(audio.duration);
          }
        }}
        onPause={() => {
          const audio = audioRef.current;
          if (
            !audio ||
            audio.ended ||
            !intendedPlayingRef.current ||
            isSkippingFadeRef.current
          ) {
            return;
          }
          const isActiveAudioPhase =
            (phaseRef.current === "playing-track" &&
              activeTrackEngineRef.current === "audio") ||
            (phaseRef.current === "playing-break" && speechTurnIndex === null);
          if (!isActiveAudioPhase) return;
          if (audioRecoveryTimerRef.current !== null) {
            window.clearTimeout(audioRecoveryTimerRef.current);
          }
          audioRecoveryTimerRef.current = window.setTimeout(() => {
            audioRecoveryTimerRef.current = null;
            const currentEl = audioRef.current;
            if (
              currentEl &&
              currentEl.paused &&
              !currentEl.ended &&
              intendedPlayingRef.current
            ) {
              void currentEl.play().catch(() => {});
            }
          }, 150);
        }}
        onStalled={() => {
          const audio = audioRef.current;
          if (
            !audio ||
            audio.ended ||
            !intendedPlayingRef.current ||
            isSkippingFadeRef.current
          ) {
            return;
          }
          ensureBroadcastAudioBus(audio)?.resume();
          if (audio.paused) {
            void audio.play().catch(() => {});
          }
        }}
        onEnded={handleAudioEnded}
        onError={handleAudioError}
      />

      {studioView === "booth" &&
        (studioSettings.youtubeFullSongs || tunedRoomId !== null) && (
        <YouTubeMonitor
          ref={ytMonitorRef}
          active={
            phase === "playing-track" &&
            activeTrackEngine === "youtube"
          }
          videoId={activeYoutubeId ?? currentTrack?.youtubeId ?? null}
          trackTitle={currentTrack?.title}
          trackArtist={currentTrack?.artist}
          onPlaying={handleYoutubePlaying}
          onPaused={handleYoutubePaused}
          onEnded={handleYoutubeEnded}
          onError={handleYoutubeError}
        />
      )}

      {/* Clean 3-Zone Warm Campus Desk Header */}
      <header
        className={`sticky top-0 z-20 border-b liquid-glass-bar ${
          studioView === "booth" && isFullscreenShowcase ? "hidden" : ""
        }`}
      >
        <div className="max-w-[1160px] mx-auto px-4 sm:px-8 h-14 sm:h-16 flex items-center justify-between gap-3">
          {/* Left: Station Brand + Active Focus Timer Only */}
          <div className="flex items-center gap-2.5 min-w-0 shrink-0">
            <button
              type="button"
              disabled={isFocusLocked}
              onClick={() => {
                if (isFocusLocked) return;
                if (hasPickedStarterPlaylist) {
                  vinylSfx.playSoftSwitch();
                  setNotice(null);
                  setStudioView(
                    tracks.length > 0
                      ? "booth"
                      : collectedAlbums.length > 0
                        ? "shelf"
                        : "shop",
                  );
                  return;
                }
                if (studioView === "booth") {
                  handleReturnToCrate();
                }
                vinylSfx.playSoftSwitch();
                setNotice(null);
                setStudioView("input");
              }}
              aria-label="AIRROOM home"
              className="flex items-center gap-2 min-w-0 rounded-full disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
            >
              <span className="font-display inline-flex items-baseline gap-1 text-[17px] font-semibold tracking-tight text-[var(--ps-ink)] whitespace-nowrap max-w-[180px] sm:max-w-[235px] truncate">
                <span className="truncate">
                  {studioSettings.stationName.trim() || "AIRROOM"}
                </span>
                {(!studioSettings.stationName.trim() ||
                  studioSettings.stationName.trim().toUpperCase() === "AIRROOM") && (
                  <span className="font-light text-[13.5px] tracking-normal lowercase text-[var(--ps-muted)] shrink-0">
                    students
                  </span>
                )}
              </span>
            </button>

            {isFocusLocked && (
              <div
                role="status"
                aria-live="polite"
                className="hidden sm:inline-flex items-center gap-1.5 pl-2.5 border-l border-[var(--ps-border)] text-[11px] font-medium whitespace-nowrap shrink-0"
              >
                <Lock className="w-3 h-3 text-amber-600 shrink-0" aria-hidden="true" />
                <span className="font-mono tabular-nums font-semibold text-[var(--ps-ink)]">
                  {studyRemainingSec >= 3600
                    ? `${Math.floor(studyRemainingSec / 3600)}:${String(
                        Math.floor((studyRemainingSec % 3600) / 60),
                      ).padStart(2, "0")}:${String(
                        studyRemainingSec % 60,
                      ).padStart(2, "0")}`
                    : formatTime(studyRemainingSec)}
                </span>
              </div>
            )}
          </div>

          {/* Center: Icon-Compact Hover-Expand Capsule */}
          <nav
            aria-label="Workspace navigation"
            className="hidden md:flex items-center gap-2 p-1.5 rounded-full obsidian-dock shrink-0"
          >
            {!hasPickedStarterPlaylist && (
              <button
                type="button"
                disabled={isFocusLocked}
                aria-label="Pick Music"
                title="Pick Music"
                onClick={() => {
                  if (isFocusLocked) return;
                  if (studioView === "booth") {
                    handleReturnToCrate();
                  }
                  vinylSfx.playSoftSwitch();
                  setNotice(null);
                  setStudioView("input");
                }}
                className={
                  studioView === "input"
                    ? "nav-expand-btn inline-flex items-center px-3 py-1.5 rounded-full bg-white text-[#1E221F] text-xs font-semibold shadow-sm whitespace-nowrap shrink-0 transition-colors"
                    : "nav-expand-btn inline-flex items-center px-2.5 py-1.5 rounded-full text-xs font-medium text-white/80 hover:text-white hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                }
              >
                <ListMusic className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="nav-expand-label">
                  <span>Pick</span>
                </span>
              </button>
            )}

            {tracks.length > 0 && !hasPickedStarterPlaylist && (
              <button
                type="button"
                disabled={isFocusLocked}
                aria-label="Arrange Crate"
                title="Arrange"
                onClick={() => {
                  if (isFocusLocked) return;
                  if (studioView === "booth") {
                    handleReturnToCrate();
                  } else {
                    vinylSfx.playSoftSwitch();
                    setNotice(null);
                    setStudioView("arrange");
                  }
                }}
                className={
                  studioView === "arrange"
                    ? "nav-expand-btn inline-flex items-center px-3 py-1.5 rounded-full bg-white text-[#1E221F] text-xs font-semibold shadow-sm whitespace-nowrap shrink-0 transition-colors"
                    : "nav-expand-btn inline-flex items-center px-2.5 py-1.5 rounded-full text-xs font-medium text-white/80 hover:text-white hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                }
              >
                <GripVertical className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="nav-expand-label">
                  <span>Arrange</span>
                </span>
              </button>
            )}

            <button
              type="button"
              aria-label="Study Booth"
              title="Study Booth"
              onClick={() => {
                if (isFocusLocked) {
                  setStudioView("booth");
                  return;
                }
                if (studioView === "choose") {
                  if (tracks.length > 0) {
                    void handleLaunchRadioFromCrate();
                  }
                  return;
                }
                handleOpenChooseTracks();
              }}
              className={
                studioView === "booth" || studioView === "choose"
                  ? "nav-expand-btn inline-flex items-center px-3 py-1.5 rounded-full bg-white text-[#1E221F] text-xs font-semibold shadow-sm whitespace-nowrap shrink-0 transition-colors"
                  : "nav-expand-btn inline-flex items-center px-2.5 py-1.5 rounded-full text-xs font-medium text-white/80 hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
              }
            >
              <Radio className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="nav-expand-label">
                <span>Booth</span>
              </span>
            </button>

            <button
              type="button"
              aria-label="Co-Op Study Tables"
              title="Co-Op Tables"
              onClick={handleOpenPublicBooth}
              className={
                isPublicBoothOpen
                  ? "nav-expand-btn inline-flex items-center px-3 py-1.5 rounded-full bg-white text-[#1E221F] text-xs font-semibold shadow-sm whitespace-nowrap shrink-0 transition-colors"
                  : "nav-expand-btn inline-flex items-center px-2.5 py-1.5 rounded-full text-xs font-medium text-white/80 hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
              }
            >
              <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="nav-expand-label">
                <span>Co-Op</span>
              </span>
            </button>

            <button
              type="button"
              disabled={isFocusLocked}
              aria-label={`Record Shelf (${collectedAlbums.length})`}
              title={`Shelf (${collectedAlbums.length})`}
              onClick={handleOpenShelf}
              className={
                studioView === "shelf"
                  ? "nav-expand-btn inline-flex items-center px-3 py-1.5 rounded-full bg-white text-[#1E221F] text-xs font-semibold shadow-sm whitespace-nowrap shrink-0 transition-colors"
                  : "nav-expand-btn inline-flex items-center px-2.5 py-1.5 rounded-full text-xs font-medium text-white/80 hover:text-white hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
              }
            >
              <Library className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="nav-expand-label">
                <span>
                  {collectedAlbums.length > 0
                    ? `Shelf (${collectedAlbums.length})`
                    : "Shelf"}
                </span>
              </span>
            </button>

            <button
              type="button"
              disabled={isFocusLocked}
              aria-label="Record Store"
              title="Record Store"
              onClick={handleOpenShop}
              className={
                studioView === "shop"
                  ? "nav-expand-btn inline-flex items-center px-3 py-1.5 rounded-full bg-white text-[#1E221F] text-xs font-semibold shadow-sm whitespace-nowrap shrink-0 transition-colors"
                  : "nav-expand-btn inline-flex items-center px-2.5 py-1.5 rounded-full text-xs font-medium text-white/80 hover:text-white hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
              }
            >
              <ShoppingBag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="nav-expand-label">
                <span>Store</span>
              </span>
            </button>

            <button
              type="button"
              disabled={isFocusLocked}
              aria-label="Weekly Wrapped"
              title="Weekly Wrapped"
              onClick={() => {
                vinylSfx.playSoftSwitch();
                setWrappedSampleMode(false);
                setIsWrappedOpen(true);
              }}
              className={
                isWrappedOpen
                  ? "nav-expand-btn inline-flex items-center px-3 py-1.5 rounded-full bg-white text-[#1E221F] text-xs font-semibold shadow-sm whitespace-nowrap shrink-0 transition-colors"
                  : "nav-expand-btn inline-flex items-center px-2.5 py-1.5 rounded-full text-xs font-medium text-white/80 hover:text-white hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
              }
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="nav-expand-label">
                <span>Wrapped</span>
              </span>
            </button>

            <button
              type="button"
              disabled={isFocusLocked}
              aria-label="Settings"
              title="Settings"
              onClick={handleOpenSettings}
              className={
                studioView === "settings"
                  ? "nav-expand-btn inline-flex items-center px-3 py-1.5 rounded-full bg-white text-[#1E221F] text-xs font-semibold shadow-sm whitespace-nowrap shrink-0 transition-colors"
                  : "nav-expand-btn inline-flex items-center px-2.5 py-1.5 rounded-full text-xs font-medium text-white/80 hover:text-white hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
              }
            >
              <Settings className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="nav-expand-label">
                <span>Settings</span>
              </span>
            </button>
          </nav>

          {/* Right: Coins, Account, & Compact Mobile Nav */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <motion.button
              type="button"
              disabled={isFocusLocked}
              onClick={handleOpenShop}
              animate={
                coinBoostPulse && !prefersReducedMotion
                  ? { scale: [1, 1.16, 1] }
                  : { scale: 1 }
              }
              transition={{ duration: 0.45, ease: "easeOut" }}
              aria-label={`Coins: ${studentProfile.coins}`}
              title="Record Store"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 liquid-glass-control rounded-full disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)] transition-shadow ${
                coinBoostPulse ? "ring-2 ring-amber-400/70 shadow-md" : ""
              }`}
            >
              <Coins className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <AnimatedCoinNumber
                value={studentProfile.coins}
                durationMs={900}
                reducedMotion={Boolean(prefersReducedMotion)}
              />
            </motion.button>

            {authUser && (
              <button
                type="button"
                disabled={isFocusLocked}
                onClick={() => void handleStudentSignOut()}
                title={`Signed in as ${authUser.displayName || authUser.email || "Student"}`}
                aria-label="Sign out"
                className="nav-expand-btn inline-flex items-center px-2.5 py-1.5 text-xs font-medium text-[var(--ps-ink)] liquid-glass-control rounded-full disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
              >
                <LogOut className="w-3.5 h-3.5 text-[var(--ps-muted)] shrink-0" aria-hidden="true" />
                <span className="nav-expand-label">
                  <span className="max-w-[90px] truncate">
                    {authUser.displayName?.split(" ")[0] || "Account"}
                  </span>
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (isFocusLocked) {
                  setStudioView("booth");
                  return;
                }
                if (studioView === "choose" && tracks.length > 0) {
                  void handleLaunchRadioFromCrate();
                  return;
                }
                handleOpenChooseTracks();
              }}
              aria-label="Study Booth"
              title="Booth"
              className={`md:hidden inline-flex items-center justify-center p-2 liquid-glass-control rounded-full shrink-0 ${
                studioView === "booth" || studioView === "choose"
                  ? "ring-2 ring-[var(--ps-accent)] text-[var(--ps-ink)]"
                  : "text-[var(--ps-muted)]"
              }`}
            >
              <Radio className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              disabled={isFocusLocked}
              onClick={handleOpenShelf}
              aria-label="Record Shelf"
              title="Shelf"
              className={`md:hidden inline-flex items-center justify-center p-2 liquid-glass-control rounded-full disabled:opacity-45 shrink-0 ${
                studioView === "shelf"
                  ? "ring-2 ring-[var(--ps-accent)] text-[var(--ps-ink)]"
                  : "text-[var(--ps-muted)]"
              }`}
            >
              <Library className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              disabled={isFocusLocked}
              onClick={handleOpenShop}
              aria-label="Record Store"
              title="Store"
              className={`md:hidden inline-flex items-center justify-center p-2 liquid-glass-control rounded-full disabled:opacity-45 shrink-0 ${
                studioView === "shop"
                  ? "ring-2 ring-[var(--ps-accent)] text-[var(--ps-ink)]"
                  : "text-[var(--ps-muted)]"
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={handleOpenPublicBooth}
              aria-label="Co-Op Study Tables"
              title="Co-Op"
              className="md:hidden inline-flex items-center justify-center p-2 text-[var(--ps-muted)] liquid-glass-control rounded-full shrink-0"
            >
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              disabled={isFocusLocked}
              onClick={() => {
                vinylSfx.playSoftSwitch();
                setWrappedSampleMode(false);
                setIsWrappedOpen(true);
              }}
              aria-label="Weekly Wrapped"
              title="Wrapped"
              className="md:hidden inline-flex items-center justify-center p-2 text-[var(--ps-muted)] liquid-glass-control rounded-full disabled:opacity-45 shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              disabled={isFocusLocked}
              onClick={handleOpenSettings}
              aria-label="Settings"
              title="Settings"
              className={`md:hidden inline-flex items-center justify-center p-2 liquid-glass-control rounded-full disabled:opacity-45 shrink-0 ${
                studioView === "settings"
                  ? "ring-2 ring-[var(--ps-accent)] text-[var(--ps-ink)]"
                  : "text-[var(--ps-muted)]"
              }`}
            >
              <Settings className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`${
          studioView === "booth" && isFullscreenShowcase ? "hidden " : ""
        }relative z-10 flex-1 max-w-[1160px] w-full mx-auto px-4 sm:px-8 py-6 sm:py-9`}
      >
        {safetyPausePrompt && (
          <div
            role="status"
            className="mb-4 px-4 py-3 rounded-2xl border border-amber-500/35 bg-amber-500/12 flex flex-wrap items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Headphones
                className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0"
                aria-hidden="true"
              />
              <span className="font-semibold text-[var(--ps-ink)]">
                {safetyPausePrompt.reason === "test"
                  ? "Safety pause active — booth audio paused"
                  : "Audio output changed — booth paused safely"}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleResumeAfterSafetyPause}
                className="px-3.5 py-1.5 rounded-full bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] text-[11px] font-semibold whitespace-nowrap"
              >
                Resume Audio
              </button>
              <button
                type="button"
                onClick={() => setSafetyPausePrompt(null)}
                aria-label="Dismiss audio pause prompt"
                className="p-1.5 rounded-full liquid-glass-control text-[var(--ps-muted)] hover:text-[var(--ps-ink)]"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {studioView === "booth" &&
          (tunedRoomId !== null || liveRoomSession !== null) && (
            <div className="mb-4 px-4 py-3 rounded-2xl liquid-glass-surface space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      tunedRoomId !== null ? "bg-emerald-600" : "bg-[var(--ps-accent)]"
                    }`}
                  />
                  <span className="font-semibold text-[var(--ps-ink)] truncate">
                    Co-Op Table ·{" "}
                    <span className="font-mono">
                      {liveRoomSession?.roomId ?? tunedRoomId}
                    </span>
                  </span>
                  <span className="text-[var(--ps-muted)] font-mono tabular-nums whitespace-nowrap">
                    ·{" "}
                    {Math.max(
                      1,
                      coopParticipants.length || liveListenerCount || 1,
                    )}{" "}
                    at table
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {tunedRoomId !== null ? (
                    <>
                      {!listenerAudioUnlocked && (
                        <button
                          type="button"
                          onClick={() => void handleTogglePlayPause()}
                          className="px-3 py-1 rounded-full bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] text-[11px] font-semibold whitespace-nowrap shrink-0"
                        >
                          Enable Audio
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleLeaveSyncedRoom}
                        className="px-3 py-1 rounded-full liquid-glass-control text-[11px] font-semibold text-[var(--ps-ink)] whitespace-nowrap shrink-0"
                      >
                        Leave Table
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          vinylSfx.playSoftSwitch();
                          setIsShareRoomModalOpen(true);
                        }}
                        className="px-3 py-1 rounded-full liquid-glass-control text-[11px] font-semibold text-[var(--ps-ink)] whitespace-nowrap shrink-0"
                      >
                        Invite Code
                      </button>
                      <button
                        type="button"
                        onClick={handleStopLiveRoom}
                        className="px-3 py-1 rounded-full liquid-glass-control text-[11px] font-semibold text-red-600 dark:text-red-400 whitespace-nowrap shrink-0"
                      >
                        Close Table
                      </button>
                    </>
                  )}
                </div>
              </div>

              {coopParticipants.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[var(--ps-border)]">
                  <span className="text-[10px] font-mono uppercase tracking-[0.1em] text-[var(--ps-muted)] mr-1">
                    Focusing now
                  </span>
                  {coopParticipants.map((p) => (
                    <span
                      key={p.participantId}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg liquid-glass-subtle text-[11px]"
                    >
                      <span
                        aria-hidden="true"
                        className={`w-1.5 h-1.5 rounded-full ${
                          p.status === "focusing"
                            ? "bg-emerald-600"
                            : p.status === "paused"
                              ? "bg-amber-500"
                              : "bg-[var(--ps-muted)]/60"
                        }`}
                      />
                      <span className="font-medium text-[var(--ps-ink)]">
                        {p.label}
                      </span>
                      {p.courseTag && (
                        <span className="text-[10px] font-mono text-[var(--ps-muted)]">
                          · {p.courseTag}
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

        {studioView !== "shop" && shopError && (
          <div
            role="alert"
            className="mb-4 px-4 py-2.5 rounded-2xl bg-red-500/10 border border-red-500/25 flex items-center justify-between gap-3 text-xs text-red-700 dark:text-red-300"
          >
            <span className="min-w-0 break-words">{shopError}</span>
            <button
              type="button"
              onClick={() => setShopError(null)}
              aria-label="Dismiss error message"
              className="p-1 rounded-full hover:bg-red-500/15 shrink-0"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        <AnimatePresence mode="wait">
          {studioView === "shelf" ? (
            <RecordShelfView
              albums={collectedAlbums}
              prefetchedDiscInfoByTrackId={discInfoByTrackId as Record<string, DiscArtMetadata>}
              isFocusLocked={isFocusLocked}
              isLoadingAlbums={isLoadingCollectedAlbums}
              prefersReducedMotion={prefersReducedMotion}
              onTogglePin={handleTogglePinAlbum}
              onReorderAlbum={handleReorderAlbum}
              onSaveLinerNote={handleSaveAlbumLinerNote}
              onLoadAlbumInBooth={(album) => void handleLoadAlbumInBooth(album)}
              onSelectAlbumPressing={handleSelectAlbumPressing}
              onEnrichPartialAlbumMeta={handleEnrichPartialAlbumMeta}
              onOpenStore={handleOpenShop}
              onOpenWrapped={() => {
                setWrappedSampleMode(false);
                setIsWrappedOpen(true);
              }}
              shelfFinish={studioSettings.shelfFinish}
              onChangeShelfFinish={(next) =>
                handlePersistQuickSetting({ shelfFinish: next })
              }
            />
          ) : studioView === "shop" ? (
            <RecordStoreView
              profile={studentProfile}
              sessions={studySessions}
              dailyOffers={dailyOffers}
              isLoadingDaily={isLoadingDailyStore}
              dailyError={dailyStoreError}
              collectedAlbums={collectedAlbums}
              savedStations={savedStations}
              isFocusLocked={isFocusLocked}
              isPurchasingAlbumId={isPurchasingAlbumId}
              isPurchasingTrackId={isPurchasingTrackId}
              isUnlockingPressingId={isUnlockingPressingId}
              claimingMilestoneId={claimingMilestoneId}
              requestedTab={storeRequestedTab}
              requestedTabNonce={storeRequestedTabNonce}
              shopError={shopError}
              prefersReducedMotion={prefersReducedMotion}
              onRefreshDaily={() => void loadDailyRecordStore(true)}
              onPurchaseAlbum={handlePurchaseAlbum}
              onPurchaseSingleTrack={handlePurchaseSingleTrack}
              onUnlockPressingTier={handleUnlockAlbumPressingTier}
              onClaimMilestone={handleClaimStreakMilestone}
              onRedeemPromoCode={handleRedeemStoreCode}
              onPreviewSampleWrapped={() => {
                setWrappedSampleMode(true);
                setIsWrappedOpen(true);
              }}
              onOpenShelf={handleOpenShelf}
              onOpenBooth={() => {
                vinylSfx.playSoftSwitch();
                if (tracks.length > 0) {
                  void handleLaunchRadioFromCrate();
                } else {
                  handleOpenChooseTracks();
                }
              }}
            />
          ) : studioView === "settings" ? (
            <SettingsView
              ambientConfig={ambientMixerConfig}
              isWaitingForAudioGesture={isWaitingForAmbientGesture}
              onChangeAmbientConfig={handleChangeAmbientConfig}
              onUnlockAudioGesture={handleUnlockAmbientAudio}
              authUser={authUser}
              studentProfile={studentProfile}
              studioSettings={studioSettings}
              unlockedItems={unlockedItems}
              savedStationsCount={savedStations.length}
              isFocusLocked={isFocusLocked}
              prefersReducedMotion={prefersReducedMotion}
              onSignOut={() => void handleStudentSignOut()}
              onOpenCloudSignIn={() => void handleStudentSignOut()}
              isSigningIn={isSigningIn}
              onApplyStudioSettings={handleApplyStudioSettings}
              onTestSafetyPause={() => triggerSafetyPause("test")}
              onOpenCustomizer={() => setIsCustomizerOpen(true)}
              onOpenHosts={() => setIsHostModalOpen(true)}
              onOpenStations={() => setIsStationsModalOpen(true)}
              onOpenShop={handleOpenShop}
              onRedeemPromoCode={handleRedeemStoreCode}
              onOpenBooth={() => {
                if (tracks.length > 0) {
                  void handleLaunchRadioFromCrate();
                } else {
                  handleOpenChooseTracks();
                }
              }}
            />
          ) : studioView === "choose" ? (
            <ChooseTracksView
              stationName={studioSettings.stationName}
              currentTracks={tracks}
              collectedAlbums={collectedAlbums}
              hasPickedStarterPlaylist={hasPickedStarterPlaylist}
              starterCrates={STARTER_CRATES}
              isBuildingPlaylist={isBuildingPlaylist}
              isFocusLocked={isFocusLocked}
              prefersReducedMotion={Boolean(prefersReducedMotion)}
              rundownSeeds={
                tracks.length > 0
                  ? tracks.slice(0, 3).map((t) => `${t.artist} - ${t.title}`)
                  : songText
                      .split(/\r?\n/)
                      .map((line) => line.trim())
                      .filter((line) => line.length > 0 && !/^https?:\/\//i.test(line))
                      .slice(0, 3)
              }
              onApplyOrbTracks={handleApplyOrbTracks}
              onAppendOrbLines={handleAppendOrbLines}
              onLoadTracksInBooth={handleLoadSelectedTracksInBooth}
              onLoadAlbumInBooth={(album) => void handleLoadAlbumInBooth(album)}
              onEnterCurrentBooth={() => void handleLaunchRadioFromCrate()}
              onSelectStarterCrate={(crate) => {
                const text = crate.songs.join("\n");
                setSongText(text);
                void handleBuildPlaylist(text);
              }}
              onOpenPickMusic={() => {
                vinylSfx.playSoftSwitch();
                setStudioView("input");
              }}
              onOpenShelf={handleOpenShelf}
              onOpenStore={handleOpenShop}
            />
          ) : studioView === "input" ? (
            <motion.section
              key="setup-crate"
              aria-label="Study crate prep"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              {/* Studio Prep Header */}
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-[var(--ps-muted)]">
                    Starter Playlist · <span className="font-mono tabular-nums">50 tracks max</span>
                  </p>
                  <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--ps-ink)] leading-tight [text-wrap:balance]">
                    Starter Playlist
                  </h1>
                </div>

                <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                  {tracks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        vinylSfx.playSoftSwitch();
                        setStudioView("arrange");
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] whitespace-nowrap shrink-0"
                    >
                      <ListMusic className="w-3.5 h-3.5 text-[var(--ps-muted)]" aria-hidden="true" />
                      <span>Crate ({tracks.length})</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                {/* Left: 7-col Studio Crate Builder */}
                <div className="lg:col-span-7 liquid-glass-surface rounded-[28px] p-5 sm:p-7 flex flex-col justify-between gap-5">
                  <div className="space-y-5">
                    {orbUnlocked ? (
                      <CrateOrbAssistant
                        stationName={studioSettings.stationName}
                        prefersReducedMotion={prefersReducedMotion}
                        collectedAlbums={collectedAlbums}
                        rundownSeeds={
                          tracks.length > 0
                            ? tracks
                                .slice(0, 3)
                                .map((t) => `${t.artist} - ${t.title}`)
                            : songText
                                .split(/\r?\n/)
                                .map((line) => line.trim())
                                .filter(
                                  (line) =>
                                    line.length > 0 && !/^https?:\/\//i.test(line),
                                )
                                .slice(0, 3)
                        }
                        onApplyTracks={handleApplyOrbTracks}
                        onAppendToRundown={handleAppendOrbLines}
                        onOpenStore={handleOpenShop}
                      />
                    ) : (
                      <div className="rounded-2xl liquid-glass-subtle p-4 flex flex-wrap items-center justify-between gap-3 border border-[var(--ps-border)]">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-full obsidian-dock text-white flex items-center justify-center shrink-0">
                            <Sparkles className="w-4 h-4" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[var(--ps-ink)] flex items-center gap-1.5">
                              <span>Crate Orb AI Curator</span>
                              <Lock className="w-3 h-3 text-[var(--ps-muted)] shrink-0" aria-hidden="true" />
                            </p>
                            <p className="text-[11px] text-[var(--ps-muted)] truncate">
                              Generate study playlists from mood prompts · 110 coins
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleOpenShop}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full liquid-glass-control text-[11px] font-semibold text-[var(--ps-ink)] whitespace-nowrap shrink-0"
                        >
                          <ShoppingBag className="w-3 h-3" aria-hidden="true" />
                          <span>Unlock</span>
                        </button>
                      </div>
                    )}

                    {/* Source Mode Capsule Tabs */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div
                        role="tablist"
                        aria-label="Music input source"
                        className="inline-flex items-center gap-0.5 p-1 rounded-full obsidian-dock"
                      >
                        {(
                          [
                            { id: "tracklist", label: "Tracklist & Links" },
                            { id: "curated", label: "Starter Crates" },
                          ] as const
                        ).map((tab) => {
                          const active = crateSourceTab === tab.id;
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              role="tab"
                              aria-selected={active}
                              onClick={() => {
                                vinylSfx.playSoftSwitch();
                                setCrateSourceTab(tab.id);
                              }}
                              className={
                                active
                                  ? "px-3.5 py-1.5 rounded-full bg-white text-[#171920] text-xs font-semibold shadow-sm whitespace-nowrap shrink-0"
                                  : "px-3.5 py-1.5 rounded-full text-xs font-medium text-white/80 hover:text-white transition-colors whitespace-nowrap shrink-0"
                              }
                            >
                              {tab.label}
                            </button>
                          );
                        })}
                      </div>

                      <span className="text-xs font-mono tabular-nums text-[var(--ps-muted)]">
                        {Math.min(lineCount, 50)} / 50 queued
                      </span>
                    </div>

                    {crateSourceTab === "tracklist" ? (
                      <div className="space-y-4">
                        {/* Quick single-song crate entry with live catalog search */}
                        <div className="relative">
                          <div className="flex items-center gap-2">
                            <div className="relative flex-1 min-w-0">
                              <Search
                                className="w-3.5 h-3.5 text-[var(--ps-muted)]/70 pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
                                aria-hidden="true"
                              />
                              <input
                                type="text"
                                value={quickSongInput}
                                onChange={(e) => setQuickSongInput(e.target.value)}
                                onFocus={() => {
                                  if (searchResults.length > 0) {
                                    setSearchDropdownOpen(true);
                                  }
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    setSearchDropdownOpen(false);
                                    handleAddQuickSong();
                                  } else if (e.key === "Escape") {
                                    setSearchDropdownOpen(false);
                                  }
                                }}
                                placeholder="Search or quick add (e.g. Smooth Operator Sade)"
                                aria-label="Search catalog or quick add a song and artist"
                                className="w-full rounded-2xl liquid-glass-subtle pl-9 pr-3.5 py-2.5 text-sm text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setSearchDropdownOpen(false);
                                handleAddQuickSong();
                              }}
                              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] whitespace-nowrap shrink-0"
                            >
                              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Add Track</span>
                            </button>
                          </div>

                          {searchDropdownOpen && (isSearchingSongs || searchResults.length > 0) && (
                            <div
                              role="listbox"
                              aria-label="Matching songs"
                              className="mt-2 rounded-2xl liquid-glass-surface shadow-xl overflow-hidden divide-y divide-[var(--ps-border)]"
                            >
                              {isSearchingSongs && searchResults.length === 0 ? (
                                <p className="px-3.5 py-2.5 text-xs text-[var(--ps-muted)]">
                                  Searching catalog…
                                </p>
                              ) : (
                                searchResults.map((result) => (
                                  <button
                                    key={result.id}
                                    type="button"
                                    onClick={() => handleAddSearchResultToText(result)}
                                    className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left hover:bg-black/[0.03] transition-colors"
                                  >
                                    <div className="w-8 h-8 rounded-xl overflow-hidden liquid-glass-subtle shrink-0 flex items-center justify-center">
                                      {result.art ? (
                                        <img
                                          src={result.art}
                                          alt=""
                                          referrerPolicy="no-referrer"
                                          className="w-full h-full object-cover"
                                        />
                                      ) : (
                                        <Disc3 className="w-3.5 h-3.5 text-[var(--ps-muted)]" aria-hidden="true" />
                                      )}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <p className="text-xs font-medium text-[var(--ps-ink)] truncate">
                                        {result.title}
                                      </p>
                                      <p className="text-[11px] text-[var(--ps-muted)] truncate">
                                        {result.artist}
                                        {result.year ? ` · ${result.year}` : ""}
                                      </p>
                                    </div>
                                    <span className="text-[11px] font-semibold text-[var(--ps-ink)] shrink-0">
                                      + Add
                                    </span>
                                  </button>
                                ))
                              )}
                            </div>
                          )}
                        </div>

                        <div>
                          <div className="flex items-center justify-between gap-3 mb-1.5">
                            <label
                              htmlFor="playlist-textarea"
                              className="text-xs font-semibold text-[var(--ps-ink)]"
                            >
                              Show Rundown Sheet
                            </label>
                            {songText.trim() && (
                              <button
                                type="button"
                                onClick={() => setSongText("")}
                                className="text-[11px] font-medium text-[var(--ps-muted)] hover:text-[var(--ps-ink)] transition-colors"
                              >
                                Clear list
                              </button>
                            )}
                          </div>

                          <textarea
                            id="playlist-textarea"
                            rows={8}
                            value={songText}
                            onChange={(e) => setSongText(e.target.value)}
                            placeholder="Artist - Song or Spotify / Apple Music URL (one per line)"
                            className="w-full rounded-2xl liquid-glass-subtle px-4 py-3 text-sm leading-relaxed text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)] studio-scroll resize-y"
                          />
                          {lineCount > 50 && (
                            <p className="mt-1.5 text-xs text-amber-700 dark:text-amber-400">
                              First 50 lines queued
                            </p>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {STARTER_CRATES.map((crate, crateIdx) => {
                          const bentoVariants = [
                            "bento-lavender",
                            "bento-amber",
                            "bento-sky",
                            "bento-mint",
                          ] as const;
                          const bentoClass =
                            bentoVariants[crateIdx % bentoVariants.length];
                          return (
                            <button
                              key={crate.id}
                              type="button"
                              disabled={isBuildingPlaylist}
                              onClick={() => {
                                const text = crate.songs.join("\n");
                                setSongText(text);
                                void handleBuildPlaylist(text);
                              }}
                              className={`group text-left p-4 rounded-[24px] ${bentoClass} hover:scale-[1.01] transition-transform flex flex-col justify-between gap-3 disabled:opacity-60`}
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-display text-base font-semibold">
                                    {crate.title}
                                  </span>
                                  <span className="text-[11px] font-mono tabular-nums opacity-75 shrink-0">
                                    {crate.songs.length} tracks
                                  </span>
                                </div>
                                <p className="mt-1 text-xs opacity-80">
                                  {crate.subtitle}
                                </p>
                              </div>
                              <div className="text-[11px] opacity-75 truncate border-t border-black/10 pt-2">
                                {crate.songs.slice(0, 3).join(" · ")}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {notice && (
                      <div
                        role="alert"
                        className="rounded-2xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-2.5 text-xs sm:text-sm text-[var(--ps-ink)]"
                      >
                        {notice}
                      </div>
                    )}
                  </div>

                  {/* Primary Crate Actions */}
                  <div className="pt-4 border-t border-[var(--ps-border)] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <motion.button
                        type="button"
                        whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                        disabled={isBuildingPlaylist}
                        onClick={() => handleBuildPlaylist()}
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] font-semibold text-sm disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)] focus-visible:ring-offset-2"
                      >
                        <ListMusic className="w-4 h-4" aria-hidden="true" />
                        <span>
                          {isBuildingPlaylist ? "Loading tracks…" : "Build Broadcast"}
                        </span>
                      </motion.button>

                      <button
                        type="button"
                        disabled={isBuildingPlaylist}
                        onClick={() => {
                          setSongText(SAMPLE_SONGS);
                          void handleBuildPlaylist(SAMPLE_SONGS);
                        }}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full liquid-glass-control text-sm font-medium text-[var(--ps-ink)] disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[var(--ps-muted)]" aria-hidden="true" />
                        <span>Spin Sample Mix</span>
                      </button>
                    </div>

                  </div>
                </div>

                {/* Right: 5-col Photo-Top + White Sheet Booth Rig Card */}
                <aside className="lg:col-span-5 liquid-glass-surface rounded-[28px] overflow-hidden flex flex-col">
                  {/* Top Photo Hero */}
                  <div className="relative aspect-[16/10] bg-black/15 shrink-0">
                    <img
                      src={
                        studioSettings.deckMode === "cassette"
                          ? showcaseCassetteDeckImg
                          : showcaseVinylBoothImg
                      }
                      alt={
                        studioSettings.deckMode === "cassette"
                          ? "Cassette deck hardware preview"
                          : "Vinyl turntable booth preview"
                      }
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent"
                    />
                    <div className="absolute bottom-8 left-5 right-5 flex items-end justify-between gap-2 text-white">
                      <div>
                        <div className="text-[11px] font-medium text-white/75">
                          Active Hardware
                        </div>
                        <div className="font-display text-lg font-semibold leading-tight">
                          {studioSettings.deckMode === "cassette"
                            ? "Cassette Tape Deck"
                            : studioSettings.deckMode === "cd"
                              ? "Top-Loading CD Player"
                              : "Vinyl Turntable"}
                        </div>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-white/85">
                        {studioSettings.stationFrequency || "98.4 FM"}
                      </span>
                    </div>
                  </div>

                  {/* Overlapping White Sheet */}
                  <div className="relative -mt-5 rounded-t-[26px] liquid-glass-surface border-0 shadow-none p-5 sm:p-6 flex-1 flex flex-col justify-between gap-5">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-[var(--ps-muted)]">
                            Station Deck Rig
                          </div>
                          <div className="font-display text-lg font-semibold text-[var(--ps-ink)] truncate">
                            {effectiveShowName}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            vinylSfx.playSoftSwitch();
                            setIsCustomizerOpen(true);
                          }}
                          className="px-3.5 py-1.5 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-ink)] whitespace-nowrap shrink-0"
                        >
                          Studio Setup
                        </button>
                      </div>

                      {/* 3 Pastel Stat Tiles */}
                      <div className="grid grid-cols-3 gap-2">
                        <div className="bento-mint rounded-2xl p-3">
                          <div className="text-[10px] font-medium opacity-75">
                            Deck
                          </div>
                          <div className="mt-1 font-display text-sm font-semibold truncate">
                            {studioSettings.deckMode === "cassette"
                              ? "Cassette"
                              : studioSettings.deckMode === "cd"
                                ? "CD Player"
                                : "Vinyl"}
                          </div>
                        </div>
                        <div className="bento-sky rounded-2xl p-3">
                          <div className="text-[10px] font-medium opacity-75">
                            Hosts
                          </div>
                          <div className="mt-1 font-display text-sm font-semibold truncate">
                            {studioSettings.hostFormat === "solo"
                              ? hostA.name
                              : `${hostA.name} & ${hostB.name}`}
                          </div>
                        </div>
                        <div className="bento-amber rounded-2xl p-3">
                          <div className="text-[10px] font-medium opacity-75">
                            Audio
                          </div>
                          <div className="mt-1 font-display text-sm font-semibold truncate">
                            {studioSettings.youtubeFullSongs ? "Full (YT)" : "30s"}
                          </div>
                        </div>
                      </div>

                      {/* Quick 3-Deck Picker */}
                      <div>
                        <div className="text-xs font-medium text-[var(--ps-muted)] mb-2">
                          Player Deck Look
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          {(
                            [
                              { id: "vinyl", label: "Vinyl", icon: Disc3 },
                              { id: "cassette", label: "Cassette", icon: CassetteTape },
                              { id: "cd", label: "CD", icon: Disc },
                            ] as const
                          ).map((deck) => {
                            const Icon = deck.icon;
                            const active = studioSettings.deckMode === deck.id;
                            return (
                              <button
                                key={deck.id}
                                type="button"
                                onClick={() => handleChangeDeckMode(deck.id)}
                                className={
                                  active
                                    ? "flex flex-col items-center justify-center gap-1 py-2 px-2 rounded-2xl bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] text-[11px] font-semibold shadow-sm"
                                    : "flex flex-col items-center justify-center gap-1 py-2 px-2 rounded-2xl liquid-glass-control text-[11px] font-medium text-[var(--ps-muted)] hover:text-[var(--ps-ink)]"
                                }
                              >
                                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                                <span className="truncate max-w-full">{deck.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Co-Host & Pacing Summary */}
                    <div className="space-y-3 pt-4 border-t border-[var(--ps-border)]">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-[var(--ps-muted)]">
                            On-Air Lineup
                          </div>
                          <div className="text-sm font-semibold text-[var(--ps-ink)] truncate">
                            {studioSettings.hostFormat === "solo"
                              ? `${hostA.name} (Solo)`
                              : `${hostA.name} & ${hostB.name}`}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            vinylSfx.playSoftSwitch();
                            setIsHostModalOpen(true);
                          }}
                          className="px-3.5 py-1.5 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-ink)] whitespace-nowrap shrink-0"
                        >
                          Change Hosts
                        </button>
                      </div>

                      <div>
                        <div className="text-xs font-medium text-[var(--ps-muted)] mb-1.5">
                          Song Source Mode
                        </div>
                        <div
                          role="radiogroup"
                          aria-label="Song playback length mode"
                          className="grid grid-cols-2 p-1 rounded-full obsidian-dock"
                        >
                          <button
                            type="button"
                            role="radio"
                            aria-checked={studioSettings.youtubeFullSongs}
                            onClick={() => handleToggleYoutubeFullSongs(true)}
                            className={
                              studioSettings.youtubeFullSongs
                                ? "inline-flex items-center justify-center gap-1.5 py-1.5 rounded-full bg-white text-[#171920] text-xs font-semibold shadow-sm"
                                : "inline-flex items-center justify-center gap-1.5 py-1.5 rounded-full text-xs font-medium text-white/80 hover:text-white"
                            }
                          >
                            <Youtube className="w-3.5 h-3.5 text-[#FF0000]" aria-hidden="true" />
                            <span>Full Songs (YT)</span>
                          </button>
                          <button
                            type="button"
                            role="radio"
                            aria-checked={!studioSettings.youtubeFullSongs}
                            onClick={() => handleToggleYoutubeFullSongs(false)}
                            className={
                              !studioSettings.youtubeFullSongs
                                ? "py-1.5 rounded-full bg-white text-[#171920] text-xs font-semibold shadow-sm"
                                : "py-1.5 rounded-full text-xs font-medium text-white/80 hover:text-white"
                            }
                          >
                            30s Previews
                          </button>
                        </div>
                      </div>

                      <div>
                        <div className="text-xs font-medium text-[var(--ps-muted)] mb-1.5">
                          Commentary Pacing
                        </div>
                        <div
                          role="radiogroup"
                          aria-label="Commentary frequency"
                          className="grid grid-cols-3 p-1 rounded-full obsidian-dock"
                        >
                          {(
                            [
                              { value: "every", label: "Every song" },
                              { value: "three", label: "Every 3" },
                              { value: "chill", label: "Chill" },
                            ] as const
                          ).map((opt) => {
                            const selected = banterMode === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                role="radio"
                                aria-checked={selected}
                                onClick={() => {
                                  vinylSfx.playSoftSwitch();
                                  setBanterMode(opt.value);
                                }}
                                className={
                                  selected
                                    ? "py-1.5 rounded-full bg-white text-[#171920] text-xs font-semibold shadow-sm"
                                    : "py-1.5 rounded-full text-xs font-medium text-white/80 hover:text-white"
                                }
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                </aside>
              </div>
            </motion.section>
          ) : studioView === "arrange" ? (
            <motion.section
              key="arrange-crate"
              aria-label="Arrange broadcast order"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="max-w-3xl mx-auto pt-1 sm:pt-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-5">
                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--ps-ink)] [text-wrap:balance]">
                    Arrange Crate
                  </h1>
                  <p className="mt-1 text-xs text-[var(--ps-muted)]">
                    Drag to reorder ·{" "}
                    <span className="font-mono tabular-nums">
                      {tracks.length} tracks
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <div
                    role="radiogroup"
                    aria-label="Host banter cadence"
                    className="inline-flex items-center p-0.5 rounded-full obsidian-dock"
                  >
                    {(
                      [
                        { value: "every", label: "Every" },
                        { value: "three", label: "Every 3" },
                        { value: "chill", label: "Chill" },
                      ] as const
                    ).map((option) => {
                      const selected = banterMode === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => {
                            vinylSfx.playSoftSwitch();
                            setBanterMode(option.value);
                          }}
                          className={
                            selected
                              ? "px-2.5 py-1 rounded-full bg-white text-[#1E221F] text-[11px] font-semibold shadow-sm whitespace-nowrap shrink-0"
                              : "px-2.5 py-1 rounded-full text-white/80 hover:text-white text-[11px] font-medium transition-colors whitespace-nowrap shrink-0"
                          }
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    disabled={tracks.length <= 1}
                    onClick={handleShuffleStagedTracks}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-ink)] disabled:opacity-45 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                  >
                    <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Shuffle</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResetStagedOrder}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-muted)] hover:text-[var(--ps-ink)] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reset</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      vinylSfx.playSoftSwitch();
                      setIsStationsModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-ink)] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                  >
                    <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Save</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      vinylSfx.playSoftSwitch();
                      setNotice(null);
                      setStudioView("input");
                    }}
                    className="md:hidden px-3 py-2 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-muted)] hover:text-[var(--ps-ink)] whitespace-nowrap shrink-0"
                  >
                    Edit
                  </button>

                  <motion.button
                    type="button"
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                    onClick={() => void handleLaunchRadioFromCrate()}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)] focus-visible:ring-offset-2"
                  >
                    <Radio className="w-4 h-4" aria-hidden="true" />
                    <span>Enter Booth</span>
                  </motion.button>
                </div>
              </div>

              {/* Compact Inline Catalog Search to Add Track Right to Crate */}
              <div className="mb-4">
                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 text-[var(--ps-muted)]/70 pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={arrangeSearchQuery}
                    onChange={(e) => setArrangeSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        setArrangeSearchQuery("");
                        setArrangeSearchResults([]);
                      }
                    }}
                    placeholder="Search to add another song directly to this crate..."
                    aria-label="Search to add another song directly to this crate"
                    className="w-full rounded-2xl liquid-glass-surface pl-9 pr-3.5 py-2.5 text-xs sm:text-sm text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                  />
                </div>

                {(isSearchingArrange || arrangeSearchResults.length > 0) &&
                  arrangeSearchQuery.trim().length >= 2 && (
                    <div className="mt-2 rounded-2xl liquid-glass-surface overflow-hidden divide-y divide-[var(--ps-border)]">
                      {isSearchingArrange && arrangeSearchResults.length === 0 ? (
                        <p className="px-3.5 py-2 text-xs text-[var(--ps-muted)]">
                          Searching catalog…
                        </p>
                      ) : (
                        arrangeSearchResults.map((result) => (
                          <button
                            key={result.id}
                            type="button"
                            onClick={() => handleAddSearchTrackToArrange(result)}
                            className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left hover:bg-black/[0.03] transition-colors"
                          >
                            <div className="w-8 h-8 rounded-xl overflow-hidden liquid-glass-subtle shrink-0 flex items-center justify-center">
                              {result.art ? (
                                <img
                                  src={result.art}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Disc3 className="w-3.5 h-3.5 text-[var(--ps-muted)]" aria-hidden="true" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-medium text-[var(--ps-ink)] truncate">
                                {result.title}
                              </p>
                              <p className="text-[11px] text-[var(--ps-muted)] truncate">
                                {result.artist}
                                {result.year ? ` · ${result.year}` : ""}
                              </p>
                            </div>
                            <span className="text-[11px] font-semibold text-[var(--ps-ink)] shrink-0">
                              + Add to Crate
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
              </div>

              {(crateNote || notice) && (
                <div className="mb-4 space-y-2">
                  {crateNote && (
                    <div className="rounded-2xl liquid-glass-surface px-4 py-2.5 text-xs text-[var(--ps-muted)]">
                      {crateNote}
                    </div>
                  )}
                  {notice && (
                    <div
                      role="status"
                      className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-2.5 text-xs text-[var(--ps-ink)]"
                    >
                      {notice}
                    </div>
                  )}
                </div>
              )}

              <div className="liquid-glass-surface rounded-[28px] overflow-hidden">
                <Reorder.Group
                  axis="y"
                  values={tracks}
                  onReorder={handleReorderStagedTracks}
                  className="divide-y divide-[var(--ps-border)]"
                >
                  {tracks.map((track, idx) => {
                    const playable = canPlayTrack(
                      track,
                      studioSettings.youtubeFullSongs,
                    );
                    const usesYoutube =
                      !track.isLocalFile &&
                      studioSettings.youtubeFullSongs &&
                      Boolean(track.youtubeId);
                    return (
                      <Reorder.Item
                        key={track.id}
                        value={track}
                        whileDrag={{
                          scale: 1.01,
                          boxShadow: "0 12px 28px rgba(0, 0, 0, 0.14)",
                        }}
                        className="group flex items-center gap-3 px-4 sm:px-5 py-3 hover:bg-black/[0.025] cursor-grab active:cursor-grabbing select-none transition-colors"
                      >
                        <GripVertical
                          className="w-4 h-4 text-[var(--ps-muted)]/60 shrink-0"
                          aria-hidden="true"
                        />

                        <span className="w-5 text-xs font-mono tabular-nums text-[var(--ps-muted)] shrink-0 text-right">
                          {idx + 1}
                        </span>

                        <div className="relative w-10 h-10 rounded-xl overflow-hidden liquid-glass-subtle shrink-0 flex items-center justify-center">
                          {track.art && !failedArtIds[track.id] ? (
                            <img
                              src={track.art}
                              alt={`${track.title} cover`}
                              referrerPolicy="no-referrer"
                              style={
                                isWinterGiftJacketImage(track.art)
                                  ? WINTER_GIFT_JACKET_IMG_STYLE
                                  : undefined
                              }
                              onError={() =>
                                setFailedArtIds((prev) => ({
                                  ...prev,
                                  [track.id]: true,
                                }))
                              }
                              className="w-full h-full object-cover pointer-events-none"
                            />
                          ) : (
                            <Disc3
                              className="w-4 h-4 text-[var(--ps-muted)]/65"
                              aria-hidden="true"
                            />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-[var(--ps-ink)] truncate">
                            {track.title}
                          </p>
                          <p className="text-xs text-[var(--ps-muted)] truncate">
                            {track.artist}
                            {track.album ? ` · ${track.album}` : ""}
                            {!playable
                              ? " · No preview"
                              : track.isLocalFile
                                ? " · Full song"
                                : usesYoutube
                                  ? " · Full song (YouTube)"
                                  : " · 30s preview"}
                          </p>
                        </div>

                        <div
                          className="flex items-center gap-0.5 shrink-0"
                          onPointerDown={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveStagedTrack(idx, -1)}
                            aria-label={`Move ${track.title} up`}
                            className="p-1.5 rounded-full text-[var(--ps-muted)] hover:text-[var(--ps-ink)] hover:bg-black/5 disabled:opacity-25 disabled:cursor-not-allowed transition-colors"
                          >
                            <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            disabled={idx === tracks.length - 1}
                            onClick={() => handleMoveStagedTrack(idx, 1)}
                            aria-label={`Move ${track.title} down`}
                            className="p-1.5 rounded-full text-[var(--ps-muted)] hover:text-[var(--ps-ink)] hover:bg-black/5 disabled:opacity-25 disabled:cursor-not-allowed transition-colors"
                          >
                            <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>

                          {tracks.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveStagedTrack(idx)}
                              aria-label={`Remove ${track.title}`}
                              className="p-1.5 rounded-full text-[var(--ps-muted)] hover:text-[#FA2D48] hover:bg-[#FA2D48]/10 transition-colors"
                            >
                              <X className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </Reorder.Item>
                    );
                  })}
                </Reorder.Group>
              </div>
            </motion.section>
          ) : (
            <motion.div
              key="listening-booth"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="max-w-[1260px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-7 items-start"
            >
              {/* Left Hero Stage: Turntable & Analog Hardware Console */}
              <section
                aria-label="Now playing"
                className="lg:col-span-8 liquid-glass-surface rounded-[28px] overflow-hidden flex flex-col justify-between"
              >
                {/* Console Top Bar */}
                <div className="px-5 sm:px-7 py-3.5 border-b border-[var(--ps-border)] flex flex-wrap items-center justify-between gap-2.5">
                  <div
                    role="radiogroup"
                    aria-label="Player deck look"
                    className="inline-flex items-center p-1 rounded-full obsidian-dock overflow-x-auto max-w-full"
                  >
                    {(
                      [
                        { id: "vinyl", label: "Vinyl", Icon: Disc3 },
                        { id: "cassette", label: "Cassette", Icon: CassetteTape },
                        { id: "cd", label: "CD", Icon: Disc },
                      ] as const
                    ).map(({ id, label, Icon }) => {
                      const active = studioSettings.deckMode === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          disabled={isFocusLocked}
                          title={
                            isFocusLocked
                              ? "Deck switching is locked during study timer"
                              : label
                          }
                          onClick={() => {
                            if (isFocusLocked) return;
                            handleChangeDeckMode(id);
                          }}
                          className={
                            active
                              ? "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white text-[#111318] shadow-sm text-xs font-semibold whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 disabled:opacity-70"
                              : "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-white/75 hover:text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 disabled:opacity-45 disabled:cursor-not-allowed"
                          }
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isFocusLocked}
                      onClick={() => {
                        if (isFocusLocked) return;
                        vinylSfx.playSoftSwitch();
                        setIsCustomizerOpen(true);
                      }}
                      title={
                        isFocusLocked
                          ? "Studio customization is locked during focus timer"
                          : "Customize studio appearance & audio"
                      }
                      aria-label="Customize studio"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-ink)] disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--ps-muted)] shrink-0" aria-hidden="true" />
                      <span className="hidden sm:inline">Studio</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleToggleDetach()}
                      aria-pressed={detachMode !== "none"}
                      title={
                        detachMode !== "none"
                          ? "Re-attach mini player back into AIRROOM"
                          : "Pop out floating mini deck"
                      }
                      className={
                        detachMode !== "none"
                          ? "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] text-xs font-semibold shadow-xs whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                          : "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-ink)] whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                      }
                    >
                      <PictureInPicture2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="hidden sm:inline">
                        {detachMode !== "none" ? "Detached" : "Detach"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void toggleFullscreenShowcase()}
                      aria-label="Enter Full Screen mode (F)"
                      title="Full Screen Showcase Mode (F)"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-ink)] shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                    >
                      <Maximize2 className="w-3.5 h-3.5 text-[var(--ps-muted)] shrink-0" aria-hidden="true" />
                      <span className="hidden sm:inline">Showcase</span>
                    </button>
                  </div>
                </div>

                {/* Hardware Deck Centerpiece + Live Mini-Disc Pressing Strip */}
                <div className="relative px-5 sm:px-8 pt-6 pb-4 flex-1 flex flex-col items-center justify-center overflow-hidden gap-3">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute left-1/2 top-[42%] -translate-x-1/2 -translate-y-1/2 w-[90%] max-w-[560px] h-[250px] rounded-full opacity-40 transition-opacity duration-500"
                    style={{
                      background: `radial-gradient(ellipse 68% 65% at 50% 50%, ${glowColor} 0%, transparent 72%)`,
                    }}
                  />

                  <PlayerDeckStage
                    deckMode={studioSettings.deckMode}
                    onChangeDeckMode={handleChangeDeckMode}
                    vinylColorMode={effectiveVinylColorMode}
                    discInfo={currentDiscInfo}
                    currentTrack={currentTrack}
                    tracks={boothTracks}
                    currentIndex={currentIndex}
                    hasArt={hasArt}
                    failedArtIds={failedArtIds}
                    onArtError={(trackId) =>
                      setFailedArtIds((prev) => ({
                        ...prev,
                        [trackId]: true,
                      }))
                    }
                    palette={effectivePalette}
                    glowColor={glowColor}
                    isPlaying={isPlaying}
                    isRecordSpinning={isRecordSpinning}
                    isDiscPulledOut={isDiscPulledOut}
                    phase={phase}
                    stationName={effectiveShowName}
                    stationFrequency={studioSettings.stationFrequency}
                    stationTagline={studioSettings.stationTagline}
                    hosts={hosts}
                    hostFormat={studioSettings.hostFormat}
                    activeHostSlot={activeHostSlot}
                    activeHostName={activeHostName}
                    turns={turns}
                    currentTime={currentTime}
                    duration={duration}
                    progressPercent={progressPercent}
                    prefersReducedMotion={Boolean(prefersReducedMotion)}
                    cassetteSide={currentCassetteSide}
                    isFlippingTape={isFlippingTape}
                    unlockedItems={unlockedItems}
                    isFocusLocked={isFocusLocked}
                    hideTopControls
                    onOpenPressingPicker={() => {
                      if (isFocusLocked) return;
                      vinylSfx.playSoftSwitch();
                      setIsPressingPickerOpen(true);
                    }}
                    onOpenJCard={() => {
                      vinylSfx.playSoftSwitch();
                      setIsJCardOpen(true);
                    }}
                    onTogglePlayPause={() => void handleTogglePlayPause()}
                    onSeek={handleSeek}
                  />

                  {/* Live Mini-Disc Pressing Strip (directly below platter in Vinyl mode) */}
                  {studioSettings.deckMode === "vinyl" && (
                    <div className="relative z-10 w-full">
                      <VinylVariantStrip
                        variant="booth"
                        variants={currentTrackPressingAccess.fiveTierData.all}
                        discInfo={currentDiscInfo}
                        selectedVariant={
                          currentTrack ? selectedPressings[currentTrack.id] ?? null : null
                        }
                        isLoadingDiscArt={isLoadingDiscArtTrackId === currentTrack?.id}
                        isFocusLocked={isFocusLocked}
                        accentHex={effectivePalette.accent}
                        onSelectVariant={(variant) => {
                          if (currentTrack) handleSelectPressing(currentTrack.id, variant);
                        }}
                        onResetAuto={() => {
                          if (currentTrack) handleResetPressing(currentTrack.id);
                        }}
                        onOpenAllEditions={() => {
                          if (isFocusLocked) return;
                          vinylSfx.playSoftSwitch();
                          setIsPressingPickerOpen(true);
                        }}
                      />
                    </div>
                  )}

                  {/* Subtle Station / Format / Track Horizon Strip */}
                  <div className="relative z-10 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[11px] text-[var(--ps-muted)]">
                    <button
                      type="button"
                      disabled={isFocusLocked || tunedRoomId !== null}
                      onClick={() => {
                        if (isFocusLocked || tunedRoomId !== null) return;
                        vinylSfx.playSoftSwitch();
                        setIsHostModalOpen(true);
                      }}
                      className="font-medium text-[var(--ps-muted)] hover:text-[var(--ps-ink)] disabled:hover:text-[var(--ps-muted)] disabled:cursor-default transition-colors truncate max-w-[220px]"
                    >
                      {effectiveShowName} ·{" "}
                      {studioSettings.hostFormat === "solo"
                        ? hostA.name
                        : `${hostA.name} & ${hostB.name}`}
                    </button>

                    {studioSettings.deckMode !== "vinyl" && (
                      <>
                        <span aria-hidden="true">·</span>
                        {studioSettings.deckMode === "cassette" ? (
                          <span className="inline-flex items-center gap-2 font-mono tabular-nums">
                            <span>SIDE {currentCassetteSide}</span>
                            <button
                              type="button"
                              onClick={() => {
                                vinylSfx.playSoftSwitch();
                                setIsJCardOpen(true);
                              }}
                              className="font-sans font-semibold text-[var(--ps-ink)] hover:text-[var(--ps-accent)] underline decoration-dotted underline-offset-4"
                            >
                              J-Card
                            </button>
                          </span>
                        ) : (
                          <span className="font-mono tabular-nums">CD-DA</span>
                        )}
                      </>
                    )}

                    <span aria-hidden="true">·</span>

                    <span className="font-mono tabular-nums">
                      {String(currentIndex + 1).padStart(2, "0")}/
                      {String(Math.max(1, tracks.length)).padStart(2, "0")}
                    </span>
                  </div>
                </div>

                {/* Track Info, Precision Scrubber & Console Transport */}
                <div className="px-5 sm:px-7 py-5 border-t border-[var(--ps-border)] space-y-4">
                  {/* Track Title & Active Host / Up Next */}
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 text-left">
                    <div className="min-w-0 flex-1">
                      <AnimatePresence mode="wait">
                        <motion.div
                          key={`meta-${currentTrack?.id ?? "none"}`}
                          initial={
                            prefersReducedMotion ? false : { opacity: 0, y: 4 }
                          }
                          animate={{ opacity: 1, y: 0 }}
                          exit={
                            prefersReducedMotion ? undefined : { opacity: 0, y: -4 }
                          }
                          transition={{ duration: 0.18, ease: "easeOut" }}
                        >
                          <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[var(--ps-ink)] leading-snug truncate">
                            {currentTrack?.title ?? effectiveShowName}
                          </h1>
                          {subtitleParts && (
                            <p className="mt-0.5 text-xs sm:text-sm text-[var(--ps-muted)] truncate">
                              {subtitleParts}
                            </p>
                          )}
                        </motion.div>
                      </AnimatePresence>
                    </div>

                    <div className="shrink-0 flex items-center gap-2">
                      {activeHostSlot !== null ? (
                        <div
                          className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--ps-ink)]"
                          aria-label="Speaking host"
                        >
                          <span>{activeHostName}</span>
                          <VoiceBars
                            colorClass={
                              activeHostSlot === "A"
                                ? "bg-amber-600"
                                : "bg-[var(--ps-accent)]"
                            }
                            reducedMotion={prefersReducedMotion}
                          />
                        </div>
                      ) : showCompleted && phase === "idle" ? (
                        <button
                          type="button"
                          onClick={() => void handleLaunchRadioFromCrate()}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold transition-colors whitespace-nowrap"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          <span>Replay</span>
                        </button>
                      ) : (
                        tracks[currentIndex + 1] && (
                          <span className="text-[11px] text-[var(--ps-muted)] truncate max-w-[200px]">
                            Next: {tracks[currentIndex + 1].title}
                          </span>
                        )
                      )}
                    </div>
                  </div>

                  {/* Groove Scrubber */}
                  <div>
                    <div className="group relative h-5 flex items-center">
                      <div className="w-full h-1.5 group-hover:h-2 transition-all rounded-full bg-[var(--ps-border)] overflow-hidden">
                        <div
                          className={
                            activeHostSlot === "A"
                              ? "h-full bg-amber-600 transition-[width] duration-150"
                              : activeHostSlot === "B"
                                ? "h-full bg-teal-600 transition-[width] duration-150"
                                : "h-full bg-[var(--ps-accent)] transition-[width] duration-150"
                          }
                          style={{ width: `${progressPercent}%` }}
                        />
                      </div>
                      {!isFocusLocked && phase === "playing-track" && duration > 0 && (
                        <input
                          type="range"
                          min={0}
                          max={duration}
                          step={0.25}
                          value={Math.min(currentTime, duration)}
                          onChange={handleSeek}
                          aria-label="Seek track position"
                          className="absolute inset-0 w-full opacity-0 cursor-pointer"
                        />
                      )}
                    </div>

                    <div className="mt-0.5 flex items-center justify-between gap-3 text-[11px] font-mono tabular-nums text-[var(--ps-muted)]">
                      <span className="shrink-0">{formatTime(currentTime)}</span>
                      <AnimatePresence mode="wait">
                        <motion.span
                          key={notice ?? statusLine}
                          initial={
                            prefersReducedMotion ? false : { opacity: 0, y: 2 }
                          }
                          animate={{ opacity: 1, y: 0 }}
                          exit={
                            prefersReducedMotion ? undefined : { opacity: 0, y: -2 }
                          }
                          transition={{ duration: 0.14 }}
                          aria-live="polite"
                          className="font-sans text-[11px] font-medium text-[var(--ps-muted)] truncate text-center"
                        >
                          {isFetchingAutoDj
                            ? "Loading next tracks…"
                            : notice ?? statusLine}
                        </motion.span>
                      </AnimatePresence>
                      <span className="shrink-0">{formatTime(duration)}</span>
                    </div>
                  </div>

                  {/* Tactile Transport Row */}
                  <div className="flex flex-wrap sm:grid sm:grid-cols-[1fr_auto_1fr] items-center justify-between gap-2.5">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-pressed={fadeEnabled}
                        aria-label={fadeEnabled ? "Fade on" : "Fade off"}
                        title="Smooth crossfade between songs"
                        onClick={() => {
                          vinylSfx.playSoftSwitch();
                          setFadeEnabled((prev) => !prev);
                        }}
                        className={
                          fadeEnabled
                            ? "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                            : "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-muted)] hover:text-[var(--ps-ink)] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                        }
                      >
                        <AudioLines className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="hidden md:inline">Fade</span>
                      </button>

                      <button
                        type="button"
                        aria-pressed={loopEnabled}
                        aria-label={loopEnabled ? "Loop crate on" : "Loop crate off"}
                        title="Loop crate"
                        onClick={toggleLoop}
                        className={
                          loopEnabled
                            ? "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                            : "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-muted)] hover:text-[var(--ps-ink)] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                        }
                      >
                        <Repeat className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="hidden md:inline">Loop</span>
                      </button>

                      <button
                        type="button"
                        aria-pressed={autoDjEnabled}
                        aria-label={autoDjEnabled ? "Auto-DJ on" : "Auto-DJ off"}
                        title="Auto-DJ from your library"
                        onClick={toggleAutoDj}
                        className={
                          autoDjEnabled
                            ? "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                            : "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-muted)] hover:text-[var(--ps-ink)] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                        }
                      >
                        <InfinityIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="hidden md:inline">Auto</span>
                      </button>
                    </div>

                    <div className="flex items-center justify-center gap-2">
                      <button
                        type="button"
                        disabled={
                          isFocusLocked ||
                          tunedRoomId !== null ||
                          phase === "loading-break" ||
                          currentIndex <= 0
                        }
                        onClick={() => handleStepBoothTrack(-1)}
                        aria-label="Previous track"
                        title="Previous track"
                        className="w-9 h-9 rounded-full liquid-glass-control inline-flex items-center justify-center text-[var(--ps-ink)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                      >
                        <SkipBack className="w-4 h-4" aria-hidden="true" />
                      </button>

                      <motion.button
                        type="button"
                        whileTap={prefersReducedMotion ? undefined : { scale: 0.93 }}
                        disabled={tracks.length === 0 || phase === "loading-break"}
                        onClick={handleTogglePlayPause}
                        aria-label={
                          isPlaying
                            ? "Pause playback (Space)"
                            : "Play playback (Space)"
                        }
                        title={isPlaying ? "Pause (Space)" : "Play (Space)"}
                        className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)] focus-visible:ring-offset-2 shrink-0"
                      >
                        {isPlaying ? (
                          <Pause className="w-5 h-5 sm:w-6 sm:h-6 fill-current" aria-hidden="true" />
                        ) : (
                          <Play
                            className="w-5 h-5 sm:w-6 sm:h-6 fill-current translate-x-0.5"
                            aria-hidden="true"
                          />
                        )}
                      </motion.button>

                      <button
                        type="button"
                        disabled={
                          isFocusLocked ||
                          tunedRoomId !== null ||
                          phase === "loading-break" ||
                          currentIndex >= tracks.length - 1
                        }
                        onClick={() => handleStepBoothTrack(1)}
                        aria-label="Next track"
                        title="Next track"
                        className="w-9 h-9 rounded-full liquid-glass-control inline-flex items-center justify-center text-[var(--ps-ink)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                      >
                        <SkipForward className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="flex items-center justify-end gap-1.5 shrink-0">
                      <button
                        type="button"
                        aria-pressed={isMuted}
                        aria-label={isMuted ? "Unmute (M)" : "Mute (M)"}
                        title={isMuted ? "Unmute (M)" : "Mute (M)"}
                        onClick={toggleMute}
                        className={
                          isMuted
                            ? "w-9 h-9 rounded-full inline-flex items-center justify-center bg-red-500/15 text-red-600 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                            : "w-9 h-9 rounded-full inline-flex items-center justify-center liquid-glass-control text-[var(--ps-muted)] hover:text-[var(--ps-ink)] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                        }
                      >
                        {isMuted ? (
                          <VolumeX className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Volume2 className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>

                      <button
                        type="button"
                        aria-expanded={isBoothExtrasOpen}
                        aria-label="Notes & Booth Drawer"
                        onClick={() => {
                          vinylSfx.playSoftSwitch();
                          setIsBoothExtrasOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                      >
                        <PanelRightOpen className="w-3.5 h-3.5 text-[var(--ps-muted)] shrink-0" aria-hidden="true" />
                        <span>Notes</span>
                        {sleepMinutes > 0 && (
                          <span
                            aria-hidden="true"
                            className="w-1.5 h-1.5 rounded-full bg-[var(--ps-accent)]"
                          />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Compact Audio Spectrum Meter */}
                  <div className="pt-1">
                    <RetroEqualizerCanvas
                      audioElement={audioRef.current}
                      phase={phase}
                      isPlaying={isPlaying}
                      activeHostSlot={activeHostSlot}
                      activeHostName={activeHostName}
                      trackId={currentTrack?.id ?? null}
                      genre={currentTrack?.genre ?? ""}
                      reducedMotion={Boolean(prefersReducedMotion)}
                      palette={effectivePalette}
                      styleMode={studioSettings.eqStyle}
                      externalVolume={
                        activeTrackEngine === "youtube" ? ytLiveVolume : null
                      }
                      paused={studioView === "booth" && isFullscreenShowcase}
                    />
                  </div>
                </div>
              </section>

              {/* Right Companion Dock: Focus Timer (Top) + Horizontal Playing Next List */}
              <div className="lg:col-span-4 flex flex-col gap-5 min-w-0">
                <aside
                  aria-label="Study timer"
                  className="liquid-glass-surface rounded-[28px] overflow-hidden"
                >
                  <StudyTimerPanel
                    phase={studyTimerPhase}
                    selectedMinutes={studyMinutes}
                    remainingSeconds={studyRemainingSec}
                    lastEarnedCoins={lastEarnedCoins}
                    totalStudyMinutes={studentProfile.totalStudyMinutes}
                    completedSessions={studentProfile.completedSessions}
                    streakState={studentProfile.streakState}
                    sessions={studySessions}
                    courses={courses}
                    selectedCourseId={selectedCourseId}
                    coopPeerCount={coopPeerCount}
                    isSyncedToHost={Boolean(tunedRoomId && coopTimer)}
                    isSignedIn={Boolean(authUser)}
                    breakRitualEnabled={breakRitualEnabled}
                    breakRitualPhase={breakRitualPhase}
                    breakRemainingSec={breakRemainingSec}
                    onStartBreakRitual={handleStartBreakRitual}
                    onStartNextFocus={handleStartStudyTimer}
                    onSkipBreakRitual={handleSkipBreakRitual}
                    onSelectMinutes={handleSelectStudyMinutes}
                    onSelectCourse={setSelectedCourseId}
                    onAddCourse={handleAddCourse}
                    onDeleteCourse={handleDeleteCourse}
                    onStartTimer={handleStartStudyTimer}
                    onPauseTimer={handlePauseStudyTimer}
                    onResumeTimer={handleResumeStudyTimer}
                    onAbandonTimer={handleAbandonStudyTimer}
                    onResetCompleted={handleResetCompletedTimer}
                    onOpenShop={handleOpenShop}
                    onOpenStreaks={handleOpenStreaks}
                    onOpenWrapped={() => {
                      setWrappedSampleMode(false);
                      setIsWrappedOpen(true);
                    }}
                  />
                </aside>

                <section
                  aria-label="Playing next"
                  className="liquid-glass-surface rounded-[28px] p-4 sm:p-5 overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <h2 className="font-display text-sm font-semibold tracking-tight text-[var(--ps-ink)] whitespace-nowrap">
                      Playing Next
                    </h2>
                    <span className="text-[11px] font-mono tabular-nums text-[var(--ps-muted)] whitespace-nowrap">
                      {playingNextTracks.length > 0
                        ? `${playingNextTracks.length} queued${loopEnabled ? " · Loop" : ""}`
                        : autoDjEnabled
                          ? "Auto-DJ"
                          : "End of crate"}
                    </span>
                  </div>

                  {playingNextTracks.length > 0 ? (
                    <div
                      role="list"
                      aria-label="Upcoming tracks"
                      className="flex items-stretch gap-2.5 overflow-x-auto pb-1.5 studio-scroll snap-x snap-mandatory"
                    >
                      {playingNextTracks.map(({ track: nextItem, index: nextIdx }) => {
                        const playable = canPlayTrack(
                          nextItem,
                          studioSettings.youtubeFullSongs,
                        );
                        const canJump =
                          playable &&
                          !isFocusLocked &&
                          tunedRoomId === null &&
                          phase !== "loading-break";
                        const showThumb =
                          Boolean(nextItem.art) && !failedArtIds[nextItem.id];

                        return (
                          <button
                            key={`${nextItem.id}-${nextIdx}`}
                            type="button"
                            role="listitem"
                            disabled={!canJump}
                            onClick={() => handleSelectBoothTrack(nextIdx)}
                            title={
                              !playable
                                ? "No audio preview available"
                                : isFocusLocked
                                  ? "Track jumping is locked during focus timer"
                                  : tunedRoomId !== null
                                    ? "Synced to public booth"
                                    : `Play ${nextItem.title}`
                            }
                            className="w-[154px] shrink-0 snap-start rounded-2xl p-2.5 text-left bg-black/[0.035] dark:bg-white/[0.045] hover:bg-black/[0.065] dark:hover:bg-white/[0.08] disabled:hover:bg-black/[0.035] dark:disabled:hover:bg-white/[0.045] disabled:opacity-75 disabled:cursor-default transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                          >
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <div className="relative w-9 h-9 rounded-lg overflow-hidden bg-black/10 dark:bg-white/10 shrink-0 flex items-center justify-center">
                                {showThumb && nextItem.art ? (
                                  <img
                                    src={nextItem.art}
                                    alt=""
                                    referrerPolicy="no-referrer"
                                    style={
                                      isWinterGiftJacketImage(nextItem.art)
                                        ? WINTER_GIFT_JACKET_IMG_STYLE
                                        : undefined
                                    }
                                    onError={() =>
                                      setFailedArtIds((prev) => ({
                                        ...prev,
                                        [nextItem.id]: true,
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
                              <span className="text-[10px] font-mono tabular-nums font-semibold text-[var(--ps-muted)]">
                                {String(nextIdx + 1).padStart(2, "0")}
                              </span>
                            </div>

                            <p className="text-xs font-semibold text-[var(--ps-ink)] truncate leading-snug">
                              {nextItem.title}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[var(--ps-muted)] truncate">
                              {nextItem.artist}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--ps-muted)] py-1">
                      {isFetchingAutoDj
                        ? "Picking songs from your library…"
                        : autoDjEnabled
                          ? "Auto-DJ will queue songs from your library after this track."
                          : "Final track in this crate."}
                    </p>
                  )}
                </section>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Collapsible Slide-Over Booth Extras Drawer */}
      <AnimatePresence>
        {studioView === "booth" && isBoothExtrasOpen && !isFullscreenShowcase && (
          <div className="fixed inset-0 z-40 flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setIsBoothExtrasOpen(false)}
              className="absolute inset-0 bg-black/25 backdrop-blur-[2px]"
              aria-hidden="true"
            />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Booth Extras"
              initial={prefersReducedMotion ? false : { x: "100%" }}
              animate={{ x: 0 }}
              exit={prefersReducedMotion ? undefined : { x: "100%" }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-full max-w-md h-full liquid-glass-surface border-l border-[var(--ps-border)] shadow-2xl flex flex-col"
            >
              <div className="px-5 py-4 border-b border-[var(--ps-border)] flex items-center justify-between gap-3">
                <h2 className="font-display text-base font-semibold text-[var(--ps-ink)]">
                  Booth Extras
                </h2>
                <button
                  type="button"
                  aria-label="Close Booth Extras"
                  onClick={() => setIsBoothExtrasOpen(false)}
                  className="p-1.5 rounded-full liquid-glass-control text-[var(--ps-muted)] hover:text-[var(--ps-ink)]"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto studio-scroll p-5 space-y-6">
                {/* Playback & Studio Toggles */}
                <section aria-label="Booth controls" className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--ps-muted)] uppercase tracking-[0.1em]">
                      Playback
                    </span>
                    <div
                      role="radiogroup"
                      aria-label="Host banter cadence"
                      className="inline-flex items-center p-0.5 rounded-full obsidian-dock"
                    >
                      {(
                        [
                          { value: "every", label: "Every" },
                          { value: "three", label: "Every 3" },
                          { value: "chill", label: "Chill" },
                        ] as const
                      ).map((option) => {
                        const selected = banterMode === option.value;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            disabled={isFocusLocked}
                            onClick={() => {
                              if (isFocusLocked) return;
                              vinylSfx.playSoftSwitch();
                              setBanterMode(option.value);
                            }}
                            className={
                              selected
                                ? "px-2.5 py-1 rounded-full bg-white text-[#1E221F] text-[11px] font-semibold shadow-sm whitespace-nowrap shrink-0"
                                : "px-2.5 py-1 rounded-full text-white/80 hover:text-white disabled:opacity-45 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0"
                            }
                          >
                            {option.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      aria-pressed={autoDjEnabled}
                      onClick={toggleAutoDj}
                      className={
                        autoDjEnabled
                          ? "inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-2xl bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] text-xs font-semibold"
                          : "inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-2xl liquid-glass-control text-xs font-medium text-[var(--ps-ink)]"
                      }
                    >
                      <InfinityIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{isFetchingAutoDj ? "Auto-DJ…" : "Auto-DJ"}</span>
                    </button>

                    <button
                      type="button"
                      aria-pressed={loopEnabled}
                      onClick={toggleLoop}
                      className={
                        loopEnabled
                          ? "inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-2xl bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] text-xs font-semibold"
                          : "inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-2xl liquid-glass-control text-xs font-medium text-[var(--ps-ink)]"
                      }
                    >
                      <Repeat className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Loop Crate</span>
                    </button>

                    <button
                      type="button"
                      aria-pressed={sleepMinutes > 0}
                      onClick={cycleSleepTimer}
                      className={
                        sleepMinutes > 0
                          ? "inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-2xl bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] text-xs font-semibold"
                          : "inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-2xl liquid-glass-control text-xs font-medium text-[var(--ps-ink)]"
                      }
                    >
                      <Moon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      {sleepMinutes > 0 ? (
                        <span className="font-mono tabular-nums">
                          {Math.floor(sleepRemainingSec / 60)}:
                          {String(sleepRemainingSec % 60).padStart(2, "0")}
                        </span>
                      ) : (
                        <span>Sleep Timer</span>
                      )}
                    </button>

                    <button
                      type="button"
                      aria-pressed={sfxEnabled}
                      onClick={() => {
                        const next = !sfxEnabled;
                        setSfxEnabled(next);
                        vinylSfx.setEnabled(next);
                        if (next) vinylSfx.playSoftSwitch();
                      }}
                      className={
                        sfxEnabled
                          ? "inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-2xl bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] text-xs font-semibold"
                          : "inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-2xl liquid-glass-control text-xs font-medium text-[var(--ps-ink)]"
                      }
                    >
                      {sfxEnabled ? (
                        <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <VolumeX className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>Vinyl SFX</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsBoothExtrasOpen(false);
                        void toggleFullscreenShowcase();
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-2xl liquid-glass-control text-xs font-medium text-[var(--ps-ink)]"
                    >
                      <Maximize2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Full Screen</span>
                    </button>

                    <button
                      type="button"
                      disabled={isFocusLocked}
                      onClick={() => {
                        if (isFocusLocked) return;
                        vinylSfx.playSoftSwitch();
                        setIsBoothExtrasOpen(false);
                        setIsCustomizerOpen(true);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-2xl liquid-glass-control text-xs font-medium text-[var(--ps-ink)] disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Customize</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {tunedRoomId === null && (
                      <button
                        type="button"
                        onClick={() => {
                          vinylSfx.playSoftSwitch();
                          setIsShareRoomModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-ink)]"
                      >
                        <Share2 className="w-3.5 h-3.5 text-[var(--ps-muted)]" aria-hidden="true" />
                        <span>{liveRoomSession ? "Room" : "Invite"}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isFocusLocked || tunedRoomId !== null}
                      onClick={() => {
                        if (isFocusLocked || tunedRoomId !== null) return;
                        vinylSfx.playSoftSwitch();
                        setIsHostModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-ink)] disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <Users className="w-3.5 h-3.5 text-[var(--ps-muted)]" aria-hidden="true" />
                      <span>Hosts</span>
                    </button>

                    <button
                      type="button"
                      disabled={isFocusLocked}
                      onClick={() => {
                        if (isFocusLocked) return;
                        vinylSfx.playSoftSwitch();
                        setIsStationsModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-ink)] disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <Bookmark className="w-3.5 h-3.5 text-[var(--ps-muted)]" aria-hidden="true" />
                      <span>
                        {savedStations.length > 0
                          ? `Playlist (${Math.min(1, savedStations.length)}/1)`
                          : "Playlist"}
                      </span>
                    </button>

                    {tunedRoomId === null && (
                      <button
                        type="button"
                        disabled={isFocusLocked}
                        onClick={() => {
                          setIsBoothExtrasOpen(false);
                          handleOpenChooseTracks();
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full liquid-glass-control text-xs font-medium text-[var(--ps-ink)] disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[var(--ps-accent)]" aria-hidden="true" />
                        <span>Choose Tracks</span>
                      </button>
                    )}
                  </div>
                </section>

                {/* Host & Liner Notes */}
                <section
                  aria-label="Host liner notes"
                  className="pt-5 border-t border-[var(--ps-border)] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-semibold text-[var(--ps-ink)]">
                      Host Notes
                    </h3>
                    <span className="text-[11px] text-[var(--ps-muted)] truncate">
                      {(liveRoomSession || tunedRoomId) && liveListenerCount > 0
                        ? `${liveListenerCount} synced`
                        : effectiveShowName}
                    </span>
                  </div>

                  <div className="max-h-[210px] overflow-y-auto studio-scroll space-y-2.5 pr-1">
                    {ttsNotice && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs rounded-2xl liquid-glass-subtle px-3 py-2 text-[var(--ps-muted)]">
                        <span>{ttsNotice}</span>
                        {isDesktopApp && (
                          <button
                            type="button"
                            onClick={() => {
                              void (
                                window as Window & {
                                  airroomDesktop?: {
                                    openConfigFolder?: () => Promise<string>;
                                  };
                                }
                              ).airroomDesktop?.openConfigFolder?.();
                            }}
                            className="px-2.5 py-1 rounded-full liquid-glass-control text-[11px] font-medium text-[var(--ps-ink)] whitespace-nowrap shrink-0"
                          >
                            Open .env folder
                          </button>
                        )}
                      </div>
                    )}

                    {phase === "loading-break" ? (
                      <div className="py-5 text-center text-xs text-[var(--ps-muted)]">
                        {pauseStage === "post"
                          ? "Dropping the needle…"
                          : studioSettings.hostFormat === "solo"
                            ? `${hostA.name} at the mic…`
                            : `${hostA.name} & ${hostB.name} at the mic…`}
                      </div>
                    ) : turns.length > 0 ? (
                      <>
                        {turns.map((turn, idx) => {
                          const isTurnActive =
                            phase === "playing-break" && idx === activeTurnIndex;
                          const slot = resolveTurnSlot(turn, hosts);
                          return (
                            <div
                              key={`${idx}-${turn.host}`}
                              ref={(el) => {
                                turnRefs.current[idx] = el;
                              }}
                              className={`text-sm leading-relaxed transition-opacity ${
                                isTurnActive
                                  ? "opacity-100"
                                  : phase === "playing-break"
                                    ? "opacity-45"
                                    : "opacity-90"
                              }`}
                            >
                              <span
                                className={
                                  slot === "A"
                                    ? effectivePalette.isDarkAmbient
                                      ? "text-xs font-semibold text-amber-300 mr-2"
                                      : "text-xs font-semibold text-amber-700 mr-2"
                                    : effectivePalette.isDarkAmbient
                                      ? "text-xs font-semibold text-teal-300 mr-2"
                                      : "text-xs font-semibold text-teal-700 mr-2"
                                }
                              >
                                {turn.host}
                              </span>
                              <span className="text-[var(--ps-ink)]">
                                {turn.text}
                              </span>
                            </div>
                          );
                        })}

                        {breakSources.length > 0 && (
                          <div className="pt-2 border-t border-[var(--ps-border)] flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--ps-muted)]">
                            <span>Sources:</span>
                            {breakSources.map((source) => (
                              <a
                                key={source.url}
                                href={source.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="underline decoration-[var(--ps-accent)] underline-offset-2 hover:text-[var(--ps-ink)] rounded-sm"
                              >
                                {source.title}
                              </a>
                            ))}
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="py-5 text-center text-xs text-[var(--ps-muted)]">
                        {banterMode === "chill"
                          ? "Chill mode · Focus music only"
                          : "No notes yet"}
                      </div>
                    )}
                  </div>
                </section>

                {/* Request a Song */}
                <section
                  aria-label="Request a song"
                  className="pt-5 border-t border-[var(--ps-border)] space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-semibold text-[var(--ps-ink)]">
                      Request a Song
                    </h3>
                    <span className="text-[11px] text-[var(--ps-muted)]">
                      From your library ({ownedLibraryTrackCount})
                    </span>
                  </div>

                  {ownedLibraryTrackCount === 0 ? (
                    <p className="rounded-xl liquid-glass-subtle px-3 py-2.5 text-[11px] text-[var(--ps-muted)] leading-relaxed">
                      Your library is empty — collect albums in the Record Store
                      or finish a starter crate to request songs.
                    </p>
                  ) : (
                    <>
                      <div className="relative">
                        <Search
                          className="w-3.5 h-3.5 text-[var(--ps-muted)]/70 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
                          aria-hidden="true"
                        />
                        <input
                          type="text"
                          value={requestQuery}
                          onChange={(e) => setRequestQuery(e.target.value)}
                          placeholder="Search your library (song, artist, album)…"
                          aria-label="Search library for song or artist to request"
                          className="w-full rounded-xl liquid-glass-subtle pl-8 pr-3 py-2 text-xs text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                        />
                      </div>

                      <input
                        type="text"
                        value={requestNote}
                        onChange={(e) => setRequestNote(e.target.value)}
                        maxLength={120}
                        placeholder="Optional study note…"
                        aria-label="Optional study note"
                        className="w-full rounded-xl liquid-glass-subtle px-3 py-2 text-xs text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                      />

                      {requestQuery.trim().length >= 1 && (
                        <div className="rounded-xl overflow-hidden border border-[var(--ps-border)] divide-y divide-[var(--ps-border)] max-h-48 overflow-y-auto studio-scroll liquid-glass-surface">
                          {requestResults.length === 0 ? (
                            <p className="px-3 py-2.5 text-[11px] text-[var(--ps-muted)]">
                              No matching songs found in your library.
                            </p>
                          ) : (
                            requestResults.map((result) => (
                              <button
                                key={result.id}
                                type="button"
                                onClick={() => handleQueueRequestTrack(result)}
                                className="w-full px-3 py-2 flex items-center gap-2.5 text-left hover:bg-black/[0.04] transition-colors"
                              >
                                <div className="w-8 h-8 rounded-lg overflow-hidden liquid-glass-control shrink-0 flex items-center justify-center">
                                  {result.art ? (
                                    <img
                                      src={result.art}
                                      alt={`${result.title} cover`}
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <Disc3
                                      className="w-3.5 h-3.5 text-[var(--ps-muted)]/65"
                                      aria-hidden="true"
                                    />
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-medium text-[var(--ps-ink)] truncate">
                                    {result.title}
                                  </p>
                                  <p className="text-[11px] text-[var(--ps-muted)] truncate">
                                    {result.artist}
                                    {result.album ? ` · ${result.album}` : ""}
                                  </p>
                                </div>
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] text-[11px] font-semibold shrink-0">
                                  <Plus className="w-3 h-3" aria-hidden="true" />
                                  <span>Queue</span>
                                </span>
                              </button>
                            ))
                          )}
                        </div>
                      )}
                    </>
                  )}

                  {lastRequestedLabel && (
                    <p className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                      Queued: {lastRequestedLabel}
                    </p>
                  )}
                </section>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <HostSelectorModal
        open={isHostModalOpen}
        hosts={hosts}
        hostFormat={studioSettings.hostFormat}
        stationName={effectiveShowName}
        unlockedItems={unlockedItems}
        onClose={() => setIsHostModalOpen(false)}
        onApply={handleApplyHosts}
        onOpenShop={handleOpenShop}
      />

      <StudioCustomizerModal
        open={isCustomizerOpen}
        settings={studioSettings}
        playlistName={showName}
        unlockedItems={unlockedItems}
        onClose={() => setIsCustomizerOpen(false)}
        onApply={handleApplyStudioSettings}
        onOpenHostModal={() => {
          setIsCustomizerOpen(false);
          setIsHostModalOpen(true);
        }}
        onOpenShop={handleOpenShop}
      />

      <SavedStationsModal
        open={isStationsModalOpen}
        stations={savedStations}
        currentShowName={effectiveShowName}
        currentTrackCount={tracks.length}
        portableTrackCount={portableTrackCount}
        canSaveCustomPlaylist={!hasPickedStarterPlaylist}
        onClose={() => setIsStationsModalOpen(false)}
        onSaveCurrent={handleSaveCurrentStation}
        onLoadStation={handleLoadSavedStation}
        onShareStation={handleShareSavedStation}
        onShareCurrent={handleShareCurrentStation}
        onDeleteStation={handleDeleteSavedStation}
      />

      <PublicBoothModal
        open={isPublicBoothOpen}
        tunedRoomId={tunedRoomId}
        liveRoomId={liveRoomSession?.roomId ?? null}
        portableTrackCount={portableTrackCount}
        coopDisplayName={coopDisplayName}
        activeCourseTitle={activeCourse?.title ?? null}
        onChangeCoopDisplayName={setCoopDisplayName}
        onJoinRoom={(roomId) => void handleJoinPublicBooth(roomId)}
        onLeaveRoom={handleLeaveSyncedRoom}
        onOpenHostShare={() => setIsShareRoomModalOpen(true)}
        onClose={() => setIsPublicBoothOpen(false)}
      />

      <ShareRoomModal
        open={isShareRoomModalOpen}
        showName={effectiveShowName}
        portableTrackCount={portableTrackCount}
        liveRoomId={liveRoomSession?.roomId ?? null}
        liveListenerCount={liveListenerCount}
        isCreatingRoom={isCreatingRoom}
        onStartLiveRoom={handleStartLiveRoom}
        onStopLiveRoom={handleStopLiveRoom}
        onCreateSnapshotLink={handleCreateSnapshotLink}
        onClose={() => setIsShareRoomModalOpen(false)}
      />

      <PressingPickerModal
        open={isPressingPickerOpen}
        track={currentTrack}
        discInfo={currentDiscInfo as DiscArtMetadata | null}
        selectedVariant={currentTrack ? selectedPressings[currentTrack.id] ?? null : null}
        isLoadingDiscArt={isLoadingDiscArtTrackId === currentTrack?.id}
        allVariantsOverride={currentTrackPressingAccess.fiveTierData.all}
        unlockedTiers={currentTrackPressingAccess.unlockedTiers}
        isFullAlbum={currentTrackPressingAccess.isFullAlbum}
        onClose={() => setIsPressingPickerOpen(false)}
        onSelectVariant={(variant) => {
          if (currentTrack) handleSelectPressing(currentTrack.id, variant);
        }}
        onResetAuto={() => {
          if (currentTrack) handleResetPressing(currentTrack.id);
        }}
        onOpenStoreForAlbum={() => {
          setIsPressingPickerOpen(false);
          handleOpenShop();
        }}
      />

      <CassetteJCardModal
        open={isJCardOpen}
        stationName={effectiveShowName}
        stationFrequency={studioSettings.stationFrequency || "98.4 FM"}
        linerNote={jCardLinerNote}
        hostNames={
          studioSettings.hostFormat === "solo"
            ? hostA.name
            : `${hostA.name} & ${hostB.name}`
        }
        tracks={boothTracks}
        palette={effectivePalette}
        coverArtUrl={hasArt && currentTrack?.art ? currentTrack.art : null}
        onChangeLinerNote={setJCardLinerNote}
        onClose={() => setIsJCardOpen(false)}
      />

      {detachMode === "pip" &&
        pipContainer &&
        createPortal(
          <MiniBroadcastPlayer
            state={miniPlayerState}
            onAction={handleMiniAction}
            variant="window"
          />,
          pipContainer,
        )}

      {detachMode === "floating" && (
        <MiniBroadcastPlayer
          state={miniPlayerState}
          onAction={handleMiniAction}
          variant="floating"
        />
      )}

      <FullscreenShowcaseModal
        open={studioView === "booth" && isFullscreenShowcase}
        onExit={() => void exitFullscreenShowcase()}
        isNativeFullscreen={isNativeFullscreen}
        fullscreenBlockedByFrame={fullscreenBlockedByFrame}
        onRequestMonitorFullscreen={() => void requestMonitorFullscreen()}
        deckMode={studioSettings.deckMode}
        onChangeDeckMode={handleChangeDeckMode}
        vinylColorMode={effectiveVinylColorMode}
        discInfo={currentDiscInfo}
        variants={currentTrackPressingAccess.fiveTierData.all}
        selectedVariant={currentTrack ? selectedPressings[currentTrack.id] ?? null : null}
        isLoadingDiscArt={isLoadingDiscArtTrackId === currentTrack?.id}
        currentTrack={currentTrack}
        tracks={boothTracks}
        currentIndex={currentIndex}
        hasArt={hasArt}
        failedArtIds={failedArtIds}
        onArtError={(trackId) =>
          setFailedArtIds((prev) => ({
            ...prev,
            [trackId]: true,
          }))
        }
        palette={effectivePalette}
        themePreset={studioSettings.themePreset}
        glowColor={glowColor}
        isPlaying={isPlaying}
        isRecordSpinning={isRecordSpinning}
        isDiscPulledOut={isDiscPulledOut}
        phase={phase}
        stationName={effectiveShowName}
        stationFrequency={studioSettings.stationFrequency}
        stationTagline={studioSettings.stationTagline}
        hosts={hosts}
        hostFormat={studioSettings.hostFormat}
        banterMode={banterMode}
        activeHostSlot={activeHostSlot}
        activeHostName={activeHostName}
        turns={turns}
        activeTurnIndex={activeTurnIndex}
        currentTime={currentTime}
        duration={duration}
        progressPercent={progressPercent}
        subtitleParts={subtitleParts}
        statusLine={isFetchingAutoDj ? "Auto-DJ is picking songs from your library…" : notice ?? statusLine}
        isMuted={isMuted}
        prefersReducedMotion={Boolean(prefersReducedMotion)}
        cassetteSide={currentCassetteSide}
        isFlippingTape={isFlippingTape}
        isFocusLocked={isFocusLocked}
        studyRemainingSec={studyRemainingSec}
        unlockedItems={unlockedItems}
        showcaseMood={studioSettings.showcaseMood}
        onChangeShowcaseMood={(mood) =>
          handlePersistQuickSetting({ showcaseMood: mood })
        }
        showcaseDeskClock={studioSettings.showcaseDeskClock !== false}
        onToggleShowcaseDeskClock={(enabled) =>
          handlePersistQuickSetting({ showcaseDeskClock: enabled })
        }
        showFormat={studioSettings.showFormat ?? "hangout"}
        onOpenPressingPicker={() => {
          if (isFocusLocked) return;
          vinylSfx.playSoftSwitch();
          setIsPressingPickerOpen(true);
        }}
        onSelectVariant={(variant) => {
          if (currentTrack) handleSelectPressing(currentTrack.id, variant);
        }}
        onResetAuto={() => {
          if (currentTrack) handleResetPressing(currentTrack.id);
        }}
        onOpenJCard={() => {
          vinylSfx.playSoftSwitch();
          setIsJCardOpen(true);
        }}
        onTogglePlayPause={() => void handleTogglePlayPause()}
        onSeek={handleSeek}
        onToggleMute={toggleMute}
        onStepTrack={handleStepBoothTrack}
        canStepPrev={tunedRoomId === null && currentIndex > 0}
        canStepNext={tunedRoomId === null && currentIndex < tracks.length - 1}
      />

      <PreBoothTimerModal
        open={isPreBoothTimerOpen}
        showName={effectiveShowName}
        trackCount={tracks.length}
        selectedMinutes={studyMinutes}
        courses={courses}
        selectedCourseId={selectedCourseId}
        coopPeerCount={coopPeerCount}
        breakRitualEnabled={breakRitualEnabled}
        prefersReducedMotion={Boolean(prefersReducedMotion)}
        onSelectMinutes={handleSelectStudyMinutes}
        onSelectCourse={setSelectedCourseId}
        onAddCourse={handleAddCourse}
        onToggleBreakRitual={() => {
          vinylSfx.playSoftSwitch();
          setBreakRitualEnabled((prev) => !prev);
        }}
        onStartWithTimer={handleConfirmPreBoothTimer}
        onSkipTimer={handleSkipPreBoothTimer}
      />

      <StudyRewardModal
        reward={rewardPopupData}
        isSignedIn={Boolean(authUser)}
        prefersReducedMotion={Boolean(prefersReducedMotion)}
        onStampAlbumMilestone={handleStampAlbumMilestone}
        onStartBreakRitual={handleStartBreakRitual}
        onOpenShop={handleOpenShop}
        onOpenStreaks={handleOpenStreaks}
        onClose={() => setRewardPopupData(null)}
      />

      <WeeklyWrappedModal
        open={isWrappedOpen}
        summary={weeklyWrappedSummary}
        isSamplePreview={wrappedSampleMode}
        prefersReducedMotion={Boolean(prefersReducedMotion)}
        onClose={() => setIsWrappedOpen(false)}
        onSwitchToLive={() => setWrappedSampleMode(false)}
      />

      <WinterGiftModal
        album={winterGiftModalAlbum}
        prefersReducedMotion={Boolean(prefersReducedMotion)}
        onSpinInBooth={(giftAlbum) => {
          setWinterGiftModalAlbum(null);
          void handleLoadAlbumInBooth(giftAlbum);
        }}
        onViewShelf={() => {
          setWinterGiftModalAlbum(null);
          handleOpenShelf();
        }}
        onClose={() => setWinterGiftModalAlbum(null)}
      />

      <BetaVinylCreatorModal
        open={Boolean(betaCreatorMode)}
        mode={betaCreatorMode}
        isSubmitting={isMintingBetaVinyl}
        errorMessage={betaMintError}
        mintedAlbum={betaMintedAlbum}
        onMintCustomVinyl={(payload) => void handleMintBetaCustomVinyl(payload)}
        onCreateAnotherDev={() => {
          setBetaMintError(null);
          setBetaMintedAlbum(null);
        }}
        onSpinInBooth={(customAlbum) => {
          setBetaCreatorMode(null);
          setBetaMintedAlbum(null);
          setBetaMintError(null);
          void handleLoadAlbumInBooth(customAlbum);
        }}
        onViewShelf={() => {
          setBetaCreatorMode(null);
          setBetaMintedAlbum(null);
          setBetaMintError(null);
          handleOpenShelf();
        }}
        onClose={() => {
          if (isMintingBetaVinyl) return;
          setBetaCreatorMode(null);
          setBetaMintedAlbum(null);
          setBetaMintError(null);
        }}
      />

      <PlaylistDiscCreatorModal
        open={isPlaylistCreatorOpen}
        savedStations={savedStations}
        isSubmitting={isMintingPlaylistDisc}
        errorMessage={playlistMintError}
        mintedAlbum={playlistMintedAlbum}
        onMintPlaylistDisc={(payload) => void handleMintPlaylistDisc(payload)}
        onSpinInBooth={(customAlbum) => {
          setIsPlaylistCreatorOpen(false);
          setPlaylistMintedAlbum(null);
          setPlaylistMintError(null);
          void handleLoadAlbumInBooth(customAlbum);
        }}
        onViewShelf={() => {
          setIsPlaylistCreatorOpen(false);
          setPlaylistMintedAlbum(null);
          setPlaylistMintError(null);
          handleOpenShelf();
        }}
        onClose={() => {
          if (isMintingPlaylistDisc) return;
          setIsPlaylistCreatorOpen(false);
          setPlaylistMintedAlbum(null);
          setPlaylistMintError(null);
        }}
      />
        </>
      )}

      <BoothNoteLoadingScreen
        open={
          isBootWorkspaceLoading ||
          (Boolean(authUser) &&
            studioView === "booth" &&
            isInitialBoothLoading)
        }
        scene={initialBoothScene}
        showName={
          !isBootWorkspaceLoading &&
          Boolean(authUser) &&
          studioView === "booth" &&
          isInitialBoothLoading
            ? effectiveShowName
            : "AIRROOM"
        }
        hostLabel={
          !isBootWorkspaceLoading &&
          Boolean(authUser) &&
          studioView === "booth" &&
          isInitialBoothLoading
            ? studioSettings.hostFormat === "solo"
              ? hostA.name
              : `${hostA.name} & ${hostB.name}`
            : undefined
        }
        subtitle={
          isBootWorkspaceLoading
            ? !authReady
              ? "Connecting your quiet study desk"
              : "Loading your records, typography & audio"
            : null
        }
        openingTrackTitle={
          !isBootWorkspaceLoading && studioView === "booth"
            ? firstPlayableTrack?.title ?? tracks[0]?.title ?? null
            : null
        }
        openingTrackArtist={
          !isBootWorkspaceLoading && studioView === "booth"
            ? firstPlayableTrack?.artist ?? tracks[0]?.artist ?? null
            : null
        }
        tasks={isBootWorkspaceLoading ? bootLoadingTasks : boothLoadingTasks}
        prefersReducedMotion={Boolean(prefersReducedMotion)}
      />
    </div>
  );
}
