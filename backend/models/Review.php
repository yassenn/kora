<?php
class Review {
    private $db;

    public function __construct() {
        $this->db = new Database;
    }

    public function getPitchReviews($pitch_id) {
        $this->db->query('SELECT r.*, u.username FROM pitch_reviews r JOIN users u ON r.player_id = u.id WHERE r.pitch_id = :pitch_id ORDER BY r.created_at DESC');
        $this->db->bind(':pitch_id', $pitch_id);
        return $this->db->resultSet();
    }

    public function addReview($data) {
        $rating = filter_var($data['rating'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 5]]);
        if ($rating === false) {
            throw new DomainException('Rating must be a whole number from 1 to 5.', 422);
        }
        $comment = isset($data['comment']) ? mb_substr(trim((string)$data['comment']), 0, 1000) : null;

        $this->db->query('SELECT id FROM pitch_reviews WHERE pitch_id = :pitch_id AND player_id = :player_id');
        $this->db->bind(':pitch_id', (int)$data['pitch_id']);
        $this->db->bind(':player_id', (int)$data['player_id']);
        if ($this->db->single()) {
            throw new DomainException('You have already reviewed this pitch.');
        }

        // Check if player has actually completed a match at this pitch
        $this->db->query("SELECT mp.id FROM match_players mp 
                          JOIN matches m ON mp.match_id = m.id 
                          WHERE mp.player_id = :player_id 
                          AND m.pitch_id = :pitch_id 
                          AND m.status = 'completed' 
                          LIMIT 1");
        $this->db->bind(':player_id', $data['player_id']);
        $this->db->bind(':pitch_id', $data['pitch_id']);
        if (!$this->db->single()) {
            throw new DomainException("You can only review pitches where you have completed a match.", 403);
        }

        // Prevent bypassing the platform
        if (isset($data['comment']) && hasContactInfo($comment)) {
            throw new DomainException("Please do not share contact information in your review.", 422);
        }

        $this->db->query('INSERT INTO pitch_reviews (pitch_id, player_id, rating, comment) VALUES (:pitch_id, :player_id, :rating, :comment)');
        $this->db->bind(':pitch_id', $data['pitch_id']);
        $this->db->bind(':player_id', $data['player_id']);
        $this->db->bind(':rating', $rating);
        $this->db->bind(':comment', $comment);
        return $this->db->execute();
    }
}
?>