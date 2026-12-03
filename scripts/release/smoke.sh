#!/usr/bin/env bash
# Sets up an installed starter the way its README does and checks that it
# works: it boots, a guest is sent to the login page, and a verified user
# reaches the room (spec R2 and R6).
#
#   scripts/release/smoke.sh <app-dir>
#
# Run it in CI only. It expects Composer dependencies installed, pnpm on the
# PATH, and a Postgres database named by the usual DB_* variables (they
# override .env).
set -euo pipefail

cd "$1"
port=8123
base="http://127.0.0.1:$port"
jar=$(mktemp)
log=$(mktemp)

step() { echo "::group::$1"; }
done_step() { echo "::endgroup::"; }

step 'Set up the app (README steps)'
[[ -f .env ]] || cp .env.example .env
grep -q '^APP_KEY=base64:' .env || php artisan key:generate --no-interaction
php artisan forehall:reverb-keys --no-interaction
php artisan migrate --seed --force --no-interaction
# No lockfile ships with the starter, and pnpm in CI defaults to a frozen one.
pnpm install --no-frozen-lockfile
pnpm run wayfinder
pnpm run build
done_step

step 'Boot'
php artisan serve --port=$port > "$log" 2>&1 &
server=$!
trap 'kill $server 2> /dev/null || true; rm -f "$jar"' EXIT
for _ in $(seq 1 40); do
    curl -fs "$base/up" > /dev/null && break
    sleep 0.5
done
curl -fs "$base/up" > /dev/null || { cat "$log"; echo '✗ The app did not boot.'; exit 1; }
echo '✓ /up answers.'
done_step

fail() {
    echo "✗ $1"
    cat "$log"
    exit 1
}

step 'A guest is sent to the login page'
guest=$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "$base/rooms/default")
[[ "$guest" == "302 $base/login" ]] || fail "GET /rooms/default as a guest gave: $guest"
echo "✓ GET /rooms/default → $guest"
done_step

step 'A verified user reaches the room'
password='smoke-test-password'
php artisan tinker --execute="
    App\Models\User::query()->forceCreate([
        'name' => 'Smoke Test',
        'email' => 'smoke@example.test',
        'password' => Illuminate\Support\Facades\Hash::make('$password'),
        'email_verified_at' => now(),
    ]);
"

# Laravel's CSRF check takes the XSRF-TOKEN cookie back as a header.
curl -s -o /dev/null -c "$jar" -b "$jar" "$base/login"
xsrf=$(awk '$6 == "XSRF-TOKEN" { print $7 }' "$jar" | python3 -c 'import sys, urllib.parse; print(urllib.parse.unquote(sys.stdin.read().strip()))')
[[ -n "$xsrf" ]] || fail 'No XSRF-TOKEN cookie from /login.'

login=$(curl -s -o /dev/null -w '%{http_code}' -c "$jar" -b "$jar" \
    -H "X-XSRF-TOKEN: $xsrf" -H 'Accept: text/html' \
    --data-urlencode 'email=smoke@example.test' \
    --data-urlencode "password=$password" \
    "$base/login")
[[ "$login" == "302" ]] || fail "POST /login gave $login"

room=$(curl -s -w '\n%{http_code}' -b "$jar" "$base/rooms/default")
code=${room##*$'\n'}
[[ "$code" == "200" ]] || fail "GET /rooms/default as a verified user gave $code"
grep -Eq 'rooms(\\)?/show' <<< "$room" || fail 'The room page did not render the rooms/show component.'
echo '✓ GET /rooms/default → 200, rooms/show'
done_step

echo '✓ Smoke test passed.'
