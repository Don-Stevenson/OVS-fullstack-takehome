/**
 * Component tests for EnrollPanel — the only place in the UI where a
 * student mutates data (enrolling in a course), and the component with the
 * most branching logic (describeEnrollError's ApiError -> message mapping).
 * Chosen as the frontend component to cover because a regression here
 * either silently breaks the primary user action or shows a student the
 * wrong explanation for why an enrollment failed.
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import EnrollPanel from "./EnrollPanel";
import { ApiError, enrollInCourse } from "@/lib/api";
import type { CourseItem, CourseOption } from "@/lib/types";

jest.mock("@/lib/api", () => {
  const actual = jest.requireActual("@/lib/api");
  return { ...actual, enrollInCourse: jest.fn() };
});

const mockEnrollInCourse = enrollInCourse as jest.MockedFunction<typeof enrollInCourse>;

const catalog: CourseOption[] = [
  { id: 1, code: "ENG4U", title: "English", grade: 12, credit_value: 1 },
  { id: 2, code: "MHF4U", title: "Advanced Functions", grade: 12, credit_value: 1 },
];

const newCourseItem: CourseItem = {
  enrollment_id: 99,
  course_id: 2,
  code: "MHF4U",
  title: "Advanced Functions",
  grade: 12,
  credit_value: 1,
  status: "in_progress",
  progress_percent: 0,
  evaluations: [],
  mark: null,
};

function renderPanel(overrides: Partial<React.ComponentProps<typeof EnrollPanel>> = {}) {
  const onEnrolled = jest.fn();
  const utils = render(
    <EnrollPanel
      studentId={3}
      catalog={catalog}
      enrolledCourseIds={new Set()}
      onEnrolled={onEnrolled}
      {...overrides}
    />
  );
  return { ...utils, onEnrolled };
}

async function selectCourse(user: ReturnType<typeof userEvent.setup>, name: RegExp | string) {
  await user.click(screen.getByLabelText("Course"));
  await user.click(screen.getByRole("option", { name }));
}

describe("EnrollPanel", () => {
  beforeEach(() => {
    mockEnrollInCourse.mockReset();
  });

  it("excludes already-enrolled courses from the picker", async () => {
    const user = userEvent.setup();
    renderPanel({ enrolledCourseIds: new Set([1]) });

    await user.click(screen.getByLabelText("Course"));

    expect(screen.queryByRole("option", { name: /ENG4U/ })).not.toBeInTheDocument();
    expect(screen.getByRole("option", { name: /MHF4U/ })).toBeInTheDocument();
  });

  it("disables the form and shows the catalog error when the catalog failed to load", () => {
    renderPanel({ catalogError: "Could not load courses" });

    expect(screen.getByLabelText("Course")).toBeDisabled();
    expect(screen.getByRole("button", { name: /enroll/i })).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("Could not load courses");
  });

  it("shows a disabled 'no courses available' state once everything is enrolled", () => {
    renderPanel({ enrolledCourseIds: new Set([1, 2]) });

    expect(screen.getByLabelText("Course")).toHaveTextContent("No courses available to enroll in");
    expect(screen.getByLabelText("Course")).toBeDisabled();
    expect(screen.getByRole("button", { name: /enroll/i })).toBeDisabled();
  });

  it("enrolls in the selected course and reports success", async () => {
    const user = userEvent.setup();
    mockEnrollInCourse.mockResolvedValue(newCourseItem);
    const { onEnrolled } = renderPanel();

    await selectCourse(user, /MHF4U/);
    await user.click(screen.getByRole("button", { name: /enroll/i }));

    expect(mockEnrollInCourse).toHaveBeenCalledWith(3, 2);
    expect(onEnrolled).toHaveBeenCalledWith(newCourseItem);
    expect(await screen.findByRole("status")).toHaveTextContent("Enrolled in MHF4U — Advanced Functions.");
  });

  it("shows a friendly message for a 409 already_enrolled response without calling onEnrolled", async () => {
    const user = userEvent.setup();
    mockEnrollInCourse.mockRejectedValue(
      new ApiError(409, "Student 3 is already enrolled in course 2", "already_enrolled")
    );
    const { onEnrolled } = renderPanel();

    await selectCourse(user, /MHF4U/);
    await user.click(screen.getByRole("button", { name: /enroll/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You're already enrolled in this course."
    );
    expect(onEnrolled).not.toHaveBeenCalled();
  });

  it("shows a friendly message for a withdrawn 409 response", async () => {
    const user = userEvent.setup();
    mockEnrollInCourse.mockRejectedValue(new ApiError(409, "conflict", "withdrawn"));
    renderPanel();

    await selectCourse(user, /MHF4U/);
    await user.click(screen.getByRole("button", { name: /enroll/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/ask an advisor to reactivate/i);
  });

  it("falls back to a generic message for a non-ApiError failure", async () => {
    const user = userEvent.setup();
    mockEnrollInCourse.mockRejectedValue(new Error("boom"));
    renderPanel();

    await selectCourse(user, /MHF4U/);
    await user.click(screen.getByRole("button", { name: /enroll/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something went wrong while enrolling. Please try again."
    );
  });
});
