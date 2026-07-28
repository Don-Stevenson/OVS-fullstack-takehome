"use client";

import { useMemo, useState } from "react";
import { ApiError, enrollInCourse } from "@/lib/api";
import type { CourseItem, CourseOption } from "@/lib/types";

type Feedback = { kind: "success" | "error"; text: string };

/**
 * Turns an enroll.php failure into a message a student can act on, using
 * the structured `reason` field (see api.ts/ApiError) rather than matching
 * on the raw error string.
 */
function describeEnrollError(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.reason) {
      case "already_enrolled":
        return "You're already enrolled in this course.";
      case "withdrawn":
        return "You previously withdrew from this course — ask an advisor to reactivate it instead of enrolling again.";
    }
    if (error.status === 422) {
      return "This course is no longer active and can't be enrolled in.";
    }
    if (error.status === 404) {
      return "That course no longer exists. Try refreshing the page.";
    }
    return error.message;
  }
  return "Something went wrong while enrolling. Please try again.";
}

export default function EnrollPanel({
  studentId,
  catalog,
  catalogError,
  enrolledCourseIds,
  onEnrolled,
}: {
  studentId: number;
  catalog: CourseOption[];
  /** Set when the initial catalog fetch failed; the form stays usable-looking but disabled. */
  catalogError?: string | null;
  enrolledCourseIds: Set<number>;
  onEnrolled: (course: CourseItem) => void;
}) {
  const [selectedId, setSelectedId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  // Re-filters on every render against the *current* enrolled set, so a
  // just-enrolled course drops out of the picker immediately with no
  // refetch, and a course that failed to enroll (409/422) stays available
  // for another attempt.
  const available = useMemo(
    () => catalog.filter((course) => !enrolledCourseIds.has(course.id)),
    [catalog, enrolledCourseIds]
  );

  const disabled = submitting || !!catalogError || available.length === 0;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedId || submitting) return;

    const courseId = Number(selectedId);
    setSubmitting(true);
    setFeedback(null);

    try {
      const newCourse = await enrollInCourse(studentId, courseId);
      onEnrolled(newCourse);
      setSelectedId("");
      setFeedback({
        kind: "success",
        text: `Enrolled in ${newCourse.code} — ${newCourse.title}.`,
      });
    } catch (error) {
      // Local state (enrolledCourseIds / catalog) is untouched here on
      // purpose: a failed attempt must never remove/duplicate list entries.
      setFeedback({ kind: "error", text: describeEnrollError(error) });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
      <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
        Enroll in a course
      </h2>

      <form
        onSubmit={handleSubmit}
        className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center"
      >
        <label htmlFor="enroll-course-select" className="sr-only">
          Course
        </label>
        <select
          id="enroll-course-select"
          value={selectedId}
          onChange={(event) => setSelectedId(event.target.value)}
          disabled={disabled}
          className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50 sm:flex-1"
        >
          <option value="" disabled>
            {catalogError
              ? "Couldn't load courses"
              : available.length === 0
                ? "No courses available to enroll in"
                : "Select a course…"}
          </option>
          {available.map((course) => (
            <option key={course.id} value={course.id}>
              {course.code} — {course.title} (Grade {course.grade})
            </option>
          ))}
        </select>

        <button
          type="submit"
          disabled={disabled || !selectedId}
          className="shrink-0 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-blue-500 dark:hover:bg-blue-400"
        >
          {submitting ? "Enrolling…" : "Enroll"}
        </button>
      </form>

      {/*
        Two permanently-mounted live regions (rather than one region whose
        aria-live value changes) so assistive tech reliably announces
        updates: only the text content ever changes, never the node itself.
      */}
      <div role="status" aria-live="polite" className="mt-2 text-sm text-emerald-700 dark:text-emerald-400">
        {feedback?.kind === "success" ? feedback.text : ""}
      </div>
      <div role="alert" aria-live="assertive" className="mt-2 text-sm text-red-600 dark:text-red-400">
        {feedback?.kind === "error" ? feedback.text : catalogError ?? ""}
      </div>
    </div>
  );
}
