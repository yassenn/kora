<?php
// Pitch blocked hours. GET ?pitch_id=&from=&to= (public) · POST {pitch_id, starts_at, ends_at, reason} · DELETE ?id=
require_once __DIR__ . '/_common.php';
try {
    $blocks = new PitchBlock();
    if ($method === 'GET') {
        $pitchId = (int)($_GET['pitch_id'] ?? 0);
        $from = $_GET['from'] ?? koraNow();
        $to = $_GET['to'] ?? koraNow('+60 days');
        ApiResponse::success('Blocked hours', $blocks->forRange($pitchId, $from, $to));
    }
    $decoded = requireBearerToken();
    $isAdmin = $decoded->user_type === 'admin';
    if ($method === 'POST') {
        $data = getJsonInput();
        $pitch = (new Pitch())->getPitchById((int)($data['pitch_id'] ?? 0), true);
        if (!$pitch || ((int)$pitch->owner_id !== (int)$decoded->user_id && !$isAdmin)) ApiResponse::error('Pitch not found', 404);
        $id = $blocks->create($pitch->id, $data['starts_at'] ?? '', $data['ends_at'] ?? '', isset($data['reason']) && $data['reason'] !== '' ? $data['reason'] : null);
        ApiResponse::success('Hours blocked', ['id' => $id]);
    } elseif ($method === 'DELETE') {
        $b = $blocks->getById((int)($_GET['id'] ?? (getJsonInput()['id'] ?? 0)));
        if (!$b || ((int)$b->owner_id !== (int)$decoded->user_id && !$isAdmin)) ApiResponse::error('Not found', 404);
        $blocks->delete($b->id);
        ApiResponse::success('Pitch reopened for those hours');
    }
    ApiResponse::error('Method not allowed', 405);
} catch (Exception $e) {
    handleException($e);
}
