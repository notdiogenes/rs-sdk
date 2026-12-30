"""Outcome-based state discovery on replayed training observations, then matched continuations."""

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np

import zero_budget as old
from zero_budget import BATCH, START, f, z

END = START + 3 * BATCH
ARMS = ("control", "subgoal", "credit")
K = 16


def probe(root, states):
    previous = z.read(old.prior.BASE / "extensions.json.gz")["plain"]
    sample = []
    for i, chunks in enumerate(previous):
        path = root / f"probe-{i}.json.gz"
        parent = z.read(states / f"{i}-6144-768.json.gz")["state"]
        if not path.exists():
            cfg = {
                "init": 45000 + i,
                "method": "imitation",
                "population": 1,
                "demonstrations": 0,
                "generation": 64,
                "resumeRL": parent,
                "prayer": old.MEASURE,
                "recordInputs": True,
            }
            with TemporaryDirectory(dir=root) as tmp:
                model, rows = f.rollout(Path(tmp) / "engine", *z.fixtures(chunks[-1]["first"], 128), cfg)
            if rows != chunks[-1]["rows"][:128]:
                raise ValueError("Replay diverged")
            z.save(path, [[frame["x"] for frame in seq] for seq in model["observations"]])
        sample.extend(z.read(path))
        print("probe", i, flush=True)
    return sample


def discover(sample):
    prior = z.read(old.prior.BASE / "extensions.json.gz")["plain"]
    fights = [r for arm in prior for r in arm[-1]["rows"][:128]]
    observations = list(zip(sample, fights, strict=True))
    learned = []
    for mode in (0, 1):
        examples = [
            (np.array(seq), r["training"]["score"])
            for j, (seq, r) in enumerate(observations)
            if j // 2 % 2 == mode
        ]
        if any(len(seq) != r["ticks"] for seq, r in observations):
            raise ValueError("Observation count mismatch")
        # Deterministic Lloyd iterations in the actor's original observation space.
        x = np.concatenate([seq for seq, _ in examples])
        seeds = np.random.default_rng(235 + mode).choice(len(x), K, replace=False)
        centers = x[seeds].copy()

        def assign(centers=centers, x=x):
            return (np.square(centers).sum(1) - 2 * x @ centers.T).argmin(axis=1)

        for _ in range(15):
            labels = assign()
            for k in range(K):
                if np.any(labels == k):
                    centers[k] = x[labels == k].mean(0)
        labels = assign()
        # A long visit counts once. Shrink each state toward the mode mean.
        mean = np.mean([y for _, y in examples])
        counts = np.zeros(K)
        returns = np.zeros(K)
        offset = 0
        for seq, outcome in examples:
            ids = np.unique(labels[offset : offset + len(seq)])
            counts[ids] += 1
            returns[ids] += outcome
            offset += len(seq)
        values = (returns + 20 * mean) / (counts + 20)
        top = set(np.argsort(values)[-4:])
        learned.append(
            [
                {
                    "x": c.round(8).tolist(),
                    "value": round(float(values[k]), 8),
                    "goal": bool(k in top and values[k] > mean),
                    "visits": int(counts[k]),
                }
                for k, c in enumerate(centers)
            ]
        )
    return learned


def config(arm, centers):
    return {} if arm == "control" else {"discovery": {"method": arm, "centers": centers}}


def train(root, states, jobs):
    root.mkdir(exist_ok=True, parents=True)
    sample = probe(root, states)
    dest = root / "learning"
    z.save(dest / "observations.json.gz", sample)
    centers = discover(sample)
    z.save(dest / "centers.json", centers)
    print("goals", [[c["value"] for c in row if c["goal"]] for row in centers], flush=True)
    parents = old.parents(states)

    def one(i, arm):
        folder = root / "chunks" / arm
        folder.mkdir(exist_ok=True, parents=True)
        result, records = f.advance(
            folder,
            i,
            parents[i],
            END,
            BATCH,
            prayer=old.MEASURE,
            experiment=config(arm, centers),
            transfer=True,
        )
        z.save(dest / arm / f"extensions-{i}.json.gz", records)
        z.save(dest / arm / f"resume-{i}.json.gz", result)
        print("complete", i, arm, flush=True)
        return result["model"]

    with ThreadPoolExecutor(max_workers=jobs) as executor:
        tasks = {(i, a): executor.submit(one, i, a) for i in range(5) for a in ARMS}
        for a in ARMS:
            z.save(dest / f"{a}.json.gz", [tasks[i, a].result() for i in range(5)])


def verify(dest):
    sample = z.read(dest / "observations.json.gz")
    centers = discover(sample)
    if centers != z.read(dest / "centers.json"):
        raise ValueError("Discovered clusters changed")
    initial = old.prior.verify()["replicas"]
    summary = {
        "observationHash": z.digest(sample),
        "centers": z.digest(centers),
        "calibration": len(sample),
        "frames": sum(map(len, sample)),
        "arms": {},
    }
    initial_rows = {}
    for arm in ARMS:
        nets = z.read(dest / f"{arm}.json.gz")
        cfg = config(arm, centers)
        if len(nets) != 5:
            raise ValueError("Incomplete actor set")
        archive = []
        for i, parent in enumerate(initial):
            prev = parent["branches"]["plain"]["state"]
            records = z.read(dest / arm / f"extensions-{i}.json.gz")
            # Each optimizer step consumes eight fights. All three arms
            # must replay the same decisions up to the very first update.
            first_update = records[0]["rows"][:8]
            if first_update != initial_rows.setdefault(i, first_update):
                raise ValueError("Unmatched pre-update fights")
            for pos, r in zip(range(START, END, BATCH), records, strict=True):
                first = 3_740_000_000 + i * 1_000_000 + (pos - 768) // 2
                if (
                    r["previous"] != prev
                    or r.get("prayer") != old.MEASURE
                    or "system" in r
                    or r.get("configuration") != (z.digest(cfg) if cfg else None)
                ):
                    raise ValueError("Wrong discovery experiment")
                f.check_batch(r, 45000 + i, first, BATCH)
                old.prior.totals(r["rows"])
                prev = r["state"]
            digest = z.digest(nets[i])
            if records[-1]["checkpoint"] != digest:
                raise ValueError("Wrong learning checkpoint")
            old.check_state(z.read(dest / arm / f"resume-{i}.json.gz"), i, END, prev, digest)
            archive.append(
                {
                    "checkpoint": digest,
                    "records": z.digest(records),
                    "state": prev,
                    "starts": END - START,
                    "ticks": sum(r["ticks"] for r in records),
                    "timeouts": sum(r["timeouts"] for r in records),
                }
            )
        summary["arms"][arm] = archive
    return summary
