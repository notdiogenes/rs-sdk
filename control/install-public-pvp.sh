#!/usr/bin/env bash
# Install only the public Arena route; no Fleet Desk worker or runtime restart.
set -euo pipefail
site=/etc/nginx/sites-enabled/rs-sdk-control-hostname
include_dir=/etc/nginx/rs-sdk-control/https
snippet="$include_dir/public-pvp.conf"
if [[ ! -f "$site" ]] || ! grep -Fxq "    include $include_dir/*.conf;" "$site"; then
    echo 'Expected the managed RS-SDK HTTPS hostname and include directory.' >&2
    exit 1
fi
hostname=$(awk '/^[[:space:]]*server_name/ {sub(/;$/, "", $2); print $2; exit}' "$site")
if [[ ! "$hostname" =~ ^[0-9]+-[0-9]+-[0-9]+-[0-9]+\.sslip\.io$ ]]; then
    echo 'Expected the managed RS-SDK HTTPS site.' >&2
    exit 1
fi
# A disabled service still has the dedicated route and correct access boundary.
arena_ready() {
    local result
    result=$(curl --silent --show-error --max-time 10 --write-out $'\n%{http_code}' "$@") || return 1
    [[ "$result" == *'No account required'*$'\n200' ||
        "$result" == 'Public PvP Arena is offline.'$'\n503' ]]
}
# Do not change the proxy until the updated loopback web service is ready.
arena_ready http://127.0.0.1:3721/pvp
sudo -v
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
cat > "$scratch/public-pvp.conf" <<'NGINX'
    location = /pvp {
        proxy_pass http://127.0.0.1:3721;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-RS-PvP-Client-IP $remote_addr;
        proxy_set_header Authorization "";
        proxy_read_timeout 30s;
        client_max_body_size 16k;
    }
NGINX
if [[ -f "$snippet" ]]; then cp "$snippet" "$scratch/original"; fi
rollback() {
    if [[ -f "$scratch/original" ]]; then
        sudo install -m 0644 "$scratch/original" "$snippet"
    else
        sudo rm -f "$snippet"
    fi
    sudo nginx -t && sudo systemctl reload nginx
}
sudo install -m 0644 "$scratch/public-pvp.conf" "$snippet"
if ! sudo nginx -t || ! sudo systemctl reload nginx; then
    rollback
    exit 1
fi
url="https://$hostname"
# A successful reload can return before the new Nginx workers accept connections.
# Retry only Arena readiness; the final authorization checks below stay fail-closed.
for attempt in {1..5}; do
    if arena_ready --resolve "$hostname:443:127.0.0.1" "$url/pvp"; then
        break
    fi
    sleep 1
done
if ! arena_ready --resolve "$hostname:443:127.0.0.1" "$url/pvp" ||
    [[ $(curl --silent --show-error --max-time 15 --resolve "$hostname:443:127.0.0.1" --output /dev/null --write-out '%{http_code}' "$url/bots/activity?view=pvp&op=history") != 401 ]] ||
    [[ $(curl --silent --show-error --max-time 15 --resolve "$hostname:443:127.0.0.1" --output /dev/null --write-out '%{http_code}' "$url/pvp?op=history") != 404 ]]; then
    rollback
    echo 'Public Arena/private history checks failed; restored Nginx configuration.' >&2
    exit 1
fi
printf 'Public PvP Arena: %s/pvp\n' "$url"
