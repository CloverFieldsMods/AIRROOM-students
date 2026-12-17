export type LoadingTaskStatus = "pending" | "active" | "done";

export interface LoadingTaskItem {
  id: string;
  label: string;
  status: LoadingTaskStatus;
  weight?: number;
  detail?: string;
}

export interface LoadingStageSummary {
  percent: number;
  activeLabel: string | null;
  completedCount: number;
  totalCount: number;
  allDone: boolean;
}

export interface InspirationalQuote {
  text: string;
  author?: string;
}

export const INSPIRATIONAL_QUOTES: readonly InspirationalQuote[] = [
  {
    text: "Start before you feel completely ready. Momentum is built one quiet page at a time.",
  },
  {
    text: "It does not matter how slowly you go as long as you do not stop.",
    author: "Confucius",
  },
  {
    text: "Twenty-five focused minutes today beats four distracted hours waiting for inspiration.",
  },
  {
    text: "We are what we repeatedly do. Excellence, then, is not an act, but a habit.",
    author: "Will Durant",
  },
  {
    text: "You do not have to finish the whole syllabus tonight — just the section in front of you.",
  },
  {
    text: "Success is the sum of small efforts, repeated day in and day out.",
    author: "Robert Collier",
  },
  {
    text: "Put your phone face down, drop the needle, and give your future self one calm hour.",
  },
  {
    text: "Start where you are. Use what you have. Do what you can.",
    author: "Arthur Ashe",
  },
  {
    text: "Deep understanding comes from sitting with one hard idea five minutes longer.",
  },
  {
    text: "Nothing in life is to be feared, it is only to be understood.",
    author: "Marie Curie",
  },
  {
    text: "Every problem set you struggle through cleanly is one less surprise on exam day.",
  },
  {
    text: "Luck is what happens when preparation meets opportunity.",
    author: "Seneca",
  },
  {
    text: "Protect your attention like your favorite record — handle it gently and keep out the noise.",
  },
  {
    text: "The secret of getting ahead is getting started.",
    author: "Mark Twain",
  },
  {
    text: "Breathe out the rush. Slow, steady notes stay in memory long after cramming fades.",
  },
  {
    text: "Little by little, one travels far.",
    author: "J.R.R. Tolkien",
  },
  {
    text: "Clear desk, warm headphones, one real goal. Everything else can wait until the bell.",
  },
  {
    text: "Do the hard thing first while the room is quiet, then reward yourself with a proper break.",
  },
];

export function pickRandomQuoteIndex(
  randomFn = Math.random,
  total = INSPIRATIONAL_QUOTES.length,
): number {
  if (!Number.isFinite(total) || total <= 1) return 0;
  const raw = Math.floor(randomFn() * total);
  if (!Number.isFinite(raw) || raw < 0) return 0;
  if (raw >= total) return total - 1;
  return raw;
}

export function getNextQuoteIndex(
  currentIndex: number,
  total = INSPIRATIONAL_QUOTES.length,
): number {
  if (!Number.isFinite(total) || total <= 1) return 0;
  const normalized = Number.isFinite(currentIndex)
    ? ((Math.floor(currentIndex) % total) + total) % total
    : 0;
  return (normalized + 1) % total;
}

export function updateLoadingTask(
  tasks: readonly LoadingTaskItem[],
  id: string,
  status: LoadingTaskStatus,
  detail?: string,
): LoadingTaskItem[] {
  return tasks.map((task) =>
    task.id === id
      ? {
          ...task,
          status,
          ...(detail !== undefined ? { detail } : {}),
        }
      : task,
  );
}

export function computeLoadingProgress(tasks: readonly LoadingTaskItem[]): number {
  if (tasks.length === 0) return 0;
  const allDone = tasks.every((task) => task.status === "done");
  if (allDone) return 100;

  let totalWeight = 0;
  let earnedWeight = 0;

  for (const task of tasks) {
    const w =
      typeof task.weight === "number" && Number.isFinite(task.weight) && task.weight > 0
        ? task.weight
        : 1;
    totalWeight += w;
    if (task.status === "done") {
      earnedWeight += w;
    } else if (task.status === "active") {
      earnedWeight += w * 0.45;
    }
  }

  if (totalWeight <= 0) return 0;
  const rawPercent = Math.round((earnedWeight / totalWeight) * 100);
  // Never report 100% until every task is genuinely done
  return Math.max(0, Math.min(99, rawPercent));
}

export function getLoadingStageSummary(
  tasks: readonly LoadingTaskItem[],
): LoadingStageSummary {
  const totalCount = tasks.length;
  const completedCount = tasks.filter((task) => task.status === "done").length;
  const allDone = totalCount > 0 && completedCount === totalCount;
  const activeTask =
    tasks.find((task) => task.status === "active") ??
    tasks.find((task) => task.status === "pending") ??
    null;

  return {
    percent: computeLoadingProgress(tasks),
    activeLabel: activeTask ? activeTask.detail || activeTask.label : null,
    completedCount,
    totalCount,
    allDone,
  };
}

export async function waitForDocumentFonts(timeoutMs = 2000): Promise<void> {
  if (typeof document === "undefined") return;
  const fonts = document.fonts;
  if (!fonts?.ready) return;

  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    await Promise.race([
      fonts.ready.then(() => undefined),
      new Promise<void>((resolve) => {
        timer = globalThis.setTimeout(resolve, Math.max(100, timeoutMs));
      }),
    ]);
  } catch {
    // Font wait failures should never block startup
  } finally {
    if (timer !== null) {
      globalThis.clearTimeout(timer);
    }
  }
}

export async function preloadImageUrl(
  url: string | null | undefined,
  timeoutMs = 4500,
): Promise<boolean> {
  const cleanUrl = typeof url === "string" ? url.trim() : "";
  if (!cleanUrl || typeof Image === "undefined") {
    return false;
  }

  return new Promise<boolean>((resolve) => {
    let settled = false;
    const img = new Image();
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      globalThis.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(ok);
    };

    const timer = globalThis.setTimeout(() => {
      finish(false);
    }, Math.max(250, timeoutMs));

    img.referrerPolicy = "no-referrer";
    img.onload = () => {
      if (typeof img.decode === "function") {
        void img.decode().catch(() => undefined).finally(() => finish(true));
      } else {
        finish(true);
      }
    };
    img.onerror = () => {
      finish(false);
    };
    img.src = cleanUrl;

    if (img.complete && img.naturalWidth > 0) {
      finish(true);
    }
  });
}

export async function preloadImageUrls(
  urls: readonly (string | null | undefined)[],
  timeoutMs = 4500,
): Promise<void> {
  const unique = Array.from(
    new Set(
      urls
        .map((u) => (typeof u === "string" ? u.trim() : ""))
        .filter(Boolean),
    ),
  );
  if (unique.length === 0) return;
  await Promise.all(unique.map((url) => preloadImageUrl(url, timeoutMs)));
}
