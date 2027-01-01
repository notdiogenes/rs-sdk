"""Entry points inherited by an already-running protocol 1–3 rotation."""

import os
from pathlib import Path
import sys

# A running coordinator calls one of the two old paths after its child drains.
# Keep its inherited trainer lock, tuning and stop marker. Never start a sibling.
if sys.argv[1:2] == ["run"]:
    command = ["wilderness.py", "run"]
elif sys.argv[1:] in (["status"], ["stop"]):
    command = ["pursuit_entry.py", *sys.argv[1:]]
else:
    raise SystemExit("Use rs-pvp run")
os.execv(
    sys.executable,
    [
        sys.executable,
        "-I",
        "-B",
        str(Path(__file__).with_name(command[0])),
        *command[1:],
    ],
)
