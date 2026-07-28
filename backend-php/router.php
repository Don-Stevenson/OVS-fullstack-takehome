<?php

declare(strict_types=1);

/**
 * Router for PHP's built-in dev server (php -S ... router.php).
 *
 * Only exists to support the one path-based route this API has,
 * PATCH /enrollments/{id}. Every other request is untouched: returning
 * false tells the built-in server to resolve the request against the
 * filesystem exactly as it would with no router at all, so
 * get_courses.php and enroll.php keep working as plain flat scripts.
 */

$uri = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?? '/';

if (preg_match('#^/enrollments/(\d+)$#', $uri, $matches) === 1) {
    $_GET['enrollment_id'] = $matches[1];
    require __DIR__ . '/update_enrollment.php';
    return true;
}

return false;
