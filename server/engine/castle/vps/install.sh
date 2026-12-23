#!/usr/bin/env bash
# Run as the regular Lightsail user from the experiment branch.
set -euo pipefail
cd "$(dirname "$0")"
umask 077
unit=rs-castle-wars.service
prefix=/opt/rs-castle-wars
service=/etc/systemd/system/$unit
site=/etc/nginx/sites-enabled/rs-sdk-control-hostname
nginx_dir=/etc/nginx/rs-sdk-control
route=$nginx_dir/https/castle-wars.conf
auth=$nginx_dir/castle-wars.htpasswd
host=35-174-14-23.sslip.io
url="https://$host/castle-wars/"
bun=$(command -v bun || echo "$HOME/.bun/bin/bun")
[[ $EUID != 0 && -x "$bun" ]] || { echo 'Use the regular Fleet Desk user with Bun installed.' >&2; exit 1; }
echo 'b223fd2b482170c46c77fb252946e341893e74b81ab7f2109101d4f928531a22  runtime.tar.gz' | sha256sum -c -
systemctl is-active --quiet nginx
grep -Fq "server_name $host;" "$site"
grep -Fq "include $nginx_dir/https/*.conf;" "$site"
sudo -v
sudo nginx -t
if ss -H -ltn 'sport = :3731' | grep -q .; then echo 'Port 3731 is in use.' >&2; exit 1; fi
sudo systemd-analyze verify --man=no "$PWD/$unit"
for file in "$prefix" "$service" "$route" "$auth"; do
    if sudo test -e "$file" || sudo test -L "$file"; then echo "Already exists: $file" >&2; exit 1; fi
done
if systemctl cat "$unit" >/dev/null 2>&1; then echo "$unit already installed" >&2; exit 1; fi
worker=$(awk '$1=="user" {gsub(/;/,"",$2); print $2; exit}' /etc/nginx/nginx.conf)
group=$(id -gn "${worker:-www-data}")
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
mkdir "$scratch/game"
tar -xzf runtime.tar.gz --no-same-owner -C "$scratch/game"
mkdir -p "$scratch/game/engine/data/config"
cp ../../data/config/{private,public}.pem "$scratch/game/engine/data/config/"
password=$(openssl rand -hex 16)
printf 'castle:%s\n' "$(printf '%s\n' "$password" | openssl passwd -6 -stdin)" > "$scratch/passwd"
printf 'user = "castle:%s"\n' "$password" > "$scratch/curl"
# Only a first install can reach this point. Preserve player state on failure.
sudo mkdir -m 0755 "$prefix"
rollback() {
    if [[ $? != 0 ]]; then
        echo "Installation failed. Rolling back Castle Wars." >&2
        sudo rm -f "$route"
        sudo nginx -t && sudo systemctl reload nginx || true
        sudo systemctl disable --now "$unit" 2>/dev/null || true
        sudo rm -f "$service" "$auth"
        sudo systemctl daemon-reload
        sudo rm -rf -- "$prefix"
    fi
    rm -rf -- "$scratch"
}
trap rollback EXIT
sudo install -m 0755 "$bun" "$prefix/bun"
sudo cp -R "$scratch/game" "$prefix/game"
sudo chmod -R u=rwX,go=rX "$prefix/game"
sudo install -m 0644 "$unit" "$service"
sudo systemctl daemon-reload
sudo systemctl enable --now "$unit"
curl --noproxy '*' -fsS --retry 25 --retry-delay 1 --retry-connrefused --max-time 3 http://127.0.0.1:3731/crc > "$scratch/crc"
test -s "$scratch/crc"
sudo install -m 0640 -g "$group" "$scratch/passwd" "$auth"
sudo install -m 0644 castle-wars.conf "$route"
sudo nginx -t
sudo systemctl reload nginx
local_https=(--noproxy '*' --resolve "$host:443:127.0.0.1" --max-time 8 -sS)
for attempt in {1..10}; do
    status=$(curl "${local_https[@]}" -o /dev/null -w '%{http_code}' "$url")
    [[ $status == 401 ]] && break
    sleep 1
done
[[ $status == 401 ]]
get() { curl "${local_https[@]}" --config "$scratch/curl" -f "$url$1"; }
get '' > "$scratch/index"
grep -Fq './client/client.js' "$scratch/index"
get crc | cmp - "$scratch/crc"
for js in client.js ondemandworker.js; do
    get "client/$js" | cmp - "$scratch/game/engine/client/$js"
done
systemctl is-active --quiet "$unit"
printf '\n%s\nBrowser user: castle\nBrowser password: %s\n' "$url" "$password"
