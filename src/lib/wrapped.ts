import { getDaysUntilExam } from "./courses";
import { getLocalDateKey } from "./recordStore";
import type {
  CollectedAlbum,
  StudentCourse,
  StudySessionRecord,
  StudyStreakState,
  WeeklyCourseBreakdownItem,
  WeeklyDayBucket,
  WeeklyWrappedAiInsights,
  WeeklyWrappedSummary,
} from "../types";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function formatHourWindow(hour: number | null): string {
  if (hour === null || !Number.isFinite(hour)) return "Anytime";
  if (hour >= 5 && hour < 12) return "Morning Desk (5a–12p)";
  if (hour >= 12 && hour < 17) return "Afternoon Sprint (12p–5p)";
  if (hour >= 17 && hour < 22) return "Evening Study (5p–10p)";
  return "Late Night Desk (10p–5a)";
}

export function aggregateWeeklyWrappedSummary(params: {
  sessions: readonly StudySessionRecord[];
  courses: readonly StudentCourse[];
  streakState?: StudyStreakState;
  collectedAlbums?: readonly CollectedAlbum[];
  now?: Date;
}): WeeklyWrappedSummary {
  const now = params.now ?? new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

  // Rolling 7 days: 6 days ago through today inclusive
  const buckets: WeeklyDayBucket[] = [];
  const bucketMap = new Map<string, WeeklyDayBucket>();
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(todayMidnight.getTime() - offset * 86_400_000);
    const key = getLocalDateKey(d);
    const bucket: WeeklyDayBucket = {
      dateKey: key,
      dayLabel: DAY_LABELS[d.getDay()] ?? "Day",
      minutes: 0,
      sessions: 0,
    };
    buckets.push(bucket);
    bucketMap.set(key, bucket);
  }

  const weekStartDate = new Date(todayMidnight.getTime() - 6 * 86_400_000);
  const weekEndDate = todayMidnight;
  const weekRangeLabel = `${weekStartDate.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  })} – ${weekEndDate.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  })}`;

  const prevKeys = new Set<string>();
  for (let offset = 13; offset >= 7; offset--) {
    const d = new Date(todayMidnight.getTime() - offset * 86_400_000);
    prevKeys.add(getLocalDateKey(d));
  }

  let totalMinutes = 0;
  let previousWeekMinutes = 0;
  let totalSessions = 0;
  let coinsEarned = 0;
  let coopMinutes = 0;
  let coopSessions = 0;

  const hourWeights = new Map<number, number>();
  const courseLookupById = new Map<string, StudentCourse>();
  const courseLookupByTitle = new Map<string, StudentCourse>();
  for (const c of params.courses) {
    courseLookupById.set(c.id, c);
    courseLookupByTitle.set(c.title.toLowerCase(), c);
  }

  const courseStats = new Map<string, WeeklyCourseBreakdownItem>();
  const albumStats = new Map<
    string,
    { title: string; artist: string; art: string | null; minutes: number; sessions: number }
  >();

  for (const session of params.sessions) {
    if (session.status !== "completed" || session.durationMinutes <= 0) continue;
    const completedDate = new Date(session.completedAtMs);
    const key = getLocalDateKey(completedDate);

    if (prevKeys.has(key)) {
      previousWeekMinutes += session.durationMinutes;
      continue;
    }

    const bucket = bucketMap.get(key);
    if (!bucket) continue;

    bucket.minutes += session.durationMinutes;
    bucket.sessions += 1;
    totalMinutes += session.durationMinutes;
    totalSessions += 1;
    coinsEarned += session.coinsEarned || session.durationMinutes * 2;

    if ((session.coopPeerCount ?? 0) >= 1 || session.coopRoomId) {
      coopMinutes += session.durationMinutes;
      coopSessions += 1;
    }

    const hr =
      typeof session.startedHour === "number" &&
      session.startedHour >= 0 &&
      session.startedHour <= 23
        ? session.startedHour
        : completedDate.getHours();
    hourWeights.set(hr, (hourWeights.get(hr) ?? 0) + session.durationMinutes);

    const matchedCourse =
      (session.courseId ? courseLookupById.get(session.courseId) : undefined) ??
      (session.courseTitle
        ? courseLookupByTitle.get(session.courseTitle.toLowerCase())
        : undefined);
    const courseLabel =
      session.courseTitle?.trim() || matchedCourse?.title || "General Study";
    const examDateIso = session.examDateIso ?? matchedCourse?.examDateIso ?? null;
    const existingCourse = courseStats.get(courseLabel.toLowerCase());
    if (existingCourse) {
      existingCourse.minutes += session.durationMinutes;
      existingCourse.sessions += 1;
      if (!existingCourse.examDateIso && examDateIso) {
        existingCourse.examDateIso = examDateIso;
        existingCourse.daysUntilExam = getDaysUntilExam(examDateIso, now);
      }
    } else {
      courseStats.set(courseLabel.toLowerCase(), {
        courseTitle: courseLabel,
        minutes: session.durationMinutes,
        sessions: 1,
        examDateIso,
        daysUntilExam: getDaysUntilExam(examDateIso, now),
      });
    }

    if (session.albumTitle?.trim()) {
      const aTitle = session.albumTitle.trim();
      const aArtist = session.albumArtist?.trim() || "Artist";
      const aKey = `${aTitle.toLowerCase()}::${aArtist.toLowerCase()}`;
      const matchedAlbum = (params.collectedAlbums ?? []).find(
        (a) =>
          (session.albumId && a.id === session.albumId) ||
          (a.title.toLowerCase() === aTitle.toLowerCase() &&
            a.artist.toLowerCase() === aArtist.toLowerCase()),
      );
      const existingAlbum = albumStats.get(aKey);
      if (existingAlbum) {
        existingAlbum.minutes += session.durationMinutes;
        existingAlbum.sessions += 1;
        if (!existingAlbum.art && matchedAlbum?.art) {
          existingAlbum.art = matchedAlbum.art;
        }
      } else {
        albumStats.set(aKey, {
          title: aTitle,
          artist: aArtist,
          art: matchedAlbum?.art ?? null,
          minutes: session.durationMinutes,
          sessions: 1,
        });
      }
    }
  }

  let peakHour: number | null = null;
  let bestHourWeight = -1;
  for (const [hr, weight] of hourWeights.entries()) {
    if (weight > bestHourWeight) {
      bestHourWeight = weight;
      peakHour = hr;
    }
  }

  const courses = Array.from(courseStats.values()).sort((a, b) => b.minutes - a.minutes);
  const topCourse = courses[0] ?? null;

  const albums = Array.from(albumStats.values()).sort((a, b) => b.minutes - a.minutes);
  const topAlbum = albums[0] ?? null;

  const upcomingExams = params.courses
    .map((c) => ({
      courseTitle: c.title,
      examDateIso: c.examDateIso,
      daysLeft: getDaysUntilExam(c.examDateIso, now),
    }))
    .filter(
      (item): item is { courseTitle: string; examDateIso: string; daysLeft: number } =>
        Boolean(item.examDateIso && item.daysLeft !== null && item.daysLeft >= 0),
    )
    .sort((a, b) => a.daysLeft - b.daysLeft)
    .slice(0, 4);

  return {
    weekRangeLabel,
    totalMinutes,
    previousWeekMinutes,
    totalSessions,
    coinsEarned,
    coopMinutes,
    coopSessions,
    currentStreak: params.streakState?.currentStreak ?? 0,
    peakWindowLabel: formatHourWindow(peakHour),
    peakHour,
    topCourse,
    courses,
    topAlbum,
    dailyBuckets: buckets,
    upcomingExams,
  };
}

export function buildSampleWrappedData(now = new Date()): {
  summary: WeeklyWrappedSummary;
  insights: WeeklyWrappedAiInsights;
} {
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const sampleMinutes = [45, 75, 50, 95, 60, 110, 85];
  const sampleSessions = [2, 3, 2, 3, 2, 4, 3];
  const dailyBuckets: WeeklyDayBucket[] = [];

  for (let i = 0; i < 7; i++) {
    const d = new Date(todayMidnight.getTime() - (6 - i) * 86_400_000);
    dailyBuckets.push({
      dateKey: getLocalDateKey(d),
      dayLabel: dayNames[d.getDay()] ?? "Day",
      minutes: sampleMinutes[i],
      sessions: sampleSessions[i],
    });
  }

  const weekStartDate = new Date(todayMidnight.getTime() - 6 * 86_400_000);
  const weekRangeLabel = `${weekStartDate.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  })} – ${todayMidnight.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  })}`;

  const examSoon = new Date(todayMidnight.getTime() + 4 * 86_400_000);
  const examLater = new Date(todayMidnight.getTime() + 9 * 86_400_000);
  const examSoonIso = getLocalDateKey(examSoon);
  const examLaterIso = getLocalDateKey(examLater);

  const summary: WeeklyWrappedSummary = {
    weekRangeLabel,
    totalMinutes: 520,
    previousWeekMinutes: 390,
    totalSessions: 19,
    coinsEarned: 1125,
    coopMinutes: 175,
    coopSessions: 6,
    currentStreak: 9,
    peakWindowLabel: "Evening Study (5p–10p)",
    peakHour: 20,
    topCourse: {
      courseTitle: "BIO 204 · Cell Biology",
      minutes: 245,
      sessions: 9,
      examDateIso: examSoonIso,
      daysUntilExam: 4,
    },
    courses: [
      {
        courseTitle: "BIO 204 · Cell Biology",
        minutes: 245,
        sessions: 9,
        examDateIso: examSoonIso,
        daysUntilExam: 4,
      },
      {
        courseTitle: "CS 310 · Systems",
        minutes: 175,
        sessions: 6,
        examDateIso: examLaterIso,
        daysUntilExam: 9,
      },
      {
        courseTitle: "PHIL 118 · Ethics",
        minutes: 100,
        sessions: 4,
        examDateIso: null,
        daysUntilExam: null,
      },
    ],
    topAlbum: {
      title: "In Rainbows",
      artist: "Radiohead",
      art: null,
      minutes: 210,
      sessions: 8,
    },
    dailyBuckets,
    upcomingExams: [
      { courseTitle: "BIO 204 · Cell Biology", examDateIso: examSoonIso, daysLeft: 4 },
      { courseTitle: "CS 310 · Systems", examDateIso: examLaterIso, daysLeft: 9 },
    ],
  };

  const insights: WeeklyWrappedAiInsights = {
    headline: "520 focused minutes — your sharpest week yet.",
    archetypeTitle: "Evening Vinyl Scholar",
    archetypeTagline: "You hit peak clarity after 5 PM with steady albums and shared desk blocks.",
    momentumNote:
      "You jumped +33% over last week (390m to 520m) and stacked 6 Co-Op study blocks along the way.",
    examStrategyTip:
      "With BIO 204 4 days away, convert tomorrow's 8 PM peak slot into a 45m active-recall sprint.",
    soundtrackReflection:
      "Radiohead's In Rainbows anchored 8 straight blocks, keeping transitions calm between chapters.",
    nextWeekGoal: "Hold a 14-day streak and log 3 more Co-Op blocks before exam day.",
  };

  return { summary, insights };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 3,
): number {
  const words = text.split(/\s+/);
  let line = "";
  let currentY = y;
  let lineCount = 0;

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, currentY);
      line = words[i];
      currentY += lineHeight;
      lineCount += 1;
      if (lineCount >= maxLines - 1) {
        const remaining = [line, ...words.slice(i + 1)].join(" ");
        let trimmed = remaining;
        while (ctx.measureText(`${trimmed}…`).width > maxWidth && trimmed.length > 4) {
          trimmed = trimmed.slice(0, -1);
        }
        ctx.fillText(trimmed === remaining ? remaining : `${trimmed}…`, x, currentY);
        return currentY + lineHeight;
      }
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, currentY);
    currentY += lineHeight;
  }
  return currentY;
}

export async function exportWrappedCardPng(
  summary: WeeklyWrappedSummary,
  insights: WeeklyWrappedAiInsights | null,
): Promise<void> {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas export unavailable in this browser.");

  // Warm Campus Desk paper background
  ctx.fillStyle = "#F6F3EC";
  ctx.fillRect(0, 0, width, height);

  // Subtle paper vignette
  const grad = ctx.createRadialGradient(540, 120, 40, 540, 450, 760);
  grad.addColorStop(0, "rgba(46, 111, 94, 0.08)");
  grad.addColorStop(1, "rgba(246, 243, 236, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Archival outer frame
  ctx.strokeStyle = "#DED8C8";
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 42, 42, width - 84, height - 84, 34);
  ctx.stroke();

  // Header label & date range
  ctx.fillStyle = "#2E6F5E";
  ctx.font = "600 22px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("AIRROOM WEEKLY WRAPPED", 84, 116);

  ctx.fillStyle = "#6B655E";
  ctx.textAlign = "right";
  ctx.fillText(summary.weekRangeLabel.toUpperCase(), width - 84, 116);
  ctx.textAlign = "left";

  // Headline
  ctx.fillStyle = "#1B1E1B";
  ctx.font = "700 54px Georgia, 'Times New Roman', serif";
  const nextY = wrapCanvasText(
    ctx,
    insights?.headline || `${summary.totalMinutes} minutes of quiet focus.`,
    84,
    194,
    width - 168,
    66,
    2,
  );

  // Primary KPI row (3 archival cards)
  const kpiTop = Math.max(300, nextY + 24);
  const cardW = (width - 168 - 40) / 3;
  const kpis = [
    { label: "FOCUS TIME", value: `${summary.totalMinutes}m` },
    { label: "SESSIONS", value: `${summary.totalSessions}` },
    { label: "STREAK", value: `${summary.currentStreak}d` },
  ];
  kpis.forEach((item, idx) => {
    const x = 84 + idx * (cardW + 20);
    ctx.fillStyle = "#EFECE3";
    drawRoundedRect(ctx, x, kpiTop, cardW, 142, 22);
    ctx.fill();
    ctx.strokeStyle = "#E1DAC9";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#6B655E";
    ctx.font = "600 18px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(item.label, x + 28, kpiTop + 48);

    ctx.fillStyle = "#1B1E1B";
    ctx.font = "700 52px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(item.value, x + 28, kpiTop + 110);
  });

  // 7-Day Rhythm Bar Chart Box
  const chartY = kpiTop + 174;
  ctx.fillStyle = "#FCFBF8";
  drawRoundedRect(ctx, 84, chartY, width - 168, 280, 26);
  ctx.fill();
  ctx.strokeStyle = "#E1DAC9";
  ctx.stroke();

  ctx.fillStyle = "#6B655E";
  ctx.font = "600 18px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("7-DAY STUDY RHYTHM", 116, chartY + 46);
  ctx.textAlign = "right";
  ctx.fillText(summary.peakWindowLabel.toUpperCase(), width - 116, chartY + 46);
  ctx.textAlign = "left";

  const maxMin = Math.max(30, ...summary.dailyBuckets.map((b) => b.minutes));
  const barAreaW = width - 240;
  const colW = barAreaW / 7;
  summary.dailyBuckets.forEach((b, i) => {
    const bx = 120 + i * colW + (colW - 56) / 2;
    const maxBarH = 126;
    const bh = b.minutes > 0 ? Math.max(14, Math.round((b.minutes / maxMin) * maxBarH)) : 8;
    const by = chartY + 216 - bh;
    ctx.fillStyle = b.minutes > 0 ? "#2E6F5E" : "#E6E0D2";
    drawRoundedRect(ctx, bx, by, 56, bh, 12);
    ctx.fill();

    ctx.fillStyle = "#1B1E1B";
    ctx.font = "600 17px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "center";
    if (b.minutes > 0) {
      ctx.fillText(`${b.minutes}m`, bx + 28, by - 10);
    }
    ctx.fillStyle = "#6B655E";
    ctx.fillText(b.dayLabel, bx + 28, chartY + 248);
  });
  ctx.textAlign = "left";

  // Top Course & Top Vinyl Shelf Strip
  const detailY = chartY + 312;
  const halfW = (width - 168 - 24) / 2;

  ctx.fillStyle = "#EFECE3";
  drawRoundedRect(ctx, 84, detailY, halfW, 180, 22);
  ctx.fill();
  ctx.fillStyle = "#6B655E";
  ctx.font = "600 18px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("TOP COURSE", 112, detailY + 46);
  ctx.fillStyle = "#1B1E1B";
  ctx.font = "700 30px Georgia, serif";
  wrapCanvasText(
    ctx,
    summary.topCourse ? summary.topCourse.courseTitle : "Open Study",
    112,
    detailY + 94,
    halfW - 56,
    36,
    2,
  );
  ctx.fillStyle = "#2E6F5E";
  ctx.font = "600 20px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(
    summary.topCourse
      ? `${summary.topCourse.minutes}m · ${summary.topCourse.sessions} blocks`
      : `${summary.coopSessions} Co-Op blocks`,
    112,
    detailY + 154,
  );

  ctx.fillStyle = "#EFECE3";
  drawRoundedRect(ctx, 84 + halfW + 24, detailY, halfW, 180, 22);
  ctx.fill();
  ctx.fillStyle = "#6B655E";
  ctx.font = "600 18px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("MOST SPUN RECORD", 112 + halfW + 24, detailY + 46);
  ctx.fillStyle = "#1B1E1B";
  ctx.font = "700 30px Georgia, serif";
  wrapCanvasText(
    ctx,
    summary.topAlbum ? summary.topAlbum.title : "Student Vinyl Deck",
    112 + halfW + 24,
    detailY + 94,
    halfW - 56,
    36,
    2,
  );
  ctx.fillStyle = "#C6822E";
  ctx.font = "600 20px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(
    summary.topAlbum ? summary.topAlbum.artist : `${summary.coinsEarned} coins earned`,
    112 + halfW + 24,
    detailY + 154,
  );

  // Archetype Footer Card (Walnut-inspired dark stamp panel)
  const footerY = detailY + 212;
  ctx.fillStyle = "#1F2421";
  drawRoundedRect(ctx, 84, footerY, width - 168, 220, 26);
  ctx.fill();

  ctx.fillStyle = "#A7D7C5";
  ctx.font = "600 18px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("STUDY ARCHETYPE", 118, footerY + 50);

  ctx.fillStyle = "#FCFBF8";
  ctx.font = "700 40px Georgia, serif";
  ctx.fillText(
    insights?.archetypeTitle || "Steady Desk Scholar",
    118,
    footerY + 104,
  );

  ctx.fillStyle = "rgba(252, 251, 248, 0.82)";
  ctx.font = "400 24px system-ui, -apple-system, sans-serif";
  wrapCanvasText(
    ctx,
    insights?.archetypeTagline ||
      insights?.momentumNote ||
      `${summary.totalMinutes}m logged across ${summary.totalSessions} focused sessions.`,
    118,
    footerY + 148,
    width - 236,
    32,
    2,
  );

  // Signature line
  ctx.fillStyle = "#6B655E";
  ctx.font = "600 18px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("AIRROOM FOR STUDENTS", 84, height - 68);
  ctx.textAlign = "right";
  ctx.fillText(`${summary.coinsEarned} COINS`, width - 84, height - 68);
  ctx.textAlign = "left";

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), "image/png"),
  );
  if (!blob) throw new Error("Could not generate PNG card.");
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `airroom-weekly-wrapped-${getLocalDateKey(new Date())}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
