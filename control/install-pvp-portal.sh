#!/usr/bin/env bash
# Run on the dedicated training host, as the same account that runs rs-pvp.
set -euo pipefail
umask 077
die() { echo "$*" >&2; exit 1; }
[[ $EUID != 0 ]] || die "Run as the training account with sudo access."
data=$HOME/.local/share/rs-pvp
config=$HOME/.config/rs-pvp-portal
app=$data/portal
units=$HOME/.config/systemd/user
src=$(dirname "$(realpath "$0")")/bench/pvp/portal
[[ -x "$HOME/.local/bin/rs-pvp" && -L "$data/current" ]] || die "Run rs-pvp setup first."
python=/usr/bin/python3.12
if [[ ${1:-} == password ]]; then
    "$python" -I -B "$app/server.py" password
    exit
fi
check_private() {
    [[ $(curl -s --noproxy '*' --max-time 5 -o /dev/null -w '%{http_code}' "$@") == 401 ]]
}
portal_ready() {
    for attempt in {1..10}; do
        check_private -H "Host: $host" http://127.0.0.1:8765/api/progress && return 0
        sleep 1
    done
    return 1
}
install_watch_timer() {
    mkdir -p "$units"
    cat > "$units/rs-pvp-watch.timer" <<'EOF'
[Unit]
Description=Check the RS PvP training rotation

[Timer]
OnActiveSec=45s
OnUnitActiveSec=30min
AccuracySec=1s
Unit=rs-pvp-job@watch.service

[Install]
WantedBy=timers.target
EOF
    systemctl --user daemon-reload
}
if [[ ${1:-} == update ]]; then
    [[ -f "$app/server.py" && -s "$config/hostname" && -s "$config/credential" ]] ||
        die "Run rs-pvp portal first."
    host=$(cat "$config/hostname")
    scratch=$(mktemp -d)
    trap 'rm -rf -- "$scratch"' EXIT
    cp "$app"/{server.py,index.html} "$scratch/"
    for file in captures.py captures.html; do
        if [[ -f "$app/$file" ]]; then cp "$app/$file" "$scratch/"; fi
    done
    if [[ -f "$app/tuning.py" ]]; then cp "$app/tuning.py" "$scratch/"; fi
    if [[ -f "$app/resources.py" ]]; then cp "$app/resources.py" "$scratch/"; fi
    install_watch_timer
    install -m 0600 "$src"/{resources.py,tuning.py,server.py,index.html,captures.py,captures.html} "$app/"
    if ! systemctl --user restart rs-pvp-portal.service || ! portal_ready; then
        install -m 0600 "$scratch"/{server.py,index.html} "$app/"
        for file in captures.py captures.html; do
            if [[ -f "$scratch/$file" ]]; then install -m 0600 "$scratch/$file" "$app/"; else rm -f "$app/$file"; fi
        done
        if [[ -f "$scratch/resources.py" ]]; then install -m 0600 "$scratch/resources.py" "$app/"; fi
        if [[ -f "$scratch/tuning.py" ]]; then
            install -m 0600 "$scratch/tuning.py" "$app/"
        else
            rm -f "$app/tuning.py"
        fi
        systemctl --user restart rs-pvp-portal.service
        die "Portal update failed. Restored previous version."
    fi
    echo "Updated training portal at https://$host/"
    exit
fi
[[ $# == 0 ]] || die "Usage: bash install-pvp-portal.sh [password|update]"
mkdir -p "$config" "$units" "$app"
chmod 0700 "$config" "$app"
if [[ -s "$config/hostname" ]]; then
    host=$(cat "$config/hostname")
else
    read -rp 'Training hostname or public IPv4 (no scheme or path): ' host
fi
host=$("$python" -I - "$host" <<'PY'
import ipaddress, re, sys
name = sys.argv[1].strip().lower()
if re.fullmatch(r'[0-9.]+',name):
    addr=ipaddress.IPv4Address(name)
    if not addr.is_global:
        sys.exit("Supply the public IPv4 of the training VPS.")
    name=str(addr).replace(".","-")+".sslip.io"
if len(name)>253 or "." not in name or not all(re.fullmatch(r'[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?',x) for x in name.split(".")):
    sys.exit("Invalid training hostname.")
print(name)
PY
)
echo "Training portal https://$host/ — allow inbound TCP 80 and 443 on this training VPS."
if [[ ! -s "$config/credential" ]]; then
    "$python" -I -B "$src/server.py" password
fi

sudo -v
sudo dnf install -y nginx policycoreutils
sudo loginctl enable-linger "$(id -un)"
if command -v getenforce >/dev/null && [[ $(getenforce) != Disabled ]] &&
   [[ $(getsebool httpd_can_network_connect) != *'--> on' ]]; then
    read -rp "Allow SELinux web services on this host to make network connections for proxying? [y/N] " answer
    [[ $answer == [yY] ]] || die "Nginx needs permission to proxy to loopback."
    sudo setsebool -P httpd_can_network_connect on
fi
if sudo systemctl is-active --quiet firewalld; then
    for service in http https; do
        sudo firewall-cmd --permanent --add-service="$service"
        sudo firewall-cmd --add-service="$service"
    done
fi
certbot=/usr/bin/certbot
if [[ ! -x "$certbot" ]]; then
    certbot=/opt/rs-pvp-certbot/bin/certbot
    sudo "$python" -m venv /opt/rs-pvp-certbot
    sudo /opt/rs-pvp-certbot/bin/python -m pip install --upgrade pip certbot
fi

site=/etc/nginx/conf.d/rs-pvp-training.conf
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
apply_site() {
    sudo install -m 0644 "$scratch/site" "$site"
    if ! sudo nginx -t || ! sudo systemctl enable --now nginx || ! sudo systemctl reload nginx; then
        if [[ -e "$scratch/previous" ]]; then
            sudo install -m 0644 "$scratch/previous" "$site"
        else
            sudo rm -f "$site"
        fi
        sudo nginx -t && sudo systemctl reload nginx
        die "Nginx configuration failed. Restored previous site."
    fi
}
cat >"$scratch/site" <<EOF
# Managed by rs-pvp
server {
    listen 80;
    server_name $host;
    location ^~ /.well-known/acme-challenge/ { root /usr/share/nginx/html; }
    location / { return 301 https://$host\$request_uri; }
}
EOF
if sudo test -e "$site"; then
    sudo grep -qx '# Managed by rs-pvp' "$site" || die "Unmanaged site at $site"
    sudo cat "$site" > "$scratch/previous"
else
    apply_site
fi
sudo "$certbot" certonly --webroot -w /usr/share/nginx/html --cert-name rs-pvp-training -d "$host" --keep-until-expiring
install -m 0600 "$src"/{resources.py,tuning.py,server.py,index.html,captures.py,captures.html} "$app/"
printf '%s\n' "$host" >"$config/hostname"
cat > "$units/rs-pvp-portal.service" <<'EOF'
[Unit]
Description=RS PvP training portal

[Service]
ExecStart=/usr/bin/python3.12 -I -B %h/.local/share/rs-pvp/portal/server.py serve
Restart=on-failure
RestartSec=5
UMask=0077
NoNewPrivileges=true

[Install]
WantedBy=default.target
EOF
cat > "$units/rs-pvp-job@.service" <<'EOF'
[Unit]
Description=RS PvP training job %i

[Service]
ExecStart=/usr/bin/python3.12 -I -B %h/.local/share/rs-pvp/portal/server.py job %i
UMask=0077
NoNewPrivileges=true
EOF
install_watch_timer
systemctl --user enable rs-pvp-portal.service
systemctl --user restart rs-pvp-portal.service
portal_ready || die "Check journalctl --user -u rs-pvp-portal"
cat >> "$scratch/site" <<EOF
limit_req_zone \$binary_remote_addr zone=rs_pvp_requests:1m rate=3r/s;
server {
    listen 443 ssl;
    server_name $host;
    ssl_certificate /etc/letsencrypt/live/rs-pvp-training/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/rs-pvp-training/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    if (\$host != "$host") { return 421; }
    add_header Strict-Transport-Security "max-age=2592000" always;
    location / {
        limit_req zone=rs_pvp_requests burst=12 nodelay;
        limit_req_status 429;
        client_max_body_size 2k;
        proxy_pass http://127.0.0.1:8765;
        proxy_set_header Host $host;
        proxy_set_header Authorization "";
        proxy_set_header X-Forwarded-Proto https;
        proxy_read_timeout 30s;
    }
}
EOF
apply_site
for attempt in {1..10}; do
    check_private --resolve "$host:443:127.0.0.1" "https://$host/api/progress" && break
    sleep 1
done
check_private --resolve "$host:443:127.0.0.1" "https://$host/api/progress" || die "HTTPS authorization check failed."
cat > "$scratch/renew.service" <<EOF
[Unit]
Description=Renew RS PvP training HTTPS certificate

[Service]
Type=oneshot
ExecStart=$certbot renew --quiet --cert-name rs-pvp-training --deploy-hook "/usr/bin/systemctl reload nginx"
EOF
cat > "$scratch/renew.timer" <<'EOF'
[Unit]
Description=Check RS PvP certificate twice daily

[Timer]
OnCalendar=*-*-* 00,12:00:00
RandomizedDelaySec=1h
Persistent=true

[Install]
WantedBy=timers.target
EOF
for ext in service timer; do
    sudo install -m 0644 "$scratch/renew.$ext" "/etc/systemd/system/rs-pvp-renew.$ext"
done
sudo systemctl daemon-reload
sudo systemctl enable --now rs-pvp-renew.timer
echo "Portal ready at https://$host/"

