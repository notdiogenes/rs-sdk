"""Independent paired local benchmark for the unified v15 Parallel Starts study."""

import argparse
import gzip
import hashlib
import json
from collections import defaultdict
from functools import partial
from itertools import product
from pathlib import Path

import numpy as np

import v15_horizon_referee as horizon
import v15_joint_referee as joint
import v15_retention_referee as retention
import v15_sequence_referee as ref
import v15_sustain_referee as sustain
from browser_qualifier import ROOT, bt, digest, read, starts

SOURCE = ROOT / "v15-parallel"
OUTPUT = ROOT / "v15-parallel-referee"
START = 4_294_900_000
DEV = range(4_231_000_000, 4_240_000_000)
TRANSFER = {"transfer": bt.blocks(4_239_500_000, 24, ("escape30", "escape22"))}
N = 32
DESIGN = {
    "arena": bt.blocks(START, N),
    "browser": bt.blocks(START + N, N),
    "duel": [("duel", START + 2 * N, N), ("staff", START + 3 * N, N)],
}
PLAN = "ad77e6d99c5e9eb6deef3dbe17a15b99951063ed6042f6422937d40a95f9a09b"
RIVALS = ("v14",)
CONTROLS = ("v14", "step0", "pooled")
POOLED = "28167870a97e67f52cda7b8a7c8bd198c56ced069fd4f4166296d1bd58addd77"
RADII = (1, 3, 7, 15, 31, 63, 127, None)


def audit(used):
    envelope = {"audit": bt.blocks(START, 192)}
    held = set(starts(DESIGN))
    transfer_seeds = set(starts(TRANSFER))
    if (SOURCE / "depth.json").is_file():
        transfer = read(SOURCE / "depth.json")
        blob = (SOURCE / "depth.json.gz").read_bytes()
        if (
            hashlib.sha256(blob).hexdigest() != transfer["sha256"]
            or {r["seed"] for r in json.loads(gzip.decompress(blob))} != transfer_seeds
        ):
            raise ValueError("Changed transfer probe")
    prior_seeds = ref.historical_seeds()
    prior_seeds.update(starts(sustain.DESIGN))
    # Development openings deliberately match the pooled study. Holdout
    # openings must be unseen by both runs.
    pooled_training = set(read(sustain.SOURCE / "training.json")["seeds"])
    prior_seeds.update(starts(horizon.DESIGN))
    prior_seeds.update(read(horizon.SOURCE / "training.json")["seeds"])
    probe = read(horizon.SOURCE / "depth.json")
    raw = (horizon.SOURCE / "depth.json.gz").read_bytes()
    if hashlib.sha256(raw).hexdigest() != probe["sha256"]:
        raise ValueError("Changed historical depth probe")
    prior_seeds.update(r["seed"] for r in json.loads(gzip.decompress(raw)))
    prior_seeds.update(starts(joint.prior.DESIGN))
    prior_seeds.update(read(joint.prior.SOURCE / "training.json")["seeds"])
    prior_seeds.update(starts(retention.DESIGN))
    prior_seeds.update(read(retention.SOURCE / "training.json")["seeds"])
    prior_seeds.update(starts(joint.DESIGN))
    prior_seeds.update(read(joint.SOURCE / "training.json")["seeds"])
    prior_seeds.update(starts(ref.DESIGN))
    prior_seeds.update(read(ref.MODEL.with_name("training.json"))["seeds"])
    if (
        digest(DESIGN) != PLAN
        or len(held) != 10 * N
        or max(held) >= 2**32
        or not held < set(starts(envelope))
        or any(s in DEV for s in prior_seeds | held)
        or pooled_training & held
        or transfer_seeds & (prior_seeds | pooled_training | set(used) | held)
        or len(used) != len(set(used))
        or any(s not in DEV for s in used)
    ):
        raise ValueError("Changed or overlapping seeds")
    ref.baseline.shared.audit(
        used,
        start=START,
        design=envelope,
        development=DEV,
        extra=prior_seeds | pooled_training,
    )


def references():
    models, ids = sustain.frozen()
    if ids["step18"] != POOLED:
        raise ValueError("Changed pooled checkpoint")
    return {
        "v14": models["v14"],
        "step0": models["step0"],
        "pooled": models["step18"],
    }, {"v14": ids["v14"], "step0": ids["step0"], "pooled": POOLED}


schedule = horizon.schedule


def blocks():
    for venue, rival in product(("arena", "browser"), RIVALS):
        yield venue, rival, DESIGN[venue]


def duel_blocks(models, *, arms):
    roster = {a: None if a == "v14" else models[a] for a in arms}
    for rival in RIVALS:
        for cell, first, n in DESIGN["duel"]:
            yield rival, cell, (first, n, roster, cell == "staff", rival, False, True)


def panel(arms):
    return {
        "blocks": blocks,
        "schedule": partial(schedule, arms=arms),
        "duel_blocks": partial(duel_blocks, arms=arms),
    }


def simulate(folder, models, ids, jobs, arms):
    ref.simulate(folder, models, ids, jobs, **panel(arms))


def collect(folder, models, ids, arms):
    rows = ref.collect(folder, models, ids, **panel(arms))
    ref.validate(rows, design=DESIGN, rivals=RIVALS, arms=arms)
    return rows


def decision(radius, recent):
    """Independent stopping rule. `recent` contains only one distance band."""
    if radius is None:
        return "full"
    if recent[-1] >= 10:
        return "advance"
    window = recent[-6:]
    if (
        len(window) == 6
        and all(v < 10 for v in window)
        and sum(window[3:]) <= sum(window[:3])
    ):
        return "stall"
    return "repeat"


VENUES = ("arena", "browser")


def combined(decisions):
    if all(decisions[v] == "full" for v in VENUES):
        return "full"
    if all(decisions[v] in ("full", "stall") for v in VENUES):
        return "stall"
    return "repeat"


def expected_batch(step, radii):
    # Both runs use common openings, equipment and opponents. Only the
    # starting-depth draw uses the current band for this specific venue.
    return {
        key: depth
        for venue in VENUES
        for key, depth in sustain.expected_batch(step, radii[venue]).items()
        if key[0] == venue
    }


def verify_training(rows, training, bank, baseline, *, complete=True):
    """Check every opening, terminal reward, update norm and advance or stop."""
    stages = training["stages"]
    names = [f"step{i}" for i in range(len(stages) + 1)]
    if (
        not stages
        or set(bank) != set(names)
        or bank["step0"]["weights"] != baseline
        or training["starts"] != len(rows)
        or len(rows) != 384 * len(stages)
        or sorted({r["seed"] for r in rows}) != training["seeds"]
    ):
        raise ValueError("Invalid checkpoint set or training manifest")
    groups = defaultdict(dict)
    for r in rows:
        key = tuple(r[k] for k in ("venue", "cell", "seed", "side", "rival"))
        batch = groups[r["stage"]]
        reward = (
            (r["alive"] + r["away"]) / 2 if r["cell"].startswith("escape") else r["win"]
        )
        if (
            key in batch
            or r["phase"] != "train"
            or r["arm"] != "actor"
            or r["study"] != "parallel"
            or any(r[k] not in (0, 1) for k in ("alive", "away", "win", "timeout"))
            or reward != r["reward"]
            or (r["timeout"] and reward)
            or r["away"] > r["alive"]
        ):
            raise ValueError("Duplicate start or invalid development outcome")
        batch[key] = r

    prior = baseline
    counts = {v: [] for v in VENUES}
    bands = dict.fromkeys(VENUES, 0)
    terminal = False
    for i, stage in enumerate(stages, 1):
        radii = {v: RADII[bands[v]] for v in VENUES}
        if terminal or stage["radii"] != radii:
            raise ValueError("Unexpected distance or update after termination")
        weights = bank[names[i]]["weights"]
        if (
            np.shape(weights) != (1187,)
            or not np.isfinite(weights).all()
            or weights[:290] != baseline[:290]
            or weights[-1] != 0.15
            or not np.isclose(
                np.linalg.norm(np.subtract(weights, prior)), stage["updateNorm"]
            )
        ):
            raise ValueError("Changed model, update norm or temperature")
        prior = weights
        batch = groups[i]
        if {k: r["depth"] for k, r in batch.items()} != expected_batch(i, radii):
            raise ValueError("Changed training schedule or depth")
        modes = defaultdict(list)
        for r in batch.values():
            modes[r["venue"] + "/" + r["cell"][:-2]].append(r)
        observed = {
            k: {
                field: sum(r[field] for r in group)
                for field in ("alive", "away", "win", "timeout")
            }
            for k, group in modes.items()
        }
        escaped = sum(
            observed[f"{venue}/escape"]["away"] for venue in DESIGN if venue != "duel"
        )
        if stage["byMode"] != observed or stage["escape"]["away"] != escaped:
            raise ValueError("Wrong development outcomes")
        statuses = {}
        for venue in VENUES:
            counts[venue].append(observed[venue + "/escape"]["away"])
            statuses[venue] = decision(radii[venue], counts[venue])
            if statuses[venue] == "advance":
                counts[venue].clear()
                bands[venue] += 1
        status = combined(statuses)
        if stage["decisions"] != statuses or status != stage["decision"]:
            raise ValueError("Incorrect distance decision")
        terminal = status in ("stall", "full")
    if complete and not terminal:
        raise ValueError("Training ended before a stall or a standard batch")
    return names[1:]


def frozen(source=SOURCE, *, complete=True):
    models, ids = references()
    training = read(source / "training.json")
    for path, field in (
        (source / "model.json", "modelSha256"),
        (source / "starts.json.gz", "sha256"),
        (horizon.SOURCE / "model.json", "sourceSha256"),
    ):
        if hashlib.sha256(path.read_bytes()).hexdigest() != training[field]:
            raise ValueError("Changed development file")
    if training["temperature"] != 0.15:
        raise ValueError("Changed temperature")
    bank = read(source / "model.json")
    with gzip.open(source / "starts.json.gz") as src:
        updates = verify_training(
            json.load(src), training, bank, models["step0"], complete=complete
        )
    for name in updates:
        models[name] = bank[name]["weights"]
        ids[name] = digest(models[name])
    ids["training"] = digest(training)
    return models, ids


def arms_for(ids):
    steps = tuple(f"step{i}" for i in range(1, len(ids) - len(CONTROLS)))
    if set(ids) != {*CONTROLS, *steps, "training"}:
        raise ValueError("Incomplete model IDs")
    return CONTROLS + steps


def batches(ids):
    steps = arms_for(ids)[len(CONTROLS) :]
    for i in range(0, len(steps), 2):
        arms = steps[i : i + 2]
        yield arms[0], arms, {a: ids[a] for a in (*CONTROLS, *arms)}


def comparisons(group, measured):
    return {
        a: ref.paired(
            group, measured=a, references=tuple(k for k in CONTROLS if k != a)
        )
        for a in measured[1:]
    }


def report(rows, ids):
    measured = arms_for(ids)
    ref.validate(rows, design=DESIGN, rivals=RIVALS, arms=measured)
    cells = defaultdict(list)
    modes = defaultdict(list)
    loadouts = defaultdict(list)
    for r in rows:
        if r["panel"] == "duel" and not 0 <= r.get("delayedMutual", -1) <= r["mutual"]:
            raise ValueError("Missing or invalid knockout settlement")
        cells["/".join(r[k] for k in ("panel", "cell", "rival"))].append(r)
        key = r["panel"] + "/" + r["cell"].rstrip("023")
        modes[key].append(r)
        if r["panel"] == "browser":
            loadouts[key + "/" + r["stratum"]].append(r)

    def summary(group):
        result = {}
        for a in measured:
            subset = [r for r in group if r["arm"] == a]
            score = ref.totals(subset)
            if subset[0]["panel"] != "arena":
                score["beforeContactTimeout"] = sum(
                    r["timeout"] for r in subset if r["contact"] < 0
                )
            result[a] = score
        return result

    return {
        "models": ids,
        "design": DESIGN,
        "safety": 50,
        "starts": len(rows),
        "seeds": len(set(starts(DESIGN))),
        "ticks": sum(r["ticks"] for r in rows),
        "delayedMutual": sum(r.get("delayedMutual", 0) for r in rows),
        "recordsSHA256": digest(rows),
        "cells": {k: summary(v) for k, v in cells.items()},
        "byMode": {k: summary(v) for k, v in modes.items()},
        "byLoadout": {
            k: {
                a: {
                    field: tot[field]
                    for field in (
                        "n",
                        "score",
                        "noContact",
                        "beforeContactTimeout",
                        "timeout",
                        "win",
                        "survived",
                        "ownExit",
                        "logout",
                    )
                }
                for a, tot in summary(v).items()
            }
            for k, v in sorted(loadouts.items())
        },
        "paired": {k: comparisons(v, measured) for k, v in modes.items()},
        "pairedCells": {k: comparisons(v, measured) for k, v in cells.items()},
        "transitions": {
            k: {a: retention.transitions(v, a) for a in measured[2:]}
            for k, v in modes.items()
        },
    }


def save(folder, output, models, ids):
    ctrl_ids = {a: ids[a] for a in CONTROLS}
    rows = collect(folder / "controls", models, ctrl_ids, CONTROLS)
    for name, arms, subset in batches(ids):
        rows.extend(collect(folder / name, models, subset, arms))
    publish(output, rows, ids)


def publish(output, rows, ids):
    receipt = report(rows, ids)
    output.mkdir(parents=True, exist_ok=True)
    blob = json.dumps(
        rows, sort_keys=True, separators=(",", ":"), allow_nan=False
    ).encode()
    (output / "starts.json.gz").write_bytes(gzip.compress(blob, mtime=0))
    (output / "qualification.json").write_text(
        json.dumps(receipt, allow_nan=False, indent=2) + "\n"
    )


def verify(output, ids):
    with gzip.open(output / "starts.json.gz") as src:
        receipt = report(json.load(src), ids)
    if digest(receipt) != digest(read(output / "qualification.json")):
        raise ValueError("Referee receipt mismatch")
    return receipt


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group()
    for label in ("run", "controls", "updates", "collect", "pair"):
        modes.add_argument("--" + label, type=Path)
    parser.add_argument(
        "--snapshot", type=Path, help="Immutable checkpoint snapshot for --pair"
    )
    parser.add_argument("--jobs", type=int, choices=(1, 2), default=2)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    if bool(args.pair) != bool(args.snapshot):
        parser.error("--pair and --snapshot must be used together")
    if args.controls or args.run:
        audit([DEV.start + 10000])
        controls, ids = references()
        folder = (args.controls or args.run) / "controls"
        simulate(folder, controls, ids, args.jobs, CONTROLS)
        if args.controls:
            print("Verified controls", len(collect(folder, controls, ids, CONTROLS)))
            return
    source = args.snapshot or SOURCE
    models, ids = frozen(source, complete=not args.pair)
    training = read(source / "training.json")
    audit(training["seeds"])
    if args.pair:
        name, arms, subset = list(batches(ids))[-1]
        if len(arms) == 1 and training["stages"][-1]["decision"] not in (
            "stall",
            "full",
        ):
            parser.error("Only the final batch may contain one update")
        folder = args.pair / name
        simulate(folder, models, subset, args.jobs, arms)
        print("Verified updates", arms, len(collect(folder, models, subset, arms)))
        return
    folder = args.run or args.updates or args.collect
    if args.run or args.updates:
        for name, arms, subset in batches(ids):
            simulate(folder / name, models, subset, args.jobs, arms)
    if folder:
        if frozen()[1] != ids:
            raise ValueError("Changed checkpoints during evaluation")
        save(folder, args.output, models, ids)
    receipt = verify(args.output, ids)
    print("Verified", receipt["starts"], "starts on", receipt["seeds"], "fresh seeds")
    for k, v in receipt["byMode"].items():
        print(k, {a: round(t["score"], 4) for a, t in v.items()})


if __name__ == "__main__":
    main()
