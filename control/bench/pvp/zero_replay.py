"""Local replay retention, age pruning and alternating terminal-return search."""

import argparse
import gzip
import json
import random
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

import timed_v12 as release
import zero_transfer as previous
from zero_transfer import contrast, league, z
from zero_transfer_contrast import bt, prior, ref

BASE = z.BASE.parent / "zero-replay"
GATES = ("keep", "prune", "random")
ROLES = ("red", "blue")
PROBES = {
    "timed": bt.blocks(3_760_000_000, 128),
    "red": bt.blocks(3_760_010_000, 64),
    "blue": bt.blocks(3_760_020_000, 64),
}


def parents():
    return {k: z.read(previous.BASE / "league" / f"{k}.json") for k in ROLES}


def fixture(rival, cell, first, n):
    games, nets = contrast.fixture(cell, first, n)
    if rival != "timed":
        policy = parents()[rival][cell[:-2]]
        for game in games:
            game["rival"] = rival
            game["encounter"]["rivalPolicy"] = policy
    return games, nets


def simulate(root, jobs):
    data = []
    for rival, design in PROBES.items():
        path, games = bt.batch(root / rival, rival, design, lambda *args, r=rival: fixture(r, *args), jobs)
        rows = ref.collect(path, games, 0)
        with gzip.open(path) as stream:
            for game, row, raw in zip(games, rows, map(json.loads, stream), strict=True):
                data.append(
                    {"row": row, "at": game["zero"]["contrast"]["at"], "audit": raw["sample"]["contrast"]}
                )
        print(rival, "replay starts so far", len(data), flush=True)
    z.save(root / "zero-replay/probes.json.gz", data)


def setup(index, current, prior_red):
    role = ROLES[index % 2]
    actors = {**league.pool(current[role], 100 + index), "timed": z.TIMED}
    if role == "red":
        rivals = {"blue": current["blue"], "timed": z.TIMED}
    else:
        rivals = {"red": current["red"], "prior": prior_red, "timed": z.TIMED, "frozen": release.MODELS}
    design = bt.blocks(3_770_000_000 + 10000 * index, 16)
    return role, actors, rivals, design


def select(role, models, rivals, rows):
    result, winners = {}, {}
    for mode in league.MODES:
        group = [r for r in rows if r["cell"].startswith(mode)]
        unique = {z.digest(v[mode]): k for k, v in rivals.items()}

        def rank(name, group=group, unique=unique):
            sample = [r for r in group if r["arm"] == name]
            totals = [sum(r["utility"] for r in sample if r["rival"] == k) for k in unique.values()]
            criteria = (sum(totals), min(totals))
            return (
                -sum(r["result"] == "timeout" for r in sample),
                *(criteria if role == "red" else criteria[::-1]),
            )

        winner = max(models, key=rank)
        winners[mode] = winner
        result[mode] = models[winner][mode]
    return result, winners


def search(root, jobs):
    current = parents()
    prior_red = current["red"]
    for i in range(4):
        role, models, rivals, design = setup(i, current, prior_red)
        path, games = bt.batch(
            root / f"search{i}",
            role,
            design,
            lambda *args, m=models, r=rivals: league.fixtures(*args, m, r),
            jobs,
        )
        rows = list(bt.observations(path, games))
        z.save(root / f"zero-replay/round-{i}.json.gz", rows)
        if role == "red":
            prior_red = current["red"]
        current[role], winners = select(role, models, rivals, rows)
        print("round", i, role, winners, len(rows), flush=True)
    for name, policy in current.items():
        z.save(root / f"zero-replay/{name}.json", policy)


def play(root, jobs):
    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = [pool.submit(fn, root, jobs) for fn in (simulate, search)]
        for future in futures:
            future.result()


def seed_groups(design):
    return {s + j for _, s, n in design for j in range(n)}


def retained():
    """Sample whole opening seeds. Never select on the number of swaps or their outcomes."""
    old = seed_groups(contrast.DESIGN)
    fresh = set().union(*(seed_groups(d) for d in PROBES.values()))
    sample = fresh - seed_groups(PROBES["timed"])
    rng = random.Random(23512)
    for old_cell, new_cell in zip(contrast.DESIGN, PROBES["timed"], strict=True):
        if old_cell[::2] != new_cell[::2]:
            raise ValueError("Unmatched replay cells")
        sample.update(rng.sample(sorted(seed_groups([old_cell, new_cell])), new_cell[2]))
    return {"keep": old | fresh, "prune": fresh, "random": sample}


def replay_examples(base):
    archive = z.read(previous.BASE / "contrast/probes.json.gz")
    if contrast.fit(archive) != z.read(previous.BASE / "contrast/gate.json"):
        raise ValueError("Prior contrasts changed")
    blocks = [contrast.examples(archive, contrast.DESIGN, "timed")]
    data = z.read(base / "probes.json.gz")
    index = 0
    for rival, design in PROBES.items():
        end = index + 10 * len(seed_groups(design))
        blocks.append(contrast.examples(data[index:end], design, rival))
        index = end
    if index != len(data):
        raise ValueError("Extra replay observations")
    summary = {key: sum(part[3][key] for part in blocks[1:]) for key in blocks[0][3]}
    summary.update(records=z.digest(data), archived=z.digest(archive))
    return [np.concatenate([block[i] for block in blocks]) for i in range(3)], summary


def ridge(features, y, inputs):
    weights = np.linalg.solve(features.T @ features + 32 * np.eye(features.shape[1]), features.T @ y)
    # Unlabeled fresh inputs define a common reference distribution.
    threshold = max(0.0, float(np.quantile(inputs @ weights, 0.995)))
    weights[0] -= threshold
    return weights, threshold


def fit(base):
    (x, delta, seeds), summary = replay_examples(base)
    gates = {}
    sets = retained()
    calibration = np.isin(seeds, sorted(sets["prune"]))
    proposal = z.digest(z.read(prior.BASE / "plain.json.gz")[0])
    for name, ids in sets.items():
        selected = np.isin(seeds, sorted(ids))
        features = x[selected]
        y = delta[selected]
        weights, threshold = ridge(features, y, x[calibration])
        gates[name] = {
            "weights": weights.round(10).tolist(),
            "threshold": round(threshold, 10),
            "proposal": proposal,
            "seedHash": z.digest(sorted(ids)),
            "groups": len(ids),
            "older": len(ids & seed_groups(contrast.DESIGN)),
            "examples": len(y),
            "better": int((y > 0).sum()),
            "worse": int((y < 0).sum()),
            "equal": int((y == 0).sum()),
        }
    return gates, summary


def audit_matches(rows, models, rivals, design):
    expected = {
        (cell, start + j, side, arm, rival)
        for cell, start, count in design
        for j in range(count)
        for side in (0, 1)
        for arm in models
        for rival in rivals
    }
    for row in rows:
        key = tuple(row[k] for k in ("cell", "seed", "side", "arm", "rival"))
        if (
            key not in expected
            or row["result"] not in ("ko", "draw", "timeout", "exit")
            or any(row[k] not in (0, 1) for k in ("win", "dead"))
            or row["win"] + row["dead"] != int(row["result"] == "ko")
            or not 0 < row["ticks"] <= 3000
            or row["utility"]
            != 5 * row["win"] + 4 * int(not row["dead"] and row["cell"].startswith("escape"))
        ):
            raise ValueError("Invalid search match")
        expected.remove(key)
    if expected:
        raise ValueError("Incomplete search")


def reconstruct(base):
    current = parents()
    prior_red = current["red"]
    records = []
    for i in range(4):
        role, models, rivals, design = setup(i, current, prior_red)
        rows = z.read(base / f"round-{i}.json.gz")
        audit_matches(rows, models, rivals, design)
        if role == "red":
            prior_red = current["red"]
        current[role], winners = select(role, models, rivals, rows)
        records.append(
            {
                "role": role,
                "round": i,
                "winners": winners,
                "candidates": z.digest(models),
                "rivals": {k: z.digest(v) for k, v in rivals.items()},
                "selected": z.digest(current[role]),
                "records": z.digest(rows),
                "starts": len(rows),
                "ticks": sum(r["ticks"] for r in rows),
                "timeouts": sum(r["result"] == "timeout" for r in rows),
            }
        )
    if any(z.read(base / f"{k}.json") != v for k, v in current.items()):
        raise ValueError("Wrong search winner")
    return current, records


def manifest(base, publish=False):
    gates, summary = fit(base)
    finalists, records = reconstruct(base)
    for name, gate in gates.items():
        path = base / f"{name}.json"
        if publish:
            z.save(path, gate)
        if z.read(path) != gate:
            raise ValueError("Unreproducible replay gate")
    actors = {
        "timed": z.TIMED,
        "contrast": z.read(previous.BASE / "contrast/gate.json"),
        **{"old" + k: v for k, v in parents().items()},
        **gates,
        **finalists,
    }
    return {
        "actors": {k: z.digest(v) for k, v in actors.items()},
        "replays": summary,
        "league": records,
        **{k: sum(r[k] for r in [summary, *records]) for k in ("starts", "ticks", "timeouts")},
    }


def verify(base=BASE):
    data = manifest(base)
    if data != z.read(base / "development.json"):
        raise ValueError("Replay development archive changed")
    return data


def run(root, jobs=2):
    dest = root / "zero-replay"
    if (dest / "referee").exists() or (dest / "development.json").exists():
        raise ValueError("Use fresh scratch for another run")
    play(root, jobs)
    return publish(dest)


def publish(base):
    if (base / "referee").exists() or (base / "development.json").exists():
        raise ValueError("Do not refit a sealed archive")
    data = manifest(base, publish=True)
    (base / "development.json").write_text(json.dumps(data, indent=2) + "\n")
    return verify(base)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", type=Path)
    parser.add_argument("--jobs", type=int, default=2, choices=(1, 2), help="Workers per simultaneous stream")
    args = parser.parse_args()
    data = run(args.run.resolve(), args.jobs) if args.run else verify()
    print(data["starts"], "starts", data["ticks"], "ticks", data["timeouts"], "timeouts")
