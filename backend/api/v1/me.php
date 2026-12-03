<?php
require_once '../../core/initialize.php';

$decoded = requireBearerToken();

$userModel = new User();
$userData = $userModel->findById($decoded->user_id);

if (!$userData) {
    ApiResponse::error('User not found', 404);
}

// Sanitize
foreach (['password', 'verification_code', 'verification_expires_at', 'fcm_token'] as $secret) {
    unset($userData->$secret);
}

ApiResponse::success('User profile retrieved', [
    'user' => $userData
]);
?>