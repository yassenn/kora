<?php
/** Players rate each other (1–5) after a game; organisers mark no-shows. */
class Rating {
    private $db;
    const WINDOW_DAYS = 7;

    public function __construct() {
        $this->db = new Database;
    }

    private function assertRateable($match, $raterId) {
        if (!$match || $match->status !== 'completed') {
            throw new DomainException('You can rate players once the game has finished.');
        }
        if (new DateTime($match->match_date) < new DateTime('-' . self::WINDOW_DAYS . ' days')) {
            throw new DomainException('Ratings close ' . self::WINDOW_DAYS . ' days after the game.');
        }
        if (!(new SoccerMatch())->isPlayer($match->id, $raterId)) {
            throw new DomainException('Only players from this game can rate it.', 403);
        }
    }

    /** $ratings = [player_id => 1..5]. Re-rating replaces your earlier rating. */
    public function rate($match, $raterId, array $ratings) {
        $this->assertRateable($match, $raterId);
        $sm = new SoccerMatch();
        $saved = 0;
        foreach ($ratings as $playerId => $value) {
            $v = filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 5]]);
            if ($v === false) throw new DomainException('Ratings are whole numbers from 1 to 5.', 422);
            if ((int)$playerId === (int)$raterId) continue;
            if (!$sm->isPlayer($match->id, $playerId)) continue;
            $this->db->query('DELETE FROM player_ratings WHERE match_id = :m AND rater_id = :r AND ratee_id = :p');
            $this->db->bind(':m', (int)$match->id);
            $this->db->bind(':r', (int)$raterId);
            $this->db->bind(':p', (int)$playerId);
            $this->db->execute();
            $this->db->query('INSERT INTO player_ratings (match_id, rater_id, ratee_id, rating) VALUES (:m, :r, :p, :v)');
            $this->db->bind(':m', (int)$match->id);
            $this->db->bind(':r', (int)$raterId);
            $this->db->bind(':p', (int)$playerId);
            $this->db->bind(':v', $v);
            $this->db->execute();
            $saved++;
        }
        return $saved;
    }

    public function myRatings($matchId, $raterId) {
        $this->db->query('SELECT ratee_id, rating FROM player_ratings WHERE match_id = :m AND rater_id = :r');
        $this->db->bind(':m', (int)$matchId);
        $this->db->bind(':r', (int)$raterId);
        $out = [];
        foreach ($this->db->resultSet() as $row) $out[(int)$row->ratee_id] = (int)$row->rating;
        return $out;
    }

    /** Reputation shown on profiles. */
    public function summary($userId) {
        $this->db->query('SELECT ROUND(AVG(rating), 1) AS avg_rating, COUNT(*) AS ratings FROM player_ratings WHERE ratee_id = :u');
        $this->db->bind(':u', (int)$userId);
        $r = $this->db->single();
        $this->db->query("SELECT COUNT(*) AS games, COALESCE(SUM(mp.no_show), 0) AS no_shows
                          FROM match_players mp JOIN matches m ON m.id = mp.match_id
                          WHERE mp.player_id = :u AND m.status = 'completed'");
        $this->db->bind(':u', (int)$userId);
        $g = $this->db->single();
        $games = (int)$g->games;
        return [
            'avg_rating' => $r->avg_rating !== null ? (float)$r->avg_rating : null,
            'ratings' => (int)$r->ratings,
            'games' => $games,
            'no_shows' => (int)$g->no_shows,
            'reliability' => $games > 0 ? (int)round(100 * ($games - (int)$g->no_shows) / $games) : null,
        ];
    }
}
