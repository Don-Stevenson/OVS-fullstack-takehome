<?php

declare(strict_types=1);

/**
 * Shared CORS + JSON header handling for all backend-php endpoints.
 *
 * Only the local Next.js dev origin is allowed. OPTIONS preflight
 * requests are answered immediately with no body.
 */

const ALLOWED_ORIGIN = 'http://localhost:3000';

header('Access-Control-Allow-Origin: ' . ALLOWED_ORIGIN);
header('Access-Control-Allow-Methods: GET, POST, PATCH, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
header('Access-Control-Max-Age: 86400');
header('Content-Type: application/json; charset=utf-8');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
}
