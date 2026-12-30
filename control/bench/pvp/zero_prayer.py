"""Continue five Project Zero replicas under three matched training conditions."""

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import zero_followup as f
from zero_followup import z

BASE = f.BASE.parent / "zero-prayer"
ARMS = {"plain": "measure", "drill": "drill", "prayer": "practice"}
START = 5376
BATCH = 768
END = 7680


def train(root, states, jobs=7):
    replicas = f.verify()["replicas"]
    parents = []
    for i, m in enumerate(replicas):
        state = z.read(states / f"{i}-4608-768.json.gz")["state"]
        if (
            z.digest(state) != m["finalState"]
            or z.digest(state["model"]) != m["long"]
            or state["games"] != START
            or state["init"] != 45000 + i
        ):
            raise ValueError("Unexpected starting model or optimizer")
        parents.append(state)

    def one(pair):
        i, arm = pair
        path = root / arm
        path.mkdir(parents=True, exist_ok=True)
        state, receipts = f.advance(path, i, parents[i], END, BATCH, prayer=ARMS[arm])
        print(f"Completed {arm} {i} at {state['games']}", flush=True)
        return (i, arm), (state["model"], receipts)

    with ThreadPoolExecutor(max_workers=jobs) as pool:
        return dict(pool.map(one, [(i, a) for i in range(5) for a in ARMS]))


def totals(rows):
    counts = {key: 0 for key in ("magic", "melee", "guardedMagic", "guardedMelee", "skipped")}
    for row in rows:
        data = row["training"]["prayer"]
        if (
            data.keys() != counts.keys()
            or any(type(n) is not int or n < 0 for n in data.values())
            or data["guardedMagic"] > data["magic"]
            or data["guardedMelee"] > data["melee"]
            or not data["skipped"] <= data["magic"] + data["melee"] <= row["ticks"]
        ):
            raise ValueError("Invalid incoming attack counts")
        for k in counts:
            counts[k] += data[k]
    return counts


def probe_summary(results):
    normal, plain, drill, prayer = [results[a] for a in ("off", *ARMS)]

    def unaudited(row):
        return {**row, "training": {k: v for k, v in row["training"].items() if k != "prayer"}}

    if (
        normal[0] != plain[0]
        or normal[1] != list(map(unaudited, plain[1]))
        or plain[1][:16] != drill[1][:16]
        or drill[1][:8] != prayer[1][:8]
        or drill[0]["checkpoint"] == prayer[0]["checkpoint"]
    ):
        raise ValueError("Calibration diverged before treatment or changed ordinary training")
    data = {}
    for key, (net, rows) in results.items():
        if len(rows) != 64 or any(r["seed"] != 3950000000 + j // 2 for j, r in enumerate(rows)):
            raise ValueError("Invalid calibration schedule")
        data[key] = {
            "state": z.digest(net["rollout"]),
            "unlabelledRows": z.digest(list(map(unaudited, rows))),
        }
        if key != "off":
            for opponent in ("self", "archive"):
                data[key][opponent] = totals(r for r in rows if r["training"]["opponent"] == opponent)
    return data


def manifest(dest):
    old = f.verify()
    records = z.read(dest / "extensions.json.gz")
    nets = {arm: z.read(dest / f"{arm}.json.gz") for arm in ARMS}
    if set(records) != set(ARMS) or any(len(a) != 5 for a in [*nets.values(), *records.values()]):
        raise ValueError("Expected all arms and five replicas")
    checked = []
    for i, m in enumerate(old["replicas"]):
        replica = {"init": 45000 + i, "long": m["long"], "initialState": m["finalState"], "branches": {}}
        outputs = {}
        for arm, mode in ARMS.items():
            chunks = records[arm][i]
            prev = m["finalState"]
            if len(chunks) != 3:
                raise ValueError("Missing batches")
            for j, batch in enumerate(chunks):
                f.check_batch(batch, 45000 + i, m["first"] + (START - 768 + j * BATCH) // 2, BATCH)
                if batch["previous"] != prev or batch.get("prayer") != mode:
                    raise ValueError("Mismatched arm or state")
                prev = batch["state"]
            replica[arm] = z.digest(nets[arm][i])
            if chunks[-1]["checkpoint"] != replica[arm]:
                raise ValueError("Weights out of sync with training")
            rows = outputs[arm] = [row for chunk in chunks for row in chunk["rows"]]
            stats = {
                o: totals(row for row in rows if row["training"]["opponent"] == o)
                for o in ("self", "archive")
            }
            replica["branches"][arm] = {
                **stats,
                "state": prev,
                "extensions": z.digest(chunks),
                "ticks": sum(c["ticks"] for c in chunks),
                "timeouts": sum(c["timeouts"] for c in chunks),
            }

        if (
            outputs["plain"][:16] != outputs["drill"][:16]
            or outputs["drill"][:8] != outputs["prayer"][:8]
            or len({replica[k] for k in ["long", *ARMS]}) != 4
        ):
            raise ValueError("Mismatched pre-treatment fights or duplicate checkpoint")
        checked.append(replica)
    arms = {}
    for arm in ARMS:
        parts = [r["branches"][arm] for r in checked]
        arms[arm] = {o: {k: sum(p[o][k] for p in parts) for k in parts[0][o]} for o in ("self", "archive")}
        arms[arm].update({k: sum(p[k] for p in parts) for k in ("ticks", "timeouts")})
    return {
        "start": START,
        "end": END,
        "batch": BATCH,
        "extraStarts": (END - START) * 5 * len(ARMS),
        "archiveCastLogitIncrease": 4,
        "protectionWeight": 0.25,
        "totals": arms,
        "replicas": checked,
    }


def publish(results, dest):
    import json

    if (dest / "referee").exists():
        raise ValueError("Referee output already exists")
    records = {}
    for arm in ARMS:
        z.save(dest / f"{arm}.json.gz", [results[i, arm][0] for i in range(5)])
        records[arm] = [results[i, arm][1] for i in range(5)]
    z.save(dest / "extensions.json.gz", records)
    data = manifest(dest)
    (dest / "training.json").write_text(json.dumps(data, indent=2) + "\n")
    return data


def calibrate(states, jobs):
    from tempfile import TemporaryDirectory

    state = z.read(states / "0-4608-768.json.gz")["state"]
    if z.digest(state) != f.verify()["replicas"][0]["finalState"]:
        raise ValueError("Wrong calibration parent")

    def probe(arm):
        spec = {
            "init": 45000,
            "method": "imitation",
            "population": 1,
            "demonstrations": 0,
            "generation": 64,
            "resumeRL": state,
        }
        if arm != "off":
            spec["prayer"] = ARMS[arm]
        with TemporaryDirectory(dir=states.parent) as tmp:
            return arm, f.rollout(Path(tmp) / "engine", *z.fixtures(3950000000, 64), spec)

    with ThreadPoolExecutor(max_workers=min(jobs, 4)) as pool:
        data = probe_summary(dict(pool.map(probe, ["off", *ARMS])))
    if data != z.read(BASE / "calibration.json"):
        raise ValueError("Training calibration changed")
    return data


def verify(dest=BASE):
    data = manifest(dest)
    if data != z.read(dest / "training.json"):
        raise ValueError("Training evidence changed")
    return data


def run(root, states, jobs):
    import json

    root.mkdir(parents=True, exist_ok=True)
    dest = root / "zero-prayer"
    if (dest / "referee").exists():
        raise ValueError("Use fresh output for a new study")
    if states is None:
        prior = root / "prior"
        prior.mkdir(exist_ok=True)
        if f.run(prior, jobs, START, BATCH) != f.verify():
            raise ValueError("Could not reproduce the five parent trajectories")
        states = prior / "chunks"
    data = calibrate(states, jobs)
    results = train(root, states, jobs)
    (root / "zero-prayer").mkdir(exist_ok=True)
    (dest / "calibration.json").write_text(json.dumps(data, indent=2) + "\n")
    return publish(results, dest)


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--run", type=Path, help="Create or resume three training arms in a scratch directory."
    )
    parser.add_argument(
        "--states", type=Path, help="Reuse the verified chunk directory from zero_followup.py."
    )
    parser.add_argument("--jobs", type=int, choices=range(1, 9), default=5)
    args = parser.parse_args()
    if args.states and not args.run:
        parser.error("--states requires --run")
    summary = (
        run(args.run.resolve(), args.states.resolve() if args.states else None, args.jobs)
        if args.run
        else verify()
    )
    print(
        summary["extraStarts"],
        "fights",
        sum(a["ticks"] for a in summary["totals"].values()),
        "ticks",
        sum(a["timeouts"] for a in summary["totals"].values()),
        "timeouts",
    )
