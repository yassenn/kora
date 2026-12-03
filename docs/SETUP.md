# Local setup

## Requirements
- PHP 8.1+ with `pdo_sqlite` (local/tests), `pdo_mysql` (MySQL), `curl`, `fileinfo`, `gd` (the last three are listed as needed by `backend/tests/run.php`).
- Node.js 20+ and npm for `mobile/` (versions from the previous README; TODO: confirm against `mobile/package.json`).

## Environment (`backend/.env`)
`backend/core/initialize.php` loads `backend/.env` (lines `NAME=value`, `#` comments). A variable already set in the process environment wins over the file. Start from `backend/.env.example`.

| Variable | Default in code | Purpose |
| --- | --- | --- |
| `DB_HOST` / `DB_USER` / `DB_PASS` / `DB_NAME` | `localhost` / `root` / empty / `kickoff_db` | MySQL connection (`backend/config/database.php`) |
| `DB_DSN` | unset | If set (e.g. `sqlite:/tmp/kora-dev.db`) it replaces the MySQL DSN |
| `JWT_SECRET` | none | Signs access tokens (`core/jwt.php`). Required |
| `JWT_EXPIRATION` | none in code; `.env.example` uses `3600` | Access-token lifetime, seconds |
| `APP_ENV` | unset | `production` hides errors; `testing` turns rate limiting off |
| `APP_TIMEZONE` | `Europe/Madrid` | Zone for all game times and "now" |
| `CORS_ALLOWED_ORIGIN` | `*` | Comma-separated exact origins. The web app sends cookies, so `*` blocks web logins |
| `PAYMENT_PROVIDER` | `mock` | `mock` or `stripe` (see DEPLOY.md) |
| `MOCK_PAYMENTS_FAIL` | unset | `1` makes mock card authorisations fail |
| `FEE_RATE` / `FEE_MIN` | `0.10` / `5.00` | Kora fee, see FINANCIAL_PLAN.md |
| `FILL_DEADLINE_HOURS` | `3` | Hours before kick-off by which a game must fill |
| `FIREBASE_PROJECT_ID` / `FIREBASE_SERVICE_ACCOUNT_JSON` | unset / `config/firebase_credentials.json` | Push notifications, see FCM_SETUP.md |
| `SENDGRID_API_KEY` / `SENDGRID_FROM_EMAIL` | unset | Email (`core/EmailManager.php`) |
| `PUBLIC_BASE_URL` | unset | Base URL used for pitch image links (`models/PitchImage.php`) |
| `WEB_APP_URL` | unset | Web app URL used by the share page `backend/share/match.php` |

## Run the backend locally on SQLite (no MySQL)
Always start the built-in server with `router.php`. It maps clean URLs (`/api/v1/health`) to `.php` files and refuses to execute PHP under `uploads/`.

```bash
# 1. Create a throwaway database from the test schema (same schema backend/tests/run.php uses)
php -r '(new PDO("sqlite:/tmp/kora-dev.db"))->exec(file_get_contents("backend/tests/schema.sqlite.sql"));'

# 2. Start the API (from the backend directory)
cd backend
DB_DSN=sqlite:/tmp/kora-dev.db JWT_SECRET=<JWT_SECRET> PAYMENT_PROVIDER=mock \
  php -S 127.0.0.1:8000 router.php

# 3. Check it
curl http://127.0.0.1:8000/api/v1/health
```
`APP_ENV=testing` also disables rate limiting (`core/RateLimiter.php`), which is handy for scripted calls. Without it, the limiter writes under `backend/tmp/ratelimit/`, so that directory must be writable.

The schema creates no users. `backend/tests/run.php` inserts them directly with SQL. TODO: confirm how to create a first user locally without SendGrid (registration uses OTP verification via `api/v1/verify.php`).

## Run the backend locally on MySQL
```bash
mysql -u <DB_USER> -p -e "CREATE DATABASE kickoff_db;"
mysql -u <DB_USER> -p kickoff_db < kickoff_db.sql
# then apply the migrations in the order listed in DEPLOY.md
cp backend/.env.example backend/.env     # edit DB_* and JWT_SECRET
cd backend && php -S 127.0.0.1:8000 router.php
```
To reach the server from a physical phone on the LAN, bind `0.0.0.0:8000` instead. Over USB with `adb reverse` prefer `127.0.0.1` (binding `0.0.0.0` gave "Empty reply" on some Android devices, per the old troubleshooting log).

## Tests
```bash
php backend/tests/run.php        # API scenarios on SQLite; starts its own php -S on a random port; exit code 0 = pass
cd mobile && npx jest            # mobile unit tests
```

## Mobile app (`mobile/`)
```bash
cd mobile
npm install
npm start                        # Metro bundler
npm run android                  # or: npm run ios (macOS; run `cd ios && pod install` first)
npm run lint
```
- The API base URL comes from `API_URL` via react-native-config, defaulting to `http://localhost:8000/api/v1` (`mobile/src/config.js`, `mobile/src/config.web.js`).
- Android device over USB: `adb reverse tcp:8081 tcp:8081` (Metro) and `adb reverse tcp:8000 tcp:8000` (API).
- Photo upload and "Near me" in the phone app need `react-native-image-picker` and `@react-native-community/geolocation` (per the previous README). Neither is currently listed in `mobile/package.json`, so install them yourself for native builds. On the web they already work.
- Web: `npm run web` starts the Vite dev server (`mobile/vite.config.js`). `mobile/dist` is git-ignored build output; there is no `build` npm script. TODO: confirm the production web build command (probably `npx vite build`).
