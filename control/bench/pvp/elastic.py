"""One host-wide pool for the Wilderness queue. Linux, single-threaded dispatcher."""

import multiprocessing as mp
import os
import signal
import sys
import tempfile
import time
from functools import partial
import traceback
from collections import deque
from concurrent.futures import Future
from multiprocessing.connection import wait
from pathlib import Path
from unittest.mock import patch

sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path.cwd())]
import opponents
import architecture
import learning
import continuation
import rewards
import engagement
import monolith
import overnight
import explore
import evolution
import research as r
import study_queue as queue
from wilderness_capacity import bounds

ctx = mp.get_context("fork")
a, runner = r.a, r.runner
Scheduler = runner.Scheduler


class Inline:
    """Use the original compact practice serializer inside one assigned slot."""

    def submit(self, function, *args):
        result = Future()
        result.set_result(function(*args))
        return result


def distinct_pair(original, outfit, group, seed):
    """Retry only collisions in a different-kit fixture. Keep both seats paired."""
    own, foe = original(seed)
    if group(seed) != "different" or own != foe:
        return own, foe
    # v14 draws its kits with Random(17 * seed + offset), using 0 and 1.
    # Stay inside that fixture's 17-offset reservation. The caller still
    # checks the relationship with tide_referee.equipment before simulation.
    for offset in range(2, 17):
        foe = outfit(seed, offset)
        if own != foe:
            return own, foe
    raise ValueError(f"No distinct opponent equipment for seed {seed}")


def perform(folder, block, pool, history, size, scratch):
    if (folder.parent/"batch.json").exists():
        import browser_qualifier as browser

        pair = partial(distinct_pair, browser.study.pair, browser.outfit, browser.group)
        with patch.object(browser.study, "pair", pair):
            explore.observed(folder, block, pool, history)
        return
    if folder.name.startswith(("round-mono-", "round-night-combat-")):
        monolith.practice(folder, block, pool, history)
        return
    if history["held"] and any("arch" in p for p in pool):
        use = learning if any(p.get("arch", {}).get("learning") for p in pool) else architecture
        if folder.name.startswith(("round-reward-", "validation-reward-", "referee-reward-")):
            use = rewards
        if folder.name.startswith(("round-engage-", "validation-engage-", "referee-engage-")):
            use = engagement
        if folder.name.startswith(("validation-mono-", "referee-mono-")):
            use = monolith
        use.worker(folder, block, pool, history)
        return
    if history["held"]:
        # Fixed-policy engines never cross panel boundaries.
        r.w.sim.worker(folder, block, pool, history, None)
        return
    stage = scratch / folder.name
    stage.mkdir(exist_ok=True)
    Scheduler(size).queue(
        Inline(), folder, stage, [block], pool, history, 1, lambda: False
    )


def receipt(folder, block, pool, history, size, scratch):
    """Count actual simulator ticks once, after the entire block is published."""
    history = opponents.assign(history, block)
    perform(folder, block, pool, history, size, scratch)
    rows = a.train.read(a.destination(folder, block))
    pairs = history["direct"] if block[2] >= history["threshold"] else history["pairs"]
    if len(rows) != 2 * block[3] * len(pairs) or any(
        type(row["ticks"]) is not int or row["ticks"] < 0 for row in rows
    ):
        raise ValueError("Invalid Wilderness throughput receipt")
    return len(rows), sum(row["ticks"] for row in rows)


def engine(pipe, home):
    # Atomic practice publishing requires a scratch directory on the same mount.
    with tempfile.TemporaryDirectory(dir=home) as tmp:
        while True:
            request = pipe.recv()
            if request is None:
                return
            try:
                pipe.send((receipt(*request, Path(tmp)), None))
            except Exception:  # noqa: BLE001 - relay worker errors to the owner
                pipe.send((0, traceback.format_exc()[-1500:]))
                return


def child(target, *args):
    parent, other = ctx.Pipe()
    proc = ctx.Process(target=target, args=(other, *args))
    proc.start()
    other.close()
    return proc, parent


def study(pipe, home, source, plan, workers, size, replica=None, prepared=None):
    class Remote(Scheduler):
        def simulate(
            self,
            folder,
            blocks,
            pool,
            history,
            workers,
            design=None,
            stop=lambda: False,
        ):
            if design is not None:
                raise ValueError("Expected Wilderness simulation")
            # Verify the original manifest even when resuming a partial panel.
            try:
                runner.original(folder, blocks, pool, history, 1, stop=lambda: True)
                return
            except a.Paused:
                pass
            todo = [b for b in blocks if not a.destination(folder, b).exists()]
            if stop():
                raise a.Paused
            pipe.send(("batch", (folder, todo, pool, history, self.size)))
            answer = pipe.recv()
            if answer == "paused":
                raise a.Paused
            if answer:
                raise RuntimeError(answer)

    root = home / f"study-{plan['number']:03d}"
    try:
        with patch.object(runner, "Scheduler", Remote):
            execute = (
                opponents.run if plan["preset"].endswith(opponents.SUFFIX) else r.run
            )
            if plan["preset"] == architecture.KEY:
                execute = architecture.run
            if plan["preset"] == learning.KEY:
                execute = learning.run
            if plan["preset"] == continuation.KEY:
                execute = continuation.run
            if plan["preset"] == rewards.KEY:
                execute = rewards.run
            if plan["preset"] == engagement.KEY:
                execute = engagement.run
            if plan["preset"] in (monolith.KEY, overnight.KEY):
                execute = partial(monolith.run, replica=replica, prepared=prepared)
            if plan["preset"] in queue.FOLLOW:
                driver = evolution if plan["preset"] in queue.EVOLUTION else explore
                execute = partial(driver.run, replica=replica, prepared=prepared)
            execute(root, source, plan, workers, size, (home / "STOP").exists)
        output = root / f"seed-{replica}" if replica else root
        report = a.read(output / "review.json")
        pipe.send(("end", (report["phase"], report.get("outcome"))))
    except Exception:  # noqa: BLE001 - relay study errors to the queue
        pipe.send(("error", traceback.format_exc()[-1800:]))


def study_number(key):
    return key[0] if isinstance(key, tuple) else key


def next_plan(home, running, batch_parent=None):
    running = {study_number(k) for k in running}
    # The trainer lock has one owner. Never reserve work beyond a benchmark.
    with queue.edit(home) as items:
        exclusive = (architecture.KEY, learning.KEY, continuation.KEY, rewards.KEY, engagement.KEY, overnight.KEY, *queue.FOLLOW)
        live = {job["preset"] for job in items if job["number"] in running}
        if live.intersection(exclusive):
            return
        for task in items:
            if task["status"] == "done" or task["number"] in running:
                continue
            key = task["preset"]
            if (not running and os.environ.get("RS_PVP_HANDOFF") and batch_parent is None
                    and key != "protection"):
                return
            if batch_parent is not None and (key not in queue.FOLLOW or task.get("parentStudy") != batch_parent):
                return
            if (monolith.KEY in live or key == monolith.KEY) and running:
                if live != {monolith.KEY} or key != monolith.KEY:
                    return
            if key in ("benchmark", *exclusive) and running:
                return
            task["status"] = "running"
            return {
                **({"parentStudy": task["parentStudy"]} if key in queue.FOLLOW else {}),
                "number": task["number"],
                "generations": task["generations"],
                "openings": 64,
                "preset": key,
                "question": queue.PRESETS[key],
            }


def finish(home, number, status, outcome=None):
    with queue.edit(home) as items:
        item = next(i for i in items if i["number"] == number)
        item.update(status=status, outcome=outcome)


def target(live, limits):
    # memory_slots counts additional engines after the 2 GiB reserve.
    # Retire at batch boundaries under pressure, without counting live RAM twice.
    extra = limits["memory_slots"]
    return max(0, min(64, limits["cpus"], live + extra))


class Throughput:
    """Completed batches in this uninterrupted research session, using wall time."""

    def __init__(self, now):
        self.start = now
        self.samples = deque()
        self.ticks = self.fights = 0

    def add(self, now, fights, ticks):
        self.samples.append((now, fights, ticks))
        self.fights += fights
        self.ticks += ticks

    def rates(self, now):
        while self.samples and self.samples[0][0] <= now - 300:
            self.samples.popleft()
        seconds = min(300, now - self.start)
        return {
            "window": round(seconds, 1),
            "tps": sum(t for _, _, t in self.samples) / seconds if seconds else 0,
            "fps": sum(g for _, g, _ in self.samples) / seconds if seconds else 0,
        }


class Pace:
    """Probe adjacent limits on busy training windows, backing out regressions."""

    def __init__(self):
        self.cap = self.choice = self.best = self.base = 0
        self.since = None
        self.last = None
        self.rate = 0
        self.direction = -1

    def choose(self, now, cap, ticks, loaded):
        if self.cap != cap:
            self.__init__()
            self.cap = self.choice = self.best = cap
        if not loaded or cap < 2:
            self.since = None
            self.choice = self.best
            return cap
        if self.since is None:
            self.since, self.base = now, ticks
        elapsed = now - self.since
        if elapsed < 240:
            return self.choice
        rate = (ticks - self.base) / elapsed
        self.last = {"limit": self.choice, "tps": rate, "seconds": round(elapsed)}
        self.since, self.base = now, ticks
        if self.choice == self.best:
            self.rate = rate
            if not 1 <= self.best + self.direction <= cap:
                self.direction *= -1
            self.choice += self.direction
        elif rate > self.rate * 1.03:
            self.best, self.rate = self.choice, rate
        else:
            self.direction *= -1
            self.choice = self.best
        return self.choice


def extension_deadline(root, plan, original, now):
    """One bounded manual recovery for an already-started, failed extension."""
    if plan["preset"] != "longer" or now < original["deadline"]:
        return original["deadline"]
    recovery = root/"recovery.json"
    if recovery.exists():
        return a.read(recovery)["deadline"]
    review = root/"review.json"
    if not review.exists():
        return original["deadline"]
    previous = a.read(review)
    if (previous.get("phase") != "failed" or previous.get("window") != original
            or previous.get("plan", {}).get("number") != plan["number"]
            or not previous.get("rounds")):
        return original["deadline"]
    r.w.frozen(root/"failed-before-recovery.json", previous)
    record = dict(started=now, deadline=now+overnight.SECONDS, original=original)
    r.w.frozen(recovery, record)
    return record["deadline"]


class Dispatcher:
    def __init__(self, home, source, config):
        self.home, self.source, self.config = home, source, config
        self.stop = home / "STOP"
        self.lanes = {}
        self.slots = {}
        self.parallel = {}
        self.deadline = self.batch_parent = None
        self.last = None
        self.limit = 0
        self.failure = None
        self.refresh = self.publish = self.poll = 0
        self.meter = Throughput(time.monotonic())
        self.pace = Pace()

    def claim(self):
        # Eight independent publishable blocks per panel, plus another study
        # to fill the tail while peers finish or score.
        width = min(self.limit, (self.limit + 7) // 8 + 1)
        while len(self.lanes) < width and not self.stop.exists():
            plan = next_plan(self.home, self.lanes, self.batch_parent)
            if not plan:
                return
            n = plan["number"]
            if plan["preset"] == "benchmark":
                self.retire(0)
                (self.home / "pool.json").unlink(missing_ok=True)
                workers = min(runner.capacity(), self.config[0] * self.config[1])
                try:
                    root = self.home / f"study-{n:03d}"
                    r.run(
                        root,
                        self.source,
                        plan,
                        workers,
                        self.config[2],
                        self.stop.exists,
                    )
                    data = a.read(root / "review.json")
                    finish(
                        self.home,
                        n,
                        "done" if data["phase"] == "review" else "paused",
                        data.get("outcome"),
                    )
                except Exception:
                    finish(self.home, n, "failed")
                    raise
                self.refresh = 0
                self.pace = Pace()
                self.meter = Throughput(time.monotonic())
                continue
            if plan["preset"] in (monolith.KEY, overnight.KEY, *queue.FOLLOW):
                # Replicas share the queue reservation, never an IPC channel.
                # Only the dispatcher owns the study manifest and aggregate report.
                root = self.home / f"study-{n:03d}"
                try:
                    if plan["preset"] in queue.EVOLUTION:
                        self.batch_parent = plan["parentStudy"]
                        self.deadline = float("inf")  # Fixed fight limits, no overnight clock.
                        prepared = evolution.prepare(root, self.source, plan)
                        r.w.frozen(root/"window.json", dict(limit="generations", generations=plan["generations"]))
                    elif plan["preset"] in queue.FOLLOW:
                        self.batch_parent = plan["parentStudy"]
                        window = a.read(self.home/f"study-{self.batch_parent:03d}"/"window.json")
                        self.deadline = extension_deadline(root, plan, window, time.time())
                        if time.time() >= self.deadline:
                            finish(self.home, n, "paused")
                            self.stop.touch()
                            return
                        prepared = explore.prepare(root, self.source, plan)
                        r.w.frozen(root/"window.json", window)
                    else:
                        prepared = monolith.prepare(root, self.source, plan)
                    if plan["preset"] == overnight.KEY:
                        self.batch_parent = n
                        window = root / "window.json"
                        now = time.time()
                        if not window.exists() or a.read(window)["deadline"] <= now:
                            a.write(window, dict(started=now, deadline=now+overnight.SECONDS))
                        self.deadline = a.read(window)["deadline"]
                except Exception:
                    finish(self.home, n, "failed")
                    self.stop.touch()
                    self.failure = traceback.format_exc()[-1800:]
                    return
                self.parallel[n] = None
                for rep in range(1, self.replicas()+1):
                    proc, pipe = child(study, self.home, self.source, plan, self.limit,
                                       self.config[2], rep, prepared)
                    self.lanes[n, rep] = dict(proc=proc, pipe=pipe, batch=None, error=None)
                continue
            proc, pipe = child(
                study, self.home, self.source, plan, self.limit, self.config[2]
            )
            self.lanes[n] = {"proc": proc, "pipe": pipe, "batch": None, "error": None}

    def replicas(self):
        # An overnight reservation is exclusive, including between panels.
        return overnight.REPLICAS if self.deadline is not None else 2

    def retire(self, count, scope=None):
        for pipe, slot in list(self.slots.items()):
            if slot["owner"] is not None:
                continue
            if scope is not None and slot["scope"] != scope:
                continue
            if len(self.slots) <= count:
                return
            pipe.send(None)
            slot["proc"].join()
            pipe.close()
            del self.slots[pipe]

    def acquire(self, scope):
        for pipe, slot in self.slots.items():
            if slot["owner"] is None and slot["scope"] == scope:
                return pipe
        if len(self.slots) >= self.limit:
            self.retire(self.limit - 1)
        proc, pipe = child(engine, self.home)
        self.slots[pipe] = {"proc": proc, "owner": None, "scope": scope}
        return pipe

    def busy(self, number):
        return sum(s["owner"] == number for s in self.slots.values())

    def dispatch(self):
        for n, lane in self.lanes.items():
            if not lane["batch"]:
                continue
            folder, todo, _, history, _ = lane["batch"]
            if (not todo or self.stop.exists()) and not self.busy(n):
                if history["held"] and not folder.name.startswith(("round-mono-", "round-night-combat-")):
                    self.retire(0, folder)
                lane["pipe"].send(lane["error"] or ("paused" if todo else None))
                lane["batch"] = None
        # Shrink between batches. Never terminate work to enforce a lower limit.
        self.retire(self.limit)
        while not self.stop.exists():
            ready = [
                n
                for n, lane in self.lanes.items()
                if lane["batch"] and lane["batch"][1]
            ]
            if not ready or sum(self.busy(n) for n in self.lanes) >= self.limit:
                break
            if self.last in ready:
                start = ready.index(self.last) + 1
                ready = ready[start:] + ready[:start]
            n = min(ready, key=self.busy)
            self.last = n
            folder, todo, pool, history, size = self.lanes[n]["batch"]
            scope = folder if history["held"] else "practice"
            if folder.name.startswith("round-mono-"):
                scope = "monolith"
            elif folder.name.startswith("round-night-combat-"):
                scope = "night-combat"
            pipe = self.acquire(scope)
            block = todo.pop(0)
            slot = self.slots[pipe]
            slot["owner"] = n
            pipe.send((folder, block, pool, history, size))

    def receive(self):
        readers = {v["pipe"]: n for n, v in self.lanes.items()}
        readers.update(
            {p: s["owner"] for p, s in self.slots.items() if s["owner"] is not None}
        )
        for pipe in wait(readers, timeout=0.5):
            n = readers[pipe]
            lane = self.lanes[n]
            if pipe in self.slots:
                slot = self.slots[pipe]
                try:
                    completed, error = pipe.recv()
                except (EOFError, OSError):
                    error = "Simulation worker exited unexpectedly"
                slot["owner"] = None
                if error:
                    self.stop.touch()
                    lane["error"] = error
                    slot["proc"].join()
                    pipe.close()
                    del self.slots[pipe]
                else:
                    self.meter.add(time.monotonic(), *completed)
                continue
            try:
                kind, result = pipe.recv()
            except (EOFError, OSError):
                kind, result = "error", "Study controller exited unexpectedly"
            if kind == "batch":
                lane["batch"] = result
                continue
            lane["proc"].join()
            pipe.close()
            del self.lanes[n]
            self.poll = 0
            if isinstance(n, tuple):
                job = study_number(n)
                if kind == "error":
                    self.stop.touch()
                    self.failure = self.parallel[job] = result
                if not any(study_number(k) == job for k in self.lanes):
                    error = self.parallel.pop(job)
                    report = monolith.merge(self.home/f"study-{job:03d}", replicas=self.replicas(), final=True, error=error)
                    if error:
                        finish(self.home, job, "failed")
                    else:
                        phase = report["phase"]
                        finish(self.home, job, "done" if phase == "review" else "paused", report.get("outcome"))
                    if not self.parallel:
                        self.retire(0, "monolith")
                        self.retire(0, "night-combat")
                    if self.deadline is not None:
                        nxt = next((i for i in queue.read(self.home) if i["status"] != "done"), {})
                        if (error or report["phase"] != "review"
                                or (nxt.get("preset") in queue.EVOLUTION) != (self.deadline == float("inf"))
                                or nxt.get("parentStudy") != self.batch_parent
                                or nxt.get("preset") not in queue.FOLLOW or time.time() >= self.deadline):
                            self.stop.touch()
                continue
            if kind == "error":
                finish(self.home, n, "failed")
                self.stop.touch()
                self.failure = result
            else:
                phase, outcome = result
                finish(self.home, n, "done" if phase == "review" else "paused", outcome)

    def run(self):
        try:
            while True:
                now = time.monotonic()
                if self.deadline is not None and time.time() >= self.deadline and not self.stop.exists():
                    self.stop.touch()
                if now >= self.refresh:
                    ceiling = target(len(self.slots), bounds(signed=True))
                    loaded = len(self.lanes) >= 2 and all(
                        not lane["batch"] or lane["batch"][0].name.startswith("round-")
                        for lane in self.lanes.values()
                    )
                    self.limit = self.pace.choose(
                        now, ceiling, self.meter.ticks, loaded
                    )
                    self.refresh = now + 3
                    if not self.limit and not self.slots:
                        if self.lanes:
                            self.stop.touch()
                            self.failure = "Insufficient memory for research"
                        elif not self.failure:
                            raise RuntimeError("Insufficient memory for research")
                if now >= self.poll:
                    self.claim()
                    self.poll = now + 5
                if not self.lanes:
                    break
                self.dispatch()
                now = time.monotonic()
                if now >= self.publish:
                    for job, error in self.parallel.items():
                        monolith.merge(self.home/f"study-{job:03d}", replicas=self.replicas(), error=error)
                    active = {}
                    for key in self.lanes:
                        job = str(study_number(key))
                        active[job] = active.get(job, 0) + self.busy(key)
                    a.write(
                        self.home / "pool.json",
                        {
                            "limit": self.limit,
                            "ceiling": self.pace.cap,
                            "updated": time.time(),
                            "active": active,
                            "fights": self.meter.fights,
                            "ticks": self.meter.ticks,
                            "seconds": round(now - self.meter.start, 2),
                            "probe": self.pace.last,
                            **self.meter.rates(now),
                        },
                    )
                    self.publish = now + 2
                self.receive()
            if self.failure:
                raise RuntimeError(self.failure)
        finally:
            for item in [*self.lanes.values(), *self.slots.values()]:
                if item.get("owner") is not None or "pipe" in item:
                    item["proc"].kill()
                    item["proc"].join()
            self.retire(0)
            (self.home / "pool.json").unlink(missing_ok=True)


if __name__ == "__main__":
    if sys.argv[1:]:
        raise SystemExit("Research accepts only portal plans")
    for sig in (signal.SIGINT, signal.SIGTERM):
        signal.signal(sig, lambda *_: (r.ROOT / "STOP").touch())
    profile = a.read(Path.cwd().parents[3] / "tuning.json")
    config = profile["winner"]["config"]
    if profile.get("workload") != "wilderness" or config[2] not in (1, 2, 4, 8):
        raise SystemExit("Invalid Wilderness tuning profile")
    Dispatcher(r.ROOT, r.w.ROOT, config).run()
