"""Frozen matched and head-to-head evaluations. No training signal flows back."""

from itertools import product
from unittest.mock import patch
import json, sys
import numpy as np
import v164_equipment as train
import v164_routing as prior
from v164_equipment import b, BASE, OUT, RIVAL, read, seeds, judge, ref, outfits

FOLDER = OUT / "referee"


def fields(seed, n):
    return (
        b.base.schedule(seed, n, 22)[:2]
        + b.base.schedule(seed + 10000, n, 30)[:2]
        + [("duel", "duel", seed + 20000 + j * n, n) for j in range(2)]
    )


MATCH = fields(3830000000, 16)
FROZEN = b.prev.prev.pursuit(3830030000, 8, 22) + b.prev.prev.pursuit(3830040000, 8, 30)
DIRECT = fields(3831000000, 8)
DESIGN = MATCH + FROZEN + DIRECT


def path(block):
    v, c, s, n = block
    return FOLDER / f"{v}-{c}-{s}.json.gz"


def check():
    parent, _ = judge.check()
    checkpoint = b.parity.read(OUT / "model.json")
    history = b.parity.read(OUT / "training.json")
    challenger = dict(BASE, gear=checkpoint["weights"])
    leader = next(x for x in history[-1]["ranked"] if x["index"])
    if (
        b.parity.digest(BASE) != checkpoint["parent"]
        or dict(parent[0], wait=2) != BASE
        or b.parity.digest(challenger) != leader["policy"]
        or checkpoint["policy"] != leader["policy"]
        or len(challenger["gear"]) != 84
        or not np.isfinite(challenger["gear"]).all()
    ):
        raise ValueError("Selection mismatch")
    used = seeds(
        judge.DESIGN
        + prior.DESIGN
        + judge.past.DESIGN
        + ref.DESIGN
        + ref.last.DESIGN
        + ref.previous.DESIGN
        + ref.old.DESIGN
    )
    for folder in (
        judge.OUT,
        judge.learn.train.OUT,
        b.OUT,
        b.prev.OUT,
        b.prev.prev.OUT,
        b.prior.OUT,
        b.base.OUT,
    ):
        for p in folder.glob("*.json.gz"):
            used.update(r["seed"] for r in read(p))
    trainseeds = set()
    if len(history) != train.ROUNDS + 1:
        raise ValueError("Incomplete training history")
    for i, h in enumerate(history, 1):
        blocks = train.schedule(i) if i <= train.ROUNDS else train.DEV
        cases = seeds(blocks)
        if (
            cases & used
            or cases != {r["seed"] for r in read(OUT / f"round-{i}.json.gz")}
            or h["blocks"] != list(map(list, blocks))
        ):
            raise ValueError("Reused training seed")
        used |= cases
        trainseeds |= cases
    test = seeds(DESIGN)
    if len(test) != sum(d[3] for d in DESIGN) or test & used:
        raise ValueError("Reused test seed")
    learn = {
        judge.identity(k)
        for s in trainseeds
        if s % 8 < 6
        for k in outfits(s, False)[1:]
    }
    kits = {judge.identity(k) for s in test if s % 8 < 6 for k in outfits(s, True)[1:]}
    if kits & learn:
        raise ValueError("Repeated random training loadout")
    return [BASE, challenger], len(kits)


def stage(root, model):
    engine = train.stage(root, model)
    # Duel shares an observer. Keep the opposing policy active but isolate its counters.
    b.bench.edit(
        root / b.parity.DUEL,
        [
            (
                "weights:search.gear,metrics:watch.metrics",
                "weights:search.gear,metrics:own?watch.metrics:{opportunities:0,revised:0,prep:0,alternatives:0}",
            )
        ],
    )
    for p in (root / b.parity.LOCK / "mixed-fixture.ts", root / b.parity.DUEL):
        b.bench.edit(
            p,
            [
                (
                    "...meta,opportunities:",
                    "...meta,equipped:0,weaponChanges:0,whipToSword:0,swordToWhip:0,opportunities:",
                ),
                ("const worn=s=>", "let beforeGear; const worn=s=>"),
                (
                    "if(worn(3)===1305)",
                    """const afterGear=Array.from({length:14},(_,k)=>worn(k));
            if(beforeGear){
                for(let k=0;k<14;k++)if(afterGear[k]>0 && afterGear[k]!==beforeGear[k]){
                   metrics.equipped++;
                   if(k===3)metrics.weaponChanges++;
                }
                if(beforeGear[3]===4151 && afterGear[3]===1305)metrics.whipToSword++;
                if(beforeGear[3]===1305 && afterGear[3]===4151)metrics.swordToWhip++;
            }
            beforeGear=afterGear;
            if(worn(3)===1305)""",
                ),
            ],
        )
    return engine


def validate(block, rows):
    venue, c, start, n = block
    direct = block in DIRECT
    escape = block in FROZEN
    cells = [c, "pursuit" + c[-2:]] if escape else [c]
    arms = (
        [(0, RIVAL, b.CANDIDATE), (0, b.CANDIDATE, RIVAL)]
        if direct
        else list(product((0, 1), [b.CANDIDATE], b.RIVALS))
    )
    expected = set(product(range(start, start + n), (0, 1), cells, arms))
    openings = {}
    unchanged = {}
    for r in rows:
        s, side, cell, t, a, o = [
            r[k] for k in ("seed", "side", "cell", "trial", "arm", "rival")
        ]
        expected.remove((s, side, cell, (t, a, o)))
        if (
            r["panel"] != venue
            or r["escape"] != escape
            or r["collect"]
            or r["samples"]
            or r["grad"]
            or r["errors"]
            or r["premature"]
            or r["violations"]
            or r["unconfirmed"]
            or (venue == "wilderness" and r["skull"])
        ):
            raise ValueError(("Invalid fight", s, side, cell))
        label, x, y = outfits(s, True)
        case = (r["kit"], r["opening"])
        if (
            openings.setdefault((s, side), case) != case
            or r["loadout"] != label
            or x
            and r["kit"] != b.parity.digest([y, x] if side else [x, y])
        ):
            raise ValueError("Opening or equipment mismatch")
        if escape:
            sig = {k: v for k, v in r.items() if k != "trial"}
            if unchanged.setdefault((s, side, cell, o), sig) != sig:
                raise ValueError("Frozen role changed")
        if (escape or (a == RIVAL if direct else t == 0)) and any(
            r[k] for k in ("revised", "opportunities", "alternatives", "prep")
        ):
            raise ValueError("Learner leaked")
    if expected:
        raise ValueError("Missing fight")


def evaluate(blocks, pool):
    direct = blocks[0] in DIRECT

    def pairs(escape, training):
        if direct:
            return [(RIVAL, b.CANDIDATE), (b.CANDIDATE, RIVAL)]
        return judge.pairs(escape, training)

    with patch.object(b, "stage", stage), patch.object(
        b, "matches", pairs
    ), patch.object(b.prior, "outfits", outfits):
        groups = b.run(blocks, pool[1:] if direct else pool, False)
    for block, rows in zip(blocks, groups, strict=True):
        if not direct:
            rows = [r for r in rows if r["arm"] == b.CANDIDATE]
        validate(block, rows)
        b.parity.save(path(block), rows)


def run():
    pool, _ = check()
    FOLDER.mkdir(exist_ok=True)
    for i in range(0, len(DESIGN), 2):
        evaluate(DESIGN[i : i + 2], pool)


def gate(stats):
    # Two predeclared co-primary contrasts, 97.5% intervals in each.
    return {
        "duel": stats["duel"]["success"]["interval975"][0] > 0,
        "allCombat": stats["combat"]["success"]["interval975"][0] > 0,
        "noVenueLoss": all(
            stats[k]["success"]["delta"] >= 0 for k in ("duel", "arena", "wilderness")
        ),
        "noKitLoss": all(
            stats[k]["success"]["delta"] >= 0
            for k in ("competing", "native", "unseen", "reconstructed")
        ),
        "headToHead": stats["direct"]["success"]["delta"] > 0,
        "noExtraTimeouts": stats["combat"]["timeout"]["delta"] <= 0,
    }


def compare(rows):
    result = judge.compare(rows)
    for i, arm in enumerate(("incumbent", "challenger")):
        g = [r for r in rows if r["trial"] == i]
        result[arm].update(
            {
                k: sum(r[k] for r in g)
                for k in (
                    "whip",
                    "sword",
                    "whipTicks",
                    "swordTicks",
                    "cleave",
                    "requests",
                    "equipped",
                    "weaponChanges",
                    "whipToSword",
                    "swordToWhip",
                    "opportunities",
                    "alternatives",
                    "revised",
                    "prep",
                )
            }
        )
        result[arm]["wornStarts"] = {
            str(slot): sum(bool(r["slots"] & (1 << slot)) for r in g)
            for slot in range(14)
        }
    return result


def report():
    _, kits = check()
    groups = {}
    fights = 0
    for block in DESIGN:
        rows = read(path(block))
        validate(block, rows)
        fights += len(rows)
        for r in rows:
            venue = r["panel"]
            if block in DIRECT:
                r = dict(r, trial=int(r["arm"] == b.CANDIDATE), rival="direct")
                names = ["direct", "direct/" + venue]
            elif block in FROZEN:
                role = r["cell"][:-2]
                names = [role, venue + "/" + role]
            else:
                names = ["combat", venue, r["loadout"], "opponent/" + r["rival"]]
                if r["loadout"] == "competing":
                    names.append("competing/" + venue)
            for name in names:
                groups.setdefault(name, []).append(r)
    stats = {k: compare(rows) for k, rows in groups.items()}
    checks = gate(stats)
    files = [
        OUT / "choice.ts.in",
        OUT / "model.json",
        OUT / "training.json",
        *OUT.glob("round-*.json.gz"),
        *[path(block) for block in DESIGN],
        train.PREV / "model.json",
        *[
            b.ROOT / (name + ".py")
            for name in (
                "v164_equipment",
                "v164_equipment_referee",
                "v164_recheck",
                "v164_bench",
                "v164_referee",
                "v161_bench",
            )
        ],
    ]
    return dict(
        blocks=list(map(list, DESIGN)),
        seeds=len(seeds(DESIGN)),
        kits=kits,
        fights=fights,
        comparison=stats,
        checks=checks,
        passed=all(checks.values()),
        hashes={
            str(f.relative_to(b.parity.REPO)): b.parity.sha(f) for f in sorted(files)
        },
    )


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["run"], ["report"]):
        raise SystemExit("run, report, or no arguments for replay")
    if sys.argv[1:] == ["run"]:
        run()
    result = report()
    dest = FOLDER / "comparison.json"
    if sys.argv[1:]:
        dest.write_text(json.dumps(result, indent=2, allow_nan=False) + "\n")
    elif b.parity.read(dest) != result:
        raise ValueError("Evaluation replay failed")
    print(result["checks"], result["passed"])
