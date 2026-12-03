<?php
// Pitch owner earnings from real bookings.
require_once __DIR__ . '/_common.php';
try {
    $decoded = requireBearerToken();
    if ($method !== 'GET') ApiResponse::error('Method not allowed', 405);
    if (!in_array($decoded->user_type, ['pitch_owner', 'admin'], true)) ApiResponse::error('Only pitch owners have earnings', 403);
    $ownerId = $decoded->user_type === 'admin' && isset($_GET['owner_id']) ? (int)$_GET['owner_id'] : (int)$decoded->user_id;
    (new SoccerMatch())->runMaintenance();
    ApiResponse::success('Earnings', (new Booking())->ownerEarnings($ownerId));
} catch (Exception $e) {
    handleException($e);
}
