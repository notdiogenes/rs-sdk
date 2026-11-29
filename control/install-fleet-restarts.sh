#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 0 || $EUID == 0 ]]; then
    echo 'Run bash control/install-fleet-restarts.sh as the Fleet Desk service user.' >&2
    exit 2
fi

owner=$(id -un)
web=rs-sdk-public-status.service
for unit in "$web" rs-sdk-fleet-supervisor.service rs-sdk-fleet-runtime.service; do
    if [[ $(systemctl show "$unit" --property=LoadState --value) != loaded ||
          $(systemctl show "$unit" --property=User --value) != "$owner" ]]; then
        echo 'Run on the Fleet Desk host with the runtime split installed, as its service user.' >&2
        exit 1
    fi
done

sudo -v
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT

install_target() {
    local target=$1 unit=$2 health_socket=$3 health_url=$4
    local maintenance=rs-sdk-fleet-maintenance-$target
    cat > "$scratch/$maintenance.socket" <<SOCKET
[Unit]
Description=RS-SDK Fleet Desk $target restart socket

[Socket]
ListenStream=/run/$maintenance.sock
SocketUser=$owner
SocketMode=0600
Accept=yes
MaxConnections=1
RemoveOnStop=yes

[Install]
WantedBy=sockets.target
SOCKET
    cat > "$scratch/$maintenance@.service" <<SERVICE
[Unit]
Description=Restart the RS-SDK Fleet Desk $target

[Service]
Type=oneshot
TimeoutStartSec=3min
ExecStart=/bin/sh -c 'if /usr/bin/systemctl restart $unit >&2 && /usr/bin/curl --fail --silent --show-error --retry 30 --retry-all-errors --retry-delay 1 --retry-max-time 45 --max-time 3 --unix-socket $health_socket $health_url >/dev/null; then echo restarted; else echo failed; exit 1; fi'
StandardInput=socket
StandardOutput=socket
StandardError=journal
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
SERVICE
    sudo install -o root -g root -m 0644 "$scratch/$maintenance.socket" "$scratch/$maintenance@.service" /etc/systemd/system/
}

install_target supervisor rs-sdk-fleet-supervisor.service \
    /run/rs-sdk-fleet-supervisor/worker.sock http://fleet-supervisor/internal/supervisor-health
install_target runtime rs-sdk-fleet-runtime.service \
    /run/rs-sdk-fleet-runtime/runtime.sock http://fleet-runtime/health
sudo systemctl daemon-reload
sudo systemctl enable --now rs-sdk-fleet-maintenance-supervisor.socket rs-sdk-fleet-maintenance-runtime.socket
sudo systemctl restart "$web"
printf '\nFleet Desk supervisor and bot runtime HTTPS restart controls are enabled.\n'
