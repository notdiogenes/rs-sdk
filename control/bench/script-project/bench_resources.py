"""Wall-clock diagnostics for one local fixture. Sampling never decides its outcome."""
import json
import os
from pathlib import Path
from threading import Event, Thread
import time

INTERVAL = 1.0


def host_cpu(before, after):
    # Match dashboard-monitor.ts. Linux already includes guest counters in user/nice.
    if before is None or after is None:
        return {}
    delta = [b - a for a, b in zip(before, after)]
    total = sum(delta)
    if len(delta) != 8 or min(delta) < 0 or total == 0:
        return {}
    return dict(busyPct=round(100 * sum(delta[i] for i in (0, 1, 2, 5, 6)) / total, 2),
                stealPct=round(100 * delta[7] / total, 2),
                ioWaitPct=round(100 * delta[4] / total, 2))


def host_memory(text):
    keys = {"MemTotal": "totalBytes", "MemAvailable": "availableBytes",
            "SwapTotal": "swapTotalBytes", "SwapFree": "swapFreeBytes"}
    values = {}
    for line in text.splitlines():
        key, _, raw = line.partition(":")
        parts = raw.split()
        if key in keys and len(parts) == 2 and parts[1] == 'kB' and parts[0].isdigit():
            values[keys[key]] = int(parts[0]) * 1024
    return values


def read(path):
    try:
        return path.read_text(encoding="ascii", errors="replace")
    except OSError:
        return ""


def pressure(text, kind):
    """Return the Linux PSI 10-second average, when the kernel exports it."""
    for line in text.splitlines():
        if line.startswith(kind + " avg10="):
            try:
                value = float(line.split()[1].split("=")[1])
                if 0 <= value <= 100:
                    return value
            except ValueError:
                pass
    return None


def process_stat(text):
    # The command name can include whitespace and closing parentheses.
    fields = text.rpartition(") ")[2].split()
    if len(fields) < 22 or fields[0] in ("Z", "X"):
        return None
    try:
        return int(fields[19]), int(fields[11]) + int(fields[12]), int(fields[21])
    except ValueError:
        return None


class Counters:
    def __init__(self, proc):
        self.proc = proc
        self.hz = os.sysconf("SC_CLK_TCK")
        self.page = os.sysconf("SC_PAGE_SIZE")
        self.previous = {}
        self.cpu = None

    def host(self):
        fields = read(self.proc / "stat").partition("\n")[0].split()
        before, self.cpu = self.cpu, None
        if fields[:1] == ["cpu"] and len(fields) >= 9 and all(v.isdigit() for v in fields[1:9]):
            self.cpu = list(map(int, fields[1:9]))
        host = {**host_cpu(before, self.cpu), **host_memory(read(self.proc / "meminfo"))}
        host["cpuSomeAvg10"] = pressure(read(self.proc / "pressure/cpu"), "some")
        host["memoryFullAvg10"] = pressure(read(self.proc / "pressure/memory"), "full")
        return host

    def workers(self, processes, seconds):
        previous, self.previous = self.previous, {}
        roles, incomplete = {}, set()
        for process, role in tuple(processes):
            if process.returncode is not None:
                continue
            row = process_stat(read(self.proc / str(process.pid) / "stat"))
            if not row:
                continue
            birth, cpu, pages = row
            key = (process.pid, birth)
            old = previous.get(key)
            self.previous[key] = cpu
            group = roles.setdefault(role, {"rssBytes": 0, "processes": 0})
            group["processes"] += 1
            group["rssBytes"] += pages * self.page
            if old is not None and cpu >= old and seconds > 0:
                group["cpuPct"] = group.get("cpuPct", 0) + 100 * (cpu - old) / (seconds * self.hz)
            else:
                incomplete.add(role)
        for role, group in roles.items():
            if role in incomplete:
                group.pop("cpuPct", None)
        return roles


def update_peak(peaks, key, value):
    if value is not None:
        peaks[key] = max(peaks.get(key, value), value)


class ResourceMonitor:
    def __init__(self, directory, processes, proc=Path("/proc")):
        self.path = directory / "resources.jsonl"
        self.processes = processes
        self.proc = proc
        self.phase = "setup"
        self.stop = Event()
        self.stream = self.thread = self.last = None
        self.summary = dict(status="unavailable", intervalMs=round(INTERVAL * 1000), samples=0,
                            host={}, workers={}, roles={})

    def start(self):
        try:
            if not self.proc.is_dir() or not hasattr(os, "sysconf"):
                return
            self.counters = Counters(self.proc)
            self.stream = self.path.open("x", buffering=1)
            self.summary["trace"] = self.path.name
            self.sample()
            thread = Thread(target=self.run, name="bench-resources", daemon=True)
            thread.start()
            self.thread = thread
        except (OSError, ValueError, RuntimeError) as error:
            self.summary["error"] = type(error).__name__

    def sample(self):
        now = time.monotonic()
        seconds = now - self.last if self.last is not None else 0
        self.last = now
        gap = round(seconds * 1000)
        at = time.time_ns() // 1_000_000
        host = self.counters.host()
        roles = self.counters.workers(self.processes, seconds)
        totals = {k: round(sum(row[k] for row in roles.values()), 2)
                  for k in ("rssBytes", "cpuPct") if roles and all(k in row for row in roles.values())}
        for row in roles.values():
            if "cpuPct" in row:
                row["cpuPct"] = round(row["cpuPct"], 2)
        self.stream.write(json.dumps(dict(atMs=at, gapMs=gap, phase=self.phase, host=host,
                                          workers=totals, roles=roles)) + "\n")
        summary = self.summary
        summary["samples"] += 1
        update_peak(summary, "maxGapMs", gap)
        for key in ("busyPct", "stealPct", "ioWaitPct", "cpuSomeAvg10", "memoryFullAvg10"):
            update_peak(summary["host"], "peak" + key[0].upper() + key[1:], host.get(key))
        if "availableBytes" in host:
            current = host["availableBytes"]
            summary["host"]["minAvailableBytes"] = min(summary["host"].get("minAvailableBytes", current), current)
        for name, row in roles.items():
            self.track(summary["roles"].setdefault(name, {}), row)
        self.track(summary["workers"], totals)

    @staticmethod
    def track(peak, row):
        update_peak(peak, "peakCpuPct", row.get("cpuPct"))
        update_peak(peak, "peakRssBytes", row.get("rssBytes"))

    def run(self):
        try:
            while not self.stop.wait(INTERVAL):
                self.sample()
        except (OSError, ValueError, RuntimeError) as error:
            self.summary["error"] = type(error).__name__

    def finish(self):
        self.stop.set()
        if self.thread:
            self.thread.join()
        if self.stream:
            try:
                with self.stream:
                    if "error" not in self.summary and time.monotonic() - self.last >= INTERVAL / 2:
                        self.sample()
            except (OSError, ValueError, RuntimeError) as error:
                self.summary["error"] = type(error).__name__
        host, workers = self.summary["host"], self.summary["workers"]
        if host or workers:
            complete = ("peakBusyPct" in host and "minAvailableBytes" in host and
                        "peakCpuPct" in workers and "peakRssBytes" in workers)
            self.summary["status"] = "ok" if complete and "error" not in self.summary else "partial"
        return self.summary


def campaign_resources(receipts):
    """Summarize sampled extrema across fixtures. Concurrent host observations overlap."""
    result = dict(ok=0, partial=0, unavailable=0)
    for receipt in receipts:
        row = receipt["resources"]
        result[row["status"]] += 1
        update_peak(result, "maxGapMs", row.get("maxGapMs"))
        update_peak(result, "peakHostBusyPct", row["host"].get("peakBusyPct"))
        update_peak(result, "peakFixtureCpuPct", row["workers"].get("peakCpuPct"))
        update_peak(result, "peakFixtureRssBytes", row["workers"].get("peakRssBytes"))
        available = row["host"].get("minAvailableBytes")
        if available is not None:
            result["minHostAvailableBytes"] = min(result.get("minHostAvailableBytes", available), available)
    return result
