import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ApiError, getAvailableCourses, getStudentCourses } from "@/lib/api";
import StatusFilter from "@/components/StatusFilter";
import StudentCoursesClient from "@/components/StudentCoursesClient";
import type { CourseOption } from "@/lib/types";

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

  // The enroll picker is secondary to viewing courses, so a failure here
  // shouldn't 404/crash the whole page — it just renders disabled with an
  // inline error instead.
  let catalog: CourseOption[] = [];
  let catalogError: string | null = null;
  try {
    catalog = (await getAvailableCourses(studentId)).courses;
  } catch (error) {
    catalogError =
      error instanceof ApiError
        ? error.message
        : "Couldn't load courses available to enroll in.";
  }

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

      {/*
        Keyed on `status` so switching the filter remounts this component
        with fresh SSR data instead of merging a new server fetch into
        locally-mutated (post-enroll) client state.
      */}
      <StudentCoursesClient
        key={status ?? "all"}
        studentId={studentId}
        initialCourses={courses}
        catalog={catalog}
        catalogError={catalogError}
      />

      <div className="mt-10 flex justify-end">
        <Link
          href="/"
          className="rounded-lg border border-zinc-200 bg-white px-4 py-2 text-sm font-medium text-zinc-700 shadow-sm transition-colors hover:border-zinc-300 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:bg-zinc-900"
        >
          ← Back to students
        </Link>
      </div>
    </main>
  );
}
