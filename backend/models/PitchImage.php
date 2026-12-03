<?php
/** Pitch photos. Files live in backend/uploads/pitches/<pitch id>/; the DB keeps their public URL. */
class PitchImage {
    private $db;
    const MAX_PER_PITCH = 8;
    const MAX_BYTES = 5 * 1024 * 1024;
    const TYPES = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];

    public function __construct() {
        $this->db = new Database;
    }

    public function forPitch($pitchId) {
        $this->db->query('SELECT id, image_url FROM pitch_images WHERE pitch_id = :p ORDER BY id ASC');
        $this->db->bind(':p', (int)$pitchId);
        return $this->db->resultSet();
    }

    public function getById($id) {
        $this->db->query('SELECT i.*, p.owner_id FROM pitch_images i JOIN pitches p ON p.id = i.pitch_id WHERE i.id = :id');
        $this->db->bind(':id', (int)$id);
        return $this->db->single();
    }

    public static function publicBase() {
        $base = getenv('PUBLIC_BASE_URL');
        if ($base) return rtrim($base, '/');
        $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
        return $scheme . '://' . ($_SERVER['HTTP_HOST'] ?? 'localhost');
    }

    /** Validates and stores an uploaded file ($_FILES entry, or ['tmp_name'=>…] for base64 uploads). */
    public function store($pitchId, $file) {
        if (count($this->forPitch($pitchId)) >= self::MAX_PER_PITCH) {
            throw new DomainException('A pitch can have up to ' . self::MAX_PER_PITCH . ' photos. Delete one first.');
        }
        if (!empty($file['error'])) throw new DomainException('The upload failed. Try again.', 422);
        $tmp = $file['tmp_name'] ?? null;
        if (!$tmp || !is_file($tmp)) throw new DomainException('No photo received.', 422);
        if (filesize($tmp) > self::MAX_BYTES) throw new DomainException('Photos must be under 5 MB.', 422);
        $mime = (new finfo(FILEINFO_MIME_TYPE))->file($tmp);
        if (!isset(self::TYPES[$mime]) || @getimagesize($tmp) === false) {
            throw new DomainException('Upload a JPG, PNG or WebP photo.', 422);
        }
        $dir = APPROOT . '/uploads/pitches/' . (int)$pitchId;
        if (!is_dir($dir) && !mkdir($dir, 0755, true)) throw new RuntimeException('Cannot create upload folder');
        $name = bin2hex(random_bytes(12)) . '.' . self::TYPES[$mime];
        $dest = "$dir/$name";
        $moved = is_uploaded_file($tmp) ? move_uploaded_file($tmp, $dest) : rename($tmp, $dest);
        if (!$moved) throw new RuntimeException('Cannot store upload');
        $url = self::publicBase() . '/uploads/pitches/' . (int)$pitchId . '/' . $name;
        $this->db->query('INSERT INTO pitch_images (pitch_id, image_url) VALUES (:p, :u)');
        $this->db->bind(':p', (int)$pitchId);
        $this->db->bind(':u', $url);
        $this->db->execute();
        return ['id' => (int)$this->db->lastInsertId(), 'image_url' => $url];
    }

    public function delete($image) {
        $path = parse_url($image->image_url, PHP_URL_PATH);
        if ($path && strpos($path, '/uploads/pitches/') === 0) {
            $file = APPROOT . $path;
            if (is_file($file)) @unlink($file);
        }
        $this->db->query('DELETE FROM pitch_images WHERE id = :id');
        $this->db->bind(':id', (int)$image->id);
        return $this->db->execute();
    }
}
