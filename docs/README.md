# Kora documentation

Kora is a football match organisation app: a React Native app (`mobile/`) and a PHP backend (`backend/`) with a REST API under `backend/api/v1/`. MySQL is used in production. The test suite and local dev can use SQLite.

| Doc | What it covers |
| --- | --- |
| [SETUP.md](SETUP.md) | Local setup: `php -S` + `router.php` on SQLite or MySQL, env vars, tests, mobile app |
| [DEPLOY.md](DEPLOY.md) | Server deploy: migrations (in order), cron, payment provider, web server, hardening |
| [API_GUIDE.md](API_GUIDE.md) | Current API endpoints |
| [FCM_SETUP.md](FCM_SETUP.md) | Firebase push notification setup |
| [FINANCIAL_PLAN.md](FINANCIAL_PLAN.md) | Fee rule and the Year-1 business projections |
| [scripts/vultr_startup.sh](scripts/vultr_startup.sh) | One-shot Ubuntu server bootstrap |

Conventions: anything in `<ANGLE_BRACKETS>` is a placeholder you must fill in. Never commit real values. "TODO: confirm" marks something the code does not settle.
