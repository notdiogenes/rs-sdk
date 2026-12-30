"""Outcome-only Red and Blue search around the released Timed policy."""

import random

import project_zero as z
import team_study as bt

MODES = ("escape", "deathmatch")
ROUNDS = 2


def mutate(tree, rng):
    # Treat every positive integer alike. Preserve the original feature set,
    # toggles, categorical choices and zero-valued settings.
    if isinstance(tree, dict):
        return {k: mutate(tree[k], rng) for k in sorted(tree)}
    if type(tree) is int and tree > 0 and rng.random() < 0.4:
        return max(1, round(tree * 2 ** rng.uniform(-1.5, 1.5)))
    return tree


def pool(incumbent, index):
    rng = random.Random(235000 + index)
    return {"parent": incumbent, **{f"child{j}": mutate(incumbent, rng) for j in range(6)}}


def setup(index, blue, red, history):
    if index % 2 == 0:
        return pool(red, index), {"blue": blue}, bt.blocks(3_730_000_000 + 10000 * index, 16)
    opponents = {
        "red": red,
        "prior": history[-2] if len(history) > 1 else z.TIMED,
        "field": dict.fromkeys(MODES, bt.COMBINED),
    }
    return pool(blue, index), opponents, bt.blocks(3_730_000_000 + 10000 * index, 10)


def fixtures(cell, s, n, models, opponents):
    m = cell[:-2]
    games, nets = bt.games_for(
        cell,
        s,
        n,
        {k: v[m] for k, v in models.items()},
        {k: {"rivalPolicy": v[m]} for k, v in opponents.items()},
    )
    for g in games:
        g["gear"] = [
            dict(gear, spare=4675) if i == g["side"] or g["rival"] != "field" else gear
            for i, gear in enumerate(g["gear"])
        ]
    return games, nets


def select(models, rows):
    result = {}
    winners = {}
    for mode in MODES:
        section = [r for r in rows if r["cell"].startswith(mode)]

        def key(name, section=section):
            subset = [r for r in section if r["arm"] == name]
            return (-sum(r["result"] == "timeout" for r in subset), sum(r["utility"] for r in subset))

        winner = max(models, key=key)
        result[mode] = models[winner][mode]
        winners[mode] = winner
    return result, winners


def run(root, jobs=1):
    red = blue = z.TIMED
    history = []
    for index in range(2 * ROUNDS):
        models, opponents, design = setup(index, blue, red, history)
        path, games = bt.batch(
            root / f"fit{index}",
            str(index),
            design,
            lambda *x, models=models, opponents=opponents: fixtures(*x, models, opponents),
            jobs,
        )
        rows = list(bt.observations(path, games))
        z.save(root / f"round-{index}.json.gz", rows)
        result, winners = select(models, rows)
        if index % 2:
            blue = result
        else:
            red = result
            history.append(red)
        print("round", index, winners, len(rows), flush=True)
    for name, policy in (("red", red), ("blue", blue)):
        z.save(root / f"{name}.json", policy)


def summarize(dest):
    red = blue = z.TIMED
    history = []
    archive = []
    for index in range(2 * ROUNDS):
        models, opponents, design = setup(index, blue, red, history)
        rows = z.read(dest / f"round-{index}.json.gz")
        expected = {
            (cell, s + j, side, arm, rival)
            for cell, s, n in design
            for j in range(n)
            for side in (0, 1)
            for arm in models
            for rival in opponents
        }
        for row in rows:
            key = tuple(row[k] for k in ("cell", "seed", "side", "arm", "rival"))
            if (
                key not in expected
                or row["result"] not in ("ko", "draw", "timeout", "exit")
                or row["win"] + row["dead"] != int(row["result"] == "ko")
                or not 0 < row["ticks"] <= 3000
                or row["utility"]
                != 5 * row["win"] + 4 * int(not row["dead"] and row["cell"].startswith("escape"))
            ):
                raise ValueError("Invalid Red/Blue match")
            expected.remove(key)
        if expected:
            raise ValueError("Incomplete search")
        result, winners = select(models, rows)
        archive.append(
            {
                "round": index,
                "side": "blue" if index % 2 else "red",
                "starts": len(rows),
                "ticks": sum(r["ticks"] for r in rows),
                "timeouts": sum(r["result"] == "timeout" for r in rows),
                "records": z.digest(rows),
                "winners": winners,
                "selected": z.digest(result),
                "candidates": z.digest(models),
                "opponents": {k: z.digest(v) for k, v in opponents.items()},
            }
        )
        if index % 2:
            blue = result
        else:
            red = result
            history.append(red)
    if red != z.read(dest / "red.json") or blue != z.read(dest / "blue.json"):
        raise ValueError("League winner mismatch")
    return archive
