<?php
require_once '../../core/initialize.php';

$ip = $_SERVER['REMOTE_ADDR'];
if (!RateLimiter::check($_SERVER['SCRIPT_NAME'] . "_$ip", 60, 60)) {
    ApiResponse::error('Too many requests. Please try again later.', 429);
}

$match = new SoccerMatch();
$method = $_SERVER['REQUEST_METHOD'];

try {
    $match->runMaintenance();
    $viewer = validateBearerToken();
    $viewerId = $viewer ? (int)$viewer->user_id : null;
    $isAdmin = $viewer && $viewer->user_type === 'admin';

    switch ($method) {
        case 'GET':
            if (isset($_GET['all'])) {
                // Admins: every upcoming game. Pitch owners: games on their own pitches.
                $decoded = requireBearerToken();
                if ($decoded->user_type === 'admin') {
                    ApiResponse::success('All matches retrieved', $match->getMatches());
                } elseif ($decoded->user_type === 'pitch_owner') {
                    ApiResponse::success('Matches on your pitches', $match->getMatchesForOwner($decoded->user_id));
                }
                ApiResponse::error('Not allowed', 403);
            } elseif (isset($_GET['id'])) {
                $match_id = intval($_GET['id']);
                $row = $match_id > 0 ? $match->getMatchById($match_id) : null;
                if (!$row || !$match->canView($row, $viewerId, $isAdmin)) {
                    ApiResponse::error('Game not found', 404);
                }
                $row->capacity = SoccerMatch::capacity($row->match_size);
                $row->players = $match->getMatchPlayers($match_id);
                $row->min_players = (int)($row->min_players ?: $row->capacity);
                $booking = (new Booking())->getForMatch($match_id);
                $row->booking = $booking ? [
                    'pitch_cost' => (float)$booking->pitch_cost,
                    'fee' => (float)$booking->fee,
                    'total' => (float)$booking->total,
                    'per_player' => (float)$booking->per_player,
                    'expected_per_player' => Booking::effectivePerPlayer($booking, count($row->players), $row->min_players),
                    'status' => $booking->status,
                ] : null;
                $row->waitlist_count = $match->waitlistCount($match_id);
                $row->my_waitlist_position = $viewerId ? $match->waitlistPosition($match_id, $viewerId) : null;
                if ($viewerId) {
                    $pay = (new Booking())->getPayment($match_id, $viewerId);
                    $row->my_payment = $pay ? ['status' => $pay->status, 'amount' => (float)$pay->amount, 'refunded' => (float)$pay->refunded] : null;
                }
                $row->can_chat = $viewerId ? $match->canChat($row, $viewerId, $isAdmin) : false;
                unset($row->pitch_owner_id);
                ApiResponse::success('Match retrieved', $row);
            } elseif (isset($_GET['upcoming_for_user_id'])) {
                $decoded = requireBearerToken();
                $user_id = intval($_GET['upcoming_for_user_id']);
                if ($user_id !== (int)$decoded->user_id && $decoded->user_type !== 'admin') {
                    ApiResponse::error('Unauthorized access to upcoming matches', 403);
                }
                ApiResponse::success('Upcoming matches retrieved', $match->getUserUpcomingMatches($user_id));
            } elseif (isset($_GET['recent_for_user_id'])) {
                $decoded = requireBearerToken();
                if ((int)$_GET['recent_for_user_id'] !== (int)$decoded->user_id && $decoded->user_type !== 'admin') {
                    ApiResponse::error('Not allowed', 403);
                }
                ApiResponse::success('Recent games retrieved', $match->getUserRecentCompleted((int)$_GET['recent_for_user_id']));
            } elseif (isset($_GET['check_availability'], $_GET['pitch_id'], $_GET['date'])) {
                ApiResponse::success('Occupied slots retrieved', $match->getOccupiedSlots(intval($_GET['pitch_id']), $_GET['date']));
            } else {
                ApiResponse::success('Matches retrieved', $match->getPublicMatches($_GET));
            }
            break;

        case 'POST':
            $decoded = requireBearerToken();
            $data = getJsonInput();
            // The organizer is always the signed-in user, whatever the client sent.
            $data['creator_id'] = (int)$decoded->user_id;
            $errors = $match->getCreationErrors($data);
            if ($errors) {
                ApiResponse::validationError('Please fix the highlighted fields', $errors);
            }
            $newId = $match->createMatch($data);
            ApiResponse::success('Match created successfully', ['id' => $newId]);
            break;

        case 'PUT':
            $decoded = requireBearerToken();
            $data = getJsonInput();
            $isAdmin = $decoded->user_type === 'admin';

            if (($data['type'] ?? null) === 'update_stats') {
                if (empty($data['match_id']) || empty($data['player_id']) || !isset($data['goals'], $data['assists'])) {
                    ApiResponse::validationError('match_id, player_id, goals and assists are required');
                }
                $existing = $match->getMatchById($data['match_id']);
                if (!$existing || ((int)$existing->creator_id !== (int)$decoded->user_id && !$isAdmin)) {
                    ApiResponse::error('Only the organizer can record stats for this game', 403);
                }
                if ($existing->status !== 'completed' && !$isAdmin) {
                    throw new DomainException('Stats can be recorded once the game has finished.');
                }
                $match->updatePlayerStats($data);
                ApiResponse::success('Player stats updated');
            }

            if (empty($data['id'])) {
                ApiResponse::validationError('Match ID is required');
            }
            $existing = $match->getMatchById($data['id']);
            if (!$existing || ((int)$existing->creator_id !== (int)$decoded->user_id && !$isAdmin)) {
                ApiResponse::error('Only the organizer can change this game', 403);
            }
            $match->updateMatch($existing, $data, $isAdmin);
            ApiResponse::success('Match updated successfully');
            break;

        case 'PATCH':
            $decoded = requireBearerToken();
            $data = getJsonInput();
            if (empty($data['match_id'])) {
                ApiResponse::validationError('match_id is required');
            }
            $data['player_id'] = $data['player_id'] ?? $decoded->user_id;
            if ((int)$data['player_id'] !== (int)$decoded->user_id && $decoded->user_type !== 'admin') {
                ApiResponse::error('You can only join a game yourself', 403);
            }
            unset($data['from_waitlist']);
            if (!empty($data['waitlist'])) {
                $pos = $match->joinWaitlist($data['match_id'], $data['player_id']);
                ApiResponse::success("You're #$pos on the waitlist. We'll add you automatically if a spot opens.", ['position' => $pos]);
            }
            $match->joinMatch($data);
            ApiResponse::success('Player joined match successfully');
            break;

        case 'DELETE':
            $decoded = requireBearerToken();
            $data = getJsonInput();
            $match_id = $data['id'] ?? $data['match_id'] ?? $_GET['id'] ?? $_GET['match_id'] ?? null;
            $player_id = $data['player_id'] ?? $_GET['player_id'] ?? null;
            if (!$match_id) {
                ApiResponse::validationError('match_id is required');
            }

            if ($player_id) {
                if ((int)$player_id !== (int)$decoded->user_id && $decoded->user_type !== 'admin') {
                    ApiResponse::error('You can only leave a game yourself', 403);
                }
                if (!empty($data['waitlist']) || !empty($_GET['waitlist'])) {
                    $match->removeFromWaitlist($match_id, $player_id);
                    ApiResponse::success('Removed from the waitlist');
                }
                $res = $match->leaveMatch($match_id, $player_id);
                ApiResponse::success(is_array($res) && !$res['refunded']
                    ? 'You left the game. The game was already confirmed, so your share is only refunded if someone takes your spot.'
                    : 'You left the game. You won’t be charged.', $res);
            }

            $existing = $match->getMatchById($match_id);
            if (!$existing || ((int)$existing->creator_id !== (int)$decoded->user_id && $decoded->user_type !== 'admin')) {
                ApiResponse::error('Only the organizer can delete this game', 403);
            }
            $match->deleteMatch($match_id);
            ApiResponse::success('Match deleted successfully');
            break;

        default:
            ApiResponse::error('Method not allowed', 405);
    }
} catch (Exception $e) {
    handleException($e);
}
