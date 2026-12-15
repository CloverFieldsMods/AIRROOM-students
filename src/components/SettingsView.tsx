import React, { useState } from "react";
import { motion } from "motion/react";
import {
  AlertCircle,
  BookOpen,
  Bookmark,
  Check,
  CloudRain,
  Coffee,
  Disc3,
  Flame,
  Headphones,
  Lock,
  LogIn,
  LogOut,
  SlidersHorizontal,
  Sparkles,
  Ticket,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  AMBIENT_CHANNELS,
  AMBIENT_MIX_PRESETS,
  hasAudibleAmbientChannel,
  type AmbientMixPreset,
} from "../lib/ambientAudio";
import { STUDIO_THEME_OPTIONS } from "../lib/studioSettings";
import { isThemeUnlocked } from "../lib/studentShop";
import { vinylSfx } from "../lib/sfx";
import type {
  AmbientChannelId,
  AmbientMixerConfig,
  ShopItemId,
  StudentAccountUser,
  StudentProfile,
  StudioSettings,
} from "../types";

interface SettingsViewProps {
  ambientConfig: AmbientMixerConfig;
  isWaitingForAudioGesture: boolean;
  onChangeAmbientConfig: (next: AmbientMixerConfig) => void;
  onUnlockAudioGesture: () => void;
  authUser: StudentAccountUser | null;
  studentProfile: StudentProfile;
  studioSettings: StudioSettings;
  unlockedItems: readonly ShopItemId[];
  savedStationsCount: number;
  isFocusLocked: boolean;
  prefersReducedMotion: boolean | null;
  onSignOut: () => void;
  onOpenCloudSignIn?: () => void;
  isSigningIn?: boolean;
  onApplyStudioSettings: (next: StudioSettings) => void;
  onOpenCustomizer: () => void;
  onOpenHosts: () => void;
  onOpenStations: () => void;
  onOpenShop: () => void;
  onOpenBooth: () => void;
  onTestSafetyPause?: () => void;
  onRedeemPromoCode?: (
    code: string,
  ) => Promise<{ ok: boolean; coinsAdded?: number; message: string }>;
}

const CHANNEL_ICONS: Record<
  AmbientChannelId,
  React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>
> = {
  rain: CloudRain,
  "coffee-shop": Coffee,
  "vinyl-crackle": Disc3,
  library: BookOpen,
  fireplace: Flame,
};

export const SettingsView: React.FC<SettingsViewProps> = ({
  ambientConfig,
  isWaitingForAudioGesture,
  onChangeAmbientConfig,
  onUnlockAudioGesture,
  authUser,
  studentProfile,
  studioSettings,
  unlockedItems,
  savedStationsCount,
  isFocusLocked,
  prefersReducedMotion,
  onSignOut,
  onOpenCloudSignIn,
  isSigningIn = false,
  onApplyStudioSettings,
  onOpenCustomizer,
  onOpenHosts,
  onOpenStations,
  onOpenShop,
  onOpenBooth,
  onTestSafetyPause,
  onRedeemPromoCode,
}) => {
  const [promoCodeDraft, setPromoCodeDraft] = useState("");
  const [isRedeemingPromo, setIsRedeemingPromo] = useState(false);
  const [promoFeedback, setPromoFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const handlePromoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = promoCodeDraft.trim();
    if (!cleaned || !onRedeemPromoCode || isRedeemingPromo) return;
    vinylSfx.playSoftSwitch();
    setIsRedeemingPromo(true);
    setPromoFeedback(null);
    try {
      const result = await onRedeemPromoCode(cleaned);
      setPromoFeedback({ ok: result.ok, message: result.message });
      if (result.ok) {
        setPromoCodeDraft("");
      }
    } catch (err) {
      setPromoFeedback({
        ok: false,
        message:
          err instanceof Error ? err.message : "Could not redeem promo code.",
      });
    } finally {
      setIsRedeemingPromo(false);
    }
  };

  const isMixerAudible = hasAudibleAmbientChannel(ambientConfig);
  const activeChannelCount = AMBIENT_CHANNELS.filter(
    (ch) =>
      ambientConfig.channels[ch.id]?.enabled &&
      (ambientConfig.channels[ch.id]?.volume ?? 0) > 0,
  ).length;

  const sfxMasterOn =
    studioSettings.sfxIntroEnabled ||
    studioSettings.sfxChimeEnabled ||
    studioSettings.sfxNeedleEnabled ||
    studioSettings.sfxSweepEnabled;

  const handleToggleMaster = () => {
    onUnlockAudioGesture();
    vinylSfx.playSoftSwitch();
    const nextEnabled = !ambientConfig.enabled;
    if (nextEnabled && activeChannelCount === 0) {
      // Turn on default rainy cafe starter blend if no channel was active
      onChangeAmbientConfig({
        ...ambientConfig,
        enabled: true,
        masterVolume:
          ambientConfig.masterVolume > 0.05 ? ambientConfig.masterVolume : 0.72,
        channels: {
          ...ambientConfig.channels,
          rain: { enabled: true, volume: 0.52 },
          "vinyl-crackle": { enabled: true, volume: 0.34 },
        },
      });
      return;
    }
    onChangeAmbientConfig({
      ...ambientConfig,
      enabled: nextEnabled,
    });
  };

  const handleMasterVolumeChange = (pct: number) => {
    onUnlockAudioGesture();
    const vol = Math.max(0, Math.min(1, pct / 100));
    onChangeAmbientConfig({
      ...ambientConfig,
      enabled: vol > 0 ? true : ambientConfig.enabled,
      masterVolume: vol,
    });
  };

  const handleToggleChannel = (id: AmbientChannelId) => {
    onUnlockAudioGesture();
    vinylSfx.playSoftSwitch();
    const current = ambientConfig.channels[id];
    const nextEnabled = !current.enabled;
    onChangeAmbientConfig({
      ...ambientConfig,
      enabled: nextEnabled ? true : ambientConfig.enabled,
      channels: {
        ...ambientConfig.channels,
        [id]: {
          enabled: nextEnabled,
          volume:
            nextEnabled && current.volume <= 0.02
              ? (AMBIENT_CHANNELS.find((c) => c.id === id)?.defaultVolume ?? 0.5)
              : current.volume,
        },
      },
    });
  };

  const handleChannelVolumeChange = (id: AmbientChannelId, pct: number) => {
    onUnlockAudioGesture();
    const vol = Math.max(0, Math.min(1, pct / 100));
    onChangeAmbientConfig({
      ...ambientConfig,
      enabled: vol > 0 ? true : ambientConfig.enabled,
      channels: {
        ...ambientConfig.channels,
        [id]: {
          enabled: vol > 0,
          volume: vol,
        },
      },
    });
  };

  const handleApplyPreset = (preset: AmbientMixPreset) => {
    onUnlockAudioGesture();
    vinylSfx.playSoftSwitch();
    const nextChannels = { ...ambientConfig.channels };
    for (const meta of AMBIENT_CHANNELS) {
      const presetVol = preset.channels[meta.id];
      if (typeof presetVol === "number") {
        nextChannels[meta.id] = { enabled: true, volume: presetVol };
      } else {
        nextChannels[meta.id] = {
          ...nextChannels[meta.id],
          enabled: false,
        };
      }
    }
    onChangeAmbientConfig({
      ...ambientConfig,
      enabled: true,
      masterVolume:
        ambientConfig.masterVolume > 0.1 ? ambientConfig.masterVolume : 0.75,
      channels: nextChannels,
    });
  };

  const handleMuteAllChannels = () => {
    vinylSfx.playSoftSwitch();
    onChangeAmbientConfig({
      ...ambientConfig,
      enabled: false,
    });
  };

  const displayName =
    authUser?.displayName ||
    authUser?.email?.split("@")[0] ||
    studentProfile.displayName ||
    "Student";
  const initialLetter = displayName.trim().charAt(0).toUpperCase() || "S";

  return (
    <motion.section
      key="settings-view"
      aria-label="Account and ambient audio settings"
      initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-6"
    >
      {/* Header Banner */}
      <div className="liquid-glass-surface rounded-[28px] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ps-muted)]">
            Preferences
          </p>
          <h1 className="mt-0.5 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--ps-ink)]">
            Settings
          </h1>
        </div>

        <button
          type="button"
          onClick={() => {
            vinylSfx.playSoftSwitch();
            onOpenBooth();
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
        >
          <Headphones className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Study Booth</span>
        </button>
      </div>

      {/* Main Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Ambient Background Audio Mixer */}
        <section
          aria-labelledby="ambient-mixer-heading"
          className="lg:col-span-7 liquid-glass-surface rounded-[28px] p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2
                id="ambient-mixer-heading"
                className="font-display text-lg sm:text-xl font-semibold text-[var(--ps-ink)]"
              >
                Ambient Audio
              </h2>
              <p className="mt-0.5 text-xs text-[var(--ps-muted)]">
                {!ambientConfig.enabled
                  ? "Off · Pauses in Booth"
                  : isWaitingForAudioGesture
                    ? "Tap to enable audio"
                    : !isMixerAudible
                      ? "Enable a channel"
                      : `${activeChannelCount} active · Pauses in Booth`}
              </p>
            </div>

            <button
              type="button"
              aria-pressed={ambientConfig.enabled}
              onClick={handleToggleMaster}
              className={
                ambientConfig.enabled
                  ? "inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] text-xs font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                  : "inline-flex items-center gap-1.5 px-4 py-2 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
              }
            >
              {ambientConfig.enabled ? (
                <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{ambientConfig.enabled ? "Ambient On" : "Ambient Off"}</span>
            </button>
          </div>

          {/* Master Volume Control */}
          <div className="rounded-2xl liquid-glass-subtle p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor="ambient-master-volume"
                className="text-xs font-semibold text-[var(--ps-ink)]"
              >
                Master Ambient Volume
              </label>
              <span className="text-xs font-mono tabular-nums font-semibold text-[var(--ps-ink)]">
                {Math.round(ambientConfig.masterVolume * 100)}%
              </span>
            </div>
            <input
              id="ambient-master-volume"
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(ambientConfig.masterVolume * 100)}
              onChange={(e) => handleMasterVolumeChange(Number(e.target.value))}
              aria-label="Master ambient background volume"
              className="w-full h-2 rounded-full cursor-pointer accent-[var(--ps-accent)]"
            />

            {/* Quick Interactive Mix Presets */}
            <div className="pt-2 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-[var(--ps-muted)] mr-1">
                Quick blends:
              </span>
              {AMBIENT_MIX_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleApplyPreset(preset)}
                  className="px-3 py-1.5 rounded-full liquid-glass-control text-[11px] font-medium text-[var(--ps-ink)] hover:border-[var(--ps-ink)]/25 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                >
                  {preset.label}
                </button>
              ))}
              {ambientConfig.enabled && (
                <button
                  type="button"
                  onClick={handleMuteAllChannels}
                  className="px-3 py-1.5 rounded-full liquid-glass-control text-[11px] font-medium text-[var(--ps-muted)] hover:text-[var(--ps-ink)] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                >
                  Silence All
                </button>
              )}
            </div>
          </div>

          {/* 5 Ambient Sound Channels */}
          <div className="space-y-2.5">
            {AMBIENT_CHANNELS.map((meta) => {
              const Icon = CHANNEL_ICONS[meta.id];
              const channelState = ambientConfig.channels[meta.id];
              const pct = Math.round((channelState?.volume ?? 0) * 100);
              const isChannelActive = Boolean(
                ambientConfig.enabled && channelState?.enabled && pct > 0,
              );

              return (
                <div
                  key={meta.id}
                  className={`rounded-2xl p-3.5 sm:p-4 transition-all border ${
                    isChannelActive
                      ? "bento-lavender border-[var(--ps-accent)]/35"
                      : "liquid-glass-subtle border-[var(--ps-border)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          isChannelActive
                            ? "bg-[var(--ps-accent)] text-[var(--ps-accent-ink)]"
                            : "liquid-glass-control text-[var(--ps-muted)]"
                        }`}
                      >
                        <Icon className="w-4 h-4" aria-hidden={true} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--ps-ink)] truncate">
                          {meta.label}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-xs font-mono tabular-nums text-[var(--ps-muted)] w-9 text-right">
                        {pct}%
                      </span>
                      <button
                        type="button"
                        aria-pressed={channelState?.enabled}
                        aria-label={`${meta.label} channel ${channelState?.enabled ? "on" : "off"}`}
                        onClick={() => handleToggleChannel(meta.id)}
                        className={
                          channelState?.enabled
                            ? "px-3 py-1 rounded-full bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                            : "px-3 py-1 rounded-full liquid-glass-control text-[11px] font-medium text-[var(--ps-muted)] hover:text-[var(--ps-ink)] whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                        }
                      >
                        {channelState?.enabled ? "On" : "Off"}
                      </button>
                    </div>
                  </div>

                  <div className="mt-3">
                    <input
                      id={`ambient-channel-${meta.id}`}
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={pct}
                      onChange={(e) =>
                        handleChannelVolumeChange(meta.id, Number(e.target.value))
                      }
                      aria-label={`${meta.label} volume percentage`}
                      className="w-full h-1.5 rounded-full cursor-pointer accent-[var(--ps-accent)]"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right Column: Account & More Studio Settings */}
        <div className="lg:col-span-5 space-y-5">
          {/* Student Account & Cloud Sync */}
          <section
            aria-labelledby="account-settings-heading"
            className="liquid-glass-surface rounded-[28px] p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="account-settings-heading"
                  className="font-display text-lg font-semibold text-[var(--ps-ink)]"
                >
                  Account
                </h2>
                <p className="mt-0.5 text-xs text-[var(--ps-muted)]">
                  {authUser?.uid === "guest"
                    ? "Local Guest Mode · Saved on this device"
                    : "Cloud Sync · Firebase"}
                </p>
              </div>
              {authUser && (
                <UserCheck
                  className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-1"
                  aria-hidden="true"
                />
              )}
            </div>

            <div className="rounded-2xl liquid-glass-subtle p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] font-display font-semibold text-sm flex items-center justify-center shrink-0">
                    {initialLetter}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--ps-ink)] truncate">
                      {displayName}
                    </p>
                    <p className="text-[11px] text-[var(--ps-muted)] truncate">
                      {authUser?.uid === "guest"
                        ? "Saved on this device"
                        : authUser?.email || "Synced student studio account"}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isFocusLocked}
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{authUser?.uid === "guest" ? "Switch Account" : "Sign Out"}</span>
                </button>
              </div>

              {authUser?.uid === "guest" && onOpenCloudSignIn && (
                <button
                  type="button"
                  disabled={isFocusLocked || isSigningIn}
                  onClick={onOpenCloudSignIn}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Sign in with Email for Cloud Sync</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl liquid-glass-subtle p-3">
                <p className="text-[11px] text-[var(--ps-muted)]">Coins</p>
                <p className="mt-0.5 text-base font-semibold font-mono tabular-nums text-[var(--ps-ink)]">
                  {studentProfile.coins.toLocaleString()}
                </p>
              </div>
              <div className="rounded-2xl liquid-glass-subtle p-3">
                <p className="text-[11px] text-[var(--ps-muted)]">Study Mins</p>
                <p className="mt-0.5 text-base font-semibold font-mono tabular-nums text-[var(--ps-ink)]">
                  {studentProfile.totalStudyMinutes.toLocaleString()}
                </p>
              </div>
              <div className="rounded-2xl liquid-glass-subtle p-3">
                <p className="text-[11px] text-[var(--ps-muted)]">Streak</p>
                <p className="mt-0.5 text-base font-semibold font-mono tabular-nums text-[var(--ps-ink)]">
                  {studentProfile.streakState.currentStreak}d
                </p>
              </div>
            </div>
          </section>

          {/* Promo Codes */}
          {onRedeemPromoCode && (
            <section
              aria-labelledby="promo-codes-heading"
              className="liquid-glass-surface rounded-[28px] p-5 sm:p-6 space-y-3.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2
                    id="promo-codes-heading"
                    className="font-display text-lg font-semibold text-[var(--ps-ink)]"
                  >
                    Promo Codes
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--ps-muted)]">
                    Redeem coin, custom crate, or exclusive vinyl codes.
                  </p>
                </div>
                <Ticket
                  className="w-4 h-4 text-[var(--ps-muted)] shrink-0 mt-1"
                  aria-hidden="true"
                />
              </div>

              <form onSubmit={handlePromoSubmit} className="flex items-center gap-2">
                <label htmlFor="settings-promo-code-input" className="sr-only">
                  Promo code
                </label>
                <input
                  id="settings-promo-code-input"
                  type="text"
                  value={promoCodeDraft}
                  onChange={(e) => setPromoCodeDraft(e.target.value)}
                  disabled={isFocusLocked || isRedeemingPromo}
                  placeholder="Enter promo code…"
                  autoComplete="off"
                  className="flex-1 min-w-0 rounded-full liquid-glass-subtle border border-[var(--ps-border)] px-4 py-2 text-xs text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/70 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                />
                <button
                  type="submit"
                  disabled={
                    isFocusLocked || isRedeemingPromo || !promoCodeDraft.trim()
                  }
                  className="px-4 py-2 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold shadow-sm disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
                >
                  {isRedeemingPromo ? "Checking…" : "Apply"}
                </button>
              </form>

              {promoFeedback && (
                <div
                  role="status"
                  className={
                    promoFeedback.ok
                      ? "rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-2"
                      : "rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-[var(--ps-ink)] flex items-center gap-2"
                  }
                >
                  {promoFeedback.ok ? (
                    <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertCircle
                      className="w-3.5 h-3.5 text-red-500 shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <span>{promoFeedback.message}</span>
                </div>
              )}
            </section>
          )}

          {/* More Studio & Booth Settings */}
          <section
            aria-labelledby="more-settings-heading"
            className="liquid-glass-surface rounded-[28px] p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="more-settings-heading"
                  className="font-display text-lg font-semibold text-[var(--ps-ink)]"
                >
                  Studio &amp; Playback
                </h2>
              </div>
              <Sparkles
                className="w-4 h-4 text-[var(--ps-muted)] shrink-0 mt-1"
                aria-hidden="true"
              />
            </div>

            {/* Theme Preset Quick Selector */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[var(--ps-muted)]">
                Workspace Theme
              </p>
              <div className="grid grid-cols-2 gap-2">
                {STUDIO_THEME_OPTIONS.slice(0, 4).map((theme) => {
                  const selected = studioSettings.themePreset === theme.id;
                  const unlocked = isThemeUnlocked(theme.id, unlockedItems);
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      disabled={isFocusLocked}
                      onClick={() => {
                        vinylSfx.playSoftSwitch();
                        if (!unlocked) {
                          onOpenShop();
                          return;
                        }
                        onApplyStudioSettings({
                          ...studioSettings,
                          themePreset: theme.id,
                        });
                      }}
                      className={`text-left p-2.5 rounded-2xl border transition-all disabled:opacity-45 disabled:cursor-not-allowed ${
                        selected
                          ? "bento-lavender border-[var(--ps-accent)]"
                          : "liquid-glass-subtle border-[var(--ps-border)] hover:border-[var(--ps-ink)]/25"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1">
                          {theme.swatches.map((hex) => (
                            <span
                              key={hex}
                              aria-hidden="true"
                              className="w-3 h-3 rounded-full border border-black/10"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                        {!unlocked && (
                          <Lock
                            className="w-3 h-3 text-[var(--ps-muted)] shrink-0"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <p className="mt-1.5 text-xs font-semibold text-[var(--ps-ink)] truncate">
                        {theme.label}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Toggles */}
            <div className="space-y-2">
              <div className="rounded-2xl liquid-glass-subtle p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--ps-ink)]">
                    YouTube Full Songs
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isFocusLocked}
                  aria-pressed={studioSettings.youtubeFullSongs}
                  onClick={() => {
                    vinylSfx.playSoftSwitch();
                    onApplyStudioSettings({
                      ...studioSettings,
                      youtubeFullSongs: !studioSettings.youtubeFullSongs,
                    });
                  }}
                  className={
                    studioSettings.youtubeFullSongs
                      ? "px-3 py-1 rounded-full bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] text-[11px] font-semibold whitespace-nowrap shrink-0"
                      : "px-3 py-1 rounded-full liquid-glass-control text-[11px] font-medium text-[var(--ps-muted)] whitespace-nowrap shrink-0"
                  }
                >
                  {studioSettings.youtubeFullSongs ? "On" : "Off"}
                </button>
              </div>

              <div className="rounded-2xl liquid-glass-subtle p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--ps-ink)]">
                    Vinyl &amp; UI SFX
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isFocusLocked}
                  aria-pressed={sfxMasterOn}
                  onClick={() => {
                    const nextVal = !sfxMasterOn;
                    if (nextVal) {
                      vinylSfx.setEnabled(true);
                      vinylSfx.playSoftSwitch();
                    }
                    onApplyStudioSettings({
                      ...studioSettings,
                      sfxIntroEnabled: nextVal,
                      sfxChimeEnabled: nextVal,
                      sfxNeedleEnabled: nextVal,
                      sfxSweepEnabled: nextVal,
                    });
                  }}
                  className={
                    sfxMasterOn
                      ? "px-3 py-1 rounded-full bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] text-[11px] font-semibold whitespace-nowrap shrink-0"
                      : "px-3 py-1 rounded-full liquid-glass-control text-[11px] font-medium text-[var(--ps-muted)] whitespace-nowrap shrink-0"
                  }
                >
                  {sfxMasterOn ? "On" : "Off"}
                </button>
              </div>

              <div className="rounded-2xl liquid-glass-subtle p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0 flex items-center gap-2">
                  <Headphones
                    className="w-3.5 h-3.5 text-[var(--ps-accent)] shrink-0"
                    aria-hidden="true"
                  />
                  <p className="text-xs font-semibold text-[var(--ps-ink)] truncate">
                    Headphone Safety Pause
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {onTestSafetyPause && (
                    <button
                      type="button"
                      onClick={() => {
                        vinylSfx.playSoftSwitch();
                        onTestSafetyPause();
                      }}
                      className="px-2.5 py-1 rounded-full liquid-glass-control text-[11px] font-medium text-[var(--ps-ink)] whitespace-nowrap"
                    >
                      Test
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isFocusLocked}
                    aria-pressed={studioSettings.headphoneSafetyEnabled}
                    onClick={() => {
                      vinylSfx.playSoftSwitch();
                      onApplyStudioSettings({
                        ...studioSettings,
                        headphoneSafetyEnabled: !studioSettings.headphoneSafetyEnabled,
                      });
                    }}
                    className={
                      studioSettings.headphoneSafetyEnabled
                        ? "px-3 py-1 rounded-full bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] text-[11px] font-semibold whitespace-nowrap shrink-0"
                        : "px-3 py-1 rounded-full liquid-glass-control text-[11px] font-medium text-[var(--ps-muted)] whitespace-nowrap shrink-0"
                    }
                  >
                    {studioSettings.headphoneSafetyEnabled ? "On" : "Off"}
                  </button>
                </div>
              </div>
            </div>

            {/* Audio Balance Sliders */}
            <div className="rounded-2xl liquid-glass-subtle p-3.5 space-y-3">
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label
                    htmlFor="settings-fade-seconds"
                    className="font-medium text-[var(--ps-ink)]"
                  >
                    Track Crossfade
                  </label>
                  <span className="font-mono tabular-nums text-[var(--ps-muted)]">
                    {studioSettings.fadeSeconds.toFixed(1)}s
                  </span>
                </div>
                <input
                  id="settings-fade-seconds"
                  type="range"
                  min={1}
                  max={6}
                  step={0.2}
                  disabled={isFocusLocked}
                  value={studioSettings.fadeSeconds}
                  onChange={(e) =>
                    onApplyStudioSettings({
                      ...studioSettings,
                      fadeSeconds: Number(e.target.value),
                    })
                  }
                  className="w-full h-1.5 rounded-full cursor-pointer accent-[var(--ps-accent)] disabled:opacity-45"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <label
                      htmlFor="settings-music-vol"
                      className="font-medium text-[var(--ps-ink)]"
                    >
                      Booth Music
                    </label>
                    <span className="font-mono tabular-nums text-[var(--ps-muted)]">
                      {Math.round(studioSettings.musicVolume * 100)}%
                    </span>
                  </div>
                  <input
                    id="settings-music-vol"
                    type="range"
                    min={30}
                    max={100}
                    step={5}
                    disabled={isFocusLocked}
                    value={Math.round(studioSettings.musicVolume * 100)}
                    onChange={(e) =>
                      onApplyStudioSettings({
                        ...studioSettings,
                        musicVolume: Number(e.target.value) / 100,
                      })
                    }
                    className="w-full h-1.5 rounded-full cursor-pointer accent-[var(--ps-accent)] disabled:opacity-45"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <label
                      htmlFor="settings-voice-vol"
                      className="font-medium text-[var(--ps-ink)]"
                    >
                      Host Voices
                    </label>
                    <span className="font-mono tabular-nums text-[var(--ps-muted)]">
                      {Math.round(studioSettings.voiceVolume * 100)}%
                    </span>
                  </div>
                  <input
                    id="settings-voice-vol"
                    type="range"
                    min={40}
                    max={100}
                    step={5}
                    disabled={isFocusLocked}
                    value={Math.round(studioSettings.voiceVolume * 100)}
                    onChange={(e) =>
                      onApplyStudioSettings({
                        ...studioSettings,
                        voiceVolume: Number(e.target.value) / 100,
                      })
                    }
                    className="w-full h-1.5 rounded-full cursor-pointer accent-[var(--ps-accent)] disabled:opacity-45"
                  />
                </div>
              </div>
            </div>

            {/* Deep Settings Launchers */}
            <div className="pt-1 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isFocusLocked}
                onClick={() => {
                  vinylSfx.playSoftSwitch();
                  onOpenCustomizer();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Full Studio Customizer</span>
              </button>

              <button
                type="button"
                disabled={isFocusLocked}
                onClick={() => {
                  vinylSfx.playSoftSwitch();
                  onOpenHosts();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
              >
                <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Host Personas</span>
              </button>

              <button
                type="button"
                disabled={isFocusLocked}
                onClick={() => {
                  vinylSfx.playSoftSwitch();
                  onOpenStations();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
              >
                <Bookmark className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Saved Playlist ({Math.min(1, savedStationsCount)}/1)
                </span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </motion.section>
  );
};

export default SettingsView;

