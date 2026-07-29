'use client'

import { useEffect, useMemo, useRef, useState, type SubmitEvent } from 'react'
import { ApiError, enrollInCourse } from '@/lib/api'
import type { CourseItem, CourseOption } from '@/lib/types'

type Feedback = { kind: 'success' | 'error'; text: string }

/**
 * Turns an enroll.php failure into a message a student can act on, using
 * the structured `reason` field (see api.ts/ApiError) rather than matching
 * on the raw error string.
 */
function describeEnrollError(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.reason) {
      case 'already_enrolled':
        return "You're already enrolled in this course."
      case 'withdrawn':
        return 'You previously withdrew from this course — ask an advisor to reactivate it instead of enrolling again.'
    }
    if (error.status === 422) {
      return "This course is no longer active and can't be enrolled in."
    }
    if (error.status === 404) {
      return 'That course no longer exists. Try refreshing the page.'
    }
    return error.message
  }
  return 'Something went wrong while enrolling. Please try again.'
}

function courseLabel(course: CourseOption): string {
  return `${course.code} — ${course.title} (Grade ${course.grade})`
}

export default function EnrollPanel({
  studentId,
  catalog,
  catalogError,
  enrolledCourseIds,
  onEnrolled,
}: {
  studentId: number
  catalog: CourseOption[]
  /** Set when the initial catalog fetch failed; the form stays usable-looking but disabled. */
  catalogError?: string | null
  enrolledCourseIds: Set<number>
  onEnrolled: (course: CourseItem) => void
}) {
  const [selectedId, setSelectedId] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [open, setOpen] = useState(false)
  const pickerRef = useRef<HTMLDivElement>(null)

  // Re-filters on every render against the *current* enrolled set, so a
  // just-enrolled course drops out of the picker immediately with no
  // refetch, and a course that failed to enroll (409/422) stays available
  // for another attempt.
  const available = useMemo(
    () => catalog.filter(course => !enrolledCourseIds.has(course.id)),
    [catalog, enrolledCourseIds],
  )

  const disabled = submitting || !!catalogError || available.length === 0
  const listOpen = open && !disabled
  const selected = available.find(course => String(course.id) === selectedId)

  const triggerLabel = catalogError
    ? "Couldn't load courses"
    : available.length === 0
      ? 'No courses available to enroll in'
      : selected
        ? courseLabel(selected)
        : 'Select a course…'

  useEffect(() => {
    if (!listOpen) return

    function onPointerDown(event: MouseEvent) {
      if (!pickerRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }

    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [listOpen])

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedId || submitting) return

    const courseId = Number(selectedId)
    setOpen(false)
    setSubmitting(true)
    setFeedback(null)

    try {
      const newCourse = await enrollInCourse(studentId, courseId)
      onEnrolled(newCourse)
      setSelectedId('')
      setFeedback({
        kind: 'success',
        text: `Enrolled in ${newCourse.code} — ${newCourse.title}.`,
      })
    } catch (error) {
      // Local state (enrolledCourseIds / catalog) is untouched here on
      // purpose: a failed attempt must never remove/duplicate list entries.
      setFeedback({ kind: 'error', text: describeEnrollError(error) })
    } finally {
      setSubmitting(false)
    }
  }

  function selectCourse(courseId: number) {
    setSelectedId(String(courseId))
    setOpen(false)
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
        <div ref={pickerRef} className="relative w-full sm:flex-1">
          <button
            type="button"
            id="enroll-course-select"
            aria-label="Course"
            aria-haspopup="listbox"
            aria-expanded={listOpen}
            disabled={disabled}
            onClick={() => setOpen(current => !current)}
            className="flex w-full items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-left text-sm text-zinc-900 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50"
          >
            <span className="truncate">{triggerLabel}</span>
            <span aria-hidden="true" className="shrink-0 text-zinc-500">
              ▾
            </span>
          </button>

          {listOpen ? (
            <ul
              role="listbox"
              aria-labelledby="enroll-course-select"
              className="absolute z-10 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
            >
              {available.map(course => {
                const isSelected = selectedId === String(course.id)
                return (
                  <li key={course.id} role="presentation">
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => selectCourse(course.id)}
                      className={`w-full px-4 py-3 text-left text-sm text-zinc-900 transition-colors hover:bg-zinc-100 dark:text-zinc-50 dark:hover:bg-zinc-800 ${
                        isSelected ? 'bg-zinc-100 dark:bg-zinc-800' : ''
                      }`}
                    >
                      {courseLabel(course)}
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={disabled || !selectedId}
          className="shrink-0 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-blue-500 dark:hover:bg-blue-400"
        >
          {submitting ? 'Enrolling…' : 'Enroll'}
        </button>
      </form>

      {/*
        Two permanently-mounted live regions (rather than one region whose
        aria-live value changes) so assistive tech reliably announces
        updates: only the text content ever changes, never the node itself.
      */}
      <div
        role="status"
        aria-live="polite"
        className="mt-2 text-sm text-emerald-700 dark:text-emerald-400"
      >
        {feedback?.kind === 'success' ? feedback.text : ''}
      </div>
      <div
        role="alert"
        aria-live="assertive"
        className="mt-2 text-sm text-red-600 dark:text-red-400"
      >
        {feedback?.kind === 'error' ? feedback.text : (catalogError ?? '')}
      </div>
    </div>
  )
}
