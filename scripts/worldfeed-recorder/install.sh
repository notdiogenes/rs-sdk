#!/usr/bin/env bash
set -euo pipefail

# Install only this standalone spectator service; no Fleet Desk restart.
src="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
prefix=/opt/goondelf-recorder
unit=goondelf-recorder.service
python="${PYTHON_BIN:-python3}"
if [[ ${EUID} -ne 0 ]]; then
    exec sudo env "PYTHON_BIN=$python" bash "$0" "$@"
fi
if [[ $# -ne 0 ]]; then
    echo "Usage: bash install.sh (optional PYTHON_BIN=python3.11)" >&2
    exit 2
fi
command -v systemctl >/dev/null || { echo "systemd is required" >&2; exit 1; }
"$python" -c 'import sys; assert sys.version_info >= (3,10), "Python 3.10+ required"'
install -d -m 0755 "$prefix"
# Stage dependencies first; avoid interrupting a running service if pip fails.
stage="$(mktemp -d "$prefix/.install.XXXXXX")"
trap 'rm -rf -- "$stage"' EXIT
"$python" -m venv "$stage/venv"
"$stage/venv/bin/python" -m pip install --disable-pip-version-check -r "$src/requirements.txt"
install -m 0644 "$src/recorder.py" "$stage/recorder.py"
"$stage/venv/bin/python" "$stage/recorder.py" --help >/dev/null

# Keep the venv at its original path (venv scripts may embed absolute paths).
release="$stage"
chmod 0755 "$release"
trap - EXIT
old_release="$(readlink "$prefix/current" || true)"
ln -s "$release" "$prefix/current.next.$$"
mv -Tf "$prefix/current.next.$$" "$prefix/current"
install -m 0644 "$src/$unit" "/etc/systemd/system/$unit"
systemctl daemon-reload
systemctl enable "$unit"
systemctl restart "$unit"
if ! systemctl is-active --quiet "$unit"; then
    echo "Service did not become active; inspect journalctl -u $unit" >&2
    exit 1
fi
# Remove only a previous installer-created release after the new process starts.
if [[ "$old_release" == "$prefix"/.install.* && "$old_release" != "$release" ]]; then
    rm -rf -- "$old_release"
fi
systemctl --no-pager status "$unit"
echo "Captures: sudo ls -lh /var/lib/goondelf-recorder/"
echo "Logs:     sudo journalctl -u $unit -f"
