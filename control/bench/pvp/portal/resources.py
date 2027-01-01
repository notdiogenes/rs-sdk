"""One-second, read-only host and simulator accounting for the training user."""

from collections import deque
from pathlib import Path
import json
import os
import threading
import time
import gzip

recent = deque(maxlen=60)
lock = threading.Lock()


def counters():
    with open("/proc/stat") as f:
        cpu = [
            list(map(int, line.split()[1:9])) for line in f if line.startswith("cpu")
        ]
    return cpu


def service_root():
    for line in Path("/proc/self/cgroup").read_text().splitlines():
        if line.startswith("0::"):
            return (Path("/sys/fs/cgroup") / line[3:].lstrip("/")).parent
    return None


def job(root):
    if root:
        for path in root.glob("*/rs-pvp-job@*.service"):
            if path.name.endswith(("@watch.service", "@update.service")):
                continue
            try:
                stats = dict(
                    line.split()
                    for line in (path / "cpu.stat").read_text().splitlines()
                )
                workers = {}
                for pid in (path / "cgroup.procs").read_text().split():
                    try:
                        fields = Path("/proc", pid, "stat").read_text().split()
                        if fields[1] == "(bun)":
                            workers[pid] = int(fields[13]) + int(fields[14])
                    except (IndexError, OSError, ValueError):
                        continue
                return (
                    path.stat().st_ino,
                    int(stats["usage_usec"]),
                    workers,
                    int((path / "memory.current").read_text()),
                    int(stats.get("throttled_usec", 0)),
                    path.name.endswith("@tune.service"),
                )
            except (KeyError, OSError, ValueError):
                continue
    return None


def sample(prev, now):
    t, cpu, task = now
    elapsed = t - prev[0]
    if elapsed <= 0 or len(cpu) != len(prev[1]):
        return None
    loads = []
    for a, b in zip(cpu, prev[1]):
        d = [x - y for x, y in zip(a, b)]
        total = max(1, sum(d))
        loads.append(round(100 * sum(d[:3] + d[5:7]) / total, 2))
        if len(loads) == 1:
            wait, steal = (round(100 * d[i] / total, 3) for i in (4, 7))
    row = dict(
        time=int(time.time()),
        host_pct=loads[0],
        cpu_pct=loads[1:],
        iowait_pct=wait,
        steal_pct=steal,
    )
    old = prev[2]
    if task and old and task[0] == old[0] and task[1] >= old[1]:
        scale = elapsed * os.sysconf("SC_CLK_TCK")
        busy = [
            round(100 * (v - old[2][p]) / scale, 1)
            for p, v in task[2].items()
            if p in old[2]
        ]
        row.update(
            job_cpus=round((task[1] - old[1]) / 1e6 / elapsed, 3),
            job_gib=round(task[3] / 2**30, 2),
            bun_pct=busy,
            throttled_ms=round((task[4] - old[4]) / 1000, 2),
        )
    return row


def collect(data, runs):
    root = service_root()
    previous = None
    buf = []
    directory = data / "resource-samples"
    while True:
        start = time.monotonic()
        try:
            now = (start, counters(), job(root))
            row = sample(previous, now) if previous else None
            previous = now
            if row:
                try:
                    state = json.loads((runs / "wilderness/status.json").read_text())
                    row.update(
                        {
                            k: state[k]
                            for k in ("phase", "cycle", "generation")
                            if k in state
                        }
                    )
                except (OSError, ValueError):
                    pass
                if now[2] and now[2][-1]:
                    row["phase"] = "tuning"
                elif not now[2]:
                    row["phase"] = "unattributed"
                with lock:
                    recent.append(row)
                buf.append(row)
                if len(buf) >= 60:
                    batch, buf = buf, []
                    directory.mkdir(mode=0o700, exist_ok=True)
                    path = directory / f"{row['time']}.gz"
                    tmp = path.with_suffix(".tmp")
                    tmp.write_bytes(
                        gzip.compress(json.dumps(batch).encode(), compresslevel=1)
                    )
                    tmp.replace(path)
                    for path in directory.glob("*.gz"):
                        if (
                            path.stem.isdecimal()
                            and int(path.stem) < time.time() - 86400
                        ):
                            path.unlink(missing_ok=True)
        except (OSError, ValueError, IndexError, KeyError):
            previous = None
        time.sleep(max(0.1, 1 - (time.monotonic() - start)))


def start(data, runs):
    threading.Thread(target=collect, args=(data, runs), daemon=True).start()


def summary(data):
    with lock:
        rows = [r for r in recent if time.time() - r["time"] <= 60]
    if not rows:
        return None

    def avg(key):
        values = [r[key] for r in rows if key in r]
        return round(sum(values) / len(values), 2) if values else None

    return dict(
        seconds=len(rows),
        host=avg("host_pct"),
        cpus=avg("job_cpus"),
        memory=avg("job_gib"),
        steal=avg("steal_pct"),
        wait=avg("iowait_pct"),
        busy=sum(v >= 50 for v in rows[-1].get("bun_pct", [])),
        threads=len(rows[-1]["cpu_pct"]),
    )


def history(data):
    cutoff = time.time() - 86400
    values = {}
    for path in (data / "resource-samples").glob("*.gz"):
        if not path.stem.isdecimal() or int(path.stem) < cutoff:
            continue
        try:
            for row in json.loads(gzip.decompress(path.read_bytes())):
                if row["time"] >= cutoff:
                    values[row["time"]] = row
        except (OSError, EOFError, ValueError):
            continue
    with lock:
        values.update({row["time"]: row for row in recent})
    return [values[t] for t in sorted(values)]
