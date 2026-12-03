<?php
// Weekly recurring games. GET (mine) · POST {pitch_id, match_type, match_size, duration, match_date, weeks, min_players} · DELETE ?id= (stop)
require_once __DIR__ . '/_common.php';
try {
    $decoded = requireBearerToken();
    $series = new Series();
    if ($method === 'GET') {
        ApiResponse::success('Series', $series->forUser($decoded->user_id));
    } elseif ($method === 'POST') {
        $data = getJsonInput();
        $data['creator_id'] = (int)$decoded->user_id;
        $errors = (new SoccerMatch())->getCreationErrors($data);
        if (isset($data['weeks']) && (!is_numeric($data['weeks']) || (int)$data['weeks'] < 2 || (int)$data['weeks'] > Series::MAX_WEEKS)) {
            $errors['weeks'] = 'Repeat for 2 to ' . Series::MAX_WEEKS . ' weeks';
        }
        if ($errors) ApiResponse::validationError('Please fix the highlighted fields', $errors);
        $result = $series->create($data);
        $msg = count($result['created']) . ' game(s) booked';
        if ($result['skipped']) $msg .= ', ' . count($result['skipped']) . ' week(s) skipped';
        ApiResponse::success($msg . '. Later weeks are booked automatically two weeks ahead.', $result);
    } elseif ($method === 'DELETE') {
        $id = (int)($_GET['id'] ?? (getJsonInput()['id'] ?? 0));
        $s = $series->get($id);
        if (!$s || ((int)$s->creator_id !== (int)$decoded->user_id && $decoded->user_type !== 'admin')) {
            ApiResponse::error('Series not found', 404);
        }
        $series->stop($id);
        ApiResponse::success('Series stopped. Games already booked stay on; cancel them one by one if needed.');
    }
    ApiResponse::error('Method not allowed', 405);
} catch (Exception $e) {
    handleException($e);
}
