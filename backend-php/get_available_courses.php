<?php

declare(strict_types=1);

/**
 * GET /get_available_courses.php?student_id=<int>
 *
 * Returns the active courses a student does NOT yet have an enrollment row
 * for, for populating an "enroll in a new course" picker.
 *
 * Exclusion rule matches enroll.php's duplicate policy: a course is excluded
 * as soon as any enrollment row exists for (student_id, course_id) —
 * including status=withdrawn. Re-enrollment after withdrawal is a distinct
 * action (PATCH /enrollments/{id}), not a fresh POST /enroll.php, so
 * withdrawn courses intentionally stay out of this "available to enroll"
 * list rather than reappearing here.
 *
 * Inactive courses (is_active=0) never appear regardless of enrollment
 * status.
 */

require __DIR__ . '/cors.php';
require __DIR__ . '/config.php';

/** @param array<string, mixed> $payload */
function sendJson(int $status, array $payload): never
{
    http_response_code($status);
    echo json_encode($payload);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    sendJson(405, ['error' => 'Method not allowed. Use GET.']);
}

$studentIdRaw = $_GET['student_id'] ?? null;

if (!is_string($studentIdRaw) || $studentIdRaw === '' || !ctype_digit($studentIdRaw) || (int) $studentIdRaw < 1) {
    sendJson(400, ['error' => 'student_id is required and must be a positive integer']);
}
$studentId = (int) $studentIdRaw;

try {
    $pdo = getDbConnection();

    $studentStmt = $pdo->prepare('SELECT id FROM students WHERE id = :student_id');
    $studentStmt->execute(['student_id' => $studentId]);
    if ($studentStmt->fetch() === false) {
        sendJson(404, ['error' => "Student {$studentId} not found"]);
    }

    $stmt = $pdo->prepare(
        'SELECT c.id, c.code, c.title, c.grade, c.credit_value
         FROM courses c
         LEFT JOIN enrollments e
             ON e.course_id = c.id AND e.student_id = :student_id
         WHERE c.is_active = 1
           AND e.id IS NULL
         ORDER BY c.code'
    );
    $stmt->execute(['student_id' => $studentId]);
    $rows = $stmt->fetchAll();

    $courses = array_map(
        static fn (array $row): array => [
            'id'           => (int) $row['id'],
            'code'         => $row['code'],
            'title'        => $row['title'],
            'grade'        => (int) $row['grade'],
            'credit_value' => (float) $row['credit_value'],
        ],
        $rows
    );

    sendJson(200, ['courses' => $courses]);
} catch (PDOException $e) {
    error_log('get_available_courses.php DB error: ' . $e->getMessage());
    sendJson(500, ['error' => 'Internal server error']);
}
