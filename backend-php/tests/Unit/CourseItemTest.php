<?php

declare(strict_types=1);

namespace Tests\Unit;

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/../../course_item.php';

/**
 * Unit tests for deriveEvaluationsAndMark() — the core mark-calculation
 * logic shared by get_courses.php, enroll.php, and update_enrollment.php
 * (see course_item.php's docblock). This is the single most impactful piece
 * of business logic in the backend: get it wrong and every student sees the
 * wrong grade. It's a pure function (no PDO/DB), so it's tested directly
 * with hand-built row fixtures rather than needing a database.
 *
 * The ENG4U and SBI4U cases mirror the fixtures asserted against in
 * frontend-next/tests/e2e/my-courses.spec.ts so the same "known good"
 * numbers are pinned at both the unit and end-to-end layers.
 */
final class CourseItemTest extends TestCase
{
    /** @param array<int, array<string, mixed>> $overrides merged onto a base evaluation row */
    private function row(array $overrides): array
    {
        return array_merge([
            'evaluation_id' => 1,
            'evaluation_name' => 'Quiz 1',
            'evaluation_category' => 'quiz',
            'weight_percent' => '10.00',
            'out_of' => '20.00',
            'student_evaluation_id' => null,
            'score' => null,
        ], $overrides);
    }

    public function testNoRowsYieldsEmptyListAndNullMark(): void
    {
        $result = deriveEvaluationsAndMark([]);

        $this->assertSame([], $result['evaluations']);
        $this->assertNull($result['mark']);
    }

    public function testCourseWithNoEvaluationsDefinedIsSkipped(): void
    {
        // LEFT JOIN course_evaluations with none defined yields one row of
        // all-NULL evaluation columns, not zero rows.
        $result = deriveEvaluationsAndMark([
            $this->row(['evaluation_id' => null, 'student_evaluation_id' => null]),
        ]);

        $this->assertSame([], $result['evaluations']);
        $this->assertNull($result['mark']);
    }

    public function testNotStartedWhenNoStudentEvaluationRow(): void
    {
        $result = deriveEvaluationsAndMark([
            $this->row(['student_evaluation_id' => null, 'score' => null]),
        ]);

        $this->assertSame('not_started', $result['evaluations'][0]['state']);
        $this->assertNull($result['evaluations'][0]['score']);
        $this->assertNull($result['mark']);
    }

    public function testSubmittedUngradedWhenRowExistsWithNullScore(): void
    {
        $result = deriveEvaluationsAndMark([
            $this->row(['student_evaluation_id' => 501, 'score' => null]),
        ]);

        $this->assertSame('submitted_ungraded', $result['evaluations'][0]['state']);
        $this->assertNull($result['evaluations'][0]['score']);
        // An ungraded submission must not count as a zero in the mark.
        $this->assertNull($result['mark']);
    }

    public function testGradedWhenRowHasNonNullScore(): void
    {
        $result = deriveEvaluationsAndMark([
            $this->row(['student_evaluation_id' => 501, 'score' => '18.00']),
        ]);

        $this->assertSame('graded', $result['evaluations'][0]['state']);
        $this->assertSame(18.0, $result['evaluations'][0]['score']);
        // Single fully-graded evaluation -> mark equals its own percent.
        $this->assertSame(90.0, $result['mark']);
    }

    public function testUngradedEvaluationsAreExcludedNotTreatedAsZero(): void
    {
        // Mirrors the SBI4U fixture in db/schema_and_seed.sql: Quiz 1 (10%)
        // and Assignment 1 (20%) graded, Midterm Test (30%) submitted but
        // ungraded, Final Exam (40%) not started. Weights are renormalized
        // over the 30% that's actually graded, not the full 100%.
        $result = deriveEvaluationsAndMark([
            $this->row([
                'evaluation_id' => 1, 'evaluation_name' => 'Quiz 1',
                'weight_percent' => '10.00', 'out_of' => '20.00',
                'student_evaluation_id' => 1, 'score' => '17.00',
            ]),
            $this->row([
                'evaluation_id' => 2, 'evaluation_name' => 'Assignment 1',
                'weight_percent' => '20.00', 'out_of' => '40.00',
                'student_evaluation_id' => 2, 'score' => '36.00',
            ]),
            $this->row([
                'evaluation_id' => 3, 'evaluation_name' => 'Midterm Test',
                'weight_percent' => '30.00', 'out_of' => '60.00',
                'student_evaluation_id' => 3, 'score' => null,
            ]),
            $this->row([
                'evaluation_id' => 4, 'evaluation_name' => 'Final Exam',
                'weight_percent' => '40.00', 'out_of' => '100.00',
                'student_evaluation_id' => null, 'score' => null,
            ]),
        ]);

        $this->assertCount(4, $result['evaluations']);
        $this->assertSame('graded', $result['evaluations'][0]['state']);
        $this->assertSame('graded', $result['evaluations'][1]['state']);
        $this->assertSame('submitted_ungraded', $result['evaluations'][2]['state']);
        $this->assertSame('not_started', $result['evaluations'][3]['state']);

        // (17/20*10 + 36/40*20) / 30 * 100 = 88.33, NOT ~44.2 if the
        // ungraded midterm were wrongly counted as a 0/60.
        $this->assertSame(88.33, $result['mark']);
    }

    public function testFullyGradedCourseWeightsSumToWholeMark(): void
    {
        // Mirrors the ENG4U fixture (Amara Okafor) in db/schema_and_seed.sql
        // and the Playwright spec's asserted 86.7% display value.
        $result = deriveEvaluationsAndMark([
            $this->row(['evaluation_id' => 1, 'weight_percent' => '10.00', 'out_of' => '20.00', 'student_evaluation_id' => 1, 'score' => '18.00']),
            $this->row(['evaluation_id' => 2, 'weight_percent' => '20.00', 'out_of' => '40.00', 'student_evaluation_id' => 2, 'score' => '34.00']),
            $this->row(['evaluation_id' => 3, 'weight_percent' => '30.00', 'out_of' => '60.00', 'student_evaluation_id' => 3, 'score' => '51.00']),
            $this->row(['evaluation_id' => 4, 'weight_percent' => '40.00', 'out_of' => '100.00', 'student_evaluation_id' => 4, 'score' => '88.00']),
        ]);

        $this->assertSame(86.7, $result['mark']);
    }

    public function testOutOfZeroDoesNotDivideByZero(): void
    {
        $result = deriveEvaluationsAndMark([
            $this->row(['out_of' => '0.00', 'student_evaluation_id' => 1, 'score' => '0.00']),
        ]);

        $this->assertSame(0.0, $result['mark']);
    }
}
