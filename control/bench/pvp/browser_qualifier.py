"""Independent all-purpose browser gate for one frozen v14. No training or selection."""

import argparse
import gzip
import json
import os
import re
import subprocess
from collections import defaultdict
from itertools import product
from pathlib import Path

import numpy as np

import tide_referee as prior
import tide_study as study
from full_referee import SUPPORT, bt, common
from v14_referee import digest, read, starts
from v14_study import outfit

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parents[2]
ENGINE = REPO / "server/engine"
OUT = ROOT / "browser-qualification"
ESCAPE, WILD, DUEL = PANELS = ("escape", "deathmatch", "duel")
ARMS = ("v14", "reversal")
SAFETY = (0, 25, 50, 75, 100)
STRATA = (
    "matched",
    "different",
    "mild-",
    "mild+",
    "unarmed",
    "depleted",
    "strong-",
    "strong+",
)
START = 3_980_000_000
DESIGN = {
    ESCAPE: [("escape30", START, 64), ("escape22", START + 2000, 64)],
    WILD: [("deathmatch30", START + 1000, 64), ("deathmatch22", START + 3000, 64)],
    DUEL: [("duel", START + 1128, 128)],
}
DRAWS = 50000
MARGIN = -0.05


def frozen():
    models, hashes = prior.frozen()
    if (
        hashes["v14"]
        != "f7fffc6bc8779267db078030d559489dd3aa504c8bd69faa6e7e3e2308dd18c2"
    ):
        raise ValueError("Wrong browser candidate")
    return {k: models[k] for k in ARMS}, hashes


def audit():
    import ice_pursuit_v13_parity as paired
    import zero_escape_history as history
    import zero_escape_referee as qualified

    used = set(starts(DESIGN))
    envelope = qualified.check_split([bt.blocks(START, 256)])
    old = qualified.seeds(qualified.DESIGN + [paired.DESIGN, *history.PANELS.values()])
    if (
        len(used) != 384
        or not used < envelope
        or used & old
        or used & set(starts(prior.DESIGN))
        or used & set(starts(prior.previous.DESIGN))
        or used & prior.development()
        or used & prior.previous.development()
    ):
        raise ValueError("Duplicate or previously used seeds")
    history.legacy.audit(
        [
            history.close.FIT,
            history.close.VALID,
            *history.close.PANELS.values(),
            *history.PANELS.values(),
            *DESIGN.values(),
        ]
    )
    return used


def group(seed):
    return STRATA[seed % 8]


def pair(seed):
    label = group(seed)
    if label in ("matched", "different", "unarmed", "depleted"):
        a, b = study.pair(seed)
        prior.equipment(label, a, b)
        return a, b
    weak, strong = outfit(seed), outfit(seed)
    for kit in weak, strong:
        kit["pack"] = [s for s in kit["pack"] if s[0] != 385]
    if label.startswith("strong"):
        for kit in weak, strong:
            kit["pack"] = [
                s for s in kit["pack"] if s[0] not in (2503, 2497, 3387, 4093)
            ]
        for k in ("4", "7"):
            weak["worn"].pop(k, None)
        strong["worn"].update({"4": 2503, "7": 2497})
        weak["prayer"], strong["prayer"] = 10, 70
        meals = (1, 4)
    else:
        weak["prayer"], strong["prayer"] = 40, 50
        meals = (2, 3)
    weak["pack"].append([385, meals[0]])
    strong["pack"].append([385, meals[1]])
    return (weak, strong) if label.endswith("-") else (strong, weak)


def schedule(models, cell, first, n):
    games, nets = study.schedule(
        cell, first, n, models, "browser", opponents=("reversal",)
    )
    if nets["v13-base"] != prior.ice.policy(cell.startswith("deathmatch")):
        raise ValueError("Wrong v13")
    expected = set(product(range(first, first + n), (0, 1), ARMS))
    for g in games:
        m = g["mixed"]
        m.pop("session")
        m["fleet"] = SUPPORT[cell[:-2]]
        m["defender"], m["attacker"] = pair(g["seed"])
        expected.remove((g["seed"], g["side"], g["candidate"]))
        if (
            m["actor"] != g["candidate"]
            or m["opponent"] != "reversal"
            or m["allowArea"]
            or m["simultaneous"]
            or m["verifyEscape"] != cell.startswith("escape")
            or g["safety"] != 50
            or m["backbone"] != cell + "-v13-base"
            or m.get("weights")
            != (models["v14"]["weights"] if m["actor"] == "v14" else None)
        ):
            raise ValueError("Wrong browser deployment")
    if expected:
        raise ValueError("Missing fixture")
    return games, nets


def duel_starts(first, n):
    return [
        {"seed": s, "arm": a, "side": i, "defender": d, "attacker": f}
        for s in range(first, first + n)
        for d, f in [pair(s)]
        for i, a in product((0, 1), ARMS)
    ]


def simulate(scratch, panels):
    models, hashes = frozen()
    held = audit()
    print("Frozen", hashes, "seed audit", len(held), flush=True)
    scratch.mkdir(parents=True, exist_ok=True)
    token = scratch / "freeze.json"
    if token.exists() and read(token) != hashes:
        raise ValueError("Wrong weights in scratch")
    token.write_text(json.dumps(hashes))
    for panel in panels:
        for cell, start, n in DESIGN[panel]:
            if panel != DUEL:
                bt.batch(
                    scratch / panel,
                    panel,
                    [(cell, start, n)],
                    lambda *args: schedule(models, *args),
                    2,
                )
            else:
                for first in range(start, start + n, 32):
                    inp = scratch / f"{first}.json"
                    dest = scratch / f"{first}.jsonl"
                    spec = duel_starts(first, 32)
                    if inp.exists() and read(inp) != spec:
                        raise ValueError("Reused duel scratch")
                    inp.write_text(json.dumps(spec))
                    if not dest.exists():
                        tmp = dest.with_suffix(".tmp")
                        tmp.unlink(missing_ok=True)
                        subprocess.run(
                            [
                                "bun",
                                "test/sim/browser-qualification.sim.ts",
                                str(inp),
                                str(tmp),
                            ],
                            check=True,
                            cwd=ENGINE,
                            env=dict(os.environ, NODE_ENV="test"),
                        )
                        tmp.replace(dest)
                    print("duel", first, len(spec), flush=True)


def normalized(row, panel, cell, kits):
    seed = row["seed"]
    defender, attacker = pair(seed)
    for key, kit in (("defender", defender), ("attacker", attacker)):
        name = digest(kit)
        if key in row and row[key] != name:
            raise ValueError("Kit mismatch")
        kits[name] = kit
        row[key] = name
    row.update(
        panel=panel,
        cell=cell,
        stratum=group(seed),
        book="ancient" if defender["ancient"] else "standard",
    )
    if panel == DUEL:
        if row["timeout"] and (row["win"] or row["dead"]):
            raise ValueError("Duel timeout and knockout together")
        if not row["timeout"] and not row["win"] and not row["dead"]:
            raise ValueError("Duel with no result")
        premature = int(
            row["first"] >= 0 and (row["contact"] < 0 or row["first"] < row["contact"])
        )
        row.update(
            result="timeout" if row["timeout"] else "ko",
            survived=int(row["win"]),
            disengaged=0,
            logout=0,
            ownExit=0,
            utility=10 * int(row["win"]),
            premature=premature,
            violations=row["targetErrors"] + premature,
            skull=0,
        )
    return row


def collect(scratch):
    models, hashes = frozen()
    if read(scratch / "freeze.json") != hashes:
        raise ValueError("Checkpoint changed")
    kits = {}
    rows = []
    for panel, blocks in DESIGN.items():
        for cell, first, n in blocks:
            if panel == DUEL:
                for start in range(first, first + n, 32):
                    spec = duel_starts(start, 32)
                    if read(scratch / f"{start}.json") != spec:
                        raise ValueError("Bad Duel fixtures")
                    with (scratch / f"{start}.jsonl").open() as src:
                        for expected, r in zip(spec, map(json.loads, src), strict=True):
                            if any(
                                r[k] != expected[k] for k in ("seed", "side", "arm")
                            ):
                                raise ValueError("Wrong Duel opponent or seat")
                            rows.append(normalized(r, panel, cell, kits))
            else:
                games, _ = schedule(models, cell, first, n)
                path = scratch / panel / f"{first}.gz"
                with gzip.open(path) as raw:
                    for r, obs in zip(
                        prior.collect(path, games, "browser", kits),
                        map(json.loads, raw),
                        strict=True,
                    ):
                        frames = obs["sample"]["frames"]
                        r.update(
                            lastRoll=max((x["tick"] for x in obs["rolls"]), default=-1),
                            endX=frames[-1][0],
                            rivalX=frames[-1][2],
                            distinctLast100=len({tuple(x[:4]) for x in frames[-100:]}),
                        )
                        if r["cell"] != cell or r["rival"] != "reversal":
                            raise ValueError("Mismatched Wilderness deployment")
                        rows.append(normalized(r, panel, cell, kits))

    return rows, kits


def validate(rows, kits):
    expected = {
        (p, c, s, i, a)
        for p, blocks in DESIGN.items()
        for c, b, n in blocks
        for s, i, a in product(range(b, b + n), (0, 1), ARMS)
    }
    lookup = {}
    openings = {}
    for r in rows:
        key = tuple(r[k] for k in ("panel", "cell", "seed", "side", "arm"))
        if key not in expected:
            raise ValueError("Duplicate or unknown fixture")
        expected.remove(key)
        if r["panel"] == DUEL:
            coordinates = r["opening"]
            if (
                len(coordinates) != 6
                or int(coordinates[5] > coordinates[4]) != r["side"]
                or coordinates
                != openings.setdefault((r["seed"], r["side"]), coordinates)
            ):
                raise ValueError("Duel opening differs between arms")
        if r["panel"] != DUEL:
            if any(r[k] != v for k, v in prior.finish(r).items()):
                raise ValueError("Wilderness outcome mismatch")
        elif (
            r["result"] != ("timeout" if r["timeout"] else "ko")
            or r["utility"] != 10 * r["win"]
        ):
            raise ValueError("Duel outcome mismatch")
        if (r["win"] and r["dead"]) or r["ticks"] <= 0:
            raise ValueError("Impossible result")
        copy = normalized(r.copy(), r["panel"], r["cell"], lookup)
        if copy != r:
            raise ValueError("Mismatched result")
        if r["panel"] != DUEL:
            premature = int(
                r["first"] >= 0 and (r["contact"] < 0 or r["first"] < r["contact"])
            )
            if (
                premature != r["premature"]
                or r["violations"]
                != premature + r["targetErrors"] + r["skull"] + r["unconfirmedContact"]
            ):
                raise ValueError("Wilderness authorization mismatch")
        if bool(r["orders"]) != (r["first"] >= 0) or (
            r["result"] == "timeout" and r["ticks"] != 3000
        ):
            raise ValueError("Invalid order count or clock")
    if expected or lookup != kits:
        raise ValueError("Missing start or unmatched equipment")
    for p, a, k in product(PANELS, ARMS, STRATA):
        subgroup = [
            r for r in rows if (r["panel"], r["arm"], r["stratum"]) == (p, a, k)
        ]
        if len(subgroup) != 32 or {r["book"] for r in subgroup} != {
            "ancient",
            "standard",
        }:
            raise ValueError("Missing stratum or spellbook")


def summary(rows):
    counts = {
        k: sum(int(r[k]) for r in rows)
        for k in (
            "ticks",
            "win",
            "dead",
            "survived",
            "disengaged",
            "logout",
            "ownExit",
            "orders",
            "walk",
            "pray",
            "eat",
            "special",
            "targetErrors",
            "skull",
            "premature",
            "unconfirmed",
            "blocked",
            "stopped",
            "violations",
        )
    }
    return {
        "n": len(rows),
        "seeds": len({r["seed"] for r in rows}),
        **counts,
        "score": round(sum(r["utility"] for r in rows) / (10 * len(rows)), 6),
        "timeouts": sum(r["result"] == "timeout" for r in rows),
        "noContact": sum(r["contact"] < 0 for r in rows),
        "noCommands": sum(not r["orders"] for r in rows),
    }


def tables(rows):
    groups = defaultdict(list)
    for r in rows:
        for split, value in [
            ("all", "all"),
            ("book", r["book"]),
            ("stratum", r["stratum"]),
            ("side", r["side"]),
            ("cell", r["cell"]),
        ]:
            groups[r["panel"], r["arm"], split, value].append(r)
    for (panel, arm, split, value), pool in sorted(groups.items()):
        yield {
            "panel": panel,
            "arm": arm,
            "split": split,
            "value": value,
            **summary(pool),
        }


def bootstrap(rows):
    by = {(r["panel"], r["seed"], r["side"], r["arm"]): r["utility"] / 10 for r in rows}
    rng = np.random.default_rng(39801)
    for panel, blocks in DESIGN.items():
        strata = defaultdict(list)
        for cell, first, n in blocks:
            for seed in range(first, first + n):
                delta = (
                    sum(
                        by[panel, seed, i, "v14"] - by[panel, seed, i, "reversal"]
                        for i in (0, 1)
                    )
                    / 2
                )
                strata[cell, group(seed)].append(delta)
        n = sum(map(len, strata.values()))
        samples = np.zeros(DRAWS)
        for values in strata.values():
            samples += rng.choice(values, size=(DRAWS, len(values))).sum(axis=1) / n
        lower = float(np.quantile(samples, 0.05))
        delta = sum(map(sum, strata.values())) / n
        yield {
            "panel": panel,
            "scoreDelta": delta,
            "lower95": round(lower, 8),
            "margin": MARGIN if panel != ESCAPE else "",
            "passes": lower > MARGIN if panel != ESCAPE else delta > 0,
        }


def sensitivity(rows):
    # Identical outcomes are re-scored. Nothing here generates additional fights.
    for panel, arm, preference in product(PANELS, ARMS, SAFETY):
        group_rows = [r for r in rows if r["panel"] == panel and r["arm"] == arm]
        score = sum(
            (preference * r["survived"] + (100 - preference) * r["disengaged"]) / 100
            if panel == ESCAPE
            else r["win"]
            for r in group_rows
        )
        yield {
            "panel": panel,
            "arm": arm,
            "safety": preference,
            "nReused": len(group_rows),
            "score": round(score / len(group_rows), 6),
            "policyInput": False,
        }


def safety_audit():
    # For this pinned implementation a new safety input requires a new live
    # responsiveness test, never an automatic pass based on matching a token.
    paths = [
        ENGINE / "tools/lockstep" / (file + ".ts")
        for file in (
            "duel-port",
            "duel-combat",
            "combat-session",
            "full-combat",
            "tide",
        )
    ]
    paths += [
        ENGINE.parent / "webclient/src/bot/tide-candidate.ts",
        REPO / "control/fleet-pvp-assistant.ts",
    ]
    # The dispatcher also hosts the newer adaptive checkpoint. Only audit
    # the archived tide-v1 entry point and its fixed-width inference branch.
    old = paths[-2].read_text()
    core = paths[4].read_text()
    if (
        re.search("safety", old, re.IGNORECASE)
        or "weights.length === ADAPTIVE_PARAMETERS" not in core
        or "if (adaptive)" not in core
    ):
        raise ValueError("Inspect the archived tide-v1 preference path")
    return {
        "input": False,
        "files": [str(p.relative_to(REPO)) for p in paths],
        "valuesRescored": SAFETY,
        "distinctBehaviorRuns": 1,
    }


def packet_evidence(text):
    names = []
    for line in text.splitlines():
        test = re.search(r"\(pass\) (Browser qualification[^\[]+)", line)
        if test:
            names.append(test[1].strip())
    if not re.search(r"\b0 fail\b", text) or "(fail)" in text:
        raise ValueError("Packet suite did not finish cleanly")
    source = (ENGINE.parent / "webclient/src/bot/PvpAssistant.test.ts").read_text()
    # Shared test cases interpolate the checkpoint prefix at runtime.
    source = source.replace("prefix + ' · ", "'Browser qualification · ")
    if any(name not in source for name in names):
        raise ValueError("Unexpected packet test")
    return sorted(names)


def artifacts(rows, kits, packets):
    validate(rows, kits)
    tables_out = list(tables(rows))
    paired = list(bootstrap(rows))
    hashes = frozen()[1]
    safety = safety_audit()
    candidate = [r for r in rows if r["arm"] == "v14"]
    complete = all(
        not r["violations"] and not r["unconfirmed"] and r["result"] != "timeout"
        for r in rows
    )
    gates = {
        "safety": safety["input"],
        "venues": complete
        and paired[0]["passes"]
        and any(r["disengaged"] for r in candidate),
        "equipment": True,  # validate() rejects any unpaired or missing stratum
        "packets": any("duel" in p.lower() for p in packets)
        and any("wilderness" in p.lower() for p in packets),
        "deathmatch": all(c["passes"] for c in paired if c["panel"] != ESCAPE),
    }
    receipt = {
        "blocks": DESIGN,
        "sha256": hashes,
        "starts": len(rows),
        "seeds": len({r["seed"] for r in rows}),
        "ticks": sum(r["ticks"] for r in rows),
        "safety": safety,
        "packets": packets,
        "noninferiority": {
            "threshold": MARGIN,
            "confidence": 0.95,
            "draws": DRAWS,
            "unit": "seed",
            "strata": "cell, stratum",
        },
        "gates": gates,
        "passed": all(gates.values()),
        "startsSHA256": digest(rows),
        "kitsSHA256": digest(kits),
    }
    return {
        "study.json": (json.dumps(receipt, indent=2) + "\n").encode(),
        "scores.csv": common.csv_bytes(tables_out),
        "paired.csv": common.csv_bytes(paired),
        "safety.csv": common.csv_bytes(list(sensitivity(rows))),
        "starts.jsonl.gz": gzip.compress(
            b"".join(
                (json.dumps(r, separators=(",", ":")) + "\n").encode() for r in rows
            ),
            mtime=0,
        ),
        "kits.json.gz": gzip.compress(
            json.dumps(kits, separators=(",", ":")).encode(), mtime=0
        ),
    }


def verify():
    with gzip.open(OUT / "starts.jsonl.gz") as src:
        rows = list(map(json.loads, src))
    with gzip.open(OUT / "kits.json.gz") as src:
        kits = json.load(src)
    receipt = read(OUT / "study.json")
    expected = artifacts(rows, kits, receipt["packets"])
    for name, data in expected.items():
        if not name.endswith(".gz") and data != (OUT / name).read_bytes():
            raise ValueError("Score drift " + name)
    return receipt


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", type=Path)
    parser.add_argument("--packets", type=Path)
    args = parser.parse_args()
    if args.run:
        if not args.packets:
            parser.error("--packets requires a clean qualification packet test log")
        scratch = args.run.resolve()
        simulate(scratch, PANELS)
        records, dictionary = collect(scratch)
        outputs = artifacts(
            records, dictionary, packet_evidence(args.packets.read_text())
        )
        OUT.mkdir(exist_ok=True)
        for file, content in outputs.items():
            (OUT / file).write_bytes(content)
    else:
        audit()
    print(json.dumps(verify(), indent=2))
