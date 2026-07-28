<?php

declare(strict_types=1);

/**
 * PATCH /enrollments/{id}
 * Body (JSON): { "status": "in_progress" }
 *
 * Reached via router.php, which extracts {id} into $_GET['enrollment_id'].
 *
 * This is intentionally NOT a general-purpose status editor. The only
 * accepted transition is withdrawn -> in_progress (reactivation):
 *   - Any other requested `status` value is rejected (400), rather than
 *     silently accepted, so this endpoint can't become a backdoor for
 *     client-driven completion or arbitrary status edits — `completed`
 *     should stay a server-computed side effect of grading, not something
 *     a client PATCHes directly.
 *   - It only succeeds when the enrollment's *current* status is
 *     'withdrawn'; reactivating an in_progress or completed enrollment is a
 *     409 conflict (reason: not_withdrawn), matching enroll.php's decision
 *     that re-enrollment is never silently a no-op.
 *
 * Effects of a successful reactivation (decision: restart, not resume):
 *   - status -> in_progress
 *   - progress_percent reset to 0, completed_at cleared
 *   - an enrollment_status_history row is written in the same transaction
 *     as the UPDATE, so the transition is auditable
 *
 * Note this does NOT reset the student's evaluation records — any
 * student_evaluations rows from before the withdrawal still exist and are
 * reflected in the response's evaluation states/mark (via buildCourseItem,
 * the same shared helper get_courses.php and enroll.php use).
 *
 * Responses:
 *   400 - malformed body / bad {id} / unsupported status value
 *   404 - enrollment id does not exist
 *   422 - course has since been deactivated
 *   409 - enrollment is not currently withdrawn (reason: not_withdrawn)
 *   200 - reactivated; body shaped like a get_courses.php course item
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

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'PATCH') {
    sendJson(405, ['error' => 'Method not allowed. Use PATCH.']);
}

$idRaw = $_GET['enrollment_id'] ?? null;
if (!is_string($idRaw) || $idRaw === '' || !ctype_digit($idRaw) || (int) $idRaw < 1) {
    sendJson(400, ['error' => 'enrollment id is required and must be a positive integer']);
}
$enrollmentId = (int) $idRaw;

$rawBody = file_get_contents('php://input');
$body = json_decode($rawBody === false ? '' : $rawBody, true);

if (!is_array($body)) {
    sendJson(400, ['error' => 'Request body must be valid JSON']);
}

$requestedStatus = $body['status'] ?? null;
if ($requestedStatus !== 'in_progress') {
    sendJson(400, [
        'error' => 'This endpoint only supports {"status": "in_progress"}, '
            . 'to reactivate a withdrawn enrollment',
    ]);
}

try {
    $pdo = getDbConnection();

    $stmt = $pdo->prepare(
        'SELECT e.id, e.status, e.student_id, e.course_id, c.code, c.is_active
         FROM enrollments e
         JOIN courses c ON c.id = e.course_id
         WHERE e.id = :id'
    );
    $stmt->execute(['id' => $enrollmentId]);
    $enrollment = $stmt->fetch();

    if ($enrollment === false) {
        sendJson(404, ['error' => "Enrollment {$enrollmentId} not found"]);
    }

    if ($enrollment['status'] !== 'withdrawn') {
        sendJson(409, [
            'error'  => "Enrollment {$enrollmentId} is not withdrawn "
                . "(status: {$enrollment['status']}) and cannot be reactivated",
            'reason' => 'not_withdrawn',
        ]);
    }

    if (!(int) $enrollment['is_active']) {
        sendJson(422, [
            'error' => "Course {$enrollment['code']} is inactive and cannot be reactivated",
        ]);
    }

    $pdo->beginTransaction();
    try {
        $update = $pdo->prepare(
            "UPDATE enrollments
             SET status = 'in_progress', progress_percent = 0, completed_at = NULL
             WHERE id = :id AND status = 'withdrawn'"
        );
        $update->execute(['id' => $enrollmentId]);

        if ($update->rowCount() === 0) {
            // Race: another request changed this enrollment's status between
            // our SELECT and UPDATE.
            $pdo->rollBack();
            sendJson(409, [
                'error'  => "Enrollment {$enrollmentId} is no longer withdrawn",
                'reason' => 'not_withdrawn',
            ]);
        }

        $history = $pdo->prepare(
            "INSERT INTO enrollment_status_history (enrollment_id, old_status, new_status)
             VALUES (:enrollment_id, 'withdrawn', 'in_progress')"
        );
        $history->execute(['enrollment_id' => $enrollmentId]);

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }

    sendJson(200, buildCourseItem(
        $pdo,
        (int) $enrollment['student_id'],
        (int) $enrollment['course_id'],
        $enrollmentId,
        'in_progress',
        0
    ));
} catch (PDOException $e) {
    error_log('update_enrollment.php DB error: ' . $e->getMessage());
    sendJson(500, ['error' => 'Internal server error']);
}
