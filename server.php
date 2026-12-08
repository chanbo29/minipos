<?php

/**
 * Router for PHP's built-in web server.
 *
 * Used by "composer dev" / "composer serve" instead of "php artisan serve",
 * which fails on some Windows PHP installs with "Failed to listen ... (reason: ?)".
 */
$uri = urldecode(parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?? '/');

// Serve real files from /public (build assets, favicon, ...) directly.
if ($uri !== '/' && is_file(__DIR__.'/public'.$uri)) {
    return false;
}

require_once __DIR__.'/public/index.php';
