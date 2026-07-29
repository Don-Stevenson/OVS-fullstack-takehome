/**
 * Unit tests for the API layer (src/lib/api.ts) — the thin fetch wrapper
 * every Server Component and Client Component in this app goes through.
 * Covered here because a bug in apiFetch()'s error-shaping (turning a raw
 * fetch/Response into an ApiError with the right status/message/reason)
 * would silently break error handling across every caller at once, not
 * just one component — this is the single highest-leverage file to test
 * on the frontend for that reason.
 */
import { ApiError, enrollInCourse, getStudentCourses } from "./api";

function mockFetchOnce(response: Partial<Response> & { json?: () => Promise<unknown> }) {
  const fetchMock = jest.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({}),
    ...response,
  });
  global.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

describe("api.ts", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("getStudentCourses", () => {
    it("requests the right URL and returns the parsed payload on success", async () => {
      const payload = { student: { id: 1 }, courses: [] };
      const fetchMock = mockFetchOnce({ ok: true, status: 200, json: async () => payload });

      const result = await getStudentCourses(1, "in_progress");

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe("http://localhost:8000/get_courses.php?student_id=1&status=in_progress");
      expect(init).toMatchObject({ cache: "no-store" });
      expect(result).toEqual(payload);
    });

    it("omits the status param entirely when none is given", async () => {
      const fetchMock = mockFetchOnce({ ok: true, status: 200, json: async () => ({ student: {}, courses: [] }) });

      await getStudentCourses(7);

      const [url] = fetchMock.mock.calls[0];
      expect(url).toBe("http://localhost:8000/get_courses.php?student_id=7");
    });
  });

  describe("enrollInCourse", () => {
    it("POSTs student_id/course_id as JSON", async () => {
      const courseItem = { enrollment_id: 5, course_id: 2, status: "in_progress" };
      const fetchMock = mockFetchOnce({ ok: true, status: 201, json: async () => courseItem });

      const result = await enrollInCourse(3, 2);

      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe("http://localhost:8000/enroll.php");
      expect(init).toMatchObject({ method: "POST" });
      expect(JSON.parse(init.body as string)).toEqual({ student_id: 3, course_id: 2 });
      expect(result).toEqual(courseItem);
    });
  });

  describe("error handling", () => {
    it("throws an ApiError with status 0 when the network request itself fails", async () => {
      global.fetch = jest.fn().mockRejectedValue(new Error("network down")) as unknown as typeof fetch;

      await expect(getStudentCourses(1)).rejects.toMatchObject({
        name: "ApiError",
        status: 0,
      });
      await expect(getStudentCourses(1)).rejects.toThrow(/Is the PHP server running/);
    });

    it("throws an ApiError with the backend's message and reason on a non-ok JSON response", async () => {
      mockFetchOnce({
        ok: false,
        status: 409,
        json: async () => ({ error: "Student 1 is already enrolled in course 2", reason: "already_enrolled" }),
      });

      const error: ApiError = await enrollInCourse(1, 2).catch((e) => e);

      expect(error).toBeInstanceOf(ApiError);
      expect(error.status).toBe(409);
      expect(error.reason).toBe("already_enrolled");
      expect(error.message).toBe("Student 1 is already enrolled in course 2");
    });

    it("falls back to a generic message when a non-ok response has no parseable JSON body", async () => {
      mockFetchOnce({
        ok: false,
        status: 500,
        json: async () => {
          throw new Error("not json");
        },
      });

      await expect(getStudentCourses(1)).rejects.toMatchObject({
        status: 500,
        message: expect.stringContaining("failed with status 500"),
      });
    });
  });
});
