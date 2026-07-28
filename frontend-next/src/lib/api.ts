/**
 * Thin fetch wrapper for the PHP backend at NEXT_PUBLIC_API_URL. Works from
 * both Server Components (initial page render) and Client Components
 * (browser calls the API directly, same as the backend's CORS setup expects).
 */

import type {
  ApiErrorPayload,
  GetCoursesResponse,
  GetStudentsResponse,
} from "./types";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string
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
    const message =
      payload && typeof (payload as ApiErrorPayload).error === "string"
        ? (payload as ApiErrorPayload).error
        : `Request to ${path} failed with status ${response.status}`;
    throw new ApiError(response.status, message);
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
