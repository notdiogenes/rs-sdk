"""Versioned, cycle-local training changes. No Referee data enters search."""

from collections import defaultdict
from contextlib import contextmanager
import os
from pathlib import Path
from unittest.mock import patch

import numpy as np
import autonomous as a
import training_lineup as kits

WEAPONS = dict(version=2, validation=768, energyRotation=2, mutation=2)
PURSUIT = dict(version=2, generations=8, validationSeeds=128)
schedule_v1, promising_v1 = a.schedule, a.promising


def begin(folder, spec):
    path = folder / "search.json"
    if path.exists():
        if a.read(path) != spec:
            raise ValueError("Changed search protocol")
    elif (folder / "round-01/inputs.json").exists() or (
        folder / "population.json"
    ).exists():
        return False
    else:
        a.write(path, spec)
    return True


_marker = Path(__file__).with_name("rs-pvp-revision")
REVISION = _marker.read_text().strip() if _marker.is_file() else None


def running(root):
    if REVISION:
        a.write(
            root / "running.json",
            dict(revision=REVISION, pid=os.getpid()),
        )


def practice(seed, held):
    name, one, two = kits.practice(seed, held)
    pair, block = seed // 2 % 8, seed // 16
    for kit in (one, two):
        # Every omission sees each energy level and both opponent assignments.
        if (pair + block) % 2 == 0:
            kit["strata"] = dict(energy=kits.SPEC["energy"][(block // 2 + pair) % 5])
        else:
            kit.pop("strata", None)
    return name, one, two


def schedule(n, rounds):
    training, validation, design = schedule_v1(n, rounds)
    end = max(s + k for panel in design for _, _, s, k in panel)
    extra = [(v, c, end + 16 * i, 16) for i, (v, c, _, _) in enumerate(validation)]
    if end + 96 > min(2**32, 4140000000 + (n + 1) * 4096):
        raise ValueError("Validation reservation exhausted")
    return training, validation + extra, design


def margins(rows, controls):
    def grouped(group):
        wins = defaultdict(int)
        for row in group:
            wins[row["seed"]] += int(row["win"])
        return wins

    wins = grouped(rows)
    result = []
    for control in controls:
        base = grouped(control)
        if wins.keys() != base.keys() or len(wins) != 192:
            raise ValueError("Unpaired validation")
        differences = np.array([wins[k] - base[k] for k in wins])
        result.append(
            dict(
                delta=int(differences.sum()),
                se=float(differences.std(ddof=1) * np.sqrt(len(wins))),
            )
        )
    return result


def promising(board):
    if "byKit" not in board[0]:
        return promising_v1(board)

    def eligible(row):
        return (
            promising_v1([*board[:2], row]) == 2
            and len(row["paired"]) == 2
            and all(m["delta"] > m["se"] for m in row["paired"])
            and all(
                row["byKit"][k] >= control["byKit"][k]
                for control in board[:2]
                for k in control["byKit"]
            )
        )

    return max(
        (i for i in range(2, len(board)) if eligible(board[i])),
        key=lambda i: (board[i]["wins"], -board[i]["timeouts"]),
        default=None,
    )


def validate(folder, blocks, pool, workers, stop=lambda: False):
    a.simulate(folder, blocks, pool, None, workers, stop=stop)
    with patch.object(a.train, "OUT", folder):
        fights = a.train.ledger(blocks, pool, None)
    scores = []
    for rows, model in zip(fights, pool, strict=True):
        by_kit = defaultdict(int)
        for row in rows:
            by_kit[row["loadout"]] += int(row["win"])
        if len(rows) != 768 or set(by_kit) != {
            "native",
            "competing",
            "unseen",
            "reconstructed",
        }:
            raise ValueError("Incomplete kit coverage")
        scores.append(
            dict(
                a.train.score(rows),
                digest=a.checkpoint_id(model),
                games=len(rows),
                byKit=dict(by_kit),
                paired=margins(rows, fights[:2]),
            )
        )
    return dict(scores=scores, winner=promising(scores))


def diversify(pool, history, center, generation):
    # Keep the original mirrored broad and parent pairs. Adapt the narrow
    # pair after two unchanged generations. Cross entire active rows only.
    stalled = len(history) >= 3 and history[-1] == history[-2] == history[-3]
    for index in (3, 4):
        weights = a.weights(pool[index])
        for row in kits.ACTIVE:
            base = history[-1][row]
            target = (
                center[row] if center is not None and (generation + row) % 2 else base
            )
            weights[row] = [
                t + (x - b) * (2 if stalled else 1)
                for t, x, b in zip(target, weights[row], base, strict=True)
            ]
    return pool


@contextmanager
def weapons():
    with patch.multiple(
        a, schedule=schedule, validate=validate, promising=promising
    ), patch.object(a.train, "training_kits", practice):
        yield


def pursuit_schedule(p, n, original):
    rounds, validation, match, runner = original(n)
    start = 4132000000 + n * 1024
    more = [p.blocks(start + 704 + 32 * i, 8) for i in range(4)]
    return rounds + more, validation + p.blocks(start + 832, 16), match, runner
