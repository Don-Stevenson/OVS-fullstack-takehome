# OVS Takehome

Full-stack take-home for a small LMS slice: students, courses, enrollments, and evaluation marks. A Next.js frontend talks to a PHP API, backed by a MySQL starter schema with seed data.

**Time spent:** Started 2026-07-27 23:03 EDT — Completed 2026-07-28 22:15 EDT, per git history (worked in a few focused sessions across that window, not continuously; approximately 3.25 hours total).

## Overview & architecture

Two independent, stateless apps talk over plain JSON/HTTP — nothing shares memory or session state, so either side can be redeployed or scaled on its own:

- **`frontend-next/`** — Next.js (App Router). Server Components fetch from the API for the initial page render (SSR); Client Components (`EnrollPanel`, `StudentCoursesClient`) call the API directly from the browser for interactive actions like enrolling.
- **`backend-php/`** — a small set of plain PHP scripts (no framework) served by PHP's built-in server in dev. Each endpoint validates input, talks to MySQL via PDO with prepared statements, and returns JSON.
- **`db/`** — MySQL schema + seed data (`students`, `courses`, `enrollments`, `course_evaluations`, `student_evaluations`).

```text
Browser             Next.js server            PHP API                           MySQL
|                   |                         |                                 |

----------------------------------------------------------------------------------------------------
                           PAGE LOAD -- server-to-server, no CORS needed
----------------------------------------------------------------------------------------------------
|                   |                         |                                 |
 1. GET /students/:id
|------------------->                         |                                 |
                     2. GET get_courses.php
|                   |------------------------->                                 |
                                               3. SELECT (PDO prepared statement)
|                   |                         |--------------------------------->
                                               4. rows
|                   |                         < . . . . . . . . . . . . . . . . |
                     5. JSON
|                   < . . . . . . . . . . . . |                                 |
 6. fully-rendered HTML
< . . . . . . . . . |                         |                                 |
|                   |                         |                                 |

(( Page hydrates: React attaches event handlers, EnrollPanel and
   StudentCoursesClient become interactive ))

----------------------------------------------------------------------------------------------------
              USER ACTION (enroll / reactivate) -- direct browser call, CORS required
----------------------------------------------------------------------------------------------------
|                   |                         |                                 |
 7. POST enroll.php  /  PATCH enrollments/:id
|--------------------------------------------->                                 |
                                               8. INSERT/UPDATE (PDO prepared statement)
|                   |                         |--------------------------------->
                                               9. result
|                   |                         < . . . . . . . . . . . . . . . . |
 10. JSON response (with Access-Control-Allow-Origin header)
< . . . . . . . . . . . . . . . . . . . . . . |                                 |
|                   |                         |                                 |
```

Solid arrows (`--->`) are requests, dotted arrows (`< . . .`) are responses. The diagram splits into the two request paths that share the same PHP API:

1. **Steps 1–6, the page-load path:** the browser asks Next.js for a page (e.g. `/students/1`). A Server Component running **on the Next.js server itself** — not in the browser — calls `GET get_courses.php`, PHP queries MySQL over PDO, and the JSON flows back up to Next.js, which renders full HTML and sends *that* to the browser. This call never appears in the browser's network tab, so it doesn't need CORS.
2. **Hydration (the note in between):** once the HTML arrives, React "hydrates" it — attaching event handlers so the static markup becomes an interactive app. Nothing is fetched during this step; it's purely client-side JavaScript taking over the page it already has.
3. **Steps 7–10, the user-action path:** clicking enroll/reactivate in `EnrollPanel`/`StudentCoursesClient` calls the PHP API **directly from the browser** (`POST /enroll.php`, `PATCH /enrollments/:id`) — the arrow spans straight from `Browser` to `PHP API`, passing over the Next.js column because Next.js isn't involved in this call at all. Because this request originates from JavaScript on `localhost:3000` hitting an API on `localhost:8000`, it's cross-origin — which is why `backend-php/cors.php` allowlists `http://localhost:3000` and PHP echoes that back in `Access-Control-Allow-Origin`.

Both paths hit the same stateless PHP endpoints and the same MySQL database via PDO; the only structural difference is *where* the HTTP call to PHP originates (the Next.js server vs. the user's browser), which is also the only reason CORS matters for one path and not the other.

## Prerequisites

- Node.js 18+ and npm
- PHP 8.x with the `pdo_mysql` extension (for the backend API)
- MySQL 8.x (for the database)
- [Composer](https://getcomposer.org/) (only needed to run the backend PHPUnit tests — see "Tests" below)

## Project layout

- `frontend-next/` — Next.js (App Router) UI
  - `src/app/` — routes (including `students/[studentId]`)
  - `src/components/` — UI components (`CourseCard`, `EnrollPanel`, `StatusFilter`, ...) and colocated `*.test.tsx` unit tests
  - `src/lib/` — API client and shared types, and a colocated `api.test.ts`
  - `tests/e2e/` — Playwright specs
- `backend-php/` — PHP API (`get_students.php`, `get_courses.php`, `get_available_courses.php`, `enroll.php`, `update_enrollment.php`, `router.php`, `config.php`, `cors.php`)
  - `tests/Unit/` — pure PHPUnit tests (no DB)
  - `tests/Integration/` — HTTP-level PHPUnit tests against a live server + seeded DB (opt-in, see "Tests" below)
- `db/schema_and_seed.sql` — database schema and seed data

## Running it locally

### 1. Database

From the repository root:

```bash
mysql -u root -p < db/schema_and_seed.sql
```

This creates the `ovs_takehome` database with sample students, courses, and enrollments.

### 2. Backend

Connection settings are read from environment variables (`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS`), with defaults matching a local MySQL install (`127.0.0.1:3306`, `root`, no password). To override them, copy the example env file:

```bash
cp backend-php/.env.example backend-php/.env
```

Run the API with PHP's built-in server from the repository root. `backend-php/router.php` is passed as the router script so `PATCH /enrollments/{id}` works alongside the flat `*.php` endpoint files:

```bash
php -S localhost:8000 -t backend-php backend-php/router.php
```

Then try the endpoints:

```bash
curl "http://localhost:8000/get_courses.php?student_id=1"
curl "http://localhost:8000/get_courses.php?student_id=1&status=in_progress"

curl -X POST http://localhost:8000/enroll.php \
  -H "Content-Type: application/json" \
  -d '{"student_id":1,"course_id":6}'

# Reactivate a withdrawn enrollment (use the enrollment_id from get_courses.php,
# e.g. Liam Tremblay's withdrawn MCV4U enrollment from the seed data):
curl -X PATCH http://localhost:8000/enrollments/5 \
  -H "Content-Type: application/json" \
  -d '{"status":"in_progress"}'
```

CORS is configured to allow requests from `http://localhost:3000` (the Next.js dev server).

Press `Ctrl+C` in that terminal to stop the server, or `pkill -f "php -S localhost:8000"` if it was started in the background.

### 3. Frontend

From the repository root:

```bash
cd frontend-next
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The app hot-reloads as you edit files under `frontend-next/src/app`.

The frontend reads the API's base URL from `NEXT_PUBLIC_API_URL` (defaults to `http://localhost:8000` — see `frontend-next/src/lib/api.ts`). Create `frontend-next/.env.local` if you need to point it elsewhere.

Other useful scripts (run from `frontend-next`): `npm run build`, `npm start`, `npm run lint`.

## Tests

This repo has three layers of tests, each covering what the layer above/below it can't reach cheaply. All three run in CI (`.github/workflows/ci.yml`) on every push/PR; the exact jobs are in the "CI" section below.

### Unit & component tests

Targeted coverage at each layer (not full coverage):

- **`EnrollPanel.test.tsx`** — Jest + RTL; enroll flow and `describeEnrollError` mapping (api mocked)
- **`api.test.ts`** — `apiFetch()` success + failure shapes (`fetch` mocked)
- **`CourseItemTest.php`** — pure unit tests for `deriveEvaluationsAndMark()` (no DB)
- **`EnrollEndpointTest.php`** — HTTP integration for enroll 400/404/422/409; skipped unless `RUN_INTEGRATION_TESTS=1` (writes real DB rows — don't point at your working dev DB)

```bash
# frontend — from frontend-next/
npm test
npm run test:watch

# backend — from backend-php/
composer install
composer test              # unit only, safe
composer test:integration  # needs seeded DB + RUN_INTEGRATION_TESTS=1
```

### E2E tests

`frontend-next/tests/e2e/` uses [Playwright](https://playwright.dev/), chosen because it's a single TypeScript-native tool covering browser automation and basic API requests, and its `webServer` option can reuse the dev servers started above instead of managing its own.

With the database seeded and both servers running:

```bash
cd frontend-next
npx playwright install chromium   # first run only
npx playwright test
```

`webServer.reuseExistingServer` means this attaches to servers you already started rather than starting duplicates; CI starts fresh servers against a MySQL service container instead. The specs assume the DB was seeded from a clean run of `schema_and_seed.sql` and that evaluation scores haven't been mutated elsewhere (there's no UI to edit scores, only to enroll).

### CI

`.github/workflows/ci.yml` runs three jobs in parallel on every push/PR to `main`:

- **`unit-tests`** — the Jest and pure-PHPUnit suites above. No database needed, so it's the fastest signal.
- **`backend-integration`** — spins up its own fresh, ephemeral MySQL service container (seeded from `schema_and_seed.sql`), sets `RUN_INTEGRATION_TESTS=1`, and runs `EnrollEndpointTest.php` against it. Isolated into its own job/container specifically so it never touches anything but a throwaway database.
- **`e2e`** — the existing Playwright job, unchanged: its own MySQL service container plus the Next.js/PHP dev servers.

## Scale

- **Read pattern is list-then-detail:** `get_courses.php` fetches a student's whole course list (courses + evaluations) in a single batched JOIN, avoiding N+1 queries for the page that matters most. `enroll.php`/`update_enrollment.php` accept a small N+1 (a course query + an evaluations query) since they only ever return one item — a deliberate trade-off documented in `course_item.php`.
- **No pagination yet** on `get_students.php` or course lists — fine for the seed data's handful of rows, but would need pagination/limits before this could hold a real school's roster.
- **Indexes:** the schema has PK/FK/unique indexes (`uniq_student_course`, unique `email`/`code`) but no secondary index on `enrollments.status`; a status-filtered scan across a large `enrollments` table would benefit from one.
- **Stateless by design:** every PHP script and Next.js Server Component is request-scoped with no server-side session, so both tiers scale horizontally behind a load balancer with no sticky sessions needed.
- **Production hosting:** the dev setup uses PHP's single-threaded built-in server — fine locally, but production would need PHP-FPM behind nginx/Apache (or a managed PHP host) plus a connection pool/proxy (e.g. ProxySQL) in front of MySQL, and read replicas if course-catalog reads dominate.
- **Caching:** the frontend intentionally fetches with `cache: "no-store"` since enrollment/progress/marks can change at any time. A large-scale version would split that: cache rarely-changing data (course catalog) with short-lived ISR/HTTP caching, while keeping per-student enrollment data uncached.

## Security

- **SQL injection:** every query goes through PDO prepared statements with bound parameters — no user input is ever concatenated into SQL.
- **Input validation:** all endpoints validate `student_id`/`course_id`/`enrollment_id` as positive integers and `status` against a fixed enum _before_ touching the database, returning 400 on anything else.
- **Least-privilege status transitions:** `PATCH /enrollments/{id}` only accepts one transition (`withdrawn` → `in_progress`) rather than acting as a generic status editor, so it can't become a backdoor for client-driven `completed` status or arbitrary edits.
- **Error handling:** `PDOException` details are written to the server log only; clients get a generic `500 Internal server error`, so DB schema/query internals never leak in a response.
- **Secrets:** DB credentials are read from environment variables / a local `.env` (gitignored, never committed); `.env.example` ships with a blank password placeholder.
- **CORS:** locked to a single hardcoded origin (`http://localhost:3000`) rather than `*`, though it would need to become an environment-driven allowlist for staging/prod.
- **Known gap (dev take-home scope):** there is **no authentication or authorization** — any caller can read or enroll any `student_id`. A real deployment would need session/token auth, and to scope every query to "the logged-in student" (or a staff role) rather than trusting a client-supplied id. There's also no rate limiting and no HTTPS (dev servers only).

## Trade-offs

Given the scope, I prioritized correct, well-validated core flows (view courses, computed marks, enroll, reactivate) over breadth:

- **No persistent history for past enrollments/marks** — re-enrolling doesn't currently snapshot the prior attempt as a permanent record, so a future re-enrollment could in principle overwrite what should be historical data. `enrollment_status_history` exists for status transitions but not full mark snapshots.
- **Reactivation resets progress rather than resuming it** (`update_enrollment.php`) — a deliberate "restart, not resume" call, since resuming would need a separate reset action anyway and this keeps the state machine simpler.
- **Tests rely on a shared, never-reset dev DB** rather than a per-run fixture/reseed step, and use text/role locators instead of `data-testid`s — fine for this repo's size, but the first thing I'd change for a larger test suite (along with a dedicated test database so tests never risk touching real data).
- **Thin test coverage on purpose:** `enroll.php`'s double-enroll 409 and inactive-course 422 branches are now covered by `backend-php/tests/Integration/EnrollEndpointTest.php` (see "Tests" above) since the UI's enroll dropdown already filters out enrolled courses, making 409 unreachable through the UI/Playwright alone. `update_enrollment.php`'s own reactivate-specific 409 (`not_withdrawn`) and 422 (inactive course) branches aren't covered end-to-end yet — the next candidate for the same treatment.
- **No responsive/mobile design pass** — layout is desktop-first; tablet/mobile breakpoints weren't a focus given the time budget.

## AI tools

Built end-to-end in [Cursor](https://cursor.com) using agent mode — scaffolding, both PHP endpoints, the Next.js UI, the Playwright E2E suite, and this README were all written iteratively with an AI agent driving the edits, reviewed and directed step-by-step per feature branch (see the PR history on `main`).
