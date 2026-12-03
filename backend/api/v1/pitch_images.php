<?php
// Pitch photos. GET ?pitch_id= · POST multipart (pitch_id, image) or JSON {pitch_id, image_base64} · DELETE ?id=
require_once __DIR__ . '/_common.php';
try {
    $images = new PitchImage();
    if ($method === 'GET') {
        ApiResponse::success('Photos', $images->forPitch((int)($_GET['pitch_id'] ?? 0)));
    }
    $decoded = requireBearerToken();
    $isAdmin = $decoded->user_type === 'admin';
    if ($method === 'POST') {
        $isJson = stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== false;
        $data = $isJson ? getJsonInput() : $_POST;
        $pitch = (new Pitch())->getPitchById((int)($data['pitch_id'] ?? 0), true);
        if (!$pitch || ((int)$pitch->owner_id !== (int)$decoded->user_id && !$isAdmin)) ApiResponse::error('Pitch not found', 404);
        if ($isJson) {
            // Web/mobile clients without multipart send a base64 data URL.
            $b64 = preg_replace('#^data:image/[a-z]+;base64,#i', '', (string)($data['image_base64'] ?? ''));
            $bin = base64_decode($b64, true);
            if ($bin === false || $bin === '') ApiResponse::validationError('No photo received');
            if (strlen($bin) > PitchImage::MAX_BYTES) ApiResponse::validationError('Photos must be under 5 MB.');
            $tmp = tempnam(sys_get_temp_dir(), 'kora');
            file_put_contents($tmp, $bin);
            $file = ['tmp_name' => $tmp, 'error' => 0];
        } else {
            $file = $_FILES['image'] ?? null;
            if (!$file) ApiResponse::validationError('No photo received');
        }
        ApiResponse::success('Photo added', $images->store($pitch->id, $file));
    } elseif ($method === 'DELETE') {
        $img = $images->getById((int)($_GET['id'] ?? (getJsonInput()['id'] ?? 0)));
        if (!$img || ((int)$img->owner_id !== (int)$decoded->user_id && !$isAdmin)) ApiResponse::error('Not found', 404);
        $images->delete($img);
        ApiResponse::success('Photo removed');
    }
    ApiResponse::error('Method not allowed', 405);
} catch (Exception $e) {
    handleException($e);
}
