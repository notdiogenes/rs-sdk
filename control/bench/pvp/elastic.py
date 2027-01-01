"""One host-wide pool for the Wilderness queue. Linux, single-threaded dispatcher."""

import multiprocessing as mp
import signal
import sys
import tempfile
import time
import traceback
from concurrent.futures import Future
from multiprocessing.connection import wait
from pathlib import Path
from unittest.mock import patch

sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path.cwd())]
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


def perform(folder, block, pool, history, size, scratch):
    if history["held"]:
        # Fixed-policy engines never cross panel boundaries.
        r.w.sim.worker(folder, block, pool, history, None)
        return
    stage = scratch / folder.name
    stage.mkdir(exist_ok=True)
    Scheduler(size).queue(
        Inline(), folder, stage, [block], pool, history, 1, lambda: False
    )


def engine(pipe, home):
    # Atomic practice publishing requires a scratch directory on the same mount.
    with tempfile.TemporaryDirectory(dir=home) as tmp:
        while True:
            request = pipe.recv()
            if request is None:
                return
            try:
                start = time.monotonic()
                perform(*request, Path(tmp))
                pipe.send((time.monotonic() - start, None))
            except Exception:  # noqa: BLE001 - relay worker errors to the owner
                pipe.send((0, traceback.format_exc()[-1500:]))
                return


def child(target, *args):
    parent, other = ctx.Pipe()
    proc = ctx.Process(target=target, args=(other, *args))
    proc.start()
    other.close()
    return proc, parent


def study(pipe, home, source, plan, workers, size):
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
            r.run(root, source, plan, workers, size, (home / "STOP").exists)
        report = a.read(root / "review.json")
        pipe.send(("end", (report["phase"], report.get("outcome"))))
    except Exception:  # noqa: BLE001 - relay study errors to the queue
        pipe.send(("error", traceback.format_exc()[-1800:]))


def next_plan(home, running):
    # The trainer lock has one owner. Never reserve work beyond a benchmark.
    with queue.edit(home) as items:
        for task in items:
            if task["status"] == "done" or task["number"] in running:
                continue
            key = task["preset"]
            if key == "benchmark" and running:
                return
            task["status"] = "running"
            return {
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


class Pace:
    """Probe adjacent limits on busy training windows, backing out regressions."""

    def __init__(self):
        self.cap = self.choice = self.best = self.since = self.base = 0
        self.rate = 0
        self.direction = -1

    def choose(self, now, cap, games, loaded):
        if self.cap != cap:
            self.__init__()
            self.cap = self.choice = self.best = cap
        if not loaded or cap < 2:
            self.since = 0
            return cap
        if not self.since:
            self.since, self.base = now, games
        elapsed = now - self.since
        if elapsed < 240:
            return self.choice
        rate = (games - self.base) / elapsed
        self.since, self.base = now, games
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


class Dispatcher:
    def __init__(self, home, source, config):
        self.home, self.source, self.config = home, source, config
        self.stop = home / "STOP"
        self.lanes = {}
        self.slots = {}
        self.last = None
        self.limit = 0
        self.failure = None
        self.refresh = self.publish = self.poll = 0
        self.finished = 0
        self.started = time.monotonic()
        self.pace = Pace()

    def claim(self):
        # Eight independent publishable blocks per panel, plus another study
        # to fill the tail while peers finish or score.
        width = min(self.limit, (self.limit + 7) // 8 + 1)
        while len(self.lanes) < width and not self.stop.exists():
            plan = next_plan(self.home, self.lanes)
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
                continue
            proc, pipe = child(
                study, self.home, self.source, plan, self.limit, self.config[2]
            )
            self.lanes[n] = {"proc": proc, "pipe": pipe, "batch": None, "error": None}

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
                if history["held"]:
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
            pipe = self.acquire(folder if history["held"] else "practice")
            block = todo.pop(0)
            slot = self.slots[pipe]
            pairs = (
                history["direct"]
                if block[2] >= history["threshold"]
                else history["pairs"]
            )
            slot.update(owner=n, games=2 * block[3] * len(pairs))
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
                    _, error = pipe.recv()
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
                    self.finished += slot["games"]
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
                if now >= self.refresh:
                    ceiling = target(len(self.slots), bounds(signed=True))
                    loaded = len(self.lanes) >= 2 and all(
                        not lane["batch"] or lane["batch"][0].name.startswith("round-")
                        for lane in self.lanes.values()
                    )
                    self.limit = self.pace.choose(now, ceiling, self.finished, loaded)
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
                if now >= self.publish:
                    a.write(
                        self.home / "pool.json",
                        {
                            "limit": self.limit,
                            "ceiling": self.pace.cap,
                            "updated": time.time(),
                            "active": {str(n): self.busy(n) for n in self.lanes},
                            "fights": self.finished,
                            "seconds": round(now - self.started, 2),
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
