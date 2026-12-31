"""Resumable local PvP weapon search. No network or model publication."""

import argparse
import fcntl
import json
import os
import signal
from datetime import datetime, timezone
import tempfile
from concurrent.futures import FIRST_COMPLETED, ProcessPoolExecutor, wait
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import patch

import numpy as np
import selfplay_train as train
import selfplay_referee as archived
from selfplay_train import b, observer, seq, PARENT, panel

ROOT = b.ROOT / "runs" / "autonomous"
VENUES = ("arena", "duel", "wilderness")


# Consecutive blocks preserve eight-seed kit rotations. Each cycle gets a
# separate reservation, including any unused qualification seeds.
def schedule(cycle, rounds):
    start = 4140000000 + cycle * 4096
    cursor = start

    def allocate(template):
        nonlocal cursor
        blocks = []
        for venue, cell, _, n in template:
            blocks.append((venue, cell, cursor, n))
            cursor += n
        return blocks

    training = [allocate(observer.fields(0, 16)) for _ in range(rounds)]
    validation = allocate(observer.fields(0, 16))
    match = allocate(archived.MATCH)
    direct = allocate(archived.DIRECT)
    frozen = allocate(archived.FROZEN)
    if cycle < 0 or not 1 <= rounds <= 32 or cursor > min(2**32, start + 4096):
        raise ValueError("Seed reservation exhausted")
    return training, validation, (match, direct, frozen)


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    with tmp.open("w") as f:
        json.dump(data, f, indent=2, allow_nan=False)
        f.write("\n")
        f.flush()
        os.fsync(f.fileno())
    tmp.replace(path)


def read(path):
    return json.loads(path.read_text())


def checkpoint_id(policy):
    return b.parity.digest(policy)


def population(history, seed, i, rounds):
    rng = np.random.default_rng(seed)
    center = np.asarray(history[-1])
    pool = [seq.policy(history[-1])]
    for _ in range(4):
        delta = rng.normal(size=center.shape) * 0.04 * (1 - 0.55 * i / rounds)
        pool.extend(seq.policy((center + sign * delta).tolist()) for sign in (1, -1))
    return pool


def destination(folder, z):
    return folder / train.path(z).name


@contextmanager
def referee(folder, design):
    match, direct, frozen = design
    with patch.multiple(
        panel,
        MATCH=match,
        DIRECT=direct,
        FROZEN=frozen,
        DESIGN=match + direct + frozen,
        FOLDER=folder,
        stage=train.stage,
    ), panel.context():
        yield


def worker(folder, z, pool, history, design):
    # Old benchmark helpers use module-scoped paths. Isolate every worker
    # in a process and publish only finished gzip files.
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        stage = Path(tmp)
        if design:
            with referee(stage, design):
                observer.evaluate([z], pool)
                src = observer.path(z)
        else:
            with patch.object(train, "OUT", stage):
                train.play([z], pool, history)
                src = train.path(z)
        src.replace(destination(folder, z))


class Paused(Exception):
    pass


def simulate(folder, blocks, pool, history, workers, design=None, stop=lambda: False):
    folder.mkdir(parents=True, exist_ok=True)
    spec = dict(
        blocks=blocks,
        actors=[checkpoint_id(p) for p in pool],
        opponents=checkpoint_id(history),
    )
    manifest = folder / "inputs.json"
    if not manifest.exists() and any(folder.glob("*.json.gz")):
        raise ValueError("Missing inputs manifest")
    if manifest.exists() and read(manifest) != json.loads(json.dumps(spec)):
        raise ValueError(f"Changed inputs in {folder}")
    write(manifest, spec)
    missing = [z for z in blocks if not destination(folder, z).exists()]
    if missing:
        with ProcessPoolExecutor(max_workers=workers) as executor:
            pending = set()
            while missing or pending:
                while missing and len(pending) < workers and not stop():
                    z = missing.pop(0)
                    pending.add(
                        executor.submit(worker, folder, z, pool, history, design)
                    )
                if not pending:
                    raise Paused
                done, pending = wait(pending, return_when=FIRST_COMPLETED)
                for job in done:
                    job.result()


def qualify(folder, design, model, workers, stop=lambda: False):
    match, direct, frozen = design
    blocks = match + direct + frozen
    simulate(folder, blocks, [PARENT, model], None, workers, design, stop)
    groups = {}
    with referee(folder, design):
        for z in blocks:
            rows = train.read(destination(folder, z))
            panel.validate(z, rows)
            for r in rows:
                if (
                    "foeIndex" in r
                    or "optionCounts" in r
                    or any(e[1] in ("branch", "prefix") for e in r.get("seq", []))
                ):
                    raise ValueError("Training contamination")
                if z in direct:
                    r = dict(r, trial=int(r["arm"] == b.CANDIDATE), rival="direct")
                    keys = ["direct", "direct/" + z[0]]
                elif z in frozen:
                    keys = [r["cell"][:-2]]
                else:
                    keys = ["combat", z[0], r["loadout"]]
                    if r["loadout"] == "competing" and r["seed"] % 4 < 2:
                        keys.append("maul")
                if r.get("seq") and (z in frozen or not r["trial"]):
                    raise ValueError("Sequence leakage")
                for k in keys:
                    groups.setdefault(k, []).append(r)
    stats = {k: observer.compare(rows) for k, rows in groups.items()}
    checks = observer.gate(stats)
    count = sum(len(groups[k]) for k in ("combat", "direct", "escape", "pursuit"))
    if len(checks) != 6 or count != 3200 or len(archived.seeds(blocks)) != 416:
        raise ValueError("Unexpected Referee coverage")
    return dict(
        candidate=checkpoint_id(model),
        baseline=checkpoint_id(PARENT),
        checks=checks,
        passed=all(checks.values()),
        comparison=stats,
        execution=seq.execution([r for r in groups["combat"] if r["trial"]]),
        fights=count,
        seeds=416,
    )


def contenders(h):
    # Only the original patched policy and active search champion are controls.
    pool = [PARENT, seq.policy(h[0])]
    for w in [*h[1:], np.mean(h[-min(4, len(h) - 1) :], axis=0).tolist()]:
        p = seq.policy(w)
        if p not in pool:
            pool.append(p)
    return pool


def promising(board):
    def beats(candidate, base):
        return (
            candidate["wins"] > base["wins"]
            and candidate["timeouts"] <= base["timeouts"]
            and all(candidate["byVenue"][v] >= base["byVenue"][v] for v in VENUES)
        )

    eligible = [
        j
        for j in range(2, len(board))
        if all(beats(board[j], base) for base in board[:2])
    ]
    return max(
        eligible, key=lambda j: (board[j]["wins"], -board[j]["timeouts"]), default=None
    )


def validate(folder, blocks, pool, workers, stop=lambda: False):
    simulate(folder, blocks, pool, None, workers, stop=stop)
    with patch.object(train, "OUT", folder):
        fights = train.ledger(blocks, pool, None)
    scores = [
        dict(train.score(rows), digest=checkpoint_id(p), games=len(rows))
        for rows, p in zip(fights, pool, strict=True)
    ]
    return dict(scores=scores, winner=promising(scores))


def initial():
    data = b.parity.read(train.OUT / "training.json")
    policy = seq.policy(data["sequence"]["policy"])
    if data["parent"] != checkpoint_id(PARENT) or data["candidate"] != checkpoint_id(
        policy
    ):
        raise ValueError("Starting policy changed")
    return policy


def weights(model):
    return model["weapons"]["sequence"]["policy"]


def versions():
    paths = [
        Path(__file__),
        train.__file__,
        seq.__file__,
        panel.__file__,
        observer.__file__,
        b.parity.REPO / b.parity.DUEL,
    ]
    paths.extend((b.parity.REPO / b.parity.LOCK).glob("*.ts"))
    return checkpoint_id({Path(p).name: b.parity.sha(Path(p)) for p in paths})


@contextmanager
def exclusive(root):
    root.mkdir(parents=True, exist_ok=True)
    with (root / "lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise RuntimeError("Another trainer is active") from None
        yield


def status(root, **info):
    info["updated"] = datetime.now(timezone.utc).isoformat()
    write(root / "status.json", info)
    print(json.dumps(info), flush=True)


def save_stage(folder, data):
    data["records"] = {
        p.name: b.parity.sha(p) for p in sorted(folder.glob("*.json.gz"))
    }
    data["inputs"] = b.parity.sha(folder / "inputs.json")
    write(folder / "result.json", data)


def load_stage(folder):
    f = folder / "result.json"
    if not f.exists():
        return None
    data = read(f)
    if (
        set(data["records"]) != {p.name for p in folder.glob("*.json.gz")}
        or data["inputs"] != b.parity.sha(folder / "inputs.json")
        or any(
            b.parity.sha(folder / name) != digest
            for name, digest in data["records"].items()
        )
    ):
        raise ValueError(f"Changed simulation data in {folder}")
    return data


def cycle(root, state, workers, stop):
    n = state["next"]
    folder = root / f"cycle-{n:06d}"
    rounds = state["rounds"]
    training, validation, design = schedule(n, rounds)
    history = [weights(state["champion"])]
    for i, blocks in enumerate(training):
        if stop():
            return None
        path = folder / f"round-{i+1:02d}"
        pool = population(history, blocks[0][2], i, rounds)
        info = load_stage(path)
        if info is None:
            status(root, cycle=n, phase="self-play", generation=i + 1)
            simulate(path, blocks, pool, history, workers, stop=stop)
            with patch.multiple(train, TRAIN=training, OUT=path):
                w, info = train.advance(i, history, pool)
            info["weights"] = w
            save_stage(path, info)
        if info["policy"] != checkpoint_id(pool[info["selected"]]) or info[
            "weights"
        ] != weights(pool[info["selected"]]):
            raise ValueError("Generation checkpoint mismatch")
        history.append(info["weights"])
    if stop():
        return None
    path = folder / "validation"
    pool = contenders(history)
    val = load_stage(path)
    if val is None:
        status(root, cycle=n, phase="validation", policies=len(pool))
        val = validate(path, validation, pool, workers, stop)
        save_stage(path, val)
    if [x["digest"] for x in val["scores"]] != list(map(checkpoint_id, pool)) or val[
        "winner"
    ] != promising(val["scores"]):
        raise ValueError("Validation mismatch")
    report = dict(
        cycle=n,
        baseline=checkpoint_id(PARENT),
        parent=checkpoint_id(state["champion"]),
        rounds=rounds,
        validation=val["scores"],
        selected=val["winner"],
        outcome="screened-out",
    )
    if val["winner"] is None:
        return report
    if stop():
        return None
    candidate = pool[val["winner"]]
    write(folder / "candidate.json", candidate)
    path = folder / "referee"
    result = load_stage(path)
    if result is None:
        status(root, cycle=n, phase="referee", candidate=checkpoint_id(candidate))
        result = qualify(path, design, candidate, workers, stop)
        save_stage(path, result)
    checks = observer.gate(result["comparison"])
    if (
        result["candidate"] != checkpoint_id(candidate)
        or result["baseline"] != checkpoint_id(PARENT)
        or checks != result["checks"]
        or result["passed"] != all(checks.values())
    ):
        raise ValueError("Referee mismatch")
    report.update(
        candidate=result["candidate"],
        checks=checks,
        outcome="breakthrough" if result["passed"] else "rejected",
        wins={
            k: [r["incumbent"]["success"], r["challenger"]["success"]]
            for k, r in result["comparison"].items()
        },
    )
    return report


def run(root, rounds, workers, cycles, stop, until_pass=False):
    with exclusive(root):
        (root / "STOP").unlink(missing_ok=True)
        file = root / "state.json"
        baseline = checkpoint_id(PARENT)
        source = versions()
        if file.exists():
            state = read(file)
            if (
                state["source"] != source
                or state["baseline"] != baseline
                or state["initial"] != checkpoint_id(initial())
            ):
                raise ValueError(
                    "Source or policy changed. Use the pinned revision to resume."
                )
            if rounds is not None and state["rounds"] != rounds:
                raise ValueError("Cannot change rounds during resume")
            if checkpoint_id(state["champion"]) != state["digest"]:
                raise ValueError("Corrupt champion")
        else:
            if any(root.glob("cycle-*")):
                raise ValueError("Missing state for existing cycles")
            champion = initial()
            state = dict(
                next=0,
                champion=champion,
                digest=checkpoint_id(champion),
                source=source,
                baseline=baseline,
                initial=checkpoint_id(champion),
                rounds=rounds or 8,
            )
            write(file, state)
        completed = 0
        while not stop() and (not cycles or completed < cycles):
            n = state["next"]
            if versions() != source:
                raise RuntimeError("Source changed during training")
            try:
                report = cycle(root, state, workers, stop)
            except Paused:
                break
            except Exception as exc:
                status(root, phase="failed", cycle=n, error=str(exc)[-1000:])
                raise
            if report is None:
                break
            if versions() != source:
                raise RuntimeError("Source changed during training")
            folder = root / f"cycle-{n:06d}"
            if report["outcome"] == "breakthrough":
                candidate = read(folder / "candidate.json")
                if checkpoint_id(candidate) != report["candidate"]:
                    raise ValueError("Candidate changed")
                write(
                    folder / "breakthrough.json", dict(report=report, model=candidate)
                )
                state.update(champion=candidate, digest=report["candidate"], best=n)
            write(folder / "summary.json", report)
            state.update(next=n + 1, last=report["outcome"])
            write(file, state)
            completed += 1
            status(
                root,
                cycle=n,
                phase=report["outcome"],
                summary=str(folder / "summary.json"),
            )
            if until_pass and report["outcome"] == "breakthrough":
                break
        status(
            root,
            phase="paused" if stop() else "complete",
            next=state["next"],
            last=state.get("last"),
            best=state.get("best"),
        )
        return state


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["run", "status", "stop"])
    parser.add_argument(
        "--cycles",
        type=int,
        default=0,
        help="additional complete cycles, zero for continuous",
    )
    parser.add_argument("--rounds", type=int, choices=range(1, 33), metavar="1..32")
    parser.add_argument(
        "--workers", type=int, default=2, choices=range(1, 7), metavar="1..6"
    )
    parser.add_argument("--until-pass", action="store_true")
    args = parser.parse_args()
    if args.cycles < 0:
        parser.error("Invalid cycle limit")
    flag = ROOT / "STOP"
    if args.command == "status":
        f = ROOT / "status.json"
        print(f.read_text() if f.exists() else "No run yet")
        return
    if args.command == "stop":
        ROOT.mkdir(exist_ok=True, parents=True)
        flag.touch()
        return
    interrupted = False

    def pause(*_):
        nonlocal interrupted
        interrupted = True

    for sig in (signal.SIGINT, signal.SIGTERM):
        signal.signal(sig, pause)
    run(
        ROOT,
        args.rounds,
        args.workers,
        args.cycles,
        lambda: interrupted or flag.exists(),
        args.until_pass,
    )


if __name__ == "__main__":
    main()
