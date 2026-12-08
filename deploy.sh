#!/usr/bin/env bash
# MiniPOS — install or update on the VPS.
#   First time:  bash deploy.sh          (creates .env, the database and the owner/manager/staff accounts)
#   Add samples: bash deploy.sh --demo   (also adds the 16 sample products)
#   Update:      bash deploy.sh          (git pull + migrate + cache; your data and uploads are kept)
set -euo pipefail
cd "$(dirname "$0")"

PHP="${PHP:-php}"            # aaPanel example: PHP=/www/server/php/83/bin/php bash deploy.sh
COMPOSER_BIN="${COMPOSER_BIN:-composer}"   # (not "COMPOSER": Composer reads that name itself)
WEB_USER="${WEB_USER:-www}"  # aaPanel = www, most other servers = www-data
say() { printf '\n\033[1;34m▶ %s\033[0m\n' "$1"; }

say "PHP: $($PHP -r 'echo PHP_VERSION;' 2>/dev/null)"
$PHP -r 'exit(version_compare(PHP_VERSION, "8.2.0", ">=") ? 0 : 1);' || { echo "MiniPOS needs PHP 8.2 or newer."; exit 1; }
MODULES="$($PHP -m 2>/dev/null)"   # read the list once (piping into grep -q could give a false "missing")
for ext in pdo_sqlite mbstring fileinfo openssl tokenizer ctype; do
    grep -qix "$ext" <<<"$MODULES" || { echo "Missing PHP extension: $ext (install it in your panel → PHP → Extensions)"; exit 1; }
done

if [ -d .git ]; then
    say "Getting the latest code (git pull)"
    git pull --ff-only
fi

if [ "${SKIP_COMPOSER:-0}" != "1" ]; then
    say "Installing PHP packages (composer)"
    export COMPOSER_ALLOW_SUPERUSER=1
    $PHP "$(command -v $COMPOSER_BIN)" install --no-dev --optimize-autoloader --no-interaction
fi

FIRST=0
if [ ! -f .env ]; then
    say "First install: creating .env"
    cp deploy.env.example .env
    IP="$(curl -fs4 https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')"
    [ -n "$IP" ] && sed -i "s#^APP_URL=.*#APP_URL=http://$IP#" .env
    $PHP artisan key:generate --force
    FIRST=1
fi

mkdir -p database public/uploads/products storage/framework/{cache,sessions,views} storage/logs bootstrap/cache
[ -f database/database.sqlite ] || touch database/database.sqlite

say "Updating the database"
$PHP artisan migrate --force

USERS="$($PHP -r '$d=new PDO("sqlite:database/database.sqlite"); echo $d->query("select count(*) from users")->fetchColumn();')"
if [ "$USERS" = "0" ]; then
    say "Creating the owner, manager and staff accounts (password: password)"
    $PHP artisan db:seed --class=UserSeeder --force
fi
if [[ " $* " == *" --demo "* ]]; then
    say "Adding sample products"
    $PHP artisan db:seed --class=ProductSeeder --force
fi

say "Caching config, routes and views"
$PHP artisan optimize:clear >/dev/null
$PHP artisan optimize

if id "$WEB_USER" >/dev/null 2>&1; then
    say "Giving the web server ($WEB_USER) write access"
    chown -R "$WEB_USER":"$WEB_USER" storage bootstrap/cache database public/uploads
fi
chmod -R ug+rwX storage bootstrap/cache database public/uploads

say "Done ✔  Open $(grep ^APP_URL= .env | cut -d= -f2)"
if [ "$FIRST" = "1" ]; then
    echo "Log in with: owner / password  — then change the password (top-right menu → Change password)."
fi
