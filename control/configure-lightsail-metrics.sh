#!/usr/bin/env bash
set -euo pipefail
owner=$(systemctl show rs-sdk-fleet-supervisor.service --property=User --value)
if [[ -z "$owner" || "$owner" != "$(id -un)" || "$EUID" == 0 ]]; then
    echo 'Run as the Fleet Desk supervisor service user.' >&2
    exit 1
fi
state="$HOME/.config/rs-sdk-public-status"
if [[ ! -d "$state" ]]; then
    echo 'Fleet Desk state directory was not found.' >&2
    exit 1
fi
umask 077
python3 - "$state" <<'PY'
import getpass
import json
import os
import pathlib
import re
import sys
import tempfile

state = pathlib.Path(sys.argv[1])
access = getpass.getpass("Read-only IAM access key ID: ")
secret = getpass.getpass("Secret access key: ")
if not re.fullmatch(r"AKIA[A-Z0-9]{16}", access) or not re.fullmatch(r"[A-Za-z0-9/+=]{40}", secret):
    raise SystemExit("Invalid AWS access key format. No configuration changed.")
destination = state / "lightsail-metrics-credentials.json"
if destination.exists() or destination.is_symlink():
    raise SystemExit("Credential file already exists. Manage key rotation explicitly.")
fd, temp = tempfile.mkstemp(prefix=".lightsail-metrics-", dir=state)
try:
    with os.fdopen(fd, "w") as file:
        json.dump({"accessKeyId": access, "secretAccessKey": secret}, file)
        file.flush()
        os.fsync(file.fileno())
    os.link(temp, destination)
finally:
    os.unlink(temp)
print("Lightsail credential saved with owner-only permissions. Monitor will pick it up automatically.")
PY
