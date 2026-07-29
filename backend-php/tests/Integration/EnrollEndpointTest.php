<?php

declare(strict_types=1);

namespace Tests\Integration;

use PHPUnit\Framework\TestCase;

/**
 * Black-box HTTP tests for POST /enroll.php, covering exactly the
 * validation/409/422 branches enroll.php's own docblock documents but that
 * (per README.md's "Trade-offs" section) the Playwright E2E suite doesn't
 * reach through the UI alone — the enroll dropdown already filters out
 * courses a student can't pick, so a real browser session can't trigger a
 * double-enroll 409.
 *
 * Requirements to run this suite (see README.md "Backend tests"):
 *   1. A MySQL DB freshly seeded from db/schema_and_seed.sql, reachable
 *      using the same DB_* env vars backend-php/config.php reads.
 *   2. Nothing else already bound to TEST_API_PORT (default 8091).
 *
 * setUpBeforeClass() boots `php -S ... router.php` itself — the same command
 * playwright.config.ts and the README use — so this suite is self-contained
 * once the DB is seeded; tearDownAfterClass() shuts it back down. If the DB
 * (or the server) isn't reachable, every test is skipped rather than
 * erroring, so `composer test` still passes cleanly in a checkout with no
 * DB configured.
 *
 * SAFETY: this suite creates real rows (see the last test) against whatever
 * DB backend-php/.env points at — which, on a dev machine, is very likely a
 * real local dev DB, not a disposable one. To make that impossible to
 * trigger by accident, every test is skipped unless RUN_INTEGRATION_TESTS=1
 * is set explicitly (CI sets it; `composer test`/`composer test:integration`
 * do not, on purpose). If you do run this locally, point DB_* at a database
 * you're fine reseeding from db/schema_and_seed.sql afterward.
 *
 * Fixture ids below come from a *freshly seeded* db/schema_and_seed.sql
 * (auto-increment ids are deterministic from a clean run):
 *   student 1 = Amara Okafor,  already enrolled (completed) in course 1 (ENG4U)
 *   student 2 = Liam Tremblay, withdrawn from course 5 (MCV4U)
 *   student 3 = Mei Chen,      enrolled only in course 4 (SBI4U)
 *   course 8  = MPM1D, is_active = 0
 */
final class EnrollEndpointTest extends TestCase
{
    private static string $baseUrl;

    /** @var resource|null */
    private static $serverProcess = null;
    private static bool $serverReady = false;

    public static function setUpBeforeClass(): void
    {
        if (getenv('RUN_INTEGRATION_TESTS') !== '1') {
            // Bail out before touching the network/DB at all — see the
            // SAFETY note above.
            return;
        }

        $port = (int) (getenv('TEST_API_PORT') ?: 8091);
        self::$baseUrl = "http://127.0.0.1:{$port}";
        $repoRoot = dirname(__DIR__, 3);

        $descriptorSpec = [
            0 => ['pipe', 'r'],
            1 => ['pipe', 'w'],
            2 => ['pipe', 'w'],
        ];

        $process = proc_open(
            ['php', '-S', "127.0.0.1:{$port}", '-t', 'backend-php', 'backend-php/router.php'],
            $descriptorSpec,
            $pipes,
            $repoRoot
        );

        if ($process === false) {
            return;
        }

        self::$serverProcess = $process;
        // Don't let the dev server's own stdout/stderr pipes fill their
        // buffer and block it once it starts logging requests.
        stream_set_blocking($pipes[1], false);
        stream_set_blocking($pipes[2], false);

        self::$serverReady = self::waitUntilReady();
    }

    public static function tearDownAfterClass(): void
    {
        if (self::$serverProcess !== null) {
            proc_terminate(self::$serverProcess);
            proc_close(self::$serverProcess);
            self::$serverProcess = null;
        }
    }

    protected function setUp(): void
    {
        if (getenv('RUN_INTEGRATION_TESTS') !== '1') {
            $this->markTestSkipped(
                'Skipped by default (this suite writes real rows to whatever DB is configured). '
                . 'Set RUN_INTEGRATION_TESTS=1 to opt in — see README.md "Backend tests".'
            );
        }

        if (!self::$serverReady) {
            $this->markTestSkipped(
                'Could not reach a seeded test API (php -S + MySQL). Seed db/schema_and_seed.sql, '
                . 'ensure DB_* env vars point at it, then re-run — see README.md "Backend tests".'
            );
        }
    }

    private static function waitUntilReady(): bool
    {
        // get_students.php only ever returns 200 if it can both boot and
        // successfully query the DB, so a 200 here means the whole stack
        // (server + DB connection + seed data) is ready.
        for ($i = 0; $i < 40; $i++) {
            $result = self::httpRequest('GET', '/get_students.php');
            if ($result !== null && $result['status'] === 200) {
                return true;
            }
            usleep(250_000);
        }

        return false;
    }

    /** @return array{status: int, body: mixed}|null */
    private static function httpRequest(string $method, string $path, ?array $jsonBody = null): ?array
    {
        $options = [
            'http' => [
                'method' => $method,
                'header' => "Content-Type: application/json\r\n",
                'ignore_errors' => true,
                'timeout' => 5,
            ],
        ];
        if ($jsonBody !== null) {
            $options['http']['content'] = json_encode($jsonBody);
        }

        $context = stream_context_create($options);
        $responseBody = @file_get_contents(self::$baseUrl . $path, false, $context);

        if ($responseBody === false) {
            return null;
        }

        $status = 0;
        foreach ($http_response_header ?? [] as $header) {
            if (preg_match('#^HTTP/\S+\s+(\d{3})#', $header, $matches) === 1) {
                $status = (int) $matches[1];
            }
        }

        return ['status' => $status, 'body' => json_decode($responseBody, true)];
    }

    /** @return array{status: int, body: mixed} */
    private function request(string $method, string $path, ?array $jsonBody = null): array
    {
        $result = self::httpRequest($method, $path, $jsonBody);
        $this->assertNotNull($result, "Request {$method} {$path} failed to connect to " . self::$baseUrl);

        return $result;
    }

    public function testMissingStudentIdReturns400(): void
    {
        $response = $this->request('POST', '/enroll.php', ['course_id' => 2]);

        $this->assertSame(400, $response['status']);
        $this->assertStringContainsString('student_id', $response['body']['error']);
    }

    public function testNonIntegerCourseIdReturns400(): void
    {
        $response = $this->request('POST', '/enroll.php', ['student_id' => 3, 'course_id' => 'abc']);

        $this->assertSame(400, $response['status']);
        $this->assertStringContainsString('course_id', $response['body']['error']);
    }

    public function testUnknownStudentReturns404(): void
    {
        $response = $this->request('POST', '/enroll.php', ['student_id' => 999999, 'course_id' => 2]);

        $this->assertSame(404, $response['status']);
    }

    public function testUnknownCourseReturns404(): void
    {
        $response = $this->request('POST', '/enroll.php', ['student_id' => 3, 'course_id' => 999999]);

        $this->assertSame(404, $response['status']);
    }

    public function testInactiveCourseReturns422(): void
    {
        // Course 8 = MPM1D, seeded with is_active = 0.
        $response = $this->request('POST', '/enroll.php', ['student_id' => 3, 'course_id' => 8]);

        $this->assertSame(422, $response['status']);
        $this->assertStringContainsString('MPM1D', $response['body']['error']);
    }

    public function testDuplicateActiveEnrollmentReturns409WithAlreadyEnrolledReason(): void
    {
        // Student 1 is already enrolled (completed) in course 1.
        $response = $this->request('POST', '/enroll.php', ['student_id' => 1, 'course_id' => 1]);

        $this->assertSame(409, $response['status']);
        $this->assertSame('already_enrolled', $response['body']['reason']);
    }

    public function testWithdrawnEnrollmentReturns409WithWithdrawnReason(): void
    {
        // Student 2 withdrew from course 5 — re-enrolling via this endpoint
        // must be rejected in favor of PATCH /enrollments/{id} (reactivation).
        $response = $this->request('POST', '/enroll.php', ['student_id' => 2, 'course_id' => 5]);

        $this->assertSame(409, $response['status']);
        $this->assertSame('withdrawn', $response['body']['reason']);
    }

    public function testSuccessfulEnrollmentReturns201WithFreshCourseItem(): void
    {
        // Student 3 has no enrollment row yet for course 2 (MHF4U).
        $response = $this->request('POST', '/enroll.php', ['student_id' => 3, 'course_id' => 2]);

        $this->assertSame(201, $response['status']);

        $body = $response['body'];
        $this->assertSame(2, $body['course_id']);
        $this->assertSame('MHF4U', $body['code']);
        $this->assertSame('in_progress', $body['status']);
        $this->assertSame(0, $body['progress_percent']);
        $this->assertNull($body['mark']);

        // A brand-new enrollment has no student_evaluations rows yet, so
        // every evaluation for the course must come back not_started.
        $this->assertNotEmpty($body['evaluations']);
        foreach ($body['evaluations'] as $evaluation) {
            $this->assertSame('not_started', $evaluation['state']);
            $this->assertNull($evaluation['score']);
        }

        // Re-submitting the identical request must now be rejected as a
        // duplicate rather than silently creating a second row.
        $repeat = $this->request('POST', '/enroll.php', ['student_id' => 3, 'course_id' => 2]);
        $this->assertSame(409, $repeat['status']);
        $this->assertSame('already_enrolled', $repeat['body']['reason']);
    }
}
