"""Extend the five Plain trajectories to 2x and 4x the 7,680-fight budget."""

import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import zero_prayer as prior
from zero_prayer import f, z

BASE = prior.BASE.parent / "zero-budget"
START, BATCH = prior.END, prior.BATCH
STAGES = {"double": 2 * START, "quadruple": 4 * START}
END = STAGES["quadruple"]
MEASURE = prior.ARMS["plain"]


def check_state(s, i, games, digest, checkpoint):
    if (
        s["init"] != 45000 + i
        or s["games"] != games
        or s["optimizer"]["t"] != games // 8
        or s["draws"] != games // 4
        or len(s["hall"]) != 32
        or s["hall"][-1] != s["model"]
        or "system" in s
        or z.digest(s) != digest
        or z.digest(s["model"]) != checkpoint
    ):
        raise ValueError("Invalid Plain continuation state")


def parents(folder):
    result = []
    for i, r in enumerate(prior.verify()["replicas"]):
        s = z.read(folder / f"{i}-{START - BATCH}-{BATCH}.json.gz")["state"]
        check_state(s, i, START, r["branches"]["plain"]["state"], r["plain"])
        result.append(s)
    return result


def check_trajectory(chunks, i, parent, checkpoints):
    if len(chunks) != (END - START) // BATCH:
        raise ValueError("Missing training batches")
    previous = parent["branches"]["plain"]["state"]
    replica = {
        "init": 45000 + i,
        "plain": parent["plain"],
        "initialState": previous,
        "extensions": z.digest(chunks),
    }
    for pos, batch in zip(range(START, END, BATCH), chunks, strict=True):
        first = 3_900_000_000 + i * 1_000_000 + (pos - 768) // 2
        if (
            batch["previous"] != previous
            or batch.get("prayer") != MEASURE
            or "configuration" in batch
            or "system" in batch
        ):
            raise ValueError("Broken Plain training history")
        f.check_batch(batch, replica["init"], first, BATCH)
        prior.totals(batch["rows"])
        previous = batch["state"]
        for label, games in STAGES.items():
            if pos + BATCH == games:
                digest = z.digest(checkpoints[label][i])
                if batch["checkpoint"] != digest:
                    raise ValueError("Budget checkpoint mismatch")
                replica[label] = digest
                replica[label + "State"] = previous
    for key in ("ticks", "timeouts"):
        replica[key] = sum(b[key] for b in chunks)
    return replica


def manifest(dest):
    checkpoints = {label: z.read(dest / f"{label}.json.gz") for label in STAGES}
    if any(len(nets) != 5 for nets in checkpoints.values()):
        raise ValueError("Expected all five models at both budgets")
    replicas = []
    for i, parent in enumerate(prior.verify()["replicas"]):
        chunks = z.read(dest / f"extensions-{i}.json.gz")
        replica = check_trajectory(chunks, i, parent, checkpoints)
        state = z.read(dest / f"resume-{i}.json.gz")
        check_state(state, i, END, replica["quadrupleState"], replica["quadruple"])
        replicas.append(replica)
    return {
        "start": START,
        **STAGES,
        "batch": BATCH,
        "extraStarts": (END - START) * len(replicas),
        "ticks": sum(r["ticks"] for r in replicas),
        "timeouts": sum(r["timeouts"] for r in replicas),
        "replicas": replicas,
    }


def verify(dest=BASE):
    data = manifest(dest)
    if data != z.read(dest / "training.json"):
        raise ValueError("Budget training evidence changed")
    return data


def publish(folder, dest):
    if (dest / "referee").exists():
        raise ValueError("Preserve the original Referee results and models together")
    models = {label: [] for label in STAGES}
    for i in range(5):
        records = []
        for pos in range(START, END, BATCH):
            saved = z.read(folder / f"{i}-{pos}-{BATCH}.json.gz")
            state, receipt = saved["state"], saved["receipt"]
            check_state(state, i, pos + BATCH, receipt["state"], receipt["checkpoint"])
            records.append(receipt)
            for label, games in STAGES.items():
                if pos + BATCH == games:
                    models[label].append(state["model"])
        z.save(dest / f"extensions-{i}.json.gz", records)
        z.save(dest / f"resume-{i}.json.gz", state)
    for label, nets in models.items():
        z.save(dest / f"{label}.json.gz", nets)
    data = manifest(dest)
    (dest / "training.json").write_text(json.dumps(data, indent=2) + "\n")
    return data


def extend(folder, initial, end, jobs):
    def one(i):
        f.advance(folder, i, initial[i], end, BATCH, prayer=MEASURE)

    with ThreadPoolExecutor(max_workers=jobs) as pool:
        list(pool.map(one, range(5)))


def recover_parents(root, jobs):
    old = root / "prior"
    old.mkdir(exist_ok=True, parents=True)
    if f.run(old, jobs, prior.START, BATCH) != f.verify():
        raise ValueError("Could not reproduce the 5,376-fight models")
    states = old / "plain"
    states.mkdir(exist_ok=True)
    initial = [
        z.read(old / "chunks" / f"{i}-{prior.START - BATCH}-{BATCH}.json.gz")["state"] for i in range(5)
    ]
    extend(states, initial, START, jobs)
    return states


def run(root, states, jobs):
    dest = root / "zero-budget"
    if (dest / "referee").exists():
        raise ValueError("Choose a fresh output directory")
    chunks = root / "chunks"
    chunks.mkdir(parents=True, exist_ok=True)

    if states is None:
        states = recover_parents(root, jobs)
    extend(chunks, parents(states), END, jobs)
    return publish(chunks, dest)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", type=Path, help="Create or resume training in this scratch directory.")
    parser.add_argument("--states", type=Path, help="Optional Plain chunk directory from zero_prayer.py.")
    parser.add_argument("--jobs", type=int, choices=range(1, 9), default=5)
    args = parser.parse_args()
    if args.states and not args.run:
        parser.error("--states requires --run")
    stats = run(args.run.resolve(), args.states, args.jobs) if args.run else verify()
    print(stats["extraStarts"], "fights", stats["ticks"], "ticks", stats["timeouts"], "timeouts")
