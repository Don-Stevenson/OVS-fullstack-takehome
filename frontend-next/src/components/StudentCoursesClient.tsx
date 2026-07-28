"use client";

import { useCallback, useMemo, useState } from "react";
import CourseCard from "@/components/CourseCard";
import EnrollPanel from "@/components/EnrollPanel";
import type { CourseItem, CourseOption } from "@/lib/types";

/**
 * Owns the enrolled-courses array in client state so a successful enroll
 * can update the visible list immediately (no reload / re-fetch). The
 * server component page passes in the initial SSR data; this component is
 * remounted (via a `key` on the status filter) whenever the status query
 * param changes, so switching filters always re-syncs from a fresh server
 * fetch rather than mixing stale local state with a new filter.
 */
export default function StudentCoursesClient({
  studentId,
  initialCourses,
  catalog,
  catalogError,
}: {
  studentId: number;
  initialCourses: CourseItem[];
  catalog: CourseOption[];
  catalogError?: string | null;
}) {
  const [courses, setCourses] = useState(initialCourses);

  const handleEnrolled = useCallback((newCourse: CourseItem) => {
    setCourses((prev) =>
      prev.some((course) => course.course_id === newCourse.course_id)
        ? prev
        : [...prev, newCourse]
    );
  }, []);

  const enrolledCourseIds = useMemo(
    () => new Set(courses.map((course) => course.course_id)),
    [courses]
  );

  return (
    <>
      <div className="mt-6">
        <EnrollPanel
          studentId={studentId}
          catalog={catalog}
          catalogError={catalogError}
          enrolledCourseIds={enrolledCourseIds}
          onEnrolled={handleEnrolled}
        />
      </div>

      {courses.length === 0 ? (
        <p className="mt-10 text-sm text-zinc-500 dark:text-zinc-400">
          No courses match this filter.
        </p>
      ) : (
        <ul className="mt-6 grid gap-4">
          {courses.map((course) => (
            <CourseCard key={course.enrollment_id} course={course} />
          ))}
        </ul>
      )}
    </>
  );
}
