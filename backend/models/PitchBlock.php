<?php
/** Hours an owner has closed a pitch for (maintenance, private events). */
class PitchBlock {
    private $db;

    public function __construct() {
        $this->db = new Database;
    }

    public function forRange($pitchId, $from, $to) {
        $this->db->query('SELECT * FROM pitch_blocks WHERE pitch_id = :p AND starts_at < :to AND ends_at > :from ORDER BY starts_at');
        $this->db->bind(':p', (int)$pitchId);
        $this->db->bind(':from', $from);
        $this->db->bind(':to', $to);
        return $this->db->resultSet();
    }

    public function overlaps($pitchId, $from, $to) {
        return count($this->forRange($pitchId, $from, $to)) > 0;
    }

    public function getById($id) {
        $this->db->query('SELECT b.*, p.owner_id FROM pitch_blocks b JOIN pitches p ON p.id = b.pitch_id WHERE b.id = :id');
        $this->db->bind(':id', (int)$id);
        return $this->db->single();
    }

    public function create($pitchId, $startsAt, $endsAt, $reason) {
        $s = DateTime::createFromFormat('Y-m-d H:i:s', (string)$startsAt);
        $e = DateTime::createFromFormat('Y-m-d H:i:s', (string)$endsAt);
        if (!$s || !$e || $s->format('Y-m-d H:i:s') !== $startsAt || $e->format('Y-m-d H:i:s') !== $endsAt) {
            throw new DomainException('Times must be YYYY-MM-DD HH:MM:SS.', 422);
        }
        if ($e <= $s) throw new DomainException('The end must be after the start.', 422);
        if ($e < new DateTime()) throw new DomainException('You can only block future hours.', 422);
        if (($e->getTimestamp() - $s->getTimestamp()) > 31 * 86400) throw new DomainException('Block at most 31 days at a time.', 422);
        if ($reason !== null && mb_strlen($reason) > 120) throw new DomainException('Keep the reason under 120 characters.', 422);

        $this->db->query("SELECT COUNT(*) AS n FROM matches WHERE pitch_id = :p AND status = 'scheduled'
                          AND match_date < :to AND DATE_ADD(match_date, INTERVAL duration MINUTE) > :from");
        $this->db->bind(':p', (int)$pitchId);
        $this->db->bind(':from', $startsAt);
        $this->db->bind(':to', $endsAt);
        if ((int)$this->db->single()->n > 0) {
            throw new DomainException('There are games booked in that time. They need to finish or be cancelled first.');
        }
        $this->db->query('INSERT INTO pitch_blocks (pitch_id, starts_at, ends_at, reason) VALUES (:p, :s, :e, :r)');
        $this->db->bind(':p', (int)$pitchId);
        $this->db->bind(':s', $startsAt);
        $this->db->bind(':e', $endsAt);
        $this->db->bind(':r', $reason);
        $this->db->execute();
        return (int)$this->db->lastInsertId();
    }

    public function delete($id) {
        $this->db->query('DELETE FROM pitch_blocks WHERE id = :id');
        $this->db->bind(':id', (int)$id);
        return $this->db->execute();
    }
}
