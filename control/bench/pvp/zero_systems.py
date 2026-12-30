"""Four matched learning-system studies with unchanged outcome scoring."""

import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory

import zero_followup as f
import zero_prayer as prior
from zero_followup import z

BASE = f.BASE.parent / "zero-systems"
ARMS = ("capacity", "diversity", "exploration", "credit")
START, END, BATCH = 5376, 7680, 768


def pool_weights():
    return [
        [r["checkpoint"] for r in f.originals()],
        z.read(f.BASE / "scaled.json.gz"),
        z.read(f.BASE / "long.json.gz"),
    ]


def rivals(pool, i):
    return [net for stage in pool for j, net in enumerate(stage) if i != j]


def parents(states):
    starts = []
    for i, m in enumerate(f.verify()["replicas"]):
        s = z.read(states / f"{i}-4608-768.json.gz")["state"]
        if (
            z.digest(s) != m["finalState"]
            or z.digest(s["model"]) != m["long"]
            or s["games"] != START
            or s["init"] != 45000 + i
        ):
            raise ValueError("Invalid parent state")
        starts.append(s)
    return starts


def config(name, pool, i):
    spec = {"system": name}
    if name == "diversity":
        spec["rivals"] = rivals(pool, i)
    return spec


def calibrate(states, jobs=5):
    initial = parents(states)[0]
    pool = pool_weights()

    def one(name):
        spec = {
            "method": "imitation",
            "population": 1,
            "init": 45000,
            "generation": 64,
            "demonstrations": 0,
            "resumeRL": initial,
        }
        if name != "plain":
            spec.update(config(name, pool, 0))
        with TemporaryDirectory(dir=states.parent) as tmp:
            net, rows = f.rollout(Path(tmp) / "engine", *z.fixtures(3900002304, 64), spec)
        print(name, len(rows), len(net["checkpoint"]["weights"]), net["rollout"]["games"], flush=True)
        return name, (net, rows)

    with ThreadPoolExecutor(max_workers=jobs) as workers:
        trials = dict(workers.map(one, ("plain", *ARMS)))
    ref = trials["plain"][1]
    old = z.read(prior.BASE / "extensions.json.gz")["plain"][0][0]["rows"][:64]
    for row in old:
        del row["training"]["prayer"]
    if (
        ref != old
        or trials["capacity"][1][:8] != ref[:8]
        or trials["diversity"][1][:16] != ref[:16]
        or trials["exploration"][1][:8] == ref[:8]
        or trials["credit"][1][:8] != ref[:8]
        or len({z.digest(net["checkpoint"]) for net, _ in trials.values()}) != 5
    ):
        raise ValueError("Calibration divergence")
    return {
        name: {"checkpoint": z.digest(net["checkpoint"]), "starts": z.digest(rows)}
        for name, (net, rows) in trials.items()
    }


def train(root, states, jobs):
    starts = parents(states)
    pool = pool_weights()

    def run(pair):
        i, arm = pair
        path = root / arm
        path.mkdir(parents=True, exist_ok=True)
        result = f.advance(path, i, starts[i], END, BATCH, experiment=config(arm, pool, i))
        print(f"Completed {arm} {i}", flush=True)
        return (arm, i), (result[0]["model"], result[1])

    with ThreadPoolExecutor(max_workers=jobs) as workers:
        return dict(workers.map(run, [(i, arm) for i in range(5) for arm in ARMS]))


def audit_run(i, arm, chunks, weights, initial, pool, control):
    """Check the identities, training sequence, and order of every opponent draw."""
    prev = initial
    if len(chunks) != 3:
        raise ValueError("Expected three continuation batches")
    exposure = [0] * 12
    expected = z.digest(config(arm, pool, i))
    for j, r in enumerate(chunks):
        first = 3900002304 + i * 1000000 + j * 384
        f.check_batch(r, 45000 + i, first, BATCH)
        if (
            r.get("system") != arm
            or r["previous"] != prev
            or r.get("configuration") != expected
            or "prayer" in r
        ):
            raise ValueError("Mismatched learner state or configuration")
        prev = r["state"]
        for k, (row, before) in enumerate(zip(r["rows"], control[j]["rows"], strict=True)):
            t = row["training"]
            if row["seed"] != before["seed"] or "prayer" in t:
                raise ValueError("Changed starts or unexpected labels")
            if arm == "diversity" and t["opponent"] == "archive":
                index = t["rivalIndex"]
                if type(index) is not int or not 0 <= index < 12:
                    raise ValueError("Bad diversity index")
                exposure[index] += 1
            elif "rivalIndex" in t:
                raise ValueError("Unexpected rival override")
            # Training updates occur after eight games. Archive draws begin at 16.
            prefix = {"capacity": 8, "diversity": 16, "credit": 8, "exploration": 0}[arm]
            if j == 0 and k < prefix:
                saved = {**before, "training": {k: v for k, v in before["training"].items() if k != "prayer"}}
                if saved != row:
                    raise ValueError("Diverged before intervention")

    if arm == "diversity" and (sum(exposure) != 576 or min(exposure) == 0):
        raise ValueError("Missing cross-lineage opponent")
    if (
        set(weights) != {"version", "weights"}
        or weights["version"] != ("zero-48" if arm == "capacity" else "zero-1")
        or len(weights["weights"]) != (5301 if arm == "capacity" else 2085)
        or z.digest(weights) != chunks[-1]["checkpoint"]
    ):
        raise ValueError("Wrong evaluation model")
    evidence = {
        "extensions": z.digest(chunks),
        "state": prev,
        "ticks": sum(c["ticks"] for c in chunks),
        "timeouts": sum(c["timeouts"] for c in chunks),
        "parameters": len(weights["weights"]),
    }
    if arm == "diversity":
        evidence["rivals"] = [
            {"checkpoint": z.digest(net), "starts": count}
            for net, count in zip(rivals(pool, i), exposure, strict=True)
        ]
    return evidence


def manifest(dest):
    previous = prior.verify()
    old = z.read(prior.BASE / "extensions.json.gz")["plain"]
    weights = {arm: z.read(dest / f"{arm}.json.gz") for arm in ARMS}
    records = z.read(dest / "extensions.json.gz")
    if set(records) != set(ARMS) or any(len(v) != 5 for v in [*weights.values(), *records.values()]):
        raise ValueError("Missing experiments or models")
    pool = pool_weights()
    entries = []
    for i, m in enumerate(previous["replicas"]):
        rep = {k: m[k] for k in ("init", "initialState", "long", "plain")}
        rep["branches"] = {}
        for arm in ARMS:
            rep[arm] = z.digest(weights[arm][i])
            rep["branches"][arm] = audit_run(
                i, arm, records[arm][i], weights[arm][i], m["initialState"], pool, old[i]
            )
        entries.append(rep)

    totals = {a: {k: sum(r["branches"][a][k] for r in entries) for k in ("ticks", "timeouts")} for a in ARMS}
    return {
        "start": START,
        "end": END,
        "additionalStarts": len(ARMS) * 5 * (END - START),
        "chunk": BATCH,
        "temperature": 1.25,
        "opponentStages": [768, 3072, 5376],
        "creditRate": 0.02,
        "totals": totals,
        "replicas": entries,
    }


def publish(results, dest):
    if (dest / "referee").exists():
        raise ValueError("Refusing to change evaluated models")
    data = {}
    for arm in ARMS:
        z.save(dest / f"{arm}.json.gz", [results[arm, i][0] for i in range(5)])
        data[arm] = [results[arm, i][1] for i in range(5)]
    z.save(dest / "extensions.json.gz", data)
    summary = manifest(dest)
    (dest / "training.json").write_text(json.dumps(summary, indent=2) + "\n")
    return summary


def verify(dest=BASE):
    m = manifest(dest)
    if m != z.read(dest / "training.json"):
        raise ValueError("Training evidence changed")
    return m


def check_states(root):
    """Check the resumable state of every batch, including optimizer dimensions."""
    for i in range(5):
        for arm in ARMS:
            for pos in range(START, END, BATCH):
                data = z.read(root / arm / f"{i}-{pos}-{BATCH}.json.gz")
                state = data["state"]
                step = pos + BATCH
                adam = state["optimizer"]
                width = len(state["model"]["weights"])
                if (
                    state["system"] != arm
                    or state["games"] != step
                    or state["draws"] != step // 4
                    or adam["t"] != step // 8
                    or len(state["hall"]) != 32
                    or state["init"] != 45000 + i
                    or width != len(adam["m"])
                    or width != len(adam["v"])
                    or z.digest(state) != data["receipt"]["state"]
                    or z.digest(state["model"]) != data["receipt"]["checkpoint"]
                ):
                    raise ValueError("Bad saved learner state")
                if arm == "credit":
                    if [len(row) for row in state["critic"]] != [65, 65]:
                        raise ValueError("Missing credit baseline")
                elif "critic" in state:
                    raise ValueError("Unexpected value model")


def run(root, states, jobs):
    dest = root / "zero-systems"
    if (dest / "referee").exists():
        raise ValueError("Use a fresh output path for an evaluated study")
    root.mkdir(parents=True, exist_ok=True)
    if states is None:
        work = root / "parent"
        work.mkdir(exist_ok=True)
        if f.run(work, min(5, jobs), START, BATCH) != f.verify():
            raise ValueError("Unable to reconstruct the five original learners")
        states = work / "chunks"
    calibration = calibrate(states, min(5, jobs))
    if calibration != z.read(BASE / "calibration.json"):
        raise ValueError("Calibration replay changed")
    results = train(root, states, jobs)
    check_states(root)
    z.save(dest / "calibration.json", calibration)
    return publish(results, dest)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--run", type=Path, help="Train or resume in scratch. Omit to verify published results."
    )
    parser.add_argument("--states", type=Path, help="Use verified chunks from zero_followup.py")
    parser.add_argument("--jobs", type=int, choices=range(1, 8), default=5)
    args = parser.parse_args()
    if args.states and not args.run:
        parser.error("--states requires --run")
    out = (
        run(args.run.resolve(), args.states.resolve() if args.states else None, args.jobs)
        if args.run
        else verify()
    )
    print(out["additionalStarts"], out["totals"])
