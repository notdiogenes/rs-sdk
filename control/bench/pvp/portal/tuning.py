"""Read-only diagnostics for rs-pvp tune, including pre-panel jobs."""

import gzip
import json
import math
import os
from pathlib import Path
import re
import stat
import subprocess
import tempfile
import time
import zlib

FIGHTS = 1728
UNIT = "rs-pvp-job@tune.service"


def journal():
    # Only the training user's tune job. Never return free-form log text.
    try:
        output = subprocess.run(
            [
                "journalctl",
                "--user",
                "-u",
                UNIT,
                "-n",
                "512",
                "--no-pager",
                "-o",
                "json",
                "--output-fields=MESSAGE",
            ],
            timeout=2,
            capture_output=True,
            check=True,
        ).stdout
        for line in output.splitlines():
            row = json.loads(line)
            if isinstance(row.get("MESSAGE"), str):
                yield int(row["__REALTIME_TIMESTAMP"]) / 1e6, row["MESSAGE"]
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError):
        return


def config(value):
    return (
        isinstance(value, (tuple, list))
        and len(value) == 3
        and all(type(n) is int for n in value)
        and 1 <= value[0] <= 64
        and value[1] in (1, 2)
        and value[2] in (1, 2, 4, 8, 16)
    )


def trial(row):
    if not isinstance(row, dict) or row.get("fights") not in (FIGHTS, 2304):
        return None
    if "config" not in row or (row["config"] is not None and not config(row["config"])):
        return None
    if not all(
        isinstance(row.get(k), (int, float)) and math.isfinite(row[k]) and row[k] > 0
        for k in ("seconds", "fps")
    ):
        return None
    if not re.fullmatch("[0-9a-f]{64}", str(row.get("digest"))):
        return None
    result = {k: row[k] for k in ("config", "seconds", "fps", "fights", "digest")}
    if row.get("rounds") == 2:
        if not all(
            type(row.get(k)) in (float, int) and math.isfinite(row[k]) and row[k] > 0
            for k in ("ticks", "warmup")
        ):
            return None
        result.update(rounds=2, warmup=row["warmup"], tps=row["ticks"] / row["seconds"])
    return result


def parse(lines):
    state = {}
    for stamp, line in lines:
        if line.startswith("Insufficient available RAM for two simulator jobs."):
            state = dict(
                start=stamp,
                last=stamp,
                error="Insufficient available RAM for two simulator jobs.",
                rows=[],
            )
        if re.fullmatch(r"(?:Warm )?Wilderness trials [1-9][0-9]?", line):
            state = dict(
                start=stamp,
                last=stamp,
                number=0,
                rows=[],
                error=None,
                total=int(line.split()[-1]),
                workload="wilderness",
                warm=line.startswith("Warm "),
            )
        if line == "Benchmark original":
            state = dict(
                start=stamp, last=stamp, current=None, rows=[], number=1, error=None
            )
        if not state or "number" not in state:
            continue
        match = re.fullmatch(
            r"Benchmark \(([1-9]|[1-5][0-9]|6[0-4]), ([12]), (1|2|4|8|16)\)", line
        )
        if match:
            state.update(
                current=list(map(int, match.groups())),
                number=state["number"] + 1,
                last=stamp,
            )
        elif line.startswith('{"config":'):
            try:
                result = trial(json.loads(line))
            except (ValueError, TypeError, KeyError):
                continue
            if (
                result
                and len(state["rows"]) + 1 == state["number"]
                and result["config"] == state["current"]
            ):
                state["rows"].append(result)
                state["last"] = stamp
        elif "Combat replay mismatch" in line and line.startswith("ValueError:"):
            state.update(
                error="Combat parity failed. The tuner rejected this configuration.",
                last=stamp,
            )
        elif line.startswith("ValueError: Incomplete calibration:"):
            state.update(
                error="Incomplete benchmark. The fight count fell short of 1,728.",
                last=stamp,
            )
        elif line.startswith(
            (
                "RuntimeError:",
                "ValueError:",
                "MemoryError:",
                "OSError:",
                "BrokenProcessPool:",
                "KeyboardInterrupt",
                "Insufficient available RAM",
            )
        ):
            state.update(
                error=(
                    "Out of memory."
                    if line.startswith("MemoryError:")
                    else (
                        "Tuning interrupted."
                        if line.startswith("KeyboardInterrupt")
                        else "Benchmark stopped. Check the tuning log."
                    )
                ),
                last=stamp,
            )
    return state


def owned(path, directory=False):
    meta = path.lstat()
    expected = stat.S_ISDIR if directory else stat.S_ISREG
    if meta.st_uid != os.getuid() or not expected(meta.st_mode):
        raise ValueError("Unrecognized file")
    return meta


def live_folder(start):
    # Only inspect private, same-user tuner manifests in the temporary directory.
    for folder in Path(tempfile.gettempdir()).glob("tmp????????"):
        try:
            meta = owned(folder, True)
            if meta.st_mode & 0o077 or meta.st_mtime < start - 1:
                continue
            if (folder / "round-01").is_dir():
                folder = folder / "round-01"
                owned(folder, True)
            path = folder / "inputs.json"
            meta = owned(path)
            if meta.st_size > 4096 or meta.st_mtime < start - 1:
                continue
            spec = json.loads(path.read_bytes())
            if (
                len(spec["actors"]) == 11
                and len(spec["blocks"]) == 8
                and spec["blocks"][0][2:] == [4098000000, 8]
            ):
                return folder, meta.st_mtime
            if (
                len(spec["actors"]) == 9
                and len(spec["blocks"]) == 6
                and spec["blocks"][0][2:] == [4098000000, 16]
            ):
                return folder, meta.st_mtime
        except (OSError, ValueError, KeyError, TypeError, IndexError):
            continue
    return None, None


def completed(folder):
    # Only count one level. Staged workers retain fragments after publishing
    # their merged blocks in the parent. Stock publishes directly in the parent.
    total = last = 0
    for parent in [folder, *folder.glob("tmp????????")]:
        try:
            owned(parent, True)
        except (OSError, ValueError):
            continue
        count = 0
        for path in parent.glob("*.json.gz"):
            if not re.fullmatch(
                r"(arena|duel|wilderness)-40980\d{5}\.json\.gz", path.name
            ):
                continue
            try:
                meta = owned(path)
                if meta.st_size > 2**20:
                    continue
                with gzip.open(path) as f:
                    rows = json.loads(f.read(4 * 2**20))
                if isinstance(rows, list) and len(rows) in (72, 144, 288):
                    count += len(rows)
                    last = max(last, meta.st_mtime)
            except (OSError, ValueError, EOFError, zlib.error, RecursionError):
                continue
        total = max(total, count)
    return total, last


def timed_progress(folder, start):
    # The first timed round remains available while the second is playing.
    fights, updated = completed(folder)
    other = folder.parent / "round-02"
    try:
        owned(other, True)
        marker = other / "inputs.json"
        meta = owned(marker)
        if meta.st_size <= 4096 and meta.st_mtime >= start:
            spec = json.loads(marker.read_bytes())
            if len(spec["blocks"]) == 8 and spec["blocks"][0][2:] == [4098000064, 8]:
                more, stamp = completed(other)
                fights += more
                updated = max(updated, stamp, meta.st_mtime)
    except (OSError, ValueError, KeyError, TypeError, IndexError):
        pass
    return fights, updated


def tune_start():
    # Oldest matching process is the parent, not a forked simulation worker.
    starts = []
    now = time.time()
    uptime = float(Path("/proc/uptime").read_text().split()[0])
    for proc in Path("/proc").glob("[0-9]*"):
        try:
            if proc.stat().st_uid != os.getuid():
                continue
            args = (proc / "cmdline").read_bytes().split(b"\0")
            if b"tune" in args and any(
                x.endswith((b"rs-pvp-speed.py", b"run_wilderness.py")) for x in args
            ):
                ticks = int((proc / "stat").read_text().rsplit(")", 1)[1].split()[19])
                starts.append(now - uptime + ticks / os.sysconf("SC_CLK_TCK"))
        except (OSError, IndexError, ValueError):
            continue
    return min(starts, default=now)


def events(current, start):
    log = current / "tuning.log"
    if log.exists():
        with log.open("rb") as f:
            header = f.readline(80).split()
            if (
                len(header) == 2
                and header[0] == b"Started"
                and re.fullmatch(rb"[0-9]{1,12}(?:[.][0-9]+)?", header[1])
            ):
                stamp = float(header[1])
                if stamp >= start - 1:
                    state = parse(
                        (stamp, line)
                        for line in f.read(512 * 1024)
                        .decode(errors="replace")
                        .splitlines()
                    )
                    if state:
                        if (
                            state["error"]
                            or state["rows"]
                            or state.get("number", 0) > 1
                        ):
                            state["last"] = log.stat().st_mtime
                        return state
    return parse((t, line) for t, line in journal() if t >= start - 0.1)


def diagnostics(current, active, profile, selected=0):
    now = time.time()
    saved = (current / "tuning.json").stat().st_mtime if profile else 0
    start = tune_start() if active else max(saved, selected)
    state = events(current, start)
    if not active and saved and state.get("start", 0) <= saved:
        rows = [trial(x) for x in profile.get("trials", [])]
        if not rows or not all(rows):
            return None
        return dict(
            status="complete",
            rows=rows,
            number=len(rows),
            total=len(rows),
            reference=profile.get("reference_workers"),
            workload=profile.get("workload"),
            elapsed=sum(x["seconds"] + x.get("warmup", 0) for x in rows),
            warm=profile.get("warm_rounds") == 2,
            last=saved,
            now=now,
        )
    if not active and not state:
        return None

    rows = state.get("rows", [])
    if not active:
        state["error"] = (
            state.get("error") or "Tuning stopped before saving a new profile."
        )
    folder, ts = live_folder(start) if active else (None, None)
    warm = state.get("warm", False)
    if folder and warm:
        fights, updated = timed_progress(folder, start)
    else:
        fights, updated = completed(folder) if folder else (None, 0)
    last = max(state.get("last", start), ts or 0, updated)
    age = max(0, now - ts) if ts else None
    elapsed = max(0, (now if active else last) - state.get("start", start))
    fps = fights / age if fights and age and age > 0 else None
    eta = None
    target = 2304 if state.get("workload") else FIGHTS
    total = state.get("total", 9)
    if active and state and not state.get("error"):
        seconds = sum(r["seconds"] + r.get("warmup", 0) for r in rows)
        if seconds or fps:
            pace = seconds / len(rows) if seconds else target / fps
            remain = max(0, total - len(rows))
            eta = pace * remain
            if remain and age and len(rows) < state["number"]:
                eta = (
                    pace * (remain - 1) + (target - fights) / fps
                    if fps
                    else pace * remain
                )
    return dict(
        status="running" if active else "failed",
        rows=rows,
        number=state.get("number"),
        total=total,
        workload=state.get("workload"),
        current=state.get("current"),
        warm=warm,
        last=last,
        now=now,
        elapsed=elapsed,
        trialElapsed=age,
        fights=fights,
        fps=fps,
        eta=eta,
        error=state.get("error"),
    )
