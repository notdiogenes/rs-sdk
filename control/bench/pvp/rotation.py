"""Alternate complete cycles under the launcher's shared trainer lock."""

import json
from pathlib import Path
import signal
import subprocess
import sys

ROOT = Path("runs")
HERE = Path(__file__).resolve().parent
STOP = ROOT / "rotation.stop"
STATE = ROOT / "rotation.json"


def load(path, default):
    return json.loads(path.read_bytes()) if path.exists() else default


def save(data):
    tmp = STATE.with_suffix(".tmp")
    tmp.write_text(json.dumps(data) + "\n")
    tmp.replace(STATE)


def progress(task):
    folder = "autonomous" if task == "weapons" else "pursuit"
    return load(ROOT / folder / "state.json", {"next": 0})["next"]


def command(task):
    base = [sys.executable, "-I", "-B"]
    if task == "weapons":
        return base + [
            str(HERE / "rs-pvp-near-misses.py"),
            "run",
            "--auto",
            "--cycles",
            "1",
        ]
    if task != "pursuit":
        raise ValueError("Invalid rotation mode")
    # Each pursuit worker uses two field processes.
    profile = load(Path.cwd().parents[3] / "tuning.json", {})
    config = profile["winner"]["config"]
    slots = config[0] * config[1] if config else profile["reference_workers"]
    workers = max(1, min(3, slots // 2))
    return base + [
        str(HERE / "rs-pvp-pursuit.py"),
        "run",
        "--workers",
        str(workers),
        "--cycles",
        "1",
    ]


def launch(task):
    # Keep fd 8 locked even if the coordinator exits before its child.
    with subprocess.Popen(command(task), pass_fds=(8,)) as proc:
        while True:
            try:
                return proc.wait(timeout=2)
            except subprocess.TimeoutExpired:
                if STOP.exists():
                    # Child handlers drain active batches before exit.
                    folder = ROOT / ("autonomous" if task == "weapons" else "pursuit")
                    if folder.is_dir():
                        (folder / "STOP").touch()


def rotate():
    ROOT.mkdir(exist_ok=True)
    STOP.unlink(missing_ok=True)
    state = load(STATE, {"task": "weapons", "cycle": progress("weapons")})
    while not STOP.exists():
        task = state["task"]
        if task not in ("weapons", "pursuit"):
            raise ValueError("Unknown task")
        current = progress(task)
        if current < state["cycle"]:
            raise ValueError("Missing rotation checkpoint")
        if current > state["cycle"]:
            task = "pursuit" if task == "weapons" else "weapons"
            state = dict(task=task, cycle=progress(task))
        state["phase"] = "running"
        save(state)
        try:
            code = launch(task)
            if code:
                raise RuntimeError(f"{task} exited with status {code}")
            if not STOP.exists() and progress(task) == state["cycle"]:
                # Also respect a direct stop sent to just the current child.
                STOP.touch()
        except Exception as error:
            save(dict(state, phase="failed", error=str(error)[:240]))
            raise
    save(dict(state, phase="paused"))


if __name__ == "__main__":
    for sig in (signal.SIGINT, signal.SIGTERM):
        signal.signal(sig, lambda *_: STOP.touch())
    rotate()
