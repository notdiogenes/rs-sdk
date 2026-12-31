"""Fresh, paired local engine trials against frozen v15.1. No training."""

import gzip
import json
import subprocess
import sys
from itertools import product

import guided_bench as bench
from guided_referee import DESIGN as PREVIOUS, summarize, group

parity = bench.parity
ROOT = bench.ROOT
BASE = "a50f1bbcbc5a8f7bd018ddac9ef53fe5172c8c6d"
OUT = ROOT / "loadout-referee"
MODEL = ROOT / "guided/model.json"
GUIDE = parity.read(MODEL)["guidance"]
ARMS = ("v15.1", "v15.2")
STANDARD = [(p, c, s + 40000000, n) for p, c, s, n in PREVIOUS]
STAFF = [b for b in STANDARD if b[1] == "staff" or b[0].endswith("-staff")]
PANELS = {"standard": STANDARD, "carried": STAFF, "worn": STAFF}
ACCESSORIES = {"1": 1019, "2": 1708, "5": 1185}

# Observe the server independently of client dispatch and controller diagnostics.
OBSERVER = """
    const gear = [[1,1019],[2,1708],[5,1185]];
    Object.assign(m,{complete:0, cape:0, neck:0, shield:0, accessoryRequests:0, redundant:0, firstComplete:-1});
    let elapsed=0;
    function observeGear(){
        const worn=gear.map(([s,id])=>p.invGetSlot(94,s)?.id===id);
        if(worn[0]) m.cape=1;
        if(worn[1]) m.neck=1;
        if(worn[2]) m.shield=1;
        if(worn.every(Boolean) && !m.complete) { m.complete=1; m.firstComplete=elapsed; }
        elapsed++;
    }
    function record(a){
        base.action(a);
        for(const [s,id] of gear) if(a.equip===id){
            m.accessoryRequests++;
            if(p.invGetSlot(94,s)?.id===id) m.redundant++;
        }
    }
"""


def original(path):
    return subprocess.check_output(
        ["git", "show", BASE + ":" + str(path)], cwd=parity.REPO
    )


def run(arm):
    old = parity.stage
    stage = bench.stage
    staff = bench.STAFF
    current = arm == ARMS[1]

    def pinned(root, base, _):
        engine = old(root, base, True)
        for name in (
            "full-combat.ts",
            "duel-combat.ts",
            "combat-loadout.ts",
            "fleet-fixture.ts",
        ):
            data = original(parity.LOCK / name)
            (root / parity.LOCK.parent / "prior" / name).write_bytes(data)
            if not current:
                (root / parity.LOCK / name).write_bytes(data)
        return engine

    def measured(root, policy):
        engine = stage(root, policy)
        opts = "loadout:true, " if current else ""
        guided = json.dumps(GUIDE)
        obs = [
            ("let eligible = false", OBSERVER + "    let eligible = false"),
            ("action: base.action", "action: record"),
            ("base.frame(now);", "base.frame(now); observeGear();"),
        ]
        bench.edit(
            root / parity.LOCK / "mixed-fixture.ts",
            [
                (
                    "guided: defending ? " + guided + " : undefined,",
                    "loadout: defending && "
                    + json.dumps(current)
                    + ", guided: "
                    + guided
                    + ",",
                ),
                (
                    "guided: " + guided + ", backbone: base!",
                    opts + "guided: " + guided + ", backbone: base!",
                ),
                (
                    "canWear: () => true,",
                    "canWear: () => true, levels: Array.from(p.baseLevels), quest: id => Number(p.getVar(id)),",
                ),
                *obs,
            ],
        )
        bench.edit(
            root / parity.DUEL,
            [
                (
                    "unifiedPolicy('deathmatch', 50, game.weights)",
                    "{...unifiedPolicy('deathmatch', 50, game.weights), guided:"
                    + guided
                    + "}",
                ),
                (
                    "safety,game.weights), guided:",
                    "safety,game.weights), " + opts + "guided:",
                ),
                *obs,
            ],
        )
        return engine

    for path in (MODEL, parity.released.MODEL):
        if original(path.relative_to(parity.REPO)) != path.read_bytes():
            raise ValueError("Changed v15.1 inputs")
    parity.stage, bench.stage = pinned, measured
    OUT.mkdir(exist_ok=True)
    try:
        rows = []
        for label, blocks in PANELS.items():
            bench.STAFF = staff
            if label == "carried":
                bench.STAFF = dict(
                    staff, pack=staff["pack"] + [[id, 1] for id in ACCESSORIES.values()]
                )
            if label == "worn":
                bench.STAFF = dict(staff, worn={**staff["worn"], **ACCESSORIES})
            batch = bench.simulate(GUIDE, blocks)
            rows.extend(dict(r, setup=label) for r in batch)
        parity.save(OUT / (arm + ".json.gz"), rows)
    finally:
        parity.stage, bench.stage, bench.STAFF = old, stage, staff


def audit():
    from loadout_catalog import catalog, TARGET

    if TARGET.read_text() != catalog():
        raise ValueError("Stale equipment data")
    seeds = {s for _, _, start, n in STANDARD for s in range(start, start + n)}
    used = set()
    for folder in (ROOT, ROOT / "guided-first"):
        training = parity.read(folder / "guided/training.json")
        previous = parity.read(folder / "guided-referee/v15.1-input.json")
        for blocks in [
            previous["schedule"],
            *[phase["blocks"] for phase in training["rounds"]],
        ]:
            used.update(s for _, _, start, n in blocks for s in range(start, start + n))
    first = parity.read(ROOT / "loadout-first/comparison.json")
    used.update(
        s
        for _, _, start, n in first["schedule"]["standard"]
        for s in range(start, start + n)
    )
    for path in (MODEL, parity.released.MODEL):
        if original(path.relative_to(parity.REPO)) != path.read_bytes():
            raise ValueError("Changed v15.1 inputs")
    if len(seeds) != 800 or seeds & used:
        raise ValueError("Invalid holdout")
    expected = [
        (label, p, c, s, i)
        for label, blocks in PANELS.items()
        for p, c, start, n in blocks
        for s, i in product(range(start, start + n), (0, 1))
    ]

    def read(arm):
        with gzip.open(OUT / (arm + ".json.gz")) as stream:
            rows = json.load(stream)
        if [
            (r["setup"], r["panel"], r["cell"], r["seed"], r["side"]) for r in rows
        ] != expected:
            raise ValueError("Schedule mismatch")
        for r in rows:
            if (
                r["errors"]
                or r["premature"]
                or (r["panel"] in ("wilderness", "wild-staff") and r["skull"])
            ):
                raise ValueError("Target or contact failure")
            if (r["cell"] == "staff" or r["panel"].endswith("-staff")) and (
                r["entangle"]
                or r["bind"]
                or not 0 <= r["spent"] <= 60
                or r["spent"] % 3
            ):
                raise ValueError("Bad Snare fixture")
        return rows

    a, b = map(read, ARMS)
    for x, y in zip(a, b, strict=True):
        if y["setup"] == "carried":
            if (
                x["complete"]
                or x["accessoryRequests"]
                or not y["complete"]
                or y["accessoryRequests"] != 3
                or y["redundant"]
            ):
                raise ValueError("Accessory utilization check failed")
        if y["setup"] == "worn" and (
            x != y or y["accessoryRequests"] or not y["complete"]
        ):
            raise ValueError("Pre-equipped control changed")
        if y["violations"] != y["unconfirmed"] or y["unconfirmed"] != x["unconfirmed"]:
            raise ValueError("Unexpected contact or rule violation")

    def key(r):
        return r["setup"] + "/" + group(r)

    results = {}
    for label in sorted(set(map(key, a))):
        x, y = ([r for r in rows if key(r) == label] for rows in (a, b))
        comparison = parity.compare(x, y)
        for rows, side in [(x, "original"), (y, "updated")]:
            comparison[side].update(summarize(rows))
            comparison[side].update(
                {
                    k: sum(r[k] for r in rows)
                    for k in [
                        "complete",
                        "cape",
                        "neck",
                        "shield",
                        "accessoryRequests",
                        "redundant",
                    ]
                }
            )
            comparison[side]["lastCompletionFrame"] = max(
                r["firstComplete"] for r in rows
            )
        results[label] = comparison
    return dict(
        baseline=BASE,
        arms=list(ARMS),
        starts=len(a) + len(b),
        seeds=len(seeds),
        schedule={label: [list(v) for v in blocks] for label, blocks in PANELS.items()},
        guidance=GUIDE,
        weights=parity.sha(parity.released.MODEL),
        hashes={
            p.name: parity.sha(p)
            for p in (
                MODEL,
                TARGET,
                *(
                    TARGET.with_name(name + ".ts")
                    for name in [
                        "loadout",
                        "combat-loadout",
                        "full-combat",
                        "guided-execution",
                        "duel-combat",
                        "fleet-fixture",
                    ]
                ),
                *sorted(OUT.glob("*.json.gz")),
            )
        },
        panels=results,
    )


if __name__ == "__main__":
    if len(sys.argv) == 2 and sys.argv[1] in ARMS:
        run(sys.argv[1])
        sys.exit(0)
    if sys.argv[1:] not in ([], ["report"]):
        raise SystemExit("Expected v15.1, v15.2, report or no arguments")
    report = OUT / "comparison.json"
    result = audit()
    if sys.argv[1:]:
        report.write_text(json.dumps(result, indent=2) + "\n")
    elif result != parity.read(report):
        raise ValueError("Comparison mismatch")
    for k, entry in result["panels"].items():
        print(
            k,
            *[
                (
                    s["win"],
                    s["complete"],
                    s["accessoryRequests"],
                    s["snare"],
                    s["requestedAndOverlapped"],
                    s["violations"],
                )
                for s in [entry["original"], entry["updated"]]
            ],
            entry["interval95"]
        )
