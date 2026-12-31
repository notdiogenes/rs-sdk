"""Paired, single-decision rollouts using terminal combat outcomes."""

import json, sys, shutil
from unittest.mock import patch
import numpy as np
from v164_long import b, BASE, RIVAL, prior, observer, read

OUT = b.OUT / "counter"


fixture_stage = observer.stage


def stage(root, model):
    engine = fixture_stage(root, model)
    for src in (root / b.parity.LOCK, root / b.parity.LOCK.parent / "prior"):
        shutil.copyfile(OUT / "options.ts.in", src / "options.ts")
        b.bench.edit(
            src / "full-combat.ts",
            [
                (
                    "import { loadoutManager }",
                    "import { options } from './options.js';\nimport { loadoutManager }",
                ),
                (
                    "const gear = config.loadout",
                    "const choose=config.counter && options(config.counter,config); const gear = config.loadout",
                ),
                *[
                    (
                        "gear.plan(t, v, choice, calibrated" + end,
                        "gear.plan(t, v, choose?choose(t,v,choice):choice, calibrated"
                        + end,
                    )
                    for end in (")", ",")
                ],
            ],
        )
    for p in (root / b.parity.LOCK / "mixed-fixture.ts", root / b.parity.DUEL):
        b.bench.edit(
            p,
            [
                (
                    "return {equipmentPolicy:",
                    """return {counter:search?.cf&&!meta.escape?{policy:search.cf,
          at:search.cf.probe?meta.stream%8:0,pick:search.cf.probe?(meta.stream>>>5):0,
          metrics:own?watch.metrics:{opportunities:0,revised:0}}:undefined,equipmentPolicy:""",
                )
            ],
        )
    return engine


def blocks(s, n):
    return [
        ("duel", "duel", s, n),
        ("arena", "deathmatch22", s + 1000, n),
        ("wilderness", "deathmatch30", s + 2000, n),
    ]


def sim(schedule, pool, focus=False):
    with patch.object(b, "stage", stage), patch.object(
        b, "matches", lambda *_: [(b.CANDIDATE, RIVAL)]
    ), patch.object(
        b.prior,
        "outfits",
        lambda seed, _: (
            prior.competing(seed, False) if focus else prior.outfits(seed, False)
        ),
    ):
        return [r for group in b.run(schedule, pool, False) for r in group]


def pairs(rows):
    ks = lambda r: (r["panel"], r["cell"], r["seed"], r["side"])
    groups = [sorted([r for r in rows if r["trial"] == i], key=ks) for i in (0, 1)]
    out = []
    for x, y in zip(*groups, strict=True):
        if ks(x) != ks(y) or x.get("fork") != y.get("fork"):
            raise ValueError(("Diverged", ks(x)))
        if (
            x["opening"] != y["opening"]
            or x["kit"] != y["kit"]
            or x["stream"] != y["stream"]
        ):
            raise ValueError("Different opening")
        if any(
            r["violations"] or r["errors"] or r["premature"] or r["unconfirmed"]
            for r in (x, y)
        ):
            raise ValueError("Invalid execution")
        if x.get("fork"):
            f = x["fork"]
            if f["alternative"]["orders"] == f["control"]["orders"]:
                raise ValueError("Duplicate action")
            if x["actions"] == y["actions"] and prior.ref.score(y) != prior.ref.score(
                x
            ):
                raise ValueError("Outcome changed without a different action")
            out.append((f, prior.ref.score(y) - prior.ref.score(x)))
        elif x["actions"] != y["actions"]:
            raise ValueError("Unpaired action")
    return out


def collect(i, run):
    schedule = blocks(3860100000 + i * 10000, 64)
    if i % 2:
        schedule = [
            (
                v,
                c if v == "duel" else "deathmatch" + ("30" if v == "arena" else "22"),
                s,
                n,
            )
            for v, c, s, n in schedule
        ]
    dest = OUT / f"pair-{i}.json.gz"
    pool = [dict(BASE, cf=dict(probe=True, branch=j, only=i >= 4)) for j in range(2)]
    if i >= 8:
        for m in pool:
            m["cf"]["focus"] = [4151, 1305]
    if run:
        b.parity.save(dest, sim(schedule, pool, i >= 8))
    rows = read(dest)
    prior.rank(schedule, pool, rows)
    data = pairs(rows)
    if i >= 4 and any(f["control"]["id"] == f["alternative"]["id"] for f, _ in data):
        raise ValueError("Unchanged weapon")
    if i >= 8 and any(
        {f["control"]["id"], f["alternative"]["id"]} != {4151, 1305} for f, d in data
    ):
        raise ValueError("Wrong focus")
    print(
        i,
        "decisions",
        len(data),
        "flips",
        sum(abs(d) for f, d in data),
        "net",
        sum(d for f, d in data),
        flush=True,
    )
    return data


def fit(data, regularization, interaction, offset=0):
    X = np.stack(
        [
            np.outer(
                f["state"], np.subtract(f["alternative"]["x"], f["control"]["x"])
            ).flatten()
            for f, d in data
        ]
    )
    y = np.array([d for f, d in data], dtype=float)
    penalty = np.full(X.shape[1], float(regularization))
    penalty[15:] *= interaction
    w = np.linalg.solve(X.T @ X + np.diag(penalty), X.T @ y)
    w[0] += offset
    return dict(BASE, cf=dict(w=w.round(8).tolist()))


def trial(i, indices, params, n, run):
    data = sum([collect(j, False) for j in indices], [])
    pool = [BASE] + [fit(data, *p) for p in params]
    return contest(i, pool, n, run)


def contest(i, pool, n, run):
    schedule = blocks(3861000000 + i * 10000, n)
    dest = OUT / f"dev-{i}.json.gz"
    if run:
        b.parity.save(dest, sim(schedule, pool))
    rows = read(dest)
    ranked = prior.rank(schedule, pool, rows)
    print(
        "contest",
        i,
        [(r["index"], r["wins"], r["revised"]) for r in ranked],
        flush=True,
    )
    return pool, ranked


PARAMS = [(5, 1), (100, 100), (20, 4), (500, 10)]


def population(i, data, parents):
    rng = np.random.default_rng(3869990000 + i)
    pool = [BASE, *parents]
    if not parents:
        for strength, decay in PARAMS[:2]:
            pool.append(fit(data, strength, decay))
    while len(pool) < 9:
        p = pool[1 + len(pool) % 2]
        center = np.array(p["cf"]["w"])
        sample = [data[j] for j in rng.integers(len(data), size=len(data))]
        delta = np.array(fit(sample, 10, 4)["cf"]["w"]) - np.array(
            fit(data, 10, 4)["cf"]["w"]
        )
        for scale in (-1, 1):
            w = center + scale * delta * (np.std(center) / max(np.std(delta), 1.0e-9))
            pool.append(dict(BASE, cf=dict(w=w.round(8).tolist())))
    return pool


def league(track, run):
    data = sum([collect(j, False) for j in range(9) if not track or j >= 4], [])
    parents = []
    entrants = []
    history = []
    for j in range(3):
        i = 1 + 3 * track + j
        pool = population(i, data, parents)
        pool, ranking = contest(i, pool, 8, run)
        parents = [pool[r["index"]] for r in ranking if r["index"]][:2]
        history.append(ranking)
        entrants.append(
            next(
                pool[r["index"]]
                for r in ranking
                if r["index"] and pool[r["index"]] not in entrants
            )
        )
    return entrants, history


def counts():
    summary = []
    for i in range(9):
        data = collect(i, False)
        changes = [
            (f, d) for f, d in data if f["control"]["id"] != f["alternative"]["id"]
        ]
        direct = [
            d if f["alternative"]["id"] == 4151 else -d
            for f, d in changes
            if {f["control"]["id"], f["alternative"]["id"]} == {4151, 1305}
        ]
        summary.append(
            dict(
                batch=i,
                paired=len(data),
                flips=sum(abs(d) for f, d in data),
                changedWeapon=len(changes),
                weaponFlips=sum(abs(d) for f, d in changes),
                whipVsLongsword=len(direct),
                whipGain=direct.count(1),
                swordGain=direct.count(-1),
            )
        )
    return summary


def finalists():
    pool, ranked = trial(0, range(8), PARAMS, 16, False)
    final = [BASE, next(pool[r["index"]] for r in ranked if r["index"])]
    history = [ranked]
    for track in (0, 1):
        agents, records = league(track, False)
        history.extend(records)
        final.extend(a for a in agents if a not in final)
    return final, history


def screening(run):
    pool, history = finalists()
    _, ranking = contest(7, pool, 16, run)
    return pool, history + [ranking]


def confirm_first(run):
    pool, ranked = trial(0, range(8), PARAMS, 16, False)
    return contest(
        8, [BASE, next(pool[r["index"]] for r in ranked if r["index"])], 32, run
    )


def confirm_weapon(run):
    entrants, history = league(1, False)
    return contest(9, [BASE, entrants[-1]], 32, run)


def log_result(name, data, write):
    p = OUT / (name + ".json")
    payload = json.dumps(data, indent=2, allow_nan=False) + "\n"
    if write:
        p.write_text(payload)
    elif p.read_text() != payload:
        raise ValueError("Replay failed: " + name)


def replay(write):
    pool, history = screening(False)
    ranking = history[-1]
    history.extend([confirm_first(False)[1], confirm_weapon(False)[1]])
    winner = next(r for r in ranking if r["index"])
    chosen = pool[winner["index"]]
    log_result(
        "training", dict(pairs=counts(), development=history, selection=7), write
    )
    log_result(
        "model",
        dict(
            policy=b.parity.digest(chosen),
            parent=b.parity.digest(BASE),
            weights=chosen["cf"]["w"],
        ),
        write,
    )
    return chosen


if __name__ == "__main__":
    args = sys.argv[1:]
    if args not in ([], ["train"], ["report"]):
        raise SystemExit("train, report or no arguments for replay")
    if args == ["train"]:
        b.parity.save(
            OUT / "smoke.json.gz",
            sim(
                blocks(3860000000, 4),
                [dict(BASE, cf=dict(probe=True, branch=i)) for i in (0, 1)],
            ),
        )
        for i in range(9):
            collect(i, True)
        trial(0, range(8), PARAMS, 16, True)
        for track in (0, 1):
            league(track, True)
        screening(True)
        confirm_first(True)
        confirm_weapon(True)
    replay(bool(args))
