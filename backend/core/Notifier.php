<?php
/**
 * In-app notification + push, sent at most once per (user, game, kind).
 */
class Notifier {
    public static function send($userId, $matchId, $kind, $message, $dedupe = true, $title = 'Kora') {
        try {
            $db = new Database;
            if ($dedupe) {
                $db->query('INSERT IGNORE INTO push_log (user_id, match_id, kind) VALUES (:u, :m, :k)');
                $db->bind(':u', (int)$userId);
                $db->bind(':m', (int)$matchId);
                $db->bind(':k', $kind);
                $db->execute();
                if ($db->rowCount() === 0) return false;
            }
            (new Notification())->addNotification((int)$userId, $message, $title, ['type' => 'match', 'match_id' => (int)$matchId, 'kind' => $kind]);
            return true;
        } catch (Throwable $e) {
            // Notifications must never break the action that triggered them.
            error_log('[Kora] notify failed: ' . $e->getMessage());
            return false;
        }
    }
}
