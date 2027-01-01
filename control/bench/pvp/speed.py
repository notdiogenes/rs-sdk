"""Optional scheduler for the pinned autonomous trainer. No model changes."""

import concurrent.futures as futures
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
from unittest.mock import patch

# The launcher runs this file outside the immutable release.
sys.path.insert(0, str(Path.cwd()))
import autonomous as a
import run as bench

original = a.simulate
field_lib = a.b.parity.bt
spawn = bench.LocalGame._spawn


def replace(file, old, new):
    source = file.read_text()
    if source.count(old) != 1:
        raise ValueError(f"Unsupported simulator in {file.name}: {old}")
    file.write_text(source.replace(old, new))


# Modify disposable copies only. Keep the existing per-fight reset paths.
def enable_streams(root):
    duel = root / a.b.parity.DUEL
    lock = root / a.b.parity.LOCK
    replace(
        duel,
        "const [file, output] = process.argv.slice(2);",
        """let serial = 0; for await (const request of console) {
               const [file, output] = JSON.parse(request);""",
    )
    replace(duel, "'qual' + i", "'qual' + serial++")
    replace(
        duel,
        "sim.done('Paired browser qualification duels');",
        """if (sim.players.length || World.getTotalPlayers() || World.newPlayers.size)
                   throw Error('Incomplete duel reset');
               console.log('BATCH_DONE');
            }
            process.exit(0);""",
    )
    replace(
        lock / "engine.ts",
        "await combat.trainBench(pvp);",
        """for await (const request of console) {
                   const spec = JSON.parse(request);
                   try {
                       await combat.trainBench({...spec, profile:pvp.profile});
                   } catch (err) {
                       console.error('BATCH_ERROR ' + String(err).slice(0, 390));
                       throw err;
                   }
                   console.log('BATCH_DONE');
               }""",
    )
    replace(
        lock / "pvp.ts",
        "await World.start(false, false);",
        """if (!(globalThis as any).loaded) {
                   await World.start(false, false);
                   (globalThis as any).loaded = true;
               }""",
    )

    if (lock / "wilderness.ts").is_file():
        # An empty route buffers no movement. Maintain the same client heartbeat
        # as an ordinary idle tick, without simulating a walk or a logout.
        replace(
            lock / "pvp.ts",
            "() => blockedPath(i === match!.side ? stats.full : stats.rivalFull)",
            """() => {
                        blockedPath(i === match!.side ? stats.full : stats.rivalFull);
                        if (mixed?.autonomous) bufferAction(c, null);
                    }""",
        )
        replace(
            lock / "pvp.ts",
            "throw Error('Lost fighter');",
            """throw Error('Lost fighter ' + JSON.stringify({
                seed, frame, round, side: match?.side,
                seats: players.map((p,i) => ({
                    slot:p.slot, client:clients[i].state, x:p.x, z:p.z,
                    silent:World.currentTick-p.lastResponse, hp:p.levels[3]
                }))
            }));""",
        )
    # Only practice uses faster dispatch and cached supplies.
    if root.parent.match("round-[0-9][0-9]") and (lock / "wilderness.ts").is_file():
        from wilderness_speed import prepare

        if prepare(root, lock):
            (root / "practice-ready").touch()


class Engine:
    def __init__(self):
        self.proc = self.kind = None

    def close(self):
        if self.proc is not None:
            self.proc.stdin.close()
            try:
                self.proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                self.proc.kill()
                self.proc.wait()
            self.proc.stdout.close()
            self.proc = None

    def send(self, kind, command, cwd, env, data):
        reused = self.proc is not None and kind == self.kind
        if not reused:
            self.close()
            self.kind = kind
            self.proc = subprocess.Popen(
                command,
                cwd=cwd,
                env=env,
                text=True,
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
            )
        self.proc.stdin.write(json.dumps(data) + "\n")
        self.proc.stdin.flush()
        tail = failure = cause = ""
        for line in self.proc.stdout:
            if line.strip() == "BATCH_DONE":
                return
            if line.startswith("BATCH_ERROR "):
                failure = line.removeprefix("BATCH_ERROR ").strip()
            elif not failure and ("error:" in line.lower() or "Server forcing logout" in line):
                cause = line.strip()[:170]
            tail = (tail + line)[-1800:]
        # The portal stores the first 500 characters. Keep the actual exception
        # ahead of logout noise, with a fallback for native process failures.
        status = self.proc.wait()
        # The pinned arena guard runs before the first match or output write.
        # A reused Wilderness world can contain NPCs from a previous batch.
        # Retry only this preflight failure in a fresh process with the same
        # spec. A fresh world must pass the original guard or fail the job.
        if (
            reused
            and isinstance(kind, tuple)
            and kind[0] == "wilderness"
            and env.get("GE_ENABLED") == "false"
            and failure == "Error: Expected a trimmed arena"
        ):
            self.close()
            print("Recycling Wilderness simulator after arena preflight failure", flush=True)
            return self.send(kind, command, cwd, env, data)
        detail = f"{failure} {cause}".strip() or tail[-410:]
        raise RuntimeError(f"{kind} simulator exited ({status}): {detail}")


class Completed:
    def wait(self):
        return 0


def field_spawn(game, command, cwd, env, log):
    if log != "engine.log":
        return spawn(game, command, cwd, env, log)
    spec = json.loads(env["RS_BENCH_SIM"])["pvp"]
    engines[int(game.directory.name)].send(
        (venue, bool(spec["gear"][0].get("deep"))),
        command,
        cwd,
        dict(os.environ, **env),
        spec,
    )
    # send() has now received BATCH_DONE from the disposable simulator.
    # A worker publishes this marker once. It never enters the fight ledger.
    if venue == "wilderness":
        root = Path(cwd).parents[1]
        ready = root / "practice-ready"
        if ready.is_file():
            ready.replace(root.parent / "practice-optimized")
    return Completed()


def duel_run(cmd, *, cwd, env, **kwargs):
    if not str(cmd[1]).endswith("browser-qualification.sim.ts"):
        raise ValueError("Unexpected command")
    engines[0].send("duel", cmd[:2], cwd, env, cmd[2:])
    return subprocess.CompletedProcess(cmd, 0)


def configure(directory, jobs, pool, history):
    from multiprocessing.util import Finalize
    from types import SimpleNamespace

    global engines, policies, rivals
    engines = [Engine() for _ in range(jobs)]
    policies, rivals = pool, history
    work = tempfile.TemporaryDirectory(dir=directory)
    root = Path(work.name)

    def close():
        for engine in engines:
            engine.close()
        work.cleanup()

    Finalize(None, close, exitpriority=1)
    extra = [a.seq.policy(w) for w in history] if history else []
    engine = a.train.stage(root, dict(pool=pool + extra, temperature=1.0))
    enable_streams(root)

    def reuse(path, model):
        (path / "server").symlink_to(root / "server")
        return engine

    a.train.stage = reuse
    bench.LocalGame._spawn = field_spawn
    a.b.parity.subprocess = SimpleNamespace(run=duel_run)
    batch = field_lib.batch
    field_lib.batch = lambda folder, name, design, schedule, _: batch(
        folder, name, design, schedule, jobs
    )


def fragment(folder, block):
    global venue
    venue = block[0]
    if venue == "duel":
        for other in engines[1:]:
            other.close()
    start = time.monotonic()
    with patch.object(a.train, "OUT", folder):
        a.train.play([block], policies, rivals)
    return time.monotonic() - start


def split(block, size):
    venue, cell, seed, n = block
    return [(venue, cell, seed + i, min(size, n - i)) for i in range(0, n, size)]


def publish(folder, scratch, block, pieces):
    rows = [r for z in pieces for r in a.train.read(a.destination(scratch, z))]
    rows.sort(key=lambda r: r["trial"])
    target = a.destination(folder, block)
    tmp = scratch / (target.name + ".done")
    a.b.parity.save(tmp, rows)
    tmp.replace(target)


class Session:
    def __init__(self, workers, jobs, size):
        self.workers, self.jobs, self.size = workers, jobs, size
        self.cost = {"duel": 2.0, "arena": 1.0, "wilderness": 1.0}

    def simulate(
        self,
        folder,
        blocks,
        pool,
        history,
        workers=None,
        design=None,
        stop=lambda: False,
    ):
        if design is not None:
            return original(folder, blocks, pool, history, workers, design, stop)
        # Let the existing scheduler validate/create the exact same manifest.
        try:
            return original(folder, blocks, pool, history, 1, stop=lambda: True)
        except a.Paused:
            pass
        missing = [z for z in blocks if not a.destination(folder, z).exists()]
        with tempfile.TemporaryDirectory(dir=folder) as tmp:
            scratch = Path(tmp)
            with futures.ProcessPoolExecutor(
                self.workers,
                initializer=configure,
                initargs=(scratch, self.jobs, pool, history),
            ) as executor:
                self.schedule(folder, scratch, missing, executor, stop)

    def schedule(self, folder, scratch, blocks, executor, stop):
        groups = {z: split(z, self.size) for z in blocks}
        left = {z: len(parts) for z, parts in groups.items()}
        queue = sorted(
            ((z, p) for z, parts in groups.items() for p in parts),
            key=lambda pair: -self.cost[pair[0][0]] * pair[1][3],
        )
        pending = {}
        started = set()
        while queue or pending:
            # Finish every block we started, even after a graceful stop.
            # Only complete blocks can be resumed by both runners.
            while queue and len(pending) < self.workers:
                z, p = queue[0]
                if stop() and z not in started:
                    break
                queue.pop(0)
                started.add(z)
                pending[executor.submit(fragment, scratch, p)] = (z, p)
            if not pending:
                raise a.Paused
            for task in futures.wait(pending, return_when=futures.FIRST_COMPLETED).done:
                z, p = pending.pop(task)
                seconds = task.result()
                self.cost[z[0]] = 0.75 * self.cost[z[0]] + 0.25 * seconds / p[3]
                left[z] -= 1
                if not left[z]:
                    publish(folder, scratch, z, groups[z])


def capacity():
    # Reserve space for the OS, Python and staging. Allow for independent
    # Bun heaps per job. This is a planning bound, not a memory guarantee.
    mem = Path("/proc/meminfo").read_text().split("MemAvailable:")[1].split()[0]
    return max(0, (int(mem) - 1024**2) // (1536 * 1024))


def candidates(slots, best=None):
    if not best:
        return [(w, 1, 8) for w in range(2, min(slots, 6) + 1)]
    workers = best[0]
    return [
        (w, j, n)
        for w, j, n in [
            (workers, 1, 4),
            (workers, 1, 16),
            (min(workers, slots // 2), 2, 8),
        ]
        if w >= 2
    ]


def timed(folder, config, blocks, pool, history, reference):
    start = time.monotonic()
    if config:
        Session(*config).simulate(folder, blocks, pool, history)
    else:
        original(folder, blocks, pool, history, reference)
    elapsed = time.monotonic() - start
    rows = [a.train.read(a.destination(folder, block)) for block in blocks]
    fights = sum(map(len, rows))
    if fights != 1728:
        raise ValueError(f"Incomplete calibration: {fights} fights")
    return dict(
        config=config, seconds=elapsed, fights=fights, digest=a.checkpoint_id(rows)
    )


def tune(path):
    # The tuning panel precedes the autonomous seed range and never updates a model.
    slots = capacity()
    reference = min(6, slots // 2)
    if slots < 2:
        raise SystemExit("Insufficient available RAM for two simulator jobs.")
    blocks = a.observer.fields(4098000000, 16)
    h = [a.weights(a.initial())]
    pool = a.population(h, 4098000000, 0, 8)
    trials = []

    def race(config):
        print("Benchmark", config or "original", flush=True)
        with tempfile.TemporaryDirectory() as tmp:
            result = timed(Path(tmp), config, blocks, pool, h, reference)
        if trials and result["digest"] != trials[0]["digest"]:
            raise ValueError(f"Combat replay mismatch for {config}. No change applied.")
        result["fps"] = result["fights"] / result["seconds"]
        trials.append(result)
        print(json.dumps(result), flush=True)

    race(None)
    for cfg in candidates(slots):
        race(cfg)
    best = min(trials[1:], key=lambda r: r["seconds"])
    for cfg in candidates(slots, best["config"]):
        race(cfg)
    winner = min(trials, key=lambda r: r["seconds"])
    a.write(
        path,
        dict(
            source=a.versions(),
            runner=runner_id(),
            reference_workers=reference,
            trials=trials,
            winner=winner,
        ),
    )
    print("Selected", winner, flush=True)


def runner_id():
    return hashlib.sha256(Path(__file__).read_bytes()).hexdigest()


def main():
    path = a.ROOT.parents[5] / "tuning.json"
    if sys.argv[1:] == ["tune"]:
        tune(path)
        return
    if sys.argv[1:2] != ["run"]:
        raise SystemExit("Usage: rs-pvp tune | rs-pvp run --auto [options]")
    if not path.exists():
        raise SystemExit("Run rs-pvp tune first.")
    report = a.read(path)
    if report["source"] != a.versions() or report["runner"] != runner_id():
        raise SystemExit("Release changed. Run rs-pvp tune again.")
    config = report["winner"]["config"]
    workers = report["reference_workers"]
    if config:
        if (
            len(config) != 3
            or config[0] not in range(2, 7)
            or config[1] not in (1, 2)
            or config[2] not in (4, 8, 16)
        ):
            raise SystemExit("Invalid tuning profile. Run rs-pvp tune again.")
        if config[0] * config[1] > capacity():
            raise SystemExit(
                "Insufficient free RAM for the tuned profile. Use stock run or retune."
            )
        a.simulate = Session(*config).simulate
    if any(k.startswith("--workers") for k in sys.argv):
        raise SystemExit("Choose --auto or --workers.")
    print("Scheduler", config or "original", "Referee workers", workers, flush=True)
    sys.argv.extend(["--workers", str(workers)])
    a.main()


if __name__ == "__main__":
    main()
