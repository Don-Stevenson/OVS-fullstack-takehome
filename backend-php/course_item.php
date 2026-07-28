<?php

declare(strict_types=1);

/**
 * Shared "course item" shaping, used by every endpoint that returns a single
 * enrollment in the same shape as one entry in get_courses.php's `courses`
 * array (per-evaluation state + a computed course mark).
 *
 * get_courses.php keeps its own batched query (a student's whole course list
 * in one round trip) for listing performance, but funnels its rows through
 * deriveEvaluationsAndMark() below so the state-derivation and mark formula
 * live in exactly one place instead of being copied per endpoint.
 */

/**
 * Turns a flat set of course_evaluations rows (LEFT JOINed against a single
 * student's student_evaluations) into the `evaluations` array + `mark` used
 * in API responses.
 *
 * @param array<int, array<string, mixed>> $evalRows Rows with keys:
 *   evaluation_id, evaluation_name, evaluation_category, weight_percent,
 *   out_of, student_evaluation_id, score.
 * @return array{evaluations: list<array<string, mixed>>, mark: float|null}
 */
function deriveEvaluationsAndMark(array $evalRows): array
{
    $evaluations = [];
    $gradedWeightSum = 0.0;
    $weightedPercentSum = 0.0;

    foreach ($evalRows as $row) {
        if ($row['evaluation_id'] === null) {
            // Course has no evaluations defined at all.
            continue;
        }

        if ($row['student_evaluation_id'] === null) {
            $state = 'not_started';
        } elseif ($row['score'] === null) {
            $state = 'submitted_ungraded';
        } else {
            $state = 'graded';
        }

        $outOf = (float) $row['out_of'];
        $weightPercent = (float) $row['weight_percent'];
        $score = $row['score'] !== null ? (float) $row['score'] : null;

        if ($state === 'graded') {
            $percent = $outOf > 0 ? $score / $outOf : 0.0;
            $weightedPercentSum += $percent * $weightPercent;
            $gradedWeightSum += $weightPercent;
        }

        $evaluations[] = [
            'id'             => (int) $row['evaluation_id'],
            'name'           => $row['evaluation_name'],
            'category'       => $row['evaluation_category'],
            'weight_percent' => $weightPercent,
            'out_of'         => $outOf,
            'score'          => $score,
            'state'          => $state,
        ];
    }

    $mark = $gradedWeightSum > 0
        ? round(($weightedPercentSum / $gradedWeightSum) * 100, 2)
        : null;

    return ['evaluations' => $evaluations, 'mark' => $mark];
}

/**
 * Fetches a single course plus this student's evaluation state for it, and
 * shapes the result identically to a get_courses.php course item. Used
 * after creating (enroll.php) or reactivating (update_enrollment.php) an
 * enrollment, where the caller already knows the enrollment's id/status/
 * progress and just needs the rest of the item filled in.
 *
 * Note: this issues its own query (course_evaluations LEFT JOIN
 * student_evaluations) rather than reusing get_courses.php's batched query,
 * since it only ever needs a single course. That's an intentional N+1
 * tradeoff acceptable for a single-item response, not a list endpoint.
 */
function buildCourseItem(
    PDO $pdo,
    int $studentId,
    int $courseId,
    int $enrollmentId,
    string $status,
    int $progressPercent
): array {
    $courseStmt = $pdo->prepare(
        'SELECT id, code, title, grade, credit_value FROM courses WHERE id = :course_id'
    );
    $courseStmt->execute(['course_id' => $courseId]);
    $course = $courseStmt->fetch();

    $evalStmt = $pdo->prepare(
        'SELECT
            ce.id                AS evaluation_id,
            ce.name              AS evaluation_name,
            ce.category          AS evaluation_category,
            ce.weight_percent,
            ce.out_of,
            se.id                AS student_evaluation_id,
            se.score
         FROM course_evaluations ce
         LEFT JOIN student_evaluations se
             ON se.course_evaluation_id = ce.id
            AND se.student_id = :student_id
         WHERE ce.course_id = :course_id
         ORDER BY ce.position'
    );
    $evalStmt->execute(['student_id' => $studentId, 'course_id' => $courseId]);
    $evalRows = $evalStmt->fetchAll();

    ['evaluations' => $evaluations, 'mark' => $mark] = deriveEvaluationsAndMark($evalRows);

    return [
        'enrollment_id'    => $enrollmentId,
        'course_id'        => (int) $course['id'],
        'code'             => $course['code'],
        'title'            => $course['title'],
        'grade'            => (int) $course['grade'],
        'credit_value'     => (float) $course['credit_value'],
        'status'           => $status,
        'progress_percent' => $progressPercent,
        'evaluations'      => $evaluations,
        'mark'             => $mark,
    ];
}
