import React, { useState } from "react";
import { BookOpen, Calendar, Plus, Trash2, X } from "lucide-react";
import {
  COURSE_COLOR_PALETTE,
  formatExamCountdownLabel,
  getCourseColorToken,
} from "../lib/courses";
import type { StudentCourse } from "../types";

interface CourseTagPickerProps {
  courses: readonly StudentCourse[];
  selectedCourseId: string | null;
  disabled?: boolean;
  onSelectCourse: (courseId: string | null) => void;
  onAddCourse: (title: string, examDateIso: string | null) => void;
  onDeleteCourse?: (courseId: string) => void;
}

export default function CourseTagPicker({
  courses,
  selectedCourseId,
  disabled = false,
  onSelectCourse,
  onAddCourse,
  onDeleteCourse,
}: CourseTagPickerProps) {
  const [adding, setAdding] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [examDateDraft, setExamDateDraft] = useState("");

  const selectedCourse =
    courses.find((c) => c.id === selectedCourseId) ?? null;

  const handleSaveNew = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = titleDraft.trim().slice(0, 48);
    if (!cleaned) return;
    onAddCourse(cleaned, examDateDraft.trim() || null);
    setTitleDraft("");
    setExamDateDraft("");
    setAdding(false);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--ps-muted)]">
          <BookOpen className="w-3 h-3" aria-hidden="true" />
          <span>Course Tag</span>
        </span>
        {!disabled && !adding && (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ps-accent)] hover:underline"
          >
            <Plus className="w-3 h-3" aria-hidden="true" />
            <span>Add Course</span>
          </button>
        )}
      </div>

      {adding ? (
        <form
          onSubmit={handleSaveNew}
          className="rounded-2xl liquid-glass-subtle p-3 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[var(--ps-ink)]">
              New Course
            </span>
            <button
              type="button"
              onClick={() => setAdding(false)}
              aria-label="Cancel adding course"
              className="text-[var(--ps-muted)] hover:text-[var(--ps-ink)]"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <input
            type="text"
            maxLength={48}
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            placeholder="Course (e.g. BIO 204)"
            aria-label="Course title"
            className="w-full rounded-xl liquid-glass-control px-3 py-1.5 text-xs text-[var(--ps-ink)] placeholder:text-[var(--ps-muted)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
          />

          <div className="flex items-center gap-2">
            <label
              htmlFor="course-exam-date-input"
              className="inline-flex items-center gap-1 text-[11px] text-[var(--ps-muted)] whitespace-nowrap"
            >
              <Calendar className="w-3 h-3" aria-hidden="true" />
              <span>Exam</span>
            </label>
            <input
              id="course-exam-date-input"
              type="date"
              value={examDateDraft}
              onChange={(e) => setExamDateDraft(e.target.value)}
              className="flex-1 min-w-0 rounded-xl liquid-glass-control px-2.5 py-1 text-[11px] font-mono text-[var(--ps-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-accent)]"
            />
            <button
              type="submit"
              disabled={!titleDraft.trim()}
              className="px-3 py-1.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-[var(--ps-accent-ink)] text-[11px] font-semibold disabled:opacity-40 whitespace-nowrap"
            >
              Save
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-1.5">
          {courses.length === 0 ? (
            <button
              type="button"
              disabled={disabled}
              onClick={() => setAdding(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full liquid-glass-control text-[11px] font-medium text-[var(--ps-muted)] hover:text-[var(--ps-ink)] disabled:opacity-45"
            >
              <Plus className="w-3 h-3" aria-hidden="true" />
              <span>Tag a course or exam</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onSelectCourse(null)}
                className={
                  selectedCourseId === null
                    ? "px-2.5 py-1 rounded-full bg-[var(--ps-ink)] text-[var(--ps-canvas)] text-[11px] font-semibold whitespace-nowrap"
                    : "px-2.5 py-1 rounded-full liquid-glass-control text-[11px] font-medium text-[var(--ps-muted)] hover:text-[var(--ps-ink)] disabled:opacity-45 whitespace-nowrap"
                }
              >
                General
              </button>

              {courses.map((course) => {
                const active = selectedCourseId === course.id;
                const token = getCourseColorToken(
                  course.colorIndex ?? COURSE_COLOR_PALETTE.length,
                );
                const examLabel = formatExamCountdownLabel(course.examDateIso);
                return (
                  <div key={course.id} className="inline-flex items-center gap-0.5">
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onSelectCourse(active ? null : course.id)}
                      className={
                        active
                          ? "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--ps-accent)] text-[var(--ps-accent-ink)] text-[11px] font-semibold disabled:opacity-75 whitespace-nowrap"
                          : "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full liquid-glass-control text-[11px] font-medium text-[var(--ps-ink)] disabled:opacity-45 whitespace-nowrap"
                      }
                    >
                      <span
                        aria-hidden="true"
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{
                          backgroundColor: active ? "currentColor" : token.dot,
                        }}
                      />
                      <span className="truncate max-w-[130px]">{course.title}</span>
                      {examLabel && (
                        <span className="opacity-75 font-mono text-[10px]">
                          · {examLabel}
                        </span>
                      )}
                    </button>
                    {active && !disabled && onDeleteCourse && selectedCourse && (
                      <button
                        type="button"
                        onClick={() => onDeleteCourse(course.id)}
                        aria-label={`Remove ${course.title}`}
                        className="w-6 h-6 rounded-full liquid-glass-control flex items-center justify-center text-[var(--ps-muted)] hover:text-red-600"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })}
            </>
          )}
        </div>
      )}
    </div>
  );
}
