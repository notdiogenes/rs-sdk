"""Train another pursuit checkpoint under the existing v16.4 experiment."""

from unittest.mock import patch
import shutil, sys, json
import numpy as np
import v164_bench as b
from v164_train import START
from v161_referee import read

OUT = b.OUT / "continued"
ORIGINAL = b.parity.read(b.OUT / "model.json")["roles"]["pursuit"]
PARENTS = [ORIGINAL, START[0], START[1], START[3]]
stage_parent = b.stage
ROUNDS = 8
WIDTH = 8


def stage(root, model):
    engine = stage_parent(root, model)
    for source in (root / b.parity.LOCK, root / b.parity.LOCK.parent / "prior"):
        shutil.copyfile(OUT / "window.ts.in", source / "window.ts")
        b.bench.edit(
            source / "full-combat.ts",
            [
                (
                    "import { locomotion",
                    "import { windowPolicy } from './window.js';\nimport { locomotion",
                ),
                (
                    "const tactical = config.v16",
                    "const refine=config.window && windowPolicy(config,config.window); const tactical = config.v16",
                ),
                *[
                    (
                        f"const choice = {cond} ? move(v, strike, Math.max(0, ready - t), selfLeft > 0) : strike;",
                        f"""const draft = {cond} ? move(v, strike, Math.max(0, ready - t), selfLeft > 0) : strike;
            const choice=refine && !stopped ? refine(v,draft,Math.max(0,ready-t),selfLeft>0):draft;""",
                    )
                    for cond in ("move", "move && !stopped")
                ],
            ],
        )
    b.bench.edit(
        root / b.parity.LOCK / "mixed-fixture.ts",
        [
            (
                "samples:[],retained:0",
                "samples:[],decisions:[0,0,0,0,0,0,0],retained:0",
            ),
            (
                "motion:version==='v16.1'",
                "window:search?.w && !own && meta.escape ? {w:search.w,count:watch.metrics.decisions}:undefined,motion:version==='v16.1'",
            ),
        ],
    )
    return engine


def schedule(i):
    return b.prev.prev.pursuit(3761000000 + i * 10000, 8, 22 if i % 2 else 30)


def population(i, parents):
    rng = np.random.default_rng(3760000000 + i)
    pool = list(parents)
    while len(pool) < WIDTH:
        source = parents[len(pool) % len(parents)]
        delta = rng.normal(size=(6, 16)) * rng.choice([0.25, 0.6, 1.2])
        delta[:, 0] += rng.normal(size=6)
        w = np.array(source.get("w", [0.0] * 96)) + delta.ravel()
        pool.append(dict(source, w=w.round(7).tolist()))
    return pool


def collect(blocks, pool, held=False):
    # Trials on fresh holdouts use the same unfamiliar gear generator as the Referee.
    with patch.object(b, "stage", stage), patch.object(
        b,
        "matches",
        lambda escape, training: (
            [(r, b.CANDIDATE) for r in b.RIVALS]
            if held
            else [(b.RIVALS[0], b.CANDIDATE)]
        ),
    ):
        groups = b.run(blocks, pool, not held)
    return [r for group in groups for r in group if r["arm"] == b.CANDIDATE]


DEV = b.prev.prev.pursuit(3762000000, 16, 22) + b.prev.prev.pursuit(3762010000, 16, 30)


def train(simulate):
    from v164_train import assess

    parents = PARENTS
    history = []
    finalists = []
    for i in range(1, ROUNDS + 2):
        if i <= ROUNDS:
            pool = population(i, parents)
            blocks = schedule(i)
            p = OUT / f"round-{i}.json.gz"
        else:
            pool = PARENTS[:2] + finalists[-6:]
            blocks = DEV
            p = OUT / "development.json.gz"
        if simulate:
            b.parity.save(p, collect(blocks, pool))
        rows = read(p)
        ranked = assess(blocks, pool, rows)
        ordered = [pool[r["index"]] for r in ranked]
        history.append(dict(blocks=blocks, ranked=ranked))
        print(i, [(r["index"], r["ko"]) for r in ranked], flush=True)
        if i <= ROUNDS:
            parents = ordered[:3]
            for x in ordered:
                if "w" in x and x not in finalists:
                    finalists.append(x)
                    break
    winner = next(r for r in ranked if r["index"] >= 2)
    history[-1]["selected"] = winner
    model = dict(
        schema="v16.4-window",
        hunter=pool[winner["index"]],
        base=b.parity.digest(ORIGINAL),
    )
    for name, obj in (("training", history), ("model", model)):
        payload = json.dumps(obj, indent=2, allow_nan=False) + "\n"
        dest = OUT / (name + ".json")
        if simulate:
            dest.write_text(payload)
        elif dest.read_text() != payload:
            raise ValueError("Replay mismatch")


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["train"]):
        raise SystemExit("train or no args to replay")
    train(bool(sys.argv[1:]))
