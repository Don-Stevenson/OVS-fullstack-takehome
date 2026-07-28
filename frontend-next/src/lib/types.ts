/**
 * DTOs mirroring the PHP API response shape (see backend-php/get_courses.php
 * and backend-php/course_item.php's buildCourseItem()/deriveEvaluationsAndMark()).
 */

export type EnrollmentStatus = "in_progress" | "completed" | "withdrawn";

export type EvaluationCategory =
  | "quiz"
  | "assignment"
  | "test"
  | "exam"
  | "project";

export type EvaluationState = "not_started" | "submitted_ungraded" | "graded";

export interface Student {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
}

export interface CourseEvaluation {
  id: number;
  name: string;
  category: EvaluationCategory;
  weight_percent: number;
  out_of: number;
  score: number | null;
  state: EvaluationState;
}

export interface CourseItem {
  enrollment_id: number;
  course_id: number;
  code: string;
  title: string;
  grade: number;
  credit_value: number;
  status: EnrollmentStatus;
  progress_percent: number;
  evaluations: CourseEvaluation[];
  /** Weighted average of graded evaluations only; null until something is graded. */
  mark: number | null;
}

export interface GetCoursesResponse {
  student: Student;
  courses: CourseItem[];
}

export interface GetStudentsResponse {
  students: Student[];
}

/**
 * Shape returned by get_available_courses.php — a course the student
 * doesn't yet have an enrollment row for. Deliberately a smaller shape than
 * CourseItem since it has no enrollment/evaluation data yet.
 */
export interface CourseOption {
  id: number;
  code: string;
  title: string;
  grade: number;
  credit_value: number;
}

export interface GetAvailableCoursesResponse {
  courses: CourseOption[];
}

/** Distinguishes enroll.php's 409 cases so the UI can message them differently. */
export type EnrollErrorReason = "already_enrolled" | "withdrawn" | "not_withdrawn";

export interface ApiErrorPayload {
  error: string;
  reason?: EnrollErrorReason;
}
