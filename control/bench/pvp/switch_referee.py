"""Paired browser-visible v15.2 vs v15.3 trials. No optimizer or oracle inputs."""

import gzip
import json
import subprocess
import sys
from itertools import product

import guided_bench as bench
from guided_referee import summarize, group
from loadout_referee import STANDARD as LAST, GUIDE, MODEL, ACCESSORIES

parity = bench.parity
ROOT = bench.ROOT
OUT = ROOT / "switch-referee"
BASE = "d9038fb7dec561b598d209e6e52d818510ad31c9"
TREE = "52ad4af713f226996b0564bfc4145b91ff7bb460"
ARMS = ("v15.2", "v15.3")
STANDARD = [(p, c, s + 40_000_000, n) for p, c, s, n in LAST]
STAFF = [b for b in STANDARD if b[1] == "staff" or b[0].endswith("-staff")]
TRIAL = [(p, c, 4283500000, n) for p, c, s, n in STAFF]
KIT = dict(
    worn={},
    pack=[
        [i, 1]
        for i in [2556, 2414, 1201, 1704, 1383, 3105, 1163, 3140, 4091, 1305, 4675]
    ]
    + [[561, 80], [557, 100]],
    prayer=70,
    ancient=False,
)
PANELS = {"trace": TRIAL, "standard": STANDARD, "carried": STAFF}
# Only the observer reads the engine timers. CLEAVE is animation 1058.
OBS = """
    Object.assign(m,{sword:0,chain:0,robe:0,cleave:0,cleaveSpent:0,cleaveRequests:0,water:0,ancientStaff:0,
        setups:0,underSetups:0,gearRequests:0,redundant:0,complete:0,earlySpecial:0});
    let energy=1000;
    const worn=s=>p.invGetSlot(94,s)?.id;
    function gearFrame(v){
        if(worn(3)===1305)m.sword=1;
        if(worn(4)===3140)m.chain=1;
        if(worn(4)===4091)m.robe=1;
        if(worn(3)===1383)m.water=1;
        if(worn(3)===4675)m.ancientStaff=1;
        if(worn(2)===1708 && worn(1)===1019 && worn(5)===1185)m.complete=1;
        if(v.signals?.animation===1058)m.cleave++;
        const e=Number(p.getVar(300));
        if(energy-e>=240 && worn(3)===1305)m.cleaveSpent++;
        energy=e;
    }
    function record(a){
        base.action(a);
        if(a.special && worn(3)===1305){
            m.cleaveRequests++;
            if(Number(p.getVar(300))<250 || Number(p.getVar(301)))m.earlySpecial++;
        }
        if('equip' in a){
            m.gearRequests++;
            if(Array.from({length:14},(_,i)=>worn(i)).includes(a.equip))m.redundant++;
            if((a.equip===1305||a.equip===3140) && Number(p.getVar(58))>World.currentTick){
                m.setups++;
                if(p.x===foe.x&&p.z===foe.z)m.underSetups++;
            }
        }
    }
"""


def original(path):
    return subprocess.check_output(
        ["git", "show", TREE + ":" + str(path)], cwd=parity.REPO
    )


def run(arm):
    check_inputs()
    current = arm == ARMS[1]
    old, stage, staff = parity.stage, bench.stage, bench.STAFF

    def pinned(root, base, _):
        engine = old(root, base, True)
        for name in (
            "full-combat.ts",
            "duel-combat.ts",
            "combat-loadout.ts",
            "loadout.ts",
            "combat-session.ts",
            "guided-execution.ts",
        ):
            data = original(parity.LOCK / name)
            (root / parity.LOCK.parent / "prior" / name).write_bytes(data)
            if not current:
                (root / parity.LOCK / name).write_bytes(data)
        return engine

    def measured(root, policy):
        engine = stage(root, policy)
        opts = "loadout:true, switches:" + json.dumps(current) + ", "
        guide = json.dumps(GUIDE)
        probe = [
            ("let eligible = false", OBS + "    let eligible = false"),
            ("action: base.action", "action: record"),
            ("base.frame(now);", "base.frame(now); gearFrame(v);"),
        ]
        # Match transmitted quest variables in both arms. Lost City stays server-only.
        visible = "id => id===440 ? Number(p.getVar(440)) : undefined"
        bench.edit(
            root / parity.LOCK / "mixed-fixture.ts",
            [
                (
                    "guided: defending ? " + guide + " : undefined,",
                    "loadout:true, switches:defending && "
                    + json.dumps(current)
                    + ", guided:"
                    + guide
                    + ",",
                ),
                (
                    "guided: " + guide + ", backbone: base!",
                    opts + "guided: " + guide + ", backbone: base!",
                ),
                (
                    "canWear: () => true,",
                    "canWear: () => true, levels:Array.from(p.baseLevels),quest:"
                    + visible
                    + ",",
                ),
                (
                    "p.setVar(147, 6);",
                    "if(kit.pack.some(([id])=>id===1305)) p.setVarBit(358,15); p.setVar(147, 6);",
                ),
                *probe,
            ],
        )
        bench.edit(
            root / parity.DUEL,
            [
                (
                    "unifiedPolicy('deathmatch', 50, game.weights)",
                    "{...unifiedPolicy('deathmatch', 50, game.weights),loadout:true,guided:"
                    + guide
                    + "}",
                ),
                (
                    "safety,game.weights), guided:",
                    "safety,game.weights), " + opts + "guided:",
                ),
                (
                    "canWear: () => true, rules: {}",
                    "canWear: () => true, levels:Array.from(a.baseLevels),quest:id=>id===440?Number(a.getVar(440)):undefined, rules: {}",
                ),
                *probe,
            ],
        )
        return engine

    parity.stage, bench.stage = pinned, measured
    OUT.mkdir(exist_ok=True)
    try:
        for label, blocks in PANELS.items():
            bench.STAFF = KIT if label == "trace" else staff
            if label == "carried":
                bench.STAFF = dict(
                    staff, pack=staff["pack"] + [[i, 1] for i in ACCESSORIES.values()]
                )
            rows = bench.simulate(GUIDE, blocks, entangle=label == "trace")
            if label == "trace":
                for r in rows:
                    r["spent"] += 20  # shared counter assumes 60 starting nature runes
            parity.save(OUT / (arm + "-" + label + ".json.gz"), rows)
            print(
                label,
                {
                    k: sum(r[k] for r in rows)
                    for k in (
                        "sword",
                        "chain",
                        "cleave",
                        "cleaveSpent",
                        "cleaveRequests",
                        "entangle",
                        "setups",
                        "win",
                        "timeout",
                    )
                },
                flush=True,
            )
    finally:
        parity.stage, bench.stage, bench.STAFF = old, stage, staff


def check_inputs():
    for path in (MODEL, parity.released.MODEL):
        if original(path.relative_to(parity.REPO)) != path.read_bytes():
            raise ValueError("Changed v15.2 inputs")

    def seeds(blocks):
        return {i for _, _, s, n in blocks for i in range(s, s + n)}

    current = seeds(STANDARD + TRIAL)
    used = {
        s - shift for s in current for shift in (10_000_000, 20_000_000)
    }  # development runs
    for folder in (ROOT, ROOT / "guided-first"):
        used |= seeds(
            parity.read(folder / "guided-referee/v15.1-input.json")["schedule"]
        )
        for phase in parity.read(folder / "guided/training.json")["rounds"]:
            used |= seeds(phase["blocks"])
    for folder in ("loadout-first", "loadout-referee"):
        used |= seeds(
            parity.read(ROOT / folder / "comparison.json")["schedule"]["standard"]
        )
    if len(current) != 864 or used & current:
        raise ValueError("Invalid holdout")
    return len(current)


def read(arm, label):
    with gzip.open(OUT / (arm + "-" + label + ".json.gz")) as source:
        rows = json.load(source)
    expected = [
        (p, c, i, side)
        for p, c, s, n in PANELS[label]
        for i, side in product(range(s, s + n), (0, 1))
    ]
    if [(r["panel"], r["cell"], r["seed"], r["side"]) for r in rows] != expected:
        raise ValueError("Schedule mismatch")
    for r in rows:
        if (
            r["errors"]
            or r["premature"]
            or r["earlySpecial"]
            or r["redundant"]
            or r["violations"] != r["unconfirmed"]
            or (r["panel"] in ("wilderness", "wild-staff") and r["skull"])
        ):
            raise ValueError(("Contact, rule or equipment failure", r))
        if label == "trace":
            if r["snare"] or r["bind"] or not 0 <= r["spent"] <= 80 or r["spent"] % 4:
                raise ValueError("Bad Entangle fixture")
        elif r["cell"] == "staff" or r["panel"].endswith("-staff"):
            if (
                r["entangle"]
                or r["bind"]
                or not 0 <= r["spent"] <= 60
                or r["spent"] % 3
            ):
                raise ValueError("Bad Snare fixture")
        if label == "carried" and not r["complete"]:
            raise ValueError("Incomplete accessory set")
    return rows


def audit():
    seeds = check_inputs()
    results = {}
    starts = 0
    for label in PANELS:
        a, b = [read(arm, label) for arm in ARMS]
        starts += len(a) + len(b)
        for name in sorted(set(map(group, a))):
            x, y = ([r for r in rows if group(r) == name] for rows in (a, b))
            comparison = parity.compare(x, y)
            for rows, side in ((x, "original"), (y, "updated")):
                summary = comparison[side]
                summary.update(summarize(rows))
                fields = "sword chain robe water ancientStaff cleave cleaveSpent cleaveRequests setups underSetups gearRequests redundant complete earlySpecial".split()
                summary.update({k: sum(r[k] for r in rows) for k in fields})
                summary["cleaveCountDifferences"] = sum(
                    not r["cleave"] == r["cleaveSpent"] == r["cleaveRequests"]
                    for r in rows
                )
            results[label + "/" + name] = comparison
    lock = parity.REPO / parity.LOCK
    files = [
        MODEL,
        ROOT / "switch_referee.py",
        ROOT / "guided_bench.py",
        parity.REPO / parity.DUEL,
        *(
            lock / (k + ".ts")
            for k in (
                "loadout",
                "combat-loadout",
                "equipment-data",
                "full-combat",
                "guided-execution",
                "duel-combat",
                "duel-client",
                "mixed-fixture",
                "combat-audit",
            )
        ),
        *sorted(OUT.glob("*.json.gz")),
    ]
    return dict(
        baseline=BASE,
        tree=TREE,
        arms=list(ARMS),
        starts=starts,
        seeds=seeds,
        schedule={label: [list(v) for v in blocks] for label, blocks in PANELS.items()},
        kit=KIT,
        guidance=GUIDE,
        weights=parity.sha(parity.released.MODEL),
        hashes={str(p.relative_to(parity.REPO)): parity.sha(p) for p in files},
        panels=results,
    )


if __name__ == "__main__":
    if len(sys.argv) == 2 and sys.argv[1] in ARMS:
        run(sys.argv[1])
        sys.exit(0)
    if sys.argv[1:] not in ([], ["report"]):
        raise SystemExit("Expected v15.2, v15.3, report or no arguments")
    report = OUT / "comparison.json"
    result = audit()
    if sys.argv[1:]:
        report.write_text(json.dumps(result, indent=2) + "\n")
    elif result != parity.read(report):
        raise ValueError("Comparison mismatch")
    for k, v in result["panels"].items():
        print(
            k,
            *[
                (
                    s["starts"],
                    s["win"],
                    round(s["score"], 4),
                    s["violations"],
                    s["timeout"],
                )
                for s in [v["original"], v["updated"]]
            ],
            v["interval95"],
        )
