<?php
/** Per-game chat. Clients poll with ?after_id= to get new messages. */
class Message {
    private $db;
    const MAX_LEN = 500;

    public function __construct() {
        $this->db = new Database;
    }

    public function list($matchId, $afterId = 0, $limit = 100) {
        $this->db->query('SELECT msg.id, msg.user_id, u.username, msg.body, msg.created_at
                          FROM match_messages msg JOIN users u ON u.id = msg.user_id
                          WHERE msg.match_id = :m AND msg.id > :after ORDER BY msg.id ASC LIMIT ' . max(1, min(200, (int)$limit)));
        $this->db->bind(':m', (int)$matchId);
        $this->db->bind(':after', (int)$afterId);
        return $this->db->resultSet();
    }

    public function post($matchId, $userId, $body) {
        $body = trim(preg_replace('/\s+/u', ' ', (string)$body));
        if ($body === '') throw new DomainException('Write a message first.', 422);
        if (mb_strlen($body) > self::MAX_LEN) throw new DomainException('Messages can be up to ' . self::MAX_LEN . ' characters.', 422);
        // Same rule as descriptions and reviews: keep bookings on the platform.
        if (hasContactInfo($body)) throw new DomainException('Please don’t share phone numbers or social handles in the chat.', 422);

        // Basic flood control: 10 messages per minute per user per game.
        $this->db->query('SELECT COUNT(*) AS n FROM match_messages WHERE match_id = :m AND user_id = :u AND created_at >= :since');
        $this->db->bind(':m', (int)$matchId);
        $this->db->bind(':u', (int)$userId);
        $this->db->bind(':since', koraNow('-1 minute'));
        if ((int)$this->db->single()->n >= 10) throw new DomainException('Slow down a bit before sending more messages.', 429);

        $this->db->query('INSERT INTO match_messages (match_id, user_id, body, created_at) VALUES (:m, :u, :b, :t)');
        $this->db->bind(':m', (int)$matchId);
        $this->db->bind(':u', (int)$userId);
        $this->db->bind(':b', $body);
        $this->db->bind(':t', koraNow());
        $this->db->execute();
        return (int)$this->db->lastInsertId();
    }
}
