<?php
/**
 * Kora API scenario tests. No MySQL or PHPUnit needed: runs the real endpoints on PHP's built-in
 * server against a throwaway SQLite database.
 *   php backend/tests/run.php            (exit code 0 = all passed)
 * Needs PHP 8.1+ with pdo_sqlite, curl, fileinfo, gd.
 */
$root = dirname(__DIR__);
$tmp = sys_get_temp_dir() . '/kora-tests-' . getmypid();
@mkdir($tmp);
$dbFile = "$tmp/test.db";
$secret = 'test-secret-' . bin2hex(random_bytes(16));
$port = 18000 + random_int(0, 999);

$pdo = new PDO("sqlite:$dbFile");
$pdo->exec(file_get_contents(__DIR__ . '/schema.sqlite.sql'));
$users = ['admin' => 'admin', 'owner' => 'pitch_owner', 'owner2' => 'pitch_owner'];
for ($i = 1; $i <= 14; $i++) $users["p$i"] = 'player';
$ids = [];
foreach ($users as $name => $type) {
    $pdo->exec("INSERT INTO users (username, email, password, user_type) VALUES ('$name', '$name@test', 'x', '$type')");
    $ids[$name] = (int)$pdo->lastInsertId();
}
$pdo->exec("INSERT INTO friends (user_id1, user_id2, status, action_user_id) VALUES ({$ids['p1']}, {$ids['p2']}, 'accepted', {$ids['p1']})");

$env = array_merge(getenv(), [
    'DB_DSN' => "sqlite:$dbFile", 'JWT_SECRET' => $secret, 'APP_ENV' => 'testing',
    'PAYMENT_PROVIDER' => 'mock', 'CORS_ALLOWED_ORIGIN' => '*', 'PUBLIC_BASE_URL' => "http://127.0.0.1:$port",
]);
$server = proc_open([PHP_BINARY, '-S', "127.0.0.1:$port", 'router.php'], [1 => ['file', "$tmp/server.log", 'a'], 2 => ['file', "$tmp/server.log", 'a']], $pipes, $root, $env);
for ($i = 0; $i < 50 && !@fsockopen('127.0.0.1', $port); $i++) usleep(100000);

putenv("JWT_SECRET=$secret");
require_once "$root/core/jwt.php";
$tok = [];
foreach ($users as $name => $type) $tok[$name] = SimpleJWT::encode(['user_id' => $ids[$name], 'user_type' => $type, 'exp' => time() + 3600]);

function req($method, $path, $who = null, $body = null, $multipart = null) {
    global $port, $tok;
    $ch = curl_init("http://127.0.0.1:$port/api/v1/$path");
    $headers = [];
    if ($who) $headers[] = 'Authorization: Bearer ' . $tok[$who];
    if ($multipart !== null) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, $multipart);
    } elseif ($body !== null) {
        $headers[] = 'Content-Type: application/json';
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body));
    }
    curl_setopt_array($ch, [CURLOPT_CUSTOMREQUEST => $method, CURLOPT_RETURNTRANSFER => true, CURLOPT_HTTPHEADER => $headers, CURLOPT_TIMEOUT => 20]);
    $raw = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    return [$code, json_decode($raw, true) ?? $raw];
}
$pass = 0; $fail = 0;
function check($name, $res, $want) {
    global $pass, $fail;
    if ($res[0] === $want) { $pass++; echo "  ok   $name\n"; }
    else { $fail++; echo "  FAIL $name: got {$res[0]} " . json_encode(is_array($res[1]) ? ($res[1]['message'] ?? $res[1]) : substr((string)$res[1], 0, 300)) . "\n"; }
    return is_array($res[1]) ? ($res[1]['data'] ?? null) : null;
}
function expect($name, $cond) { global $pass, $fail; if ($cond) { $pass++; echo "  ok   $name\n"; } else { $fail++; echo "  FAIL $name\n"; } }
function sql($q) { global $pdo; return $pdo->query($q)->fetchAll(PDO::FETCH_ASSOC); }
function at($daysAhead, $hour) { return (new DateTime())->modify(sprintf('%+d days', $daysAhead))->setTime($hour, 0)->format('Y-m-d H:i:s'); }

register_shutdown_function(function () use ($server, $tmp) {
    proc_terminate($server);
    foreach (glob("$tmp/*") as $f) @unlink($f);
    @rmdir($tmp);
});

$H = 'Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, Sunday | 08:00 - 23:00';
$pitchBody = ['name' => 'Camp Municipal', 'location' => 'Terrassa', 'price_per_hour' => 60, 'contact_number' => '+34600111222', 'opening_hours' => $H, 'latitude' => 41.5632, 'longitude' => 2.0089, 'surface' => 'artificial'];

echo "Pitches\n";
check('player cannot create pitch', req('POST', 'pitches.php', 'p1', $pitchBody), 403);
$pid = check('owner creates pitch (pending)', req('POST', 'pitches.php', 'owner', $pitchBody + ['status' => 'approved']), 200)['id'];
expect('pitch starts pending', sql("SELECT status FROM pitches WHERE id=$pid")[0]['status'] === 'pending');
check('pending pitch hidden', req('GET', "pitches.php?id=$pid"), 404);
check('owner cannot self-approve', req('PUT', 'pitches.php', 'owner', ['id' => $pid, 'status' => 'approved']), 403);
check('bad hours rejected', req('POST', 'pitches.php', 'owner', ['opening_hours' => 'whenever'] + $pitchBody), 422);
check('admin approves', req('PUT', 'pitches.php', 'admin', ['id' => $pid, 'status' => 'approved']), 200);
$g = check('public pitch detail', req('GET', "pitches.php?id=$pid"), 200);
expect('contact hidden from public', !isset($g['contact_number']));
$far = check('second pitch far away', req('POST', 'pitches.php', 'owner', ['name' => 'Camp Llunyà', 'latitude' => 41.40, 'longitude' => 2.17] + $pitchBody), 200)['id'];
req('PUT', 'pitches.php', 'admin', ['id' => $far, 'status' => 'approved']);
$list = check('search near Terrassa', req('GET', 'pitches.php?lat=41.56&lng=2.01&radius_km=5'), 200);
expect('radius filter keeps only near pitch', count($list) === 1 && $list[0]['id'] == $pid && $list[0]['distance_km'] < 1);
$list = check('text search', req('GET', 'pitches.php?q=Llun'), 200);
expect('text search finds far pitch', count($list) === 1 && $list[0]['id'] == $far);
check('other owner cannot edit (404)', req('PUT', 'pitches.php', 'owner2', ['id' => $pid, 'name' => 'Hacked']), 404);

echo "Photos\n";
$img = imagecreatetruecolor(4, 4); ob_start(); imagepng($img); $png = ob_get_clean();
$up = check('owner uploads photo (base64)', req('POST', 'pitch_images.php', 'owner', ['pitch_id' => $pid, 'image_base64' => 'data:image/png;base64,' . base64_encode($png)]), 200);
check('non-image rejected', req('POST', 'pitch_images.php', 'owner', ['pitch_id' => $pid, 'image_base64' => base64_encode('<?php echo 1;')]), 422);
check('stranger cannot upload', req('POST', 'pitch_images.php', 'p1', ['pitch_id' => $pid, 'image_base64' => base64_encode($png)]), 404);
$g = req('GET', "pitches.php?id=$pid")[1]['data'];
expect('pitch detail lists photo', count($g['images']) === 1 && $g['cover_image'] === $up['image_url']);
check('owner deletes photo', req('DELETE', 'pitch_images.php?id=' . $up['id'], 'owner'), 200);

echo "Booking rules\n";
$d = at(3, 19);
$m = ['pitch_id' => $pid, 'match_type' => 'public', 'match_size' => '5v5', 'duration' => 60, 'match_date' => $d, 'min_players' => 6, 'creator_id' => 999];
$mid = check('p1 books game (min 6)', req('POST', 'matches.php', 'p1', $m), 200)['id'];
$g = req('GET', "matches.php?id=$mid", 'p1')[1]['data'];
expect('organizer forced to p1', $g['creator_id'] == $ids['p1']);
expect('booking: 60 € pitch + 6 € fee = 66 €, 11 € each', $g['booking']['total'] == 66 && $g['booking']['fee'] == 6 && $g['booking']['per_player'] == 11);
expect('organizer share held', $g['my_payment']['status'] === 'authorized');
check('min players out of range', req('POST', 'matches.php', 'p2', ['min_players' => 3, 'match_date' => at(4, 10)] + $m), 422);
check('overlap rejected', req('POST', 'matches.php', 'p2', ['match_date' => (new DateTime($d))->modify('+30 minutes')->format('Y-m-d H:i:s')] + $m), 409);
check('outside hours rejected', req('POST', 'matches.php', 'p2', ['match_date' => at(3, 23)] + $m), 422);
check('past rejected', req('POST', 'matches.php', 'p2', ['match_date' => at(-1, 10)] + $m), 422);

echo "Blocked hours\n";
check('owner blocks next day 10-14', req('POST', 'blocks.php', 'owner', ['pitch_id' => $pid, 'starts_at' => at(4, 10), 'ends_at' => at(4, 14), 'reason' => 'Mowing']), 200);
check('booking inside block rejected', req('POST', 'matches.php', 'p2', ['match_date' => at(4, 11)] + $m), 422);
check('cannot block over a booked game', req('POST', 'blocks.php', 'owner', ['pitch_id' => $pid, 'starts_at' => at(3, 18), 'ends_at' => at(3, 21)]), 409);
$slots = check('availability includes block', req('GET', "matches.php?check_availability=1&pitch_id=$pid&date=" . substr(at(4, 0), 0, 10)), 200);
expect('availability shows blocked range', count($slots) === 1 && $slots[0]['kind'] === 'blocked' && $slots[0]['duration'] == 240);
check('stranger cannot block', req('POST', 'blocks.php', 'owner2', ['pitch_id' => $pid, 'starts_at' => at(5, 10), 'ends_at' => at(5, 11)]), 404);

echo "Fill-or-refund\n";
foreach (['p2', 'p3', 'p4', 'p5'] as $p) req('PATCH', 'matches.php', $p, ['match_id' => $mid]);
expect('5 players: still collecting', sql("SELECT status FROM bookings WHERE match_id=$mid")[0]['status'] === 'collecting');
expect('5 holds, none captured', sql("SELECT COUNT(*) n FROM payments WHERE match_id=$mid AND status='authorized'")[0]['n'] == 5);
check('p5 leaves before confirmation', req('DELETE', 'matches.php', 'p5', ['match_id' => $mid, 'player_id' => $ids['p5']]), 200);
expect('p5 hold released', sql("SELECT status FROM payments WHERE match_id=$mid AND player_id={$ids['p5']}")[0]['status'] === 'released');
foreach (['p5', 'p6'] as $p) check("$p joins", req('PATCH', 'matches.php', $p, ['match_id' => $mid]), 200);
expect('6th player confirms game', sql("SELECT status FROM bookings WHERE match_id=$mid")[0]['status'] === 'confirmed');
expect('all 6 shares captured', sql("SELECT COUNT(*) n FROM payments WHERE match_id=$mid AND status='captured'")[0]['n'] == 6);
expect('players notified of confirmation', sql("SELECT COUNT(*) n FROM push_log WHERE match_id=$mid AND kind='confirmed'")[0]['n'] == 6);
foreach (['p7', 'p8', 'p9', 'p10'] as $p) req('PATCH', 'matches.php', $p, ['match_id' => $mid]);
expect('late joiners charged immediately', sql("SELECT COUNT(*) n FROM payments WHERE match_id=$mid AND status='captured'")[0]['n'] == 10);
expect('organizer told it is filling up', sql("SELECT COUNT(*) n FROM push_log WHERE match_id=$mid AND kind='filling'")[0]['n'] == 1);

echo "Waitlist\n";
check('full game: join rejected', req('PATCH', 'matches.php', 'p11', ['match_id' => $mid]), 409);
$w = check('p11 joins waitlist', req('PATCH', 'matches.php', 'p11', ['match_id' => $mid, 'waitlist' => true]), 200);
expect('p11 is #1', $w['position'] === 1);
check('waitlist when spots free rejected', req('PATCH', 'matches.php', 'p12', ['match_id' => $mid + 1000, 'waitlist' => true]), 409);
$res = check('p10 leaves after confirmation', req('DELETE', 'matches.php', 'p10', ['match_id' => $mid, 'player_id' => $ids['p10']]), 200);
expect('p11 auto-promoted', (bool)sql("SELECT 1 FROM match_players WHERE match_id=$mid AND player_id={$ids['p11']}"));
expect('p10 refunded because spot was taken', sql("SELECT status FROM payments WHERE match_id=$mid AND player_id={$ids['p10']}")[0]['status'] === 'refunded');
expect('p11 charged', sql("SELECT status FROM payments WHERE match_id=$mid AND player_id={$ids['p11']}")[0]['status'] === 'captured');
$res = req('DELETE', 'matches.php', 'p9', ['match_id' => $mid, 'player_id' => $ids['p9']]);
expect('leaving confirmed game with no waitlist keeps money', $res[1]['data']['refunded'] === false && sql("SELECT status FROM payments WHERE match_id=$mid AND player_id={$ids['p9']}")[0]['status'] === 'captured');

echo "Unfilled game is cancelled at deadline\n";
$m2 = check('p12 books game needing 10', req('POST', 'matches.php', 'p12', ['match_date' => at(5, 19), 'min_players' => 10] + $m), 200)['id'];
req('PATCH', 'matches.php', 'p13', ['match_id' => $m2]);
$pdo->exec("UPDATE matches SET fill_deadline = '2000-01-01 00:00:00' WHERE id = $m2");
req('GET', 'matches.php');
expect('game cancelled', sql("SELECT status FROM matches WHERE id=$m2")[0]['status'] === 'cancelled');
expect('holds released', sql("SELECT COUNT(*) n FROM payments WHERE match_id=$m2 AND status='released'")[0]['n'] == 2);
expect('players told', sql("SELECT COUNT(*) n FROM push_log WHERE match_id=$m2 AND kind='unfilled'")[0]['n'] == 2);

echo "Private games + invites\n";
$pm = check('p2 books private game', req('POST', 'matches.php', 'p2', ['match_type' => 'private', 'match_date' => at(6, 19), 'min_players' => 5] + $m), 200)['id'];
check('private hidden from p3', req('GET', "matches.php?id=$pm", 'p3'), 404);
check('p3 cannot join', req('PATCH', 'matches.php', 'p3', ['match_id' => $pm]), 403);
check('invite non-friend rejected', req('POST', 'invitations.php', 'p2', ['match_id' => $pm, 'invitee_id' => $ids['p3']]), 403);
check('invite friend p1', req('POST', 'invitations.php', 'p2', ['match_id' => $pm, 'invitee_id' => $ids['p1']]), 200);
$inv = req('GET', 'invitations.php', 'p1')[1]['data'];
check('accept joins + holds share', req('PATCH', 'invitations.php', 'p1', ['id' => $inv[0]['id'], 'status' => 'accepted']), 200);
expect('p1 hold exists', sql("SELECT status FROM payments WHERE match_id=$pm AND player_id={$ids['p1']}")[0]['status'] === 'authorized');
check('organizer cancels', req('PUT', 'matches.php', 'p2', ['id' => $pm, 'status' => 'cancelled']), 200);
expect('cancel releases all', sql("SELECT COUNT(*) n FROM payments WHERE match_id=$pm AND status='released'")[0]['n'] == 2);

echo "Chat\n";
check('player posts', req('POST', 'messages.php', 'p3', ['match_id' => $mid, 'body' => 'Who brings the ball?']), 200);
check('contact info blocked', req('POST', 'messages.php', 'p3', ['match_id' => $mid, 'body' => 'call me 600 111 2222']), 422);
check('outsider cannot read', req('GET', "messages.php?match_id=$mid", 'p14'), 403);
$msgs = check('player reads', req('GET', "messages.php?match_id=$mid&after_id=0", 'p4'), 200);
expect('one message', count($msgs) === 1 && $msgs[0]['username'] === 'p3');

echo "Recurring series\n";
$first = (new DateTime('+2 days'))->setTime(8, 0)->format('Y-m-d H:i:s');
$s = check('p14 creates weekly series', req('POST', 'series.php', 'p14', ['pitch_id' => $pid, 'match_type' => 'public', 'match_size' => '5v5', 'duration' => 60, 'match_date' => $first, 'weeks' => 6]), 200);
expect('2 games booked inside 14-day window', count($s['created']) >= 2);
expect('series games exempt from 3-game cap', count(req('GET', "matches.php?upcoming_for_user_id={$ids['p14']}", 'p14')[1]['data']) >= 2);
check('stop series', req('DELETE', 'series.php?id=' . $s['id'], 'p14'), 200);

echo "Completion, settlement, ratings, earnings\n";
$pdo->exec("UPDATE matches SET match_date = '" . (new DateTime('-3 hours'))->format('Y-m-d H:i:s') . "' WHERE id = $mid");
req('GET', 'matches.php');
expect('game completed', sql("SELECT status FROM matches WHERE id=$mid")[0]['status'] === 'completed');
expect('booking settled', sql("SELECT status FROM bookings WHERE match_id=$mid")[0]['status'] === 'settled');
$cap = sql("SELECT COUNT(*) n, SUM(refunded) r FROM payments WHERE match_id=$mid AND status='captured'")[0];
// 10 shares still captured × 11 € = 110 € vs 66 € total → 44 € surplus = 4.40 € back to each payer.
expect('surplus refunded evenly (10 × 4.40 €)', $cap['n'] == 10 && abs($cap['r'] - 44.0) < 0.001);
expect('Kora + owner still get exactly 66 €', abs(sql("SELECT SUM(amount - refunded) t FROM payments WHERE match_id=$mid AND status='captured'")[0]['t'] - 66) < 0.01);
check('rating 6 rejected', req('POST', 'ratings.php', 'p2', ['match_id' => $mid, 'ratings' => [$ids['p3'] => 6]]), 422);
check('p2 rates p3 and p4', req('POST', 'ratings.php', 'p2', ['match_id' => $mid, 'ratings' => [$ids['p3'] => 5, $ids['p4'] => 4]]), 200);
check('outsider cannot rate', req('POST', 'ratings.php', 'p14', ['match_id' => $mid, 'ratings' => [$ids['p3'] => 1]]), 403);
check('organizer marks p4 no-show', req('PUT', 'ratings.php', 'p1', ['match_id' => $mid, 'player_id' => $ids['p4'], 'no_show' => true]), 200);
check('non-organizer cannot mark', req('PUT', 'ratings.php', 'p3', ['match_id' => $mid, 'player_id' => $ids['p4'], 'no_show' => true]), 403);
$rep = check('p4 reputation', req('GET', "ratings.php?user_id={$ids['p4']}"), 200);
expect('reputation: 4.0 avg, 0% reliable over 1 game', $rep['avg_rating'] == 4 && $rep['reliability'] === 0);
$e = check('owner earnings', req('GET', 'earnings.php', 'owner'), 200);
expect('earned 60 € from settled game', $e['earned'] == 60);
check('player has no earnings', req('GET', 'earnings.php', 'p1'), 403);
check('review after playing', req('POST', 'reviews.php', 'p3', ['pitch_id' => $pid, 'rating' => 5]), 200);
check('second review rejected', req('POST', 'reviews.php', 'p3', ['pitch_id' => $pid, 'rating' => 4]), 409);

echo "Auth + config\n";
check('config is public', req('GET', 'config.php'), 200);
$bad = $tok['p1']; $parts = explode('.', $bad);
$tok['forged'] = $parts[0] . '.' . rtrim(strtr(base64_encode(json_encode(['user_id' => $ids['admin'], 'user_type' => 'admin', 'exp' => time() + 99])), '+/', '-_'), '=') . '.' . $parts[2];
check('forged token rejected', req('GET', 'earnings.php', 'forged'), 401);
$tok['none'] = rtrim(strtr(base64_encode('{"alg":"none","typ":"JWT"}'), '+/', '-_'), '=') . '.' . $parts[1] . '.';
check('alg=none rejected', req('GET', 'earnings.php', 'none'), 401);
check('language saved', req('PUT', 'users.php', 'p1', ['language' => 'ca']), 200);

echo "\n$pass passed, $fail failed\n";
exit($fail ? 1 : 0);
