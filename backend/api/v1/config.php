<?php
// Public app configuration: pricing rule and payment settings, so the app never hard-codes them.
require_once __DIR__ . '/_common.php';
try {
    if ($method !== 'GET') ApiResponse::error('Method not allowed', 405);
    ApiResponse::success('Config', Fees::publicConfig() + ['sizes' => SoccerMatch::SIZES, 'durations' => SoccerMatch::DURATIONS, 'max_upcoming' => SoccerMatch::MAX_UPCOMING]);
} catch (Exception $e) {
    handleException($e);
}
