<?php

declare(strict_types=1);

/**
 * GET /get_students.php
 *
 * Returns every student, ordered by name, so callers (e.g. the frontend's
 * landing page) can list real students instead of hardcoding ids.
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

try {
    $pdo = getDbConnection();

    $stmt = $pdo->query(
        'SELECT id, first_name, last_name, email
         FROM students
         ORDER BY first_name, last_name'
    );
    $rows = $stmt->fetchAll();

    $students = array_map(
        static fn (array $row): array => [
            'id'         => (int) $row['id'],
            'first_name' => $row['first_name'],
            'last_name'  => $row['last_name'],
            'email'      => $row['email'],
        ],
        $rows
    );

    sendJson(200, ['students' => $students]);
} catch (PDOException $e) {
    error_log('get_students.php DB error: ' . $e->getMessage());
    sendJson(500, ['error' => 'Internal server error']);
}
