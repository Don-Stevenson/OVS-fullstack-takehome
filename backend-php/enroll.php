<?php

declare(strict_types=1);

/**
 * POST /enroll.php
 * Body (JSON): { "student_id": <int>, "course_id": <int> }
 *
 * Creates an in_progress enrollment for the given student/course pair and
 * returns the new enrollment shaped like a single get_courses.php course item
 * (evaluations + mark), so the frontend can append it without a second fetch.
 *
 * Duplicate enrollment policy:
 *   - If an enrollment row already exists for (student_id, course_id) —
 *     including status=withdrawn — respond 409 Conflict, with a `reason`
 *     field (`withdrawn` vs `already_enrolled`) so the client can tell the
 *     two cases apart.
 *   - We intentionally do NOT reactivate withdrawn enrollments here.
 *     Re-enrollment after withdrawal is a distinct business action (progress
 *     reset, audit trail, etc.) and lives in its own endpoint:
 *     PATCH /enrollments/{id} (see router.php + update_enrollment.php). The
 *     uniq_student_course constraint enforces one row per pair either way.
 *   - A concurrent insert that races past the pre-check is caught via that
 *     unique constraint (MySQL errno 1062 / SQLSTATE 23000) and also returns
 *     409, so the client never sees a 500 for a duplicate.
 *
 * Inactive courses:
 *   - Unknown course_id -> 404
 *   - Known but is_active=0 (e.g. MPM1D) -> 422 with a clear message
 */

require __DIR__ . '/cors.php';
require __DIR__ . '/config.php';
require __DIR__ . '/course_item.php';

/** @param array<string, mixed> $payload */
function sendJson(int $status, array $payload): never
{
    http_response_code($status);
    echo json_encode($payload);
    exit;
}

/**
 * Accept JSON numbers or digit-strings; reject floats, negatives, zero, and
 * non-numeric values the same way get_courses.php treats query params.
 */
function requirePositiveInt(mixed $value, string $field): int
{
    if (is_int($value) && $value >= 1) {
        return $value;
    }

    if (is_string($value) && $value !== '' && ctype_digit($value) && (int) $value >= 1) {
        return (int) $value;
    }

    sendJson(400, ['error' => "{$field} is required and must be a positive integer"]);
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    sendJson(405, ['error' => 'Method not allowed. Use POST.']);
}

$rawBody = file_get_contents('php://input');
$body = json_decode($rawBody === false ? '' : $rawBody, true);

if (!is_array($body)) {
    sendJson(400, ['error' => 'Request body must be valid JSON']);
}

$studentId = requirePositiveInt($body['student_id'] ?? null, 'student_id');
$courseId = requirePositiveInt($body['course_id'] ?? null, 'course_id');

try {
    $pdo = getDbConnection();

    $studentStmt = $pdo->prepare('SELECT id FROM students WHERE id = :student_id');
    $studentStmt->execute(['student_id' => $studentId]);
    if ($studentStmt->fetch() === false) {
        sendJson(404, ['error' => "Student {$studentId} not found"]);
    }

    $courseStmt = $pdo->prepare(
        'SELECT id, code, title, grade, credit_value, is_active
         FROM courses
         WHERE id = :course_id'
    );
    $courseStmt->execute(['course_id' => $courseId]);
    $course = $courseStmt->fetch();

    if ($course === false) {
        sendJson(404, ['error' => "Course {$courseId} not found"]);
    }

    if (!(int) $course['is_active']) {
        sendJson(422, [
            'error' => "Course {$course['code']} is inactive and cannot be enrolled in",
        ]);
    }

    $existingStmt = $pdo->prepare(
        'SELECT id, status
         FROM enrollments
         WHERE student_id = :student_id AND course_id = :course_id'
    );
    $existingStmt->execute([
        'student_id' => $studentId,
        'course_id'  => $courseId,
    ]);
    $existing = $existingStmt->fetch();

    if ($existing !== false) {
        sendJson(409, [
            'error'  => "Student {$studentId} is already enrolled in course {$courseId}"
                . " (status: {$existing['status']})",
            'reason' => $existing['status'] === 'withdrawn' ? 'withdrawn' : 'already_enrolled',
        ]);
    }

    try {
        $insertStmt = $pdo->prepare(
            'INSERT INTO enrollments (student_id, course_id, status, progress_percent)
             VALUES (:student_id, :course_id, \'in_progress\', 0)'
        );
        $insertStmt->execute([
            'student_id' => $studentId,
            'course_id'  => $courseId,
        ]);
        $enrollmentId = (int) $pdo->lastInsertId();
    } catch (PDOException $e) {
        // Race: another request inserted the same pair between our SELECT and INSERT.
        if ($e->getCode() === '23000') {
            sendJson(409, [
                'error'  => "Student {$studentId} is already enrolled in course {$courseId}",
                'reason' => 'already_enrolled',
            ]);
        }
        throw $e;
    }

    // Fresh enrollment: no student_evaluations rows can exist yet for this
    // pair (this INSERT only runs when no enrollment ever existed for it),
    // so buildCourseItem() naturally comes back with every evaluation
    // 'not_started' and mark null.
    sendJson(201, buildCourseItem($pdo, $studentId, $courseId, $enrollmentId, 'in_progress', 0));
} catch (PDOException $e) {
    error_log('enroll.php DB error: ' . $e->getMessage());
    sendJson(500, ['error' => 'Internal server error']);
}
