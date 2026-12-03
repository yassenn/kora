#!/bin/bash
# Kora server bootstrap for a fresh Ubuntu box (nginx + PHP-FPM + MySQL).
# Run as root:  GIT_REPO_URL=<GIT_REPO_URL> DB_USER=<DB_USER> DOMAIN=<DOMAIN> bash vultr_startup.sh
# Optional env: DB_NAME (default kickoff_db), APP_DIR (default /var/www/kora), PHP_VER (default 8.1),
#               WEB_APP_ORIGIN (exact web origin for CORS), BUILD_PROXY=1 (build the optional Go proxy).
# See docs/DEPLOY.md for what each step does and what is still manual.
set -euo pipefail

: "${GIT_REPO_URL:?Set GIT_REPO_URL to the repository to clone}"
: "${DB_USER:?Set DB_USER (MySQL user to create)}"
DB_NAME="${DB_NAME:-kickoff_db}"
APP_DIR="${APP_DIR:-/var/www/kora}"
PHP_VER="${PHP_VER:-8.1}"
DOMAIN="${DOMAIN:-_}"
WEB_APP_ORIGIN="${WEB_APP_ORIGIN:-*}"
DB_PASS="$(openssl rand -hex 16)"       # generated here, written only to backend/.env
JWT_SECRET="$(openssl rand -hex 32)"

# --- Packages ---
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get upgrade -y
apt-get install -y nginx mysql-server "php${PHP_VER}-fpm" "php${PHP_VER}-mysql" "php${PHP_VER}-curl" "php${PHP_VER}-mbstring" git curl
if [ "${BUILD_PROXY:-0}" = "1" ]; then apt-get install -y golang-go; fi

# --- Database ---
mysql -e "CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\`;"
mysql -e "CREATE USER IF NOT EXISTS '${DB_USER}'@'localhost' IDENTIFIED BY '${DB_PASS}';"
mysql -e "GRANT ALL PRIVILEGES ON \`${DB_NAME}\`.* TO '${DB_USER}'@'localhost'; FLUSH PRIVILEGES;"

# --- Code ---
# For a private repo, clone manually or use a deploy key; never put a token in this file.
git clone "$GIT_REPO_URL" "$APP_DIR"

# Schema, then migrations in order (see docs/DEPLOY.md; order of the first five is TODO: confirm).
# The credentials go through a temporary client config so they never appear on the command line.
MYCNF="$(mktemp)"
trap 'rm -f "$MYCNF"' EXIT
printf '[client]\nuser=%s\npassword=%s\n' "$DB_USER" "$DB_PASS" > "$MYCNF"
for f in kickoff_db.sql \
         backend/database/migrations.sql \
         backend/database/otp_migration.sql \
         backend/database/blocking_migration.sql \
         backend/database/suspicious_activity_migration.sql \
         backend/database/production_optimizations.sql \
         backend/database/2026_11_roadmap.sql; do
    mysql --defaults-extra-file="$MYCNF" "$DB_NAME" < "$APP_DIR/$f"
done
# Login lockout columns: ignore "Duplicate column" if they already exist.
mysql --defaults-extra-file="$MYCNF" "$DB_NAME" < "$APP_DIR/backend/database/2026_11_login_lockout.sql" \
    || echo "2026_11_login_lockout.sql failed (ignore only if the error was 'Duplicate column')"

# --- backend/.env (variables are documented in docs/SETUP.md) ---
umask 077
cat > "$APP_DIR/backend/.env" <<EOF
DB_HOST=localhost
DB_NAME=${DB_NAME}
DB_USER=${DB_USER}
DB_PASS=${DB_PASS}
APP_ENV=production
APP_TIMEZONE=Europe/Madrid
JWT_SECRET=${JWT_SECRET}
JWT_EXPIRATION=3600
CORS_ALLOWED_ORIGIN=${WEB_APP_ORIGIN}
PAYMENT_PROVIDER=mock
FILL_DEADLINE_HOURS=3
EOF
umask 022
chown www-data:www-data "$APP_DIR/backend/.env"
chmod 640 "$APP_DIR/backend/.env"

# --- Writable directories (rate limiter state and user uploads) ---
mkdir -p "$APP_DIR/backend/tmp" "$APP_DIR/backend/uploads"
chown -R www-data:www-data "$APP_DIR/backend/tmp" "$APP_DIR/backend/uploads"
chmod -R 775 "$APP_DIR/backend/tmp" "$APP_DIR/backend/uploads"

# --- nginx ---
cat > /etc/nginx/sites-available/kora <<'EOF'
server {
    listen 80;
    server_name __DOMAIN__;
    root __APP_DIR__/backend;
    index index.php;

    location / { try_files $uri $uri/ /api/v1/health.php; }

    # Never serve secrets or user-uploaded code.
    location ~ ^/(\.env|config/firebase_credentials\.json) { deny all; }
    location ~ ^/uploads/.*\.(php|phtml|phar)$ { deny all; }

    location ~ \.php$ {
        include snippets/fastcgi-php.conf;
        fastcgi_pass unix:/var/run/php/php__PHP_VER__-fpm.sock;
    }

    location ~ /\.ht { deny all; }
}
EOF
sed -i "s|__DOMAIN__|${DOMAIN}|; s|__APP_DIR__|${APP_DIR}|; s|__PHP_VER__|${PHP_VER}|" /etc/nginx/sites-available/kora
ln -sf /etc/nginx/sites-available/kora /etc/nginx/sites-enabled/kora
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl restart nginx

# --- Cron: the scheduler (settles games, books series, sends reminders) ---
echo "0-59/5 * * * * php ${APP_DIR}/backend/cron/run.php >> /var/log/kora-cron.log 2>&1" > /etc/cron.d/kora
sed -i 's|^\(0-59/5 \* \* \* \*\) |\1 www-data |' /etc/cron.d/kora
chmod 644 /etc/cron.d/kora

# --- Optional Go proxy (listens :8080, forwards to localhost:8000; TODO: confirm it is used) ---
if [ "${BUILD_PROXY:-0}" = "1" ] && [ -d "$APP_DIR/backend/proxy" ]; then
    (cd "$APP_DIR/backend/proxy" && go build -o kora-proxy main.go)
    cat > /etc/systemd/system/kora-proxy.service <<EOF
[Unit]
Description=Kora Go Proxy Service
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=${APP_DIR}/backend/proxy
ExecStart=${APP_DIR}/backend/proxy/kora-proxy
Restart=always

[Install]
WantedBy=multi-user.target
EOF
    systemctl daemon-reload
    systemctl enable --now kora-proxy
fi

echo "Kora deployed to ${APP_DIR}. DB credentials are only in ${APP_DIR}/backend/.env."
echo "Next: set CORS_ALLOWED_ORIGIN, PUBLIC_BASE_URL, WEB_APP_URL and Firebase/SendGrid values in that file; enable HTTPS."
