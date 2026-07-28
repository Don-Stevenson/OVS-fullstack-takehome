import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ApiError, getStudentCourses } from "@/lib/api";
import CourseCard from "@/components/CourseCard";
import StatusFilter from "@/components/StatusFilter";

/**
 * Pulls the raw `status` value out of the search params without validating
 * it against the known enum. Validation is the backend's job (get_courses.php
 * 400s on anything unrecognized) — pre-filtering here would let an invalid
 * `?status=` silently fall back to "all" instead of surfacing that error.
 */
function readStatusParam(raw: string | string[] | undefined): string | undefined {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value || undefined;
}

export default async function StudentCoursesPage({
  params,
  searchParams,
}: {
  params: Promise<{ studentId: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { studentId: studentIdParam } = await params;

  if (!/^\d+$/.test(studentIdParam)) {
    notFound();
  }
  const studentId = Number(studentIdParam);

  const status = readStatusParam((await searchParams).status);

  let data;
  try {
    data = await getStudentCourses(studentId, status);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      notFound();
    }
    throw error;
  }

  const { student, courses } = data;

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400">
          Student
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          {student.first_name} {student.last_name}
        </h1>
      </div>

      <div className="mt-6">
        <Suspense
          fallback={
            <div className="h-9 w-72 animate-pulse rounded-full bg-zinc-100 dark:bg-zinc-900" />
          }
        >
          <StatusFilter />
        </Suspense>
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
    </main>
  );
}
