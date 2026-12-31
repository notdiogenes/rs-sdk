"""Paired interventions and contextual advantage fitting."""

import json, sys
import numpy as np
from unittest.mock import patch
import weapon_train as old
from weapon_train import b, prior, PARENT, read
from v165_retry_referee import observer

OUT = old.OUT.parent / "context"
WIDTH = 27
ACTIONS = [0, 1231, 1305, 4151, -1231, -1305, -4151, -4153]


def stage(root, model):
    engine = old.stage(root, model)
    for p in (root / b.parity.LOCK / "mixed-fixture.ts", root / b.parity.DUEL):
        b.bench.edit(
            p,
            [
                (
                    "weapons:search?.weapons&&!meta.escape?{...search.weapons,record(event,id){",
                    """weapons:search?.weapons&&!meta.escape?{...search.weapons,context:{...search.weapons.context,record(j,x,mask,held,button){
            if(!own)return;
            const m=watch.metrics;
            if(!m.firstContext)m.firstContext=[x,mask];
            const log=m.weaponLog??={};
            const add=k=>log[k]=(log[k]??0)+1;
            add('choice'+j);
            if(button)add('button'+j);
            const seen=m.seen??=Array(8).fill(0);
            seen[j]++;
        }},record(event,id){""",
                ),
                (
                    "metrics.damage+=v.targetDamage??0;",
                    """metrics.damage+=v.targetDamage??0;
          const energyNow=Number(p.getVar(300));
          if(metrics.lastEnergy-energyNow>190){
             const k=String(worn(3)),usage=metrics.energyUse??={};
             usage[k]=(usage[k]??0)+1;
          }
          metrics.lastEnergy=energyNow;""",
                ),
            ],
        )
    return engine


def add_maul(kit):
    if kit and not any(i == 4153 for i, n in kit["pack"]) and len(kit["pack"]) < 28:
        kit["pack"].append([4153, 1])


def outfits(seed, held):
    name, x, y = prior.competing(seed, held)
    for k in (x, y):
        add_maul(k)
    return name, x, y


def candidate(weights):
    return dict(PARENT, weapons=dict(context=dict(weights=weights)))


PROBES = [PARENT] + [
    candidate([[int(i == j)] + [0] * (WIDTH - 1) for j in range(7)]) for i in range(7)
]


TRAIN = observer.fields(4050000000, 16)
VALID = observer.fields(4051000000, 12)


def path(block):
    return OUT / f"{block[0]}-{block[2]}.json.gz"


def simulate(blocks, pool):
    with patch.object(b, "stage", stage), patch.object(
        b, "matches", lambda *_: [(b.CANDIDATE, r) for r in b.RIVALS]
    ), patch.object(b.prior, "outfits", outfits):
        for i in range(0, len(blocks), 2):
            pair = blocks[i : i + 2]
            for block, rows in zip(pair, b.run(pair, pool, False), strict=True):
                b.parity.save(path(block), rows)


def records(blocks, n):
    starts = []
    for block in blocks:
        venue, cell, s, count = block
        rows = read(path(block))
        groups = {}
        for x in rows:
            key = x["seed"], x["side"], x["rival"]
            j = x["trial"]
            g = groups.setdefault(key, {})
            if (
                j in g
                or x["panel"] != venue
                or x["cell"] != cell
                or x["arm"] != b.CANDIDATE
                or any(
                    x[k]
                    for k in (
                        "errors",
                        "unconfirmed",
                        "premature",
                        "violations",
                        "collect",
                    )
                )
                or (venue == "wilderness" and x["skull"])
            ):
                raise ValueError("Invalid fight")
            if not j and x.get("weaponLog"):
                raise ValueError("Candidate leakage")
            g[j] = x
        if groups.keys() != {
            (k, i, r) for k in range(s, s + count) for i in (0, 1) for r in b.RIVALS
        }:
            raise ValueError("Missing opening")
        for key, g in groups.items():
            if set(g) != set(range(n)):
                raise ValueError("Missing arm")
            group = [g[j] for j in range(n)]
            for x in group[1:]:
                if any(x[k] != g[0][k] for k in ("opening", "kit")) or x.get(
                    "firstContext"
                ) != g[1].get("firstContext"):
                    raise ValueError("Unpaired state")
            starts.append(group)
    return starts


def fit(starts, l2):
    # Estimate the conditional advantage over staying with patched v16.5.
    weights = []
    for j in range(1, 8):
        sample = [
            g
            for g in starts
            if g[j].get("firstContext") and g[j]["firstContext"][1] & (1 << j)
        ]
        x = np.array([g[j]["firstContext"][0] for g in sample])
        y = np.array([g[j]["win"] - g[0]["win"] for g in sample])
        if x.shape[1] != WIDTH or not np.isfinite(x).all():
            raise ValueError("Bad state")
        coef = np.linalg.solve(x.T @ x + l2 * np.eye(WIDTH), x.T @ y)
        weights.append(coef.tolist())
    return candidate(weights)


def train():
    g = records(TRAIN, len(PROBES))
    return [PARENT] + [fit(g, strength) for strength in (0.1, 3, 50)]


def summary(groups, j):
    rows = [g[j] for g in groups]
    from collections import Counter

    logs, spent = Counter(), Counter()
    for x in rows:
        logs.update(x.get("weaponLog", {}))
        spent.update(x.get("energyUse", {}))
    return dict(
        starts=len(rows),
        wins=sum(x["win"] for x in rows),
        timeouts=sum(x["timeout"] for x in rows),
        decisions=sum(bool(x.get("weaponLog")) for x in rows),
        events=dict(logs),
        energyUse=dict(spent),
        byVenue={
            v: sum(x["win"] for x in rows if x["panel"] == v)
            for v in ("arena", "wilderness", "duel")
        },
    )


def select(write=False):
    training = records(TRAIN, len(PROBES))
    pool = train()
    val = records(VALID, len(pool))
    board = [summary(val, i) for i in range(len(pool))]
    winner = max(
        range(1, len(pool)), key=lambda i: (-board[i]["timeouts"], board[i]["wins"])
    )
    model = pool[winner]
    result = dict(
        parent=b.parity.digest(PARENT),
        actions=ACTIONS,
        probes=[summary(training, j) for j in range(8)],
        l2=[None, 0.1, 3, 50],
        validation=board,
        winner=winner,
        weights=model["weapons"]["context"]["weights"],
        candidate=b.parity.digest(model),
    )
    dest = OUT / "training.json"
    if write:
        dest.write_text(json.dumps(result, indent=2) + "\n")
    elif result != b.parity.read(dest):
        raise ValueError("Training mismatch")
    print("validation", [(r["wins"], r["timeouts"]) for r in board], "selected", winner)
    return model


if __name__ == "__main__":
    args = sys.argv[1:]
    if args not in ([], ["train"], ["validate"], ["report"]):
        raise SystemExit("train, validate, report or verification")
    if args == ["train"]:
        simulate(TRAIN, PROBES)
    if args in (["train"], ["validate"]):
        simulate(VALID, train())
    select(bool(args))
