<?php
// Post-game ratings and attendance.
// GET ?match_id= (my ratings for that game) · GET ?user_id= (reputation)
// POST {match_id, ratings: {player_id: 1..5}} · PUT {match_id, player_id, no_show: bool} (organizer)
require_once __DIR__ . '/_common.php';
try {
    $rating = new Rating();
    if ($method === 'GET' && isset($_GET['user_id'])) {
        ApiResponse::success('Reputation', $rating->summary((int)$_GET['user_id']));
    }
    $decoded = requireBearerToken();
    $sm = new SoccerMatch();
    $sm->runMaintenance();
    $data = $method === 'GET' ? $_GET : getJsonInput();
    $match = $sm->getMatchById((int)($data['match_id'] ?? 0));
    if (!$match) ApiResponse::error('Game not found', 404);

    if ($method === 'GET') {
        ApiResponse::success('Your ratings', $rating->myRatings($match->id, $decoded->user_id));
    } elseif ($method === 'POST') {
        if (empty($data['ratings']) || !is_array($data['ratings'])) ApiResponse::validationError('Rate at least one player');
        $n = $rating->rate($match, $decoded->user_id, $data['ratings']);
        ApiResponse::success("Thanks! $n rating(s) saved.");
    } elseif ($method === 'PUT') {
        if ((int)$match->creator_id !== (int)$decoded->user_id && $decoded->user_type !== 'admin') {
            ApiResponse::error('Only the organizer can mark attendance', 403);
        }
        if ($match->status !== 'completed') throw new DomainException('Mark attendance after the game has finished.');
        $players = array_column(array_map(fn($p) => (array)$p, $sm->getMatchPlayers($match->id)), null, 'id');
        $pid = (int)($data['player_id'] ?? 0);
        if (!isset($players[$pid])) throw new DomainException('That player was not in this game.', 422);
        $sm->updatePlayerStats(['match_id' => $match->id, 'player_id' => $pid,
            'goals' => $data['goals'] ?? $players[$pid]['goals'], 'assists' => $data['assists'] ?? $players[$pid]['assists'],
            'no_show' => !empty($data['no_show'])]);
        ApiResponse::success('Saved');
    }
    ApiResponse::error('Method not allowed', 405);
} catch (Exception $e) {
    handleException($e);
}
