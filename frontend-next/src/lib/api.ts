/**
 * Thin fetch wrapper for the PHP backend at NEXT_PUBLIC_API_URL. Works from
 * both Server Components (initial page render) and Client Components
 * (browser calls the API directly, same as the backend's CORS setup expects).
 */

import type {
  ApiErrorPayload,
  CourseItem,
  EnrollErrorReason,
  GetAvailableCoursesResponse,
  GetCoursesResponse,
  GetStudentsResponse,
} from "./types";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    /** Present on enroll.php's 409 responses; lets callers branch without string-matching messages. */
    public readonly reason?: EnrollErrorReason
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...init?.headers,
      },
      // Enrollment status/progress/marks can change server-side at any time,
      // so callers always want a fresh read rather than a cached one.
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      0,
      `Could not reach the API at ${API_BASE_URL}. Is the PHP server running?`
    );
  }

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const errorPayload = payload as ApiErrorPayload | null;
    const message =
      errorPayload && typeof errorPayload.error === "string"
        ? errorPayload.error
        : `Request to ${path} failed with status ${response.status}`;
    throw new ApiError(response.status, message, errorPayload?.reason);
  }

  return payload as T;
}

/**
 * GET /get_courses.php?student_id=&status=
 * Omit `status` to get every enrollment regardless of status.
 *
 * `status` is forwarded as-is (not validated here) so an invalid value
 * surfaces the backend's 400 rather than being silently swallowed — keeps
 * frontend and backend behavior consistent for malformed input.
 */
export function getStudentCourses(
  studentId: number,
  status?: string
): Promise<GetCoursesResponse> {
  const params = new URLSearchParams({ student_id: String(studentId) });
  if (status) {
    params.set("status", status);
  }

  return apiFetch<GetCoursesResponse>(`/get_courses.php?${params.toString()}`);
}

/** GET /get_students.php — every student, ordered by name. */
export function getStudents(): Promise<GetStudentsResponse> {
  return apiFetch<GetStudentsResponse>("/get_students.php");
}

/**
 * GET /get_available_courses.php?student_id=
 * Active courses the student has no enrollment row for yet (including no
 * withdrawn row — see get_available_courses.php for why withdrawn courses
 * are excluded rather than offered here).
 */
export function getAvailableCourses(
  studentId: number
): Promise<GetAvailableCoursesResponse> {
  const params = new URLSearchParams({ student_id: String(studentId) });
  return apiFetch<GetAvailableCoursesResponse>(
    `/get_available_courses.php?${params.toString()}`
  );
}

/**
 * POST /enroll.php — creates an in_progress enrollment and returns it
 * shaped like a get_courses.php course item, so callers can append it to
 * local state without a second fetch.
 *
 * Throws ApiError with `.reason` set on the documented failure cases:
 *   404 - unknown student_id or course_id
 *   422 - course exists but is inactive
 *   409 - reason "already_enrolled" | "withdrawn"
 */
export function enrollInCourse(
  studentId: number,
  courseId: number
): Promise<CourseItem> {
  return apiFetch<CourseItem>("/enroll.php", {
    method: "POST",
    body: JSON.stringify({ student_id: studentId, course_id: courseId }),
  });
}
