#!/usr/bin/env bash
# Replace only the Castle Wars runtime on an existing installation.
set -euo pipefail
cd "$(dirname "$0")"
umask 077
unit=rs-castle-wars.service
prefix=/opt/rs-castle-wars
exec 9<"$prefix"
flock -n 9 || { echo "Update already running" >&2; exit 1; }
state=/var/lib/rs-castle-wars
host=35-174-14-23.sslip.io
url="https://$host/castle-wars/"
sha256sum -c runtime.sha256
sudo -v
sudo test -x "$prefix/bun"
sudo test -f "$prefix/game/engine/app.js"
sudo cmp "$unit" "/etc/systemd/system/$unit"
systemctl is-active --quiet "$unit"
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
mkdir "$scratch/game"
tar -xzf runtime.tar.gz -C "$scratch/game"
get() {
    curl --noproxy '*' --resolve "$host:443:127.0.0.1" --max-time 8 -fsS "$url$1"
}
get crc >"$scratch/crc"
test -s "$scratch/crc"
# Complete all preparation before interrupting any game sessions.
stage=$(sudo mktemp -d "$prefix/.update.XXXXXXXX")
stopped=0
cleanup() {
    status=$?
    trap - EXIT
    set +e
    if (( stopped )); then
        echo 'Update failed. Restoring the previous Castle Wars runtime.' >&2
        if sudo test -d "$stage/previous"; then
            if sudo test -d "$prefix/game"; then sudo mv "$prefix/game" "$stage/failed"; fi
            sudo mv "$stage/previous" "$prefix/game"
        fi
        sudo systemctl restart "$unit" 9>&-
    fi
    if ! sudo test -d "$stage/previous"; then sudo rm -rf "$stage"; fi
    rm -rf "$scratch"
    exit "$status"
}
trap cleanup EXIT
sudo cp -R "$scratch/game" "$stage/next"
sudo cp -R "$prefix/game/engine/data/config" "$stage/next/engine/data/"
sudo chmod -R u=rwX,go=rX "$stage/next"
connections=$(ss -Htn state established 'sport = :3731' 2>&1)
if [[ -n $connections ]]; then
    echo 'Could not confirm Castle Wars is empty. Check active connections and retry.' >&2
    exit 1
fi
stopped=1
sudo systemctl stop "$unit"
sudo mv "$prefix/game" "$stage/previous"
sudo mv "$stage/next" "$prefix/game"
sudo systemctl start "$unit" 9>&-
curl --noproxy '*' -fsS --retry 25 --retry-delay 1 --retry-connrefused --max-time 3 http://127.0.0.1:3731/crc >"$scratch/started"
cmp "$scratch/started" "$scratch/crc"
get crc | cmp - "$scratch/started"
get '' >"$scratch/index"
grep -Fq './client/client.js' "$scratch/index"
for js in client.js ondemandworker.js; do
    get "client/$js" | cmp - "$scratch/game/engine/client/$js"
done
for asset in app.js data/pack/server/frame-delays.dat; do
    sudo cmp "$scratch/game/engine/$asset" "$state/engine/$asset"
done
systemctl is-active --quiet "$unit"
stopped=0
sudo rm -rf "$stage/previous"
echo "Updated and verified Castle Wars at $url"
