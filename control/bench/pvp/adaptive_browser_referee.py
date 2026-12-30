"""Local browser Referee for one frozen adaptive v14. No model selection."""

import argparse
import gzip
import hashlib
import json
import os
import subprocess
from collections import defaultdict
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from itertools import product
from pathlib import Path

import numpy as np

import browser_qualifier as base
from browser_qualifier import (
    ARMS,
    DRAWS,
    DUEL,
    ENGINE,
    ESCAPE,
    MARGIN,
    PANELS,
    ROOT,
    SAFETY,
    STRATA,
    WILD,
    bt,
    common,
    digest,
    prior,
    read,
    starts,
)

MODEL = ROOT / "adaptive/model.json"
OUT = ROOT / "adaptive-referee"
START = 4_201_100_000
DESIGN = {
    ESCAPE: [("escape30", START, 128), ("escape22", START + 2000, 128)],
    WILD: [("deathmatch30", START + 1000, 128), ("deathmatch22", START + 3000, 128)],
    DUEL: [("duel", START + 128, 128), ("duel", START + 2128, 128)],
}
PAIR_N = 64
SWEEP = {s for _, first, _ in DESIGN[ESCAPE] for s in range(first, first + PAIR_N)}
HOLDOUT = set(starts(DESIGN))


def audit(
    used,
    *,
    start=START,
    design=DESIGN,
    development=range(4_000_000_000, 4_100_000_000),
    extra=(),
):
    holdout = set(starts(design))
    import ice_pursuit_v13_parity as paired
    import zero_escape_history as history
    import zero_escape_referee as qualified

    envelope = qualified.check_split([bt.blocks(start, 256)])
    old = qualified.seeds(qualified.DESIGN + [paired.DESIGN, *history.PANELS.values()])
    if (
        len(holdout) != 768
        or not holdout < envelope
        or holdout & old
        or holdout & set(starts(base.DESIGN))
        or holdout & set(starts(prior.DESIGN))
        or holdout & set(starts(prior.previous.DESIGN))
        or holdout & prior.development()
        or holdout & prior.previous.development()
        or holdout & set(used)
        or not used
        or holdout.intersection(extra)
        or any(s not in development for s in used)
    ):
        raise ValueError("Held-out seeds overlap development or prior evaluation")
    history.legacy.audit(
        [
            history.close.FIT,
            history.close.VALID,
            *history.close.PANELS.values(),
            *history.PANELS.values(),
            *design.values(),
        ]
    )


def frozen():
    _, reference = base.frozen()
    candidate = read(MODEL)
    training = read(MODEL.with_name("training.json"))
    sha = hashlib.sha256(MODEL.read_bytes()).hexdigest()
    weights = np.asarray(candidate["weights"])
    seen = set()
    for entry in training["stages"]:
        path = MODEL.with_name(entry["stage"] + ".json.gz")
        with gzip.open(path) as src:
            data = json.load(src)
        stage = {r["seed"] for r in data}
        if (
            len(data) != entry["fights"]
            or sorted(stage) != entry["seeds"]
            or seen & stage
        ):
            raise ValueError("Missing or reused development starts")
        seen.update(stage)
    validation = training["stages"][-1]
    winner = max(validation["models"], key=lambda a: validation["scores"][a]["value"])
    if (
        sorted(seen) != training["seeds"]
        or seen & HOLDOUT
        or validation["stage"] != "validation"
        or candidate["selected"] != winner
        or validation["models"][winner]["weights"] != candidate["weights"]
        or candidate["baseSHA256"] != reference["v13"]
        or training["sha256"] != sha
        or candidate["schema"] != "adaptive-v1"
        or weights.shape != (223,)
        or not np.isfinite(weights).all()
    ):
        raise ValueError("Wrong frozen candidate")
    return {"v14": candidate, "reversal": None}, dict(reference, v14=sha)


def panels(design=DESIGN):
    for panel in (ESCAPE, WILD):
        for cell, first, n in design[panel]:
            # Preserve identical worker partitioning on the 50 and non-50
            # runs, including the first seed and the in-worker trial index.
            step = PAIR_N if panel == ESCAPE else n
            for start in range(first, first + n, step):
                yield panel, cell, start, step, 50
    for value in SAFETY:
        if value != 50:
            for cell, first, _ in design[ESCAPE]:
                yield ESCAPE, cell, first, PAIR_N, value


def schedule(models, value, cell, first, n):
    games, nets = base.schedule(models, cell, first, n)
    for g in games:
        g["mixed"]["safety"] = g["safety"] = value
    return games, nets


def duel_inputs(start):
    return [dict(f, adaptive=True, safety=50) for f in base.duel_starts(start, 32)]


@dataclass(frozen=True)
class Study:
    """A fixed schedule, checkpoint loader, Duel fixture and receipt folder."""

    design: dict
    freeze: Callable
    fixtures: Callable
    out: Path
    diagnostics: Callable | None = None

    @property
    def holdout(self):
        return set(starts(self.design))

    @property
    def sweep(self):
        return {
            s
            for _, first, _ in self.design[ESCAPE]
            for s in range(first, first + PAIR_N)
        }


ARCHIVE = Study(DESIGN, frozen, duel_inputs, OUT)


def duel_batches(design=DESIGN):
    for _, first, n in design[DUEL]:
        yield from range(first, first + n, 32)


def duel(scratch, start, study=ARCHIVE):
    files = scratch / str(start)
    inp = files.with_suffix(".json")
    dest = files.with_suffix(".jsonl")
    tmp = files.with_suffix(".tmp")
    fixtures = study.fixtures(start)
    if inp.exists() and read(inp) != fixtures:
        raise ValueError("Stale Duel input")
    inp.write_text(json.dumps(fixtures))
    if not dest.exists():
        tmp.unlink(missing_ok=True)
        with files.with_suffix(".log").open("w") as log:
            subprocess.run(
                ["bun", "test/sim/browser-qualification.sim.ts", str(inp), str(tmp)],
                cwd=ENGINE,
                check=True,
                env=dict(os.environ, NODE_ENV="test"),
                stdout=log,
                stderr=subprocess.STDOUT,
            )
        tmp.replace(dest)
    print("duel", start, len(fixtures), flush=True)


def simulate(scratch, study=ARCHIVE):
    models, hashes = study.freeze()
    scratch.mkdir(parents=True, exist_ok=True)
    token = scratch / "freeze.json"
    if token.exists() and read(token) != hashes:
        raise ValueError("Wrong weights in scratch")
    token.write_text(json.dumps(hashes))
    print("Frozen", hashes, "seeds", len(study.holdout), flush=True)
    with ThreadPoolExecutor(max_workers=2) as pool:
        tasks = [
            pool.submit(duel, scratch, start, study)
            for start in duel_batches(study.design)
        ]
        for panel, cell, first, n, value in panels(study.design):
            bt.batch(
                scratch / panel / str(value),
                panel,
                [(cell, first, n)],
                lambda *args, v=value: schedule(models, v, *args),
                2,
            )
        for task in tasks:
            task.result()


def collect(scratch, study=ARCHIVE):
    models, hashes = study.freeze()
    if read(scratch / "freeze.json") != hashes:
        raise ValueError("Checkpoint changed")
    rows, kits = [], {}
    for start in duel_batches(study.design):
        fixtures = study.fixtures(start)
        if read(scratch / f"{start}.json") != fixtures:
            raise ValueError("Wrong Duel fixtures")
        with (scratch / f"{start}.jsonl").open() as src:
            for expected, r in zip(fixtures, map(json.loads, src), strict=True):
                if any(r[k] != expected[k] for k in ("seed", "side", "arm")):
                    raise ValueError("Wrong Duel opponent or seat")
                rows.append(base.normalized(dict(r, safety=50), DUEL, DUEL, kits))
    for panel, cell, first, n, value in panels(study.design):
        root = scratch / panel / str(value)
        games, nets = schedule(models, value, cell, first, n)
        with gzip.open(root / f"{first}.json.gz") as src:
            contract = json.load(src)
        if contract["networks"][cell + "-v13-base"] != nets["v13-base"]:
            raise ValueError("Wrong engine backbone")
        for g, spec in zip(games, contract["games"], strict=True):
            if spec["safety"] != value or spec["mixed"] != g["mixed"]:
                raise ValueError("Wrong browser fixture or safety")
        path = root / f"{first}.gz"
        with gzip.open(path) as raw:
            for r, obs in zip(
                prior.collect(path, games, "browser", kits),
                map(json.loads, raw),
                strict=True,
            ):
                if r["cell"] != cell or r["rival"] != "reversal":
                    raise ValueError("Wrong Wilderness context")
                frames = obs["sample"]["frames"]
                if study.diagnostics is not None:
                    r.update(study.diagnostics(frames))
                r.update(
                    opening=frames[0][:4],
                    endX=frames[-1][0],
                    rivalX=frames[-1][2],
                    lastRoll=max((x["tick"] for x in obs["rolls"]), default=-1),
                    distinctLast100=len({tuple(x[:4]) for x in frames[-100:]}),
                )
                rows.append(base.normalized(dict(r, safety=value), panel, cell, kits))
    return rows, kits


def validate(rows, kits, study=ARCHIVE):
    sweep = study.sweep
    expected = {
        (panel, cell, seed, side, arm, value)
        for panel, blocks in study.design.items()
        for cell, first, n in blocks
        for seed, side, arm in product(range(first, first + n), (0, 1), ARMS)
        for value in (SAFETY if seed in sweep else (50,))
    }
    openings, lookup = {}, {}
    for r in rows:
        key = tuple(r[k] for k in ("panel", "cell", "seed", "side", "arm", "safety"))
        if key not in expected:
            raise ValueError("Duplicate or unknown fixture")
        expected.remove(key)
        if base.normalized(r.copy(), r["panel"], r["cell"], lookup) != r:
            raise ValueError("Incorrect loadout or terminal")
        if r["panel"] == DUEL:
            coords = r["opening"]
            if (
                len(coords) != 6
                or int(coords[5] > coords[4]) != r["side"]
                or coords != openings.setdefault((r["seed"], r["side"]), coords)
            ):
                raise ValueError("Unequal Duel openings")
        else:
            if r["opening"] != openings.setdefault(
                (r["seed"], r["side"]), r["opening"]
            ):
                raise ValueError("Unequal Wilderness openings")
            if any(r[k] != v for k, v in prior.finish(r).items()):
                raise ValueError("Wilderness outcome mismatch")
            if r["orders"] != sum(
                r[k]
                for k in (
                    "attack",
                    "cast",
                    "pray",
                    "equip",
                    "walk",
                    "rapid",
                    "eat",
                    "charge",
                    "special",
                )
            ):
                raise ValueError("Command mismatch")
            if not 0 <= r["actionDigest"] <= 0xFFFFFFFF:
                raise ValueError("Missing action signature")
            premature = int(
                r["first"] >= 0 and (r["contact"] < 0 or r["first"] < r["contact"])
            )
            if (
                premature != r["premature"]
                or r["violations"]
                != premature + r["targetErrors"] + r["skull"] + r["unconfirmedContact"]
            ):
                raise ValueError("Authorization mismatch")
        if (
            r["win"]
            and r["dead"]
            or r["ticks"] <= 0
            or bool(r["orders"]) != (r["first"] >= 0)
            or (r["result"] == "timeout" and r["ticks"] != 3000)
        ):
            raise ValueError("Impossible outcome, order count or clock")
    if expected or lookup != kits:
        raise ValueError("Missing starts or unexpected kits")
    main = [r for r in rows if r["safety"] == 50]
    for p, a, k in product(PANELS, ARMS, STRATA):
        group = [r for r in main if (r["panel"], r["arm"], r["stratum"]) == (p, a, k)]
        if len(group) != 64 or {r["book"] for r in group} != {"ancient", "standard"}:
            raise ValueError("Missing stratum or spellbook")
    return main


def bootstrap(main, study=ARCHIVE):
    results = {(r["seed"], r["side"], r["arm"]): r["utility"] / 10 for r in main}
    rng = np.random.default_rng(41001)
    for panel, blocks in study.design.items():
        strata = defaultdict(list)
        for cell, first, n in blocks:
            for s in range(first, first + n):
                delta = (
                    sum(
                        results[s, i, "v14"] - results[s, i, "reversal"] for i in (0, 1)
                    )
                    / 2
                )
                strata[cell, base.group(s)].append(delta)
        n = sum(map(len, strata.values()))
        draws = np.zeros(DRAWS)
        for values in strata.values():
            draws += rng.choice(values, size=(DRAWS, len(values))).sum(axis=1) / n
        lower = float(np.quantile(draws, 0.05))
        delta = sum(map(sum, strata.values())) / n
        yield {
            "panel": panel,
            "scoreDelta": delta,
            "lower95": round(lower, 8),
            "margin": MARGIN if panel != ESCAPE else "",
            "passes": lower > MARGIN if panel != ESCAPE else delta > 0,
        }


def sensitivity(rows, study=ARCHIVE):
    sweep = study.sweep
    paired = {
        (r["seed"], r["side"], r["arm"], r["safety"]): r
        for r in rows
        if r["seed"] in sweep
    }
    for arm, value in product(ARMS, SAFETY):
        sample = [paired[s, i, arm, value] for s, i in product(sorted(sweep), (0, 1))]

        def changed(other, arm=arm, sample=sample):
            return sum(
                r["actionDigest"]
                != paired[r["seed"], r["side"], arm, other]["actionDigest"]
                for r in sample
            )

        survived = sum(r["survived"] for r in sample)
        disengaged = sum(r["disengaged"] for r in sample)
        yield {
            "arm": arm,
            "safety": value,
            "n": len(sample),
            "policyInputs": sum(r["policySafety"] == value for r in sample),
            "changedVs0": changed(0),
            "changedVs50": changed(50),
            "survived": survived,
            "disengaged": disengaged,
            "score": round(
                (value * survived + (100 - value) * disengaged) / (100 * len(sample)), 6
            ),
            "timeouts": sum(r["result"] == "timeout" for r in sample),
        }


def gates(rows, paired, sweep, packets):
    names = [name.lower() for name in packets]
    safety = (
        any("safety" in name for name in names)
        and all(
            r["policySafety"] == r["safety"]
            for r in rows
            if r["arm"] == "v14" and r["panel"] != DUEL
        )
        and any(
            r["safety"] == 100 and r["changedVs0"] > 0
            for r in sweep
            if r["arm"] == "v14"
        )
        and all(r["changedVs0"] == 0 for r in sweep if r["arm"] == "reversal")
    )
    clean = all(
        not r["violations"] and not r["unconfirmed"] and r["result"] != "timeout"
        for r in rows
    )
    return {
        "safety": safety,
        "venues": clean
        and paired[0]["passes"]
        and any(
            r["disengaged"] and r["arm"] == "v14" and r["safety"] == 50 for r in rows
        ),
        "equipment": True,  # validate() rejects any missing or unpaired stratum.
        "packets": all(
            any(word in name for name in names)
            for word in (
                "duel arena gates fight",
                "wilderness requires native",
                "movement packet",
                "standard spell",
            )
        ),
        "deathmatch": all(p["passes"] for p in paired if p["panel"] != ESCAPE),
    }


def artifacts(rows, kits, packets, study=ARCHIVE):
    main = validate(rows, kits, study)
    paired = list(bootstrap(main, study))
    sweep = list(sensitivity(rows, study))
    verdict = gates(rows, paired, sweep, packets)
    receipt = {
        "blocks": study.design,
        "scheduleSHA256": digest(study.design),
        "sha256": study.freeze()[1],
        "seeds": len(study.holdout),
        "starts": len(rows),
        "mainStarts": len(main),
        "ticks": sum(r["ticks"] for r in rows),
        "safety": {
            "values": SAFETY,
            "pairedSeeds": len(study.sweep),
            "firstPerLevel": PAIR_N,
            "additionalStarts": len(rows) - len(main),
        },
        "packets": packets,
        "noninferiority": {
            "threshold": MARGIN,
            "confidence": 0.95,
            "draws": DRAWS,
            "unit": "seed",
            "strata": "level, equipment group",
        },
        "gates": verdict,
        "passed": all(verdict.values()),
        "startsSHA256": digest(rows),
        "kitsSHA256": digest(kits),
    }

    def line(x):
        return json.dumps(x, separators=(",", ":")).encode()

    return {
        "study.json": (json.dumps(receipt, indent=2) + "\n").encode(),
        "scores.csv": common.csv_bytes(list(base.tables(main))),
        "paired.csv": common.csv_bytes(paired),
        "safety.csv": common.csv_bytes(sweep),
        "starts.jsonl.gz": gzip.compress(
            b"".join(line(r) + b"\n" for r in rows), mtime=0
        ),
        "kits.json.gz": gzip.compress(line(kits), mtime=0),
    }


def verify(study=ARCHIVE):
    with gzip.open(study.out / "starts.jsonl.gz") as src:
        rows = list(map(json.loads, src))
    with gzip.open(study.out / "kits.json.gz") as src:
        kits = json.load(src)
    receipt = read(study.out / "study.json")
    for name, data in artifacts(rows, kits, receipt["packets"], study).items():
        if not name.endswith(".gz") and data != (study.out / name).read_bytes():
            raise ValueError("Saved score drift " + name)
    return receipt


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", type=Path)
    parser.add_argument("--packets", type=Path)
    args = parser.parse_args()
    audit(read(MODEL.with_name("training.json"))["seeds"])
    if args.run:
        if not args.packets:
            parser.error("Provide a fresh successful packet test log with --packets")
        evidence = base.packet_evidence(args.packets.read_text())
        scratch = args.run.resolve()
        simulate(scratch)
        records, dictionary = collect(scratch)
        outputs = artifacts(records, dictionary, evidence)
        OUT.mkdir(exist_ok=True)
        for file, content in outputs.items():
            (OUT / file).write_bytes(content)
    print(json.dumps(verify(), indent=2))
