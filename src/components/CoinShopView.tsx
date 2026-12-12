import React, { useState } from "react";
import { motion } from "motion/react";
import {
  CassetteTape,
  Check,
  Clock,
  Coins,
  Disc,
  Disc3,
  History,
  Infinity as InfinityIcon,
  Lock,
  LogIn,
  Mic,
  Palette,
  SlidersHorizontal,
  Sparkles,
  Users,
} from "lucide-react";
import {
  SHOP_CATEGORY_LABELS,
  STUDENT_SHOP_CATALOG,
} from "../lib/studentShop";
import { vinylSfx } from "../lib/sfx";
import type {
  ShopCategory,
  ShopItem,
  ShopItemId,
  StudentProfile,
  StudioSettings,
  StudySessionRecord,
} from "../types";

interface CoinShopViewProps {
  profile: StudentProfile;
  settings: StudioSettings;
  sessions: StudySessionRecord[];
  isSignedIn: boolean;
  isFocusLocked: boolean;
  isPurchasingId: ShopItemId | null;
  shopError: string | null;
  prefersReducedMotion: boolean;
  embedded?: boolean;
  onPurchaseItem: (item: ShopItem) => void;
  onEquipItem: (item: ShopItem) => void;
  onOpenBooth: () => void;
  onSignIn: () => void;
}

function getShopItemIcon(itemId: ShopItemId) {
  switch (itemId) {
    case "deck-cassette":
      return CassetteTape;
    case "deck-cd":
      return Disc;
    case "vinyl-colors":
    case "vinyl-special":
      return Disc3;
    case "theme-midnight":
    case "theme-daylight":
    case "visual-accents":
      return Palette;
    case "visual-eq":
      return SlidersHorizontal;
    case "ai-banter":
      return Mic;
    case "ai-orb":
      return Sparkles;
    case "ai-voices":
      return Users;
    case "ai-autodj":
      return InfinityIcon;
  }
}

function isItemCurrentlyEquipped(
  itemId: ShopItemId,
  settings: StudioSettings,
): boolean {
  switch (itemId) {
    case "deck-cassette":
      return settings.deckMode === "cassette";
    case "deck-cd":
      return settings.deckMode === "cd";
    case "vinyl-colors":
      return (
        settings.deckMode === "vinyl" &&
        ["ruby", "cobalt", "mint", "amber", "cream", "clear"].includes(
          settings.vinylColorMode,
        )
      );
    case "vinyl-special":
      return (
        settings.deckMode === "vinyl" &&
        (settings.vinylColorMode === "liquid" ||
          settings.vinylColorMode === "splatter")
      );
    case "theme-midnight":
      return settings.themePreset === "midnight-booth";
    case "theme-daylight":
      return (
        settings.themePreset === "warm-analog" ||
        settings.themePreset === "mint-studio"
      );
    case "visual-accents":
      return Boolean(settings.customAccent);
    case "visual-eq":
      return settings.eqStyle !== "bars";
    default:
      return false;
  }
}

function isEquippableItem(itemId: ShopItemId): boolean {
  return (
    itemId === "deck-cassette" ||
    itemId === "deck-cd" ||
    itemId === "vinyl-colors" ||
    itemId === "vinyl-special" ||
    itemId === "theme-midnight" ||
    itemId === "theme-daylight" ||
    itemId === "visual-accents" ||
    itemId === "visual-eq"
  );
}

export default function CoinShopView({
  profile,
  settings,
  sessions,
  isSignedIn,
  isFocusLocked,
  isPurchasingId,
  shopError,
  prefersReducedMotion,
  embedded = false,
  onPurchaseItem,
  onEquipItem,
  onOpenBooth,
  onSignIn,
}: CoinShopViewProps) {
  const [activeCategory, setActiveCategory] = useState<"all" | ShopCategory>(
    "all",
  );

  const filteredItems =
    activeCategory === "all"
      ? STUDENT_SHOP_CATALOG
      : STUDENT_SHOP_CATALOG.filter((item) => item.category === activeCategory);

  const catalogIds = new Set(STUDENT_SHOP_CATALOG.map((item) => item.id));
  const unlockedCount = profile.unlockedItems.filter((id) =>
    catalogIds.has(id),
  ).length;
  const totalCount = STUDENT_SHOP_CATALOG.length;

  return (
    <motion.section
      key="student-coin-shop"
      aria-label="Studio Cosmetics Shop"
      initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-6"
    >
      {/* Top Shop Summary */}
      {!embedded && (
        <>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[var(--ps-muted)]">
                Student Progression · {unlockedCount} of {totalCount} upgrades unlocked
              </p>
              <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--ps-ink)] leading-[1.1] [text-wrap:balance]">
                Studio Cosmetics &amp; Upgrades
              </h1>
              <p className="mt-2 text-sm text-[var(--ps-muted)] max-w-2xl">
                Complete timed study sessions in the Study Booth to earn 2 coins per minute. Unlock new music decks, visual themes, and AI radio tools.
              </p>
            </div>

            <div className="liquid-glass-surface rounded-2xl px-4 py-3 flex items-center gap-5 shrink-0">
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
                  Focus Logged
                </p>
                <p className="font-display text-xl font-semibold font-mono tabular-nums text-[var(--ps-ink)]">
                  {profile.totalStudyMinutes}m
                </p>
              </div>
            </div>
          </div>

          {!isSignedIn && (
            <div className="rounded-2xl liquid-glass-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs sm:text-sm text-[var(--ps-ink)]">
                <span className="font-semibold">Guest Mode active.</span>{" "}
                <span className="text-[var(--ps-muted)]">
                  Sign in with Google to save your coin balance, collection, and study history to the cloud.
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
                Study timer is active. Purchases and deck switching are locked until your session completes.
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
        </>
      )}

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Shop categories"
          className="inline-flex items-center gap-0.5 p-1 rounded-full obsidian-dock overflow-x-auto max-w-full"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === "all"}
            onClick={() => {
              vinylSfx.playSoftSwitch();
              setActiveCategory("all");
            }}
            className={
              activeCategory === "all"
                ? "px-3.5 py-1.5 rounded-full bg-white text-[#111318] text-xs font-semibold shadow-sm whitespace-nowrap shrink-0"
                : "px-3.5 py-1.5 rounded-full text-xs font-medium text-white/75 hover:text-white transition-colors whitespace-nowrap shrink-0"
            }
          >
            All Upgrades
          </button>
          {SHOP_CATEGORY_LABELS.map((cat) => {
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  vinylSfx.playSoftSwitch();
                  setActiveCategory(cat.id);
                }}
                className={
                  active
                    ? "px-3.5 py-1.5 rounded-full bg-white text-[#111318] text-xs font-semibold shadow-sm whitespace-nowrap shrink-0"
                    : "px-3.5 py-1.5 rounded-full text-xs font-medium text-white/75 hover:text-white transition-colors whitespace-nowrap shrink-0"
                }
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onOpenBooth}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] whitespace-nowrap shrink-0"
        >
          <Clock className="w-3.5 h-3.5 text-[var(--ps-muted)]" aria-hidden="true" />
          <span>Earn Coins in Study Booth</span>
        </button>
      </div>

      {/* Shop Catalog Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredItems.map((item) => {
          const unlocked = profile.unlockedItems.includes(item.id);
          const equipped = unlocked && isItemCurrentlyEquipped(item.id, settings);
          const equippable = isEquippableItem(item.id);
          const canAfford = profile.coins >= item.price;
          const busy = isPurchasingId === item.id;
          const Icon = getShopItemIcon(item.id);
          const categoryMeta = SHOP_CATEGORY_LABELS.find(
            (c) => c.id === item.category,
          );

          return (
            <article
              key={item.id}
              className="liquid-glass-surface rounded-[24px] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="w-10 h-10 rounded-2xl liquid-glass-subtle flex items-center justify-center text-[var(--ps-ink)] shrink-0">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>

                  {item.previewSwatches && item.previewSwatches.length > 0 && (
                    <div className="flex items-center gap-1 pt-1" aria-hidden="true">
                      {item.previewSwatches.map((hex) => (
                        <span
                          key={hex}
                          className="w-3.5 h-3.5 rounded-full border border-black/10"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <p className="text-[11px] font-medium text-[var(--ps-muted)]">
                    {categoryMeta?.label}
                  </p>
                  <h2 className="mt-0.5 font-display text-base font-semibold text-[var(--ps-ink)]">
                    {item.title}
                  </h2>
                  <p className="mt-1.5 text-xs text-[var(--ps-muted)] leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--ps-border)] flex items-center justify-between gap-3">
                {unlocked ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Unlocked</span>
                    </span>

                    {equippable ? (
                      <button
                        type="button"
                        disabled={isFocusLocked || equipped}
                        onClick={() => {
                          vinylSfx.playSoftSwitch();
                          onEquipItem(item);
                        }}
                        className={
                          equipped
                            ? "px-3.5 py-1.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold whitespace-nowrap shrink-0 cursor-default"
                            : "px-3.5 py-1.5 rounded-full liquid-glass-control text-xs font-semibold text-[var(--ps-ink)] disabled:opacity-45 whitespace-nowrap shrink-0"
                        }
                      >
                        {equipped ? "Equipped" : "Equip"}
                      </button>
                    ) : (
                      <span className="text-xs font-medium text-[var(--ps-muted)] whitespace-nowrap">
                        Active in studio
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums font-semibold text-[var(--ps-ink)]">
                      <Coins className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                      <span>{item.price} coins</span>
                    </span>

                    <button
                      type="button"
                      disabled={isFocusLocked || !canAfford || busy}
                      onClick={() => {
                        vinylSfx.playSoftSwitch();
                        onPurchaseItem(item);
                      }}
                      className="px-4 py-1.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                    >
                      {busy
                        ? "Unlocking…"
                        : canAfford
                          ? "Buy Upgrade"
                          : `Need ${item.price - profile.coins} more`}
                    </button>
                  </>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Recent Study History */}
      <section
        aria-label="Recent study sessions"
        className="liquid-glass-surface rounded-[24px] p-5 sm:p-6 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[var(--ps-muted)]" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-[var(--ps-ink)]">
              Recent Study Sessions
            </h2>
          </div>
          <span className="text-xs font-mono tabular-nums text-[var(--ps-muted)]">
            {sessions.length} logged
          </span>
        </div>

        {sessions.length === 0 ? (
          <p className="text-xs text-[var(--ps-muted)] py-2">
            No completed study blocks yet. Start a focus timer in the Study Booth to earn your first coins.
          </p>
        ) : (
          <div className="divide-y divide-[var(--ps-border)]">
            {sessions.slice(0, 6).map((session) => (
              <div
                key={session.id}
                className="py-2.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-medium text-[var(--ps-ink)] font-mono tabular-nums">
                    {session.durationMinutes} min focus
                  </span>
                  <span aria-hidden="true" className="text-[var(--ps-muted)]">
                    ·
                  </span>
                  <span className="text-[var(--ps-muted)] truncate">
                    {new Date(session.completedAtMs).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
                <span className="font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                  +{session.coinsEarned} coins
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </motion.section>
  );
}
