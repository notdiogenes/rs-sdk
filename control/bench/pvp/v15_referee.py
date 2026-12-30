"""Independent frozen-policy v15 audit. No trainer imports or checkpoint selection."""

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
import v15_duel as duel
from browser_qualifier import ROOT, bt, digest, read, starts

MODEL = ROOT / "v15/model.json"
OUTPUT = ROOT / "v15-referee"
START = 4_294_880_000
N = 32
ABLATE = 8
STAFF = START + 96, 16
DESIGN = {
    "arena": bt.blocks(START, N),
    "browser": bt.blocks(START + N, N) + [("duel", START + 2 * N, N)],
}
PLAN = "b43af2fc10e7a5166aaa04ca62c64a90426e8fae3fb74463d0f53648671028f4"
ARMS = ("v15", "v14", "zero", "initial")
PRIMARY = ("attack", "cast", "eat", "walk", "wait")
KEY = ("panel", "cell", "rival", "seed", "side", "arm")


def audit(used):
    """Run the historical split check on a superset of 288 primary and 16 diagnostic seeds."""
    envelope = {"audit": bt.blocks(START, 192)}
    held = starts(DESIGN) + list(range(STAFF[0], sum(STAFF)))
    if (
        digest(DESIGN) != PLAN
        or len(set(held)) != 9 * N + STAFF[1]
        or max(held) >= 2**32
        or not set(held) < set(starts(envelope))
        or len(used) != len(set(used))
        or set(used).intersection(held)
    ):
        raise ValueError("Changed schedule or overlapping seeds")
    shared = baseline.shared
    shared.audit(
        used,
        start=START,
        design=envelope,
        development=range(4_290_000_000, 4_291_000_000),
        extra=shared.HOLDOUT.union(
            baseline.STUDY.holdout,
            starts({"arena": arena.DESIGN, "previous": arena.prior.DESIGN}),
            read(baseline.MODEL.with_name("training.json"))["seeds"],
            read(shared.MODEL.with_name("training.json"))["seeds"],
            range(4_291_000_000, 4_291_000_048),
            range(4_291_600_000, 4_291_600_032),
        ),
    )


def training_winner(training, rows):
    """Reconstruct outcome scores, elite inheritance, Gaussian proposals and selection."""
    if (
        len(rows) != training["starts"]
        or sorted({r["seed"] for r in rows}) != training["seeds"]
    ):
        raise ValueError("Incorrect training seed ledger")
    grouped = defaultdict(list)
    for r in rows:
        reward = (
            (r["alive"] + r["away"]) / 2 if r["cell"].startswith("escape") else r["win"]
        )
        if reward != r["reward"] or (r["timeout"] and reward):
            raise ValueError("Incorrect terminal reward")
        grouped[r["arm"]].append(r)
    used = set()

    def check(stage, proposed):
        population = stage["population"]
        if proposed != population:
            raise ValueError(
                "Unexpected initialization, offspring or validation weights"
            )
        openings = None
        fitness = {}
        for name in proposed:
            group = grouped.pop(name)
            cells = defaultdict(list)
            keys = set()
            for r in group:
                mode = "escape" if r["cell"].startswith("escape") else "deathmatch"
                cells[r["venue"] + "-" + mode + "-" + str(r["side"])].append(
                    r["reward"]
                )
                keys.add(
                    tuple(r[k] for k in ("venue", "cell", "seed", "side", "rival"))
                )
            if openings is None:
                openings = keys
            if len(keys) != len(group) or keys != openings or len(cells) != 8:
                raise ValueError("Unpaired candidates or missing venue in training")
            means = {k: sum(v) / len(v) for k, v in cells.items()}
            fitness[name] = 0.8 * float(np.mean(list(means.values()))) + 0.2 * min(
                means.values()
            )
            stats = stage["stats"][name]
            if (
                means != stats["bySeat"]
                or abs(fitness[name] - stats["fitness"]) > 1e-12
            ):
                raise ValueError("Incorrect development score")
        seeds = {key[2] for key in openings}
        if used.intersection(seeds):
            raise ValueError("Reused development seeds")
        used.update(seeds)
        return fitness

    rng = np.random.default_rng(151501)
    elites = []
    center = np.zeros(290)
    stages = training["stages"]
    if len(stages) != 6 or any(len(st["population"]) != 10 for st in stages[:-1]):
        raise ValueError("Missing search or validation")
    for generation, stage in enumerate(stages):
        population = stage["population"]
        validation = generation == len(stages) - 1
        pool = elites[:]
        if not validation:
            while len(pool) < len(population):
                parent = (
                    center
                    if not elites or len(pool) % 2 == 0
                    else elites[len(pool) % len(elites)]
                )
                pool.append(parent + rng.normal(size=290) * (0.78**generation))
        proposed = {
            f"g{generation}p{i}": a.round(6).tolist() for i, a in enumerate(pool)
        }
        fitness = check(stage, proposed)
        ranking = sorted(proposed, key=fitness.get, reverse=True)
        if stage["best"] != ranking[0]:
            raise ValueError("Development winner mismatch")
        elites = [np.asarray(population[key]) for key in ranking[:3]]
        center = np.mean(elites, axis=0)

    rng = np.random.default_rng(151502)
    center = elites[0]
    validation = [center.tolist()]
    if len(training["refinement"]) != 4:
        raise ValueError("Incomplete refinement")
    for i, stage in enumerate(training["refinement"][:-1]):
        noise = rng.normal(size=(5, 290))
        paired = {}
        for j, perturbation in enumerate(noise):
            for sign in (1, -1):
                proposal = center + (0.65 * 0.8**i) * sign * perturbation
                paired[f"e{i}p{len(paired)}"] = proposal.round(6).tolist()
        fitness = check(stage, paired)
        if max(fitness, key=fitness.get) != stage["best"]:
            raise ValueError("Refinement ranking mismatch")
        values = np.asarray(list(fitness.values()))
        delta = values[::2] - values[1::2]
        center = (
            center + 0.32 * (delta @ noise) / max(np.linalg.norm(delta), 1e-12)
        ).round(6)
        if center.tolist() != stage["updated"]:
            raise ValueError("Refinement does not match measured reward differences")
        validation.append(center.tolist())

    final = training["refinement"][-1]
    fitness = check(final, {f"e3p{i}": w for i, w in enumerate(validation)})
    best = max(("e3p1", "e3p2", "e3p3"), key=fitness.get)
    if grouped or final["best"] != best or final["population"][best] == validation[0]:
        raise ValueError("Unverified selection or unchanged initial weights")
    return validation[0], final["population"][best]


def frozen():
    old, ids = arena.frozen()
    training = read(MODEL.with_name("training.json"))
    model = read(MODEL)
    w = model["weights"]
    sha = hashlib.sha256(MODEL.read_bytes()).hexdigest()
    with gzip.open(MODEL.with_name("training.jsonl.gz")) as src:
        rows = list(map(json.loads, src))
    initial, winner = training_winner(training, rows)
    if (
        model["schema"] != "v15-independent-v1"
        or np.shape(w) != (290,)
        or not np.isfinite(w).all()
        or not any(w)
        or w != winner
    ):
        raise ValueError("Changed v15 model")
    ids = {
        "v14": ids["v14"],
        "v15": sha,
        "initial": digest(initial),
        "training": digest(training),
        "rewards": digest(rows),
    }
    return {
        "v15": w,
        "v14": old["v14"]["weights"],
        "zero": [0.0] * len(w),
        "initial": initial,
    }, ids


def schedule(models, venue, rival, cell, first, n):
    """Extend the previous Referee's exact released control fixtures independently."""
    incumbent = {"weights": models["v14"]}
    if venue == "arena":
        fixtures, nets = arena.schedule({"v14": incumbent, "v13": None}, cell, first, n)
        fixtures = [g for g in fixtures if g["rival"] == "v13"]
    else:
        fixtures, nets = baseline.shared.schedule(
            {"v14": incumbent, "reversal": None}, 50, cell, first, n
        )
    hunter = rival == "hunter"
    if hunter:
        if not cell.startswith("escape"):
            raise ValueError("Hunter only in Escape")
        nets["hunter"] = prior.base(True)
    games = []
    for g in fixtures:
        if g["candidate"] != "v14":
            continue
        m = dict(
            g["mixed"],
            opponent="v14",
            rivalWeights=models["v14"],
            verifyEscape=cell.startswith("escape"),
            rivalBackbone=cell + ("-hunter" if hunter else "-v13-base"),
        )
        if hunter:
            m.update(hunter=True, rival=prior.OPTIONS["deathmatch"])
        for arm in ARMS if g["seed"] < first + ABLATE else ARMS[:2]:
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
    for venue, design in DESIGN.items():
        for rival in ("v14", "hunter"):
            cells = [
                c
                for c in design
                if c[0] != "duel" and (rival == "v14" or c[0].startswith("escape"))
            ]
            yield venue, rival, cells


def duel_blocks(models):
    _, first, n = DESIGN["browser"][-1]
    return [
        (
            first,
            ABLATE,
            {
                "v14": None,
                "v15": models["v15"],
                "zero": models["zero"],
                "initial": models["initial"],
            },
        ),
        (first + ABLATE, n - ABLATE, {"v14": None, "v15": models["v15"]}),
    ]


def probe(models):
    return (*STAFF, {"v14": None, "v15": models["v15"]}, True)


def simulate(folder, models, ids, jobs):
    folder.mkdir(parents=True, exist_ok=True)
    with (folder / "models.json").open("x") as f:
        json.dump(ids, f)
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
    print("browser duel", flush=True)
    with ThreadPoolExecutor(max_workers=jobs) as pool:
        tasks = [
            pool.submit(duel.run, folder / "duel", *args)
            for args in duel_blocks(models)
        ]
        for task in tasks:
            task.result()
    print("separate water-staff diagnostic", flush=True)
    duel.run(folder / "staff", *probe(models))


def wild_rows(folder, models, venue, rival, cells):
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


def collect(folder, models, ids):
    if ids != read(folder / "models.json"):
        raise ValueError("Checkpoint changed")
    rows = []
    for args in blocks():
        rows.extend(wild_rows(folder, models, *args))
    for args in duel_blocks(models):
        first = args[0]
        fixtures = duel.fixtures(*args)
        if read(folder / "duel" / f"{first}.json") != fixtures:
            raise ValueError("Changed Duel fixtures")
        with (folder / "duel" / f"{first}.jsonl").open() as f:
            for g, r in zip(fixtures, map(json.loads, f), strict=True):
                if any(g[k] != r[k] for k in ("seed", "side", "arm", "rival")):
                    raise ValueError("Unmatched Duel start")
                r.update(attack=r.pop("attacks"), cast=r.pop("casts"))
                rows.append(fleet.normalized(r, "duel", "duel", {}))
    return rows


def validate_trace(r):
    trace = r["v15"]
    if r["arm"] == "v14":
        if trace is not None:
            raise ValueError("Reference emitted v15 telemetry")
        return
    if not trace:
        raise ValueError("Missing v15 telemetry")
    counts = trace["counts"]
    steps = trace["steps"]
    if (
        set(counts) != set(PRIMARY)
        or sum(counts.values()) != steps
        or any(n < 0 for n in counts.values())
        or not 0 <= steps <= r["ticks"]
        or trace["choices"] < steps
        or (r["orders"] and not steps)
        or any(r[k] > counts[k] for k in PRIMARY[:-1])
        or not 0 <= trace["selectedSnare"] <= counts["cast"]
        or not 0 <= trace["adjacentSnare"] <= steps
        or not 0
        <= trace.get("selectedAdjacentSnare", 0)
        <= min(trace["selectedSnare"], trace["adjacentSnare"])
    ):
        raise ValueError("Unaccounted v15 decision")
    if r["arm"] == "zero" and (
        counts["wait"] != steps or r["orders"] or r["actionDigest"]
    ):
        raise ValueError("Zero weights did not suppress all model orders")


def validate(rows):
    expected = {
        ("duel" if cell == "duel" else panel, cell, rival, start + k, side, arm)
        for panel, design in DESIGN.items()
        for cell, start, n in design
        for k in range(n)
        for side, arm, rival in product(
            (0, 1),
            ARMS if k < ABLATE else ARMS[:2],
            ("v14", "hunter") if cell.startswith("escape") else ("v14",),
        )
    }
    openings = {}
    for r in rows:
        key = tuple(r[k] for k in KEY)
        if key not in expected:
            raise ValueError("Duplicate or unplanned fight")
        expected.remove(key)
        panel, cell, _rival, seed, side, _arm = key
        browser = panel != "arena"
        kits = fleet.pair(seed) if browser else (prior.anchor("v13"),) * 2
        if (
            [digest(k) for k in kits] != [r["defender"], r["attacker"]]
            or r["book"] != ("ancient" if kits[0]["ancient"] else "standard")
            or r["stratum"] != (fleet.group(seed) if browser else "native")
            or openings.setdefault((seed, side), r["opening"]) != r["opening"]
            or r["timeout"] != int(r["result"] == "timeout")
            or (r["timeout"] and r["ticks"] != 3000)
            or not 0 < r["ticks"] <= 3000
            or any(r[k] not in (0, 1) for k in ("win", "dead", "mutual"))
            or r["mutual"] > r["dead"]
            or (r["win"] and r["dead"])
            or sum(
                r.get(k, 0)
                for k in (*PRIMARY[:-1], "equip", "pray", "rapid", "special", "charge")
            )
            != r["orders"]
            or browser
            and (
                r["policySafety"] != 50
                or r["rescue"]
                or r["premature"]
                != int(
                    r["first"] >= 0 and (r["contact"] < 0 or r["first"] < r["contact"])
                )
            )
        ):
            raise ValueError("Broken pairing, command or outcome record")
        if panel == "duel":
            if (
                len(r["opening"]) != 6
                or int(r["opening"][5] > r["opening"][4]) != side
                or (r["result"] == "ko") != bool(r["win"] or r["dead"])
                or r["utility"] != 10 * r["win"]
                or r["survived"] != r["win"]
            ):
                raise ValueError("Invalid Duel result")
        else:
            x, z = (3099, 3689) if cell.endswith("22") else (3107, 3753)
            if (
                r["opening"] != [x + 3 * side, z, x + 3 * (1 - side), z]
                or any(r[k] != v for k, v in arena.score(r).items())
                or r["noFight"] != int(not r["incoming"] and not r["attacks"])
                or (r["logout"] and not r["reachedGap"])
            ):
                raise ValueError("Invalid Wilderness result")
        validate_trace(r)
    if expected:
        raise ValueError("Missing paired starts")


def totals(rows):
    result = {
        k: sum(r.get(k, 0) for r in rows)
        for k in (
            "win",
            "dead",
            "mutual",
            "survived",
            "logout",
            "ownExit",
            "rivalExit",
            "timeout",
            "targetErrors",
            "rivalTargetErrors",
            "emptyPaths",
            "rivalEmptyPaths",
            "violations",
            "blocked",
            "unconfirmed",
            "orders",
            "attack",
            "cast",
            "walk",
            "eat",
            "pray",
            "equip",
            "special",
        )
    }
    result.update(
        n=len(rows),
        score=sum(r["utility"] for r in rows) / (10 * len(rows)),
        noOrders=sum(not r["orders"] for r in rows),
        noContact=sum(r["contact"] < 0 for r in rows if r["panel"] != "arena"),
        noFight=sum(r.get("noFight", 0) for r in rows),
        seatSurvivors=[
            sum(r["survived"] for r in rows if r["side"] == s) for s in (0, 1)
        ],
        seatWins=[sum(r["win"] for r in rows if r["side"] == s) for s in (0, 1)],
        deathsAfterGap=sum(r["dead"] and r.get("reachedGap", 0) for r in rows),
    )
    return result


def compare(group):
    """Keep the two seats paired inside each independent seed cluster."""
    arms = {arm: [r for r in group if r["arm"] == arm] for arm in ARMS}
    observed = {(r["seed"], r["side"], r["arm"]): r for r in group}
    seeds = sorted({r["seed"] for r in group})
    diff = np.array(
        [
            sum(
                observed[seed, side, "v15"]["utility"]
                - observed[seed, side, "v14"]["utility"]
                for side in (0, 1)
            )
            / 20
            for seed in seeds
        ]
    )
    estimate = (
        np.random.default_rng(235).choice(diff, size=(10000, len(diff))).mean(axis=1)
    )
    paired = {
        "delta": float(diff.mean()),
        "interval95": np.quantile(estimate, [0.025, 0.975]).tolist(),
    }
    controls = defaultdict(Counter)
    for arm in ARMS[2:]:
        for r in arms[arm]:
            v = observed[r["seed"], r["side"], "v15"]
            c = controls[arm]
            c["pairs"] += 1
            active = bool(r["v15"]["steps"] and v["v15"]["steps"])
            c["bothActive"] += int(active)
            c["changedWhenActive"] += int(
                active and r["actionDigest"] != v["actionDigest"]
            )
            c["changedDispatch"] += int(r["actionDigest"] != v["actionDigest"])
            c["changedTrace"] += int(r["v15"]["hash"] != v["v15"]["hash"])
            c["changedOutcome"] += int(r["utility"] != v["utility"])
            c["scoreTenths"] += r["utility"]
            c["trainedTenths"] += v["utility"]
    return {
        "v15": totals(arms["v15"]),
        "v14": totals(arms["v14"]),
        "paired": paired,
        "controls": dict(controls),
    }


def report(rows, ids):
    validate(rows)
    groups = defaultdict(list)
    decisions = defaultdict(Counter)
    for r in rows:
        label = "/".join(r[k] for k in ("panel", "cell", "rival"))
        groups[label].append(r)
        if r["arm"] == "v15":
            a = r["v15"]
            d = decisions[label]
            d.update(a["counts"])
            d.update(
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
            d["activeStarts"] += int(a["steps"] > 0)
    cells = {label: compare(group) for label, group in groups.items()}
    controls = {
        arm: sum((Counter(cell["controls"][arm]) for cell in cells.values()), Counter())
        for arm in ARMS[2:]
    }
    ownership = {
        "zeroOrders": sum(r["orders"] for r in rows if r["arm"] == "zero"),
        "primaryChoices": sum(r["v15"]["steps"] for r in rows if r["arm"] == "v15"),
        "combatRequested": sum(
            r["cast"] + r["attack"] for r in rows if r["arm"] == "v15"
        ),
        "controls": controls,
        "changedAgainstBothControls": all(
            v["changedWhenActive"] > 0 for v in controls.values()
        ),
    }
    return {
        "models": ids,
        "ownership": ownership,
        "design": DESIGN,
        "safety": 50,
        "recordsSHA256": digest(rows),
        "seeds": len(set(starts(DESIGN))),
        "starts": len(rows),
        "ticks": sum(r["ticks"] for r in rows),
        "benchmarkStarts": sum(r["arm"] in ARMS[:2] for r in rows),
        "ablationStarts": sum(r["arm"] in ARMS[2:] for r in rows),
        "decisions": dict(decisions),
        "cells": cells,
    }


def staff_results(rows):
    """Verify an excluded, matched-kit Snare probe separately from the scorecard."""
    expected = set(product(range(STAFF[0], sum(STAFF)), (0, 1), ARMS[:2]))
    seen = {}
    totals = defaultdict(Counter)
    for r in rows:
        key = r["seed"], r["side"], r["arm"]
        if key not in expected:
            raise ValueError("Duplicate or unknown water-staff probe")
        expected.remove(key)
        if (
            seen.setdefault(key[:2], r["opening"]) != r["opening"]
            or r["rival"] != "v14"
            or r["policySafety"] != 50
            or r["targetErrors"]
            or r["unconfirmed"]
            or not 0 <= r["adjacentRequests"] <= r["snareRequests"] <= r["casts"]
        ):
            raise ValueError("Water staff controls differ")
        validate_trace(dict(r, attack=r["attacks"], cast=r["casts"]))
        total = totals[r["arm"]]
        total.update(
            {
                k: r[k]
                for k in (
                    "win",
                    "dead",
                    "timeout",
                    "snareRequests",
                    "adjacentRequests",
                    "casts",
                    "walk",
                    "blocked",
                )
            }
        )
        total["starts"] += 1
        total["requestedInStarts"] += int(r["snareRequests"] > 0)
        if r["v15"]:
            a = r["v15"]
            if (
                r["snareRequests"] > a["selectedSnare"]
                or r["adjacentRequests"] > a["selectedAdjacentSnare"]
            ):
                raise ValueError("Unaccounted Snare request")
            total.update(
                {
                    k: a[k]
                    for k in ("adjacentSnare", "selectedSnare", "selectedAdjacentSnare")
                }
            )
            total["offeredInStarts"] += int(a["adjacentSnare"] > 0)
    if expected:
        raise ValueError("Missing probe")
    return {
        "summary": dict(totals),
        "first": STAFF[0],
        "seeds": STAFF[1],
        "kit": duel.STAFF,
        "sha256": digest(rows),
    }


def save(folder, output, models, ids):
    rows = collect(folder, models, ids)
    receipt = report(rows, ids)
    if read(folder / "staff" / f"{STAFF[0]}.json") != duel.fixtures(*probe(models)):
        raise ValueError("Wrong water staff fixture")
    with (folder / "staff" / f"{STAFF[0]}.jsonl").open() as f:
        staff = list(map(json.loads, f))
    receipt["separateDiagnostic"] = staff_results(staff)
    output.mkdir(parents=True, exist_ok=True)
    (output / "staff.json.gz").write_bytes(
        gzip.compress(json.dumps(staff, sort_keys=True).encode(), mtime=0)
    )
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
    with gzip.open(output / "staff.json.gz") as src:
        receipt["separateDiagnostic"] = staff_results(json.load(src))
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
    for label, p in receipt["cells"].items():
        print(
            label,
            "v15",
            p["v15"]["score"],
            "v14",
            p["v14"]["score"],
            "timeouts",
            p["v15"]["timeout"],
            "vs",
            p["v14"]["timeout"],
            flush=True,
        )


if __name__ == "__main__":
    main()
