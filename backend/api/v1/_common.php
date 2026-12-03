<?php
// Shared bootstrap for the newer endpoints: init + rate limit + method.
require_once __DIR__ . '/../../core/initialize.php';
if (!RateLimiter::check($_SERVER['SCRIPT_NAME'] . '_' . ($_SERVER['REMOTE_ADDR'] ?? ''), 60, 60)) {
    ApiResponse::error('Too many requests. Please try again later.', 429);
}
$method = $_SERVER['REQUEST_METHOD'];
