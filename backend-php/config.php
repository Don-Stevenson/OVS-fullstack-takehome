<?php

declare(strict_types=1);

/**
 * Database connection helper.
 *
 * Connection settings come from environment variables, with sensible
 * defaults that match db/schema_and_seed.sql for local development:
 *
 *   DB_HOST (default 127.0.0.1)
 *   DB_PORT (default 3306)
 *   DB_NAME (default ovs_takehome)
 *   DB_USER (default root)
 *   DB_PASS (default '')
 *
 * A .env file (see .env.example) next to this file is optional and will
 * be loaded automatically if present, without requiring any dependencies.
 */

(function (): void {
    $envPath = __DIR__ . '/.env';
    if (!is_file($envPath)) {
        return;
    }

    foreach (file($envPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
        $line = trim($line);
        if ($line === '' || str_starts_with($line, '#') || !str_contains($line, '=')) {
            continue;
        }
        [$key, $value] = explode('=', $line, 2);
        $key = trim($key);
        $value = trim($value, " \t\n\r\0\x0B\"'");
        if ($key !== '' && getenv($key) === false) {
            putenv("{$key}={$value}");
        }
    }
})();

function env(string $key, string $default): string
{
    $value = getenv($key);
    return $value === false || $value === '' ? $default : $value;
}

/**
 * Creates a PDO connection using ERRMODE_EXCEPTION so callers can rely on
 * exceptions (rather than return-value checks) for error handling.
 */
function getDbConnection(): PDO
{
    $host = env('DB_HOST', '127.0.0.1');
    $port = env('DB_PORT', '3306');
    $name = env('DB_NAME', 'ovs_takehome');
    $user = env('DB_USER', 'root');
    $pass = env('DB_PASS', '');

    $dsn = "mysql:host={$host};port={$port};dbname={$name};charset=utf8mb4";

    return new PDO($dsn, $user, $pass, [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ]);
}
