"""Episodic Monte Carlo control of two execution parameters. No holdout imports."""

import json
import sys
from itertools import product
from concurrent.futures import ProcessPoolExecutor
from guided_bench import ROOT, simulate

FIRST = "--first" in sys.argv
OUT = (ROOT / "guided-first" if FIRST else ROOT) / "guided"
ACTIONS = [
    dict(patience=p, exit=e, recovery=True) for p, e in product([1, 3, 5], [1, 2])
]

if FIRST:
    ACTIONS = [dict(patience=p, exit=e) for p, e in product([0, 1, 3], [1, 2])]


def reward(r):
    if r["errors"] or r["premature"] or r["violations"] or r["timeout"]:
        return -1
    # Bounded, once per fight. Spamming movement or casts cannot farm credit.
    return (
        r["win"]
        + 0.08 * (r["under"] > 0 and r["stacked"] > 0)
        + 0.04 * min(1, r["damage"] / 140)
    )


def episode(args):
    action, blocks = args
    rows = simulate(ACTIONS[action], blocks)
    return action, rows


def train():
    OUT.mkdir(exist_ok=True)
    active = list(range(len(ACTIONS)))
    q = [0.0] * len(active)
    visits = [0] * len(active)
    receipt = []
    with ProcessPoolExecutor(1) as pool:
        for i, n in enumerate((24, 48, 72) if FIRST else (16, 32, 48)):
            seed = (4181000000 if FIRST else 4184000000) + i * 100000
            blocks = [
                ("duel", "staff", seed, n),
                (
                    ("duel", "duel", seed + 1000, n)
                    if FIRST
                    else ("arena-staff", "deathmatch22", seed + 1000, n)
                ),
                (
                    "wilderness",
                    "deathmatch" + ("30" if i == 1 else "22"),
                    seed + 2000,
                    n,
                ),
            ]
            update = []
            for action, rows in pool.map(episode, [(a, blocks) for a in active]):
                for r in rows:
                    visits[action] += 1
                    q[action] += (reward(r) - q[action]) / visits[action]
                update.append(
                    dict(
                        action=action,
                        starts=len(rows),
                        wins=sum(r["win"] for r in rows),
                        returnSum=sum(map(reward, rows)),
                        value=q[action],
                        visits=visits[action],
                    )
                )
            active = sorted(active, key=lambda a: -q[a])[: (3, 2, 1)[i]]
            receipt.append(dict(blocks=blocks, update=update, retained=active))
            print("UPDATE", receipt[-1], flush=True)
    model = dict(version="15.1", guidance=ACTIONS[active[0]])
    for name, obj in [
        ("model", model),
        (
            "training",
            dict(actions=ACTIONS, rounds=receipt, starts=sum(visits), model=model),
        ),
    ]:
        (OUT / (name + ".json")).write_text(json.dumps(obj, indent=2) + "\n")


if __name__ == "__main__":
    train()
