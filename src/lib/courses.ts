import type { SleeveMilestoneStamp, StudentCourse } from "../types";

export const COURSE_COLOR_PALETTE: Array<{
  name: string;
  dot: string;
  tint: string;
  ink: string;
}> = [
  { name: "Sage", dot: "#2E6F5E", tint: "rgba(46, 111, 94, 0.14)", ink: "#1F5144" },
  { name: "Ochre", dot: "#C6822E", tint: "rgba(198, 130, 46, 0.15)", ink: "#8C5819" },
  { name: "Slate", dot: "#334155", tint: "rgba(51, 65, 85, 0.14)", ink: "#1E293B" },
  { name: "Cobalt", dot: "#2563EB", tint: "rgba(37, 99, 235, 0.13)", ink: "#1D4ED8" },
  { name: "Plum", dot: "#7C3AED", tint: "rgba(124, 58, 237, 0.13)", ink: "#6D28D9" },
  { name: "Terracotta", dot: "#C2410C", tint: "rgba(194, 65, 12, 0.14)", ink: "#9A3412" },
];

export function getCourseColorToken(colorIndex: number | undefined) {
  const safe =
    typeof colorIndex === "number" && Number.isFinite(colorIndex)
      ? Math.abs(Math.floor(colorIndex)) % COURSE_COLOR_PALETTE.length
      : 0;
  return COURSE_COLOR_PALETTE[safe];
}

export function sanitizeCourseExamDate(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const parsed = new Date(`${trimmed}T12:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : trimmed;
}

export function sanitizeStudentCourses(raw: unknown): StudentCourse[] {
  if (!Array.isArray(raw)) return [];
  const out: StudentCourse[] = [];
  const seenIds = new Set<string>();
  const seenTitles = new Set<string>();

  for (let i = 0; i < raw.length && out.length < 24; i++) {
    const item = raw[i] as Partial<StudentCourse> | null;
    if (!item || typeof item !== "object") continue;
    const title =
      typeof item.title === "string"
        ? item.title.replace(/\s+/g, " ").trim().slice(0, 48)
        : "";
    if (!title) continue;
    const titleLower = title.toLowerCase();
    if (seenTitles.has(titleLower)) continue;
    seenTitles.add(titleLower);

    const rawId =
      typeof item.id === "string" && item.id.trim()
        ? item.id.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48)
        : `course-${i + 1}`;
    const id = seenIds.has(rawId) || !rawId ? `course-${out.length + 1}-${Date.now().toString(36)}` : rawId;
    seenIds.add(id);

    const colorIndex =
      typeof item.colorIndex === "number" && Number.isFinite(item.colorIndex)
        ? Math.abs(Math.floor(item.colorIndex)) % COURSE_COLOR_PALETTE.length
        : out.length % COURSE_COLOR_PALETTE.length;

    out.push({
      id,
      code:
        typeof item.code === "string" && item.code.trim()
          ? item.code.trim().slice(0, 16)
          : title.slice(0, 12),
      title,
      examDateIso: sanitizeCourseExamDate(item.examDateIso),
      colorIndex,
      createdAtMs:
        typeof item.createdAtMs === "number" && Number.isFinite(item.createdAtMs)
          ? Math.floor(item.createdAtMs)
          : Date.now(),
    });
  }
  return out;
}

export function getDaysUntilExam(
  examDateIso: string | null | undefined,
  now = new Date(),
): number | null {
  const clean = sanitizeCourseExamDate(examDateIso);
  if (!clean) return null;
  const [y, m, d] = clean.split("-").map(Number);
  const examMidnight = new Date(y, m - 1, d, 0, 0, 0, 0);
  const todayMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    0,
    0,
    0,
  );
  return Math.round((examMidnight.getTime() - todayMidnight.getTime()) / 86_400_000);
}

export function formatExamCountdownLabel(
  examDateIso: string | null | undefined,
  now = new Date(),
): string | null {
  const days = getDaysUntilExam(examDateIso, now);
  if (days === null) return null;
  if (days < 0) return null;
  if (days === 0) return "Exam today";
  if (days === 1) return "Exam tomorrow";
  if (days <= 6) return `Exam · ${days}d`;
  const [y, m, d] = (examDateIso as string).split("-").map(Number);
  const dateObj = new Date(y, m - 1, d);
  const shortDate = dateObj.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
  return `${shortDate} · ${days}d`;
}

export function sanitizeMilestoneStamps(raw: unknown): SleeveMilestoneStamp[] {
  if (!Array.isArray(raw)) return [];
  const out: SleeveMilestoneStamp[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < raw.length && out.length < 30; i++) {
    const item = raw[i] as Partial<SleeveMilestoneStamp> | null;
    if (!item || typeof item !== "object") continue;
    const courseTitle =
      typeof item.courseTitle === "string"
        ? item.courseTitle.trim().slice(0, 60)
        : "";
    if (!courseTitle) continue;
    const id =
      typeof item.id === "string" && item.id.trim()
        ? item.id.trim().slice(0, 64)
        : `stamp-${i}-${Date.now()}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      courseTitle,
      examDateIso: sanitizeCourseExamDate(item.examDateIso),
      durationMinutes:
        typeof item.durationMinutes === "number" && Number.isFinite(item.durationMinutes)
          ? Math.max(5, Math.min(180, Math.round(item.durationMinutes)))
          : 25,
      stampedAtMs:
        typeof item.stampedAtMs === "number" && Number.isFinite(item.stampedAtMs)
          ? Math.floor(item.stampedAtMs)
          : Date.now(),
      isCoOp: Boolean(item.isCoOp),
    });
  }
  return out;
}
