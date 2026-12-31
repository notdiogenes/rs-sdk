"""Frozen checkpoints only. No trainer or policy selection in the Referee."""

import argparse
import gzip
import json
import tempfile
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

import v15_hierarchy_referee as hierarchy
import v15_logout_referee as prior
import v15_replay_referee as replay
from browser_qualifier import ROOT, bt, read, starts
from v15_logout_analysis import analyze

prev = prior.prev
OUT = ROOT / "v15-curiosity-referee"
FIRST = 4_294_630_000
DESIGN = {
    p: [(c, s - prior.FIRST + FIRST, n) for c, s, n in blocks]
    for p, blocks in prior.DESIGN.items()
}
MONITOR = bt.blocks(FIRST + 128, 8, ("deathmatch30", "deathmatch22"))
ARMS = ("curiosity", "control")
SOURCES = {
    "curiosity": ROOT / "v15-curiosity",
    "control": ROOT / "v15-curiosity-control",
}


def unpack(path):
    return json.loads(gzip.decompress(path.read_bytes()))


RESERVE = bt.blocks(FIRST + 128, 12, ("deathmatch30", "deathmatch22"))


def inspect(task, g, r):
    # Only a verified boundary exit in Deathmatch can quarantine a seed.
    if not g["mixed"]["verifyEscape"] and r["outcome"] == "exit":
        a = r["sample"]["full"]
        final = r["sample"]["frames"][-1][:4]
        if (
            (g["seed"], g["side"], g["candidate"], g["rival"])
            != (r["seed"], r["side"], r["arm"], r["rival"])
            or min(final[1], final[3]) >= 3520
            or any(r["dead"])
            or a["targetErrors"]
            or a.get("unconfirmed")
            or r["sample"]["rivalFull"]["targetErrors"]
        ):
            raise ValueError("Invalid exclusion")
        return {
            "invalid": True,
            "seed": r["seed"],
            "side": r["side"],
            "kit": task[1],
            "venue": task[2],
            "arm": r["arm"],
            "result": "exit",
            "ticks": r["ticks"],
            "final": final,
        }
    return prior.score(task, g, r)


def monitor(folder):
    parent, _, _ = hierarchy.audit()
    folder.mkdir(exist_ok=True, parents=True)

    def play(task):
        ck, venue = task
        configs = {}
        for arm in ARMS if ck != "step0" else ARMS[:1]:
            while ck not in (bank := read(SOURCES[arm] / "model.json")):
                time.sleep(2)
            if bank["step0"] != parent["step8"]:
                raise ValueError("Parent changed")
            configs[arm] = {
                "v14": parent["v14"],
                "step0": bank["step0"],
                "step8": bank[ck],
            }

        def schedule(*args):
            games = []
            for arm, model in configs.items():
                part, nets = prior.games_at(model, venue, *args)
                games.extend(dict(g, study=arm) for g in part)
            return games, nets

        rows = []
        with tempfile.TemporaryDirectory(dir=folder) as tmp:
            path, games = bt.batch(Path(tmp), "monitor", RESERVE, schedule, 2)
            with gzip.open(path) as f:
                for g, r in zip(games, map(json.loads, f), strict=True):
                    row = inspect(("standard", g["kit"], venue), g, r)
                    row.update(
                        study=g["study"],
                        arm=ck,
                        trial="monitor",
                        checkpoint=prev.digest(configs[g["study"]]["step8"]),
                    )
                    rows.append(row)
        (folder / f"{ck}-{venue}.gz").write_bytes(prior.compressed(rows))
        print(
            task, len(rows), [r["seed"] for r in rows if r.get("invalid")], flush=True
        )

    with ThreadPoolExecutor(max_workers=2) as pool:
        list(pool.map(play, [(ck, v) for ck in prior.CHECKPOINTS for v in prev.VENUES]))


def check_seeds(fresh):
    held = set(starts(QUALIFY))
    monitor = set(starts({"retention": RESERVE}))
    combined = held | monitor | fresh
    previous = {r["seed"] for r in unpack(hierarchy.SOURCE / "starts.json.gz")}
    previous.update(starts(hierarchy.DESIGN))
    previous.update(starts({"monitor": hierarchy.MONITOR}))
    previous.update(range(4186023004, 4186023008))
    if (
        len(fresh) != 112
        or len(held) != 132
        or len(monitor) != 24
        or len(combined) != 268
        or combined & previous
    ):
        raise ValueError("Fresh panels overlap")
    forbidden = set(hierarchy.REPLACEMENTS)
    for root in (*replay.SOURCES.values(), prev.SOURCE, prior.SOURCE):
        forbidden.update(r["seed"] for r in unpack(root / "starts.json.gz"))
    for study in (prior, replay):
        forbidden.update(starts(study.DESIGN))
        forbidden.update(starts({"monitor": study.MONITOR}))
    if combined & forbidden:
        raise ValueError("Earlier study overlap")
    prev.check_seeds(combined)
    return held


def audit():
    parent, _, _ = hierarchy.audit()
    prior_rows = unpack(prior.SOURCE / "starts.json.gz")
    archive = {
        (label, r["step"], replay.opening(r), r["branch"]): r
        for label, rows in (
            ("logout", prior_rows),
            ("matched", unpack(prev.SOURCE / "starts.json.gz")),
        )
        for r in rows
        if r["depth"] is None
    }
    banks = {}
    histories = {}
    fresh = {}
    for arm, root in SOURCES.items():
        report = read(root / "training.json")
        bank = read(root / "model.json")
        rows = unpack(root / "starts.json.gz")
        if (
            prev.old.sha((root / "starts.json.gz").read_bytes()) != report["sha256"]
            or prev.old.sha((root / "model.json").read_bytes()) != report["model"]
            or prev.old.sha((hierarchy.SOURCE / "model.json").read_bytes())
            != report["source"]
            or set(bank) != set(prior.CHECKPOINTS)
            or bank["step0"] != parent["step8"]
            or any(
                len(w) != 1812
                or w[:290] != bank["step0"][:290]
                or w[-2:] != [24, 0.45]
                or not np.isfinite(w).all()
                for w in bank.values()
            )
            or len(rows) != 4096
            or report["starts"] != 4096
        ):
            raise ValueError("Training provenance changed")
        fresh[arm] = replay.audit_training(
            rows, archive, 0xA52FB981 ^ 0x31415926 ^ 0x7D91257B
        )
        histories[arm] = rows
        banks[arm] = bank
    if fresh["curiosity"] != fresh["control"]:
        raise ValueError("Different fresh seeds")
    check_seeds(fresh["control"])

    def identity(r):
        return (
            r["step"],
            replay.opening(r),
            r["branch"],
            r.get("archive"),
            r.get("origin"),
            r["depth"],
            r["path"][0],
        )

    if any(
        identity(a) != identity(b)
        for a, b in zip(histories["curiosity"], histories["control"], strict=True)
    ):
        raise ValueError("Mismatched training schedules")
    return parent["v14"], banks, histories


# Two additional Deathmatch seeds per level. Select in seed order without
# considering outcomes except for structurally invalid boundary exits.
QUALIFY = {
    k: [(c, s, n + 2 if c.startswith("deathmatch") else n) for c, s, n in v]
    for k, v in DESIGN.items()
}


def qualify(folder):
    v14, banks, _ = audit()
    models = {
        "v14": v14,
        "step0": banks["curiosity"]["step0"],
        "step8": banks["curiosity"]["step8"],
        "control": banks["control"]["step8"],
    }
    folder.mkdir(exist_ok=True, parents=True)

    def play(task):
        panel = task[0]
        blocks = QUALIFY[panel]
        parts = [blocks[:2], blocks[2:]] if panel == "standard" else [blocks]
        rows = []
        for part in parts:
            with tempfile.TemporaryDirectory(dir=folder) as tmp:
                path, games = bt.batch(
                    Path(tmp),
                    "-".join(task),
                    part,
                    lambda *args: replay.schedule(
                        models, *task, *args, control="control"
                    ),
                    2,
                )
                with gzip.open(path) as src:
                    rows.extend(
                        inspect(task, g, r)
                        for g, r in zip(games, map(json.loads, src), strict=True)
                    )
        (folder / ("-".join(task) + ".json.gz")).write_bytes(prior.compressed(rows))
        print(
            task, len(rows), [r["seed"] for r in rows if r.get("invalid")], flush=True
        )

    # Run one panel at a time to bound scratch storage. Each batch uses two workers.
    for task in prev.tasks():
        play(task)


def select(rows, blocks, n, per_seed):
    """Rank by seed only, dropping any entire group containing a DM exit."""
    invalid = [r for r in rows if r.get("invalid")]
    rejected = {r["seed"] for r in invalid}
    chosen = set()
    schedule = []
    counts = Counter(r["seed"] for r in rows)
    for cell, start, size in blocks:
        seeds = list(range(start, start + size))
        if any(counts[s] != per_seed for s in seeds):
            raise ValueError("Missing paired records")
        eligible = [s for s in seeds if s not in rejected][:n]
        if len(eligible) != n:
            raise ValueError("Not enough valid seeds")
        chosen.update(eligible)
        schedule.extend((cell, s, 1) for s in eligible)
    if len(rows) != sum(b[2] for b in blocks) * per_seed or len(chosen) != n * len(
        blocks
    ):
        raise ValueError("Unexpected seed")
    return [r for r in rows if r["seed"] in chosen], schedule, invalid


def tracking(folder, banks):
    raw = [
        r
        for ck in prior.CHECKPOINTS
        for v in prev.VENUES
        for r in unpack(folder / f"{ck}-{v}.gz")
    ]
    rows, schedule, invalid = select(raw, RESERVE, 8, 17 * 8)
    scores = {}
    for arm in ARMS:
        part = [r for r in rows if r["study"] == arm or r["arm"] == "step0"]
        scores[arm] = prior.retention(part, banks[arm], schedule)
    return (
        rows,
        {
            "updates": scores,
            "seeds": 16,
            "starts": len(rows),
            "schedule": schedule,
            "invalid": invalid,
        },
        raw,
    )


def exploration(histories):
    goals = read(SOURCES["curiosity"] / "training.json")["goals"]
    cells = np.array(goals["cells"])
    initial = np.array(goals["initial"])
    rare = initial.argsort(kind="stable")[:12]

    def metrics(counts):
        p = counts[counts > 0] / counts.sum()
        return {
            "total": int(counts.sum()),
            "regions": len(p),
            "effective": float(np.exp(-p @ np.log(p))),
            "rare": int(counts[rare].sum()),
        }

    results = {}
    for arm, rows in histories.items():
        updates = []
        for step in range(1, 9):
            changes = np.array(
                [
                    d
                    for r in rows
                    if r["step"] == step
                    for _, _, d in r.get("segments", [])
                ]
            )
            z = np.clip(changes / goals["scale"], -4, 4)
            dist = ((z[:, None] - cells) ** 2).sum(axis=2)
            idx = dist.argmin(axis=1)
            if arm == "curiosity":
                ids = [
                    i for r in rows if r["step"] == step for i in r.get("regions", [])
                ]
                if len(ids) != len(idx) or np.any(
                    dist[np.arange(len(ids)), ids] > dist.min(axis=1) + 0.001
                ):
                    raise ValueError("Invalid novelty assignment")
            updates.append(np.bincount(idx, minlength=len(cells)))
        results[arm] = {
            "afterSharedBatch": metrics(sum(updates[1:])),
            "updates": [metrics(x) for x in updates],
        }
    return results


def benchmark(folder):
    raw = [
        r
        for task in prev.tasks()
        for r in unpack(folder / ("-".join(task) + ".json.gz"))
    ]
    dm = [r for r in raw if r.get("invalid") or r["role"] == "deathmatch"]
    rows, schedule, invalid = select(dm, QUALIFY["standard"][2:], 16, 32)
    rows.extend(r for r in raw if not r.get("invalid") and r["role"] != "deathmatch")
    design = dict(DESIGN, standard=DESIGN["standard"][:2] + schedule)
    if len(rows) != 7168:
        raise ValueError("Incorrect qualification budget")
    return rows, design, invalid, dm


def publish(folder):
    _, banks, histories = audit()
    tracked, monitor, raw = tracking(folder / "panel", banks)
    rows, design, invalid, dm = benchmark(folder / "ref")
    reports = {arm: read(root / "training.json") for arm, root in SOURCES.items()}
    digest = {arm: r["model"] for arm, r in reports.items()}
    baseline = {}
    contrasts = {}
    for arm, key in zip(ARMS, ("step8", "control"), strict=True):
        part = replay.subset(rows, "step0", key)
        prev.validate(part, design)
        baseline[arm] = prev.pooled(part)
        contrasts[arm] = analyze(histories[arm], part)
    part = replay.subset(rows, "control", "step8")
    results = {
        "models": digest,
        "starts": len(rows),
        "seeds": len(set(starts(design))),
        "design": design,
        "invalid": invalid,
        "trials": Counter(r["trial"] for r in rows),
        "sha256": prev.old.sha(prior.compressed(rows)),
        "vsParent": baseline,
        "vsControl": prev.pooled(part),
        "panels": prev.summary(part, design),
        "exploration": exploration(histories),
        "training": {k: replay.coverage(v) for k, v in histories.items()},
        "alignment": {
            k: hierarchy.alignment(v, reports[k]) for k, v in histories.items()
        },
    }
    monitor.update(models=digest, sha256=prev.old.sha(prior.compressed(tracked)))
    OUT.mkdir(exist_ok=True)
    omitted = {
        "monitor": [
            r for r in raw if r["seed"] not in set(starts({"m": monitor["schedule"]}))
        ],
        "qualification": [r for r in dm if r["seed"] not in set(starts(design))],
    }
    for name, data in (("monitor", tracked), ("starts", rows), ("unscored", omitted)):
        (OUT / (name + ".json.gz")).write_bytes(prior.compressed(data))
    for name, data in (
        ("qualification", results),
        ("retention", monitor),
        ("contrasts", contrasts),
    ):
        (OUT / (name + ".json")).write_text(
            json.dumps(data, indent=2, allow_nan=False) + "\n"
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    args = parser.parse_args()
    folder = args.folder.resolve()
    monitor(folder / "panel")
    qualify(folder / "ref")
    publish(folder)
