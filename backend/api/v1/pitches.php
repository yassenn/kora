<?php
require_once '../../core/initialize.php';

$ip = $_SERVER['REMOTE_ADDR'];
if (!RateLimiter::check($_SERVER['SCRIPT_NAME'] . "_$ip", 60, 60)) {
    ApiResponse::error('Too many requests. Please try again later.', 429);
}

$pitch = new Pitch();
$method = $_SERVER['REQUEST_METHOD'];

// Roles allowed to list and manage their own pitches. ('owner' was a typo that locked owners out.)
const PITCH_MANAGER_ROLES = ['pitch_owner', 'admin'];

/** Pull only the editable fields from the request body. */
function pitchFields($data) {
    return [
        'name' => trim((string)($data['name'] ?? '')),
        'location' => trim((string)($data['location'] ?? '')),
        'price_per_hour' => $data['price_per_hour'] ?? null,
        'contact_number' => isset($data['contact_number']) && $data['contact_number'] !== '' ? trim((string)$data['contact_number']) : null,
        'opening_hours' => isset($data['opening_hours']) && $data['opening_hours'] !== '' ? trim((string)$data['opening_hours']) : null,
        'description' => isset($data['description']) ? trim((string)$data['description']) : null,
        'latitude' => $data['latitude'] ?? null,
        'longitude' => $data['longitude'] ?? null,
        'surface' => $data['surface'] ?? null,
        'is_indoor' => $data['is_indoor'] ?? 0,
    ];
}

try {
    $decoded = validateBearerToken();
    $viewerId = $decoded ? (int)$decoded->user_id : null;
    $isAdmin = $decoded && $decoded->user_type === 'admin';

    switch ($method) {
        case 'GET':
            if (isset($_GET['id'])) {
                $id = intval($_GET['id']);
                $row = $pitch->getPitchById($id, true);
                // Pending / denied pitches are only visible to their owner and admins.
                $isOwner = $row && $viewerId && (int)$row->owner_id === $viewerId;
                if (!$row || ($row->status !== 'approved' && !$isOwner && !$isAdmin)) {
                    ApiResponse::error('Pitch not found', 404);
                }
                if (!$isOwner && !$isAdmin) {
                    unset($row->contact_number);
                }
                $row->images = (new PitchImage())->forPitch($id);
                ApiResponse::success('Pitch retrieved', $row);
            } elseif (isset($_GET['recent'])) {
                ApiResponse::success('Recent pitches retrieved', $pitch->getRecentPitches($_GET['limit'] ?? 5));
            } else {
                ApiResponse::success('Pitches retrieved', $pitch->getPitches($viewerId, $isAdmin, $_GET));
            }
            break;

        case 'POST':
            $decoded = requireBearerToken();
            if (!in_array($decoded->user_type, PITCH_MANAGER_ROLES, true)) {
                ApiResponse::error('Only pitch owners can list pitches. Ask the Kora team to enable your owner account.', 403);
            }
            $data = getJsonInput();
            $fields = pitchFields($data);
            $errors = $pitch->getValidationErrors($fields);
            if ($errors) {
                ApiResponse::validationError('Please fix the highlighted fields', $errors);
            }
            // Owners always submit for review; only admins may create a pitch that is live straight away.
            $fields['owner_id'] = (int)$decoded->user_id;
            $fields['status'] = $isAdmin && ($data['status'] ?? '') === 'approved' ? 'approved' : 'pending';

            $newId = $pitch->addPitch($fields);
            if (!$newId) {
                ApiResponse::error('Pitch creation failed', 500);
            }
            ApiResponse::success($fields['status'] === 'pending' ? 'Pitch submitted for review' : 'Pitch created', ['id' => $newId, 'status' => $fields['status']]);
            break;

        case 'PUT':
            $decoded = requireBearerToken();
            if (!in_array($decoded->user_type, PITCH_MANAGER_ROLES, true)) {
                ApiResponse::error('Only pitch owners can edit pitches', 403);
            }
            $data = getJsonInput();
            if (empty($data['id'])) {
                ApiResponse::validationError('Pitch ID is required');
            }
            $existing = $pitch->getPitchById(intval($data['id']), true);
            $isOwner = $existing && (int)$existing->owner_id === (int)$decoded->user_id;
            if (!$existing || (!$isOwner && !$isAdmin)) {
                ApiResponse::error('Pitch not found', 404);
            }

            $statusOnly = isset($data['status']) && count(array_diff(array_keys($data), ['id', 'status'])) === 0;

            if ($statusOnly) {
                // Approving / rejecting is an admin decision. Owners can never set their own status.
                if (!$isAdmin) {
                    ApiResponse::error('Only Kora admins can approve or reject pitches', 403);
                }
                Validator::validateEnum($data['status'], ['pending', 'approved', 'denied'], 'status');
                $pitch->updatePitchStatus($existing->id, $data['status']);
                if ($data['status'] !== $existing->status) {
                    $msg = $data['status'] === 'approved'
                        ? "Your pitch \"{$existing->name}\" is live. Players can now book it."
                        : ($data['status'] === 'denied' ? "Your pitch \"{$existing->name}\" was not approved. Edit it and resubmit." : null);
                    if ($msg) (new Notification())->addNotification($existing->owner_id, $msg);
                }
                ApiResponse::success('Pitch status updated', ['id' => (int)$existing->id, 'status' => $data['status']]);
            }

            $fields = pitchFields(array_merge((array)$existing, $data));
            $errors = $pitch->getValidationErrors($fields);
            if ($errors) {
                ApiResponse::validationError('Please fix the highlighted fields', $errors);
            }
            // Editing details keeps an approved pitch live; a rejected pitch goes back into review.
            $status = $existing->status === 'denied' && !$isAdmin ? 'pending' : $existing->status;
            $pitch->updatePitch($existing->id, $fields, $status);
            ApiResponse::success($status === 'pending' && $existing->status === 'denied' ? 'Pitch resubmitted for review' : 'Pitch updated', ['id' => (int)$existing->id, 'status' => $status]);
            break;

        case 'DELETE':
            $decoded = requireBearerToken();
            $data = getJsonInput();
            $id = intval($data['id'] ?? $_GET['id'] ?? 0);
            $existing = $id ? $pitch->getPitchById($id, true) : null;
            $isOwner = $existing && (int)$existing->owner_id === (int)$decoded->user_id;
            if (!$existing || (!$isOwner && !$isAdmin)) {
                ApiResponse::error('Pitch not found', 404);
            }
            if ($pitch->hasMatches($id)) {
                throw new DomainException('Games have been booked on this pitch, so it can’t be deleted. Ask an admin to unlist it instead.');
            }
            $pitch->deletePitch($id);
            ApiResponse::success('Pitch deleted');
            break;

        default:
            ApiResponse::error('Method not allowed', 405);
    }
} catch (Exception $e) {
    handleException($e);
}
