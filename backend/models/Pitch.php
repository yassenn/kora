<?php
class Pitch {
    private $db;

    const PUBLIC_COLUMNS = "id, name, location, owner_id, status, price_per_hour, opening_hours, created_at,
        description, latitude, longitude, surface, is_indoor,
        (SELECT ROUND(AVG(r.rating), 1) FROM pitch_reviews r WHERE r.pitch_id = pitches.id) AS avg_rating,
        (SELECT COUNT(*) FROM pitch_reviews r WHERE r.pitch_id = pitches.id) AS review_count,
        (SELECT i.image_url FROM pitch_images i WHERE i.pitch_id = pitches.id ORDER BY i.id ASC LIMIT 1) AS cover_image";
    const SURFACES = ['artificial', 'natural', 'indoor', 'concrete'];
    const EXTRA_FIELDS = ['description', 'latitude', 'longitude', 'surface', 'is_indoor'];
    const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

    public function __construct() {
        $this->db = new Database;
    }

    /**
     * Listing.
     * - Admins see every pitch.
     * - Everyone else sees approved pitches, plus their own pitches in any status
     *   (so owners can track ones waiting for review).
     */
    public function getPitches($viewerId = null, $isAdmin = false, $f = []) {
        $sql = 'SELECT ' . self::PUBLIC_COLUMNS . ' FROM pitches WHERE 1=1';
        $params = [];
        if (!$isAdmin) {
            $sql .= " AND (status = 'approved' OR owner_id = :viewer)";
            $params[':viewer'] = $viewerId ?: 0;
        }
        if (!empty($f['q'])) {
            $sql .= ' AND (name LIKE :q OR location LIKE :q2)';
            $params[':q'] = '%' . $f['q'] . '%';
            $params[':q2'] = '%' . $f['q'] . '%';
        }
        if (!empty($f['surface']) && in_array($f['surface'], self::SURFACES, true)) {
            $sql .= ' AND surface = :surface';
            $params[':surface'] = $f['surface'];
        }
        if (isset($f['indoor']) && $f['indoor'] !== '') {
            $sql .= ' AND is_indoor = :indoor';
            $params[':indoor'] = filter_var($f['indoor'], FILTER_VALIDATE_BOOLEAN) ? 1 : 0;
        }
        if (isset($f['max_price']) && is_numeric($f['max_price'])) {
            $sql .= ' AND price_per_hour <= :maxp';
            $params[':maxp'] = (float)$f['max_price'];
        }
        $order = ['price' => 'price_per_hour ASC', 'newest' => 'created_at DESC', 'rating' => 'avg_rating DESC'][$f['sort'] ?? ''] ?? ($isAdmin ? 'created_at DESC' : 'name ASC');
        $sql .= ' ORDER BY ' . $order;
        $this->db->query($sql);
        foreach ($params as $k => $v) $this->db->bind($k, $v);
        $rows = Geo::applyDistance($this->db->resultSet(), $f);
        return Paginate::slice($rows, $f + ['limit' => 100]);
    }

    // contact_number is only returned to admins and the pitch's owner.
    public function getPitchById($id, $includePrivate = false) {
        $this->db->query('SELECT ' . self::PUBLIC_COLUMNS . ($includePrivate ? ', contact_number' : '') . ' FROM pitches WHERE id = :id');
        $this->db->bind(':id', $id);
        return $this->db->single();
    }

    public function addPitch($data) {
        $this->db->query('INSERT INTO pitches (name, location, owner_id, status, price_per_hour, contact_number, opening_hours, description, latitude, longitude, surface, is_indoor) VALUES (:name, :location, :owner_id, :status, :price_per_hour, :contact_number, :opening_hours, :description, :latitude, :longitude, :surface, :is_indoor)');
        $this->bindExtras($data);
        $this->db->bind(':name', $data['name']);
        $this->db->bind(':location', $data['location']);
        $this->db->bind(':owner_id', $data['owner_id']);
        $this->db->bind(':status', $data['status'] ?? 'pending');
        $this->db->bind(':price_per_hour', $data['price_per_hour']);
        $this->db->bind(':contact_number', $data['contact_number'] ?? null);
        $this->db->bind(':opening_hours', $data['opening_hours'] ?? null);

        if (!$this->db->execute()) {
            return false;
        }
        $id = (int)$this->db->lastInsertId();

        if (($data['status'] ?? 'pending') === 'pending') {
            $userModel = new User();
            $notificationModel = new Notification();
            $message = 'New pitch to review: ' . $data['name'] . ' (' . $data['location'] . ')';
            foreach ($userModel->getAdmins() as $admin) {
                $notificationModel->addNotification($admin->id, $message);
            }
        }
        return $id;
    }

    /**
     * Validation shared by create and update. Returns field => message.
     */
    public function getValidationErrors($data) {
        $errors = [];
        $name = trim((string)($data['name'] ?? ''));
        $location = trim((string)($data['location'] ?? ''));
        if (mb_strlen($name) < 3 || mb_strlen($name) > 120) {
            $errors['name'] = 'Pitch name must be 3–120 characters';
        }
        if (mb_strlen($location) < 3 || mb_strlen($location) > 255) {
            $errors['location'] = 'Address must be 3–255 characters';
        }
        if (!isset($data['price_per_hour']) || !is_numeric($data['price_per_hour']) || (float)$data['price_per_hour'] <= 0 || (float)$data['price_per_hour'] > 2000) {
            $errors['price_per_hour'] = 'Price per hour must be between 1 and 2000 €';
        }
        if (!empty($data['contact_number']) && !preg_match('/^\+?[0-9 ()-]{6,20}$/', $data['contact_number'])) {
            $errors['contact_number'] = 'Enter a valid phone number';
        }
        if (isset($data['description']) && mb_strlen((string)$data['description']) > 1000) {
            $errors['description'] = 'Keep the description under 1000 characters';
        } elseif (!empty($data['description']) && hasContactInfo($data['description'])) {
            $errors['description'] = 'Please do not put contact details in the description';
        }
        $hasLat = isset($data['latitude']) && $data['latitude'] !== '' && $data['latitude'] !== null;
        $hasLng = isset($data['longitude']) && $data['longitude'] !== '' && $data['longitude'] !== null;
        if ($hasLat !== $hasLng || ($hasLat && (!is_numeric($data['latitude']) || abs($data['latitude']) > 90 || !is_numeric($data['longitude']) || abs($data['longitude']) > 180))) {
            $errors['latitude'] = 'Pick the pitch location on the map again';
        }
        if (!empty($data['surface']) && !in_array($data['surface'], self::SURFACES, true)) {
            $errors['surface'] = 'Unknown surface';
        }
        if (!empty($data['opening_hours']) && self::parseOpeningHours($data['opening_hours']) === null) {
            $errors['opening_hours'] = 'Opening hours must look like "Monday, Tuesday | 08:00 - 22:00"';
        }
        return $errors;
    }

    /**
     * "Monday, Tuesday | 08:00 - 22:00" → ['days' => [...], 'open' => '08:00', 'close' => '22:00'].
     * Returns null when the text is not in that format.
     */
    public static function parseOpeningHours($raw) {
        if (!is_string($raw) || strpos($raw, '|') === false) return null;
        [$daysPart, $timePart] = array_map('trim', explode('|', $raw, 2));
        $days = array_values(array_filter(array_map('trim', explode(',', $daysPart)), fn($d) => in_array($d, self::DAYS, true)));
        if (!$days || !preg_match('/^([01]\d|2[0-4]):([0-5]\d)\s*-\s*([01]\d|2[0-4]):([0-5]\d)$/', $timePart, $m)) return null;
        $open = "$m[1]:$m[2]";
        $close = "$m[3]:$m[4]";
        if ($open >= $close) return null;
        return ['days' => $days, 'open' => $open, 'close' => $close];
    }

    /**
     * True when [start, start+duration) fits inside the pitch's opening hours.
     * Pitches with no structured hours accept any time.
     */
    public static function isWithinOpeningHours($pitch, DateTime $start, $durationMinutes) {
        $hours = self::parseOpeningHours($pitch->opening_hours ?? null);
        if ($hours === null) return true;
        if (!in_array($start->format('l'), $hours['days'], true)) return false;
        $end = (clone $start)->modify("+{$durationMinutes} minutes");
        if ($end->format('Y-m-d') !== $start->format('Y-m-d') && $end->format('H:i') !== '00:00') return false;
        $endHm = $end->format('Y-m-d') !== $start->format('Y-m-d') ? '24:00' : $end->format('H:i');
        return $start->format('H:i') >= $hours['open'] && $endHm <= $hours['close'];
    }

    public function getRecentPitches($limit = 5, $isAdmin = false) {
        $limit = max(1, min(20, (int)$limit));
        $this->db->query('SELECT ' . self::PUBLIC_COLUMNS . " FROM pitches WHERE status = 'approved' ORDER BY created_at DESC LIMIT :limit");
        $this->db->bind(':limit', $limit, PDO::PARAM_INT);
        return $this->db->resultSet();
    }

    // Updates details only. Status changes go through updatePitchStatus (admin) or are set by the caller.
    public function updatePitch($id, $data, $status) {
        $this->db->query('UPDATE pitches SET name = :name, location = :location, price_per_hour = :price_per_hour, contact_number = :contact_number, opening_hours = :opening_hours, status = :status, description = :description, latitude = :latitude, longitude = :longitude, surface = :surface, is_indoor = :is_indoor WHERE id = :id');
        $this->bindExtras($data);
        $this->db->bind(':id', $id);
        $this->db->bind(':name', $data['name']);
        $this->db->bind(':location', $data['location']);
        $this->db->bind(':price_per_hour', $data['price_per_hour']);
        $this->db->bind(':contact_number', $data['contact_number'] ?? null);
        $this->db->bind(':opening_hours', $data['opening_hours'] ?? null);
        $this->db->bind(':status', $status);
        return $this->db->execute();
    }

    public function updatePitchStatus($id, $status) {
        $this->db->query('UPDATE pitches SET status = :status WHERE id = :id');
        $this->db->bind(':id', $id);
        $this->db->bind(':status', $status);
        return $this->db->execute();
    }

    // Any game ever booked here (the matches → pitches foreign key blocks deleting those rows).
    public function hasMatches($id) {
        $this->db->query("SELECT COUNT(*) AS n FROM matches WHERE pitch_id = :id");
        $this->db->bind(':id', $id);
        $row = $this->db->single();
        return $row && (int)$row->n > 0;
    }

    public function deletePitch($id) {
        $this->db->query('DELETE FROM pitches WHERE id = :id');
        $this->db->bind(':id', $id);
        return $this->db->execute();
    }

    private function bindExtras($data) {
        $num = fn($v) => ($v === '' || $v === null) ? null : (float)$v;
        $this->db->bind(':description', isset($data['description']) && $data['description'] !== '' ? $data['description'] : null);
        $this->db->bind(':latitude', $num($data['latitude'] ?? null));
        $this->db->bind(':longitude', $num($data['longitude'] ?? null));
        $this->db->bind(':surface', !empty($data['surface']) ? $data['surface'] : null);
        $this->db->bind(':is_indoor', !empty($data['is_indoor']) && $data['is_indoor'] !== 'false' ? 1 : 0);
    }
}
