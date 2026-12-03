<?php
class Invitation {
    private $db;

    public function __construct() {
        $this->db = new Database;
    }

    public function getUserInvitations($user_id) {
        $this->db->query("SELECT i.*, m.match_date, p.name as pitch_name, u.username as inviter_name 
                          FROM match_invitations i 
                          JOIN matches m ON i.match_id = m.id 
                          JOIN pitches p ON m.pitch_id = p.id
                          JOIN users u ON i.inviter_id = u.id
                          WHERE i.invitee_id = :user_id AND i.status = 'pending' AND m.status = 'scheduled' AND m.match_date >= :now ORDER BY m.match_date ASC");
        $this->db->bind(':user_id', (int)$user_id);
        $this->db->bind(':now', koraNow());
        return $this->db->resultSet();
    }

    public function getMatchInvitations($match_id) {
        $this->db->query("SELECT invitee_id, inviter_id, status FROM match_invitations WHERE match_id = :match_id");
        $this->db->bind(":match_id", $match_id);
        return $this->db->resultSet();
    }

    public function getInvitationById($id) {
        $this->db->query("SELECT * FROM match_invitations WHERE id = :id");
        $this->db->bind(":id", $id);
        return $this->db->single();
    }

    public function createInvitation($data) {
        $matchId = (int)$data['match_id'];
        $inviterId = (int)$data['inviter_id'];
        $inviteeId = (int)$data['invitee_id'];
        if ($inviterId === $inviteeId) {
            throw new DomainException('You can’t invite yourself.', 422);
        }

        $matchModel = new SoccerMatch();
        $match = $matchModel->getMatchById($matchId);
        if (!$match) {
            throw new DomainException('Game not found.', 404);
        }
        if ($match->status !== 'scheduled' || new DateTime($match->match_date) <= new DateTime()) {
            throw new DomainException('You can only invite people to upcoming games.');
        }
        if ((int)$match->creator_id !== $inviterId && !$matchModel->isPlayer($matchId, $inviterId)) {
            throw new DomainException('Only players in this game can invite others.', 403);
        }
        if ($matchModel->isPlayer($matchId, $inviteeId)) {
            throw new DomainException('They are already in this game.');
        }
        if ((int)$match->player_count >= SoccerMatch::capacity($match->match_size)) {
            throw new DomainException('This game is already full.');
        }
        $friendModel = new Friend();
        if (!$friendModel->areFriends($inviterId, $inviteeId)) {
            throw new DomainException('You can only invite friends. Add them as a friend first.', 403);
        }
        $this->db->query("SELECT id FROM match_invitations WHERE match_id = :m AND invitee_id = :u AND status = 'pending'");
        $this->db->bind(':m', $matchId);
        $this->db->bind(':u', $inviteeId);
        if ($this->db->single()) {
            throw new DomainException('They already have a pending invite to this game.');
        }

        $this->db->query('INSERT INTO match_invitations (match_id, inviter_id, invitee_id) VALUES (:match_id, :inviter_id, :invitee_id)');
        $this->db->bind(':match_id', $matchId);
        $this->db->bind(':inviter_id', $inviterId);
        $this->db->bind(':invitee_id', $inviteeId);
        $this->db->execute();

        try {
            $userModel = new User();
            $fcmToken = $userModel->getFcmToken($inviteeId);
            if ($fcmToken) {
                $inviter = $userModel->findById($inviterId);
                $inviterName = $inviter ? $inviter->username : 'Someone';
                (new NotificationManager())->sendPushNotification(
                    $fcmToken,
                    'New game invite',
                    "$inviterName invited you to a game.",
                    ['type' => 'invitation', 'match_id' => (string)$matchId]
                );
            }
        } catch (Throwable $e) {
            error_log('[Kora] invite push failed: ' . $e->getMessage());
        }
        return true;
    }

    /** Accepting joins the game (all join rules apply); the invite is only marked accepted if that works. */
    public function respond($invitation, $status) {
        if ($invitation->status !== 'pending') {
            throw new DomainException('This invite was already answered.');
        }
        if ($status === 'accepted') {
            (new SoccerMatch())->joinMatch(['match_id' => $invitation->match_id, 'player_id' => $invitation->invitee_id]);
        }
        return $this->updateStatus($invitation->id, $status);
    }

    public function updateStatus($id, $status) {
        $this->db->query('UPDATE match_invitations SET status = :status WHERE id = :id');
        $this->db->bind(':id', $id);
        $this->db->bind(':status', $status);
        return $this->db->execute();
    }
}
?>