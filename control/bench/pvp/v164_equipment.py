"""Local equipment search using the frozen v16.4 fixture."""

import json, random, shutil, sys
from unittest.mock import patch
import numpy as np
import v164_recheck as judge
from v164_recheck import b, read, seeds, ref
from v161_bench import outfits as original
from v164_routing import FOLDER as PREV

OUT = b.OUT / "equipment"
BASE = b.parity.read(PREV / "model.json")["hunter"]
RIVAL = "incumbent"


def stage(root, model):
    engine = judge.stage(root, model)
    for src in (root / b.parity.LOCK, root / b.parity.LOCK.parent / "prior"):
        shutil.copyfile(OUT / "choice.ts.in", src / "choice.ts")
        b.bench.edit(
            src / "full-combat.ts",
            [
                (
                    "loadoutManager(config.traceGear, config.switches)",
                    "loadoutManager(config.traceGear, config.switches,config.equipmentPolicy)",
                )
            ],
        )
        b.bench.edit(
            src / "loadout.ts",
            [
                (
                    "import { equipment }",
                    "import { choice } from './choice.js';\nimport { equipment }",
                ),
                (
                    "switches = false) {",
                    "switches = false, genome?) { const learner=genome&&choice(genome);",
                ),
                (
                    "const primary = orders.primary;",
                    "if(learner)orders=learner.select(v,orders,cooldown); const primary = orders.primary;",
                ),
                ("const preparing =", "const preparing = !learner &&"),
                (
                    "idle && current >= 0",
                    "idle && current >= 0 && !(learner && cooldown>0)",
                ),
                (
                    "const gain = required ?",
                    "const gain = learner && !required ? learner.gain(v,id,current,style,cooldown,weapon,slot) : required ?",
                ),
                (
                    "gain <= (current >= 0 ? 4 : 0)",
                    "gain <= (learner ? 0 : current >= 0 ? 4 : 0)",
                ),
            ],
        )
    for p in (root / b.parity.LOCK / "mixed-fixture.ts", root / b.parity.DUEL):
        b.bench.edit(
            p,
            [
                (
                    "const active=version==='v16.4';",
                    "const incumbent=version==='incumbent'; const active=version==='v16.4'||incumbent;",
                ),
                (
                    "?pool[meta.trial]:undefined;",
                    "? (incumbent?"
                    + json.dumps(BASE)
                    + ":pool[meta.trial]):undefined;",
                ),
                (
                    "return {loadout:switches",
                    "return {equipmentPolicy:search?.gear && !meta.escape ? {weights:search.gear,metrics:watch.metrics}:undefined,loadout:switches",
                ),
                (
                    "...meta,choices:",
                    "...meta,opportunities:0,revised:0,prep:0,alternatives:0,whip:0,whipTicks:0,swordTicks:0,requests:0,slots:0,choices:",
                ),
                (
                    "if(worn(3)===1305)metrics.sword=1;",
                    """if(worn(3)===1305){metrics.sword=1;metrics.swordTicks++;}
             if(worn(3)===4151){metrics.whip=1;metrics.whipTicks++;}
             for(let s=0;s<14;s++)if(worn(s)>0)metrics.slots|=1<<s;""",
                ),
                (
                    "if('equip' in a)gear.push(a.equip);",
                    "if('equip' in a){gear.push(a.equip);metrics.requests++;}",
                ),
            ],
        )
    return engine


def competing(seed, held):
    label, x, y = original(seed - (seed % 4) + seed % 2, held)
    rng = random.Random(seed + 91)
    for k in [x, y]:
        extra = [
            4151,
            1305,
            1215,
            1079,
            1127,
            1113,
            1085,
            1729,
            1153,
            1135,
            1173,
            1007,
            1061,
            1059,
            1635,
        ]
        if held:
            extra = [
                4151,
                1305,
                1231,
                1099,
                1071,
                1123,
                1111,
                1727,
                1165,
                1131,
                1175,
                1009,
                1063,
                1065,
                1643,
            ]
        have = {i for i, _ in k["pack"]}
        for i in extra:
            if i not in have and len(k["pack"]) < 25:
                k["pack"].append([i, 1])
        rng.shuffle(k["pack"])
    return "competing", x, y


def outfits(seed, held):
    return competing(seed, held) if seed % 8 < 4 else original(seed, held)


def simulate(blocks, pool, held=False):
    def matches(escape, training):
        rivals = b.RIVALS if held else (RIVAL,)
        pairs = [(b.CANDIDATE, r) for r in rivals]
        if escape:
            pairs.extend((r, b.CANDIDATE) for r in rivals)
        return pairs

    with patch.object(b, "stage", stage), patch.object(
        b, "matches", matches
    ), patch.object(b.prior, "outfits", lambda seed, _: outfits(seed, held)):
        return [
            r
            for group in b.run(blocks, pool, False)
            for r in group
            if r["arm"] == b.CANDIDATE
        ]


ROUNDS = 5


def schedule(i):
    s = 3821000000 + 10000 * i
    return [
        ("duel", "duel", s, 8),
        (
            "arena" if i % 2 else "wilderness",
            "deathmatch22" if i % 3 else "deathmatch30",
            s + 1000,
            4,
        ),
    ]


DEV = [
    ("duel", "duel", 3822000000, 16),
    ("arena", "deathmatch22", 3822001000, 8),
    ("wilderness", "deathmatch30", 3822002000, 8),
]


def population(i, leaders):
    rng = np.random.default_rng(3820100000 + i)
    pool = [BASE, *leaders]
    while len(pool) < 7:
        if not leaders or len(pool) == 6:
            w = rng.normal(0, 0.45, 84)
        else:
            w = np.array(leaders[len(pool) % len(leaders)]["gear"])
            step = rng.normal(0, rng.choice([0.1, 0.25, 0.5]), 84)
            w += step * (rng.random(84) < rng.choice([0.25, 0.6, 1]))
        pool.append(dict(BASE, gear=w.round(7).tolist()))
    return pool


def rank(blocks, pool, rows):
    expected = {
        (v, c, s, side, i)
        for v, c, start, n in blocks
        for s in range(start, start + n)
        for side in range(2)
        for i in range(len(pool))
    }
    openings = {}
    for r in rows:
        expected.remove(tuple(r[k] for k in ("panel", "cell", "seed", "side", "trial")))
        case = r["kit"], r["opening"]
        if (
            openings.setdefault((r["seed"], r["side"]), case) != case
            or r["rival"] != RIVAL
            or r["collect"]
            or r["errors"]
            or r["premature"]
            or r["violations"]
        ):
            raise ValueError("Invalid training record")
    if expected:
        raise ValueError("Missing training record")
    stats = []
    for i, m in enumerate(pool):
        rs = [r for r in rows if r["trial"] == i]
        stats.append(
            dict(
                index=i,
                policy=b.parity.digest(m),
                starts=len(rs),
                wins=sum(map(ref.score, rs)),
                **{
                    k: sum(r[k] for r in rs)
                    for k in (
                        "timeout",
                        "dead",
                        "whip",
                        "sword",
                        "cleave",
                        "requests",
                        "revised",
                        "prep",
                        "alternatives",
                    )
                },
            )
        )
    return sorted(stats, key=lambda x: -x["wins"])


def fit(sim):
    history = []
    leaders = []
    finalists = []
    for i in range(1, ROUNDS + 2):
        dev = i > ROUNDS
        pool = [BASE, *finalists[-3:]] if dev else population(i, leaders)
        blocks = DEV if dev else schedule(i)
        dest = OUT / f"round-{i}.json.gz"
        if sim:
            b.parity.save(dest, simulate(blocks, pool))
        ranked = rank(blocks, pool, read(dest))
        print(
            i,
            [(x["index"], x["wins"], x["whip"], x["sword"], x["prep"]) for x in ranked],
            flush=True,
        )
        history.append(dict(blocks=blocks, ranked=ranked))
        agents = [pool[x["index"]] for x in ranked if x["index"]]
        if not dev:
            leaders = agents[:2]
            finalists.append(next(a for a in agents if a not in finalists))
    model = dict(
        parent=b.parity.digest(BASE),
        weights=agents[0]["gear"],
        policy=b.parity.digest(agents[0]),
    )
    for name, data in [("training", history), ("model", model)]:
        p = OUT / (name + ".json")
        payload = json.dumps(data, indent=2, allow_nan=False) + "\n"
        if sim:
            p.write_text(payload)
        elif p.read_text() != payload:
            raise ValueError("Replay failed")
    return agents[0]


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["train"]):
        raise SystemExit("train or no args for replay")
    fit(bool(sys.argv[1:]))
