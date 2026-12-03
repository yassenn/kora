<?php
/**
 * Games ("matches"). All booking rules live here so every endpoint enforces the same thing:
 *  - a game can only be booked on an approved pitch, in the future, inside its opening hours,
 *    outside hours the owner blocked, and in a slot no other scheduled game overlaps;
 *  - a game never takes more players than its format allows (5v5 = 10 …); extra people wait-list;
 *  - private games can only be seen / joined by the organizer, invitees and players;
 *  - a player can be in at most MAX_UPCOMING upcoming games (recurring series are exempt);
 *  - money follows the fill-or-refund rules in Booking;
 *  - finished games are completed and settled, unfilled games are cancelled at their deadline.
 * Rule violations throw DomainException, which the API returns as 409 (or the given 4xx) with the message.
 */
class SoccerMatch {
    private $db;

    const SIZES = ['5v5', '6v6', '7v7', '8v8', '9v9', '11v11'];
    const DURATIONS = [60, 90, 120];
    const MAX_UPCOMING = 3;
    const MIN_LEAD_MINUTES = 60;
    const MAX_DAYS_AHEAD = 60;
    const LIST_COLUMNS = "m.*, p.name AS pitch_name, p.location AS pitch_location, p.price_per_hour,
        p.latitude, p.longitude, p.surface, p.is_indoor,
        (SELECT COUNT(*) FROM match_players mp WHERE mp.match_id = m.id) AS player_count,
        (SELECT b.per_player FROM bookings b WHERE b.match_id = m.id) AS per_player,
        (SELECT b.status FROM bookings b WHERE b.match_id = m.id) AS booking_status";

    public function __construct() {
        $this->db = new Database;
    }

    public static function capacity($size) {
        return (int)$size * 2;
    }

    public static function minPlayersRange($size) {
        $cap = self::capacity($size);
        return [max(2, (int)ceil($cap / 2)), $cap];
    }

    /* ---------------- Housekeeping (cron + every match request) ---------------- */

    /** Completes + settles finished games, cancels games that missed their fill deadline. */
    public function runMaintenance() {
        $now = koraNow();
        $booking = new Booking();

        // 1. Finished games → completed, surplus refunded.
        $this->db->query("SELECT id FROM matches WHERE status = 'scheduled' AND DATE_ADD(match_date, INTERVAL duration MINUTE) <= :now");
        $this->db->bind(':now', $now);
        foreach ($this->db->resultSet() as $row) {
            $this->db->beginTransaction();
            try {
                $this->db->query("UPDATE matches SET status = 'completed' WHERE id = :id AND status = 'scheduled'");
                $this->db->bind(':id', (int)$row->id);
                $this->db->execute();
                $booking->settle($row->id);
                $this->db->commit();
            } catch (Throwable $e) {
                $this->db->rollBack();
                error_log('[Kora] settle failed for game ' . $row->id . ': ' . $e->getMessage());
            }
        }

        // 2. Still collecting at the deadline and under the minimum → cancel, release holds, tell everyone.
        $this->db->query("SELECT m.id, m.min_players, m.match_size, m.creator_id,
                                 (SELECT COUNT(*) FROM match_players mp WHERE mp.match_id = m.id) AS n
                          FROM matches m JOIN bookings b ON b.match_id = m.id
                          WHERE m.status = 'scheduled' AND b.status = 'collecting'
                          AND m.fill_deadline IS NOT NULL AND m.fill_deadline <= :now");
        $this->db->bind(':now', $now);
        foreach ($this->db->resultSet() as $row) {
            $min = (int)($row->min_players ?: self::capacity($row->match_size));
            if ((int)$row->n >= $min) {
                $booking->confirmIfReady($row->id, (int)$row->n, $min);
                continue;
            }
            $players = $this->getMatchPlayers($row->id);
            $this->cancelMatch($row->id);
            foreach ($players as $p) {
                Notifier::send($p->id, $row->id, 'unfilled', "Your game didn't reach {$min} players in time, so it was cancelled. Nobody was charged.", true, 'Game cancelled');
            }
        }
    }

    /** Backwards-compatible name used by older endpoints. */
    public function completePastMatches() {
        $this->runMaintenance();
        return true;
    }

    public function getCreationErrors($data) {
        $errors = [];
        if (empty($data['pitch_id']) || !is_numeric($data['pitch_id']) || intval($data['pitch_id']) <= 0) {
            $errors['pitch_id'] = 'Choose a pitch';
        }
        if (empty($data['match_type']) || !in_array($data['match_type'], ['public', 'private'], true)) {
            $errors['match_type'] = 'Match type must be public or private';
        }
        if (empty($data['match_size']) || !in_array($data['match_size'], self::SIZES, true)) {
            $errors['match_size'] = 'Choose a team size';
        }
        if (empty($data['duration']) || !in_array((int)$data['duration'], self::DURATIONS, true)) {
            $errors['duration'] = 'Duration must be 60, 90 or 120 minutes';
        }
        if (empty($data['match_date']) || !$this->validateDateTime($data['match_date'])) {
            $errors['match_date'] = 'Date must be YYYY-MM-DD HH:MM:SS';
        }
        if (isset($data['min_players']) && $data['min_players'] !== '' && $data['min_players'] !== null && !empty($data['match_size']) && in_array($data['match_size'], self::SIZES, true)) {
            [$lo, $hi] = self::minPlayersRange($data['match_size']);
            if (!is_numeric($data['min_players']) || (int)$data['min_players'] < $lo || (int)$data['min_players'] > $hi) {
                $errors['min_players'] = "Minimum players must be between $lo and $hi";
            }
        }
        return $errors;
    }

    private function validateDateTime($dateTime) {
        $d = DateTime::createFromFormat('Y-m-d H:i:s', $dateTime);
        return $d && $d->format('Y-m-d H:i:s') === $dateTime;
    }

    /* ---------------- Reads ---------------- */

    // Every upcoming game (admins only).
    public function getMatches() {
        $this->db->query('SELECT ' . self::LIST_COLUMNS . " FROM matches m JOIN pitches p ON m.pitch_id = p.id
                          WHERE m.match_date >= :now ORDER BY m.match_date ASC");
        $this->db->bind(':now', koraNow('-1 day'));
        return $this->db->resultSet();
    }

    // Upcoming and recent games on the pitches an owner manages.
    public function getMatchesForOwner($ownerId) {
        $this->db->query('SELECT ' . self::LIST_COLUMNS . " FROM matches m JOIN pitches p ON m.pitch_id = p.id
                          WHERE p.owner_id = :owner AND m.match_date >= :since ORDER BY m.match_date ASC");
        $this->db->bind(':owner', (int)$ownerId);
        $this->db->bind(':since', koraNow('-30 days'));
        return $this->db->resultSet();
    }

    /**
     * Public upcoming games with optional filters:
     * date (Y-m-d), size, q (pitch name/area), max_price (per player), lat+lng (+radius_km) → distance_km + nearest first,
     * open_only (hide full games), page/limit.
     */
    public function getPublicMatches($f = []) {
        $sql = 'SELECT ' . self::LIST_COLUMNS . " FROM matches m JOIN pitches p ON m.pitch_id = p.id
                WHERE m.match_type = 'public' AND m.status = 'scheduled' AND m.match_date >= :now";
        $params = [':now' => koraNow()];
        if (!empty($f['date']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $f['date'])) {
            $sql .= ' AND m.match_date >= :d0 AND m.match_date < :d1';
            $params[':d0'] = $f['date'] . ' 00:00:00';
            $params[':d1'] = (new DateTime($f['date']))->modify('+1 day')->format('Y-m-d') . ' 00:00:00';
        }
        if (!empty($f['size']) && in_array($f['size'], self::SIZES, true)) {
            $sql .= ' AND m.match_size = :size';
            $params[':size'] = $f['size'];
        }
        if (!empty($f['q'])) {
            $sql .= ' AND (p.name LIKE :q OR p.location LIKE :q2)';
            $params[':q'] = '%' . $f['q'] . '%';
            $params[':q2'] = '%' . $f['q'] . '%';
        }
        $sql .= ' ORDER BY m.match_date ASC';
        $this->db->query($sql);
        foreach ($params as $k => $v) $this->db->bind($k, $v);
        $rows = $this->db->resultSet();

        foreach ($rows as $r) {
            $r->capacity = self::capacity($r->match_size);
        }
        if (!empty($f['open_only'])) {
            $rows = array_values(array_filter($rows, fn($r) => (int)$r->player_count < $r->capacity));
        }
        if (isset($f['max_price']) && is_numeric($f['max_price'])) {
            $rows = array_values(array_filter($rows, fn($r) => $r->per_player === null || (float)$r->per_player <= (float)$f['max_price']));
        }
        $rows = Geo::applyDistance($rows, $f);
        return Paginate::slice($rows, $f);
    }

    public function getMatchById($id) {
        $this->db->query('SELECT ' . self::LIST_COLUMNS . ', p.owner_id AS pitch_owner_id FROM matches m JOIN pitches p ON m.pitch_id = p.id WHERE m.id = :id');
        $this->db->bind(':id', (int)$id);
        return $this->db->single();
    }

    public function getMatchPlayers($match_id) {
        $this->db->query('SELECT u.id, u.username, u.profile_picture_url, mp.goals, mp.assists, mp.no_show FROM users u JOIN match_players mp ON u.id = mp.player_id WHERE mp.match_id = :match_id ORDER BY mp.id ASC');
        $this->db->bind(':match_id', (int)$match_id);
        return $this->db->resultSet();
    }

    public function isPlayer($matchId, $userId) {
        $this->db->query('SELECT 1 AS ok FROM match_players WHERE match_id = :m AND player_id = :u');
        $this->db->bind(':m', (int)$matchId);
        $this->db->bind(':u', (int)$userId);
        return (bool)$this->db->single();
    }

    private function hasInvitation($matchId, $userId) {
        $this->db->query("SELECT 1 AS ok FROM match_invitations WHERE match_id = :m AND invitee_id = :u AND status IN ('pending', 'accepted')");
        $this->db->bind(':m', (int)$matchId);
        $this->db->bind(':u', (int)$userId);
        return (bool)$this->db->single();
    }

    /** Public games are visible to everyone; private ones only to people involved. */
    public function canView($match, $userId, $isAdmin) {
        if ($match->match_type === 'public' || $isAdmin) return true;
        if (!$userId) return false;
        return (int)$match->creator_id === (int)$userId
            || (int)($match->pitch_owner_id ?? 0) === (int)$userId
            || $this->isPlayer($match->id, $userId)
            || $this->hasInvitation($match->id, $userId)
            || $this->waitlistPosition($match->id, $userId) !== null;
    }

    /** Organizer, players and admins can use the game chat. */
    public function canChat($match, $userId, $isAdmin) {
        return $isAdmin || (int)$match->creator_id === (int)$userId || $this->isPlayer($match->id, $userId);
    }

    public function getUserUpcomingMatches($user_id) {
        $this->db->query('SELECT DISTINCT ' . self::LIST_COLUMNS . "
                          FROM matches m
                          JOIN pitches p ON m.pitch_id = p.id
                          LEFT JOIN match_players mp2 ON m.id = mp2.match_id
                          WHERE (m.creator_id = :user_id OR mp2.player_id = :user_id2)
                          AND m.match_date >= :now
                          AND m.status = 'scheduled'
                          ORDER BY m.match_date ASC");
        $this->db->bind(':user_id', (int)$user_id);
        $this->db->bind(':user_id2', (int)$user_id);
        $this->db->bind(':now', koraNow());
        return $this->db->resultSet();
    }

    /** Games a user finished in the last 14 days (for ratings / stats). */
    public function getUserRecentCompleted($userId) {
        $this->db->query('SELECT ' . self::LIST_COLUMNS . " FROM matches m JOIN pitches p ON m.pitch_id = p.id
                          JOIN match_players mp ON mp.match_id = m.id
                          WHERE mp.player_id = :u AND m.status = 'completed' AND m.match_date >= :since
                          ORDER BY m.match_date DESC");
        $this->db->bind(':u', (int)$userId);
        $this->db->bind(':since', koraNow('-14 days'));
        return $this->db->resultSet();
    }

    /** Booked games and owner blocks for a pitch on one day, as {match_date, duration} ranges. */
    public function getOccupiedSlots($pitch_id, $date) {
        $d = DateTime::createFromFormat('Y-m-d', (string)$date);
        if (!$d || $d->format('Y-m-d') !== $date) {
            throw new DomainException('Date must be YYYY-MM-DD', 422);
        }
        $start = "$date 00:00:00";
        $end = (clone $d)->modify('+1 day')->format('Y-m-d') . ' 00:00:00';
        $this->db->query("SELECT match_date, duration, 'game' AS kind FROM matches
                          WHERE pitch_id = :pitch_id AND match_date >= :start AND match_date < :end AND status = 'scheduled'");
        $this->db->bind(':pitch_id', (int)$pitch_id);
        $this->db->bind(':start', $start);
        $this->db->bind(':end', $end);
        $slots = $this->db->resultSet();
        foreach ((new PitchBlock())->forRange($pitch_id, $start, $end) as $b) {
            $mins = (int)round((strtotime($b->ends_at) - strtotime($b->starts_at)) / 60);
            $slots[] = (object)['match_date' => $b->starts_at, 'duration' => $mins, 'kind' => 'blocked'];
        }
        return $slots;
    }

    private function countUpcomingFor($userId) {
        $this->db->query("SELECT COUNT(*) AS n FROM match_players mp JOIN matches m ON mp.match_id = m.id
                          WHERE mp.player_id = :u AND m.status = 'scheduled' AND m.match_date >= :now AND m.series_id IS NULL");
        $this->db->bind(':u', (int)$userId);
        $this->db->bind(':now', koraNow());
        $row = $this->db->single();
        return $row ? (int)$row->n : 0;
    }

    public function playerCount($matchId) {
        $this->db->query('SELECT COUNT(*) AS n FROM match_players WHERE match_id = :m');
        $this->db->bind(':m', (int)$matchId);
        return (int)$this->db->single()->n;
    }

    /* ---------------- Writes ---------------- */

    /**
     * Books the slot, opens the booking and adds the organizer as the first (paying) player.
     * $opts['series_id'] marks recurring games (exempt from the upcoming-games cap).
     * Returns the new game id.
     */
    public function createMatch($data, $opts = []) {
        if (isset($data['description']) && hasContactInfo($data['description'])) {
            throw new DomainException('Please do not share contact information in the game description.', 422);
        }
        $start = new DateTime($data['match_date']);
        $duration = (int)$data['duration'];
        $end = (clone $start)->modify("+{$duration} minutes");
        $seriesId = $opts['series_id'] ?? null;

        if ($start < new DateTime('+' . self::MIN_LEAD_MINUTES . ' minutes')) {
            throw new DomainException('Games must start at least 1 hour from now.', 422);
        }
        if ($start > new DateTime('+' . self::MAX_DAYS_AHEAD . ' days')) {
            throw new DomainException('Games can be booked up to ' . self::MAX_DAYS_AHEAD . ' days ahead.', 422);
        }
        $minPlayers = (isset($data['min_players']) && $data['min_players'] !== '' && $data['min_players'] !== null)
            ? (int)$data['min_players'] : self::capacity($data['match_size']);

        // Unfilled games are cancelled FILL_DEADLINE_HOURS before kick-off (but never sooner than 30 min from now).
        $deadline = (clone $start)->modify('-' . Payments::deadlineHours() . ' hours');
        $floor = new DateTime('+30 minutes');
        if ($deadline < $floor) $deadline = $floor;
        if ($deadline > $start) $deadline = clone $start;

        $this->db->beginTransaction();
        try {
            // Locks the pitch row so two people can't book the same slot at the same moment.
            $this->db->query('SELECT id, status, opening_hours, price_per_hour, owner_id FROM pitches WHERE id = :id FOR UPDATE');
            $this->db->bind(':id', (int)$data['pitch_id']);
            $pitch = $this->db->single();
            if (!$pitch || $pitch->status !== 'approved') {
                throw new DomainException('This pitch is not available for booking.', 422);
            }
            if (!Pitch::isWithinOpeningHours($pitch, $start, $duration)) {
                throw new DomainException('That time is outside the pitch’s opening hours.', 422);
            }
            if ((new PitchBlock())->overlaps($pitch->id, $start->format('Y-m-d H:i:s'), $end->format('Y-m-d H:i:s'))) {
                throw new DomainException('The owner has closed the pitch at that time. Pick another slot.', 422);
            }

            $this->db->query("SELECT COUNT(*) AS n FROM matches
                              WHERE pitch_id = :pitch AND status = 'scheduled'
                              AND match_date < :end AND DATE_ADD(match_date, INTERVAL duration MINUTE) > :start");
            $this->db->bind(':pitch', (int)$data['pitch_id']);
            $this->db->bind(':start', $start->format('Y-m-d H:i:s'));
            $this->db->bind(':end', $end->format('Y-m-d H:i:s'));
            if ((int)$this->db->single()->n > 0) {
                throw new DomainException('That slot was just booked by someone else. Pick another time.');
            }

            if (!$seriesId && $this->countUpcomingFor($data['creator_id']) >= self::MAX_UPCOMING) {
                throw new DomainException('You can be in up to ' . self::MAX_UPCOMING . ' upcoming games at once.');
            }

            $this->db->query('INSERT INTO matches (pitch_id, creator_id, match_type, match_size, duration, match_date, min_players, fill_deadline, series_id)
                              VALUES (:pitch_id, :creator_id, :match_type, :match_size, :duration, :match_date, :min_players, :deadline, :series)');
            $this->db->bind(':pitch_id', (int)$data['pitch_id']);
            $this->db->bind(':creator_id', (int)$data['creator_id']);
            $this->db->bind(':match_type', $data['match_type']);
            $this->db->bind(':match_size', $data['match_size']);
            $this->db->bind(':duration', $duration);
            $this->db->bind(':match_date', $start->format('Y-m-d H:i:s'));
            $this->db->bind(':min_players', $minPlayers);
            $this->db->bind(':deadline', $deadline->format('Y-m-d H:i:s'));
            $this->db->bind(':series', $seriesId);
            $this->db->execute();
            $matchId = (int)$this->db->lastInsertId();

            $booking = new Booking();
            $booking->create($matchId, $pitch->price_per_hour, $duration, $minPlayers);

            $this->db->query('INSERT INTO match_players (match_id, player_id) VALUES (:match_id, :player_id)');
            $this->db->bind(':match_id', $matchId);
            $this->db->bind(':player_id', (int)$data['creator_id']);
            $this->db->execute();
            $booking->chargePlayer($matchId, $data['creator_id']);
            $booking->confirmIfReady($matchId, 1, $minPlayers);

            $this->db->commit();
            return $matchId;
        } catch (Throwable $e) {
            $this->db->rollBack();
            throw $e;
        }
    }

    /** Adds a player and holds/charges their share. Idempotent: joining a game you're already in succeeds. */
    public function joinMatch($data) {
        $matchId = (int)$data['match_id'];
        $playerId = (int)$data['player_id'];
        $justConfirmed = false;
        $match = null;

        $this->db->beginTransaction();
        try {
            // Lock the game row so the last free spot can't be taken twice.
            $this->db->query('SELECT id, creator_id, match_type, match_size, match_date, status, min_players FROM matches WHERE id = :id FOR UPDATE');
            $this->db->bind(':id', $matchId);
            $match = $this->db->single();
            if (!$match) {
                throw new DomainException('Game not found.', 404);
            }
            if ($this->isPlayer($matchId, $playerId)) {
                $this->db->commit();
                return true;
            }
            if ($match->status !== 'scheduled' || new DateTime($match->match_date) <= new DateTime()) {
                throw new DomainException('This game has already started or was cancelled.');
            }
            if ($match->match_type === 'private' && (int)$match->creator_id !== $playerId && !$this->hasInvitation($matchId, $playerId) && empty($data['from_waitlist'])) {
                throw new DomainException('This is a private game. Ask the organizer for an invite.', 403);
            }
            $count = $this->playerCount($matchId);
            if ($count >= self::capacity($match->match_size)) {
                throw new DomainException('This game is full. Join the waitlist to get the next free spot.');
            }
            if ($this->countUpcomingFor($playerId) >= self::MAX_UPCOMING) {
                throw new DomainException('You can be in up to ' . self::MAX_UPCOMING . ' upcoming games at once. Leave one to join this.');
            }

            $this->db->query('INSERT INTO match_players (match_id, player_id) VALUES (:match_id, :player_id)');
            $this->db->bind(':match_id', $matchId);
            $this->db->bind(':player_id', $playerId);
            $this->db->execute();
            $this->removeFromWaitlist($matchId, $playerId);

            $booking = new Booking();
            $booking->chargePlayer($matchId, $playerId);
            $min = (int)($match->min_players ?: self::capacity($match->match_size));
            $justConfirmed = $booking->confirmIfReady($matchId, $count + 1, $min);
            $this->db->commit();
        } catch (Throwable $e) {
            $this->db->rollBack();
            throw $e;
        }

        // Notifications after commit, so a failed join never notifies anyone.
        $count = $this->playerCount($matchId);
        $cap = self::capacity($match->match_size);
        if ($justConfirmed) {
            foreach ($this->getMatchPlayers($matchId) as $p) {
                Notifier::send($p->id, $matchId, 'confirmed', "Your game is on! It has enough players and everyone's share has been charged.", true, 'Game confirmed');
            }
        }
        if ($cap - $count > 0 && $cap - $count <= 2) {
            Notifier::send($match->creator_id, $matchId, 'filling', "Your game is filling up: only " . ($cap - $count) . " spot(s) left.", true, 'Almost full');
        }
        return true;
    }

    /* ---------------- Waitlist ---------------- */

    public function waitlistPosition($matchId, $userId) {
        $this->db->query('SELECT player_id FROM match_waitlist WHERE match_id = :m ORDER BY id ASC');
        $this->db->bind(':m', (int)$matchId);
        foreach ($this->db->resultSet() as $i => $row) {
            if ((int)$row->player_id === (int)$userId) return $i + 1;
        }
        return null;
    }

    public function waitlistCount($matchId) {
        $this->db->query('SELECT COUNT(*) AS n FROM match_waitlist WHERE match_id = :m');
        $this->db->bind(':m', (int)$matchId);
        return (int)$this->db->single()->n;
    }

    public function joinWaitlist($matchId, $userId) {
        $match = $this->getMatchById($matchId);
        if (!$match || $match->status !== 'scheduled' || new DateTime($match->match_date) <= new DateTime()) {
            throw new DomainException('You can only wait-list upcoming games.');
        }
        if ($match->match_type === 'private' && !$this->hasInvitation($matchId, $userId) && (int)$match->creator_id !== (int)$userId) {
            throw new DomainException('This is a private game. Ask the organizer for an invite.', 403);
        }
        if ($this->isPlayer($matchId, $userId)) {
            throw new DomainException('You are already in this game.');
        }
        if ((int)$match->player_count < self::capacity($match->match_size)) {
            throw new DomainException('There are free spots, so just join the game.');
        }
        $this->db->query('INSERT IGNORE INTO match_waitlist (match_id, player_id) VALUES (:m, :u)');
        $this->db->bind(':m', (int)$matchId);
        $this->db->bind(':u', (int)$userId);
        $this->db->execute();
        return $this->waitlistPosition($matchId, $userId);
    }

    public function removeFromWaitlist($matchId, $userId) {
        $this->db->query('DELETE FROM match_waitlist WHERE match_id = :m AND player_id = :u');
        $this->db->bind(':m', (int)$matchId);
        $this->db->bind(':u', (int)$userId);
        return $this->db->execute();
    }

    /** Gives a free spot to the first person on the waitlist who can take it. Returns their id or null. */
    private function promoteFromWaitlist($matchId) {
        $this->db->query('SELECT player_id FROM match_waitlist WHERE match_id = :m ORDER BY id ASC');
        $this->db->bind(':m', (int)$matchId);
        foreach ($this->db->resultSet() as $row) {
            try {
                $this->joinMatch(['match_id' => $matchId, 'player_id' => $row->player_id, 'from_waitlist' => true]);
                Notifier::send($row->player_id, $matchId, 'promoted', "A spot opened up and you're now in the game. Your share has been held on your card.", false, "You're in!");
                return (int)$row->player_id;
            } catch (DomainException $e) {
                // This person can't take it (e.g. game cap, card declined) – drop them and try the next.
                $this->removeFromWaitlist($matchId, $row->player_id);
            }
        }
        return null;
    }

    /** Removes a player. Their spot goes to the waitlist; if nobody is left, the game is cancelled. */
    public function leaveMatch($match_id, $player_id) {
        $match = $this->getMatchById($match_id);
        if (!$match) {
            throw new DomainException('Game not found.', 404);
        }
        if ($match->status !== 'scheduled' || new DateTime($match->match_date) <= new DateTime()) {
            throw new DomainException('You can’t leave a game that has started or finished.');
        }
        if (!$this->isPlayer($match_id, $player_id)) {
            return true;
        }
        $booking = new Booking();
        $this->db->query('DELETE FROM match_players WHERE match_id = :match_id AND player_id = :player_id');
        $this->db->bind(':match_id', (int)$match_id);
        $this->db->bind(':player_id', (int)$player_id);
        $this->db->execute();

        $promoted = $this->promoteFromWaitlist($match_id);
        // After confirmation you only get your money back if someone took your place.
        $booking->releasePlayer($match_id, $player_id, $promoted !== null);

        if ($this->playerCount($match_id) === 0) {
            $this->cancelMatch($match_id);
        }
        return ['refunded' => $promoted !== null || $match->booking_status !== 'confirmed'];
    }

    public function cancelMatch($matchId) {
        $this->db->beginTransaction();
        try {
            $this->db->query("UPDATE matches SET status = 'cancelled' WHERE id = :id");
            $this->db->bind(':id', (int)$matchId);
            $this->db->execute();
            (new Booking())->cancel($matchId);
            $this->db->query('DELETE FROM match_waitlist WHERE match_id = :id');
            $this->db->bind(':id', (int)$matchId);
            $this->db->execute();
            $this->db->commit();
        } catch (Throwable $e) {
            $this->db->rollBack();
            throw $e;
        }
    }

    public function updatePlayerStats($data) {
        foreach (['goals', 'assists'] as $k) {
            if (!is_numeric($data[$k]) || (int)$data[$k] < 0 || (int)$data[$k] > 50) {
                throw new DomainException(ucfirst($k) . ' must be between 0 and 50.', 422);
            }
        }
        if (!$this->isPlayer($data['match_id'], $data['player_id'])) {
            throw new DomainException('That player was not in this game.', 422);
        }
        $this->db->query('UPDATE match_players SET goals = :goals, assists = :assists' . (isset($data['no_show']) ? ', no_show = :ns' : '') . ' WHERE match_id = :match_id AND player_id = :player_id');
        $this->db->bind(':match_id', (int)$data['match_id']);
        $this->db->bind(':player_id', (int)$data['player_id']);
        $this->db->bind(':goals', (int)$data['goals']);
        $this->db->bind(':assists', (int)$data['assists']);
        if (isset($data['no_show'])) $this->db->bind(':ns', $data['no_show'] ? 1 : 0);
        return $this->db->execute();
    }

    /**
     * Organizer edits. Only visibility and cancellation are supported; rescheduling would need the
     * full booking checks again, so it is done by cancelling and booking a new slot.
     */
    public function updateMatch($existing, $data, $isAdmin) {
        $type = $data['match_type'] ?? $existing->match_type;
        $status = $data['status'] ?? $existing->status;
        if (!in_array($type, ['public', 'private'], true)) {
            throw new DomainException('Match type must be public or private.', 422);
        }
        if ($status !== $existing->status) {
            $allowed = $isAdmin ? ['scheduled', 'completed', 'cancelled'] : ['cancelled'];
            if (!in_array($status, $allowed, true)) {
                throw new DomainException('You can only cancel a game.', 422);
            }
        }
        foreach (['pitch_id', 'match_date', 'duration', 'match_size'] as $locked) {
            if (isset($data[$locked]) && (string)$data[$locked] !== (string)$existing->$locked) {
                throw new DomainException('To change the pitch, time or format, cancel this game and book a new one.', 422);
            }
        }
        if ($status === 'cancelled' && $existing->status !== 'cancelled') {
            $players = $this->getMatchPlayers($existing->id);
            $this->cancelMatch($existing->id);
            foreach ($players as $p) {
                if ((int)$p->id !== (int)$existing->creator_id) {
                    Notifier::send($p->id, $existing->id, 'cancelled', 'The organizer cancelled your game. Any money taken has been refunded.', true, 'Game cancelled');
                }
            }
        }
        $this->db->query('UPDATE matches SET match_type = :match_type, status = :status WHERE id = :id');
        $this->db->bind(':id', (int)$existing->id);
        $this->db->bind(':match_type', $type);
        $this->db->bind(':status', $status);
        return $this->db->execute();
    }

    public function deleteMatch($id) {
        $match = $this->getMatchById($id);
        if ($match && $match->status === 'scheduled') {
            (new Booking())->cancel($id);
        }
        foreach (['match_players', 'match_waitlist', 'match_messages', 'player_ratings', 'match_invitations'] as $t) {
            $this->db->query("DELETE FROM $t WHERE match_id = :id");
            $this->db->bind(':id', (int)$id);
            $this->db->execute();
        }
        $this->db->query('DELETE FROM matches WHERE id = :id');
        $this->db->bind(':id', (int)$id);
        return $this->db->execute();
    }
}
