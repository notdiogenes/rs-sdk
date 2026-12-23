#!/usr/bin/env bash
# One-time setup from the checkout used by Fleet Desk's GitHub sync.
set -euo pipefail
cd "$(dirname "$0")"
source ./shared-bun.sh
mode=--shared-bun
if (( $# )); then mode=$1; fi
if (( $# > 1 )) || [[ $mode != --shared-bun && $mode != --private-bun ]]; then
    echo 'Usage: bash install.sh [--shared-bun|--private-bun]' >&2
    exit 2
fi
dropin=/etc/systemd/system/rs-castle-wars.service.d/60-fleet-bun.conf
owner=$(id -un)
web=rs-sdk-public-status.service
prefix=/opt/rs-castle-wars
[[ $EUID != 0 && "$owner" =~ ^[a-z_][a-z0-9_-]*$ && "$PWD" =~ ^/[A-Za-z0-9_./-]+$ ]]
[[ $(systemctl show "$web" --property=User --value) == "$owner" ]]
[[ $(git branch --show-current) == main ]]
sha256sum -c runtime.sha256
sudo -v
sudo cmp rs-castle-wars.service /etc/systemd/system/rs-castle-wars.service
sudo test -f "$prefix/game/engine/app.js"
sudo test -x "$prefix/bun"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
if [[ $mode == --shared-bun ]]; then
    prepare_shared_bun "$prefix/bun" "$tmp/shared.conf"
fi
cat >"$tmp/rs-sdk-castle.socket" <<UNIT
[Unit]
Description=Fleet Desk Castle Wars controls

[Socket]
ListenStream=/run/rs-sdk-castle.sock
SocketUser=$owner
SocketMode=0600
Accept=yes
MaxConnections=4
RemoveOnStop=yes

[Install]
WantedBy=sockets.target
UNIT
cat >"$tmp/rs-sdk-castle@.service" <<UNIT
[Unit]
Description=Fleet Desk Castle Wars request

[Service]
Type=oneshot
ExecStart=/usr/bin/python3 -I $prefix/manager.py $PWD
TimeoutStartSec=31
StandardInput=socket
StandardOutput=socket
StandardError=journal
NoNewPrivileges=yes
ProtectSystem=strict
ReadWritePaths=$prefix
ProtectHome=read-only
PrivateTmp=yes
PrivateDevices=yes
RestrictAddressFamilies=AF_UNIX
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
MemoryMax=128M
UNIT
sudo install -o root -g root -m 0644 manager.py "$prefix/manager.py"
sudo install -o root -g root -m 0644 "$tmp"/rs-sdk-castle* /etc/systemd/system/
if [[ $mode == --shared-bun ]]; then
    sudo install -D -o root -g root -m 0644 "$tmp/shared.conf" "$dropin"
else
    sudo rm -f -- "$dropin"
fi
sudo systemctl daemon-reload
sudo systemctl enable --now rs-sdk-castle.socket
sudo systemctl is-active --quiet rs-sdk-castle.socket
# Exercise the same socket as the dashboard, as the Fleet Desk user.
# Release installation is allowed only when already stopped.
python3 -I - <<'PY'
import json
import socket

def call(command):
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as client:
        client.settimeout(34)
        client.connect('/run/rs-sdk-castle.sock')
        client.sendall(command + b'\n')
        reply = json.loads(client.makefile('rb').readline(2048))
        if 'error' in reply:
            raise SystemExit(reply['error'])
        return reply

status = call(b'status')
if status['state'] == 'inactive' and not status['current']:
    status = call(b'update')
    if not status['current'] or status['state'] != 'inactive':
        raise SystemExit('Could not verify offline update')
print('Castle Wars controls ready. State:', status['state'], 'Current release:', status['current'])
PY
echo "Bun selection ($mode) takes effect at the next Castle Wars start or restart."
