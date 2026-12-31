"""Held-out v14 comparisons with identical equipment on both sides and both surfaces."""

import argparse
import gzip
import json
import tempfile
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from itertools import product
from pathlib import Path

import numpy as np

import v15_midpoint_referee as mid
from browser_qualifier import ROOT, bt, read, starts
from v14_study import anchor, outfit

pop = mid.prior
old = pop.previous
SOURCE = ROOT / "v15-matched"
OUT = ROOT / "v15-matched-referee"
FIRST = 4_294_750_000
N = 16
KITS = ("fixed", "varied")
VENUES = ("arena", "browser")
PROBES = {"fixed": (8, 14, 20, 24), "varied": (14, 24, 32, 40)}
DESIGN = {
    name: bt.blocks(
        FIRST + index * N, N, old.old.CELLS if name == "standard" else old.old.CELLS[:2]
    )
    for index, name in enumerate(("standard", "open", "depth"))
}


def check_seeds(used):
    # Retain the previous exclusions, including quarantined starts and the midpoint probes.
    prior_seeds = {
        r["seed"]
        for r in json.loads(
            gzip.decompress((pop.SOURCE / "starts.json.gz").read_bytes())
        )
    }
    previous_held = pop.check_seeds(prior_seeds)
    seen = prior_seeds | previous_held | set(starts({"midpoint": mid.DESIGN}))
    held = set(starts(DESIGN))
    pop.check_seeds(used | held)
    if len(held) != 8 * N or (used & held) or (used | held) & seen:
        raise ValueError("Seed overlap")
    return held


def digest(obj):
    return old.sha(json.dumps(obj, sort_keys=True, separators=(",", ":")).encode())


def audit():
    baseline, _ = mid.audit()
    report = read(SOURCE / "training.json")
    bank = read(SOURCE / "model.json")
    blob = (SOURCE / "starts.json.gz").read_bytes()
    rows = json.loads(gzip.decompress(blob))
    if (
        old.sha(blob) != report["sha256"]
        or old.sha((SOURCE / "model.json").read_bytes()) != report["model"]
        or old.sha((pop.SOURCE / "model.json").read_bytes()) != report["source"]
        or set(bank) != {f"step{i}" for i in range(9)}
        or bank["step0"] != baseline["step8"]
        or any(
            len(w) != 1811
            or w[:290] != bank["step0"][:290]
            or w[-1] != 0.45
            or not np.isfinite(w).all()
            for w in bank.values()
        )
        or len(rows) != 4096
        or len(rows) != report["starts"]
    ):
        raise ValueError("Training provenance changed")
    seeds = {r["seed"] for r in rows}
    check_seeds(seeds)
    if len(seeds) != 128:
        raise ValueError("Bad training seed count")
    for step in range(1, 9):
        batch = [r for r in rows if r["step"] == step]
        counts = Counter(r["rival"] for r in batch)
        if (
            counts != report["stages"][step - 1]["opponents"]
            or len(counts) != 8
            or set(counts.values()) != {64}
        ):
            raise ValueError("Unbalanced roster")
        for kit, venue in product(KITS, VENUES):
            block = [r for r in batch if r["kit"] == kit and r["venue"] == venue]
            expected = {
                d: 16 for d in PROBES[kit] if d != (24 if kit == "fixed" else 14)
            }
            if len(block) != 128 or Counter(
                r["depth"] for r in block if r["cell"].startswith("escape")
            ) != {None: 16, **expected}:
                raise ValueError("Invalid depth budget")
    return {"v14": baseline["v14"], **bank}, report["model"]


def schedule(models, panel, kit, venue, cell, first, n):
    if panel == "depth":
        batch, nets = old.old.prior.schedule(
            models, venue, "v14", cell, first, n, arms=pop.ARMS
        )
    else:
        kind = venue if panel == "standard" else "legacy" + venue.capitalize()
        batch, nets = old.schedule(models, kind, cell, first, n)
    games = []
    for g in batch:
        gear = anchor("v14") if kit == "fixed" else outfit(g["seed"])
        m = dict(g["mixed"], defender=gear, attacker=gear)
        if g["candidate"] != "v14":
            m["explore"] = mid.stream(g["seed"], g["side"], 0)
        for d in PROBES[kit] if panel == "depth" else (None,):
            test = dict(m)
            if d is not None:
                test.update(development=True, curriculumDepth=d)
            games.append(
                dict(
                    g, mixed=test, encounter=dict(g["encounter"], recordResources=True)
                )
            )
    return games, nets


def score(panel, kit, venue, g, r):
    m = g["mixed"]
    gear = anchor("v14") if kit == "fixed" else outfit(g["seed"])
    if (
        m["defender"] != gear
        or m["attacker"] != gear
        or m["opponent"] != "v14"
        or g["safety"] != 50
        or r["sample"]["rivalFull"]["targetErrors"]
    ):
        raise ValueError("Unmatched fixture")
    if panel == "depth":
        row = pop.score(g, r, "depth" + venue.capitalize())
    else:
        row = old.score(
            g, r, venue if panel == "standard" else "legacy" + venue.capitalize()
        )
    row.update(
        venue=venue,
        kit=kit,
        trial=panel,
        gear=digest(gear),
        stream=m.get("explore"),
        start=r["sample"]["frames"][0][:4],
    )
    return row


def evaluate(folder, models, task):
    panel = task[0]
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        path, games = bt.batch(
            Path(tmp),
            "-".join(task),
            DESIGN[panel],
            lambda *args: schedule(models, *task, *args),
            2,
        )
        with gzip.open(path) as f:
            rows = [
                score(*task, g, r)
                for g, r in zip(games, map(json.loads, f), strict=True)
            ]
    print(task, len(rows), flush=True)
    return rows


def tasks():
    for kit, venue in product(KITS, VENUES):
        for p in ("standard", "open"):
            yield p, kit, venue
    for kit, venue in product(KITS, VENUES):
        yield "depth", kit, venue


def validate(rows, design=DESIGN):
    matched = defaultdict(dict)
    for r in rows:
        key = (
            r["trial"],
            r["kit"],
            r["seed"],
            r["side"],
            r["arm"],
            r["role"],
            r.get("depth"),
        )
        if r["venue"] in matched[key] or r["rival"] != "v14":
            raise ValueError("Duplicate or wrong rival")
        matched[key][r["venue"]] = (r["gear"], r["start"], r["stream"])
    if len(matched) != 2560 or {r["seed"] for r in rows} != set(starts(design)):
        raise ValueError("Incomplete matches")
    for pair in matched.values():
        if set(pair) != set(VENUES) or pair["arena"] != pair["browser"]:
            raise ValueError("Mismatched equipment, lane or stream")


def summary(rows, design=DESIGN):
    validate(rows, design)
    results = {}
    for kit in KITS:
        group = [r for r in rows if r["kit"] == kit]
        panels = old.summary([r for r in group if r["trial"] != "depth"])
        probes = pop.compare([r for r in group if r["trial"] == "depth"])
        # The historic score combines survival with escape. Also contrast each
        # observed outcome directly, pairing both seats per seed within level.
        splits = defaultdict(list)
        for row in group:
            if row["role"] == "escape":
                label = row["venue"] + "/" + str(row.get("depth", "standard"))
                splits[label].append(row)
        effects = {}
        for label, block in splits.items():
            effects[label] = {
                field: old.old.prior.ref.paired(
                    [dict(r, utility=10 * r[field]) for r in block],
                    measured="step8",
                    references=("step0",),
                )["step0"]
                for field in ("away", "dead", "win")
            }
        results[kit] = {"panels": panels, "depths": probes, "differences": effects}
    return results


def run(folder):
    models, digest_id = audit()
    folder.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(max_workers=2) as pool:

        def play(task):
            part = evaluate(folder, models, task)
            dest = folder / ("-".join(task) + ".json.gz")
            dest.write_bytes(
                gzip.compress(json.dumps(part, separators=(",", ":")).encode(), mtime=0)
            )
            return part

        rows = [r for block in pool.map(play, tasks()) for r in block]
    publish(rows, digest_id)


def pooled(rows):
    """Pair checkpoint deltas by seed. Keep depths, kits, seats and venues together."""
    result = {}
    for name in ("trainingDistances", "standard", "deathmatch"):
        if name == "trainingDistances":
            block = [
                r
                for r in rows
                if r["trial"] == "depth"
                and r["depth"] in ((8, 14, 20) if r["kit"] == "fixed" else (24, 32, 40))
            ]
        else:
            role = "escape" if name == "standard" else "deathmatch"
            block = [r for r in rows if r["trial"] == "standard" and r["role"] == role]
        arms = pop.ARMS if name == "trainingDistances" else old.ARMS
        fields = (
            ("win", "dead", "timeout")
            if name == "deathmatch"
            else ("away", "ownExit", "logout", "win", "dead", "timeout")
        )
        entry = {}
        for arm in arms:
            group = [r for r in block if r["arm"] == arm]
            entry[arm] = dict(
                starts=len(group), **{k: sum(r[k] for r in group) for k in fields}
            )
        rng = np.random.default_rng(235)
        strata = []
        for cell in sorted({r["cell"] for r in block}):
            deltas = []
            for seed in sorted({r["seed"] for r in block if r["cell"] == cell}):
                pair = []
                for arm in pop.ARMS:
                    sample = [r for r in block if r["seed"] == seed and r["arm"] == arm]
                    if len(sample) != (24 if name == "trainingDistances" else 8):
                        raise ValueError("Wrong seed cluster")
                    pair.append(
                        np.mean([[r[k] for k in fields] for r in sample], axis=0)
                    )
                deltas.append(pair[1] - pair[0])
            if len(deltas) != N:
                raise ValueError("Wrong stratum")
            strata.append(
                np.array(deltas)[rng.integers(N, size=(10000, N))].mean(axis=1)
            )
        ci = np.quantile(np.mean(strata, axis=0), [0.025, 0.975], axis=0).T.tolist()
        entry["interval95"] = dict(zip(fields, ci, strict=True))
        result[name] = entry
    return result


def publish(rows, digest_id):
    results = summary(rows)
    blob = gzip.compress(json.dumps(rows, separators=(",", ":")).encode(), mtime=0)
    report = {
        "starts": len(rows),
        "seeds": len(set(starts(DESIGN))),
        "trials": Counter(r["trial"] for r in rows),
        "model": digest_id,
        "sha256": old.sha(blob),
        "results": results,
        "pooled": pooled(rows),
    }
    OUT.mkdir(exist_ok=True)
    (OUT / "starts.json.gz").write_bytes(blob)
    (OUT / "qualification.json").write_text(
        json.dumps(report, indent=2, allow_nan=False) + "\n"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    run(parser.parse_args().folder.resolve())
