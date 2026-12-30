"""Frozen local v15 benchmark. All test branches run greedily, without trainer imports."""

import argparse
import gzip
import hashlib
import json
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from itertools import product
from pathlib import Path

import numpy as np

import aligned_arena_referee as arena
import browser_qualifier as fleet
import tide_referee as scoring
import unified_referee as baseline
import v14_study as prior
import v15_referee as old
import v15_sequence_duel as duel
from browser_qualifier import ROOT, bt, digest, read, starts

MODEL = ROOT / "v15-sequence/model.json"
OUTPUT = ROOT / "v15-sequence-referee"
START = 4_294_910_000
N = 24
ZERO = 4
DESIGN = {
    "arena": bt.blocks(START, N),
    "browser": bt.blocks(START + N, N),
    "duel": [("duel", START + 2 * N, N), ("staff", START + 3 * N, 16)],
}
PLAN = "3c2a912957fb496e887356d1e3e24c689303038899f52974ccad1dbdadd263c3"
RIVALS = ("v14", "v15")
MEASURED = ("sequence", *RIVALS)
ARMS = (*MEASURED, "zero")
ORIGINAL_SHA = "cc73d3256368e9582917a152133e31c725d1a41d5821a34d463ddc727706bfef"


def historical_seeds():
    previous = read(old.MODEL.with_name("training.json"))["seeds"]
    avoid = set(
        previous + starts(old.DESIGN) + list(range(old.STAFF[0], sum(old.STAFF)))
    )
    avoid.update(starts({"arena": arena.DESIGN, "previous": arena.prior.DESIGN}))
    avoid.update(baseline.STUDY.holdout)
    avoid.update(read(baseline.MODEL.with_name("training.json"))["seeds"])
    shared = baseline.shared
    avoid.update(shared.HOLDOUT)
    avoid.update(read(shared.MODEL.with_name("training.json"))["seeds"])
    avoid.update(range(4_291_000_000, 4_291_000_048))
    avoid.update(range(4_291_600_000, 4_291_600_032))
    return avoid


def audit(used):
    """Audit a superset of the held-out seeds against previous development and evaluation."""
    envelope = {"audit": bt.blocks(START, 192)}
    held = starts(DESIGN)
    avoid = historical_seeds()
    shared = baseline.shared
    if (
        digest(DESIGN) != PLAN
        or len(set(held)) != 9 * N + 16
        or max(held) >= 2**32
        or not set(held) < set(starts(envelope))
        or set(held) & avoid
        or len(set(used)) != len(used)
        or set(used).intersection(held)
    ):
        raise ValueError("Unplanned or reused seeds")
    shared.audit(
        used,
        start=START,
        design=envelope,
        development=range(4_292_000_000, 4_293_000_000),
        extra=avoid,
    )


def selection(training, rows):
    """Recompute checkpoint selection without importing the trainer."""
    candidates = training["candidates"]
    if (
        set(candidates) != {"step2", "step4", "step6"}
        or len(rows) != training["starts"]
        or sorted({r["seed"] for r in rows}) != training["seeds"]
        or len({(r["stage"], r["seed"]) for r in rows}) != len(training["seeds"])
    ):
        raise ValueError("Invalid development ledger")
    validation = defaultdict(dict)
    for r in rows:
        escape = r["cell"].startswith("escape")
        reward = (r["alive"] + r["away"]) / 2 if escape else r["win"]
        if reward != r["reward"] or (r["timeout"] and reward):
            raise ValueError("Development objective mismatch")
        if r["stage"] == 7:
            key = tuple(r[k] for k in ("cell", "venue", "seed", "side", "rival"))
            group = validation[r["arm"]]
            if key in group:
                raise ValueError("Duplicate validation start")
            group[key] = reward
    if set(validation) != set(candidates):
        raise ValueError("Invalid validation arms")
    scores = {}
    for arm, checkpoint in candidates.items():
        bins = defaultdict(list)
        for (cell, venue, *_), reward in validation[arm].items():
            bins[(venue, cell.rstrip("023"))].append(reward)
        if (
            validation[arm].keys() != validation["step2"].keys()
            or len(bins) != 5
            or digest(checkpoint) != training["stages"][int(arm[-1]) - 1]["weights"]
        ):
            raise ValueError("Unpaired validation or changed candidate")
        scores[arm] = np.mean([np.mean(group) for group in bins.values()])
        if not np.isclose(scores[arm], training["stages"][-1][arm]["fitness"]):
            raise ValueError("Validation fitness mismatch")
    best = max(candidates, key=scores.get)
    if best != training["winner"]:
        raise ValueError("Wrong development winner")
    return candidates[best]


def frozen():
    models, ids = old.frozen()
    training = read(MODEL.with_name("training.json"))
    with gzip.open(MODEL.with_name("starts.json.gz")) as src:
        selected = selection(training, json.load(src))
    sha = hashlib.sha256(MODEL.read_bytes()).hexdigest()
    model = read(MODEL)
    w = model["weights"]
    if (
        model["schema"] != "v15-sequence-v1"
        or w != selected
        or np.shape(w) != (1010,)
        or not np.isfinite(w).all()
        or not any(w[290:])
        or training["sha256"] != sha
        or ids["v15"] != ORIGINAL_SHA
        or models["v15"] != duel.ORIGINAL
    ):
        raise ValueError("Changed or untrained policy")
    return {
        "v14": models["v14"],
        "v15": models["v15"],
        "sequence": w,
        "zero": [0.0] * len(w),
    }, {"sequence": sha, "training": digest(training), **{r: ids[r] for r in RIVALS}}


def schedule(models, venue, rival, cell, first, n, *, arms=None):
    """The reference always fights in Deathmatch mode, including when pursuing."""
    if rival not in (RIVALS if arms is None else duel.OPPONENTS):
        raise ValueError("Wrong opponent")
    escape = cell.startswith("escape")
    reference = {"v14": {"weights": models["v14"]}}
    if venue == "arena":
        fixtures, nets = arena.schedule({**reference, "v13": None}, cell, first, n)
        fixtures = [g for g in fixtures if g["rival"] == "v13"]
    elif venue == "browser":
        fixtures, nets = baseline.shared.schedule(
            {**reference, "reversal": None}, 50, cell, first, n
        )
    else:
        raise ValueError("Unknown venue")
    if escape:
        nets["hunter"] = prior.base(True)
    games = []
    for g in fixtures:
        if g["candidate"] != "v14":
            continue
        m = dict(
            g["mixed"],
            opponent="v15" if rival == "sequence" else rival,
            rivalBackbone=cell + ("-hunter" if escape else "-v13-base"),
            verifyEscape=escape,
        )
        if escape:
            m.update(hunter=True, rival=prior.OPTIONS["deathmatch"])
        if rival == "v14":
            m.update(rivalWeights=models["v14"])
        else:
            m.update(rivalV15=models[rival])
        for arm in arms or (ARMS if g["seed"] < first + ZERO else MEASURED):
            mixed = dict(m)
            if arm != "v14":
                del mixed["weights"]
                mixed.update(actor="v15", v15=models[arm])
            nets[arm] = nets["v14"]
            agents = [arm if name == "v14" else name for name in g["agents"]]
            games.append(
                dict(g, candidate=arm, rival=rival, mixed=mixed, agents=agents)
            )
    return games, nets


def blocks():
    for venue, rival in product(("arena", "browser"), RIVALS):
        yield venue, rival, DESIGN[venue]


def duel_blocks(models):
    for rival in RIVALS:
        for cell, start, n in DESIGN["duel"]:
            for first, count, group in (
                (start, ZERO, ARMS),
                (start + ZERO, n - ZERO, MEASURED),
            ):
                arms = {name: None if name == "v14" else models[name] for name in group}
                yield rival, cell, (first, count, arms, cell == "staff", rival)


def simulate(
    folder,
    models,
    ids,
    jobs,
    *,
    blocks=blocks,
    schedule=schedule,
    duel_blocks=duel_blocks,
):
    folder.mkdir(parents=True, exist_ok=True)
    with (folder / "models.json").open("x") as dst:
        json.dump(ids, dst)
    for venue, rival, cells in blocks():
        print(venue, rival, flush=True)
        bt.batch(
            folder / venue / rival,
            venue,
            cells,
            lambda *args, venue=venue, rival=rival: schedule(
                models, venue, rival, *args
            ),
            jobs,
        )
    print("Local no-stakes Duel and water staff", flush=True)
    with ThreadPoolExecutor(max_workers=jobs) as pool:
        tasks = [
            pool.submit(duel.run, folder / cell / rival, *args)
            for rival, cell, args in duel_blocks(models)
        ]
        for task in tasks:
            task.result()


def wild_rows(folder, models, venue, rival, cells, *, schedule=schedule):
    root = folder / venue / rival
    first = cells[0][1]
    games, networks = [], {}
    for cell, s, n in cells:
        fixtures, nets = schedule(models, venue, rival, cell, s, n)
        for g in fixtures:
            g["agents"] = [cell + "-" + a if a else a for a in g["agents"]]
        games.extend(fixtures)
        networks.update({cell + "-" + k: v for k, v in nets.items()})
    with gzip.open(root / f"{first}.json.gz") as f:
        if json.load(f) != {"games": games, "networks": networks}:
            raise ValueError("Wrong schedule or checkpoint")
    path = root / f"{first}.gz"
    with gzip.open(path) as f:
        records = scoring.collect(
            path, games, "anchor" if venue == "arena" else "browser", {}
        )
        for r, raw in zip(records, map(json.loads, f), strict=True):
            sample = raw["sample"]
            frames = sample["frames"]
            gaps = [max(abs(x - a), abs(z - b)) for x, z, a, b, *_ in frames]
            r.update(
                panel=venue,
                x=frames[-1][0],
                rivalX=frames[-1][2],
                opening=frames[0][:4],
                logoutProof=sample.get("logoutProof"),
                rivalTargetErrors=sample["rivalFull"]["targetErrors"],
                rivalEmptyPaths=sample["rivalFull"].get("emptyPaths", 0),
                reachedGap=int(max(gaps) >= 12),
                noFight=int(not r["incoming"] and not r["attacks"]),
                timeout=int(r["result"] == "timeout"),
            )
            if venue == "browser":
                r["stratum"] = fleet.group(r["seed"])
            r.setdefault("v15", None)
            yield r


def collect(
    folder, models, ids, *, blocks=blocks, schedule=schedule, duel_blocks=duel_blocks
):
    if ids != read(folder / "models.json"):
        raise ValueError("Checkpoint changed")
    rows = []
    for args in blocks():
        rows.extend(wild_rows(folder, models, *args, schedule=schedule))
    for rival, cell, args in duel_blocks(models):
        base = folder / cell / rival / str(args[0])
        fixtures = duel.fixtures(*args)
        if read(base.with_suffix(".json")) != fixtures:
            raise ValueError("Changed arena fixtures")
        with base.with_suffix(".jsonl").open() as f:
            for g, r in zip(fixtures, map(json.loads, f), strict=True):
                if any(g[k] != r[k] for k in ("seed", "side", "arm", "rival")):
                    raise ValueError("Wrong Duel match")
                r.update(attack=r.pop("attacks"), cast=r.pop("casts"))
                fleet.normalized(r, "duel", cell, {})
                if cell == "staff":
                    r.update(
                        defender=digest(duel.STAFF),
                        attacker=digest(duel.STAFF),
                        book="standard",
                        stratum="staff",
                    )
                rows.append(r)
    return rows


def validate(rows, *, design=DESIGN, rivals=RIVALS, arms=None):
    expected = {
        (panel, cell, rival, start + k, side, arm)
        for panel, cells in design.items()
        for cell, start, n in cells
        for k in range(n)
        for side, rival, arm in product(
            (0, 1), rivals, arms or (ARMS if k < ZERO else MEASURED)
        )
    }
    openings = {}
    for r in rows:
        key = tuple(r[k] for k in old.KEY)
        if key not in expected:
            raise ValueError("Duplicate or unplanned start")
        expected.remove(key)
        panel, cell, _rival, seed, side, _arm = key
        browser = panel != "arena"
        kits = (
            (duel.STAFF, duel.STAFF)
            if cell == "staff"
            else (fleet.pair(seed) if browser else (prior.anchor("v13"),) * 2)
        )
        if (
            [digest(k) for k in kits] != [r["defender"], r["attacker"]]
            or r["book"] != ("ancient" if kits[0]["ancient"] else "standard")
            or r["stratum"]
            != (
                "staff"
                if cell == "staff"
                else fleet.group(seed)
                if browser
                else "native"
            )
            or openings.setdefault((seed, side), r["opening"]) != r["opening"]
            or r["timeout"] != int(r["result"] == "timeout")
            or (r["timeout"] and r["ticks"] != 3000)
            or not 0 < r["ticks"] <= 3000
            or any(r[k] not in (0, 1) for k in ("win", "dead", "mutual"))
            or r["mutual"] > r["dead"]
            or (r["win"] and r["dead"])
            or sum(
                r.get(k, 0)
                for k in (
                    *old.PRIMARY[:-1],
                    "equip",
                    "pray",
                    "rapid",
                    "special",
                    "charge",
                )
            )
            != r["orders"]
            or r.get("targetErrors")
            or r.get("rivalTargetErrors")
            or browser
            and (
                r["policySafety"] != 50
                or r["rescue"]
                or r["unconfirmed"]
                or r["premature"]
                or (r["first"] >= 0 and (r["contact"] < 0 or r["first"] < r["contact"]))
            )
        ):
            raise ValueError("Broken pairing, authorization or outcome")
        if panel == "duel":
            if (
                len(r["opening"]) != 6
                or int(r["opening"][5] > r["opening"][4]) != side
                or (r["result"] == "ko") != bool(r["win"] or r["dead"])
                or r["utility"] != 10 * r["win"]
                or r["survived"] != r["win"]
            ):
                raise ValueError("Invalid Duel result")
            if cell == "staff":
                if not 0 <= r["adjacentRequests"] <= r["snareRequests"] <= r["cast"]:
                    raise ValueError("Impossible staff request")
                if r["v15"] and (
                    r["snareRequests"] > r["v15"]["selectedSnare"]
                    or r["adjacentRequests"] > r["v15"]["selectedAdjacentSnare"]
                ):
                    raise ValueError("Unaccounted Snare dispatch")
        else:
            x, z = (3099, 3689) if cell.endswith("22") else (3107, 3753)
            if (
                r["opening"] != [x + 3 * side, z, x + 3 * (1 - side), z]
                or any(r[k] != v for k, v in arena.score(r).items())
                or r["noFight"] != int(not r["incoming"] and not r["attacks"])
                or r["logout"]
                and not r["reachedGap"]
            ):
                raise ValueError("Invalid Wilderness result")
        old.validate_trace(r)
        if r["v15"] and r["v15"].get("trace") is not None:
            raise ValueError("Exploration enabled on holdout")
    if expected:
        raise ValueError("Missing paired starts")


def totals(rows):
    summary = old.totals(rows)
    summary["disengaged"] = summary["ownExit"] + summary["logout"]
    if rows[0]["cell"] == "staff":
        summary.update(
            snareRequests=sum(r["snareRequests"] for r in rows),
            adjacentRequests=sum(r["adjacentRequests"] for r in rows),
            startsRequestingSnare=sum(bool(r["snareRequests"]) for r in rows),
        )
    if rows[0]["arm"] != "v14":
        decisions = Counter()
        for r in rows:
            a = r["v15"]
            decisions.update(a["counts"])
            decisions.update(
                {
                    k: a[k]
                    for k in (
                        "steps",
                        "choices",
                        "adjacentSnare",
                        "selectedSnare",
                        "selectedAdjacentSnare",
                    )
                }
            )
            decisions.update(
                activeStarts=int(a["steps"] > 0),
                eligibleStarts=int(a["adjacentSnare"] > 0),
            )
        summary["decisions"] = dict(decisions)
    return summary


def paired(group, *, measured="sequence", references=RIVALS):
    """Pair both seats and all opponents per seed. Resample within each level."""
    observed = {(r["seed"], r["side"], r["rival"], r["arm"]): r for r in group}
    strata = defaultdict(set)
    for r in group:
        strata[r["cell"]].add(r["seed"])
    rivals = sorted({r["rival"] for r in group})
    results = {}
    for other in references:
        rng = np.random.default_rng(235)
        value = []
        bootstrap = []
        for cell in sorted(strata):
            seeds = sorted(strata[cell])
            per_seed = np.array(
                [
                    sum(
                        observed[seed, s, r, measured]["utility"]
                        - observed[seed, s, r, other]["utility"]
                        for s, r in product((0, 1), rivals)
                    )
                    / (20 * len(rivals))
                    for seed in seeds
                ]
            )
            value.append(per_seed.mean())
            bootstrap.append(
                rng.choice(per_seed, size=(10000, len(seeds))).mean(axis=1)
            )
        results[other] = {
            "delta": float(np.mean(value)),
            "interval95": np.quantile(
                np.mean(bootstrap, axis=0), [0.025, 0.975]
            ).tolist(),
        }
    return results


def summary(group):
    return {
        **{a: totals([r for r in group if r["arm"] == a]) for a in MEASURED},
        "paired": paired(group),
    }


def ownership(rows):
    """Compare command signatures and primary choices to the unmodified and zero checkpoints."""
    observed = {
        (r["panel"], r["seed"], r["side"], r["rival"]): r
        for r in rows
        if r["arm"] == "sequence"
    }
    output = {}
    for other in ("zero", "v15"):
        counts = Counter()
        for r in rows:
            if r["arm"] != other:
                continue
            t = observed[r["panel"], r["seed"], r["side"], r["rival"]]
            active = r["v15"]["steps"] > 0 and t["v15"]["steps"] > 0
            counts.update(
                pairs=1,
                bothActive=int(active),
                changedWhenActive=int(
                    active and r["actionDigest"] != t["actionDigest"]
                ),
                changedChoiceHash=int(r["v15"]["hash"] != t["v15"]["hash"]),
                controlOrders=r["orders"],
                trainedOrders=t["orders"],
            )
        output[other] = dict(counts)
    return output


def report(rows, ids):
    validate(rows)
    groups = defaultdict(list)
    by_mode = defaultdict(list)
    for r in rows:
        if r["arm"] in MEASURED:
            groups["/".join(r[k] for k in ("panel", "cell", "rival"))].append(r)
            mode = r["cell"] if r["panel"] == "duel" else r["cell"][:-2]
            by_mode[r["panel"] + "/" + mode].append(r)
    return {
        "models": ids,
        "design": DESIGN,
        "safety": 50,
        "starts": len(rows),
        "benchmarkStarts": sum(r["arm"] != "zero" for r in rows),
        "staffBenchmarkStarts": sum(
            r["arm"] != "zero" and r["cell"] == "staff" for r in rows
        ),
        "seeds": len(set(starts(DESIGN))),
        "ticks": sum(r["ticks"] for r in rows),
        "recordsSHA256": digest(rows),
        "ownership": ownership(rows),
        "cells": {name: summary(group) for name, group in groups.items()},
        "byMode": {name: summary(group) for name, group in by_mode.items()},
    }


def save(folder, output, models, ids):
    rows = collect(folder, models, ids)
    receipt = report(rows, ids)
    output.mkdir(parents=True, exist_ok=True)
    blob = json.dumps(
        rows, sort_keys=True, separators=(",", ":"), allow_nan=False
    ).encode()
    (output / "starts.json.gz").write_bytes(gzip.compress(blob, mtime=0))
    (output / "qualification.json").write_text(
        json.dumps(receipt, indent=2, allow_nan=False) + "\n"
    )


def verify(output, ids):
    with gzip.open(output / "starts.json.gz") as src:
        receipt = report(json.load(src), ids)
    if digest(receipt) != digest(read(output / "qualification.json")):
        raise ValueError("Referee receipt mismatch")
    return receipt


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    run = parser.add_mutually_exclusive_group()
    run.add_argument("--run", type=Path)
    run.add_argument("--collect", type=Path)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    parser.add_argument("--jobs", type=int, choices=(1, 2), default=2)
    args = parser.parse_args()
    models, ids = frozen()
    audit(read(MODEL.with_name("training.json"))["seeds"])
    if args.run:
        simulate(args.run.resolve(), models, ids, args.jobs)
    folder = args.run or args.collect
    if folder:
        if ids != frozen()[1]:
            raise ValueError("Weights changed during qualification")
        save(folder.resolve(), args.output, models, ids)
    receipt = verify(args.output, ids)
    print("Verified", receipt["starts"], "starts on", receipt["seeds"], "seeds")
    for label, cell in receipt["cells"].items():
        print(
            label,
            "scores",
            {a: cell[a]["score"] for a in MEASURED},
            "timeouts",
            {a: cell[a]["timeout"] for a in MEASURED},
            flush=True,
        )


if __name__ == "__main__":
    main()
