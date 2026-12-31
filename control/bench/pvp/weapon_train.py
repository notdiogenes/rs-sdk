"""Paired local policy search. Only the fight result and timeout enter fitness."""

import json, sys, random
from unittest.mock import patch
import v165_retry as prev
from v165_retry import b, prior, read

OUT = prev.OUT.parent / "weapons"
PARENT = dict(prev.BASE, retry=b.parity.read(prev.OUT / "training.json")["retry"])
IDS = (1231, 1305, 4151)


def stage(root, model):
    engine = prev.stage(root, model)
    for path in (root / b.parity.LOCK / "mixed-fixture.ts", root / b.parity.DUEL):
        b.bench.edit(
            path,
            [
                (
                    "? (incumbent?"
                    + json.dumps(prev.BASE)
                    + ":pool[meta.trial]):undefined;",
                    "? (incumbent?"
                    + json.dumps(PARENT)
                    + ":pool[meta.trial]):undefined;",
                ),
                (
                    "return {equipmentRetry:search?",
                    """return {weapons:search?.weapons&&!meta.escape?{...search.weapons,record(event,id){
            if(own){const m=watch.metrics;const log=m.weaponLog??={};const key=event+id;log[key]=(log[key]??0)+1}
          }}:undefined,equipmentRetry:search?""",
                ),
            ],
        )
    return engine


GRID = [None] + [
    dict(regular=r, special=s, timing=[1, 0, 0]) for r in IDS for s in (0, *IDS)
]


def simulate(name, policies, seed, n):
    pool = [dict(PARENT, weapons=p) if p else PARENT for p in policies]
    schedule = [("duel", "duel", seed + i * n, n) for i in (0, 1)]
    with patch.object(b, "stage", stage), patch.object(
        b, "matches", lambda *_: [(b.CANDIDATE, r) for r in b.RIVALS]
    ), patch.object(b.prior, "outfits", prior.competing):
        groups = b.run(schedule, pool, False)
    for i, g in enumerate(groups):
        b.parity.save(OUT / f"{name}-{i}.json.gz", g)
    return sum(groups, [])


def rank(rows, policies, seed, n):
    by = [{} for _ in policies]
    for r in rows:
        group = by[r["trial"]]
        key = (r["seed"], r["side"], r["rival"])
        if (
            r["panel"] != "duel"
            or r["loadout"] != "competing"
            or key in group
            or any(
                r[k]
                for k in ("unconfirmed", "violations", "errors", "collect", "premature")
            )
        ):
            raise ValueError("Invalid training start")
        if r["trial"] == 0 and r.get("weaponLog"):
            raise ValueError("Candidate leaked")
        group[key] = r
    expected = {
        (s, i, r) for s in range(seed, seed + 2 * n) for i in (0, 1) for r in b.RIVALS
    }
    scores = []
    for j, g in enumerate(by):
        if g.keys() != expected:
            raise ValueError("Incomplete policy")
        for k, x in g.items():
            if any(x[t] != by[0][k][t] for t in ("kit", "opening")):
                raise ValueError("Unpaired kit")
        scores.append(
            dict(
                policy=policies[j],
                starts=len(g),
                wins=sum(x["win"] for x in g.values()),
                timeouts=sum(x["timeout"] for x in g.values()),
            )
        )
    print([(s["wins"], s["timeouts"]) for s in scores])
    return scores


def score(r):
    return (-r["timeouts"], r["wins"])


def timing(scores):
    # Marginal outcome over all four spending options, with equal weighting.
    group = lambda id: [r for r in scores[1:] if r["policy"]["regular"] == id]
    normal = max(
        IDS, key=lambda id: tuple(map(sum, zip(*(score(r) for r in group(id)))))
    )
    rng = random.Random(235)
    # Mirrored boundaries sample both directions, plus energy dependence.
    cut = rng.random()
    energy = rng.uniform(-1, 1)
    directions = [[cut, -1, 0], [-cut, 1, 0], [rng.random(), -1, energy], [1, 0, 0]]
    return [None, dict(regular=normal, special=0, timing=[1, 0, 0])] + [
        dict(regular=normal, special=s, timing=t) for s in IDS for t in directions
    ]


def batch(name, policies, seed, n, run):
    rows = (
        simulate(name, policies, seed, n)
        if run
        else sum([read(OUT / f"{name}-{i}.json.gz") for i in (0, 1)], [])
    )
    return rank(rows, policies, seed, n)


def fit(run="", write=False):
    grid = batch("grid", GRID, 4030000000, 16, run == "train")
    pool = timing(grid)
    print("timing candidates", pool, flush=True)
    trials = batch("timing", pool, 4030010000, 16, run in ("train", "timing"))
    best = max(trials[1:], key=score)["policy"]
    result = dict(
        parent=b.parity.digest(PARENT), grid=grid, timing=trials, selected=best
    )
    dest = OUT / "training.json"
    if write:
        dest.write_text(json.dumps(result, indent=2) + "\n")
    elif result != b.parity.read(dest):
        raise ValueError("Training replay mismatch")
    return dict(PARENT, weapons=best)


if __name__ == "__main__":
    args = sys.argv[1:]
    if args not in ([], ["train"], ["timing"], ["report"]):
        raise SystemExit("train, timing, report or verify")
    print(fit(args[0] if args else "", bool(args))["weapons"])
