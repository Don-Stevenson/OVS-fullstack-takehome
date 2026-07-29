import { test, expect, type Page } from "@playwright/test";

/**
 * Fixture values below come from db/schema_and_seed.sql and are hand-computed
 * against backend-php/course_item.php's deriveEvaluationsAndMark(). They
 * assume the DB was seeded from a clean run of schema_and_seed.sql and that
 * evaluation scores haven't been mutated elsewhere — there's no UI to edit
 * scores (only to enroll), so that holds even after other manual testing/
 * enrollments against the same database.
 *
 * Navigation goes through the home page's "View {name}'s courses" links
 * rather than a hardcoded /students/{id} URL, so the tests don't depend on
 * auto-increment ids staying stable across reseeds.
 */
async function openStudentByName(page: Page, name: string) {
  await page.goto("/");
  await page.getByRole("link", { name: new RegExp(name, "i") }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(name);
}

test.describe("My Courses", () => {
  test("shows the computed course mark for a known student", async ({ page }) => {
    await openStudentByName(page, "Amara Okafor");

    // ENG4U: 4/4 evaluations graded -> weighted mark of 86.7%
    // (18/20*10 + 34/40*20 + 51/60*30 + 88/100*40) / 100 * 100 = 86.7
    const engCard = page.locator("li").filter({ hasText: "ENG4U" });
    await expect(engCard).toBeVisible();
    await expect(engCard.getByText("Completed", { exact: true })).toBeVisible();
    await expect(engCard.getByText("86.7%")).toBeVisible();
  });

  test("an ungraded evaluation does not drag down the course mark", async ({ page }) => {
    await openStudentByName(page, "Mei Chen");

    // SBI4U: Quiz 1 + Assignment 1 graded (weight 30), Midterm Test submitted
    // but ungraded (excluded from the calc, not treated as a 0), Final Exam
    // not started. Renormalized over graded weight only: 26.5/30*100 = 88.33%.
    // (If the ungraded midterm were wrongly counted as a 0, this would be ~44.2%.)
    const sbiCard = page.locator("li").filter({ hasText: "SBI4U" });
    await expect(sbiCard).toBeVisible();
    await expect(sbiCard.getByText("88.3%")).toBeVisible();

    await sbiCard.getByText(/Evaluation breakdown/).click();
    await expect(sbiCard.getByText("2/4 graded")).toBeVisible();

    const midterm = sbiCard.locator("li").filter({ hasText: "Midterm Test" });
    await expect(midterm.getByText("Submitted — Awaiting Grade")).toBeVisible();
    // formatScore() renders "—" (no score) rather than a 0/60 fraction.
    await expect(midterm.getByText("— · 30% weight")).toBeVisible();
  });
});
