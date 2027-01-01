"""Host limits for the Wilderness scheduler and its portal."""

import math
import os
from pathlib import Path


def bounds(*, signed=False):
    cpus = len(os.sched_getaffinity(0))
    free = (
        int(Path("/proc/meminfo").read_text().split("MemAvailable:")[1].split()[0])
        * 1024
    )
    root = Path("/sys/fs/cgroup")
    for line in Path("/proc/self/cgroup").read_text().splitlines():
        if not line.startswith("0::"):
            continue
        group = root / line[3:].lstrip("/")
        while group.is_relative_to(root):
            try:
                quota, period = (group / "cpu.max").read_text().split()
                if quota != "max":
                    cpus = min(cpus, math.ceil(int(quota) / int(period)))
            except OSError:
                pass
            try:
                limit = (group / "memory.max").read_text().strip()
                if limit != "max":
                    free = min(
                        free, int(limit) - int((group / "memory.current").read_text())
                    )
            except OSError:
                pass
            group = group.parent
    # At most 64 independent openings. Reserve 2 GiB and budget 2 GiB per engine.
    slots = free // (2 << 30) - 1
    return dict(cpus=cpus, memory_slots=slots if signed else max(0, slots))


def capacity():
    limits = bounds()
    return min(64, limits["cpus"], limits["memory_slots"])
