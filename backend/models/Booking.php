<?php
/**
 * Money for a game: fill-or-refund.
 *
 *  1. Booking a game creates a booking: pitch cost + Kora fee = total, split over the organiser's
 *     minimum number of players (per_player, rounded up to the cent).
 *  2. Every player who joins gets their share AUTHORISED (held, not taken).
 *  3. When the game reaches its minimum, every hold is CAPTURED and the booking is confirmed.
 *     Players joining after that are charged straight away.
 *  4. If the minimum isn't reached by the fill deadline, the game is cancelled and every hold RELEASED.
 *  5. When the game is over, anything collected above the total (extra players) is REFUNDED
 *     evenly to everyone who paid.
 * Leaving before confirmation releases your hold. Leaving after confirmation is only refunded if
 * someone from the waitlist takes your spot.
 */
class Booking {
    private $db;

    public function __construct() {
        $this->db = new Database;
    }

    public function create($matchId, $pricePerHour, $duration, $minPlayers) {
        $q = Fees::compute($pricePerHour, $duration, $minPlayers);
        $this->db->query("INSERT INTO bookings (match_id, pitch_cost, fee, total, per_player, status)
                          VALUES (:m, :pc, :fee, :total, :pp, 'collecting')");
        $this->db->bind(':m', (int)$matchId);
        $this->db->bind(':pc', $q['pitch_cost']);
        $this->db->bind(':fee', $q['fee']);
        $this->db->bind(':total', $q['total']);
        $this->db->bind(':pp', $q['per_player']);
        $this->db->execute();
        return (int)$this->db->lastInsertId();
    }

    public function getForMatch($matchId) {
        $this->db->query('SELECT * FROM bookings WHERE match_id = :m');
        $this->db->bind(':m', (int)$matchId);
        return $this->db->single();
    }

    public function getPayment($matchId, $playerId) {
        $this->db->query("SELECT * FROM payments WHERE match_id = :m AND player_id = :p ORDER BY id DESC LIMIT 1");
        $this->db->bind(':m', (int)$matchId);
        $this->db->bind(':p', (int)$playerId);
        return $this->db->single();
    }

    private function activePayment($matchId, $playerId) {
        $this->db->query("SELECT * FROM payments WHERE match_id = :m AND player_id = :p AND status IN ('authorized','captured') ORDER BY id DESC LIMIT 1");
        $this->db->bind(':m', (int)$matchId);
        $this->db->bind(':p', (int)$playerId);
        return $this->db->single();
    }

    private function setStatus($paymentId, $status, $refunded = null) {
        $this->db->query('UPDATE payments SET status = :s' . ($refunded !== null ? ', refunded = :r' : '') . ' WHERE id = :id');
        $this->db->bind(':s', $status);
        if ($refunded !== null) $this->db->bind(':r', $refunded);
        $this->db->bind(':id', (int)$paymentId);
        $this->db->execute();
    }

    private function setBookingStatus($bookingId, $status) {
        $this->db->query('UPDATE bookings SET status = :s WHERE id = :id');
        $this->db->bind(':s', $status);
        $this->db->bind(':id', (int)$bookingId);
        $this->db->execute();
    }

    /** Hold (or, once confirmed, charge) a player's share. Called inside the join transaction. */
    public function chargePlayer($matchId, $playerId) {
        $booking = $this->getForMatch($matchId);
        if (!$booking || $booking->status === 'cancelled' || $booking->status === 'settled') return null;
        if ($this->activePayment($matchId, $playerId)) return true;

        $provider = Payments::provider();
        $ref = $provider->authorize($playerId, (float)$booking->per_player, ['match_id' => (int)$matchId]);
        $status = 'authorized';
        if ($booking->status === 'confirmed') {
            $provider->capture($ref, (float)$booking->per_player);
            $status = 'captured';
        }
        $this->db->query('INSERT INTO payments (booking_id, match_id, player_id, amount, provider, provider_ref, status)
                          VALUES (:b, :m, :p, :a, :prov, :ref, :s)');
        $this->db->bind(':b', (int)$booking->id);
        $this->db->bind(':m', (int)$matchId);
        $this->db->bind(':p', (int)$playerId);
        $this->db->bind(':a', (float)$booking->per_player);
        $this->db->bind(':prov', $provider->name());
        $this->db->bind(':ref', $ref);
        $this->db->bind(':s', $status);
        $this->db->execute();
        return true;
    }

    /**
     * Player leaves. Before confirmation the hold is dropped. After, the money stays unless
     * $refund is true (their spot was taken from the waitlist).
     */
    public function releasePlayer($matchId, $playerId, $refund = false) {
        $pay = $this->activePayment($matchId, $playerId);
        if (!$pay) return;
        $provider = Payments::provider();
        if ($pay->status === 'authorized') {
            $provider->release($pay->provider_ref);
            $this->setStatus($pay->id, 'released');
        } elseif ($refund) {
            $amount = round((float)$pay->amount - (float)$pay->refunded, 2);
            if ($amount > 0) $provider->refund($pay->provider_ref, $amount);
            $this->setStatus($pay->id, 'refunded', (float)$pay->amount);
        }
    }

    /** Capture every hold once the game has its minimum. Returns true if it just got confirmed. */
    public function confirmIfReady($matchId, $playerCount, $minPlayers) {
        $booking = $this->getForMatch($matchId);
        if (!$booking || $booking->status !== 'collecting' || $playerCount < $minPlayers) return false;
        $provider = Payments::provider();
        $this->db->query("SELECT * FROM payments WHERE match_id = :m AND status = 'authorized'");
        $this->db->bind(':m', (int)$matchId);
        foreach ($this->db->resultSet() as $pay) {
            $provider->capture($pay->provider_ref, (float)$pay->amount);
            $this->setStatus($pay->id, 'captured');
        }
        $this->setBookingStatus($booking->id, 'confirmed');
        $this->db->query('UPDATE matches SET confirmed_at = :now WHERE id = :m');
        $this->db->bind(':now', koraNow());
        $this->db->bind(':m', (int)$matchId);
        $this->db->execute();
        return true;
    }

    /** Game cancelled (by organiser or deadline): drop holds and refund anything taken. */
    public function cancel($matchId) {
        $booking = $this->getForMatch($matchId);
        if (!$booking || $booking->status === 'cancelled' || $booking->status === 'settled') return;
        $provider = Payments::provider();
        $this->db->query("SELECT * FROM payments WHERE match_id = :m AND status IN ('authorized','captured')");
        $this->db->bind(':m', (int)$matchId);
        foreach ($this->db->resultSet() as $pay) {
            if ($pay->status === 'authorized') {
                $provider->release($pay->provider_ref);
                $this->setStatus($pay->id, 'released');
            } else {
                $amount = round((float)$pay->amount - (float)$pay->refunded, 2);
                if ($amount > 0) $provider->refund($pay->provider_ref, $amount);
                $this->setStatus($pay->id, 'refunded', (float)$pay->amount);
            }
        }
        $this->setBookingStatus($booking->id, 'cancelled');
    }

    /** After the game: refund the surplus from extra players evenly. */
    public function settle($matchId) {
        $booking = $this->getForMatch($matchId);
        if (!$booking || $booking->status !== 'confirmed') return;
        $this->db->query("SELECT * FROM payments WHERE match_id = :m AND status = 'captured' ORDER BY id");
        $this->db->bind(':m', (int)$matchId);
        $paid = $this->db->resultSet();
        $collected = 0.0;
        foreach ($paid as $p) $collected += (float)$p->amount - (float)$p->refunded;
        $surplus = round($collected - (float)$booking->total, 2);
        if ($surplus >= 0.01 && count($paid) > 0) {
            $each = floor(($surplus / count($paid)) * 100) / 100;
            if ($each >= 0.01) {
                $provider = Payments::provider();
                foreach ($paid as $p) {
                    $provider->refund($p->provider_ref, $each);
                    $this->db->query('UPDATE payments SET refunded = refunded + :r WHERE id = :id');
                    $this->db->bind(':r', $each);
                    $this->db->bind(':id', (int)$p->id);
                    $this->db->execute();
                }
            }
        }
        $this->setBookingStatus($booking->id, 'settled');
    }

    /** What a player actually ends up paying for this game, given who's in it now. */
    public static function effectivePerPlayer($booking, $playerCount, $minPlayers) {
        if (!$booking) return null;
        $n = max(1, (int)$playerCount);
        if ($n <= (int)$minPlayers) return (float)$booking->per_player;
        return round(ceil(((float)$booking->total / $n) * 100) / 100, 2);
    }

    /** Owner earnings from games on their pitches. */
    public function ownerEarnings($ownerId) {
        $this->db->query("SELECT b.status, b.pitch_cost, m.match_date, m.id AS match_id, p.name AS pitch_name, p.id AS pitch_id
                          FROM bookings b JOIN matches m ON m.id = b.match_id JOIN pitches p ON p.id = m.pitch_id
                          WHERE p.owner_id = :o AND b.status IN ('collecting','confirmed','settled')
                          ORDER BY m.match_date DESC");
        $this->db->bind(':o', (int)$ownerId);
        $rows = $this->db->resultSet();
        $out = ['earned' => 0.0, 'upcoming' => 0.0, 'pending' => 0.0, 'by_week' => [], 'by_pitch' => [], 'games' => []];
        foreach ($rows as $r) {
            $amount = (float)$r->pitch_cost;
            if ($r->status === 'settled') $out['earned'] += $amount;
            elseif ($r->status === 'confirmed') $out['upcoming'] += $amount;
            else $out['pending'] += $amount;
            if ($r->status !== 'collecting') {
                $week = (new DateTime($r->match_date))->modify('monday this week')->format('Y-m-d');
                $out['by_week'][$week] = round(($out['by_week'][$week] ?? 0) + $amount, 2);
                $out['by_pitch'][$r->pitch_name] = round(($out['by_pitch'][$r->pitch_name] ?? 0) + $amount, 2);
            }
            if (count($out['games']) < 50) {
                $out['games'][] = ['match_id' => (int)$r->match_id, 'pitch_name' => $r->pitch_name, 'match_date' => $r->match_date, 'amount' => $amount, 'status' => $r->status];
            }
        }
        ksort($out['by_week']);
        $out['by_week'] = array_map(fn($w, $v) => ['week' => $w, 'amount' => $v], array_keys($out['by_week']), $out['by_week']);
        $out['by_pitch'] = array_map(fn($n, $v) => ['pitch' => $n, 'amount' => $v], array_keys($out['by_pitch']), $out['by_pitch']);
        foreach (['earned', 'upcoming', 'pending'] as $k) $out[$k] = round($out[$k], 2);
        return $out;
    }
}
