"""Independent matched-kit Arena qualification using the browser Escape objective."""

import argparse
import gzip
import json
from itertools import product
from pathlib import Path

import numpy as np

import tide_referee as scorer
import unified_arena_referee as prior
from browser_qualifier import ROOT, bt, digest, read, starts
from unified_arena_referee import ARMS, DRAWS, MODES, RIVALS, TAIL, browser, frozen

OUT = ROOT / "aligned-arena-referee"
START = 4_285_100_000
DESIGN = bt.blocks(START, 128)
DESIGN_SHA256 = "07546f15026db6e71e7b4ef58cf3c53a28344223dfc44d3c6e5eb4e3da262925"


def audit():
    # The browser split audit expects 768 seeds. Check a strict superset of
    # the 512 seeds used here and exclude the complete previous Arena panel.
    envelope = {
        "arena": DESIGN,
        "unused": [("duel", START + 128, 128), ("duel", START + 2128, 128)],
    }
    previous = read(prior.OUT / "qualification.json")
    if (
        digest(DESIGN) != DESIGN_SHA256
        or digest(previous["blocks"]) != prior.DESIGN_SHA256
    ):
        raise ValueError("Changed Arena seed blocks")
    shared = browser.shared
    shared.audit(
        read(browser.MODEL.with_name("training.json"))["seeds"],
        start=START,
        design=envelope,
        development=browser.DEVELOPMENT,
        extra=shared.HOLDOUT.union(
            read(shared.MODEL.with_name("training.json"))["seeds"],
            browser.STUDY.holdout,
            starts({"previous": previous["blocks"]}),
        ),
    )


def schedule(models, cell, first, n):
    games, nets = prior.schedule(models, cell, first, n)
    for g in games:
        if cell.startswith("escape"):
            g["mixed"]["verifyEscape"] = True
        if not g["mixed"]["arenaRelease"] or g["mixed"]["safety"] != 50:
            raise ValueError("Wrong Arena runtime or safety")
    return games, nets


def simulate(folder, models, jobs):
    for cell, first, n in DESIGN:
        print("Starting", cell, first, flush=True)
        bt.batch(
            folder / cell,
            cell,
            [(cell, first, n)],
            lambda *args: schedule(models, *args),
            jobs,
        )
        print("Completed", cell, flush=True)


def score(r):
    """Apply browser scoring and verify the measured seat's accepted logout."""
    end = scorer.finish(r)
    escape = r["cell"].startswith("escape")
    result = r["result"]
    if (
        not 0 < r["ticks"] <= 3000
        or (result == "timeout" and r["ticks"] != 3000)
        or any(r[k] not in (0, 1) for k in ("dead", "win", "mutual"))
        or r["mutual"] > r["dead"]
        or (not escape and result not in ("ko", "timeout"))
        or (
            escape
            and result != "ko"
            and (result == "exit") != (min(r["z"], r["rivalZ"]) < scorer.EDGE)
        )
    ):
        raise ValueError("Invalid Arena result")
    proof = r["logoutProof"]
    if end["logout"]:
        if (
            proof
            != {
                "seat": r["side"],
                "combatLocked": True,
                "clearTicks": 11,
                "accepted": True,
            }
            or not (r["attacks"] or r["incoming"])
            or max(abs(r["x"] - r["rivalX"]), abs(r["z"] - r["rivalZ"])) < 12
        ):
            raise ValueError("No verified logout on measured seat")
    elif proof is not None:
        raise ValueError("Logout proof on a different result")
    return end


def collect(folder, models):
    rows = []
    for cell, first, n in DESIGN:
        games, nets = schedule(models, cell, first, n)
        root = folder / cell
        with gzip.open(root / f"{first}.json.gz") as src:
            contract = json.load(src)
        for label in ("timed", "v13-base"):
            if contract["networks"][cell + "-" + label] != nets[label]:
                raise ValueError("Changed opponent controller")
        for g, spec in zip(games, contract["games"], strict=True):
            if any(
                g[k] != spec[k]
                for k in (
                    "gear",
                    "safety",
                    "mixed",
                    "candidate",
                    "rival",
                    "seed",
                    "side",
                )
            ):
                raise ValueError("Changed Arena fixture")
        path = root / f"{first}.gz"
        # Reuse the browser reader's alignment, resource, legality and gap checks.
        records = scorer.collect(path, games, "anchor", {})
        with gzip.open(path) as src:
            for r, obs in zip(records, map(json.loads, src), strict=True):
                sample = obs["sample"]
                frames = sample["frames"]
                x, z = (3099, 3689) if cell.endswith("22") else (3107, 3753)
                s = r["side"]
                if frames[0][:4] != [x + s * 3, z, x + (1 - s) * 3, z]:
                    raise ValueError("Changed Arena spawn")
                rival = sample["rivalFull"]
                r.update(
                    x=frames[-1][0],
                    rivalX=frames[-1][2],
                    rivalActionDigest=rival["actionDigest"],
                    rivalTargetErrors=rival["targetErrors"],
                    logoutProof=sample.get("logoutProof"),
                )
                if obs.get("logoutProof", r["logoutProof"]) != r["logoutProof"]:
                    raise ValueError("Conflicting logout receipts")
                rows.append(r)
    return rows


def validate(rows):
    expected = {
        (cell, seed, side, rival, arm)
        for cell, first, n in DESIGN
        for seed, side, rival, arm in product(
            range(first, first + n), (0, 1), RIVALS, ARMS
        )
    }
    kit = digest(prior.study.anchor("v13"))
    for r in rows:
        key = tuple(r[k] for k in ("cell", "seed", "side", "rival", "arm"))
        if key not in expected:
            raise ValueError("Duplicate or unexpected start")
        expected.remove(key)
        if (
            any(r[k] != v for k, v in score(r).items())
            or r["panel"] != "anchor"
            or r["stratum"] != "native"
            or r["attacker"] != kit
            or r["defender"] != kit
            or r["book"] != "ancient"
            or r["unconfirmedContact"]
            or r["violations"] != r["targetErrors"]
            or r["attacks"] != r["melee"] + r["ranged"] + r["magic"]
            or r["orders"]
            != sum(
                r[k]
                for k in (
                    "attack",
                    "cast",
                    "eat",
                    "pray",
                    "walk",
                    "equip",
                    "special",
                    "rapid",
                    "charge",
                )
            )
            or not 0 <= r["targetErrors"] <= r["orders"]
            or r["rivalTargetErrors"] < 0
            or not 0 <= r["meals"] <= 2
            or not 0 <= r["rivalMeals"] <= 2
            or r["stock"] != r["endHP"] + 20 * (2 - r["meals"])
            or r["rivalStock"] != r["rivalHP"] + 20 * (2 - r["rivalMeals"])
        ):
            raise ValueError("Invalid aligned Arena record")
    if expected:
        raise ValueError("Missing paired starts")


def totals(group):
    result = prior.totals(group)
    # The browser reader expresses utility in tenths.
    result.update(
        score=sum(r["utility"] for r in group) / (10 * len(group)),
        logouts=sum(r["logout"] for r in group),
        disengaged=sum(r["disengaged"] for r in group),
    )
    return result


def intervals(group):
    """Resample paired seeds within each level. Only the measured seat can log out."""
    escape = group[0]["cell"].startswith("escape")
    by_seed = {}
    for r in group:
        entry = by_seed.setdefault(r["cell"][-2:], {}).setdefault(r["seed"], [0, 0])
        change = r["utility"] * (1 if r["arm"] == "v14" else -1)
        entry[0] += change
        if r["rival"] == "v13":
            if escape:
                entry[1] += change
            elif r["arm"] == "v14":
                entry[1] += 10 * (r["win"] - r["dead"] + r["mutual"])
    rng = np.random.default_rng(235)
    estimates = np.zeros((DRAWS, 2))
    center = np.zeros(2)
    for level in sorted(by_seed):
        data = np.array([v for _, v in sorted(by_seed[level].items())], dtype=np.int64)
        center += data.sum(axis=0)
        for i in range(0, DRAWS, 1000):
            picks = rng.integers(len(data), size=(1000, len(data)))
            estimates[i : i + 1000] += data[picks].sum(axis=1)
    scale = 10 * 2 * np.array([len(RIVALS), 1]) * sum(map(len, by_seed.values()))
    low, high = np.quantile(estimates / scale, [TAIL, 1 - TAIL], axis=0)
    direct = "vsV13Mirror" if escape else "directWinMargin"
    return {
        name: {"delta": float(d), "low": float(l), "high": float(h)}
        for name, d, l, h in zip(("field", direct), center / scale, low, high)
    }


def gates(panels):
    escape = panels["escape"]
    dm = panels["deathmatch"]["field"]
    checks = {
        "clean": all(
            p["timeouts"] == 0 and p["targetErrors"] == 0 for p in panels.values()
        ),
        "verifiedEscape": escape["v14"]["all"]["disengaged"] > 0,
        "escapeImproved": escape["field"]["low"] > 0,
        "deathmatchProtected": dm["delta"] >= 0 and dm["low"] >= -0.05,
    }
    return {**checks, "promote": all(checks.values())}


def breakdown(group):
    result = {}
    for arm in ARMS:
        own = [r for r in group if r["arm"] == arm]
        result[arm] = {
            "all": totals(own),
            **{
                rival: totals([r for r in own if r["rival"] == rival])
                for rival in RIVALS
            },
        }
    return result


def report(rows, ids):
    validate(rows)
    panels = {}
    levels = {}
    for mode in MODES:
        group = [r for r in rows if r["cell"].startswith(mode)]
        combined = totals(group)
        panels[mode] = {
            **intervals(group),
            **breakdown(group),
            "timeouts": combined["timeouts"],
            "targetErrors": combined["targetErrors"],
        }
    for cell, _, _ in DESIGN:
        group = [r for r in rows if r["cell"] == cell]
        levels[cell] = {**breakdown(group), "pairedSignatures": prior.signatures(group)}
    return {
        "decision": gates(panels),
        "panels": panels,
        "levels": levels,
        "fighters": ids,
        "safety": 50,
        "kit": prior.study.anchor("v13"),
        "blocks": DESIGN,
        "seeds": len({r["seed"] for r in rows}),
        "starts": len(rows),
        "ticks": sum(r["ticks"] for r in rows),
        "draws": DRAWS,
        "tail": TAIL,
        "scheduleSHA256": DESIGN_SHA256,
        "recordsSHA256": digest(rows),
    }


def save(folder, output, models, ids):
    rows = collect(folder, models)
    receipt = report(rows, ids)
    output.mkdir(parents=True, exist_ok=True)
    data = json.dumps(
        rows, sort_keys=True, separators=(",", ":"), allow_nan=False
    ).encode()
    (output / "starts.json.gz").write_bytes(gzip.compress(data, mtime=0))
    (output / "qualification.json").write_text(
        json.dumps(receipt, indent=2, allow_nan=False) + "\n"
    )


def verify(output, models, ids):
    for cell, first, n in DESIGN:
        schedule(models, cell, first, n)
    with gzip.open(output / "starts.json.gz") as src:
        receipt = report(json.load(src), ids)
    if digest(receipt) != digest(read(output / "qualification.json")):
        raise ValueError("Arena qualification receipt mismatch")
    return receipt["decision"]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", type=Path)
    parser.add_argument("--output", type=Path, default=OUT)
    parser.add_argument("--jobs", type=int, default=2)
    args = parser.parse_args()
    audit()
    models, ids = frozen()
    if args.run:
        simulate(args.run.resolve(), models, args.jobs)
        if ids != frozen()[1]:
            raise ValueError("Model changed during evaluation")
        save(args.run.resolve(), args.output, models, ids)
    print(json.dumps(verify(args.output, models, ids), indent=2))
