"""Independent PvP Arena qualification for the frozen unified v14 browser model."""

import argparse
import gzip
import json
from itertools import product
from pathlib import Path

import numpy as np

import arena
import unified_referee as browser
import v14_study as study
from browser_qualifier import ROOT, bt, digest, read
from v14_referee import native

OUT = ROOT / "unified-arena-referee"
MODEL_SHA256 = "f56fba1375c477c11f36c981f15f0cebb4c6f06c0df1f7c462ab8c8084b446e0"
START = 4_270_100_000
DESIGN = bt.blocks(START, 128)
DESIGN_SHA256 = "bbb60d41dc4bcc375cd9de6e2b17f25ee2762b144edc7ad07cc4ad08ff5b9a43"
ARMS = ("v14", "v13")
RIVALS = ("v13", "timed")
MODES = ("escape", "deathmatch")
DRAWS = 50_000
TAIL = 0.05 / (2 * 4)
TIMED = {
    "escape": "66c6146a5d40d904136236b527d08de69f543fc7c96decf1cc1e155df551e122",
    "deathmatch": "89f8e79af83e69facaad50e72139306906ec4661f7c08f381db97354d8247f38",
}


def audit():
    """Use the existing browser split audit on a superset including 256 unused seeds."""
    shared = browser.shared
    envelope = {
        **{cell: [(cell, first, n)] for cell, first, n in DESIGN},
        "unused": [("duel", START + 128, 128), ("duel", START + 2128, 128)],
    }
    if digest(DESIGN) != DESIGN_SHA256:
        raise ValueError("Changed Arena seed blocks")
    previous = read(shared.MODEL.with_name("training.json"))["seeds"]
    shared.audit(
        read(browser.MODEL.with_name("training.json"))["seeds"],
        start=START,
        design=envelope,
        development=browser.DEVELOPMENT,
        extra=shared.HOLDOUT.union(previous, browser.STUDY.holdout),
    )


def frozen():
    models, ids = browser.frozen()
    if ids["v14"] != MODEL_SHA256:
        raise ValueError("Arena requires the unmodified browser checkpoint")
    return {"v14": models["v14"], "v13": None}, {
        "v14": ids["v14"],
        "v13": ids["v13"],
        "timed": TIMED,
    }


def schedule(models, cell, first, count):
    mode = cell[:-2]
    dm = mode == "deathmatch"
    mid = cell.endswith("22")
    games, nets = study.schedule(cell, first, count, models, "anchor", RIVALS)
    gear, incumbent = arena.fleet_match("blue", 50, True, dm, mid)
    other, timed = arena.fleet_match("timed", 50, True, dm, mid)
    nets["timed"] = arena.round_policy(timed["policy"], dm)
    if (
        gear != other
        or arena.round_policy(incumbent["policy"], dm) != nets["v13-base"]
        or digest(nets["timed"]) != TIMED[mode]
        or (dm and nets["timed"] != nets["v13-base"])
    ):
        raise ValueError("Changed native Arena release controller or kit")
    expected = set(product(range(first, first + count), (0, 1), RIVALS, ARMS))
    for g in games:
        arm = g["candidate"]
        expected.remove((g["seed"], g["side"], g["rival"], arm))
        g["gear"] = [dict(k, spare=4675) for k in g["gear"]]
        for k, item in zip(g["gear"], gear, strict=True):
            actual = dict(item, deep=True, deathmatch=dm, studyLevel=int(cell[-2:]))
            if actual.pop("midReplay") != mid or k != actual:
                raise ValueError("Wrong Arena kit")
        m = g["mixed"]
        # Both historical rivals use the released backbone path, each with
        # its own complete policy. Only the v14 actor gets learned weights.
        m.update(
            arenaRelease=True,
            safety=50,
            opponent="v13",
            rivalBackbone=cell + ("-timed" if g["rival"] == "timed" else "-v13-base"),
        )
        native(m["defender"], arm)
        if (
            m["attacker"] != m["defender"]
            or m["actor"] != arm
            or m["backbone"] != cell + "-v13-base"
            or m.get("weights") != (models[arm]["weights"] if arm == "v14" else None)
            or not m["simultaneous"]
            or not m["allowArea"]
            or any(
                m.get(k)
                for k in (
                    "verifyEscape",
                    "session",
                    "fleet",
                    "support",
                    "forceTranslation",
                )
            )
            or g["safety"] != 50
            or not g["encounter"]["recordResources"]
            or not g.get("recordTimeout")
        ):
            raise ValueError("Wrong Arena controller or permissions")
    if expected:
        raise ValueError("Incomplete Arena schedule")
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
    """Rebuild the Arena terminal in its actual priority order from final observations."""
    escape = r["cell"].startswith("escape")
    gap = max(abs(r["x"] - r["rivalX"]), abs(r["z"] - r["rivalZ"]))
    own, other = r["z"] < 3520, r["rivalZ"] < 3520
    if r["dead"] or r["win"]:
        result = "ko"
    elif escape and gap >= 12:
        result = "draw"
    elif escape and (own or other):
        result = "exit"
    else:
        result = "timeout"
    if (
        r["result"] != result
        or not 0 < r["ticks"] <= 3000
        or (result == "timeout" and r["ticks"] != 3000)
        or any(r[k] not in (0, 1) for k in ("dead", "win", "mutual"))
        or r["dead"] + r["win"] > 1
        or r["mutual"] > r["dead"]
    ):
        raise ValueError("Invalid Arena finish")
    alive = int(not r["dead"] and result != "timeout")
    return {
        "survived": alive,
        "ownExit": int(result == "exit" and own),
        "rivalExit": int(result == "exit" and other),
        "utility": 5 * r["win"] + 4 * alive * escape,
    }


def collect(folder, models):
    rows = []
    for cell, first, n in DESIGN:
        games, _ = schedule(models, cell, first, n)
        path = folder / cell / f"{first}.gz"
        records = study.f.records(path, games, "arena")
        with gzip.open(path) as src:
            for r, raw in zip(records, map(json.loads, src), strict=True):
                frames = raw["sample"]["frames"]
                start = frames[0]
                x, z = (3099, 3689) if cell.endswith("22") else (3107, 3753)
                side = r["side"]
                if (
                    start[:4] != [x + side * 3, z, x + (1 - side) * 3, z]
                    or start[6] != 4151
                    or start[16:22] != [99, 2, 99, 2, 70, 70]
                    or any(h["style"] == "bind" for h in raw["rolls"])
                ):
                    raise ValueError(
                        "Wrong opening position, resources, weapon or spell"
                    )
                r["x"], r["z"], r["rivalX"], r["rivalZ"] = frames[-1][:4]
                rival = raw["sample"]["rivalFull"]
                r["rivalActionDigest"] = rival["actionDigest"]
                r["rivalTargetErrors"] = rival["targetErrors"]
                r.update(score(r))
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
    for r in rows:
        key = tuple(r[k] for k in ("cell", "seed", "side", "rival", "arm"))
        if key not in expected:
            raise ValueError("Duplicate or unpaired Arena start")
        expected.remove(key)
        if (
            any(r[k] != v for k, v in score(r).items())
            or r["panel"] != "arena"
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
            raise ValueError("Invalid Arena record")
    if expected:
        raise ValueError("Missing Arena starts")


def totals(group):
    def count(key):
        return sum(r[key] for r in group)

    return {
        "starts": len(group),
        "wins": count("win"),
        "losses": count("dead") - count("mutual"),
        "mutual": count("mutual"),
        "draws": sum(r["result"] == "draw" for r in group),
        "exits": sum(r["result"] == "exit" for r in group),
        "ownExits": count("ownExit"),
        "rivalExits": count("rivalExit"),
        "timeouts": sum(r["result"] == "timeout" for r in group),
        "survived": count("survived"),
        "score": count("utility") / (5 * len(group)),
        "ticks": count("ticks"),
        "targetErrors": count("targetErrors") + count("rivalTargetErrors"),
    }


def intervals(group):
    """Keep the full paired seed in each draw, independently sampling each level."""
    by_seed = {}
    for r in group:
        level = r["cell"][-2:]
        entry = by_seed.setdefault(level, {}).setdefault(r["seed"], [0, 0])
        entry[0] += r["utility"] * (1 if r["arm"] == "v14" else -1)
        if r["arm"] == "v14" and r["rival"] == "v13":
            entry[1] += r["win"] - (r["dead"] - r["mutual"])
    rng = np.random.default_rng(235)
    estimates = np.zeros((DRAWS, 2))
    center = np.zeros(2)
    for level in sorted(by_seed):
        data = np.array([v for _, v in sorted(by_seed[level].items())], dtype=np.int64)
        center += data.sum(axis=0)
        for i in range(0, DRAWS, 1000):
            picks = rng.integers(len(data), size=(1000, len(data)))
            estimates[i : i + 1000] += data[picks].sum(axis=1)
    scale = np.array([5 * 2 * len(RIVALS), 2]) * sum(map(len, by_seed.values()))
    low, high = np.quantile(estimates / scale, [TAIL, 1 - TAIL], axis=0)
    return {
        name: {"delta": float(d), "low": float(l), "high": float(h)}
        for name, d, l, h in zip(("field", "direct"), center / scale, low, high)
    }


def gates(panels):
    clean = all(p["timeouts"] == 0 and p["targetErrors"] == 0 for p in panels.values())
    protected = all(
        p["field"]["delta"] >= 0 and p["field"]["low"] >= -0.05 for p in panels.values()
    )
    improved = [
        mode
        for mode, p in panels.items()
        if p["field"]["low"] > 0
        and all(2 * p["v14"][r]["wins"] > p["v14"][r]["starts"] for r in RIVALS)
    ]
    return {
        "clean": clean,
        "protected": protected,
        "improved": improved,
        "promote": bool(clean and protected and improved),
    }


def signatures(rows):
    """Diagnostic only. The engine logs a 32-bit digest for each actor's orders."""
    pairs = {}
    for r in rows:
        pair = pairs.setdefault((r["seed"], r["side"], r["rival"]), {})
        pair[r["arm"]] = tuple(
            r[k]
            for k in (
                "actionDigest",
                "rivalActionDigest",
                "ticks",
                "result",
                "win",
                "dead",
                "mutual",
            )
        )
    return {
        "pairs": len(pairs),
        "matched": sum(p["v14"] == p["v13"] for p in pairs.values()),
    }


def report(rows, ids):
    validate(rows)
    panels = {}
    for mode in MODES:
        group = [r for r in rows if r["cell"].startswith(mode)]
        panels[mode] = {
            **intervals(group),
            **{k: totals(group)[k] for k in ("timeouts", "targetErrors")},
        }
        for arm in ARMS:
            own = [r for r in group if r["arm"] == arm]
            panels[mode][arm] = {
                "all": totals(own),
                **{
                    rival: totals([r for r in own if r["rival"] == rival])
                    for rival in RIVALS
                },
            }
    return {
        "decision": gates(panels),
        "panels": panels,
        "levels": {
            cell: {
                arm: {
                    rival: totals(
                        [
                            r
                            for r in rows
                            if r["cell"] == cell
                            and r["arm"] == arm
                            and r["rival"] == rival
                        ]
                    )
                    for rival in RIVALS
                }
                for arm in ARMS
            }
            for cell, _, _ in DESIGN
        },
        "pairedSignatures": {
            cell: signatures([r for r in rows if r["cell"] == cell])
            for cell, _, _ in DESIGN
        },
        "fighters": ids,
        "safety": 50,
        "kit": study.anchor("v13"),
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
