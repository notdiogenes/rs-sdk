"""Persistent population continuation for the five Project Zero Plain policies."""

import argparse
import json
import random
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np

import zero_budget as old
from zero_budget import BATCH, END, STAGES, START, f, z

BASE = old.BASE.parent / "zero-population"
EPOCH = 5 * BATCH
N = 5
SOURCES = ("self", "peer", "coverage", "challenge")
PROBE = "04cede4e40d6ef5b498098a2cf83097f941385a21f6a1e82b1e9447f07fdb3ee"


def founders():
    pilot = z.read(z.BASE / "training.json.gz")
    pool = {}
    for method in ("pure", "evolution", "imitation"):
        pool[method] = [a["checkpoint"] for a in pilot if a["summary"]["method"] == method]
    for label in ("before", "scaled", "long"):
        pool[label] = z.read(f.BASE / f"{label}.json.gz")
    pool["plain"] = z.read(old.prior.BASE / "plain.json.gz")
    nets = [net for cohort in pool.values() for net in cohort]
    if any(len(v) != N for v in pool.values()) or len(set(map(z.digest, nets))) != len(nets):
        raise ValueError("Missing or repeated founder")
    return nets, list(pool)


def profile(nets):
    sequences = z.read(BASE / "probes.json.gz")
    if z.digest(sequences) != PROBE:
        raise ValueError("Changed population observations")
    raw = subprocess.check_output(
        ["bun", str(BASE.parent / "zero_population_probe.ts")],
        input=json.dumps({"sequences": sequences, "pool": nets}).encode(),
    )
    return json.loads(raw)


def groups(profiles):
    """Eight farthest-first representatives, then nearest by summed L1 distance."""
    a = np.asarray(profiles, dtype=np.int32)
    if a.shape != (len(profiles), 64 * 21) or len(a) < 8:
        raise ValueError("Invalid population fingerprint")
    distances = np.stack([np.abs(a - row).sum(axis=1) for row in a])
    centers = [int(distances.sum(axis=0).argmin())]
    while len(centers) < 8:
        nearest = distances[centers].min(axis=0)
        if not nearest.max():
            raise ValueError("Insufficient distinct behaviors")
        centers.append(int(nearest.argmax()))
    label = distances[centers].argmin(axis=0)
    return [np.flatnonzero(label == j).tolist() for j in range(8)]


def plan(i, start, clusters, ledger):
    """One update per source per 32 starts. Each pair keeps both seats."""
    rng = random.Random(235_000_000 + 10 * start + i)
    size = sum(map(len, clusters))
    peers = [size - N + j for j in range(N) if j != i]
    # Uniform sampling within each behavior group. Downweight easy opponents
    # on the challenge draws using only this learner's previous training scores.
    weights = [((2 + loss) / (4 + count)) ** 2 for count, loss in ledger]
    if size != len(weights):
        raise ValueError("Incomplete population ledger")
    result, schedule = [], []
    for cycle in range(BATCH // 32):
        sources = list(SOURCES)
        rng.shuffle(sources)
        schedule.extend(sources)
        for kind in sources:
            if kind == "self":
                result.extend([-1] * 4)
            elif kind == "peer":
                result.extend(rng.sample(peers, 4))
            elif kind == "challenge":
                result.extend(rng.choices(range(size), weights, k=4))
            else:
                if cycle % 2 == 0:
                    order = rng.sample(clusters, len(clusters))
                result.extend(rng.choice(c) for c in order[4 * (cycle % 2) : 4 * (cycle % 2) + 4])
    return result, schedule


def record(ledger, r, pairs):
    for j, row in enumerate(r["rows"]):
        index = pairs[j // 2]
        if index >= 0:
            ledger[index][0] += 1
            ledger[index][1] += 1 - row["training"]["score"]


def check(r, i, pos, prev, pairs, sources, pool_hash, *, mode=None):
    first = 3_900_000_000 + i * 1_000_000 + (pos - 768) // 2
    if (
        r["previous"] != prev
        or r.get("mode") != mode
        or r.get("prayer") != old.MEASURE
        or r.get("pool") != pool_hash
        or r.get("pairs") != pairs
        or r.get("sources") != sources
        or "system" in r
        or "configuration" in r
    ):
        raise ValueError("Population history or sampling changed")
    f.check_batch(r, 45000 + i, first, BATCH, population_pairs=pairs, mode=mode)
    old.prior.totals(r["rows"])


def fixtures(first, count, mode):
    """Keep all seeds, levels and seats, changing only the specialist's mode."""
    games, nets = z.fixtures(first, count)
    if mode is None:
        return games, nets
    if mode not in ("escape", "deathmatch"):
        raise ValueError("Unknown specialist")
    dm = mode == "deathmatch"
    templates = games[:8]
    for j, game in enumerate(games):
        choice = templates[4 * (j // 4 % 2) + 2 * dm + j % 2]
        if (
            choice["side"] != j % 2
            or choice["safety"] != 50
            or any(k["deathmatch"] != dm or k["studyLevel"] != (30, 22)[j // 4 % 2] for k in choice["gear"])
        ):
            raise ValueError("Specialist schedule changed")
        games[j] = dict(choice, seed=game["seed"])
    return games, nets


def advance(folder, i, state, pool, pool_hash, clusters, ledger, *, mode=None):
    first_game = state["games"]
    batches = []
    for pos in range(first_game, first_game + EPOCH, BATCH):
        pairs, sources = plan(i, pos, clusters, ledger)
        path = folder / f"{i}-{pos}.json.gz"
        prev = z.digest(state)
        if path.exists():
            cached = z.read(path)
            state, r = cached["state"], cached["receipt"]
        else:
            first = 3_900_000_000 + i * 1_000_000 + (pos - 768) // 2
            cfg = {
                "init": 45000 + i,
                "method": "imitation",
                "population": 1,
                "demonstrations": 0,
                "generation": 64,
                "resumeRL": state,
                "prayer": old.MEASURE,
                "populationPlan": {"pool": pool, "pairs": pairs},
            }
            with TemporaryDirectory(dir=folder) as tmp:
                net, rows = f.rollout(Path(tmp) / "engine", *fixtures(first, BATCH, mode), cfg)
            state = net["rollout"]
            r = {
                "first": first,
                "count": BATCH,
                "init": 45000 + i,
                "previous": prev,
                "state": z.digest(state),
                "checkpoint": z.digest(net["checkpoint"]),
                "prayer": old.MEASURE,
                "pool": pool_hash,
                "pairs": pairs,
                "sources": sources,
                "rows": rows,
                "history": net["history"],
                "ticks": sum(v["ticks"] for v in rows),
                "timeouts": sum(v["training"]["timeout"] for v in rows),
            }
            if mode is not None:
                r["mode"] = mode
        old.check_state(state, i, pos + BATCH, r["state"], r["checkpoint"])
        check(r, i, pos, prev, pairs, sources, pool_hash, mode=mode)
        if not path.exists():
            temp = path.with_suffix(".tmp.gz")
            z.save(temp, {"state": state, "receipt": r})
            temp.replace(path)
        record(ledger, r, pairs)
        batches.append(r)
        print("learner", i, pos + BATCH, r["ticks"], r["timeouts"], flush=True)
    return state, batches


def train(root, states, jobs):
    folder = root / "chunks"
    folder.mkdir(exist_ok=True, parents=True)
    pool, _ = founders()
    profiles = profile(pool)
    if profiles != z.read(BASE / "founders.json.gz"):
        raise ValueError("Founder behavior changed")
    learners = old.parents(states)
    ledgers = [[] for _ in learners]
    for pos in range(START, END, EPOCH):
        for ledger in ledgers:
            ledger.extend([0, 0] for _ in range(len(pool) - len(ledger)))
        clusters = groups(profiles)
        digest = z.digest(pool)
        print("population", pos, len(pool), list(map(len, clusters)), flush=True)
        with ThreadPoolExecutor(max_workers=jobs) as executor:
            tasks = [
                executor.submit(advance, folder, i, learner, pool, digest, clusters, ledgers[i])
                for i, learner in enumerate(learners)
            ]
            learners = [task.result()[0] for task in tasks]
        cohort = [s["model"] for s in learners]
        pool.extend(cohort)
        profiles.extend(profile(cohort))
        for label, games in STAGES.items():
            if pos + EPOCH == games:
                freeze(root / "zero-population", games, cohort)
                print("frozen", label, z.digest(cohort), flush=True)
    return profiles


def snapshots(dest, games):
    name = next((k for k, n in STAGES.items() if n == games), f"pool-{games}")
    return dest / f"{name}.json.gz"


def freeze(dest, games, nets):
    path = snapshots(dest, games)
    if path.exists():
        if z.read(path) != nets:
            raise ValueError("Previously frozen pool changed")
        return
    temp = path.with_suffix(".tmp.gz")
    z.save(temp, nets)
    temp.replace(path)


def manifest(dest, *, mode=None):
    parents = old.prior.verify()["replicas"]
    replicas = [
        {"init": 45000 + i, "plain": p["plain"], "initialState": p["branches"]["plain"]["state"]}
        for i, p in enumerate(parents)
    ]
    records = [z.read(dest / f"extensions-{i}.json.gz") for i in range(N)]
    pool, labels = founders()
    initial = len(pool)
    epochs = []
    for pos in range(START, END, EPOCH):
        nets = z.read(snapshots(dest, pos + EPOCH))
        if len(nets) != N:
            raise ValueError("Incomplete population snapshot")
        pool.extend(nets)
    hashes = list(map(z.digest, pool))
    if len(set(hashes)) != len(pool) or any(len(c) != (END - START) // BATCH for c in records):
        raise ValueError("Repeated checkpoint or incomplete training")
    profiles = profile(pool)
    if profiles[:initial] != z.read(BASE / "founders.json.gz"):
        raise ValueError("Founder behavior changed")
    ledgers = [[] for _ in range(N)]
    previous = [r["initialState"] for r in replicas]
    for epoch, pos in enumerate(range(START, END, EPOCH)):
        size = initial + N * epoch
        digest = z.digest(pool[:size])
        clusters = groups(profiles[:size])
        counts = {k: [0] * size for k in SOURCES[1:]}
        start = (pos - START) // BATCH
        for i, ledger in enumerate(ledgers):
            ledger.extend([0, 0] for _ in range(size - len(ledger)))
            for j in range(start, start + EPOCH // BATCH):
                batch = records[i][j]
                at = START + j * BATCH
                pairs, sources = plan(i, at, clusters, ledger)
                check(batch, i, at, previous[i], pairs, sources, digest, mode=mode)
                record(ledger, batch, pairs)
                for k, index in enumerate(pairs):
                    if index >= 0:
                        counts[sources[k // 4]][index] += 2
                previous[i] = batch["state"]
            if batch["checkpoint"] != hashes[size + i]:
                raise ValueError("Stored snapshot disagrees with training")
            for label, games in STAGES.items():
                if games == pos + EPOCH:
                    replicas[i][label] = hashes[size + i]
                    replicas[i][label + "State"] = previous[i]
        if any(sum(draws) != N * EPOCH // 4 for draws in counts.values()):
            raise ValueError("Unbalanced opponent sources")
        epochs.append(
            {"start": pos, "pool": digest, "size": size, "groups": clusters, "startsByIndex": counts}
        )
    for i, (r, chunks) in enumerate(zip(replicas, records, strict=True)):
        old.check_state(z.read(dest / f"resume-{i}.json.gz"), i, END, previous[i], r["quadruple"])
        r.update(
            extensions=z.digest(chunks),
            ticks=sum(c["ticks"] for c in chunks),
            timeouts=sum(c["timeouts"] for c in chunks),
        )
    for ledger in ledgers:
        ledger.extend([0, 0] for _ in range(len(pool) - len(ledger)))
    return dict(
        start=START,
        **STAGES,
        batch=BATCH,
        epoch=EPOCH,
        extraStarts=(END - START) * N,
        ticks=sum(r["ticks"] for r in replicas),
        timeouts=sum(r["timeouts"] for r in replicas),
        replicas=replicas,
        founders=labels,
        observations=PROBE,
        profiles=z.digest(profiles),
        checkpoints=hashes,
        epochs=epochs,
        finalRecords=ledgers,
    )


def verify(dest=BASE, *, mode=None):
    data = manifest(dest, mode=mode)
    if data != z.read(dest / "training.json"):
        raise ValueError("Persistent population evidence changed")
    return data


def publish(root):
    return publish_chunks(root / "chunks", root / "zero-population")


def publish_chunks(folder, dest, *, mode=None):
    if (dest / "referee").exists():
        raise ValueError("Keep results with their original checkpoints")
    snapshots_by_time = {pos: [] for pos in range(START + EPOCH, END + 1, EPOCH)}
    for i in range(N):
        receipts = []
        for pos in range(START, END, BATCH):
            data = z.read(folder / f"{i}-{pos}.json.gz")
            state, r = data["state"], data["receipt"]
            old.check_state(state, i, pos + BATCH, r["state"], r["checkpoint"])
            receipts.append(r)
            if pos + BATCH in snapshots_by_time:
                snapshots_by_time[pos + BATCH].append(state["model"])
        z.save(dest / f"extensions-{i}.json.gz", receipts)
        z.save(dest / f"resume-{i}.json.gz", state)
    for pos, nets in snapshots_by_time.items():
        freeze(dest, pos, nets)
    data = manifest(dest, mode=mode)
    (dest / "training.json").write_text(json.dumps(data, indent=2) + "\n")
    return data


def reproduce_probe(states):
    """Recreate a fixed observation bank from already-counted Plain starts."""
    s = z.read(states / "0-6144-768.json.gz")["state"]
    reference = z.read(old.prior.BASE / "extensions.json.gz")["plain"][0][-1]
    spec = {
        "init": s["init"],
        "method": "imitation",
        "population": 1,
        "demonstrations": 0,
        "generation": 64,
        "resumeRL": s,
        "prayer": old.MEASURE,
        "recordInputs": True,
    }
    with TemporaryDirectory(dir=states.parent) as tmp:
        net, rows = f.rollout(Path(tmp) / "engine", *z.fixtures(reference["first"], 64), spec)
    if rows != reference["rows"][:64] or z.digest(net["observations"]) != PROBE:
        raise ValueError("Observation replay diverged")


def restore(dest=BASE, *, mode=None):
    """Restore the complete pool and per-learner history for the next refresh."""
    data = verify(dest, mode=mode)
    pool, _ = founders()
    for pos in range(START + EPOCH, END + 1, EPOCH):
        pool.extend(z.read(snapshots(dest, pos)))
    learners = [z.read(dest / f"resume-{i}.json.gz") for i in range(N)]
    return learners, pool, groups(profile(pool)), data["finalRecords"]


def run(root, states, jobs):
    if (root / "zero-population" / "referee").exists():
        raise ValueError("Choose a fresh output directory")
    if states is None:
        states = old.recover_parents(root, jobs)
    reproduce_probe(states)
    train(root, states, jobs)
    return publish(root)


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
