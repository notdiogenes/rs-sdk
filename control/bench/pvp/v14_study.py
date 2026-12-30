"""Paired randomized fixtures for one v14 Cross-Kit research candidate."""

import random
from functools import lru_cache
from pathlib import Path

import full_referee as f
from ice_pursuit_v13 import policy

BASE = Path(__file__).resolve().parent / "v14"
DIM = 59
CONTEXTS = ("arena", "browser", "anchor")
RIVALS = ("reversal", "v13")


def anchor(actor):
    return {
        "worn": f.ix.GOONDELF["worn"],
        "prayer": 70,
        "ancient": True,
        "pack": [
            [385, 2],
            [2415 if actor == "reversal" else 4675, 1],
            [3387, 1],
            [4093, 1],
            [565, 400],
            [560, 800],
            [555, 1200],
        ],
    }


def outfit(seed, offset=0):
    rng = random.Random(seed * 17 + offset)
    ancient = bool(rng.getrandbits(1))
    weapon = rng.choice([1333, 4151, 1205, 1215, 811, 841])
    worn = {"3": weapon}
    if weapon == 841:
        worn["13"] = 882
    if rng.random() < 0.7:
        worn.update(dict(zip(("4", "7"), rng.choice([(2503, 2497), (3387, 4093)]))))
    stock = {}
    if weapon not in (811, 841) and rng.random() < 0.55:
        stock[811] = 1
    if weapon in (811, 841) and rng.random() < 0.75:
        stock[rng.choice([4151, 1333, 1215])] = 1
    casts = rng.choice([3, 12, 50])
    if ancient:
        stock.update({4675: 1, 560: 4 * casts, 555: 6 * casts, 565: 2 * casts})
    else:
        stock.update({1381: 1, 562: casts, 561: 4 * casts, 555: 5 * casts, 557: 5 * casts})
        if rng.random() < 0.6:
            stock.update({565: casts, 554: 7 * casts})
    if rng.random() < 0.5:
        stock.update({3387 if worn.get("4") != 3387 else 2503: 1, 4093 if worn.get("7") != 4093 else 2497: 1})
    stock[385] = rng.choice([1, 2, 3])
    return {
        "worn": worn,
        "pack": [list(s) for s in stock.items()],
        "prayer": rng.choice([15, 40, 70]),
        "ancient": ancient,
    }


@lru_cache
def base(dm):
    return policy(dm)


OPTIONS = f.test_arms()["learned"]


def schedule(cell, first, count, models, context, opponents=RIVALS):
    if context not in CONTEXTS:
        raise ValueError(context)
    mode = cell[:-2]
    old = f.OLD[mode]
    games, nets = f.bt.games_for(
        cell, first, count, dict.fromkeys(models, old), {r: {"rivalPolicy": old} for r in opponents}
    )
    nets["v13-base"] = base(mode == "deathmatch")
    for g in games:
        arm = g["candidate"]
        model = models[arm]
        actor = arm if model is None else "v14"
        rival = g["rival"]
        seed = g["seed"]
        own = anchor(actor) if context == "anchor" else outfit(seed)
        other = anchor(rival) if context == "anchor" else outfit(seed, 1 if seed % 2 else 0)
        mixed = {
            "defender": own,
            "attacker": other,
            "policy": OPTIONS[mode],
            "rival": OPTIONS[mode],
            "actor": actor,
            "opponent": rival,
            "backbone": cell + "-v13-base",
            "allowArea": context != "browser",
            "simultaneous": context != "browser",
        }
        if model is not None:
            mixed["weights"] = model["weights"]
        if context == "browser":
            mixed["session"] = {"escapeModel": f.SUPPORT[mode]}
        g["mixed"] = mixed
    return games, nets
