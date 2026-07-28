<?php

declare(strict_types=1);

/**
 * GET /get_courses.php?student_id=<int>&status=<in_progress|completed|withdrawn>
 *
 * Returns a student's courses (optionally filtered by enrollment status),
 * each with a per-evaluation breakdown and a computed course mark.
 *
 * Mark computation:
 *   - Each course_evaluation, for this student, is in one of three states:
 *       not_started         -> no student_evaluations row exists
 *       submitted_ungraded  -> row exists but score IS NULL
 *       graded              -> row exists with a non-null score
 *   - The course mark is the weighted average of graded evaluations only,
 *     with weights renormalized over just the graded subset (so a course
 *     that isn't fully graded yet still reports a meaningful running mark).
 *   - If no evaluations are graded yet, mark is null.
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

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    sendJson(405, ['error' => 'Method not allowed. Use GET.']);
}

// --- validate student_id --------------------------------------------------
$studentIdRaw = $_GET['student_id'] ?? null;

if (!is_string($studentIdRaw) || $studentIdRaw === '' || !ctype_digit($studentIdRaw) || (int) $studentIdRaw < 1) {
    sendJson(400, ['error' => 'student_id is required and must be a positive integer']);
}
$studentId = (int) $studentIdRaw;

// --- validate optional status ---------------------------------------------
$validStatuses = ['in_progress', 'completed', 'withdrawn'];
$statusRaw = $_GET['status'] ?? null;
$status = null;

if ($statusRaw !== null && $statusRaw !== '') {
    if (!is_string($statusRaw) || !in_array($statusRaw, $validStatuses, true)) {
        sendJson(400, [
            'error' => 'status must be one of: ' . implode(', ', $validStatuses),
        ]);
    }
    $status = $statusRaw;
}

try {
    $pdo = getDbConnection();

    $studentStmt = $pdo->prepare(
        'SELECT id, first_name, last_name, email FROM students WHERE id = :student_id'
    );
    $studentStmt->execute(['student_id' => $studentId]);
    $student = $studentStmt->fetch();

    if ($student === false) {
        sendJson(404, ['error' => "Student {$studentId} not found"]);
    }

    $params = ['student_id' => $studentId];
    $statusClause = '';
    if ($status !== null) {
        $statusClause = 'AND e.status = :status';
        $params['status'] = $status;
    }

    $sql = "
        SELECT
            e.id                     AS enrollment_id,
            e.course_id,
            e.status                AS enrollment_status,
            e.progress_percent,
            c.code,
            c.title,
            c.grade,
            c.credit_value,
            ce.id                    AS evaluation_id,
            ce.name                  AS evaluation_name,
            ce.category              AS evaluation_category,
            ce.weight_percent,
            ce.out_of,
            ce.position,
            se.id                    AS student_evaluation_id,
            se.score
        FROM enrollments e
        JOIN courses c
            ON c.id = e.course_id
        JOIN course_evaluations ce
            ON ce.course_id = c.id
        LEFT JOIN student_evaluations se
            ON se.course_evaluation_id = ce.id
           AND se.student_id = e.student_id
        WHERE e.student_id = :student_id
        {$statusClause}
        ORDER BY c.code, ce.position
    ";

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    // Group the flat join rows by course, keeping each course's own eval
    // rows together so they can be fed through deriveEvaluationsAndMark().
    $courseMeta = [];
    $rowsByCourse = [];
    foreach ($rows as $row) {
        $courseId = (int) $row['course_id'];

        if (!isset($courseMeta[$courseId])) {
            $courseMeta[$courseId] = [
                'enrollment_id'    => (int) $row['enrollment_id'],
                'course_id'        => $courseId,
                'code'             => $row['code'],
                'title'            => $row['title'],
                'grade'            => (int) $row['grade'],
                'credit_value'     => (float) $row['credit_value'],
                'status'           => $row['enrollment_status'],
                'progress_percent' => (int) $row['progress_percent'],
            ];
            $rowsByCourse[$courseId] = [];
        }

        $rowsByCourse[$courseId][] = $row;
    }

    $result = [];
    foreach ($courseMeta as $courseId => $meta) {
        $derived = deriveEvaluationsAndMark($rowsByCourse[$courseId]);
        $result[] = $meta + $derived;
    }

    sendJson(200, [
        'student' => [
            'id'         => (int) $student['id'],
            'first_name' => $student['first_name'],
            'last_name'  => $student['last_name'],
            'email'      => $student['email'],
        ],
        'courses' => array_values($result),
    ]);
} catch (PDOException $e) {
    error_log('get_courses.php DB error: ' . $e->getMessage());
    sendJson(500, ['error' => 'Internal server error']);
}
