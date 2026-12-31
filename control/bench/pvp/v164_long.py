"""Longer outcome-only comparisons for the frozen v16.4 equipment experiment."""

import json, sys
from unittest.mock import patch
import numpy as np
import v164_equipment as prior
import v164_equipment_referee as observer
from v164_equipment import BASE, RIVAL, b, read

OUT = prior.b.OUT / "long"
ROUNDS = 3


def schedule(i):
    s = 3840000000 + i * 10000
    return [
        ("duel", "duel", s, 8),
        ("arena", "deathmatch22" if i % 2 else "deathmatch30", s + 1000, 8),
        ("wilderness", "deathmatch30" if i % 2 else "deathmatch22", s + 2000, 8),
    ]


DEV = [(v, c, s, 24) for v, c, s, n in schedule(4)]


def initial():
    old = b.parity.read(prior.OUT / "model.json")
    agent = dict(BASE, gear=old["weights"])
    if b.parity.digest(agent) != old["policy"]:
        raise ValueError("Corrupt starting policy")
    return dict(BASE, gear=agent["gear"] + [0.0] * 8)


observe_stage = observer.stage


def stage(root, model):
    engine = observe_stage(root, model)
    for src in (root / b.parity.LOCK, root / b.parity.LOCK.parent / "prior"):
        b.bench.edit(
            src / "loadout.ts",
            [
                (
                    "learner.select(v,orders,cooldown)",
                    "learner.select(v,orders,cooldown,t)",
                )
            ],
        )
        b.bench.edit(
            src / "choice.ts",
            [
                (
                    "  function score(",
                    """  const seen = new Map<number,{id:number,previous:number,since:number}>();
  let now=0;
  function score(""",
                ),
                (
                    "return x.reduce((s, y, i) => s + y * g.weights[offset + i], 0);",
                    """const last=seen.get(slot);
    const age=last ? Math.log1p(Math.max(0,now-last.since)) : 0;
    const recent=+(last?.previous===id);
    const context=[age*+(id===current),recent,recent*age,age*+(id===current)*+(cool>0)];
    const base=x.reduce((s,y,i)=>s+y*g.weights[offset+i],0);
    return context.reduce((s,y,i)=>s+y*g.weights[(main?84:88)+i],base);""",
                ),
                (
                    "cool: number): Orders {",
                    """cool: number,t:number): Orders {
    now=t;
    v.worn?.forEach((id,k)=>{
      const last=seen.get(k);
      if(!last||last.id!==id)seen.set(k,{id,previous:last?.id??-1,since:t});
    });""",
                ),
            ],
        )
    return engine


def population(i, parent):
    pool = [BASE, parent]
    rng = np.random.default_rng(3841000000 + i)
    for scale in (0.22, 0.65):
        delta = rng.normal(0, scale, 92)
        delta[:84] *= rng.random(84) < 0.4
        for sign in (-1, 1):
            pool.append(
                dict(
                    BASE,
                    gear=(np.array(parent["gear"]) + sign * delta).round(7).tolist(),
                )
            )
    return pool


def simulate(blocks, pool):
    def matches(escape, training):
        return [(b.CANDIDATE, RIVAL)]

    with patch.object(b, "stage", stage), patch.object(
        b, "matches", matches
    ), patch.object(b.prior, "outfits", lambda seed, _: prior.outfits(seed, False)):
        return [
            r
            for group in b.run(blocks, pool, False)
            for r in group
            if r["arm"] == b.CANDIDATE
        ]


def fit(sim):
    parent = initial()
    history = []
    finalists = []
    for i in range(1, ROUNDS + 2):
        dev = i > ROUNDS
        pool = [BASE, initial(), *finalists] if dev else population(i, parent)
        blocks = DEV if dev else schedule(i)
        dest = OUT / f"round-{i}.json.gz"
        if sim:
            b.parity.save(dest, simulate(blocks, pool))
        rows = read(dest)
        ranked = prior.rank(blocks, pool, rows)
        for m in ranked:
            group = [r for r in rows if r["trial"] == m["index"]]
            m.update(
                {
                    k: sum(r[k] for r in group)
                    for k in ("weaponChanges", "whipTicks", "swordTicks")
                }
            )
        print(
            i, [(x["index"], x["wins"], x["weaponChanges"]) for x in ranked], flush=True
        )
        history.append(dict(blocks=blocks, ranked=ranked))
        agents = [pool[x["index"]] for x in ranked if x["index"]]
        parent = agents[0]
        if not dev:
            finalists.append(
                next(a for a in agents if a not in [initial(), *finalists])
            )
    model = dict(
        parent=b.parity.digest(BASE),
        weights=parent["gear"],
        policy=b.parity.digest(parent),
    )
    for name, data in [("training", history), ("model", model)]:
        p = OUT / (name + ".json")
        payload = json.dumps(data, indent=2, allow_nan=False) + "\n"
        if sim:
            p.write_text(payload)
        elif p.read_text() != payload:
            raise ValueError("Replay failed")
    return parent


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["train"]):
        raise SystemExit("train or no arguments for replay")
    fit(bool(sys.argv[1:]))
