"""Elitist population search. Only clean solo knockouts earn fitness."""

import json
import sys
import numpy as np
import v164_bench as b
from v161_referee import read

KEEP = dict(attack=[0.0] * 140, motion=None, keep=[1.0] + [0.0] * 27)
BASE = dict(b.HUNTER, keep=None)
START = [BASE, KEEP, dict(BASE, motion=None), dict(KEEP, motion=BASE["motion"])]


def population(i, elite):
    rng = np.random.default_rng(3740000000 + i)
    pool = list(elite)
    while len(pool) < b.WIDTH:
        parent = elite[len(pool) % len(elite)]
        scale = rng.choice([0.24, 0.55, 1.2])

        def perturb(weights, s):
            return (
                (np.array(weights) + rng.normal(0, s, len(weights))).round(8).tolist()
            )

        keep = parent["keep"]
        if keep is None:
            keep = [2.25] + [0.0] * 27
        motion = parent["motion"]
        if rng.random() < 0.35:
            motion = None if motion else BASE["motion"]
        pool.append(
            dict(
                attack=perturb(parent["attack"], scale),
                keep=perturb(keep, scale),
                motion=perturb(motion, 0.055) if motion else None,
            )
        )
    return pool


def collect(blocks, pool):
    return [
        r
        for block in b.run(blocks, pool, True)
        for r in block
        if r["arm"] == b.CANDIDATE
    ]


def assess(blocks, pool, rows):
    expected = {
        (v, "pursuit" + c[-2:], s, side, i)
        for v, c, start, n in blocks
        for s in range(start, start + n)
        for side in range(2)
        for i in range(len(pool))
    }
    openings = {}
    for r in rows:
        v, c, s, side, i = [r[k] for k in ("panel", "cell", "seed", "side", "trial")]
        expected.remove((v, c, s, side, i))
        case = (r["opening"], r["kit"], r["rival"])
        if (
            openings.setdefault((s, side), case) != case
            or r["rival"] != b.RIVALS[(s // 4 + side) % 2]
        ):
            raise ValueError("Unmatched trial")
        if (
            r["arm"] != b.CANDIDATE
            or r["grad"]
            or r["samples"]
            or r["collect"]
            or r["score"] != r["win"]
            or r["errors"]
            or r["premature"]
            or r["violations"] != r["unconfirmed"]
            or (r["win"] and (r["dead"] or r["away"] or r["result"] != "ko"))
            or (pool[i]["motion"] is None and r["windows"])
        ):
            raise ValueError("Invalid trial")
    if expected:
        raise ValueError("Missing trial")
    stats = []
    for i, candidate in enumerate(pool):
        rs = [r for r in rows if r["trial"] == i]
        stats.append(
            dict(
                index=i,
                policy=b.parity.digest(candidate),
                starts=len(rs),
                ko=sum(
                    int(r["win"] and not r["timeout"] and not r["violations"])
                    for r in rs
                ),
                **{
                    k: sum(r[k] for r in rs)
                    for k in ("timeout", "windows", "changes", "retained", "violations")
                },
            )
        )
    return sorted(stats, key=lambda d: -d["ko"])


def train(simulate):
    b.OUT.mkdir(exist_ok=True)
    elite = START
    history = []
    finalists = []
    for i in range(1, b.ROUNDS + 1):
        pool = population(i, elite)
        blocks = b.schedule(i)
        p = b.OUT / f"round-{i}.json.gz"
        if simulate:
            b.parity.save(p, collect(blocks, pool))
        ranked = assess(blocks, pool, read(p))
        ordered = [pool[r["index"]] for r in ranked]
        # Keep two parents and a third distinct evolved policy for diversity.
        elite = ordered[:2] + [next(x for x in ordered[2:] if x not in START)]
        finalists.append(next(x for x in ordered if x not in START))
        history.append(dict(blocks=blocks, ranked=ranked))
        print("generation", i, [(r["index"], r["ko"]) for r in ranked], flush=True)
    pool = START.copy()
    for candidate in reversed(finalists):
        if candidate not in pool:
            pool.append(candidate)
        if len(pool) == 8:
            break
    p = b.OUT / "development.json.gz"
    if simulate:
        b.parity.save(p, collect(b.DEV, pool))
    ranked = assess(b.DEV, pool, read(p))
    selected = next(r for r in ranked if r["index"] >= len(START))
    print(
        "development",
        [(r["index"], r["ko"]) for r in ranked],
        "selected",
        selected["index"],
    )
    history.append(dict(blocks=b.DEV, ranked=ranked, selected=selected))
    model = dict(
        schema="v16.4-search-v1",
        temperature=1.0,
        roles=dict(escape=b.PARENT["roles"]["escape"], pursuit=pool[selected["index"]]),
    )
    for name, obj in (("training", history), ("model", model)):
        payload = json.dumps(obj, indent=2, allow_nan=False) + "\n"
        dest = b.OUT / (name + ".json")
        if simulate:
            dest.write_text(payload)
        elif dest.read_text() != payload:
            raise ValueError("Replay mismatch")


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["train"]):
        raise SystemExit("train or no args to replay")
    train(bool(sys.argv[1:]))
