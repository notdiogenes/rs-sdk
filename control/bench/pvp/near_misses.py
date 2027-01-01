"""Explore past validation winners on a pinned autonomous search."""

from pathlib import Path
import runpy
import sys
from unittest.mock import patch

import numpy as np

# The installed launcher runs from the selected release, like speed.py.
if __name__ == "__main__":
    sys.path.insert(0, str(Path.cwd()))
import autonomous as a

LIMIT = 4
LOOKBACK = 16
original_cycle = a.cycle
original_population = a.population


def parents(root, state):
    """Newest distinct validation winners. Never consult qualification data."""
    seen = {state["digest"], state["baseline"]}
    members = []
    for n in range(state["next"] - 1, max(-1, state["next"] - LOOKBACK - 1), -1):
        folder = root / f"cycle-{n:06d}"
        candidate = folder / "candidate.json"
        if not candidate.exists():
            continue
        # The pinned trainer writes candidate.json after validation and before
        # running the Referee. Never use a summary or any holdout metrics.
        path = folder / "validation"
        saved = a.load_stage(path)
        if saved is None:
            raise ValueError(f"Missing validation for cycle {n}")
        scores = saved["scores"]
        winner = a.promising(scores)
        actors = [s["digest"] for s in scores]
        if (
            winner is None
            or saved["winner"] != winner
            or actors[0] != state["baseline"]
            or actors != a.read(path / "inputs.json")["actors"]
            or any(s["games"] != 384 for s in scores)
        ):
            raise ValueError(f"Invalid validation winner in cycle {n}")
        model = a.read(candidate)
        digest = a.checkpoint_id(model)
        weights = a.weights(model)
        if (
            digest != actors[winner]
            or model != a.seq.policy(weights)
            or np.shape(weights) != np.shape(a.weights(state["champion"]))
            or not np.isfinite(weights).all()
        ):
            raise ValueError(f"Invalid candidate in cycle {n}")
        if digest not in seen:
            seen.add(digest)
            members.append(dict(cycle=n, digest=digest, weights=weights))
            if len(members) == LIMIT:
                break
    return members


def plan(root, state):
    """Freeze the rotation before any fight. Leave legacy cycles untouched."""
    n = state["next"]
    folder = root / f"cycle-{n:06d}"
    path = folder / "population.json"
    if not path.exists() and (folder / "round-01/inputs.json").exists():
        return []
    members = parents(root, state)
    # Rotate the first parent too, including on short one-generation runs.
    if members:
        offset = n % len(members)
        members = members[offset:] + members[:offset]
    spec = dict(
        version=1,
        cycle=n,
        champion=state["digest"],
        rounds=state["rounds"],
        parents=[dict(cycle=m["cycle"], digest=m["digest"]) for m in members],
    )
    if path.exists():
        if a.read(path) != spec:
            raise ValueError(f"Changed population plan for cycle {n}")
    else:
        a.write(path, spec)
    return members


def cycle(root, state, workers, stop):
    members = plan(root, state)
    if not members:
        return original_cycle(root, state, workers, stop)

    def population(history, seed, i, rounds):
        pool = original_population(history, seed, i, rounds)
        parent = members[i % len(members)]
        # Reuse the same random direction, scale and signs as the fourth
        # mutation pair, moving only its center. Never replay a parent as-is.
        pool[-2:] = original_population([parent["weights"]], seed, i, rounds)[-2:]
        return pool

    print(
        "Exploring validation winners from cycles",
        [m["cycle"] for m in members],
        flush=True,
    )
    with patch.object(a, "population", population):
        return original_cycle(root, state, workers, stop)


def main():
    # Only replace population generation inside autonomous.run's lock.
    # The speed runner still verifies its own fingerprint and pinned source.
    with patch.object(a, "cycle", cycle):
        if sys.argv[1:3] == ["run", "--auto"]:
            del sys.argv[2]
            here = Path(__file__)
            runner = "speed.py" if here.name == "near_misses.py" else "rs-pvp-speed.py"
            runpy.run_path(str(here.with_name(runner)), run_name="__main__")
        else:
            a.main()


if __name__ == "__main__":
    main()
