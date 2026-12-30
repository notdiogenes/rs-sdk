"""Paired local Duel Arena adapter for the sequence trainer and frozen Referee."""

import json
import os
import subprocess
from itertools import product
from pathlib import Path

from browser_qualifier import ENGINE, ROOT, pair, read
from v15_duel import STAFF

ORIGINAL = read(ROOT / "v15/model.json")["weights"]


def fixtures(first, n, arms, staff=False, rival="v14", explore=False):
    if (
        rival not in ("v14", "v15")
        or not arms
        or any((k == "v14") != (w is None) for k, w in arms.items())
    ):
        raise ValueError("Unknown Duel actor or rival")
    return [
        {
            "seed": seed,
            "side": side,
            "arm": name,
            "rival": rival,
            "defender": defender,
            "attacker": attacker,
            "safety": 50,
            "unified": name == "v14",
            "v15": weights,
            **({"rivalV15": ORIGINAL} if rival == "v15" else {}),
            **({"staffProbe": True} if staff else {}),
            **(
                {"explore": ((seed << 1) | side) & 0xFFFFFFFF}
                if explore and weights is not None
                else {}
            ),
        }
        for seed in range(first, first + n)
        for defender, attacker in [(STAFF, STAFF) if staff else pair(seed)]
        for side, (name, weights) in product((0, 1), arms.items())
    ]


def run(
    folder: Path,
    first: int,
    n: int,
    arms: dict,
    staff=False,
    rival="v14",
    explore=False,
):
    folder = folder.resolve()
    folder.mkdir(parents=True, exist_ok=True)
    src, dst = folder / f"{first}.json", folder / f"{first}.jsonl"
    games = fixtures(first, n, arms, staff, rival, explore)
    with src.open("x") as f:
        json.dump(games, f, allow_nan=False)
    with (folder / f"{first}.log").open("x") as f:
        subprocess.run(
            ["bun", "test/sim/browser-qualification.sim.ts", str(src), str(dst)],
            cwd=ENGINE,
            env=dict(os.environ, NODE_ENV="test"),
            stdout=f,
            stderr=f,
            check=True,
        )
    with dst.open() as f:
        rows = list(map(json.loads, f))
    for g, r in zip(games, rows, strict=True):
        if (
            any(g[k] != r[k] for k in ("seed", "side", "arm", "rival"))
            or (g["v15"] is None) != (r["v15"] is None)
            or r["policySafety"] != 50
            or r["targetErrors"]
            or r["unconfirmed"]
        ):
            raise ValueError("Invalid Duel Arena replay")
    return rows
