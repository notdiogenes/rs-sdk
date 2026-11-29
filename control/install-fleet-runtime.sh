#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 0 || $EUID == 0 ]]; then
    echo 'Run bash control/install-fleet-runtime.sh as the existing Fleet Desk service user.' >&2
    exit 2
fi

source_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
config="$HOME/.config/rs-sdk-control"
state="$HOME/.config/rs-sdk-public-status"
owner=$(id -un)
bun=$(command -v bun || true)
bun=${bun:-"$HOME/.bun/bin/bun"}
legacy=rs-sdk-fleet-workers.service
legacy_refresh=rs-sdk-fleet-workers-refresh.path
web=rs-sdk-public-status.service
runtime=rs-sdk-fleet-runtime.service
supervisor=rs-sdk-fleet-supervisor.service
units=/etc/systemd/system
legacy_dropin="$units/$legacy.d/50-runtime-split.conf"
web_dropin="$units/$web.d/50-runtime-split.conf"
runtime_socket=/run/rs-sdk-fleet-runtime/runtime.sock
supervisor_socket=/run/rs-sdk-fleet-supervisor/worker.sock

active_repo=$(systemctl show rs-sdk-control.service --property=WorkingDirectory --value)
if [[ ! -x "$bun" || ! -r "$config/token" || ! -d "$state" || ! -d "$active_repo/bots" ||
      $(systemctl show "$legacy" --property=User --value) != "$owner" ||
      $(systemctl show "$web" --property=User --value) != "$owner" ]]; then
    echo 'Run on an existing Fleet Desk host as the service user.' >&2
    exit 1
fi
for path in "$bun" "$config" "$source_dir" "$active_repo" "$state"; do
    [[ "$path" =~ ^/[a-zA-Z0-9_./-]+$ ]] || { echo "Unsupported service path: $path" >&2; exit 1; }
done
for file in dashboard-worker.ts dashboard-supervisor-service.ts dashboard-supervisor-policy.ts; do
    if ! git -C "$source_dir" cat-file -e "HEAD:control/$file"; then
        echo 'Use the synced Git checkout containing the runtime split release.' >&2
        exit 1
    fi
done

sudo -v
scratch=$(mktemp -d)
migrating=false
rollback_needed=false
refresh_enabled=false
if [[ ! -e "$legacy_dropin" ]]; then
    migrating=true
    if systemctl is-enabled --quiet "$legacy_refresh"; then refresh_enabled=true; fi
fi

cleanup() {
    local result=$?
    if $rollback_needed; then
        echo 'Fleet Desk cutover failed. Restoring the previous service layout.' >&2
        sudo systemctl disable --now "$supervisor" "$runtime" || true
        sudo rm -f -- "$legacy_dropin" "$web_dropin"
        sudo systemctl daemon-reload
        sudo systemctl enable --now "$legacy"
        sudo systemctl restart "$web"
        if $refresh_enabled; then sudo systemctl enable --now "$legacy_refresh"; fi
    fi
    rm -rf -- "$scratch"
    exit "$result"
}
trap cleanup EXIT

cat > "$scratch/$runtime" <<EOF
[Unit]
Description=RS-SDK Fleet Desk bot runtime
Wants=network-online.target
After=network-online.target rs-sdk-control.service

[Service]
User=$owner
RuntimeDirectory=rs-sdk-fleet-runtime
RuntimeDirectoryMode=0700
ExecStart=$bun --no-env-file $source_dir/dashboard-worker.ts $active_repo/bots $config $runtime_socket --runtime
Restart=on-failure
RestartSec=5
UMask=0077
NoNewPrivileges=yes
ProtectSystem=full
ProtectHome=read-only
ReadWritePaths=$state
PrivateTmp=yes

[Install]
WantedBy=multi-user.target
EOF

cat > "$scratch/$supervisor" <<EOF
[Unit]
Description=RS-SDK Fleet Desk supervisor
Wants=$runtime
After=$runtime

[Service]
User=$owner
RuntimeDirectory=rs-sdk-fleet-supervisor
RuntimeDirectoryMode=0700
ExecStart=$bun --no-env-file $source_dir/dashboard-supervisor-service.ts $state $supervisor_socket $runtime_socket
ExecStartPost=/usr/bin/curl --fail --silent --show-error --retry 70 --retry-delay 1 --retry-all-errors --max-time 3 --unix-socket $supervisor_socket http://fleet-supervisor/internal/supervisor-health
Restart=on-failure
RestartSec=5
TimeoutStartSec=90
TimeoutStopSec=100
UMask=0077
NoNewPrivileges=yes
ProtectSystem=full
ProtectHome=read-only
ReadWritePaths=$state
PrivateTmp=yes

[Install]
WantedBy=multi-user.target
EOF

cat > "$scratch/legacy.conf" <<EOF
[Unit]
ConditionPathExists=!$units/$runtime
RefuseManualStart=yes
EOF

cat > "$scratch/web.conf" <<EOF
[Unit]
Wants=$supervisor
After=$supervisor

[Service]
ExecStart=
ExecStart=$bun --no-env-file $source_dir/dashboard-web.ts $state $supervisor_socket
EOF

if $migrating; then
    rollback_needed=true
    sudo systemctl disable --now "$legacy_refresh" "$legacy"
fi
sudo install -m 0644 "$scratch/$runtime" "$scratch/$supervisor" "$units/"
sudo install -D -m 0644 "$scratch/legacy.conf" "$legacy_dropin"
sudo install -D -m 0644 "$scratch/web.conf" "$web_dropin"
sudo systemctl daemon-reload
sudo systemctl enable --now "$runtime" "$supervisor"
curl --fail --silent --show-error --max-time 6 --unix-socket "$supervisor_socket" \
    http://fleet-supervisor/internal/supervisor-health
printf '\n'
sudo systemctl restart "$web"
curl --fail --silent --show-error --retry 5 --retry-connrefused --max-time 15 \
    http://127.0.0.1:3721/bots >/dev/null
rollback_needed=false
printf 'Fleet Desk bot runtime and supervisor are active. See control/README.md for the HTTPS restart cutover.\n'
