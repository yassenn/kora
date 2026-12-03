<?php
// Game chat. GET ?match_id=&after_id= · POST {match_id, body}
require_once __DIR__ . '/_common.php';
try {
    $decoded = requireBearerToken();
    $isAdmin = $decoded->user_type === 'admin';
    $data = $method === 'POST' ? getJsonInput() : $_GET;
    $matchId = (int)($data['match_id'] ?? 0);
    $sm = new SoccerMatch();
    $match = $matchId ? $sm->getMatchById($matchId) : null;
    if (!$match || !$sm->canChat($match, $decoded->user_id, $isAdmin)) {
        ApiResponse::error('Only players in this game can use its chat', 403);
    }
    $msg = new Message();
    if ($method === 'GET') {
        ApiResponse::success('Messages', $msg->list($matchId, (int)($_GET['after_id'] ?? 0)));
    } elseif ($method === 'POST') {
        $id = $msg->post($matchId, $decoded->user_id, $data['body'] ?? '');
        ApiResponse::success('Sent', ['id' => $id]);
    }
    ApiResponse::error('Method not allowed', 405);
} catch (Exception $e) {
    handleException($e);
}
