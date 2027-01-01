"""Explore past validation winners on a pinned autonomous search."""

from pathlib import Path
import runpy
import sys
from unittest.mock import patch

# The installed launcher runs from the selected release, like speed.py.
if __name__ == "__main__":
    sys.path.insert(0, str(Path.cwd()))
import autonomous as a

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parent))
import rs_pvp_referee as expanded
import training_lineup as lineup
import search_protocol as protocol
import mechanics
from contextlib import nullcontext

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
        winner = protocol.promising(scores)
        expected = 768 if (folder / "search.json").exists() else 384
        actors = [s["digest"] for s in scores]
        if (
            winner is None
            or saved["winner"] != winner
            or actors[0] != state["baseline"]
            or actors != a.read(path / "inputs.json")["actors"]
            or any(s["games"] != expected for s in scores)
        ):
            raise ValueError(f"Invalid validation winner in cycle {n}")
        model = a.read(candidate)
        digest = a.checkpoint_id(model)
        weights = a.weights(model)
        if (
            digest != actors[winner]
            or model != a.seq.policy(weights)
            or not mechanics.valid(weights)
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


# A matched sample can contain no eligible weapon decisions. Extend the
# entire generation, never an individual policy, side or venue.
MAX_EXTENSIONS = 3
original_advance = a.train.advance


def extra_blocks(cycle_number, rounds, slot):
    """Use unallocated tail seeds, after all scheduled qualification blocks."""
    training, validation, design = a.schedule(cycle_number, rounds)
    start = training[0][0][2]
    end = max(s + n for group in (validation, *design) for _, _, s, n in group)
    width = 8 * len(training[0])
    first = min(start + 4096, 2**32) - width * (slot + 1)
    if slot < 0 or first < end:
        raise ValueError("No spare self-play seeds in this cycle")
    return [(v, c, first + 8 * j, 8) for j, (v, c, _, _) in enumerate(training[0])]


def activity(blocks, pool, history):
    # Revalidate the complete ledger before extending. A corrupt record,
    # missing fight or controller mismatch must never trigger extra sampling.
    rows = a.train.ledger(blocks, pool, history)
    totals = {v: [0, 0] for v in a.VENUES}
    for group in rows:
        for row in group:
            counts = row["optionCounts"]
            if len(counts) != 2 or any(type(n) is not int or n < 0 for n in counts):
                raise ValueError("Invalid self-play decision counts")
            for side, count in enumerate(counts):
                totals[row["panel"]][side] += count
    return totals


def extend(folder, extra, blocks, added, pool, history, workers, stop):
    # Give each extension its own resumable simulator manifest. Only link
    # completed files into the round so the stock ledger and checkpoint
    # hashes cover all fights and the original inputs.json remains intact.
    record = {a.train.path(z).name: a.b.parity.sha(a.train.path(z)) for z in blocks}
    file = extra / "prior.json"
    if not file.exists():
        a.write(file, record)
    a.simulate(extra, added, pool, history, workers, stop=stop)
    for block in added:
        batch = a.destination(extra, block)
        target = folder / batch.name
        if not target.exists():
            target.hardlink_to(batch)
        elif not target.samefile(batch) and a.b.parity.sha(target) != a.b.parity.sha(
            batch
        ):
            raise ValueError("Conflicting coverage batch")


def advance(i, history, pool, n, workers, stop):
    folder = a.train.OUT
    training = list(a.train.TRAIN)
    blocks = training[i] = list(training[i])
    coverage = []
    while True:
        extra = folder / f"coverage-{len(coverage) + 1}"
        prior = extra / "prior.json"
        if prior.exists() and a.read(prior) != {
            a.train.path(z).name: a.b.parity.sha(a.train.path(z)) for z in blocks
        }:
            raise ValueError("Changed fights during coverage recovery")
        with patch.object(a.train, "TRAIN", training):
            try:
                weights, result = original_advance(i, history, pool)
            except ValueError as exc:
                if str(exc) != "Inactive side":
                    raise
            else:
                if coverage:
                    result["coverage"] = coverage
                return weights, result

        counts = activity(blocks, pool, history)
        if len(coverage) >= MAX_EXTENSIONS:
            raise ValueError(
                f"Inactive side after {len(coverage)} extensions: {counts}"
            )
        if stop():
            raise a.Paused
        used = sum(
            len(
                a.read(folder.parent / f"round-{j:02d}/result.json").get("coverage", [])
            )
            for j in range(1, i + 1)
        )
        added = extra_blocks(n, len(training), used + len(coverage))
        coverage.append(dict(before=counts, blocks=added))
        a.status(
            folder.parent.parent,
            cycle=n,
            phase="self-play",
            generation=i + 1,
            extension=len(coverage),
            decisions=counts,
        )
        extend(folder, extra, blocks, added, pool, history, workers, stop)
        blocks.extend(added)


def cycle(root, state, workers, stop):
    protocol.running(root)
    version = mechanics.begin(root / f"cycle-{state['next']:06d}")
    modern = version >= 2
    members = plan(root, state)
    fresh = lineup.enabled(root / f"cycle-{state['next']:06d}")

    def population(history, seed, i, rounds):
        center = members[i % len(members)]["weights"] if members else None
        if version == 3:
            return mechanics.population(history, seed, i, rounds, center)
        pool = original_population(history, seed, i, rounds)
        if center is not None:
            pool[-2:] = original_population([center], seed, i, rounds)[-2:]
        if fresh:
            pool = lineup.focus(pool, history, state["next"], i, rounds, center)
            if modern:
                return protocol.diversify(pool, history, center, i)
        return pool

    def checked_advance(i, history, pool):
        return advance(i, history, pool, state["next"], workers, stop)

    if members:
        print(
            "Exploring validation winners from cycles",
            [m["cycle"] for m in members],
            flush=True,
        )
    with patch.object(a.train, "advance", checked_advance), (
        lineup.lineup() if fresh else nullcontext()
    ), (protocol.weapons() if modern else nullcontext()), (
        mechanics.training() if version == 3 else nullcontext()
    ):
        if not members and not fresh:
            return expanded.run_cycle(original_cycle, root, state, workers, stop)
        with patch.object(a, "population", population):
            return expanded.run_cycle(original_cycle, root, state, workers, stop)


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
