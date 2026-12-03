# API guide

Base URL: `<API_BASE_URL>/api/v1` (local: `http://127.0.0.1:8000/api/v1`). Endpoints are PHP files in `backend/api/v1/`; call them as `/<name>.php`. Under `php -S ... router.php` the clean form `/<name>` also works. The mobile app builds URLs in `mobile/src/services/api.js` from `API_URL` (`mobile/src/config.js`).

## Conventions
- JSON in, JSON out. Success: `{"success": true, "message": "...", "data": ...}`. Errors carry a message and an HTTP status.
- Auth: `Authorization: Bearer <ACCESS_TOKEN>`. Get one from `users.php` (login), `verify.php` (OTP) or `refresh.php`. "Auth" below means a bearer token is required.
- Business-rule errors (game full, slot taken) return 409 with a message. Validation errors return field messages. Rate limit exceeded returns 429.
- Fee rule: `max(5 EUR, 10% of the pitch price)`, computed in `backend/core/Fees.php`.
- Roles: `player`, `organizer`, `pitch_owner`, `admin`.

## Endpoints

| Endpoint | Methods and parameters |
| --- | --- |
| `health.php` | GET: health check |
| `config.php` | GET (public): pricing rule and payment settings: `fee_rate`, `fee_min`, `currency`, `payment_provider`, `fill_deadline_hours` |
| `users.php` | POST `{type: "register" \| "login", ...}` (5 per minute per IP); POST `{type: "update_fcm_token", fcm_token}`; GET `?stats_for_user_id=`; GET `?search=` (2+ chars); PUT `{language: "en"|"es"|"ca"}` (own language) or `{id, user_type}` (admin only: change a user's role); DELETE (auth): delete the caller's own account and data |
| `verify.php` | POST `{user_id, code}`: OTP verification, returns tokens |
| `refresh.php` | POST `{refresh_token}`: exchange a refresh token for a new access token (401 if invalid or expired) |
| `me.php` | GET (auth): current user profile |
| `matches.php` | GET `?all`, `?id=`, `?upcoming_for_user_id=`, `?recent_for_user_id=`, `?check_availability&pitch_id=&date=`; POST create (auth; organiser is the caller); PUT update `{id, ...}` or `{type: "update_stats", match_id, player_id, goals, assists}`; PATCH join `{match_id, player_id?, waitlist?}`; DELETE leave `{match_id, player_id}` (add `waitlist` to leave the waitlist) or, with only `id`/`match_id`, delete the game (organiser or admin) |
| `pitches.php` | GET `?id=`, `?recent&limit=`; POST create; PUT update; DELETE `{id}` |
| `pitch_images.php` | GET `?pitch_id=`; POST multipart `pitch_id` + `image`, or JSON `{pitch_id, image_base64}`; DELETE `?id=` |
| `blocks.php` | Pitch blocked hours. GET `?pitch_id=&from=&to=` (public); POST `{pitch_id, starts_at, ends_at, reason?}` (owner or admin); DELETE `?id=` |
| `reviews.php` | Pitch reviews. GET `?pitch_id=`; POST |
| `ratings.php` | Post-game ratings and attendance. GET `?user_id=` (public reputation); GET `?match_id=` (my ratings); POST `{match_id, ratings: {player_id: 1..5}}`; PUT `{match_id, player_id, no_show, goals?, assists?}` (organiser, after the game is completed) |
| `messages.php` | Game chat (players of that game only). GET `?match_id=&after_id=`; POST `{match_id, body}` |
| `series.php` | Weekly recurring games. GET (mine); POST `{pitch_id, match_type, match_size, duration, match_date, weeks, min_players}` (`weeks` 2 to `Series::MAX_WEEKS`); DELETE `?id=` stops the series, games already booked stay |
| `earnings.php` | GET (auth, `pitch_owner` or `admin`): owner earnings from real bookings; admins may pass `?owner_id=` |
| `friends.php` | GET (`?pending`); POST; PATCH (accept/decline) |
| `invitations.php` | GET `?match_id=` or `?user_id=`; POST; PATCH |
| `notifications.php` | GET `?user_id=`; PATCH (mark read) |
| `warnings.php` | GET `?player_id=`; POST |
| `admin/suspicious.php` | GET `?user_id=` (admin): suspicious-activity log |

Not under `/api/v1`: `backend/share/match.php?id=` is the public share page for a game (the app builds it with `shareUrlForMatch`).

TODO: confirm request and response field details for `friends.php`, `invitations.php`, `notifications.php`, `warnings.php`, `reviews.php`, `pitches.php` (create/update fields) and the exact auth requirement per method. The table is derived from the method and parameter handling in each file; the scenarios in `backend/tests/run.php` are the best executable examples.

## Example
```bash
curl -X POST http://127.0.0.1:8000/api/v1/users.php \
  -H "Content-Type: application/json" \
  -d '{"type":"login","email":"<EMAIL>","password":"<PASSWORD>"}'

curl http://127.0.0.1:8000/api/v1/matches.php?all \
  -H "Authorization: Bearer <ACCESS_TOKEN>"
```
