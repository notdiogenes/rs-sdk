"""Continue matched Plain states under joint or single-mode self-play locally."""

import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import zero_population as p
import zero_population_exposure as exposure
from zero_population import BATCH, END, EPOCH, STAGES, START, N, old, z

BASE = p.BASE.parent / "zero-specialist"
ARMS = {"escape": "escape", "deathmatch": "deathmatch", "joint": None}


def stage(arm, budget):
    return arm + budget.capitalize()


def advance(folder, arm, i, state, pool, digest, groups, ledger):
    mode = ARMS[arm]
    result, records = p.advance(folder, i, state, pool, digest, groups, ledger, mode=mode)
    if mode:
        unused = int(mode == "escape")
        if result["baseline"][unused] != state["baseline"][unused]:
            raise ValueError("Unused mode was updated")
    else:
        reference = z.read(p.BASE / f"extensions-{i}.json.gz")
        offset = (state["games"] - START) // BATCH
        if records != reference[offset : offset + len(records)]:
            raise ValueError("Joint control failed exact replication")
    print("verified", arm, i, result["games"], flush=True)
    return result


def train(root, states, jobs):
    parents = old.parents(states)
    founders, _ = p.founders()
    probes = p.profile(founders)
    if probes != z.read(p.BASE / "founders.json.gz"):
        raise ValueError("Founder fingerprints changed")
    learners = {arm: list(parents) for arm in ARMS}
    pools = {arm: list(founders) for arm in ARMS}
    profiles = {arm: list(probes) for arm in ARMS}
    ledgers = {arm: [[] for _ in parents] for arm in ARMS}
    for arm in ARMS:
        (root / "chunks" / arm).mkdir(parents=True, exist_ok=True)

    with ThreadPoolExecutor(max_workers=jobs) as executor:
        for pos in range(START, END, EPOCH):
            groups = {a: p.groups(profiles[a]) for a in ARMS}
            hashes = {a: z.digest(pools[a]) for a in ARMS}
            for a in ARMS:
                for ledger in ledgers[a]:
                    ledger.extend([0, 0] for _ in range(len(pools[a]) - len(ledger)))
            print("window", pos, "pool", len(pools["joint"]), flush=True)
            # Interleave arms across a bounded number of engines. Never exchange models.
            tasks = {
                (a, i): executor.submit(
                    advance,
                    root / "chunks" / a,
                    a,
                    i,
                    learners[a][i],
                    pools[a],
                    hashes[a],
                    groups[a],
                    ledgers[a][i],
                )
                for i in range(N)
                for a in ARMS
            }
            for a in ARMS:
                learners[a] = [tasks[a, i].result() for i in range(N)]
                cohort = [s["model"] for s in learners[a]]
                pools[a].extend(cohort)
                profiles[a].extend(p.profile(cohort))
            print("frozen", pos + EPOCH, flush=True)


def baselines():
    """Replay the two running reward averages from the original training rows."""
    pilot = p.f.originals()
    follow = z.read(p.f.BASE / "extensions.json.gz")
    plain = z.read(old.prior.BASE / "extensions.json.gz")["plain"]
    baselines = []
    for i in range(N):
        rows = pilot[i]["rows"][256:] + [row for chunk in follow[i] + plain[i] for row in chunk["rows"]]
        if len(rows) != START:
            raise ValueError("Missing initial training history")
        baseline = [0.5, 0.5]
        replay(baseline, rows, None)
        baselines.append(baseline)
    return baselines


def replay(baseline, rows, mode):
    for j, row in enumerate(rows):
        dm = int((mode or z.CELLS[j // 2 % 4]).startswith("deathmatch"))
        baseline[dm] += 0.05 * (row["training"]["score"] - baseline[dm])


def summary(dest, archives):
    if archives["joint"] != z.read(p.BASE / "training.json"):
        raise ValueError("Joint run differs from the previous population run")
    initial = baselines()
    replicas = []
    for i, parent in enumerate(archives["joint"]["replicas"]):
        record = {"init": parent["init"], "plain": parent["plain"]}
        for arm, mode in ARMS.items():
            branch = archives[arm]["replicas"][i]
            if branch["initialState"] != parent["initialState"] or branch["plain"] != parent["plain"]:
                raise ValueError("Unmatched starting state")
            baseline = initial[i].copy()
            for batch in z.read(dest / arm / f"extensions-{i}.json.gz"):
                replay(baseline, batch["rows"], mode)
            if baseline != z.read(dest / arm / f"resume-{i}.json.gz")["baseline"]:
                raise ValueError("Mode-specific reward history diverged")
            for label in STAGES:
                record[stage(arm, label)] = branch[label]
        replicas.append(record)

    return {
        "start": START,
        **STAGES,
        "replicas": replicas,
        "training": {a: z.digest(archives[a]) for a in ARMS},
        **{key: sum(data[key] for data in archives.values()) for key in ("extraStarts", "ticks", "timeouts")},
    }


def exposure_table(dest):
    return exposure.compare([(a, dest / a) for a in ARMS])


def verify(dest=BASE):
    archives = {a: p.verify(dest / a, mode=m) for a, m in ARMS.items()}
    data = summary(dest, archives)
    if data != z.read(dest / "training.json"):
        raise ValueError("Specialist training evidence changed")
    if exposure_table(dest) != (dest / "exposure.csv").read_text():
        raise ValueError("Specialist exposure table changed")
    return data


def publish(root):
    dest = root / "zero-specialist"
    if (dest / "referee").exists():
        raise ValueError("Keep results with their original checkpoints")
    archives = {a: p.publish_chunks(root / "chunks" / a, dest / a, mode=m) for a, m in ARMS.items()}
    data = summary(dest, archives)
    (dest / "exposure.csv").write_text(exposure_table(dest))
    (dest / "training.json").write_text(json.dumps(data, indent=2) + "\n")
    return data


def run(root, states, jobs):
    if (root / "zero-specialist" / "referee").exists():
        raise ValueError("Use a fresh training directory")
    if states is None:
        states = old.recover_parents(root, jobs)
    train(root, states, jobs)
    return publish(root)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", type=Path, help="Create or resume in a scratch directory.")
    parser.add_argument("--states", type=Path, help="Plain training chunks from zero_prayer.py.")
    parser.add_argument("--jobs", type=int, choices=range(1, 9), default=5)
    args = parser.parse_args()
    if args.states and not args.run:
        parser.error("--states requires --run")
    stats = run(args.run.resolve(), args.states, args.jobs) if args.run else verify()
    print(stats["extraStarts"], "starts", stats["ticks"], "ticks", stats["timeouts"], "timeouts")
