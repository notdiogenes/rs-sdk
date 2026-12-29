"""Measure a packaged Arena session on Linux, excluding the local test browser."""

import json
import threading
import time
from contextlib import contextmanager
from pathlib import Path
from statistics import median

import psutil


def memory(process):
    fields = {}
    for line in Path(f"/proc/{process.pid}/smaps_rollup").read_text().splitlines():
        if line.startswith(("Pss:", "Pss_Anon:", "Rss:")):
            fields[line.split(":")[0]] = int(line.split()[1])
    return fields


def monitor(root, out, done):
    start = time.monotonic()
    with out.open("w") as log:
        while not done.is_set():
            row = {"ms": round((time.monotonic() - start) * 1000)}
            try:
                row["web"] = memory(root)
                for p in root.children(recursive=True):
                    cmd = " ".join(p.cmdline())
                    role = next(
                        (
                            role
                            for part, role in [
                                ("arena-bot.js", "lite"),
                                ("manual.js", "engine"),
                                ("seed.js", "seed"),
                                ("arena.py", "launcher"),
                                ("fleet_launch.py", "launcher"),
                            ]
                            if part in cmd
                        ),
                        "other",
                    )
                    used = memory(p)
                    bucket = row.setdefault(role, {})
                    for k, v in used.items():
                        bucket[k] = bucket.get(k, 0) + v
            except (OSError, psutil.Error):
                pass
            print(json.dumps(row), file=log, flush=True)
            done.wait(0.12)


def summarize(log):
    rows = [json.loads(line) for line in log.read_text().splitlines()]
    first = next((i for i, row in enumerate(rows) if len(row) > 2), 0)
    idle = [r["web"] for r in rows[:first] if "web" in r]
    live = [r for r in rows[first:] if "web" in r and "launcher" in r]
    if not idle or not live:
        raise RuntimeError("Missing dashboard baseline or child samples")
    print("Samples", len(live), "including launch and recovery")
    for metric in ("Pss_Anon", "Pss", "Rss"):
        base = median(r[metric] for r in idle)

        def added(row, metric=metric, base=base):
            return (sum(v[metric] for k, v in row.items() if k != "ms") - base) / 1024

        peak = max(live, key=added)
        running = [added(row) for row in live if "engine" in row]
        print(
            metric,
            "MiB over idle dashboard",
            {
                "idle": round(base / 1024, 1),
                "median_with_engine": round(median(running), 1) if running else None,
                "peak": round(added(peak), 1),
                "at_ms": peak["ms"],
                "peak_breakdown": {
                    k: round((v[metric] - (base if k == "web" else 0)) / 1024, 1)
                    for k, v in peak.items()
                    if k != "ms"
                },
            },
        )


@contextmanager
def sample(pid, log):
    done = threading.Event()
    thread = threading.Thread(target=monitor, args=(psutil.Process(pid), log, done))
    thread.start()
    try:
        yield
    finally:
        done.set()
        thread.join()
    summarize(log)
