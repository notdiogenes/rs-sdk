"""Independent paired v15.1 evaluation. Never calls the optimizer."""

import sys
import json
import gzip
import subprocess
from itertools import product
from guided_bench import ROOT, simulate, parity

BASE = "cd85ca1805f519365ff3d431f8d6c4f706f74528"
FIRST = "--first" in sys.argv
if FIRST:
    sys.argv.remove("--first")
FOLDER = ROOT / "guided-first" if FIRST else ROOT
OUT = FOLDER / "guided-referee"
MODEL = FOLDER / "guided/model.json"
# Same 64 kit seeds and seats for all three venues. Runner probes are separate.
DESIGN = [
    *[("arena", *b) for b in parity.bt.blocks(4193000000, 64)],
    *[("wilderness", *b) for b in parity.bt.blocks(4193100000, 64)],
    ("duel", "duel", 4193200000, 96),
    ("duel", "staff", 4193300000, 64),
    ("arena-staff", "deathmatch22", 4193300000, 64),
    ("wild-staff", "deathmatch22", 4193300000, 64),
    *[
        (panel, *b)
        for i, panel in enumerate(("short", "immediate"))
        for b in parity.bt.blocks(4193400000 + i * 10000, 32, ("escape22", "escape30"))
    ],
]

if not FIRST:
    DESIGN = [(panel, cell, start + 10_000_000, n) for panel, cell, start, n in DESIGN]


def original(path):
    return subprocess.check_output(
        ["git", "show", BASE + ":" + str(path)], cwd=parity.REPO
    )


def run(arm):
    # Use archived code in the opponent tree and for the measured v15.
    old = parity.stage

    def pinned(root, base, current):
        engine = old(root, base, current)
        for name in ("full-combat.ts", "duel-combat.ts"):
            data = original(parity.LOCK / name)
            (root / parity.LOCK.parent / "prior" / name).write_bytes(data)
            if arm == "v15":
                (root / parity.LOCK / name).write_bytes(data)
        return engine

    policy = None if arm == "v15" else parity.read(MODEL)["guidance"]
    if (
        original(parity.released.MODEL.relative_to(parity.REPO))
        != parity.released.MODEL.read_bytes()
    ):
        raise ValueError("Changed parent weights")
    parity.stage = pinned
    try:
        rows = simulate(policy, DESIGN)
    finally:
        parity.stage = old
    OUT.mkdir(exist_ok=True)
    parity.save(OUT / (arm + ".json.gz"), rows)
    (OUT / (arm + "-input.json")).write_text(
        json.dumps(
            dict(
                baseline=BASE,
                schedule=DESIGN,
                policy=policy,
                weights=parity.sha(parity.released.MODEL),
            ),
            indent=2,
        )
        + "\n"
    )


def read_arm(arm, training):
    meta = parity.read(OUT / (arm + "-input.json"))
    expected = None if arm == "v15" else training["model"]["guidance"]
    if meta != dict(
        baseline=BASE,
        schedule=[list(b) for b in DESIGN],
        policy=expected,
        weights=parity.sha(parity.released.MODEL),
    ):
        raise ValueError("Input receipt mismatch")
    if (
        meta["weights"]
        != "db130208ecd5cad39ad594c14b8a63665b376c6673f4db13aefe683adc0939f4"
    ):
        raise ValueError("Changed parent")
    with gzip.open(OUT / (arm + ".json.gz")) as file:
        rows = json.load(file)
    schedule = [
        (panel, cell, seed, seat)
        for panel, cell, start, n in DESIGN
        for seed, seat in product(range(start, start + n), (0, 1))
    ]
    if [(r["panel"], r["cell"], r["seed"], r["side"]) for r in rows] != schedule:
        raise ValueError("Unexpected schedule")
    for row in rows:
        if (
            row["errors"]
            or row["premature"]
            or row["panel"] in ("wild-staff", "wilderness")
            and row["skull"]
        ):
            raise ValueError("Target, contact or skull regression")
        if "staff" in (row["cell"], row["panel"].split("-")[-1]):
            if (
                row["entangle"]
                or row["bind"]
                or row["spent"] % 3
                or not 0 <= row["spent"] <= 60
            ):
                raise ValueError("Invalid sustained Snare trial")
    return rows


def summarize(rows):
    totals = {
        key: sum(r[key] for r in rows)
        for key in ["damage", "hits", "windows", "readyAdjacent", "attackCycles"]
    }
    return {
        **totals,
        "multipleSnareStarts": sum(r["snare"] > 1 for r in rows),
        "damagePer100Ticks": 100 * totals["damage"] / sum(r["ticks"] for r in rows),
        "damagePerAttackCycle": totals["damage"] / max(1, totals["attackCycles"]),
        "requestedAndOverlapped": sum(bool(r["under"] and r["stacked"]) for r in rows),
    }


def group(r):
    if r["panel"] == "duel":
        return "duel/" + r["cell"]
    if r["panel"] in ("arena", "wilderness"):
        return r["panel"] + "/" + r["cell"][:-2]
    return r["panel"]


def audit():
    training = parity.read(FOLDER / "guided/training.json")
    if training["model"] != parity.read(MODEL):
        raise ValueError("Wrong frozen controller")
    development = {
        seed
        for phase in training["rounds"]
        for _, _, start, n in phase["blocks"]
        for seed in range(start, start + n)
    }
    seeds = {seed for _, _, start, n in DESIGN for seed in range(start, start + n)}
    if not FIRST:
        first = parity.read(ROOT / "guided-first/guided-referee/v15-input.json")
        used = {
            seed
            for _, _, start, n in first["schedule"]
            for seed in range(start, start + n)
        }
        if seeds.intersection(used):
            raise ValueError("Reused first holdout")
    if len(seeds) != 800 or seeds.intersection(development):
        raise ValueError("Overlapping seeds")
    a, b = (read_arm(arm, training) for arm in ("v15", "v15.1"))
    results = {}
    for label in sorted(set(map(group, a))):
        x, y = ([r for r in rows if group(r) == label] for rows in (a, b))
        result = parity.compare(x, y)
        result["original"].update(summarize(x))
        result["updated"].update(summarize(y))
        results[label] = result
    return dict(
        seeds=len(seeds),
        starts=len(a) + len(b),
        panels=results,
        hashes={p.name: parity.sha(p) for p in [MODEL, *sorted(OUT.glob("*.json.gz"))]},
    )


if __name__ == "__main__":
    if sys.argv[1:] in (["v15"], ["v15.1"]):
        run(sys.argv[1])
    elif sys.argv[1:] == ["report"]:
        (OUT / "comparison.json").write_text(json.dumps(audit(), indent=2) + "\n")
    elif sys.argv[1:] == []:
        if audit() != parity.read(OUT / "comparison.json"):
            raise ValueError("Comparison mismatch")
        print("Verified paired comparison")
    else:
        raise SystemExit("Expected v15, v15.1, report or no arguments")
