<?php
/**
 * Kora scheduler. Run every 5 minutes:
  0-59/5 * * * * php /var/www/kora/backend/cron/run.php >> /var/log/kora-cron.log 2>&1
 * - completes finished games and refunds surplus
 * - cancels games that missed their fill deadline (releasing card holds)
 * - books the next weeks of recurring series
 * - sends 2-hour reminders
 */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$_SERVER['REQUEST_METHOD'] = 'CLI';
$_SERVER['REMOTE_ADDR'] = '127.0.0.1';
require_once __DIR__ . '/../core/initialize.php';

$started = microtime(true);
$sm = new SoccerMatch();
$sm->runMaintenance();

$series = (new Series())->generateAll();
$booked = array_sum(array_map(fn($r) => count($r['created']), $series));

// Reminders for games starting in the next 2 hours.
$db = new Database;
$db->query("SELECT m.id, p.name AS pitch_name, m.match_date FROM matches m JOIN pitches p ON p.id = m.pitch_id
            WHERE m.status = 'scheduled' AND m.match_date > :now AND m.match_date <= :soon");
$db->bind(':now', koraNow());
$db->bind(':soon', koraNow('+2 hours'));
$reminded = 0;
foreach ($db->resultSet() as $m) {
    $time = (new DateTime($m->match_date))->format('H:i');
    foreach ($sm->getMatchPlayers($m->id) as $p) {
        if (Notifier::send($p->id, $m->id, 'reminder', "Kick-off at $time at {$m->pitch_name}. Bring water and both shirt colours!", true, 'Game today')) $reminded++;
    }
}
printf("[%s] maintenance ok, %d series games booked, %d reminders, %.2fs\n", date('c'), $booked, $reminded, microtime(true) - $started);
