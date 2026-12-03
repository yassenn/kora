<?php
/**
 * Public share page for a game: https://<api host>/share/match.php?id=123
 * Shows a preview card (with Open Graph tags for WhatsApp/Telegram previews) and opens the app
 * via kora://match/123, or the web app (WEB_APP_URL) as a fallback. Private games show no details.
 */
require_once __DIR__ . '/../core/initialize.php';
header('Content-Type: text/html; charset=utf-8');
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; img-src https: data:; base-uri 'none'; form-action 'none'");

$e = fn($s) => htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
$id = (int)($_GET['id'] ?? 0);
$match = null;
try {
    $sm = new SoccerMatch();
    $m = $id ? $sm->getMatchById($id) : null;
    if ($m && $m->match_type === 'public') $match = $m;
} catch (Throwable $t) {
    error_log('[Kora] share page: ' . $t->getMessage());
}
$web = rtrim(getenv('WEB_APP_URL') ?: '', '/');
$deep = "kora://match/$id";
$webLink = $web ? "$web/match/$id" : null;

if ($match) {
    $cap = SoccerMatch::capacity($match->match_size);
    $left = max(0, $cap - (int)$match->player_count);
    $when = (new DateTime($match->match_date))->format('D j M · H:i');
    $title = "{$match->match_size} at {$match->pitch_name}";
    $desc = "$when · " . ($left > 0 ? "$left spot(s) left" : 'Full – join the waitlist') . ($match->per_player !== null ? ' · ' . number_format((float)$match->per_player, 2, ',', '.') . ' € each' : '');
} else {
    $title = 'A game on Kora';
    $desc = 'Find a football game near you and split the pitch.';
}
?><!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title><?= $e($title) ?> · Kora</title>
<meta property="og:title" content="<?= $e($title) ?>">
<meta property="og:description" content="<?= $e($desc) ?>">
<meta property="og:type" content="website">
<meta name="twitter:card" content="summary">
<style>
  body{margin:0;font-family:Inter,system-ui,-apple-system,sans-serif;background:#F6F7F5;color:#14201A;display:flex;min-height:100vh;align-items:center;justify-content:center}
  .card{background:#fff;border-radius:20px;padding:28px;max-width:380px;width:calc(100% - 32px);box-shadow:0 8px 30px rgba(20,32,26,.08)}
  .brand{font-weight:800;color:#127A45;letter-spacing:.5px;margin-bottom:18px}
  h1{font-size:22px;margin:0 0 8px} p{color:#4B5A52;margin:0 0 22px;line-height:1.5}
  a.btn{display:block;text-align:center;padding:14px;border-radius:12px;text-decoration:none;font-weight:600;margin-top:10px}
  .primary{background:#127A45;color:#fff}.secondary{background:#EEF2EF;color:#14201A}
</style>
</head>
<body>
<main class="card">
  <div class="brand">KORA</div>
  <h1><?= $e($title) ?></h1>
  <p><?= $e($desc) ?></p>
  <a class="btn primary" href="<?= $e($deep) ?>">Open in the Kora app</a>
  <?php if ($webLink): ?><a class="btn secondary" href="<?= $e($webLink) ?>">Open on the web</a><?php endif; ?>
</main>
</body>
</html>
