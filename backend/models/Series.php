<?php
/**
 * Weekly recurring games. A series stores the slot; generate() books each week's game up to
 * LOOKAHEAD_DAYS ahead (called on creation and by the cron job). Weeks that can't be booked
 * (slot taken, pitch closed) are skipped and reported.
 */
class Series {
    private $db;
    const LOOKAHEAD_DAYS = 14;
    const MAX_WEEKS = 26;

    public function __construct() {
        $this->db = new Database;
    }

    public function create($data) {
        $first = new DateTime($data['match_date']);
        $weeks = max(2, min(self::MAX_WEEKS, (int)($data['weeks'] ?? 8)));
        $until = (clone $first)->modify('+' . ($weeks - 1) . ' weeks')->format('Y-m-d');
        $this->db->query('INSERT INTO match_series (creator_id, pitch_id, match_type, match_size, duration, min_players, weekday, start_time, until_date)
                          VALUES (:c, :p, :t, :s, :d, :min, :wd, :st, :until)');
        $this->db->bind(':c', (int)$data['creator_id']);
        $this->db->bind(':p', (int)$data['pitch_id']);
        $this->db->bind(':t', $data['match_type']);
        $this->db->bind(':s', $data['match_size']);
        $this->db->bind(':d', (int)$data['duration']);
        $this->db->bind(':min', isset($data['min_players']) && $data['min_players'] !== '' ? (int)$data['min_players'] : null);
        $this->db->bind(':wd', (int)$first->format('N'));
        $this->db->bind(':st', $first->format('H:i:s'));
        $this->db->bind(':until', $until);
        $this->db->execute();
        $id = (int)$this->db->lastInsertId();
        $result = $this->generate($id, $first);
        if (count($result['created']) === 0) {
            $this->stop($id);
            throw new DomainException($result['skipped'][0]['reason'] ?? 'Could not book the first game of the series.');
        }
        return ['id' => $id, 'until' => $until] + $result;
    }

    public function get($id) {
        $this->db->query('SELECT * FROM match_series WHERE id = :id');
        $this->db->bind(':id', (int)$id);
        return $this->db->single();
    }

    public function forUser($userId) {
        $this->db->query('SELECT s.*, p.name AS pitch_name FROM match_series s JOIN pitches p ON p.id = s.pitch_id WHERE s.creator_id = :u AND s.active = 1 ORDER BY s.weekday, s.start_time');
        $this->db->bind(':u', (int)$userId);
        return $this->db->resultSet();
    }

    public function stop($id) {
        $this->db->query('UPDATE match_series SET active = 0 WHERE id = :id');
        $this->db->bind(':id', (int)$id);
        return $this->db->execute();
    }

    /** Books every missing week from $from (default: now) up to the lookahead window. */
    public function generate($seriesId, ?DateTime $from = null) {
        $s = $this->get($seriesId);
        $created = [];
        $skipped = [];
        if (!$s || !(int)$s->active) return compact('created', 'skipped');

        $horizon = new DateTime('+' . self::LOOKAHEAD_DAYS . ' days');
        if ($from && $from > $horizon) $horizon = clone $from;
        $until = new DateTime($s->until_date . ' 23:59:59');
        $cursor = $from ? clone $from : new DateTime();
        // Move cursor to the series weekday/time on or after $cursor.
        $cursor->setTime(...array_map('intval', explode(':', $s->start_time)));
        while ((int)$cursor->format('N') !== (int)$s->weekday) $cursor->modify('+1 day');
        if ($cursor < new DateTime('+' . SoccerMatch::MIN_LEAD_MINUTES . ' minutes')) $cursor->modify('+1 week');

        $sm = new SoccerMatch();
        for (; $cursor <= $horizon && $cursor <= $until; $cursor->modify('+1 week')) {
            $when = $cursor->format('Y-m-d H:i:s');
            $this->db->query("SELECT id FROM matches WHERE series_id = :s AND match_date = :d");
            $this->db->bind(':s', (int)$s->id);
            $this->db->bind(':d', $when);
            if ($this->db->single()) continue;
            try {
                $created[] = $sm->createMatch([
                    'pitch_id' => $s->pitch_id, 'creator_id' => $s->creator_id, 'match_type' => $s->match_type,
                    'match_size' => $s->match_size, 'duration' => $s->duration, 'match_date' => $when,
                    'min_players' => $s->min_players,
                ], ['series_id' => (int)$s->id]);
            } catch (DomainException $e) {
                $skipped[] = ['date' => $when, 'reason' => $e->getMessage()];
            }
        }
        return compact('created', 'skipped');
    }

    public function generateAll() {
        $this->db->query('SELECT id FROM match_series WHERE active = 1 AND until_date >= :today');
        $this->db->bind(':today', (new DateTime())->format('Y-m-d'));
        $out = [];
        foreach ($this->db->resultSet() as $row) {
            $out[$row->id] = $this->generate($row->id);
        }
        return $out;
    }
}
