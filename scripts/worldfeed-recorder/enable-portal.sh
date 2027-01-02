#!/usr/bin/env bash
# Run as the OCI training account (opc), not sudo bash. Only sudo the mount/ACL setup.
set -euo pipefail
die() { echo "$*" >&2; exit 1; }
[[ $EUID != 0 ]] || die "Run as the training account, without sudo."
[[ $# == 0 ]] || die "Usage: bash enable-portal.sh"
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
account="$(id -un)"
uid="$(id -u)"
config="$HOME/.config/rs-pvp-portal"
[[ -s "$config/hostname" && -s "$config/credential" ]] || die "Training portal is not installed for $account."
systemctl --user is-active --quiet rs-pvp-portal.service || die "Training portal must be running."
sudo -v
sudo systemctl is-active --quiet goondelf-recorder.service || die "Start the Goondelf recorder first."
source="$(sudo readlink -e /var/lib/goondelf-recorder)"
[[ "$source" == /var/lib/goondelf-recorder || "$source" == /var/lib/private/goondelf-recorder ]] ||
    die "Unexpected recorder data location: $source"
sudo test -d "$source" || die "No capture directory."
if ! command -v setfacl >/dev/null; then
    sudo dnf install -y acl
fi
parent=/var/lib/rs-pvp-worldfeed
[[ ! -L "$parent" ]] || die "Capture mount parent must not be a symlink."
sudo install -d -m 0700 -o root -g root "$parent"
sudo setfacl -m "u:$uid:rx" "$parent"
target="$parent/captures"
unit="$(systemd-escape --path --suffix=mount "$target")"
# ACLs on ONLY the recorder directory and matching raw files; no changes to
# /var/lib/private, global group membership, source owner or recorder service.
sudo setfacl -m "u:$uid:rx,d:u::rwx,d:g::---,d:o::---,d:u:$uid:rx,d:m::rx" "$source"
sudo find "$source" -maxdepth 1 -type f -name 'stream-*.jsonl' -exec setfacl -m "u:$uid:r" -- {} +
if [[ -L "$target" ]]; then die "Capture mountpoint must not be a symlink."; fi
if ! mountpoint -q "$target"; then
    sudo install -d -m 0755 -o root -g root "$target"
    [[ -z "$(sudo ls -A "$target")" ]] || die "Mountpoint is not empty."
fi
tmp="$(mktemp)"
trap 'rm -f -- "$tmp"' EXIT
cat > "$tmp" <<EOF
# Managed by RS SDK worldfeed-recorder/enable-portal.sh
[Unit]
Description=Read-only Goondelf capture view for the training portal

[Mount]
What=$source
Where=$target
Type=none
Options=bind,ro

[Install]
WantedBy=multi-user.target
EOF
if sudo test -e "/etc/systemd/system/$unit"; then
    sudo grep -qx '# Managed by RS SDK worldfeed-recorder/enable-portal.sh' "/etc/systemd/system/$unit" ||
        die "Refusing to replace unmanaged mount unit."
fi
sudo install -m 0644 "$tmp" "/etc/systemd/system/$unit"
sudo systemctl daemon-reload
sudo systemctl enable --now "$unit"
[[ "$(sudo stat -c '%d:%i' "$source")" == "$(sudo stat -c '%d:%i' "$target")" ]] ||
    die "Bind mount does not resolve to the recorder directory."
findmnt -n -M "$target" -o VFS-OPTIONS | grep -Eq '(^|,)ro(,|$)' ||
    die "Capture mount is not read-only."
[[ -r "$target" && -x "$target" ]] || die "Portal account cannot traverse the mounted directory."
# Check that all existing recorder files are readable as the unprivileged
# portal account. Default ACLs cover new hourly segments.
shopt -s nullglob
files=("$target"/stream-*.jsonl)
for file in "${files[@]}"; do
    [[ -f "$file" && ! -L "$file" && -r "$file" ]] || die "Unreadable capture: $file"
done
bash "$root/control/install-pvp-portal.sh" update
host="$(cat "$config/hostname")"
for route in /captures /api/captures; do
    code="$(curl -s --noproxy '*' --max-time 5 -o /dev/null -w '%{http_code}' -H "Host: $host" "http://127.0.0.1:8765$route")"
    [[ "$code" == 401 ]] || die "Capture authentication check failed: $route returned $code."
done
echo "Authenticated capture browser: https://$host/captures"
echo "Mounted read-only; recorder and training jobs were not restarted."
