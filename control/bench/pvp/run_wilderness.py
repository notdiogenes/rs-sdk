"""Launcher-only scheduling. Preserve the pinned search and checkpoint identity."""

import argparse
import concurrent.futures as futures
import gzip
import json
from pathlib import Path
import signal
import sys
import tempfile
import time
from unittest.mock import patch

sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path.cwd())]
import wilderness as w
from wilderness_capacity import capacity

a = w.a
original = a.simulate
SEED = 4098000000


def practice(root, models):
    """Load each new pool through the batch pipe, never from the first generation."""
    import speed

    lock = root / w.sim.P.LOCK
    speed.replace(
        lock / "mixed-fixture.ts",
        "const pool=" + json.dumps(models) + ";",
        "const pool=(globalThis as any).practicePolicies;",
    )
    # Keep each options() call isolated as it was with literal objects.
    selection = "pool[own || meta.foeIndex===undefined ? meta.trial : meta.foeIndex]"
    speed.replace(
        lock / "mixed-fixture.ts", selection, "structuredClone(" + selection + ")"
    )
    speed.replace(
        lock / "engine.ts",
        "const spec = JSON.parse(request);",
        """const spec = JSON.parse(request);
                   if (!Array.isArray(spec.practicePolicies)) throw Error('Missing practice policies');
                   (globalThis as any).practicePolicies=spec.practicePolicies;
                   delete spec.practicePolicies;""",
    )

    # Expand before map selection or any combat decisions. Every match still
    # receives private arrays, just as if it had parsed the original JSON.
    anchor = "if (schedule && (schedule.length !== rounds || spec.food !== 2))"
    speed.replace(
        lock / "pvp.ts",
        anchor,
        """if (schedule) {
        for (const entry of schedule) {
            const mixed = entry.mixed as any;
            if (!mixed?.practiceShared) continue;
            for (const key of mixed.practiceShared) {
                const value = (schedule[0].mixed as any)[key];
                if (!Array.isArray(value) || key in mixed) throw Error('Invalid practice inputs');
                mixed[key] = structuredClone(value);
            }
            delete mixed.practiceShared;
        }
    }
    """ + anchor,
    )


def compact(games):
    first = games[0]["mixed"]
    for game in games[1:]:
        mixed = game["mixed"]
        shared = [
            key
            for key in ("weights", "rivalWeights", "policies")
            if isinstance(first.get(key), list) and mixed.get(key) is first[key]
        ]
        if shared:
            for key in shared:
                del mixed[key]
            mixed["practiceShared"] = shared


def piece(folder, block, pool, history):
    import speed

    models = [
        dict(a.seq.policy(p["combat"]), w=p["w"], spells=p["spells"]) for p in pool
    ]
    fixtures = w.sim.fixtures

    def packed(*args, **kwargs):
        games, nets = fixtures(*args, **kwargs)
        compact(games)
        return games, nets

    enable = speed.enable_streams
    send = speed.Engine.send

    def install(root):
        enable(root)
        practice(root, models)

    def submit(engine, kind, command, cwd, env, data):
        return send(
            engine, kind, command, cwd, env, dict(data, practicePolicies=models)
        )

    with patch.object(w.sim, "fixtures", packed), patch.object(
        speed, "enable_streams", install
    ), patch.object(speed.Engine, "send", submit):
        w.sim.worker(folder, block, pool, history, None)
    with gzip.open(a.destination(folder, block)) as f:
        return json.load(f)


def distribute(blocks, size, workers):
    """Keep the original batch order and split late work to fill the last wave."""
    import speed

    parts = {b: speed.split(b, size) for b in blocks}
    if size in (2, 4):
        total = sum(map(len, parts.values()))
        extra = (-total) % workers
        for b in reversed(blocks):
            if not extra:
                break
            for k in reversed(range(len(parts[b]))):
                unit = parts[b][k]
                if unit[3] >= 2:
                    parts[b][k : k + 1] = speed.split(unit, unit[3] // 2)
                    extra -= 1
                    if not extra:
                        break
    return parts


class Scheduler:
    def __init__(self, size):
        self.size = size
        self.executor = self.temp = self.cycle = None

    def __enter__(self):
        return self

    def __exit__(self, *args):
        self.close()

    def close(self):
        if self.executor is not None:
            self.executor.shutdown(wait=True)
            self.executor = None
        if self.temp is not None:
            self.temp.cleanup()
            self.temp = None
        self.cycle = None

    def simulate(
        self, folder, blocks, pool, history, workers, design=None, stop=lambda: False
    ):
        if (
            design is not None
            or history["held"]
            or not folder.match("round-[0-9][0-9]")
        ):
            self.close()
            return original(folder, blocks, pool, history, workers, design, stop)
        if self.cycle != folder.parent:
            self.close()
        # Validate the pinned manifest before assigning any work.
        try:
            return original(folder, blocks, pool, history, 1, stop=lambda: True)
        except a.Paused:
            pass
        missing = [b for b in blocks if not a.destination(folder, b).exists()]
        # Keep the same isolated engines only during this cycle's practice.
        # The scratch area must survive the end of the first round.
        if self.executor is None:
            self.cycle = folder.parent
            self.temp = tempfile.TemporaryDirectory(dir=self.cycle)
            self.executor = futures.ProcessPoolExecutor(workers)
        scratch = Path(self.temp.name) / folder.name
        scratch.mkdir(exist_ok=True)
        self.queue(
            self.executor, folder, scratch, missing, pool, history, workers, stop
        )

    def queue(self, executor, folder, scratch, blocks, pool, history, workers, stop):
        parts = distribute(blocks, self.size, workers)
        todo = [(b, p) for b in blocks for p in parts[b]]
        pending, started, received = {}, set(), {}
        while pending or todo:
            # Drain every started batch on a graceful pause.
            while todo and len(pending) < workers:
                b, p = todo[0]
                if b not in started and stop():
                    break
                todo.pop(0)
                started.add(b)
                pending[executor.submit(piece, scratch, p, pool, history)] = (b, p)
            if not pending:
                raise a.Paused
            for future in futures.wait(
                pending, return_when=futures.FIRST_COMPLETED
            ).done:
                b, p = pending.pop(future)
                received[p] = future.result()
                if any(scratch.parent.glob("round-*/practice-optimized")):
                    (folder / "practice-optimized").touch()
                if all(z in received for z in parts[b]):
                    rows = [r for z in parts[b] for r in received.pop(z)]
                    want = {
                        (s, d, i, j)
                        for s in range(b[2], b[2] + b[3])
                        for d in (0, 1)
                        for i, j in history["pairs"]
                    }
                    if len(rows) != len(want) or want != {
                        (r["seed"], r["side"], r["trial"], r["rival"]) for r in rows
                    }:
                        raise ValueError("Incomplete practice batch")
                    target = a.destination(folder, b)
                    tmp = scratch / (target.name + ".done")
                    w.sim.P.save(tmp, rows)
                    tmp.replace(target)


def candidates(limit):
    # Include the previous 8x8 winner. Do not allocate more workers than tasks.
    base = min(8, limit)
    yield base, 1, 8
    counts = sorted(set(range(base, min(12, limit) + 1)) | {limit})
    for size in (4, 2):
        for n in (counts if size == 4 else reversed(counts)):
            if n * size <= 64:
                yield n, 1, size
    yield base, 1, 1
    if limit > 12:
        yield limit, 1, 1


def trial(config, parent, count=16):
    workers, _, size = config
    measured = []
    with tempfile.TemporaryDirectory() as temp, Scheduler(1) as scheduler, patch.object(
        a, "simulate", scheduler.simulate
    ):
        root = Path(temp)
        start = time.monotonic()
        # The same warm-up and pool changes for every candidate. Use one task
        # per opening to load the workers before starting the clock.
        warm_pool = w.population(parent, SEED + 128, 0)
        warm = w.play(
            root / "round-00",
            w.blocks(SEED + 128, count, practice=True),
            warm_pool + [parent, warm_pool[1]],
            [(i, 9) for i in (0, 2, 4, 6)],
            workers,
            lambda: False,
        )
        warmup = time.monotonic() - start
        scheduler.size = size
        seconds = 0
        for j in range(2):
            seed = SEED + 64 * j
            pool = w.population(parent, seed, j)
            # Cover all nine policies in both seats. Alternate the opponent
            # on the second pass over the same number of independent starts.
            pairs = [(i, 9 + j) for i in range(9)]
            blocks = w.blocks(seed, 64, practice=True)
            then = time.monotonic()
            rows = w.play(
                root / f"round-{j+1:02d}",
                blocks,
                pool + [parent, pool[1]],
                pairs,
                workers,
                lambda: False,
            )
            seconds += time.monotonic() - then
            if len(rows) != 1152:
                raise ValueError("Incomplete Wilderness calibration")
            measured.extend(rows)
    ticks = sum(r["ticks"] for r in measured)
    return dict(
        config=config,
        seconds=seconds,
        fights=len(measured),
        fps=len(measured) / seconds,
        digest=a.checkpoint_id([warm, measured]),
        ticks=ticks,
        tps=ticks / seconds,
        warmup=warmup,
        rounds=2,
    )


def tune(path, limit):
    configs = list(candidates(limit))
    print("Warm Wilderness trials", len(configs), flush=True)
    parent = w.checked(w.ROOT / "state.json", w.initial(w.ROOT.parent))
    trials = []
    for config in configs:
        print("Benchmark", config, flush=True)
        if config[0] > capacity():
            raise RuntimeError("Available worker capacity fell during calibration")
        result = trial(config, parent, max(16, ((limit + 15) // 16) * 16))
        if trials and result["digest"] != trials[0]["digest"]:
            raise ValueError(f"Combat replay mismatch for {config}. No change applied.")
        trials.append(result)
        print(json.dumps(result), flush=True)
    winner = max(trials, key=lambda r: r["fps"])
    a.write(
        path,
        dict(
            workload="wilderness",
            warm_rounds=2,
            source=w.version(),
            trials=trials,
            reference_workers=configs[0][0],
            winner=winner,
        ),
    )
    print("Selected", winner, flush=True)


def measured_play(original_play, size):
    def play(folder, design, pool, pairs, workers, stop, **kwargs):
        fresh = folder.match("round-[0-9][0-9]") and not any(folder.glob("*.json.gz"))
        start = time.monotonic()
        rows = original_play(folder, design, pool, pairs, workers, stop, **kwargs)
        elapsed = time.monotonic() - start
        if fresh:
            try:
                a.write(
                    w.ROOT / "practice.json",
                    dict(
                        cycle=int(folder.parent.name[6:]),
                        generation=int(folder.name[-2:]),
                        workers=workers,
                        size=size,
                        seconds=elapsed,
                        fps=len(rows) / elapsed,
                        tps=sum(r["ticks"] for r in rows) / elapsed,
                    ),
                )
            except OSError:
                pass
        return rows

    return play


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["run", "tune"])
    parser.add_argument("--cycles", type=int, default=0)
    parser.add_argument("--workers", type=int)
    args = parser.parse_args()
    path = Path.cwd().parents[3] / "tuning.json"
    limit = capacity()
    if limit < 1:
        raise SystemExit("Insufficient available RAM for Wilderness")
    if args.action == "tune":
        return tune(path, limit)
    if args.cycles < 0 or (args.workers is not None and not 1 <= args.workers <= limit):
        parser.error(f"Workers must be 1..{limit} and cycles nonnegative")
    profile = a.read(path) if path.is_file() else {}
    cfg = profile.get("winner", {}).get("config")
    workers = args.workers or min(
        limit, cfg[0] * cfg[1] if cfg else profile.get("reference_workers", 2)
    )
    size = (
        cfg[2]
        if not args.workers and profile.get("workload") == "wilderness"
        else (8 if workers <= 8 else 2 if workers <= 32 else 1)
    )
    if workers < 1 or size not in (1, 2, 4, 8):
        raise ValueError("Invalid Wilderness profile")
    w.ROOT.mkdir(parents=True, exist_ok=True)
    marker = w.ROOT / "STOP"
    for sig in (signal.SIGINT, signal.SIGTERM):
        signal.signal(sig, lambda *_: marker.touch())
    try:
        with Scheduler(size) as scheduler, patch.object(
            a, "simulate", scheduler.simulate
        ), patch.object(w, "play", measured_play(w.play, size)):
            w.run(
                w.ROOT,
                workers,
                args.cycles,
                lambda: marker.exists() or (w.ROOT.parent / "rotation.stop").exists(),
            )
    except Exception as exc:
        saved = w.ROOT / "state.json"
        a.status(
            w.ROOT,
            phase="failed",
            cycle=a.read(saved)["next"] if saved.exists() else 0,
            error=str(exc)[:500],
        )
        raise


if __name__ == "__main__":
    main()
