#!/usr/bin/env bash
# Run explicitly from a Lightsail SSH session as the non-root Fleet Desk owner.
# GitHub sync never runs this installer. The existing bot services are untouched.
set -euo pipefail

fail() { printf '%s\n' "$*" >&2; exit 1; }
owner=$(id -un)
source_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
site=/etc/nginx/sites-enabled/rs-sdk-control-hostname
include_dir=/etc/nginx/rs-sdk-control/https
proxy=$include_dir/fleet-console.conf
admin=/etc/cockpit/fleet-desk-admin
config=/etc/cockpit/cockpit.conf
socket=/etc/systemd/system/cockpit.socket.d/listen.conf
pam=/etc/pam.d/cockpit
rule="account requisite pam_listfile.so item=user sense=allow file=$admin onerr=fail"
[[ $# == 0 && $EUID != 0 && "$owner" =~ ^[a-z_][a-z0-9_-]{0,31}$ ]] ||
    fail 'Run as your regular Fleet Desk account, without sudo or arguments.'
[[ "$(systemctl show rs-sdk-public-status.service -p User --value)" == "$owner" ]] ||
    fail 'Sign in as the account that owns Fleet Desk.'
[[ -r "$site" && -r "$source_dir/fleet-console.nginx.conf" ]] &&
    grep -Fq "include $include_dir/*.conf;" "$site" || fail 'Expected the Fleet Desk HTTPS site and sync checkout.'
host=$(awk '/^[[:space:]]*server_name/ {sub(/;$/, "", $2); print $2; exit}' "$site")
[[ "$host" =~ ^[0-9]+-[0-9]+-[0-9]+-[0-9]+\.sslip\.io$ ]] || fail 'Unexpected Fleet Desk hostname.'
. /etc/os-release
case "$ID" in debian|ubuntu) ;; *) fail 'This installer supports Debian and Ubuntu.' ;; esac
sudo -v
sudo nginx -t
nginx_build=$(sudo nginx -V 2>&1)
[[ "$nginx_build" == *--with-http_auth_request_module* ]] || fail 'Nginx needs the auth_request module.'
[[ "$(curl -sS -o /dev/null -w '%{http_code}' --max-time 5 http://127.0.0.1:3721/internal/console-auth)" == 401 ]] ||
    fail 'The updated Fleet Desk web service must be active first.'

scratch=$(mktemp -d)
rollback=false
cleanup() {
    if $rollback; then
        sudo mv "$proxy" "$proxy.disabled"
        sudo nginx -t && sudo systemctl reload nginx
    fi
    rm -rf -- "$scratch"
}
trap cleanup EXIT
printf '%s\n' "$owner" >"$scratch/admin"
cat >"$scratch/socket" <<'EOF'
[Socket]
ListenStream=
ListenStream=127.0.0.1:9090
EOF
cat >"$scratch/config" <<'EOF'
[WebService]
UrlRoot=/bots/console
ProtocolHeader=X-Forwarded-Proto
LoginTo=false
AllowMultiHost=false

[Session]
IdleTimeout=10
EOF

# Never take over another Cockpit installation or replace site-specific rules.
check_file() {
    if sudo test -e "$2" || sudo test -L "$2"; then
        sudo test -f "$2" && ! sudo test -L "$2" && sudo cmp -s "$1" "$2" ||
            fail "Preserving existing $2. Review it before continuing."
    fi
}
check_file "$scratch/socket" "$socket"
check_file "$scratch/config" "$config"
check_file "$scratch/admin" "$admin"
check_file "$source_dir/fleet-console.nginx.conf" "$proxy"
if [[ ! -f "$socket" ]]; then
    ! dpkg-query -W -f='${Status}' cockpit-ws 2>/dev/null | grep -q 'install ok installed' ||
        fail 'Cockpit is already installed. Use the existing installation guide.'
    [[ -z "$(ss -H -ltn 'sport = :9090')" ]] || fail 'Port 9090 is already in use.'
fi

printf 'Cockpit will require a fresh Fleet Desk password and Linux login as %s.\n' "$owner"
if [[ "$(sudo passwd -S "$owner" | awk '{print $2}')" != P ]]; then
    echo 'This Linux account has no usable password. Cockpit needs a local password for interactive login.'
    ssh_config=$(sudo /usr/sbin/sshd -T)
    if ! grep -qx 'passwordauthentication no' <<<"$ssh_config" ||
        ! grep -qx 'kbdinteractiveauthentication no' <<<"$ssh_config"; then
        fail 'Review SSH password access before setting a Linux password. This installer does not change SSH configuration.'
    fi
    echo 'Setting a password affects other services that accept a local password. SSH configuration will stay unchanged.'
    read -rp "Set a local password for $owner using passwd now? [y/N] " answer
    [[ "$answer" == y || "$answer" == Y ]] || fail 'Setup stopped before package installation.'
    sudo passwd "$owner"
fi

# Debian can start the socket from the package post-installation script.
sudo install -D -m 0644 "$scratch/socket" "$socket"
sudo systemctl daemon-reload
sudo apt-get update
sudo env NEEDRESTART_MODE=l apt-get install --no-install-recommends cockpit
[[ -f /usr/share/cockpit/systemd/terminal.html && -f "$pam" ]] || fail 'Cockpit terminal or PAM configuration missing.'
sudo install -D -m 0644 "$scratch/config" "$config"
if ! sudo grep -Fxq "$rule" "$pam"; then
    sudo test ! -e "$pam.before-fleet-desk" || fail 'Review existing Cockpit PAM backup first.'
    sudo cp -p "$pam" "$pam.before-fleet-desk"
    # Add one account restriction. Preserve every distribution authentication check.
    { printf '%s\n' "$rule"; sudo cat "$pam"; } > "$scratch/pam"
    sudo install -m 0644 "$scratch/pam" "$pam"
fi
sudo grep -Fxq "$rule" "$pam" || fail 'Administrator restriction missing.'
if sudo grep -Fxq "$owner" /etc/cockpit/disallowed-users; then
    fail 'This account is excluded by the system Cockpit policy.'
fi
sudo systemctl daemon-reload
sudo systemctl enable cockpit.socket
sudo systemctl restart cockpit.socket
sudo systemctl try-restart cockpit.service
if [[ "$(ss -H -ltn 'sport = :9090' | awk '{print $4}')" != 127.0.0.1:9090 ]]; then
    sudo systemctl stop cockpit.socket cockpit.service
    fail 'Cockpit stopped. Expected only the loopback listener.'
fi
curl --fail --silent --show-error --max-time 10 http://127.0.0.1:9090/bots/console/ping |
    grep -Eq '"service"[[:space:]]*:[[:space:]]*"cockpit"' || fail 'Cockpit health check failed.'
if [[ ! -f "$proxy" ]]; then
    sudo install -m 0644 "$source_dir/fleet-console.nginx.conf" "$proxy"
    rollback=true
fi
sudo nginx -t
sudo systemctl reload nginx
# A public ping must now be denied by Fleet Desk, even before the OS login.
for attempt in {1..10}; do
    status=$(curl --silent --show-error -D "$scratch/headers" --max-time 5 --resolve "$host:443:127.0.0.1" \
        -o /dev/null -w '%{http_code}' "https://$host/bots/console/ping")
    [[ "$status" == 401 ]] || fail "Expected HTTP 401 for signed-out browsers. Received $status."
    if ! grep -qi '^WWW-Authenticate: Bearer' "$scratch/headers"; then break; fi
    [[ "$attempt" != 10 ]] || fail 'Still seeing the control API instead of the Nginx console gate.'
    sleep 0.5
done
sudo install -m 0644 "$scratch/admin" "$admin"
rollback=false
printf 'Console ready for %s. Open https://%s/bots and choose Monitor → Terminal → Connect.\n' "$owner" "$host"
